/* ==========================================================================
   ShopCredit — Attendant console
   Daily credit desk: issue approved credit, take repayments, serve customers.
   Renders all 5 attendant pages from body[data-page]. Uses app-common.js.
   ========================================================================== */

(function () {
  var SC = window.SC;
  SC.api.ready.then(function () {
  var app = SC.app;
  var user = app.init("attendant");
  if (!user) return;

  var content = app.content();
  var shop = app.shop;
  if (!shop) {
    app.render(app.panel({
      body: SC.ui.empty({
        icon: "fa-solid fa-store-slash",
        title: "No shop assigned",
        text: "Your attendant account is not linked to a shop yet. Ask the owner to invite you again.",
        action: '<a class="btn btn-brand btn-sm" href="' + SC.url("login.html") + '">Back to sign in</a>'
      })
    }));
    return;
  }

  var page = app.page;
  var shopId = shop.id;
  if (shop.status === "pending") {
    app.render(app.panel({
      body: SC.ui.empty({
        icon: "fa-solid fa-hourglass-half",
        title: "Shop awaiting approval",
        text: SC.escape(shop.name) + " is awaiting platform approval. The credit desk opens once an administrator approves the shop.",
        action: '<a class="btn btn-soft btn-sm" href="' + SC.url("index.html") + '">' + app.icon("fa-arrow-left") + "Back to public site</a>"
      })
    }));
    return;
  }
  var todayISO = SC.iso(new Date());

  /* ------------------------------------------------------------------ utils */

  function href(path) { return SC.url(path); }

  function detail(path, id) { return href(path) + "?id=" + encodeURIComponent(id); }

  function customerName(id) {
    var c = SC.data.customer(id);
    return c ? c.name : "Customer";
  }

  function customerOf(id) { return SC.data.customer(id) || {}; }

  function accountLabel(id) {
    var a = SC.data.account(id);
    return a ? a.ref : "—";
  }

  function accounts() { return SC.data.accountsForShop(shopId); }

  function openAccounts() { return accounts().filter(function (a) { return a.balance > 0.004; }); }

  function applications() { return SC.data.appsForShop(shopId); }

  function approved() { return applications().filter(function (a) { return a.status === "approved"; }); }

  function repayments() { return SC.data.repaymentsForShop(shopId); }

  function receipts() { return SC.data.receiptsForShop(shopId); }

  function customers() { return SC.data.shopCustomers(shopId); }

  function stats() { return SC.data.shopStats(shopId); }

  function isToday(value) { return SC.iso(value) === todayISO; }

  function isThisMonth(value) {
    var d = SC.toDate(value);
    var now = new Date();
    return !!d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }

  function openAccountsFor(customerId) {
    return SC.data.accountsForCustomer(customerId).filter(function (a) {
      return a.shopId === shopId && a.balance > 0.004;
    });
  }

  function monthly(count) {
    var reps = repayments();
    var accts = accounts();
    return SC.data.monthsBack(count || 6).map(function (m) {
      var collected = SC.sum(reps.filter(function (r) {
        var d = SC.toDate(r.date);
        return d && d >= m.start && d < m.end;
      }), "amount");
      var issued = SC.sum(accts.filter(function (a) {
        var d = SC.toDate(a.startDate);
        return d && d >= m.start && d < m.end;
      }), "principal");
      return { label: m.label, year: m.year, collected: collected, issued: issued };
    });
  }

  function lastPayment(customerId) {
    var list = SC.data.repaymentsForCustomer(customerId).filter(function (r) { return r.shopId === shopId; });
    return list[0] || null;
  }

  function emptyPage(title, text, icon, action) {
    return app.title(SC.escape(title), SC.escape(text)) +
      app.panel({ body: SC.ui.empty({ icon: icon || "fa-regular fa-folder-open", title: title, text: text, action: action }) });
  }

  function feedIcon(type) {
    return {
      application: "fa-file-signature",
      account: "fa-wallet",
      repayment: "fa-hand-holding-dollar",
      customer: "fa-user",
      user: "fa-user-tie",
      system: "fa-gear"
    }[type] || "fa-circle-info";
  }

  function typeLabel(type) { return type === "cash" ? "Cash loan" : "Goods credit"; }

  function methodLabel(method) { return SC.ui.methodLabel(method); }

  /* ------------------------------------------------------------------ shared UI */

  function accountPicker(title, onPick) {
    var list = openAccounts();
    if (!list.length) {
      SC.ui.toast("Nothing to collect", "Every credit account at " + shop.name + " is settled.", "info");
      return;
    }
    SC.ui.modal({
      title: title || "Record a repayment",
      size: "sm",
      body:
        '<label class="form-label" for="pick-account">Credit account <span class="req">*</span></label>' +
        '<select class="form-select" id="pick-account">' +
        list.map(function (a) {
          return '<option value="' + a.id + '">' + SC.escape(a.ref) + " · " + SC.escape(customerName(a.customerId)) + " · " + SC.money(a.balance) + "</option>";
        }).join("") +
        "</select>" +
        '<div class="mini-note mt-2">' + app.icon("fa-circle-info") + "Choose the account, then set the amount and method.</div>",
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Cancel</button>' +
        '<button class="btn btn-brand btn-sm" type="button" id="pick-continue">Continue</button>',
      onShown: function (m) {
        m.el.querySelector("#pick-continue").addEventListener("click", function () {
          var id = m.el.querySelector("#pick-account").value;
          m.hide();
          onPick(SC.data.account(id));
        });
      }
    });
  }

  function payAccount(accountId) {
    var account = SC.data.account(accountId);
    if (!account) { SC.ui.toast("Account not found", "Refresh and try again.", "error"); return; }
    app.paymentModal(account, { onDone: function () { renderPage(); } });
  }

  function issueApplication(applicationId) {
    var application = SC.data.application(applicationId);
    if (!application) { SC.ui.toast("Application not found", "Refresh and try again.", "error"); return; }
    if (application.status !== "approved") {
      SC.ui.toast("Not ready to issue", "Only approved applications can be issued. The owner makes the decision.", "info");
      return;
    }
    app.issueModal(application, { onDone: function () { renderPage(); } });
  }

  function remind(accountId) {
    SC.flows.sendReminder(accountId).then(function (result) {
      if (!result.ok) { SC.ui.toast("Could not send reminder", result.error, "error"); return; }
      SC.ui.toast("Reminder sent", "The customer will see it in their portal.", "success");
    });
  }

  function viewApplication(applicationId) {
    var a = SC.data.application(applicationId);
    if (!a) return;
    var customer = customerOf(a.customerId);
    var total = SC.finance.totalPayable(a.amount, a.interestRate, a.termMonths);
    var items = a.items && a.items.length
      ? '<div class="table-shell"><table class="item-lines"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Line total</th></tr></thead><tbody>' +
        a.items.map(function (it) {
          return "<tr><td>" + SC.escape(it.name) + '</td><td class="num">' + it.qty + '</td><td class="num">' + SC.money(it.unitPrice) + '</td><td class="num">' + SC.money(it.qty * it.unitPrice) + "</td></tr>";
        }).join("") +
        "</tbody></table></div>"
      : '<div class="callout info">' + app.icon("fa-money-bill-transfer") + "<div>Cash loan of <strong>" + SC.money(a.amount) + "</strong> requested.</div></div>";

    SC.ui.modal({
      title: "Application " + SC.escape(a.ref),
      size: "lg",
      body:
        '<div class="d-flex justify-content-between align-items-start gap-3 flex-wrap mb-3">' +
        "<div>" + SC.ui.person(customer.name || "Customer", customer.phone || "", { size: "md" }) +
        '<div class="text-micro text-faint mt-1">' + SC.escape(a.ref) + " · submitted " + SC.formatDate(a.createdAt) + "</div></div>" +
        '<div class="text-end"><div class="text-micro text-faint text-uppercase" style="letter-spacing:.1em">Requested</div>' +
        '<div class="amount-display">' + SC.money(a.amount) + "</div>" +
        '<div class="d-flex gap-2 justify-content-end mt-1">' + SC.ui.typeBadge(a.type) + SC.ui.statusBadge(a.status) + "</div></div></div>" +
        '<div class="divider-label">Purpose</div><p class="text-muted-2">' + SC.escape(a.purpose || "No purpose recorded.") + "</p>" +
        (a.items && a.items.length ? '<div class="divider-label">Items</div>' + items : items) +
        '<div class="row g-3 mt-3">' +
        '<div class="col-sm-6"><div class="mini-stat"><span class="ms-label">Term</span><span class="ms-value">' + SC.pluralize(a.termMonths, "month") + "</span></div></div>" +
        '<div class="col-sm-6"><div class="mini-stat"><span class="ms-label">Interest</span><span class="ms-value">' + a.interestRate + "% p.a.</span></div></div>" +
        '<div class="col-sm-6"><div class="mini-stat"><span class="ms-label">Total payable</span><span class="ms-value">' + SC.money(total) + "</span></div></div>" +
        '<div class="col-sm-6"><div class="mini-stat"><span class="ms-label">Decision note</span><span class="ms-value">' + SC.escape(a.decisionNote || "—") + "</span></div></div>" +
        "</div>",
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Close</button>' +
        (a.status === "approved" ? '<button class="btn btn-brand btn-sm" type="button" id="view-issue">' + app.icon("fa-truck-fast") + "Issue credit</button>" : ""),
      onShown: function (m) {
        var issue = m.el.querySelector("#view-issue");
        if (issue) issue.addEventListener("click", function () { m.hide(); issueApplication(a.id); });
      }
    });
  }

  function viewCustomer(customerId) {
    var c = SC.data.customer(customerId);
    if (!c) return;
    var accts = SC.data.accountsForCustomer(c.id).filter(function (a) { return a.shopId === shopId; });
    var open = accts.filter(function (a) { return a.balance > 0.004; });
    var payments = SC.data.repaymentsForCustomer(c.id).filter(function (r) { return r.shopId === shopId; }).slice(0, 5);
    var rows = accts.length
      ? '<div class="table-shell"><table class="data-table"><thead><tr><th>Account</th><th>Type</th><th class="num">Balance</th><th>Status</th><th class="num"></th></tr></thead><tbody>' +
        accts.map(function (a) {
          return "<tr><td>" + SC.escape(a.ref) + '</td><td>' + SC.ui.typeBadge(a.type) + '</td><td class="num"><strong>' + SC.money(a.balance) + "</strong></td><td>" + SC.ui.statusBadge(a.status) + "</td>" +
            '<td class="num">' + (a.balance > 0.004 ? '<button class="btn btn-soft btn-sm" type="button" data-modal-pay="' + a.id + '">' + app.icon("fa-hand-holding-dollar") + "Record</button>" : "") + "</td></tr>";
        }).join("") + "</tbody></table></div>"
      : SC.ui.empty({ icon: "fa-solid fa-wallet", title: "No credit accounts", text: "This customer has not opened credit at your shop." });

    var payRows = payments.length
      ? '<div class="table-shell"><table class="data-table"><thead><tr><th>Payment</th><th>Method</th><th class="num">Amount</th><th class="num">Date</th></tr></thead><tbody>' +
        payments.map(function (r) {
          return "<tr><td>" + SC.escape(r.ref) + "</td><td>" + SC.ui.methodBadge(r.method) + '</td><td class="num">' + SC.money(r.amount) + '</td><td class="num text-faint">' + SC.formatDate(r.date) + "</td></tr>";
        }).join("") + "</tbody></table></div>"
      : '<p class="text-small text-muted-2 mb-0">No payments recorded at this shop yet.</p>';

    SC.ui.modal({
      title: "Customer record",
      size: "lg",
      body:
        '<div class="d-flex justify-content-between align-items-start gap-3 flex-wrap mb-3">' +
        "<div>" + SC.ui.person(c.name, c.phone || "", { size: "md" }) +
        '<div class="text-micro text-faint mt-1">' + SC.escape(c.email || "No email") + " · joined " + SC.formatDate(c.joinedAt) + "</div></div>" +
        '<div class="text-end"><div class="text-micro text-faint text-uppercase" style="letter-spacing:.1em">Outstanding here</div>' +
        '<div class="amount-display">' + SC.money(SC.sum(open, "balance")) + "</div>" +
        '<div class="text-micro text-faint">' + SC.pluralize(open.length, "open account") + "</div></div></div>" +
        '<div class="row g-3 mb-3">' +
        '<div class="col-sm-4"><div class="mini-stat"><span class="ms-label">Credit limit</span><span class="ms-value">' + SC.money(c.creditLimit) + "</span></div></div>" +
        '<div class="col-sm-4"><div class="mini-stat"><span class="ms-label">Accounts here</span><span class="ms-value">' + accts.length + "</span></div></div>" +
        '<div class="col-sm-4"><div class="mini-stat"><span class="ms-label">Occupation</span><span class="ms-value">' + SC.escape(c.occupation || "—") + "</span></div></div>" +
        "</div>" +
        '<div class="divider-label">Credit accounts</div>' + rows +
        '<div class="divider-label mt-3">Recent payments</div>' + payRows,
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Close</button>',
      onShown: function (m) {
        SC.$$("[data-modal-pay]", m.el).forEach(function (btn) {
          btn.addEventListener("click", function () {
            var accountId = btn.getAttribute("data-modal-pay");
            m.hide();
            payAccount(accountId);
          });
        });
      }
    });
  }

  /* ------------------------------------------------------------------- pages */

  function dashboard() {
    var s = stats();
    var ap = approved();
    var overdue = openAccounts().filter(function (a) { return a.status === "overdue"; });
    var todayReps = repayments().filter(function (r) { return isToday(r.date); });
    var todayAmount = SC.sum(todayReps, "amount");
    var series = monthly(6);
    var logs = SC.data.shopLogs(shopId).slice(0, 6);
    var hour = new Date().getHours();
    var greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

    var ready = ap.slice(0, 4).map(function (a) {
      return (
        '<div class="attention-item">' +
        '<span class="ai-icon">' + app.icon("fa-truck-fast") + "</span>" +
        '<div class="flex-grow-1"><div class="ai-title">' + SC.escape(customerName(a.customerId)) + " · " + SC.money(a.amount) + "</div>" +
        '<div class="ai-sub">' + SC.escape(typeLabel(a.type)) + " approved " + SC.escape(SC.timeAgo(a.decidedAt || a.createdAt)) + "</div></div>" +
        '<button class="btn btn-soft btn-sm" type="button" data-att-action="issue" data-id="' + a.id + '">Issue</button></div>'
      );
    }).join("");
    if (!ready) ready = SC.ui.empty({ icon: "fa-solid fa-circle-check", title: "No approvals waiting", text: "Approved applications will appear here for issuance." });

    var followUps = overdue.slice(0, 4).map(function (a) {
      return (
        '<div class="attention-item danger">' +
        '<span class="ai-icon">' + app.icon("fa-triangle-exclamation") + "</span>" +
        '<div class="flex-grow-1"><div class="ai-title">' + SC.escape(customerName(a.customerId)) + " · " + SC.money(a.balance) + "</div>" +
        '<div class="ai-sub">' + SC.escape(a.ref) + " · " + SC.daysOverdue(a.nextDueDate) + " days past due</div></div>" +
        '<button class="btn btn-soft btn-sm" type="button" data-att-action="pay" data-id="' + a.id + '">Collect</button></div>'
      );
    }).join("");
    if (!followUps) followUps = SC.ui.empty({ icon: "fa-solid fa-circle-check", title: "Nothing overdue", text: "Every account is up to date." });

    var recent = repayments().slice(0, 5).map(function (r) {
      return (
        "<tr>" +
        "<td>" + SC.ui.person(customerName(r.customerId), SC.escape(r.ref)) + "</td>" +
        '<td class="cell-sub">' + SC.escape(accountLabel(r.accountId)) + "</td>" +
        "<td>" + SC.ui.methodBadge(r.method) + "</td>" +
        '<td class="num"><strong>' + SC.money(r.amount) + "</strong></td>" +
        '<td class="num text-faint">' + SC.formatDate(r.date) + "</td>" +
        '<td class="num"><button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-att-action="receipt" data-id="' + r.receiptId + '" aria-label="View receipt" title="View receipt"><i class="fa-regular fa-receipt"></i></button></td></tr>'
      );
    }).join("");
    if (!recent) recent = app.emptyRow(6, { title: "No payments yet", text: "Use Record repayment to take the first payment." });

    var activity = logs.map(function (l) {
      return (
        '<div class="feed-item"><span class="feed-icon">' + app.icon(feedIcon(l.type)) + "</span>" +
        '<div class="feed-body"><div class="feed-title">' + SC.escape(l.action) + "</div>" +
        '<div class="feed-meta">' + SC.escape(l.detail) + " · " + SC.escape(SC.timeAgo(l.date)) + "</div></div></div>"
      );
    }).join("");
    if (!activity) activity = SC.ui.empty({ icon: "fa-regular fa-clock", title: "No activity yet", text: "Issuances and payments will show up here." });

    return app.title(greeting + ", " + SC.escape(user.name.split(" ")[0]), SC.formatDate(new Date(), "long") + " · The credit desk at " + SC.escape(shop.name) + ".",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-att-action="add-customer">' + app.icon("fa-user-plus") + "Add customer</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-att-action="pay-picker">' + app.icon("fa-hand-holding-dollar") + "Record repayment</button>") +
      '<div class="dash-hero">' +
      '<div><div class="dh-kicker">Desk snapshot</div>' +
      "<h2>" + SC.money(todayAmount) + " collected today across " + SC.pluralize(todayReps.length, "payment") + ".</h2>" +
      "<p>" + SC.money(s.outstanding) + " is still outstanding across " + SC.pluralize(s.activeAccounts, "active account") + ". " +
      (ap.length ? SC.pluralize(ap.length, "approval") + " waiting to be issued." : "No approved credit is waiting.") + "</p>" +
      '<div class="dh-actions">' +
      '<a class="btn btn-emerald btn-sm" href="' + href("attendant/issue-credit.html") + '">' + app.icon("fa-truck-fast") + "Issuance queue</a>" +
      '<button class="btn btn-light-brand btn-sm" type="button" data-att-action="pay-picker">' + app.icon("fa-hand-holding-dollar") + "Take a payment</button>" +
      "</div></div>" +
      '<div class="dh-side"><div class="hd-label">Collected this month</div><div class="hd-value">' + SC.money(s.collectedMonth) + "</div>" +
      '<div class="hd-sub">' + SC.pluralize(receipts().length, "receipt") + " issued in total</div></div></div>" +
      app.statGrid([
        { label: "Collected today", value: SC.money(todayAmount), icon: "fa-solid fa-hand-holding-dollar", tone: "", meta: SC.pluralize(todayReps.length, "payment") + " received" },
        { label: "Awaiting issuance", value: ap.length, icon: "fa-solid fa-truck-fast", tone: "sand", meta: SC.money(SC.sum(ap, "amount")) + " approved" },
        { label: "Overdue balance", value: SC.money(s.overdueAmount), icon: "fa-solid fa-triangle-exclamation", tone: "danger", meta: SC.pluralize(overdue.length, "account") + " to follow up" },
        { label: "Customers", value: s.customers, icon: "fa-solid fa-users", tone: "info", meta: "At your counter" }
      ]) +
      '<div class="dash-grid mt-3">' +
      '<div class="dash-stack">' +
      app.chartPanel({
        title: "Desk flow",
        sub: "Collected and issued over the last six months",
        canvas: "chart-att-flow",
        legend: app.legend([{ label: "Collected", color: SC.charts.palette.emerald }, { label: "Credit issued", color: SC.charts.palette.gold }])
      }) +
      app.panel({
        title: "Ready to issue",
        sub: "Approved by the owner and waiting at the counter.",
        actions: '<a class="btn btn-ghost btn-sm" href="' + href("attendant/issue-credit.html") + '">Open queue ' + app.icon("fa-arrow-right") + "</a>",
        flush: true,
        body: ready
      }) +
      app.panel({
        title: "Recent payments",
        sub: "The latest money through the till.",
        actions: '<a class="btn btn-ghost btn-sm" href="' + href("attendant/repayments.html") + '">All payments ' + app.icon("fa-arrow-right") + "</a>",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Customer</th><th>Account</th><th>Method</th><th class="num">Amount</th><th class="num">Date</th><th class="num"></th></tr></thead><tbody>' + recent + "</tbody></table></div>"
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Today at the desk",
        sub: "Shortcuts for the counter.",
        body:
          '<div class="mini-stat"><span class="ms-label">Payments today</span><span class="ms-value">' + SC.money(todayAmount) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Approvals waiting</span><span class="ms-value">' + ap.length + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Open accounts</span><span class="ms-value">' + openAccounts().length + "</span></div>" +
          '<div class="d-grid gap-2 mt-3">' +
          '<button class="btn btn-brand btn-sm" type="button" data-att-action="pay-picker">' + app.icon("fa-hand-holding-dollar") + "Record repayment</button>" +
          '<button class="btn btn-outline-brand btn-sm" type="button" data-att-action="add-customer">' + app.icon("fa-user-plus") + "Add customer</button>" +
          '<a class="btn btn-ghost btn-sm" href="' + href("attendant/transactions.html") + '">' + app.icon("fa-arrow-right-arrow-left") + "View transaction ledger</a>" +
          "</div>"
      }) +
      app.panel({
        title: "Follow-ups",
        sub: "Past due accounts that need a conversation.",
        actions: '<a class="btn btn-ghost btn-sm" href="' + href("attendant/repayments.html") + '">All accounts ' + app.icon("fa-arrow-right") + "</a>",
        flush: true,
        body: followUps
      }) +
      app.panel({
        title: "Desk activity",
        sub: "What happened across this shop.",
        flush: true,
        body: '<div class="feed">' + activity + "</div>"
      }) +
      app.panel({
        title: "Portfolio mix",
        sub: "Outstanding by credit type",
        body:
          '<div class="chart-wrap chart-sm"><canvas id="chart-att-mix" role="img" aria-label="Outstanding balance by credit type"></canvas></div>' +
          '<div class="d-flex justify-content-between mt-3 small"><span class="text-muted-2">Goods credit</span><strong>' + SC.money(s.goodsExposure) + "</strong></div>" +
          '<div class="d-flex justify-content-between mt-1 small"><span class="text-muted-2">Cash loans</span><strong>' + SC.money(s.cashExposure) + "</strong></div>"
      }) +
      "</div></div>";
  }

  function customersPage() {
    var list = customers();
    var accts = accounts();
    var totalOutstanding = SC.sum(accts.filter(function (a) { return a.balance > 0.004; }), "balance");

    return app.title("Customers", "The credit book at " + SC.escape(shop.name) + ". Look up a balance, take a payment or add someone new.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-att-action="export-customers">' + app.icon("fa-file-csv") + "Export</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-att-action="add-customer">' + app.icon("fa-user-plus") + "Add customer</button>") +
      app.statGrid([
        { label: "Customers", value: list.length, icon: "fa-solid fa-users" },
        { label: "With open credit", value: list.filter(function (c) { return openAccountsFor(c.id).length; }).length, icon: "fa-solid fa-wallet", tone: "info" },
        { label: "Overdue customers", value: list.filter(function (c) { return openAccountsFor(c.id).some(function (a) { return a.status === "overdue"; }); }).length, icon: "fa-solid fa-triangle-exclamation", tone: "danger" },
        { label: "Outstanding", value: SC.money(totalOutstanding), icon: "fa-solid fa-file-invoice-dollar", tone: "sand" }
      ]) +
      '<div class="mt-3">' + app.tablePanel({
        id: "att-customers",
        title: "Customer directory",
        sub: "Open a customer record to see accounts and recent payments.",
        searchPlaceholder: "Search name, phone or email…",
        filters: [{
          id: "standing",
          label: "Standing",
          options: [
            { value: "all", label: "All customers" },
            { value: "open", label: "With open credit" },
            { value: "overdue", label: "Overdue" },
            { value: "clear", label: "Settled" }
          ],
          match: function (c, value) {
            var open = openAccountsFor(c.id);
            if (value === "open") return open.length > 0;
            if (value === "overdue") return open.some(function (a) { return a.status === "overdue"; });
            if (value === "clear") return open.length === 0;
            return true;
          }
        }],
        perPage: 10,
        columns: [
          { label: "Customer" },
          { label: "Contact" },
          { label: "Open accounts", className: "num" },
          { label: "Outstanding", className: "num" },
          { label: "Last payment", className: "num" },
          { label: "Standing" },
          { label: "", className: "num" }
        ],
        rows: list,
        searchText: function (c) { return [c.name, c.phone, c.email, c.occupation].join(" "); },
        renderRow: function (c) {
          var open = openAccountsFor(c.id);
          var balance = SC.sum(open, "balance");
          var overdue = open.some(function (a) { return a.status === "overdue"; });
          var last = lastPayment(c.id);
          return (
            "<tr>" +
            "<td>" + SC.ui.person(c.name, SC.escape(c.phone || "")) + "</td>" +
            '<td class="cell-sub">' + SC.escape(c.email || c.occupation || "—") + "</td>" +
            '<td class="num">' + open.length + "</td>" +
            '<td class="num"><strong>' + SC.money(balance) + "</strong></td>" +
            '<td class="num text-faint">' + (last ? SC.money(last.amount) + " · " + SC.formatDate(last.date) : "—") + "</td>" +
            "<td>" + (overdue ? '<span class="badge-status is-overdue">Overdue</span>' : open.length ? '<span class="badge-status is-active">Current</span>' : '<span class="badge-status is-closed">Settled</span>') + "</td>" +
            '<td class="num"><span class="table-actions">' +
            '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-att-action="view-customer" data-id="' + c.id + '" aria-label="Open customer" title="Open customer"><i class="fa-solid fa-eye"></i></button>' +
            (open.length ? '<button class="btn btn-soft btn-sm" type="button" data-att-action="pay-customer" data-id="' + c.id + '">' + app.icon("fa-hand-holding-dollar") + "Record</button>" : "") +
            "</span></td></tr>"
          );
        },
        empty: { icon: "fa-solid fa-users", title: "No customers match", text: "Try another search or add the customer to the credit book.", action: '<button class="btn btn-brand btn-sm" type="button" data-att-action="add-customer">Add customer</button>' }
      }) + "</div>" +
      '<div class="grid-cards mt-3">' +
      app.panel({
        title: "At the counter",
        body: '<div class="timeline">' +
          '<div class="timeline-item is-done"><div class="ti-title">Find the customer</div><div class="ti-meta">Search the directory by name or phone number.</div></div>' +
          '<div class="timeline-item is-current"><div class="ti-title">Confirm the account</div><div class="ti-meta">Open the record to see balances, status and the last payment.</div></div>' +
          '<div class="timeline-item"><div class="ti-title">Record and issue a receipt</div><div class="ti-meta">Every payment produces a receipt the customer can reprint.</div></div>' +
          "</div>"
      }) +
      app.panel({
        title: "Credit book health",
        body: '<div class="mini-stat"><span class="ms-label">Accounts open</span><span class="ms-value">' + openAccounts().length + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Overdue accounts</span><span class="ms-value">' + openAccounts().filter(function (a) { return a.status === "overdue"; }).length + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Average balance</span><span class="ms-value">' + SC.money(openAccounts().length ? totalOutstanding / openAccounts().length : 0) + "</span></div>" +
          '<div class="mini-note mt-2">' + app.icon("fa-circle-info") + "Credit limits and approvals remain with the shop owner.</div>"
      }) +
      "</div>";
  }

  function issueCreditPage() {
    var apps = applications();
    var ap = approved();
    var issuedThisMonth = accounts().filter(function (a) { return isThisMonth(a.startDate); });

    var cards = ap.slice(0, 6).map(function (a) {
      var c = customerOf(a.customerId);
      return (
        '<div class="panel">' +
        '<div class="panel-body">' +
        '<div class="d-flex justify-content-between align-items-start gap-2 mb-3">' +
        '<div class="d-flex gap-3 align-items-center">' + SC.ui.avatar(c.name || "Customer", { size: "md" }) +
        '<div><div style="font-family:var(--font-display);font-size:1rem;font-weight:600;color:var(--ink)">' + SC.escape(c.name || "Customer") + "</div>" +
        '<div class="text-micro text-faint">' + SC.escape(a.ref) + " · " + SC.escape(SC.timeAgo(a.decidedAt || a.createdAt)) + "</div></div></div>" +
        SC.ui.typeBadge(a.type) + "</div>" +
        '<div class="amount-display">' + SC.money(a.amount) + "</div>" +
        '<div class="text-micro text-faint mt-1">' + SC.pluralize(a.termMonths, "month") + " · " + SC.money(SC.finance.totalPayable(a.amount, a.interestRate, a.termMonths)) + " total payable</div>" +
        '<p class="text-small text-muted-2 mt-2 mb-3">' + SC.escape(a.purpose || "No purpose recorded.") + "</p>" +
        '<div class="d-flex gap-2">' +
        '<button class="btn btn-brand btn-sm flex-grow-1" type="button" data-att-action="issue" data-id="' + a.id + '">' + app.icon("fa-truck-fast") + "Issue credit</button>" +
        '<button class="btn btn-ghost btn-sm" type="button" data-att-action="view-app" data-id="' + a.id + '" aria-label="View application" title="View application"><i class="fa-solid fa-eye"></i></button>' +
        "</div></div></div>"
      );
    }).join("");

    return app.title("Credit issuance", "Issue approved credit at the counter. Decisions stay with the shop owner.",
        '<a class="btn btn-outline-brand btn-sm" href="' + href("attendant/repayments.html") + '">' + app.icon("fa-hand-holding-dollar") + "Record repayment</a>" +
        '<button class="btn btn-brand btn-sm" type="button" data-att-action="export-applications">' + app.icon("fa-file-csv") + "Export queue</button>") +
      app.statGrid([
        { label: "Awaiting issuance", value: ap.length, icon: "fa-solid fa-truck-fast", tone: "sand", meta: SC.money(SC.sum(ap, "amount")) + " approved" },
        { label: "Issued this month", value: issuedThisMonth.length, icon: "fa-solid fa-circle-check", tone: "", meta: SC.money(SC.sum(issuedThisMonth, "principal")) + " disbursed" },
        { label: "Pending decisions", value: apps.filter(function (a) { return a.status === "pending"; }).length, icon: "fa-solid fa-hourglass-half", tone: "info", meta: "With the owner" },
        { label: "Declined", value: apps.filter(function (a) { return a.status === "rejected"; }).length, icon: "fa-solid fa-circle-xmark", tone: "danger", meta: "All time" }
      ]) +
      (ap.length
        ? '<div class="d-flex justify-content-between align-items-end mt-3 mb-2"><div><div class="text-micro text-faint text-uppercase" style="letter-spacing:.1em">Approved and waiting</div>' +
          '<h2 style="font-family:var(--font-display);font-size:1.25rem;font-weight:600;color:var(--forest-900);margin:.15rem 0 0">Ready to hand over</h2></div>' +
          '<span class="chip">' + app.icon("fa-truck-fast") + ap.length + "</span></div>" +
          '<div class="grid-cards">' + cards + "</div>"
        : app.panel({
          className: "mt-3",
          body: SC.ui.empty({ icon: "fa-solid fa-circle-check", title: "The queue is clear", text: "There are no approved applications waiting for issuance right now." })
        })) +
      '<div class="callout info mt-3">' + app.icon("fa-shield-halved") + "<div><strong>Before you issue:</strong> confirm the customer's identity, check the approved amount and term, and hand over the goods or funds in front of them. Issuing creates a credit account and a repayment schedule.</div></div>" +
      '<div class="mt-3">' + app.tablePanel({
        id: "att-apps",
        title: "Application queue",
        sub: "Approved applications can be issued here. Pending requests are waiting for the owner.",
        searchPlaceholder: "Search customer, reference, purpose…",
        filters: [app.statusFilter(), app.typeFilter()],
        perPage: 10,
        columns: [
          { label: "Customer" },
          { label: "Reference" },
          { label: "Type" },
          { label: "Purpose" },
          { label: "Term", className: "num" },
          { label: "Amount", className: "num" },
          { label: "Status" },
          { label: "", className: "num" }
        ],
        rows: apps,
        searchText: function (a) { return [a.ref, customerName(a.customerId), a.type, a.purpose, a.status].join(" "); },
        renderRow: function (a) {
          return (
            "<tr>" +
            "<td>" + SC.ui.person(customerName(a.customerId), SC.escape(SC.timeAgo(a.createdAt))) + "</td>" +
            '<td class="cell-sub">' + SC.escape(a.ref) + "</td>" +
            "<td>" + SC.ui.typeBadge(a.type) + "</td>" +
            '<td class="cell-sub" style="max-width:190px">' + SC.escape(a.purpose || "—") + "</td>" +
            '<td class="num">' + a.termMonths + " mo</td>" +
            '<td class="num"><strong>' + SC.money(a.amount) + "</strong></td>" +
            "<td>" + SC.ui.statusBadge(a.status) + "</td>" +
            '<td class="num"><span class="table-actions">' +
            '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-att-action="view-app" data-id="' + a.id + '" aria-label="View application" title="View application"><i class="fa-solid fa-eye"></i></button>' +
            (a.status === "approved" ? '<button class="btn btn-soft btn-sm" type="button" data-att-action="issue" data-id="' + a.id + '">' + app.icon("fa-truck-fast") + "Issue</button>" : "") +
            "</span></td></tr>"
          );
        },
        empty: { icon: "fa-solid fa-file-signature", title: "No applications match", text: "Try another filter or check back once the owner decides." }
      }) + "</div>";
  }

  function repaymentsPage() {
    var s = stats();
    var open = openAccounts();
    var reps = repayments();
    var todayReps = reps.filter(function (r) { return isToday(r.date); });
    var methods = {};
    reps.forEach(function (r) { methods[r.method] = (methods[r.method] || 0) + Number(r.amount); });

    var recent = reps.slice(0, 8).map(function (r) {
      return (
        "<tr>" +
        "<td>" + SC.ui.person(customerName(r.customerId), SC.escape(r.ref)) + "</td>" +
        '<td class="cell-sub">' + SC.escape(accountLabel(r.accountId)) + "</td>" +
        "<td>" + SC.ui.methodBadge(r.method) + "</td>" +
        '<td class="num"><strong>' + SC.money(r.amount) + "</strong></td>" +
        '<td class="num text-faint">' + SC.formatDate(r.date) + "</td>" +
        '<td class="num"><span class="table-actions">' +
        '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-att-action="receipt" data-id="' + r.receiptId + '" aria-label="View receipt" title="View receipt"><i class="fa-regular fa-receipt"></i></button>' +
        '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-att-action="print-receipt" data-id="' + r.receiptId + '" aria-label="Print receipt" title="Print receipt"><i class="fa-solid fa-print"></i></button>' +
        "</span></td></tr>"
      );
    }).join("");

    return app.title("Repayments", "Take payments, issue receipts and keep the book moving.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-att-action="export-repayments">' + app.icon("fa-file-csv") + "Export</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-att-action="pay-picker">' + app.icon("fa-hand-holding-dollar") + "Record repayment</button>") +
      app.statGrid([
        { label: "Collected today", value: SC.money(SC.sum(todayReps, "amount")), icon: "fa-solid fa-calendar-check", tone: "", meta: SC.pluralize(todayReps.length, "payment") + " today" },
        { label: "Collected this month", value: SC.money(s.collectedMonth), icon: "fa-solid fa-hand-holding-dollar", tone: "info", meta: "Across all methods" },
        { label: "Collected all time", value: SC.money(s.collectedTotal), icon: "fa-solid fa-sack-dollar", tone: "sand", meta: SC.pluralize(reps.length, "payment") + " recorded" },
        { label: "Open accounts", value: open.length, icon: "fa-solid fa-wallet", tone: "", meta: SC.money(s.outstanding) + " outstanding" }
      ]) +
      '<div class="grid-cards mt-3 mb-3">' +
      ["cash", "mobile", "bank", "card"].map(function (m) {
        return '<div class="panel"><div class="panel-body d-flex align-items-center gap-3">' +
          '<span class="icon-square">' + app.icon(SC.ui.methodIcon(m)) + "</span><div><div class=\"text-micro text-faint text-uppercase\" style=\"letter-spacing:.1em\">" + methodLabel(m) + "</div>" +
          '<div style="font-family:var(--font-display);font-size:1.35rem;font-weight:600;color:var(--forest-900)">' + SC.money(methods[m] || 0) + "</div></div></div></div>";
      }).join("") +
      "</div>" +
      app.tablePanel({
        id: "att-open",
        title: "Accounts to collect",
        sub: "Open balances at this shop. Record a payment or send a friendly reminder.",
        searchPlaceholder: "Search customer, account or purpose…",
        filters: [app.accountStatusFilter(), app.typeFilter()],
        perPage: 10,
        columns: [
          { label: "Customer" },
          { label: "Account" },
          { label: "Type" },
          { label: "Balance", className: "num" },
          { label: "Next due", className: "num" },
          { label: "Status" },
          { label: "", className: "num" }
        ],
        rows: open,
        searchText: function (a) { return [a.ref, customerName(a.customerId), a.type, a.purpose, a.status].join(" "); },
        renderRow: function (a) {
          return (
            "<tr>" +
            "<td>" + SC.ui.person(customerName(a.customerId), SC.escape(a.ref)) + "</td>" +
            '<td class="cell-sub">' + SC.escape(a.purpose || "Credit facility") + "</td>" +
            "<td>" + SC.ui.typeBadge(a.type) + "</td>" +
            '<td class="num"><strong>' + SC.money(a.balance) + "</strong></td>" +
            '<td class="num ' + (a.status === "overdue" ? "text-danger" : "text-faint") + '">' + (a.nextDueDate ? SC.formatDate(a.nextDueDate) : "—") + "</td>" +
            "<td>" + SC.ui.statusBadge(a.status) + "</td>" +
            '<td class="num"><span class="table-actions">' +
            '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-att-action="remind" data-id="' + a.id + '" aria-label="Send reminder" title="Send reminder"><i class="fa-solid fa-bell"></i></button>' +
            '<button class="btn btn-soft btn-sm" type="button" data-att-action="pay" data-id="' + a.id + '">' + app.icon("fa-hand-holding-dollar") + "Record</button>" +
            "</span></td></tr>"
          );
        },
        empty: { icon: "fa-solid fa-circle-check", title: "Nothing left to collect", text: "Every credit account at this shop is settled." }
      }) +
      '<div class="mt-3">' + app.panel({
        title: "Recent payments",
        sub: "The last eight payments through the till.",
        actions: '<button class="btn btn-ghost btn-sm" type="button" data-att-action="export-repayments">' + app.icon("fa-file-csv") + "Export</button>",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Customer</th><th>Account</th><th>Method</th><th class="num">Amount</th><th class="num">Date</th><th class="num"></th></tr></thead><tbody>' +
          (recent || app.emptyRow(6, { title: "No payments yet", text: "Take the first payment to start the log." })) + "</tbody></table></div>"
      }) + "</div>";
  }

  function transactionsPage() {
    var reps = repayments();
    var accts = accounts();
    var ledger = [];

    reps.forEach(function (r) {
      ledger.push({
        kind: "repayment",
        date: r.date,
        customerId: r.customerId,
        ref: r.ref,
        accountId: r.accountId,
        description: "Repayment · " + methodLabel(r.method),
        type: "payment",
        amount: r.amount,
        direction: "in",
        receiptId: r.receiptId
      });
    });
    accts.forEach(function (a) {
      ledger.push({
        kind: "issuance",
        date: a.startDate,
        customerId: a.customerId,
        ref: a.ref,
        accountId: a.id,
        description: "Credit issued · " + typeLabel(a.type),
        type: a.type,
        amount: a.principal,
        direction: "out"
      });
    });
    ledger.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });

    var totalIn = SC.sum(ledger.filter(function (t) { return t.direction === "in"; }), "amount");
    var totalOut = SC.sum(ledger.filter(function (t) { return t.direction === "out"; }), "amount");
    var net = SC.round2(totalIn - totalOut);

    return app.title("Transactions", "One ledger for money in and credit out at " + SC.escape(shop.name) + ".",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-att-action="export-transactions">' + app.icon("fa-file-csv") + "Export</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-att-action="print-ledger">' + app.icon("fa-print") + "Print ledger</button>") +
      app.statGrid([
        { label: "Money in", value: SC.money(totalIn), icon: "fa-solid fa-arrow-down-long", tone: "", meta: SC.pluralize(reps.length, "repayment") },
        { label: "Credit out", value: SC.money(totalOut), icon: "fa-solid fa-arrow-up-long", tone: "sand", meta: SC.pluralize(accts.length, "account") + " issued" },
        { label: "Net position", value: SC.money(net), icon: "fa-solid fa-scale-balanced", tone: net >= 0 ? "info" : "danger", meta: "Collected less credit issued" },
        { label: "Transactions", value: ledger.length, icon: "fa-solid fa-arrow-right-arrow-left", tone: "", meta: "Across the ledger" }
      ]) +
      app.chartPanel({
        className: "mt-3",
        title: "Money through the desk",
        sub: "Repayments in and credit out, last six months",
        canvas: "chart-att-ledger",
        legend: app.legend([{ label: "Money in", color: SC.charts.palette.emerald }, { label: "Credit out", color: SC.charts.palette.gold }])
      }) +
      '<div class="mt-3">' + app.tablePanel({
        id: "att-ledger",
        title: "Transaction ledger",
        sub: "Repayments increase cash; credit issued is money leaving the till.",
        searchPlaceholder: "Search customer, reference or description…",
        filters: [{
          id: "kind",
          label: "Entry",
          options: [
            { value: "all", label: "All entries" },
            { value: "repayment", label: "Repayments" },
            { value: "issuance", label: "Credit issued" }
          ],
          match: function (t, value) { return value === "all" || t.kind === value; }
        }],
        perPage: 12,
        columns: [
          { label: "Date", className: "num" },
          { label: "Entry" },
          { label: "Customer" },
          { label: "Reference" },
          { label: "Detail" },
          { label: "Direction" },
          { label: "Amount", className: "num" },
          { label: "", className: "num" }
        ],
        rows: ledger,
        searchText: function (t) { return [t.ref, customerName(t.customerId), t.description, t.kind].join(" "); },
        renderRow: function (t) {
          return (
            "<tr>" +
            '<td class="num text-faint">' + SC.formatDate(t.date) + "</td>" +
            "<td>" + (t.kind === "repayment" ? '<span class="badge-status is-active">Repayment</span>' : '<span class="badge-status is-pending">Credit issued</span>') + "</td>" +
            "<td>" + SC.ui.person(customerName(t.customerId), "") + "</td>" +
            '<td class="cell-sub">' + SC.escape(t.ref) + "</td>" +
            '<td class="cell-sub">' + SC.escape(t.description) + "</td>" +
            '<td><span class="text-micro ' + (t.direction === "in" ? "text-brand" : "text-muted-2") + '">' + (t.direction === "in" ? "Money in" : "Credit out") + "</span></td>" +
            '<td class="num"><strong style="color:' + (t.direction === "in" ? "var(--emerald-700)" : "var(--ink)") + '">' + (t.direction === "in" ? "+" : "−") + SC.money(t.amount) + "</strong></td>" +
            '<td class="num">' + (t.receiptId ? '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-att-action="receipt" data-id="' + t.receiptId + '" aria-label="View receipt" title="View receipt"><i class="fa-regular fa-receipt"></i></button>' : "") + "</td></tr>"
          );
        },
        empty: { icon: "fa-solid fa-arrow-right-arrow-left", title: "No transactions match", text: "Adjust the search or entry filter." }
      }) + "</div>";
  }

  /* ---------------------------------------------------------------- actions */

  function exportCustomers() {
    var rows = customers().map(function (c) {
      var open = openAccountsFor(c.id);
      return [c.id, c.name, c.phone, c.email, c.occupation, c.address, c.status, open.length, SC.sum(open, "balance"), c.creditLimit, c.joinedAt];
    });
    SC.ui.exportCSV("customers-" + SC.iso(new Date()) + ".csv", ["Customer ID", "Name", "Phone", "Email", "Occupation", "Address", "Status", "Open accounts", "Outstanding (TZS)", "Credit limit (TZS)", "Joined"], rows);
  }

  function exportRepayments() {
    var rows = repayments().map(function (r) {
      return [r.id, r.ref, r.customerId, customerName(r.customerId), r.accountId, accountLabel(r.accountId), r.amount, r.principalPortion, r.interestPortion, r.method, r.date, r.recordedBy, r.note || "", r.receiptId || ""];
    });
    SC.ui.exportCSV("repayments-" + SC.iso(new Date()) + ".csv", ["Payment ID", "Payment", "Customer ID", "Customer", "Account ID", "Account", "Amount (TZS)", "Principal (TZS)", "Interest (TZS)", "Method", "Date", "Recorded by", "Note", "Receipt ID"], rows);
  }

  function exportApplications() {
    var rows = applications().map(function (a) {
      return [a.id, a.ref, a.customerId, customerName(a.customerId), a.type, a.purpose, a.amount, JSON.stringify(a.items || []), a.termMonths, a.interestRate, a.channel, a.status, a.createdAt, a.decidedAt || "", a.reviewedBy || "", a.decisionNote || "", a.issuedAt || "", a.dueDate || ""];
    });
    SC.ui.exportCSV("issuance-queue-" + SC.iso(new Date()) + ".csv", ["Application ID", "Reference", "Customer ID", "Customer", "Type", "Purpose", "Amount (TZS)", "Items", "Term months", "Interest rate", "Channel", "Status", "Submitted", "Decided", "Reviewed by", "Decision note", "Issued", "Due date"], rows);
  }

  function ledgerRows() {
    var reps = repayments().map(function (r) {
      return { date: r.date, id: r.id, kind: "Repayment", customerId: r.customerId, customer: customerName(r.customerId), accountId: r.accountId, account: accountLabel(r.accountId), ref: r.ref, detail: methodLabel(r.method), direction: "In", amount: r.amount, note: r.note || "", receiptId: r.receiptId || "" };
    });
    var issued = accounts().map(function (a) {
      return { date: a.startDate, id: a.id, kind: "Credit issued", customerId: a.customerId, customer: customerName(a.customerId), accountId: a.id, account: a.ref, ref: a.ref, detail: typeLabel(a.type), direction: "Out", amount: a.principal, note: a.purpose || "", receiptId: "" };
    });
    return reps.concat(issued).sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }

  function exportTransactions() {
    SC.ui.exportCSV(
      "transactions-" + SC.iso(new Date()) + ".csv",
      ["Date", "Entry ID", "Entry", "Customer ID", "Customer", "Account ID", "Account", "Reference", "Detail", "Direction", "Amount (TZS)", "Note", "Receipt ID"],
      ledgerRows().map(function (r) { return [r.date, r.id, r.kind, r.customerId, r.customer, r.accountId, r.account, r.ref, r.detail, r.direction, r.amount, r.note, r.receiptId]; })
    );
  }

  function printLedger() {
    var rows = ledgerRows();
    var totalIn = SC.sum(rows.filter(function (r) { return r.direction === "In"; }), "amount");
    var totalOut = SC.sum(rows.filter(function (r) { return r.direction === "Out"; }), "amount");
    var node = document.createElement("div");
    node.className = "report-sheet";
    node.innerHTML =
      '<div class="report-sheet-head"><div><div class="text-micro text-uppercase text-faint" style="letter-spacing:.14em">ShopCredit transaction ledger</div>' +
      "<h2>" + SC.escape(shop.name) + "</h2>" +
      '<div class="text-small text-muted-2">' + SC.escape(shop.city) + " · Generated " + SC.formatDate(new Date(), "long") + " by " + SC.escape(user.name) + "</div></div>" +
      '<div class="rsh-meta">Currency: ' + SC.currency() + "<br>" + rows.length + " entries</div></div>" +
      '<div class="pay-summary mb-3">' +
      '<div class="ps-row"><span>Money in (repayments)</span><strong>' + SC.money(totalIn) + "</strong></div>" +
      '<div class="ps-row"><span>Credit out (issuance)</span><strong>' + SC.money(totalOut) + "</strong></div>" +
      '<div class="ps-row total"><span>Net position</span><strong>' + SC.money(totalIn - totalOut) + "</strong></div></div>" +
      '<div class="table-shell"><table class="data-table"><thead><tr><th>Date</th><th>Entry</th><th>Customer</th><th>Reference</th><th>Detail</th><th class="num">Amount</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        return "<tr><td>" + SC.formatDate(r.date) + "</td><td>" + SC.escape(r.kind) + "</td><td>" + SC.escape(r.customer) + "</td><td>" + SC.escape(r.ref) + "</td><td>" + SC.escape(r.detail) + '</td><td class="num">' + (r.direction === "In" ? "+" : "−") + SC.money(r.amount) + "</td></tr>";
      }).join("") : '<tr><td colspan="6">No transactions recorded.</td></tr>') +
      "</tbody></table></div>";
    SC.ui.printNode(node);
  }

  function openPaymentPicker() {
    accountPicker("Record a repayment", function (account) {
      app.paymentModal(account, { onDone: function () { renderPage(); } });
    });
  }

  function addCustomer() {
    app.customerModal(shopId, {
      onDone: function (r) {
        SC.ui.toast("Customer saved", r.customer.name + " is now in the credit book.", "success");
        renderPage();
      }
    });
  }

  function payCustomer(customerId) {
    var account = openAccountsFor(customerId)[0];
    if (!account) { SC.ui.toast("Nothing to collect", "This customer has no open balance at your shop.", "info"); return; }
    payAccount(account.id);
  }

  var actionMap = {
    "pay-picker": openPaymentPicker,
    "pay": payAccount,
    "pay-customer": payCustomer,
    "issue": issueApplication,
    "view-app": viewApplication,
    "view-customer": viewCustomer,
    "add-customer": addCustomer,
    "remind": remind,
    "receipt": function (id) {
      var receipt = SC.data.receipt(id);
      if (receipt) app.receiptModal(receipt);
    },
    "print-receipt": function (id) {
      var receipt = SC.data.receipt(id);
      if (receipt) SC.ui.printReceipt(receipt);
    },
    "export-customers": exportCustomers,
    "export-repayments": exportRepayments,
    "export-applications": exportApplications,
    "export-transactions": exportTransactions,
    "mark-all-read": function () {
      SC.flows.markAllRead(user).then(function (count) {
        SC.ui.toast("All caught up", count + " update" + (count === 1 ? "" : "s") + " marked as read.", "success");
        renderPage();
      }).catch(function (error) {
        SC.ui.toast("Could not update notifications", error.message, "error");
      });
    },
    "open-notification": function (id) {
      var notification = SC.store.get("notifications", id);
      if (notification && !notification.read) SC.flows.markRead(notification.id).catch(function (error) {
        SC.ui.toast("Could not update notification", error.message, "error");
      });
    },
    "print-ledger": printLedger
  };

  /* ------------------------------------------------------------------ routes */

  var routes = {
    dashboard: dashboard,
    customers: customersPage,
    issuance: issueCreditPage,
    "issue-credit": issueCreditPage,
    repayments: repaymentsPage,
    transactions: transactionsPage,
    settings: function () {
      return app.title("My profile", "Manage your attendant account and notification preference.") +
        app.accountSettingsPanel(user);
    },
    notifications: function () { return app.notificationsPage(user, "att-action"); }
  };

  function renderCharts() {
    if (page === "dashboard") {
      var series = monthly(6);
      SC.charts.area("chart-att-flow", series.map(function (m) { return m.label; }), [
        { label: "Collected", data: series.map(function (m) { return m.collected; }), borderColor: SC.charts.palette.emerald, backgroundColor: SC.charts.palette.emeraldSoft },
        { label: "Credit issued", data: series.map(function (m) { return m.issued; }), borderColor: SC.charts.palette.gold, backgroundColor: SC.charts.palette.goldSoft }
      ]);
      var s = stats();
      SC.charts.doughnut("chart-att-mix", ["Goods credit", "Cash loans"], [s.goodsExposure, s.cashExposure], [SC.charts.palette.gold, SC.charts.palette.info]);
    }
    if (page === "transactions") {
      var flow = monthly(6);
      SC.charts.area("chart-att-ledger", flow.map(function (m) { return m.label; }), [
        { label: "Money in", data: flow.map(function (m) { return m.collected; }), borderColor: SC.charts.palette.emerald, backgroundColor: SC.charts.palette.emeraldSoft },
        { label: "Credit out", data: flow.map(function (m) { return m.issued; }), borderColor: SC.charts.palette.gold, backgroundColor: SC.charts.palette.goldSoft }
      ]);
    }
  }

  function renderPage() {
    var render = routes[page];
    if (!render) {
      app.render(emptyPage("Page not found", "This attendant page does not exist.", "fa-solid fa-compass", '<a class="btn btn-brand btn-sm" href="' + href("attendant/dashboard.html") + '">Back to dashboard</a>'));
      return;
    }
    app.render(render());
    setTimeout(renderCharts, 40);
  }

  document.addEventListener("click", function (e) {
    var trigger = e.target.closest("[data-att-action]");
    if (!trigger || !content.contains(trigger)) return;
    var action = trigger.getAttribute("data-att-action");
    var id = trigger.getAttribute("data-id");
    var fn = actionMap[action];
    if (!fn) return;
    e.preventDefault();
    fn(id, trigger, e);
  });

  renderPage();
  }, function () {});
})();
