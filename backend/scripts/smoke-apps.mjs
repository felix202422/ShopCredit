/* Phase 4 live smoke test against the running dev server on :4000.
   Node 24 has fetch; cookie handled manually. Run: node scripts/smoke-apps.mjs */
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

async function main() {
  // Shared psql helper (local DB password comes from backend/.env - never
  // hardcode credentials). Used for assertions, cleanup and limit restore.
  const { execSync } = await import("node:child_process");
  const { writeFileSync, readFileSync } = await import("node:fs");
  const sqlFile = "C:/Users/PC/AppData/Local/Temp/opencode/smoke-check.sql";
  const envPassword = process.env.PGPASSWORD ?? (() => {
    try {
      // Grab the password between "user:" and "@" - the scheme contains a
      // colon too, so match from "://" rather than from the start.
      const m = readFileSync(".env", "utf8").match(/:\/\/[^:@/]+:([^@"\r\n]+)@/);
      return m ? m[1] : "";
    } catch {
      return "";
    }
  })();
  const sql = (sqlText) => {
    writeFileSync(sqlFile, sqlText, "utf8");
    return execSync(`psql -h 127.0.0.1 -U postgres -d shopcredit -t -A -f "${sqlFile}"`, {
      encoding: "utf8",
      env: { ...process.env, PGPASSWORD: envPassword }
    }).trim();
  };

  // Credit-limit enforcement counts open balances plus pending/approved
  // applications, and the seeded c_1/c_2 sit close to their limits - the smoke
  // fixtures would be rejected with 400. Lift the limits for this run and put
  // the original values back on exit (success, failure or abort).
  const savedLimits = sql(
    `SELECT id || '=' || "creditLimit" FROM "Customer" WHERE id IN ('c_1','c_2') ORDER BY id;`
  );
  sql(`UPDATE "Customer" SET "creditLimit" = 0 WHERE id IN ('c_1','c_2');`);
  const restoreLimits = () => {
    for (const row of savedLimits.split("\n").filter(Boolean)) {
      const [id, limit] = row.split("=");
      sql(`UPDATE "Customer" SET "creditLimit" = ${Number(limit)} WHERE id = '${id}';`);
    }
  };
  process.on("exit", () => {
    try {
      restoreLimits();
    } catch {
      /* best effort - limits are re-read next run */
    }
  });

  // --- owner login + submit desk applications --------------------------------
  const owner = new Client();
  await owner.login("owner@shopcredit.co.tz");
  check("owner login", true);

  const goods = await owner.call("POST", "/applications", {
    shopId: "sh_1",
    body: {
      customerId: "c_1",
      type: "goods",
      items: [
        { name: "Smoke rice 25kg", qty: 2, unitPrice: 72 },
        { name: "Smoke oil 5L", qty: 1, unitPrice: 30 }
      ],
      termMonths: 3,
      purpose: "Smoke test goods"
    },
    expect: [201]
  });
  const goodsId = goods.body.application.id;
  check(
    "desk goods submit 201",
    goods.body.application.amount === "174.00" &&
      goods.body.application.channel === "In shop" &&
      goods.body.application.interestRate === "12.00",
    `ref=${goods.body.application.ref} amount=${goods.body.application.amount} rate=${goods.body.application.interestRate}`
  );

  const cash = await owner.call("POST", "/applications", {
    shopId: "sh_1",
    body: { customerId: "c_2", type: "cash", amount: 500, termMonths: 2, purpose: "Smoke cash" },
    expect: [201]
  });
  const cashId = cash.body.application.id;
  check("desk cash submit 201", cash.body.application.amount === "500.00", `ref=${cash.body.application.ref}`);

  // --- list with statusCounts ------------------------------------------------
  const list = await owner.call("GET", "/applications?status=pending", { shopId: "sh_1", expect: [200] });
  const counts = list.body.statusCounts;
  check(
    "list statusCounts + scoping",
    list.body.total === counts.PENDING &&
      list.body.items.every((a) => a.shopId === "sh_1") &&
      list.body.items.some((a) => a.id === goodsId),
    `total=${list.body.total} counts=${JSON.stringify(counts)}`
  );

  // --- detail ----------------------------------------------------------------
  const detail = await owner.call("GET", `/applications/${goodsId}`, { shopId: "sh_1", expect: [200] });
  check(
    "detail with items + flat names",
    detail.body.application.items.length === 2 &&
      detail.body.application.customerName === "Daniel Mwangi" &&
      detail.body.application.shopName !== null,
    `items=${detail.body.application.items.length} customerName=${detail.body.application.customerName} shopName=${detail.body.application.shopName}`
  );

  // --- approve cash, reject goods -------------------------------------------
  const approved = await owner.call("POST", `/applications/${cashId}/approve`, {
    body: { note: "Smoke approval note" },
    expect: [200]
  });
  check(
    "approve 200",
    approved.body.application.status === "APPROVED" &&
      approved.body.application.reviewedByName === "Amina Yusuf" &&
      approved.body.application.decisionNote === "Smoke approval note",
    `status=${approved.body.application.status} reviewer=${approved.body.application.reviewedByName}`
  );

  const rejected = await owner.call("POST", `/applications/${goodsId}/reject`, {
    body: { reason: "Smoke test rejection reason" },
    expect: [200]
  });
  check("reject 200", rejected.body.application.status === "REJECTED", `status=${rejected.body.application.status}`);

  // --- cross-tenant: ownerB cannot decide ------------------------------------
  const ownerB = new Client();
  await ownerB.login("grace.bello@shopcredit.co.tz");
  const cross = await ownerB.call("POST", `/applications/${cashId}/approve`, { body: {}, expect: [403] });
  check("cross-tenant approve 403", cross.status === 403, JSON.stringify(cross.body));

  // --- attendant cannot decide ----------------------------------------------
  const att = new Client();
  await att.login("attendant@shopcredit.co.tz");
  const attDecide = await att.call("POST", `/applications/${cashId}/approve`, { body: {}, expect: [403] });
  check("attendant approve 403", attDecide.status === 403, JSON.stringify(attDecide.body));

  // --- customer portal submit ------------------------------------------------
  const cust = new Client();
  await cust.login("customer@shopcredit.co.tz");
  const me = await cust.call("GET", "/auth/me", { expect: [200] });
  const myCustomerId = me.body.customerId;
  const portal = await cust.call("POST", "/applications", {
    body: {
      shopId: "sh_1",
      customerId: myCustomerId,
      type: "cash",
      amount: 250,
      termMonths: 2,
      purpose: "Smoke portal application"
    },
    expect: [201]
  });
  check(
    "customer portal submit 201",
    portal.body.application.channel === "Customer portal",
    `ref=${portal.body.application.ref} customerId=${myCustomerId}`
  );

  // customer sees only their own apps
  const mine = await cust.call("GET", "/applications", { expect: [200] });
  check(
    "customer list scoped to own record",
    mine.body.items.every((a) => a.customerId === myCustomerId),
    `total=${mine.body.total}`
  );

  // --- cancel the portal application ----------------------------------------
  const cancelled = await cust.call("POST", `/applications/${portal.body.application.id}/cancel`, {
    body: { reason: "Smoke withdrawal" },
    expect: [200]
  });
  check("customer cancel 200", cancelled.body.application.status === "CANCELLED", cancelled.body.application.status);

  // --- admin platform view ---------------------------------------------------
  const admin = new Client();
  await admin.login("admin@shopcredit.co.tz");
  const all = await admin.call("GET", "/applications?limit=1", { expect: [200] });
  check("admin platform list", all.body.total >= 33, `total=${all.body.total}`);

  // --- error paths -----------------------------------------------------------
  const noAuth = await fetch(`${BASE}/applications`).catch(() => null);
  check("anonymous 401", noAuth && noAuth.status === 401, `status=${noAuth?.status}`);

  // owner still carries csrf from login, so force a raw call without it:
  const raw = await fetch(`${BASE}/applications`, {
    method: "POST",
    headers: {
      cookie: owner.cookie,
      origin: "http://127.0.0.1:4193",
      "content-type": "application/json",
      "x-shop-id": "sh_1"
    },
    body: JSON.stringify({ customerId: "c_1", type: "cash", amount: 100, termMonths: 2 })
  });
  check("missing CSRF 403", raw.status === 403, `status=${raw.status}`);

  // --- notifications + audit written ----------------------------------------
  const notifCount = sql(
    "SELECT count(*) FROM \"Notification\" WHERE title IN ('New credit application','Your application was approved','Application not approved');"
  );
  const auditCount = sql("SELECT count(*) FROM \"AuditLog\" WHERE \"type\" = 'APPLICATION';");
  check("notifications written", Number(notifCount) >= 5, `rows=${notifCount}`);
  check("audit rows written", Number(auditCount) >= 6, `rows=${auditCount}`);

  // --- cleanup: remove smoke rows, restore the 31 seeded applications -------
  const smokeRefs = [
    goods.body.application.ref,
    cash.body.application.ref,
    portal.body.application.ref
  ];
  const smokeIds = [goodsId, cashId, portal.body.application.id];
  const idList = smokeIds.map((i) => `'${i}'`).join(",");
  const after = sql(
    `DELETE FROM "Notification" WHERE href LIKE '%${goodsId}%' OR href LIKE '%${cashId}%' OR href LIKE '%${portal.body.application.id}%';` +
      `DELETE FROM "AuditLog" WHERE action LIKE '%${smokeRefs[0]}%' OR action LIKE '%${smokeRefs[1]}%' OR action LIKE '%${smokeRefs[2]}%';` +
      `DELETE FROM "CreditApplicationItem" WHERE "applicationId" IN (${idList});` + // children are Restrict
      `DELETE FROM "CreditApplication" WHERE id IN (${idList});` +
      "SELECT count(*) FROM \"CreditApplication\";"
  );
  const remaining = after.split("\n").pop().trim(); // psql prints DELETE tags per statement
  console.log(`applications after cleanup: ${remaining}`);
  check("cleanup restored 31 applications", remaining === "31", `remaining=${remaining}`);

  const failed = results.filter((r) => !r.ok);
  console.log(`\nSMOKE: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
}

main().catch((err) => {
  console.error("SMOKE ABORTED:", err.message);
  process.exit(1);
});
