/* Phase 5 live smoke test against the running dev server on :4000.
   Covers: issue -> list/detail -> partial pay -> settle -> cross-tenant 403
   -> attendant permission 403 -> idempotency -> cleanup (back to seed).
   Run: node scripts/smoke-accounts.mjs */
const BASE = "http://127.0.0.1:4000/api/v1";

class Client {
  constructor() {
    this.cookie = "";
    this.csrf = "";
  }
  async login(email) {
    const res = await fetch(`${BASE}/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://127.0.0.1:4193" },
      body: JSON.stringify({ email, password: "shopcredit" })
    });
    const setCookie = res.headers.getSetCookie?.() ?? [];
    this.cookie = setCookie.map((c) => c.split(";")[0]).join("; ");
    const body = await res.json();
    this.csrf = body.csrfToken;
    if (!res.ok) throw new Error(`login ${email} -> ${res.status} ${JSON.stringify(body)}`);
    return body;
  }
  async call(method, path, { body, shopId, expect } = {}) {
    const headers = { cookie: this.cookie, origin: "http://127.0.0.1:4193" };
    if (this.csrf) headers["x-csrf-token"] = this.csrf;
    if (shopId) headers["x-shop-id"] = shopId;
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    let json = null;
    try {
      json = await res.json();
    } catch {
      /* non-json */
    }
    if (expect && !expect.includes(res.status)) {
      throw new Error(`${method} ${path} -> ${res.status} (expected ${expect}) ${JSON.stringify(json)}`);
    }
    return { status: res.status, body: json };
  }
}

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
};

const smokeStart = new Date(Date.now() - 2000).toISOString(); // safety margin

async function main() {
  const { execSync } = await import("node:child_process");
  const { writeFileSync, readFileSync } = await import("node:fs");
  const sqlFile = "C:/Users/PC/AppData/Local/Temp/opencode/smoke-p5.sql";
  // Local DB password comes from backend/.env - never hardcode credentials.
  const envPassword = (process.env.PGPASSWORD ?? (() => {
    try {
      // Grab the password between "user:" and "@" - the scheme contains a
      // colon too, so match from "://" rather than from the start.
      const m = readFileSync(".env", "utf8").match(/:\/\/[^:@/]+:([^@"\r\n]+)@/);
      return m ? m[1] : "";
    } catch {
      return "";
    }
  })());
  const sql = (sqlText) => {
    writeFileSync(sqlFile, sqlText, "utf8");
    return execSync(`psql -h 127.0.0.1 -U postgres -d shopcredit -t -A -f "${sqlFile}"`, {
      encoding: "utf8",
      env: { ...process.env, PGPASSWORD: envPassword }
    }).trim();
  };

  // Snapshot the seed state so cleanup can restore it exactly (Phase 6 added
  // receipts + seeded notifications, so hardcoded counts go stale).
  const baseline = sql(
    `SELECT (SELECT count(*) FROM "CreditAccount") || '|' || (SELECT count(*) FROM "Payment") || '|' || (SELECT count(*) FROM "CreditApplication") || '|' || (SELECT count(*) FROM "Receipt") || '|' || (SELECT count(*) FROM "Notification") || '|' || (SELECT count(*) FROM "AuditLog" WHERE "type" IN ('ACCOUNT','REPAYMENT'));`
  );
  console.log(`baseline: ${baseline}`);

  // Credit-limit enforcement counts open balances plus pending/approved
  // applications, and seeded c_1 sits close to its limit - the smoke goods
  // application would be rejected with 400. Lift the limit for this run and
  // restore the original value on exit (success, failure or abort).
  const savedLimit = sql(`SELECT "creditLimit"::text FROM "Customer" WHERE id = 'c_1';`);
  sql(`UPDATE "Customer" SET "creditLimit" = 0 WHERE id = 'c_1';`);
  process.on("exit", () => {
    try {
      sql(`UPDATE "Customer" SET "creditLimit" = ${Number(savedLimit)} WHERE id = 'c_1';`);
    } catch {
      /* best effort - limit is re-read next run */
    }
  });

  // --- owner login + submit + approve a goods application --------------------
  const owner = new Client();
  await owner.login("owner@shopcredit.co.tz");
  check("owner login", true);

  const submitted = await owner.call(
    "POST",
    "/applications",
    {
      shopId: "sh_1",
      body: {
        customerId: "c_1",
        type: "goods",
        items: [
          { name: "Smoke rice 25kg", qty: 2, unitPrice: 72 },
          { name: "Smoke oil 5L", qty: 1, unitPrice: 30 }
        ],
        termMonths: 3,
        purpose: "Smoke issuance test"
      },
      expect: [201]
    }
  );
  const appId = submitted.body.application.id;
  const appRef = submitted.body.application.ref;
  check("goods submit 201", submitted.body.application.amount === "174.00", `ref=${appRef}`);

  await owner.call("POST", `/applications/${appId}/approve`, { body: { note: "Smoke approval" }, expect: [200] });
  check("approve 200", true);

  // --- attendant without canIssueCredit is blocked ---------------------------
  const mercy = new Client();
  await mercy.login("mercy.wanjiku@shopcredit.co.tz"); // canIssueCredit: false
  const deniedIssue = await mercy.call("POST", `/applications/${appId}/issue`, { body: {}, expect: [403] });
  check("attendant w/o canIssueCredit 403", deniedIssue.status === 403, deniedIssue.body?.error?.message ?? "");

  // --- cross-tenant issue attempt (scope before validation) ------------------
  const ownerB = new Client();
  await ownerB.login("grace.bello@shopcredit.co.tz");
  const crossIssue = await ownerB.call("POST", `/applications/${appId}/issue`, {
    body: { note: "x".repeat(200) }, // invalid body, scope must win
    expect: [403]
  });
  check("cross-tenant issue 403", crossIssue.status === 403, JSON.stringify(crossIssue.body));

  // --- issue -----------------------------------------------------------------
  const issued = await owner.call("POST", `/applications/${appId}/issue`, {
    shopId: "sh_1",
    body: { note: "Goods collected at the counter" },
    expect: [201]
  });
  const acc = issued.body.account;
  check(
    "issue 201 flat interest + ref",
    acc.ref === "ACC-3056" &&
      acc.principal === "174.00" &&
      acc.totalPayable === "179.22" &&
      acc.balance === "179.22" &&
      acc.status === "ACTIVE" &&
      issued.body.application.status === "DISBURSED",
    `ref=${acc.ref} total=${acc.totalPayable} status=${acc.status}`
  );
  check("issue copies items + issuer", acc.items.length === 2 && acc.issuedByName === "Amina Yusuf", `items=${acc.items.length} issuer=${acc.issuedByName}`);

  // --- list with statusCounts -------------------------------------------------
  const list = await owner.call("GET", "/accounts", { shopId: "sh_1", expect: [200] });
  const counts = list.body.statusCounts;
  check(
    "accounts list statusCounts + scoping",
    list.body.total === 9 && // 8 seeded sh_1 + smoke
      list.body.items.every((a) => a.shopId === "sh_1") &&
      counts.ACTIVE + counts.PARTIALLY_PAID + counts.PAID + counts.OVERDUE + counts.CANCELLED === list.body.total,
    `total=${list.body.total} counts=${JSON.stringify(counts)}`
  );

  // --- detail ----------------------------------------------------------------
  const detail = await owner.call("GET", `/accounts/${acc.id}`, { shopId: "sh_1", expect: [200] });
  const sum = detail.body.schedule.reduce((t, r) => t + Math.round(Number(r.amountDue) * 100), 0);
  check(
    "detail schedule sums to total",
    detail.body.schedule.length === 3 && sum === 17922 && detail.body.payments.length === 0,
    `rows=${detail.body.schedule.length} sum=${(sum / 100).toFixed(2)} payments=${detail.body.payments.length}`
  );

  // --- scoping / gates --------------------------------------------------------
  const crossRead = await ownerB.call("GET", `/accounts/${acc.id}`, { expect: [403] });
  check("cross-tenant detail 403", crossRead.status === 403, JSON.stringify(crossRead.body));

  const cust = new Client();
  await cust.login("customer@shopcredit.co.tz");
  const custList = await cust.call("GET", "/accounts", { expect: [200] });
  check(
    "customer list scoped to own accounts",
    custList.body.items.every((a) => a.customerId === "c_1"),
    `total=${custList.body.total}`
  );
  const custPay = await cust.call("POST", `/accounts/${acc.id}/payments`, { body: { amount: 10 }, expect: [403] });
  check("customer repayment 403", custPay.status === 403, custPay.body?.error?.message ?? "");

  const noAuth = await fetch(`${BASE}/accounts`);
  check("anonymous 401", noAuth.status === 401, `status=${noAuth.status}`);

  // --- partial payment with idempotency key ----------------------------------
  const partial = await owner.call("POST", `/accounts/${acc.id}/payments`, {
    shopId: "sh_1",
    body: { amount: 50, method: "mobile", note: "Smoke part payment", idempotencyKey: "smoke-idem-0001" },
    expect: [201]
  });
  check(
    "partial payment 201 pro-rata",
    partial.body.payment.ref === "PAY-6018" &&
      partial.body.payment.amount === "50.00" &&
      partial.body.payment.principalPortion === "48.54" &&
      partial.body.payment.interestPortion === "1.46" &&
      partial.body.payment.method === "MOBILE" &&
      partial.body.account.status === "PARTIALLY_PAID" &&
      partial.body.account.balance === "129.22",
    `ref=${partial.body.payment.ref} P/I=${partial.body.payment.principalPortion}/${partial.body.payment.interestPortion} balance=${partial.body.account.balance}`
  );

  const replay = await owner.call("POST", `/accounts/${acc.id}/payments`, {
    shopId: "sh_1",
    body: { amount: 50, method: "mobile", idempotencyKey: "smoke-idem-0001" },
    expect: [200]
  });
  check(
    "idempotent replay 200 duplicate",
    replay.status === 200 && replay.body.duplicate === true && replay.body.payment.id === partial.body.payment.id,
    `status=${replay.status} duplicate=${replay.body.duplicate}`
  );

  const payCount = sql(`SELECT count(*) FROM "Payment" WHERE "accountId" = '${acc.id}';`);
  check("replay did not double-apply", payCount === "1", `payments=${payCount}`);

  // --- validation rejections --------------------------------------------------
  const over = await owner.call("POST", `/accounts/${acc.id}/payments`, { shopId: "sh_1", body: { amount: 5000 }, expect: [400] });
  check("overpay 400", /cannot exceed/i.test(over.body.error.message), over.body.error.message);
  const future = await owner.call("POST", `/accounts/${acc.id}/payments`, {
    shopId: "sh_1",
    body: { amount: 10, date: "2999-01-01" },
    expect: [400]
  });
  check("future date 400", /future/i.test(future.body.error.message), future.body.error.message);

  // --- cross-tenant payment (scope before validation) -------------------------
  const crossPay = await ownerB.call("POST", `/accounts/${acc.id}/payments`, { body: { amount: 0 }, expect: [403] });
  check("cross-tenant payment 403", crossPay.status === 403, JSON.stringify(crossPay.body));

  // --- missing CSRF -----------------------------------------------------------
  const raw = await fetch(`${BASE}/accounts/${acc.id}/payments`, {
    method: "POST",
    headers: { cookie: owner.cookie, origin: "http://127.0.0.1:4193", "content-type": "application/json" },
    body: JSON.stringify({ amount: 10 })
  });
  check("missing CSRF 403", raw.status === 403, `status=${raw.status}`);

  // --- settle -----------------------------------------------------------------
  const settle = await owner.call("POST", `/accounts/${acc.id}/payments`, {
    shopId: "sh_1",
    body: { amount: "129.22", method: "bank" },
    expect: [201]
  });
  check(
    "settle 201 -> PAID",
    settle.body.payment.ref === "PAY-6019" &&
      settle.body.payment.principalPortion === "125.46" &&
      settle.body.payment.interestPortion === "3.76" &&
      settle.body.account.status === "PAID" &&
      settle.body.account.balance === "0.00" &&
      settle.body.account.nextDueDate === null,
    `ref=${settle.body.payment.ref} P/I=${settle.body.payment.principalPortion}/${settle.body.payment.interestPortion} status=${settle.body.account.status}`
  );
  const settled = await owner.call("GET", `/accounts/${acc.id}`, { shopId: "sh_1", expect: [200] });
  check(
    "settled schedule all PAID",
    settled.body.schedule.every((r) => r.status === "PAID") && settled.body.payments.length === 2,
    `rows=${settled.body.schedule.length} payments=${settled.body.payments.length}`
  );

  // --- payments ledger --------------------------------------------------------
  const pays = await owner.call("GET", "/payments", { shopId: "sh_1", expect: [200] });
  check(
    "payments list stats for sh_1",
    pays.body.total === 12 && // 10 seeded + 2 smoke
      pays.body.stats.collectedTotal === "1416.67" && // 1237.45 + 179.22
      pays.body.stats.methods.MOBILE.total === "590.00" && // 540 seeded + 50 smoke
      pays.body.stats.methods.BANK.total === "129.22", // smoke settlement
    `total=${pays.body.total} collected=${pays.body.stats.collectedTotal} methods=${JSON.stringify(pays.body.stats.methods)}`
  );
  const admin = new Client();
  await admin.login("admin@shopcredit.co.tz");
  const allPays = await admin.call("GET", "/payments?limit=1", { expect: [200] });
  check("admin platform payments", allPays.body.total === 19, `total=${allPays.body.total}`); // 17 seeded + 2 smoke

  // --- notifications + audit written -----------------------------------------
  const notifIssue = sql(
    `SELECT count(*) FROM "Notification" WHERE title = 'Goods credit issued' AND href LIKE '%${acc.id}%';`
  );
  const notifPay = sql(
    `SELECT count(*) FROM "Notification" WHERE title = 'Payment received' AND "customerId" = 'c_1' AND "createdAt" >= '${smokeStart}';`
  );
  check("issue notification written", notifIssue === "1", `rows=${notifIssue}`);
  check("payment notifications written", notifPay === "2", `rows=${notifPay}`);

  const auditIssue = sql(`SELECT count(*) FROM "AuditLog" WHERE action = 'Issued credit ${acc.ref}';`);
  const auditPay = sql(
    `SELECT count(*) FROM "AuditLog" WHERE action IN ('Recorded repayment PAY-6018','Recorded repayment PAY-6019');`
  );
  check("account audit written", auditIssue === "1", `rows=${auditIssue}`);
  check("repayment audit written", auditPay === "2", `rows=${auditPay}`);

  // --- cleanup: remove smoke rows, restore the seed --------------------------
  const cleanup = sql(
    `DELETE FROM "Notification" WHERE "createdAt" >= '${smokeStart}' AND (href LIKE '%${acc.id}%' OR href LIKE '%${appId}%' OR "customerId" = 'c_1' OR title IN ('Goods credit issued','Repayment received','Receipt ready','Payment received'));` +
      `DELETE FROM "AuditLog" WHERE action LIKE '%${acc.ref}%' OR action LIKE '%PAY-6018%' OR action LIKE '%PAY-6019%' OR action LIKE '%${appRef}%';` +
      `DELETE FROM "Receipt" WHERE "accountId" = '${acc.id}';` +
      `DELETE FROM "PaymentAllocation" WHERE "accountId" = '${acc.id}';` +
      `DELETE FROM "Payment" WHERE "accountId" = '${acc.id}';` +
      `DELETE FROM "CreditItem" WHERE "accountId" = '${acc.id}';` +
      `DELETE FROM "RepaymentSchedule" WHERE "accountId" = '${acc.id}';` + // children are Restrict
      `DELETE FROM "CreditAccount" WHERE id = '${acc.id}';` +
      `DELETE FROM "CreditApplicationItem" WHERE "applicationId" = '${appId}';` +
      `DELETE FROM "CreditApplication" WHERE id = '${appId}';` +
      `SELECT (SELECT count(*) FROM "CreditAccount") || '|' || (SELECT count(*) FROM "Payment") || '|' || (SELECT count(*) FROM "CreditApplication") || '|' || (SELECT count(*) FROM "Receipt") || '|' || (SELECT count(*) FROM "Notification") || '|' || (SELECT count(*) FROM "AuditLog" WHERE "type" IN ('ACCOUNT','REPAYMENT'));`
  );
  console.log(`after cleanup: ${cleanup}`);
  const finalState = cleanup.split("\n").pop().trim(); // skip DELETE tags
  check(
    "cleanup restored seed",
    finalState === baseline,
    `final=${finalState} baseline=${baseline}`
  );

  const failed = results.filter((r) => !r.ok);
  console.log(`\nSMOKE: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
}

main().catch((err) => {
  console.error("SMOKE ABORTED:", err.message);
  process.exit(1);
});
