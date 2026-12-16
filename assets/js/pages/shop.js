/* ==========================================================================
   ShopCredit — Merchant console
   Renders all 18 shop pages from body[data-page]. Relies on app-common.js.
   ========================================================================== */

(function () {
  var SC = window.SC;
  SC.api.ready.then(function () {
  var app = SC.app;
  var user = app.init("shop");
  if (!user) return;

  var content = app.content();
  var shop = app.shop;
  if (!shop) {
    app.render(app.panel({ body: SC.ui.empty({ icon: "fa-solid fa-store-slash", title: "No shop linked", text: "This account is not linked to a shop yet." }) }));
    return;
  }
  var shopId = shop.id;
  if (shop.status === "pending") {
    app.render(
      app.title("Awaiting platform approval", "Your merchant account is registered and ready for review.") +
      app.panel({
        body: SC.ui.empty({
          icon: "fa-solid fa-hourglass-half",
          title: "This shop is awaiting approval",
          text: "An administrator is reviewing " + SC.escape(shop.name) + ". The credit desk opens as soon as the shop is approved — you will receive a notification.",
          action: '<a class="btn btn-soft btn-sm" href="' + SC.url("index.html") + '">' + app.icon("fa-arrow-left") + "Back to public site</a>"
        })
      })
    );
    return;
  }
  var page = app.page;
  var actionMap = {};

  /* ------------------------------------------------------------------ utils */

  function href(path) { return SC.url(path); }

  function detail(path, id) {
    return href(path) + "?id=" + encodeURIComponent(id);
  }

  function customerName(id) {
    var c = SC.data.customer(id);
    return c ? c.name : "Unknown customer";
  }

  function accountLabel(id) {
    var a = SC.data.account(id);
    return a ? a.ref : "—";
  }

  function stats() {
    return SC.data.shopStats(shopId);
  }

  function emptyPage(title, text, icon, action) {
    return app.title(SC.escape(title), SC.escape(text)) +
      app.panel({ body: SC.ui.empty({ icon: icon || "fa-regular fa-folder-open", title: title, text: text, action: action }) });
  }

  function monthly(months) {
    var reps = SC.data.repaymentsForShop(shopId);
    var accts = SC.data.accountsForShop(shopId);
    return SC.data.monthsBack(months || 6).map(function (m) {
      var collected = SC.sum(reps.filter(function (r) {
        var d = SC.toDate(r.date);
        return d && d >= m.start && d < m.end;
      }), "amount");
      var issued = SC.sum(accts.filter(function (a) {
        var d = SC.toDate(a.issuedAt || a.startDate);
        return d && d >= m.start && d < m.end;
      }), "principal");
      return { label: m.label, year: m.year, collected: collected, issued: issued };
    });
  }

  function agingBuckets() {
    var buckets = [
      { label: "Current", value: 0, cls: "dot-green" },
      { label: "1–30 days", value: 0, cls: "dot-gold" },
      { label: "31–60 days", value: 0, cls: "dot-gold" },
      { label: "61–90 days", value: 0, cls: "dot-red" },
      { label: "90+ days", value: 0, cls: "dot-red" }
    ];
    SC.data.accountsForShop(shopId).forEach(function (a) {
      if (a.balance <= 0.004) return;
      var days = a.nextDueDate ? SC.daysOverdue(a.nextDueDate) : 0;
      if (days <= 0) buckets[0].value = SC.round2(buckets[0].value + a.balance);
      else if (days <= 30) buckets[1].value = SC.round2(buckets[1].value + a.balance);
      else if (days <= 60) buckets[2].value = SC.round2(buckets[2].value + a.balance);
      else if (days <= 90) buckets[3].value = SC.round2(buckets[3].value + a.balance);
      else buckets[4].value = SC.round2(buckets[4].value + a.balance);
    });
    return buckets;
  }

  function accountActions(a) {
    var html = '<span class="table-actions">';
    html += '<a class="btn btn-ghost btn-sm btn-icon-only" href="' + detail("shop/credit-details.html", a.id) + '" aria-label="View account" title="View account"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>';
    if (a.balance > 0.004) {
      html += '<button class="btn btn-soft btn-sm" type="button" data-shop-action="pay" data-id="' + a.id + '">' + app.icon("fa-hand-holding-dollar") + "Record</button>";
    }
    html += "</span>";
    return html;
  }

  function appActions(a) {
    var html = '<span class="table-actions">';
    html += '<a class="btn btn-ghost btn-sm btn-icon-only" href="' + detail("shop/application-details.html", a.id) + '" aria-label="Review application" title="Review application"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>';
    if (a.status === "pending" || a.status === "review") {
      html += '<button class="btn btn-soft btn-sm" type="button" data-shop-action="approve" data-id="' + a.id + '">' + app.icon("fa-check") + "Approve</button>";
    } else if (a.status === "approved") {
      html += '<button class="btn btn-soft btn-sm" type="button" data-shop-action="issue" data-id="' + a.id + '">' + app.icon("fa-truck-fast") + "Issue</button>";
    }
    html += "</span>";
    return html;
  }

  function openPaymentPicker() {
    var accounts = SC.data.accountsForShop(shopId).filter(function (a) { return a.balance > 0.004; });
    if (!accounts.length) {
      SC.ui.toast("Nothing to collect", "Every credit account at this shop is settled.", "info");
      return;
    }
    var api = SC.ui.modal({
      title: "Record a repayment",
      size: "sm",
      body:
        '<label class="form-label" for="pick-account">Credit account <span class="req">*</span></label>' +
        '<select class="form-select" id="pick-account">' +
        accounts.map(function (a) {
          return '<option value="' + a.id + '">' + SC.escape(a.ref) + " · " + SC.escape(customerName(a.customerId)) + " · " + SC.money(a.balance) + "</option>";
        }).join("") +
        "</select>" +
        '<div class="mini-note mt-2">' + app.icon("fa-circle-info") + "You can adjust the amount and method on the next step.</div>",
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Cancel</button>' +
        '<button class="btn btn-brand btn-sm" type="button" id="pick-continue">Continue</button>',
      onShown: function (m) {
        m.el.querySelector("#pick-continue").addEventListener("click", function () {
          var id = m.el.querySelector("#pick-account").value;
          m.hide();
          app.paymentModal(SC.data.account(id), { onDone: function () { renderPage(); } });
        });
      }
    });
    return api;
  }

  function saveCustomerEdit(customer) {
    var api = SC.ui.modal({
      title: "Edit customer",
      size: "md",
      body:
        '<div id="ec-error" hidden></div>' +
        '<div class="row g-3">' +
        '<div class="col-sm-6"><label class="form-label" for="ec-name">Full name</label><input class="form-control" id="ec-name" value="' + SC.escape(customer.name) + '"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="ec-phone">Phone</label><input class="form-control" id="ec-phone" value="' + SC.escape(customer.phone) + '"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="ec-email">Email</label><input class="form-control" id="ec-email" type="email" value="' + SC.escape(customer.email || "") + '"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="ec-job">Occupation</label><input class="form-control" id="ec-job" value="' + SC.escape(customer.occupation || "") + '"></div>' +
        '<div class="col-12"><label class="form-label" for="ec-address">Address</label><input class="form-control" id="ec-address" value="' + SC.escape(customer.address || "") + '"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="ec-limit">Credit limit</label><input class="form-control" id="ec-limit" type="number" min="0" step="50" value="' + Number(customer.creditLimit || 0) + '"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="ec-status">Status</label><select class="form-select" id="ec-status"><option value="active"' + (customer.status === "active" ? " selected" : "") + '>Active</option><option value="inactive"' + (customer.status !== "active" ? " selected" : "") + '>Inactive</option></select></div>' +
        '<div class="col-12"><label class="form-label" for="ec-notes">Notes</label><textarea class="form-control" id="ec-notes" rows="2">' + SC.escape(customer.notes || "") + "</textarea></div>" +
        "</div>",
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Cancel</button>' +
        '<button class="btn btn-brand btn-sm" type="button" id="ec-save">Save changes</button>',
      onShown: function (m) {
        m.el.querySelector("#ec-save").addEventListener("click", function () {
          var err = m.el.querySelector("#ec-error");
          var name = m.el.querySelector("#ec-name").value.trim();
          var phone = m.el.querySelector("#ec-phone").value.trim();
          if (!name || !phone) {
            err.hidden = false;
            err.innerHTML = SC.ui.callout("Name and phone number are required.", "danger");
            return;
          }
          SC.api.request("/customers/" + encodeURIComponent(customer.id), {
            method: "PATCH",
            headers: { "X-Shop-Id": shopId },
            body: {
              name: name,
              phone: phone,
              email: m.el.querySelector("#ec-email").value.trim(),
              occupation: m.el.querySelector("#ec-job").value.trim(),
              address: m.el.querySelector("#ec-address").value.trim(),
              creditLimit: Number(m.el.querySelector("#ec-limit").value) || 0,
              status: m.el.querySelector("#ec-status").value.toUpperCase(),
              notes: m.el.querySelector("#ec-notes").value.trim()
            }
          }).then(function (result) {
            var updated = Object.assign({}, result.customer, {
              shopIds: [result.customer.shopId],
              creditLimit: Number(result.customer.creditLimit || 0),
              status: String(result.customer.status || "").toLowerCase()
            });
            SC.store.update("customers", customer.id, updated);
            m.hide();
            SC.ui.toast("Customer updated", name + "'s record has been saved.", "success");
            renderPage();
          }).catch(function (error) {
            err.hidden = false;
            err.innerHTML = SC.ui.callout(SC.escape(error.message), "danger");
          });
        });
      }
    });
    return api;
  }

  /* ------------------------------------------------------------------- pages */

  function dashboard() {
    var s = stats();
    var pending = SC.data.appsForShop(shopId).filter(function (a) { return a.status === "pending"; });
    var overdue = SC.data.accountsForShop(shopId).filter(function (a) { return a.status === "overdue" && a.balance > 0; });
    var series = monthly(6);
    var logs = SC.data.shopLogs(shopId).slice(0, 6);
    var hour = new Date().getHours();
    var greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

    var attention = "";
    pending.slice(0, 3).forEach(function (a) {
      attention +=
        '<a class="attention-item" href="' + detail("shop/application-details.html", a.id) + '">' +
        '<span class="ai-icon">' + app.icon("fa-file-signature") + "</span>" +
        '<div class="flex-grow-1"><div class="ai-title">' + SC.escape(customerName(a.customerId)) + " · " + SC.money(a.amount) + "</div>" +
        '<div class="ai-sub">' + SC.ui.typeBadge(a.type) + " waiting for a decision · " + SC.escape(SC.timeAgo(a.createdAt)) + "</div></div>" +
        '<i class="fa-solid fa-chevron-right text-faint" aria-hidden="true"></i></a>';
    });
    overdue.slice(0, 3).forEach(function (a) {
      attention +=
        '<a class="attention-item danger" href="' + detail("shop/credit-details.html", a.id) + '">' +
        '<span class="ai-icon">' + app.icon("fa-triangle-exclamation") + "</span>" +
        '<div class="flex-grow-1"><div class="ai-title">' + SC.escape(customerName(a.customerId)) + " is " + SC.daysOverdue(a.nextDueDate) + " days overdue</div>" +
        '<div class="ai-sub">' + SC.money(a.balance) + " outstanding on " + SC.escape(a.ref) + "</div></div>" +
        '<i class="fa-solid fa-chevron-right text-faint" aria-hidden="true"></i></a>';
    });
    if (!attention) attention = SC.ui.empty({ icon: "fa-solid fa-check", title: "Nothing needs attention", text: "Decisions are up to date and no accounts are overdue." });

    var recentApps = SC.data.appsForShop(shopId).slice(0, 5).map(function (a) {
      return (
        '<tr class="row-link" data-href="' + detail("shop/application-details.html", a.id) + '">' +
        "<td>" + SC.ui.person(customerName(a.customerId), SC.escape(a.ref)) + "</td>" +
        "<td>" + SC.ui.typeBadge(a.type) + "</td>" +
        '<td class="num">' + SC.money(a.amount) + "</td>" +
        "<td>" + SC.ui.statusBadge(a.status) + "</td>" +
        '<td class="num text-faint">' + SC.escape(SC.timeAgo(a.createdAt)) + "</td></tr>"
      );
    }).join("");

    var feed = logs.map(function (l) {
      return (
        '<div class="feed-item shop-activity-item"><span class="feed-icon">' + app.icon(feedIcon(l.type)) + "</span>" +
        '<div class="feed-body"><div class="feed-title">' + SC.escape(l.action) + "</div>" +
        '<div class="feed-meta">' + SC.escape(l.detail) + "</div></div>" +
        '<span class="shop-activity-time">' + SC.escape(SC.timeAgo(l.date)) + "</span></div>"
      );
    }).join("");

    return app.title(greeting + ", " + SC.escape(user.name.split(" ")[0]), SC.formatDate(new Date(), "long") + " · Here is how " + SC.escape(shop.name) + " is performing.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-shop-action="add-customer">' + app.icon("fa-user-plus") + "Add customer</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-shop-action="pay-picker">' + app.icon("fa-hand-holding-dollar") + "Record repayment</button>") +
      '<div class="dash-hero">' +
      '<div><div class="dh-kicker">Portfolio snapshot</div>' +
      "<h2>" + SC.money(s.outstanding) + " still working for your customers.</h2>" +
      "<p>" + SC.pluralize(s.activeAccounts, "active account") + " across " + SC.pluralize(s.customers, "customer") + ". " +
      (s.overdueAccounts ? SC.pluralize(s.overdueAccounts, "account") + " need follow-up today." : "Nothing is overdue right now.") + "</p>" +
      '<div class="dh-actions">' +
      '<a class="btn btn-emerald btn-sm" href="' + href("shop/applications.html") + '">' + app.icon("fa-file-signature") + "Review queue</a>" +
      '<a class="btn btn-light-brand btn-sm" href="' + href("shop/overdue.html") + '">' + app.icon("fa-triangle-exclamation") + "Overdue book</a>" +
      "</div></div>" +
      '<div class="dh-side"><div class="hd-label">Collected this month</div><div class="hd-value">' + SC.money(s.collectedMonth) + "</div>" +
      '<div class="hd-sub">' + s.collectionRate + "% of total book collected</div></div></div>" +
      app.statGrid([
        { label: "Outstanding", value: SC.money(s.outstanding), icon: "fa-solid fa-wallet", tone: "", meta: '<span class="up">' + SC.pluralize(s.activeAccounts, "active account") + "</span>" },
        { label: "Pending decisions", value: s.pendingApplications, icon: "fa-solid fa-file-signature", tone: "sand", meta: "Awaiting your review" },
        { label: "Overdue balance", value: SC.money(s.overdueAmount), icon: "fa-solid fa-triangle-exclamation", tone: "danger", meta: SC.pluralize(s.overdueAccounts, "account") + " past due" },
        { label: "Customers", value: s.customers, icon: "fa-solid fa-users", tone: "info", meta: "In your credit book" }
      ]) +
      '<div class="dash-grid mt-3">' +
      '<div class="dash-stack">' +
      app.chartPanel({
        title: "Collections & credit issued",
        sub: "Last six months, " + SC.currency(),
        canvas: "chart-collections",
        legend: app.legend([{ label: "Collected", color: SC.charts.palette.emerald }, { label: "Credit issued", color: SC.charts.palette.gold }])
      }) +
      app.panel({
        title: "Recent applications",
        sub: "Newest requests across the counter and the customer portal.",
        actions: '<a class="btn btn-ghost btn-sm" href="' + href("shop/applications.html") + '">View all ' + app.icon("fa-arrow-right") + "</a>",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Customer</th><th>Type</th><th class="num">Amount</th><th>Status</th><th class="num">Received</th></tr></thead><tbody>' +
          (recentApps || app.emptyRow(5, { title: "No applications yet", text: "Applications from customers will appear here." })) + "</tbody></table></div>"
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Needs attention",
        sub: "Decisions and follow-ups for today.",
        actions: '<span class="chip">' + app.icon("fa-bell") + (pending.length + overdue.length) + "</span>",
        flush: true,
        body: attention
      }) +
      app.panel({
        title: "Portfolio mix",
        sub: "Outstanding by credit type",
        body:
          '<div class="chart-wrap chart-sm"><canvas id="chart-mix" role="img" aria-label="Portfolio mix by credit type"></canvas></div>' +
          '<div class="d-flex justify-content-between mt-3 small">' +
          '<span class="text-muted-2">Goods credit</span><strong>' + SC.money(s.goodsExposure) + "</strong></div>" +
          '<div class="d-flex justify-content-between mt-1 small">' +
          '<span class="text-muted-2">Cash loans</span><strong>' + SC.money(s.cashExposure) + "</strong></div>"
      }) +
      app.panel({
        title: "Quick actions",
        body:
          '<div class="grid-cards">' +
          '<button class="btn btn-soft shop-quick-action" type="button" data-shop-action="add-customer"><span class="quick-action-icon">' + app.icon("fa-user-plus") + '</span><span class="quick-action-copy"><strong>Add customer</strong><span>Open a new credit file</span></span><i class="fa-solid fa-chevron-right quick-action-arrow" aria-hidden="true"></i></button>' +
          '<button class="btn btn-soft shop-quick-action" type="button" data-shop-action="add-attendant"><span class="quick-action-icon">' + app.icon("fa-user-tie") + '</span><span class="quick-action-copy"><strong>Invite attendant</strong><span>Share the credit desk</span></span><i class="fa-solid fa-chevron-right quick-action-arrow" aria-hidden="true"></i></button>' +
          '<a class="btn btn-soft shop-quick-action" href="' + href("shop/reports.html") + '"><span class="quick-action-icon">' + app.icon("fa-chart-pie") + '</span><span class="quick-action-copy"><strong>Reports</strong><span>Print a portfolio report</span></span><i class="fa-solid fa-chevron-right quick-action-arrow" aria-hidden="true"></i></a>' +
          '<button class="btn btn-soft shop-quick-action" type="button" data-shop-action="pay-picker"><span class="quick-action-icon">' + app.icon("fa-receipt") + '</span><span class="quick-action-copy"><strong>Take payment</strong><span>Issue a receipt</span></span><i class="fa-solid fa-chevron-right quick-action-arrow" aria-hidden="true"></i></button>' +
          "</div>"
      }) +
      app.panel({
        title: "Activity",
        body: '<div class="feed">' + (feed || SC.ui.empty({ icon: "fa-solid fa-list", title: "No activity yet", text: "Actions across the credit desk will appear here." })) + "</div>"
      }) +
      "</div></div>";
  }

  function feedIcon(type) {
    return {
      application: "fa-file-signature",
      account: "fa-wallet",
      repayment: "fa-hand-holding-dollar",
      customer: "fa-user-plus",
      user: "fa-user-tie",
      shop: "fa-store",
      system: "fa-gear"
    }[type] || "fa-circle-info";
  }

  function reports() {
    var s = stats();
    var series = monthly(6);
    var aging = agingBuckets();
    var months = SC.data.monthsBack(6);
    var reps = SC.data.repaymentsForShop(shopId);
    var accts = SC.data.accountsForShop(shopId);

    var tableRows = months.map(function (m) {
      var monthReps = reps.filter(function (r) { var d = SC.toDate(r.date); return d >= m.start && d < m.end; });
      var monthAccts = accts.filter(function (a) { var d = SC.toDate(a.issuedAt || a.startDate); return d >= m.start && d < m.end; });
      return (
        "<tr><td>" + m.label + " " + m.year + "</td>" +
        '<td class="num">' + monthAccts.length + "</td>" +
        '<td class="num">' + SC.money(SC.sum(monthAccts, "principal")) + "</td>" +
        '<td class="num">' + monthReps.length + "</td>" +
        '<td class="num">' + SC.money(SC.sum(monthReps, "amount")) + "</td></tr>"
      );
    }).join("");

    return app.title("Reports", "A print-ready view of portfolio health, collections and aging.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-shop-action="report-summary">' + app.icon("fa-file-csv") + "Export summary</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-shop-action="print-report">' + app.icon("fa-print") + "Print report</button>") +
      '<div class="report-sheet" id="report-sheet">' +
      '<div class="report-sheet-head"><div><div class="text-micro text-uppercase text-faint" style="letter-spacing:.14em">ShopCredit merchant report</div>' +
      '<h2>' + SC.escape(shop.name) + "</h2><div class=\"text-small text-muted-2\">" + SC.escape(shop.category) + " · " + SC.escape(shop.city) + "</div></div>" +
      '<div class="rsh-meta">Generated ' + SC.formatDate(new Date(), "long") + "<br>Period: last 6 months<br>Currency: " + SC.currency() + "</div></div>" +
      app.statGrid([
        { label: "Portfolio outstanding", value: SC.money(s.outstanding), icon: "fa-solid fa-wallet" },
        { label: "Collected this month", value: SC.money(s.collectedMonth), icon: "fa-solid fa-hand-holding-dollar", tone: "" },
        { label: "Collection rate", value: s.collectionRate + "%", icon: "fa-solid fa-chart-line", tone: "info" },
        { label: "Overdue balance", value: SC.money(s.overdueAmount), icon: "fa-solid fa-triangle-exclamation", tone: "danger" }
      ]) +
      '<div class="grid-cards mt-3 mb-3">' +
      '<div class="panel"><div class="panel-head"><h2 class="panel-title">Monthly movement</h2></div><div class="panel-body">' +
      '<div class="chart-wrap chart-md"><canvas id="chart-report-bars" role="img" aria-label="Credit issued and collected by month"></canvas></div></div></div>' +
      '<div class="panel"><div class="panel-head"><h2 class="panel-title">Aging analysis</h2></div><div class="panel-body">' +
      '<div class="chart-wrap chart-md"><canvas id="chart-report-aging" role="img" aria-label="Outstanding balance by aging bucket"></canvas></div>' +
      '<div class="chart-legend mt-2">' + aging.map(function (b) {
        return '<span class="cl-item"><span class="cl-dot ' + b.cls.replace("dot-", "bg-") + '" style="background:' + agingColor(b.cls) + '"></span>' + b.label + "</span>";
      }).join("") + "</div></div></div></div>" +
      '<div class="panel"><div class="panel-head"><h2 class="panel-title">Monthly summary</h2></div>' +
      '<div class="table-shell"><table class="data-table"><thead><tr><th>Month</th><th class="num">Accounts issued</th><th class="num">Credit issued</th><th class="num">Payments</th><th class="num">Collected</th></tr></thead><tbody>' +
      tableRows + "</tbody></table></div></div>" +
      '<div class="grid-cards mt-3">' +
      app.panel({ title: "Credit mix", body: '<div class="mini-stat"><span class="ms-label">Goods credit exposure</span><span class="ms-value">' + SC.money(s.goodsExposure) + '</span></div><div class="mini-stat"><span class="ms-label">Cash loan exposure</span><span class="ms-value">' + SC.money(s.cashExposure) + '</span></div><div class="mini-stat"><span class="ms-label">Average account size</span><span class="ms-value">' + SC.money(s.avgLoan) + "</span></div>" }) +
      app.panel({ title: "How to read this report", body: '<p class="text-small text-muted-2 mb-2">Collections count every repayment recorded in the period. Credit issued counts new accounts, not applications. Aging is measured from each account\'s next installment date.</p>' + SC.ui.callout("Print this page to share a clean copy with your accountant or platform administrator.", "info") }) +
      "</div></div>";
  }

  function agingColor(cls) {
    return { "dot-green": SC.charts.palette.emerald, "dot-gold": SC.charts.palette.gold, "dot-red": SC.charts.palette.danger }[cls] || SC.charts.palette.info;
  }

  function applicationsPage() {
    var s = stats();
    var apps = SC.data.appsForShop(shopId);
    return app.title("Applications", "Every credit request, from first review to issuance.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-shop-action="export-apps">' + app.icon("fa-file-csv") + "Export</button>" +
        '<a class="btn btn-brand btn-sm" href="' + href("shop/customers.html") + '">' + app.icon("fa-user-plus") + "Add customer</a>") +
      app.statGrid([
        { label: "Awaiting decision", value: s.pendingApplications, icon: "fa-solid fa-hourglass-half", tone: "sand" },
        { label: "Approved, not issued", value: s.approvedApplications, icon: "fa-solid fa-circle-check", tone: "" },
        { label: "Total applications", value: apps.length, icon: "fa-solid fa-file-lines", tone: "info" },
        { label: "Rejected", value: apps.filter(function (a) { return a.status === "rejected"; }).length, icon: "fa-solid fa-circle-xmark", tone: "danger" }
      ]) +
      '<div class="mt-3">' + app.tablePanel({
        id: "applications",
        title: "Applications",
        sub: "Approve, reject or issue approved credit. Every decision is written to the audit trail.",
        searchPlaceholder: "Search by customer, reference or purpose…",
        filters: [app.statusFilter(), app.typeFilter()],
        perPage: 10,
        columns: [
          { label: "Applicant" },
          { label: "Type" },
          { label: "Purpose" },
          { label: "Term", className: "num" },
          { label: "Amount", className: "num" },
          { label: "Status" },
          { label: "Submitted", className: "num" },
          { label: "", className: "num" }
        ],
        rows: apps,
        searchText: function (a) { return [a.ref, customerName(a.customerId), a.purpose, a.type, a.status].join(" "); },
        rowHref: function (a) { return detail("shop/application-details.html", a.id); },
        renderRow: function (a) {
          return (
            '<tr class="row-link" data-href="' + detail("shop/application-details.html", a.id) + '">' +
            "<td>" + SC.ui.person(customerName(a.customerId), SC.escape(a.ref)) + "</td>" +
            "<td>" + SC.ui.typeBadge(a.type) + "</td>" +
            '<td class="cell-sub" style="max-width:220px">' + SC.escape(a.purpose || "—") + "</td>" +
            '<td class="num">' + a.termMonths + " mo</td>" +
            '<td class="num">' + SC.money(a.amount) + "</td>" +
            "<td>" + SC.ui.statusBadge(a.status) + "</td>" +
            '<td class="num text-faint">' + SC.escape(SC.timeAgo(a.createdAt)) + "</td>" +
            '<td class="num">' + appActions(a) + "</td></tr>"
          );
        }
      }) + "</div>";
  }

  function accountsPage(type, title, sub) {
    var s = stats();
    var accounts = SC.data.accountsForShop(shopId).filter(function (a) {
      return !type || a.type === type;
    });
    var exposure = type === "goods" ? s.goodsExposure : type === "cash" ? s.cashExposure : s.outstanding;
    var statItems = [
      { label: type === "goods" ? "Goods exposure" : type === "cash" ? "Cash exposure" : "Outstanding book", value: SC.money(exposure), icon: "fa-solid fa-wallet" },
      { label: "Open accounts", value: accounts.filter(function (a) { return a.balance > 0.004; }).length, icon: "fa-solid fa-circle-play", tone: "info" },
      { label: "Overdue", value: accounts.filter(function (a) { return a.status === "overdue"; }).length, icon: "fa-solid fa-triangle-exclamation", tone: "danger" },
      { label: "Avg account", value: accounts.length ? SC.money(SC.sum(accounts, "principal") / accounts.length) : SC.money(0), icon: "fa-solid fa-scale-balanced", tone: "sand" }
    ];
    return app.title(title, sub,
        '<button class="btn btn-outline-brand btn-sm" type="button" data-shop-action="export-accounts">' + app.icon("fa-file-csv") + "Export CSV</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-shop-action="pay-picker">' + app.icon("fa-hand-holding-dollar") + "Record repayment</button>") +
      app.statGrid(statItems) +
      '<div class="mt-3">' + app.tablePanel({
        id: "accounts-" + (type || "all"),
        title: title,
        sub: "Track balances, repayment progress and next installment dates.",
        searchPlaceholder: "Search customer, account or purpose…",
        filters: [app.accountStatusFilter(), type ? null : app.typeFilter()].filter(Boolean),
        columns: [
          { label: "Customer" },
          { label: "Type" },
          { label: "Principal", className: "num" },
          { label: "Balance", className: "num" },
          { label: "Repaid" },
          { label: "Status" },
          { label: "Next due", className: "num" },
          { label: "", className: "num" }
        ],
        rows: accounts,
        searchText: function (a) { return [a.ref, customerName(a.customerId), a.purpose, a.type, a.status].join(" "); },
        rowHref: function (a) { return detail("shop/credit-details.html", a.id); },
        renderRow: function (a) {
          var pct = a.totalPayable ? SC.finance.progress(a.amountPaid, a.totalPayable) : 0;
          return (
            '<tr class="row-link" data-href="' + detail("shop/credit-details.html", a.id) + '">' +
            "<td>" + SC.ui.person(customerName(a.customerId), SC.escape(a.ref)) + "</td>" +
            "<td>" + SC.ui.typeBadge(a.type) + "</td>" +
            '<td class="num">' + SC.money(a.principal) + "</td>" +
            '<td class="num"><strong>' + SC.money(a.balance) + "</strong></td>" +
            "<td>" + SC.ui.progress(pct) + "</td>" +
            "<td>" + SC.ui.statusBadge(a.status) + "</td>" +
            '<td class="num text-faint">' + (a.nextDueDate ? SC.formatDate(a.nextDueDate) : "—") + "</td>" +
            '<td class="num">' + accountActions(a) + "</td></tr>"
          );
        },
        empty: { title: "No accounts here yet", text: "Issue an approved application to open a credit account." }
      }) + "</div>";
  }

  function repaymentsPage() {
    var s = stats();
    var reps = SC.data.repaymentsForShop(shopId);
    var methods = {};
    reps.forEach(function (r) { methods[r.method] = (methods[r.method] || 0) + Number(r.amount); });
    return app.title("Repayments", "Every payment received, with a receipt you can reprint at any time.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-shop-action="export-repayments">' + app.icon("fa-file-csv") + "Export</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-shop-action="pay-picker">' + app.icon("fa-hand-holding-dollar") + "Record repayment</button>") +
      app.statGrid([
        { label: "Collected this month", value: SC.money(s.collectedMonth), icon: "fa-solid fa-calendar-check" },
        { label: "Collected all time", value: SC.money(s.collectedTotal), icon: "fa-solid fa-hand-holding-dollar", tone: "info" },
        { label: "Payments recorded", value: reps.length, icon: "fa-solid fa-receipt", tone: "sand" },
        { label: "Collection rate", value: s.collectionRate + "%", icon: "fa-solid fa-chart-line", tone: "" }
      ]) +
      '<div class="grid-cards mt-3 mb-3">' +
      ["cash", "mobile", "bank", "card"].map(function (m) {
        return '<div class="panel"><div class="panel-body d-flex align-items-center gap-3">' +
          '<span class="icon-square">' + app.icon(SC.ui.methodIcon(m)) + "</span><div><div class=\"text-micro text-faint text-uppercase\" style=\"letter-spacing:.1em\">" + SC.ui.methodLabel(m) + "</div>" +
          '<div style="font-family:var(--font-display);font-size:1.35rem;font-weight:600;color:var(--forest-900)">' + SC.money(methods[m] || 0) + "</div></div></div></div>";
      }).join("") +
      "</div>" +
      app.tablePanel({
        id: "repayments",
        title: "Payment history",
        sub: "Newest payments first. Click a payment to open its receipt.",
        searchPlaceholder: "Search customer, account or receipt…",
        filters: [app.methodFilter()],
        perPage: 12,
        columns: [
          { label: "Customer" },
          { label: "Account" },
          { label: "Method" },
          { label: "Amount", className: "num" },
          { label: "Principal", className: "num" },
          { label: "Date", className: "num" },
          { label: "", className: "num" }
        ],
        rows: reps,
        searchText: function (r) { return [r.ref, customerName(r.customerId), accountLabel(r.accountId), r.method, r.note].join(" "); },
        rowHref: function (r) { return detail("shop/payment-details.html", r.id); },
        renderRow: function (r) {
          return (
            '<tr class="row-link" data-href="' + detail("shop/payment-details.html", r.id) + '">' +
            "<td>" + SC.ui.person(customerName(r.customerId), SC.escape(r.ref)) + "</td>" +
            '<td class="cell-sub">' + SC.escape(accountLabel(r.accountId)) + "</td>" +
            "<td>" + SC.ui.methodBadge(r.method) + "</td>" +
            '<td class="num"><strong>' + SC.money(r.amount) + "</strong></td>" +
            '<td class="num text-muted-2">' + SC.money(r.principalPortion) + "</td>" +
            '<td class="num text-faint">' + SC.formatDate(r.date) + "</td>" +
            '<td class="num"><button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-shop-action="receipt" data-id="' + r.receiptId + '" aria-label="View receipt" title="View receipt"><i class="fa-regular fa-receipt"></i></button></td></tr>'
          );
        }
      });
  }

  function overduePage() {
    var s = stats();
    var accounts = SC.data.accountsForShop(shopId).filter(function (a) { return a.status === "overdue" && a.balance > 0; });
    var aging = agingBuckets();
    return app.title("Overdue accounts", "Follow up early and keep the book healthy.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-shop-action="remind-all">' + app.icon("fa-bell") + "Remind all</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-shop-action="pay-picker">' + app.icon("fa-hand-holding-dollar") + "Record repayment</button>") +
      app.statGrid([
        { label: "Overdue balance", value: SC.money(s.overdueAmount), icon: "fa-solid fa-triangle-exclamation", tone: "danger" },
        { label: "Accounts overdue", value: accounts.length, icon: "fa-solid fa-wallet", tone: "sand" },
        { label: "Oldest overdue", value: accounts.length ? SC.daysOverdue(accounts.reduce(function (a, b) { return SC.daysOverdue(a.nextDueDate) > SC.daysOverdue(b.nextDueDate) ? a : b; }).nextDueDate) + " days" : "—", icon: "fa-solid fa-clock", tone: "danger" },
        { label: "Collection rate", value: s.collectionRate + "%", icon: "fa-solid fa-chart-line", tone: "" }
      ]) +
      '<div class="grid-cards mt-3 mb-3">' +
      '<div class="panel"><div class="panel-head"><h2 class="panel-title">Aging buckets</h2></div><div class="panel-body">' +
      aging.map(function (b) {
        return '<div class="mini-stat"><span class="ms-label d-flex align-items-center gap-2"><span class="cl-dot" style="background:' + agingColor(b.cls) + '"></span>' + b.label + '</span><span class="ms-value">' + SC.money(b.value) + "</span></div>";
      }).join("") + "</div></div>" +
      '<div class="panel"><div class="panel-head"><h2 class="panel-title">Follow-up playbook</h2></div><div class="panel-body">' +
      '<div class="timeline">' +
      '<div class="timeline-item is-done"><div class="ti-title">Day 1 — courtesy reminder</div><div class="ti-meta">Send an in-app reminder from this page.</div></div>' +
      '<div class="timeline-item is-current"><div class="ti-title">Day 3 — phone call</div><div class="ti-meta">Confirm the customer received the reminder.</div></div>' +
      '<div class="timeline-item"><div class="ti-title">Day 7 — visit or payment plan</div><div class="ti-meta">Agree a part payment and record it on the account.</div></div>' +
      "</div></div></div></div>" +
      app.tablePanel({
        id: "overdue",
        title: "Overdue book",
        sub: "Measured against each account's next installment date.",
        searchPlaceholder: "Search customer or account…",
        columns: [
          { label: "Customer" },
          { label: "Account" },
          { label: "Type" },
          { label: "Balance", className: "num" },
          { label: "Overdue", className: "num" },
          { label: "Next due", className: "num" },
          { label: "", className: "num" }
        ],
        rows: accounts,
        searchText: function (a) { return [a.ref, customerName(a.customerId), a.type, a.purpose].join(" "); },
        rowHref: function (a) { return detail("shop/credit-details.html", a.id); },
        renderRow: function (a) {
          var days = SC.daysOverdue(a.nextDueDate);
          return (
            '<tr class="row-link" data-href="' + detail("shop/credit-details.html", a.id) + '">' +
            "<td>" + SC.ui.person(customerName(a.customerId), SC.escape(a.ref)) + "</td>" +
            '<td class="cell-sub">' + (a.nextDueDate ? SC.formatDate(a.nextDueDate) : "—") + "</td>" +
            "<td>" + SC.ui.typeBadge(a.type) + "</td>" +
            '<td class="num"><strong>' + SC.money(a.balance) + "</strong></td>" +
            '<td class="num"><span style="color:var(--danger-600);font-weight:600">' + days + " days</span></td>" +
            '<td class="num text-faint">' + (a.nextDueDate ? SC.formatDate(a.nextDueDate) : "—") + "</td>" +
            '<td class="num"><span class="table-actions">' +
            '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-shop-action="remind" data-id="' + a.id + '" aria-label="Send reminder" title="Send reminder"><i class="fa-solid fa-bell"></i></button>' +
            '<button class="btn btn-soft btn-sm" type="button" data-shop-action="pay" data-id="' + a.id + '">' + app.icon("fa-hand-holding-dollar") + "Record</button></span></td></tr>"
          );
        },
        empty: { icon: "fa-solid fa-circle-check", title: "No overdue accounts", text: "Everyone is up to date. Keep it that way." }
      });
  }

  function receiptsPage() {
    var receipts = SC.data.receiptsForShop(shopId);
    return app.title("Receipts", "Every payment receipt, ready to view or print again.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-shop-action="export-receipts">' + app.icon("fa-file-csv") + "Export CSV</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-shop-action="pay-picker">' + app.icon("fa-hand-holding-dollar") + "Record repayment</button>") +
      app.statGrid([
        { label: "Receipts issued", value: receipts.length, icon: "fa-regular fa-receipt" },
        { label: "Value receipted", value: SC.money(SC.sum(receipts, "amount")), icon: "fa-solid fa-hand-holding-dollar", tone: "info" },
        { label: "This month", value: receipts.filter(function (r) { var d = SC.toDate(r.date); var m = new Date(); return d && d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); }).length, icon: "fa-solid fa-calendar-check", tone: "sand" },
        { label: "Fully settled", value: receipts.filter(function (r) { return Number(r.balanceAfter) <= 0.004; }).length, icon: "fa-solid fa-circle-check", tone: "" }
      ]) +
      '<div class="mt-3">' + app.tablePanel({
        id: "receipts",
        title: "Receipt register",
        sub: "Open a receipt to view the full document, reprint it, or jump to the payment.",
        searchPlaceholder: "Search customer, receipt or account…",
        perPage: 12,
        columns: [
          { label: "Receipt" },
          { label: "Customer" },
          { label: "Amount", className: "num" },
          { label: "Method" },
          { label: "Balance after", className: "num" },
          { label: "Date", className: "num" },
          { label: "", className: "num" }
        ],
        rows: receipts,
        searchText: function (r) { return [r.ref, customerName(r.customerId), accountLabel(r.accountId), r.method, r.issuedBy].join(" "); },
        renderRow: function (r) {
          return (
            "<tr>" +
            "<td>" + SC.ui.person(SC.escape(r.issuedTo || customerName(r.customerId)), SC.escape(r.ref)) + "</td>" +
            "<td class=\"cell-sub\">" + SC.escape(accountLabel(r.accountId)) + "</td>" +
            '<td class="num"><strong>' + SC.money(r.amount) + "</strong></td>" +
            "<td>" + SC.ui.methodBadge(r.method) + "</td>" +
            '<td class="num">' + SC.money(r.balanceAfter) + "</td>" +
            '<td class="num text-faint">' + SC.formatDate(r.date) + "</td>" +
            '<td class="num"><span class="table-actions">' +
            '<button class="btn btn-soft btn-sm" type="button" data-shop-action="receipt" data-id="' + r.id + '">' + app.icon("fa-eye") + "View</button>" +
            '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-shop-action="print-receipt" data-id="' + r.id + '" aria-label="Print receipt" title="Print receipt"><i class="fa-solid fa-print"></i></button>' +
            "</span></td></tr>"
          );
        }
      }) + "</div>";
  }

  function customersPage() {
    var customers = SC.data.shopCustomers(shopId);
    var accounts = SC.data.accountsForShop(shopId);
    return app.title("Customers", "Everyone with a credit file at " + SC.escape(shop.name) + ".",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-shop-action="export-customers">' + app.icon("fa-file-csv") + "Export</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-shop-action="add-customer">' + app.icon("fa-user-plus") + "Add customer</button>") +
      app.statGrid([
        { label: "Customers", value: customers.length, icon: "fa-solid fa-users" },
        { label: "With open credit", value: customers.filter(function (c) { return accounts.some(function (a) { return a.customerId === c.id && a.balance > 0.004; }); }).length, icon: "fa-solid fa-wallet", tone: "info" },
        { label: "Average limit", value: customers.length ? SC.money(SC.sum(customers, "creditLimit") / customers.length) : SC.money(0), icon: "fa-solid fa-scale-balanced", tone: "sand" },
        { label: "Joined this month", value: customers.filter(function (c) { var d = SC.toDate(c.joinedAt); var m = new Date(); return d && d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); }).length, icon: "fa-solid fa-user-clock", tone: "" }
      ]) +
      '<div class="mt-3">' + app.tablePanel({
        id: "customers",
        title: "Credit book",
        sub: "Click a customer to see accounts, applications and payment history.",
        searchPlaceholder: "Search name, phone, email or occupation…",
        perPage: 12,
        columns: [
          { label: "Customer" },
          { label: "Occupation" },
          { label: "Credit limit", className: "num" },
          { label: "Outstanding", className: "num" },
          { label: "Accounts", className: "num" },
          { label: "Status" },
          { label: "", className: "num" }
        ],
        rows: customers,
        searchText: function (c) { return [c.name, c.phone, c.email, c.occupation, c.address].join(" "); },
        rowHref: function (c) { return detail("shop/customer-details.html", c.id); },
        renderRow: function (c) {
          var own = accounts.filter(function (a) { return a.customerId === c.id; });
          var open = own.filter(function (a) { return a.balance > 0.004; });
          return (
            '<tr class="row-link" data-href="' + detail("shop/customer-details.html", c.id) + '">' +
            "<td>" + SC.ui.person(c.name, c.phone) + "</td>" +
            '<td class="cell-sub">' + SC.escape(c.occupation || "—") + "</td>" +
            '<td class="num">' + SC.money(c.creditLimit) + "</td>" +
            '<td class="num"><strong>' + SC.money(SC.sum(open, "balance")) + "</strong></td>" +
            '<td class="num">' + own.length + "</td>" +
            "<td>" + SC.ui.statusBadge(c.status) + "</td>" +
            '<td class="num"><span class="table-actions">' +
            '<a class="btn btn-ghost btn-sm btn-icon-only" href="' + detail("shop/customer-details.html", c.id) + '" aria-label="Open customer" title="Open customer"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>' +
            '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-shop-action="edit-customer" data-id="' + c.id + '" aria-label="Edit customer" title="Edit customer"><i class="fa-solid fa-pen"></i></button>' +
            "</span></td></tr>"
          );
        }
      }) + "</div>";
  }

  function attendantsPage() {
    var attendants = SC.store.query("users", function (u) { return u.role === "attendant" && u.shopId === shopId; });
    var owner = SC.data.user(shop.ownerId);
    function card(u, isOwner) {
      return (
        '<div class="panel card-lift"><div class="panel-body">' +
        '<div class="d-flex align-items-start gap-3">' +
        SC.ui.avatar(u.name, { size: "lg", tone: isOwner ? "dark" : "" }) +
        '<div class="flex-grow-1 min-w-0"><div style="font-weight:600;color:var(--ink)">' + SC.escape(u.name) +
        (isOwner ? ' <span class="chip ms-1">Owner</span>' : "") + "</div>" +
        '<div class="text-small text-muted-2 text-truncate">' + SC.escape(u.email) + "</div>" +
        '<div class="text-micro text-faint mt-1">' + SC.escape(u.phone || "No phone") + "</div></div>" +
        SC.ui.statusBadge(u.status) + "</div>" +
        '<div class="divider-label my-3">Access</div>' +
        '<div class="d-flex justify-content-between text-small"><span class="text-muted-2">Last active</span><span>' + SC.escape(SC.timeAgo(u.lastActive)) + "</span></div>" +
        '<div class="d-flex justify-content-between text-small mt-1"><span class="text-muted-2">Joined</span><span>' + SC.formatDate(u.joinedAt) + "</span></div>" +
        (isOwner
          ? '<div class="mini-note mt-3">' + app.icon("fa-crown") + "Full access to terms, people and reports.</div>"
          : '<div class="d-flex gap-2 mt-3"><button class="btn btn-outline-brand btn-sm w-100" type="button" data-shop-action="toggle-attendant" data-id="' + u.id + '">' +
            (u.status === "active" ? "Deactivate" : "Reactivate") + "</button></div>") +
        "</div></div>"
      );
    }
    return app.title("Attendants", "Give trusted staff the credit desk without giving away the shop.",
        '<button class="btn btn-brand btn-sm" type="button" data-shop-action="add-attendant">' + app.icon("fa-user-plus") + "Invite attendant</button>") +
      '<div class="callout info mb-3">' + app.icon("fa-shield-halved") +
      "<div>Attendants can issue approved credit, record repayments and create receipts. They cannot change shop terms, export reports or deactivate accounts.</div></div>" +
      '<div class="grid-cards c3">' + (owner ? card(owner, true) : "") + attendants.map(function (u) { return card(u, false); }).join("") + "</div>" +
      (attendants.length ? "" :
        '<div class="mt-3">' + app.panel({ body: SC.ui.empty({ icon: "fa-solid fa-user-tie", title: "No attendants yet", text: "Invite someone to help at the counter. They will be able to issue credit and take payments.", action: '<button class="btn btn-brand btn-sm" type="button" data-shop-action="add-attendant">Invite attendant</button>' }) }) + "</div>") +
      '<div class="mt-3">' + app.panel({
        title: "What each role can do",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Capability</th><th>Owner</th><th>Attendant</th></tr></thead><tbody>' +
          [["Review applications", "Full", "View only"], ["Issue approved credit", "Yes", "Yes"], ["Record repayments", "Yes", "Yes"], ["Add customers", "Yes", "Yes"], ["Edit shop terms", "Yes", "No"], ["Export reports", "Yes", "No"]].map(function (r) {
            return "<tr><td>" + r[0] + '</td><td><span class="text-success">' + r[1] + '</span></td><td>' + r[2] + "</td></tr>";
          }).join("") + "</tbody></table></div>"
      }) + "</div>";
  }

  function shopProfile() {
    var s = stats();
    var attendantCount = SC.store.count("users", function (u) { return u.role === "attendant" && u.shopId === shopId; });
    return app.title("Shop profile", "How customers see your shop and the terms you offer.",
        '<a class="btn btn-outline-brand btn-sm" href="' + href("shop/settings.html") + '">' + app.icon("fa-gear") + "Terms & settings</a>" +
        '<button class="btn btn-brand btn-sm" type="button" data-shop-action="edit-shop">' + app.icon("fa-pen") + "Edit profile</button>") +
      app.entityHero({
        name: shop.name,
        title: SC.escape(shop.name),
        sub: SC.escape(shop.category) + " · " + SC.escape(shop.city) + " · Joined " + SC.formatDate(shop.joinedAt, "month"),
        tone: "dark",
        meta: '<div class="d-flex gap-2 align-items-center flex-wrap">' + SC.ui.statusBadge(shop.status) + SC.ui.stars(shop.rating) +
          '<span class="text-micro text-faint">' + shop.reviews + " reviews</span></div>",
        actions: '<a class="btn btn-outline-brand btn-sm" href="' + href("shop/dashboard.html") + '">Dashboard</a>'
      }) +
      '<div class="detail-grid mt-3">' +
      '<div class="dash-stack">' +
      app.panel({
        title: "About the shop",
        body: '<p class="text-muted-2" style="line-height:1.7">' + SC.escape(shop.description || "No description yet.") + "</p>" +
          '<div class="divider-label my-3">Contact details</div>' +
          SC.ui.detailRows([
            ["Phone", shop.phone],
            ["Email", shop.email],
            ["Address", shop.address + ", " + shop.city],
            ["Owner", (SC.data.user(shop.ownerId) || {}).name || "—"]
          ])
      }) +
      app.panel({
        title: "Credit terms offered",
        sub: "These are shown to customers when they apply.",
        body: '<div class="grid-cards">' +
          app.summaryBox({ label: "Interest rate", value: shop.terms.rate + "%", note: "per annum, simple interest" }) +
          app.summaryBox({ label: "Maximum credit", value: SC.money(shop.terms.maxLimit), note: "per customer", tone: "gold" }) +
          '</div><div class="mini-stat mt-2"><span class="ms-label">Minimum term</span><span class="ms-value">' + SC.pluralize(shop.terms.minTerm, "month") + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Maximum term</span><span class="ms-value">' + SC.pluralize(shop.terms.maxTerm, "month") + "</span></div>" +
          '<div class="mini-note mt-2">' + app.icon("fa-circle-info") + "Changes apply to new applications, not existing accounts.</div>"
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "At a glance",
        body: '<div class="summary-box"><div class="sb-label">Outstanding book</div><div class="sb-value">' + SC.money(s.outstanding) + '</div><div class="sb-note">' + SC.pluralize(s.activeAccounts, "active account") + "</div></div>" +
          '<div class="mini-stat mt-2"><span class="ms-label">Customers</span><span class="ms-value">' + s.customers + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Attendants</span><span class="ms-value">' + attendantCount + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Total collected</span><span class="ms-value">' + SC.money(s.collectedTotal) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Overdue balance</span><span class="ms-value" style="color:var(--danger-600)">' + SC.money(s.overdueAmount) + "</span></div>"
      }) +
      app.panel({
        title: "Public preview",
        body: '<div class="panel" style="background:var(--canvas)"><div class="panel-body">' +
          '<div class="d-flex gap-3 align-items-center mb-2">' + SC.ui.avatar(shop.name, { size: "lg", tone: "dark" }) + '<div><strong>' + SC.escape(shop.name) + "</strong><div class=\"text-micro text-faint\">" + SC.escape(shop.category) + "</div></div></div>" +
          "<p class=\"text-small text-muted-2 mb-2\">" + SC.escape(shop.description) + "</p>" +
          '<div class="d-flex justify-content-between text-small"><span class="text-muted-2">Credit up to</span><strong>' + SC.money(shop.terms.maxLimit) + "</strong></div>" +
          '<div class="d-flex justify-content-between text-small mt-1"><span class="text-muted-2">From</span><strong>' + shop.terms.rate + "% p.a.</strong></div>" +
          "</div></div>"
      }) +
      "</div></div>";
  }

  function notificationsPage() {
    return app.notificationsPage(user, "shop-action");
  }

  function settingsPage() {
    var defaults = { defaultRate: shop.terms.rate, graceDays: 3, autoReminders: true, smsAlerts: true, emailReceipts: true, maxLimit: shop.terms.maxLimit };
    var prefs = Object.assign(defaults, (SC.store.data.settings.shops || {})[shopId] || {});
    return app.title("Settings", "Credit terms, reminders and workspace preferences.",
        '<button class="btn btn-brand btn-sm" type="button" data-shop-action="save-settings">' + app.icon("fa-check") + "Save changes</button>") +
      '<div class="detail-grid">' +
      '<div class="dash-stack">' +
      app.panel({
        title: "Credit terms",
        sub: "New applications use these values. Existing accounts are unaffected.",
        body: '<div class="row g-3">' +
          '<div class="col-sm-6"><label class="form-label" for="set-rate">Interest rate (% per annum)</label><input class="form-control" id="set-rate" type="number" min="0" max="40" step="0.5" value="' + prefs.defaultRate + '"></div>' +
          '<div class="col-sm-6"><label class="form-label" for="set-limit">Maximum credit limit</label><div class="input-affix"><span class="input-prefix">' + SC.currencyLabel() + '</span><input class="form-control" id="set-limit" type="number" min="0" step="100" value="' + prefs.maxLimit + '"></div></div>' +
          '<div class="col-sm-6"><label class="form-label" for="set-min">Minimum term (months)</label><input class="form-control" id="set-min" type="number" min="1" max="12" value="' + shop.terms.minTerm + '"></div>' +
          '<div class="col-sm-6"><label class="form-label" for="set-max">Maximum term (months)</label><input class="form-control" id="set-max" type="number" min="1" max="24" value="' + shop.terms.maxTerm + '"></div>' +
          "</div>" +
          '<div class="mini-note mt-3">' + app.icon("fa-circle-info") + "A 12% annual rate on a " + SC.money(1000) + " loan over 3 months adds " + SC.money(SC.finance.interest(1000, 12, 3)) + " in interest.</div>"
      }) +
      app.panel({
        title: "Repayment follow-up",
        body:
          '<div class="row g-3"><div class="col-sm-6"><label class="form-label" for="set-grace">Grace period (days)</label><input class="form-control" id="set-grace" type="number" min="0" max="30" value="' + prefs.graceDays + '"></div></div>' +
          '<div class="divider-label my-3">Notifications</div>' +
          settingRow("set-reminders", "Automatic payment reminders", "Send an in-app reminder before an installment falls due.", prefs.autoReminders) +
          settingRow("set-sms", "SMS alerts", "Text customers when a payment is received or an account is overdue.", prefs.smsAlerts) +
          settingRow("set-email", "Email receipts", "Email a copy of each receipt to the customer.", prefs.emailReceipts)
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Workspace",
        body: '<div class="mini-stat"><span class="ms-label">Shop name</span><span class="ms-value">' + SC.escape(shop.name) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Owner account</span><span class="ms-value">' + SC.escape(user.email) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Data storage</span><span class="ms-value">Encrypted</span></div>' +
          '<div class="mt-3"><a class="btn btn-outline-brand btn-sm w-100" href="' + href("shop/shop-profile.html") + '">' + app.icon("fa-store") + "Edit shop profile</a></div>"
      }) +
      app.accountSettingsPanel(user) +
      app.panel({
        title: "Danger zone",
        sub: "Server data is maintained through the backend.",
        body: '<div class="callout info mb-3">' + app.icon("fa-circle-info") + "<div>Credit and payment records are managed by the server and cannot be reset from this workspace.</div></div>" +
          "<div class=\"text-small text-muted-2\">No shop-level reset endpoint is available.</div>"
      }) +
      "</div></div>";
  }

  function settingRow(id, title, sub, checked) {
    return (
      '<div class="setting-row d-flex align-items-start justify-content-between gap-3">' +
      "<div><div class=\"sr-title\">" + SC.escape(title) + "</div><div class=\"sr-sub\">" + SC.escape(sub) + "</div></div>" +
      '<div class="form-check form-switch mb-0"><input class="form-check-input" type="checkbox" id="' + id + '"' + (checked ? " checked" : "") + "></div></div>"
    );
  }

  function customerDetails() {
    var id = app.param("id");
    var customer = SC.data.customer(id) || SC.data.shopCustomers(shopId)[0];
    if (!customer) return emptyPage("Customer not found", "The customer may have been removed.", "fa-solid fa-user-slash", '<a class="btn btn-brand btn-sm" href="' + href("shop/customers.html") + '">Back to customers</a>');
    var cs = SC.data.customerStats(customer.id);
    var accounts = SC.data.accountsForCustomer(customer.id).filter(function (a) { return a.shopId === shopId; });
    var apps = SC.data.appsForCustomer(customer.id).filter(function (a) { return a.shopId === shopId; });
    var reps = SC.data.repaymentsForCustomer(customer.id).filter(function (r) { return r.shopId === shopId; });

    var accountsTable = accounts.length
      ? accounts.map(function (a) {
        return '<tr class="row-link" data-href="' + detail("shop/credit-details.html", a.id) + '"><td>' + SC.escape(a.ref) + "</td><td>" + SC.ui.typeBadge(a.type) + '</td><td class="num">' + SC.money(a.principal) + '</td><td class="num"><strong>' + SC.money(a.balance) + "</strong></td><td>" + SC.ui.statusBadge(a.status) + "</td></tr>";
      }).join("")
      : app.emptyRow(5, { title: "No accounts at this shop", text: "Approved applications become accounts once issued." });

    var appsTable = apps.length
      ? apps.slice(0, 6).map(function (a) {
        return '<tr class="row-link" data-href="' + detail("shop/application-details.html", a.id) + '"><td>' + SC.escape(a.ref) + "</td><td>" + SC.ui.typeBadge(a.type) + '</td><td class="num">' + SC.money(a.amount) + "</td><td>" + SC.ui.statusBadge(a.status) + '</td><td class="num text-faint">' + SC.formatDate(a.createdAt) + "</td></tr>";
      }).join("")
      : app.emptyRow(5, { title: "No applications", text: "This customer has not applied at your shop yet." });

    var payTable = reps.length
      ? reps.slice(0, 6).map(function (r) {
        return '<tr><td>' + SC.escape(r.ref) + '</td><td class="num">' + SC.money(r.amount) + "</td><td>" + SC.ui.methodBadge(r.method) + '</td><td class="num text-faint">' + SC.formatDate(r.date) + "</td></tr>";
      }).join("")
      : app.emptyRow(4, { title: "No payments yet", text: "Repayments will appear here once recorded." });

    return app.title("Customer profile", "A complete view of this customer's relationship with your shop.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-shop-action="edit-customer" data-id="' + customer.id + '">' + app.icon("fa-pen") + "Edit</button>" +
        (accounts.some(function (a) { return a.balance > 0.004; }) ? '<button class="btn btn-brand btn-sm" type="button" data-shop-action="pay-customer" data-id="' + customer.id + '">' + app.icon("fa-hand-holding-dollar") + "Record repayment</button>" : "")) +
      app.entityHero({
        name: customer.name,
        sub: SC.escape(customer.occupation || "Customer") + " · " + SC.escape(customer.phone) + " · Joined " + SC.formatDate(customer.joinedAt, "month"),
        meta: '<div class="d-flex gap-2 flex-wrap align-items-center">' + SC.ui.statusBadge(customer.status) +
          '<span class="chip">' + app.icon("fa-location-dot") + SC.escape(customer.address || "—") + "</span>" +
          (customer.email ? '<span class="chip">' + app.icon("fa-envelope") + SC.escape(customer.email) + "</span>" : "") + "</div>",
        actions: '<a class="btn btn-outline-brand btn-sm" href="' + href("shop/customers.html") + '">All customers</a>'
      }) +
      app.statGrid([
        { label: "Outstanding", value: SC.money(SC.sum(accounts.filter(function (a) { return a.balance > 0.004; }), "balance")), icon: "fa-solid fa-wallet" },
        { label: "Total borrowed", value: SC.money(SC.sum(accounts, "principal")), icon: "fa-solid fa-arrow-trend-up", tone: "info" },
        { label: "Repaid to your shop", value: SC.money(SC.sum(reps, "amount")), icon: "fa-solid fa-hand-holding-dollar", tone: "sand" },
        { label: "Credit limit", value: SC.money(customer.creditLimit), icon: "fa-solid fa-scale-balanced", tone: "" }
      ]) +
      '<div class="detail-grid mt-3">' +
      '<div class="dash-stack">' +
      app.panel({ title: "Credit accounts", flush: true, body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Account</th><th>Type</th><th class="num">Principal</th><th class="num">Balance</th><th>Status</th></tr></thead><tbody>' + accountsTable + "</tbody></table></div>" }) +
      app.panel({ title: "Applications", flush: true, body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Reference</th><th>Type</th><th class="num">Amount</th><th>Status</th><th class="num">Submitted</th></tr></thead><tbody>' + appsTable + "</tbody></table></div>" }) +
      app.panel({ title: "Recent payments", flush: true, body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Payment</th><th class="num">Amount</th><th>Method</th><th class="num">Date</th></tr></thead><tbody>' + payTable + "</tbody></table></div>" }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Profile details",
        body: SC.ui.detailRows([
          ["National ID", customer.nationalId || "—"],
          ["Address", customer.address || "—"],
          ["Occupation", customer.occupation || "—"],
          ["Phone", customer.phone],
          ["Email", customer.email || "—"],
          ["Customer since", SC.formatDate(customer.joinedAt)]
        ])
      }) +
      app.panel({
        title: "Internal notes",
        body: '<p class="text-small text-muted-2 mb-3">' + SC.escape(customer.notes || "No notes yet. Use notes to record arrangements, references or visit outcomes.") + "</p>" +
          '<div class="callout info">' + app.icon("fa-lock") + "<div>Notes are visible to the shop owner and attendants only.</div></div>"
      }) +
      app.panel({
        title: "Relationship",
        body: '<div class="mini-stat"><span class="ms-label">Pending applications</span><span class="ms-value">' + cs.pendingApplications + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Overdue accounts</span><span class="ms-value" style="color:' + (cs.overdue ? "var(--danger-600)" : "inherit") + '">' + cs.overdue + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Active accounts</span><span class="ms-value">' + cs.activeAccounts + "</span></div>"
      }) +
      "</div></div>";
  }

  function applicationDetails() {
    var id = app.param("id");
    var application = SC.data.application(id);
    if (!application || application.shopId !== shopId) {
      return emptyPage("Application not found", "This application is not part of your shop's credit book.", "fa-solid fa-file-circle-xmark", '<a class="btn btn-brand btn-sm" href="' + href("shop/applications.html") + '">Back to applications</a>');
    }
    var customer = SC.data.customer(application.customerId) || { name: "Customer" };
    var existingAccount = SC.store.query("accounts", function (a) { return a.applicationId === application.id; })[0];
    var total = SC.finance.totalPayable(application.amount, application.interestRate, application.termMonths);
    var monthly = SC.finance.monthlyDue(application.amount, application.interestRate, application.termMonths);

    var items = application.items
      ? '<div class="table-shell"><table class="item-lines"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Line total</th></tr></thead><tbody>' +
        application.items.map(function (i) {
          return "<tr><td>" + SC.escape(i.name) + '</td><td class="num">' + i.qty + '</td><td class="num">' + SC.money(i.unitPrice) + '</td><td class="num">' + SC.money(i.qty * i.unitPrice) + "</td></tr>";
        }).join("") +
        '<tr><td colspan="3" class="num"><strong>Goods total</strong></td><td class="num"><strong>' + SC.money(application.amount) + "</strong></td></tr></tbody></table></div>"
      : '<div class="callout info">' + app.icon("fa-money-bill-transfer") + "<div>Cash loan of <strong>" + SC.money(application.amount) + "</strong> requested. Disburse at the counter or via the recorded mobile method.</div></div>";

    var timeline =
      '<div class="timeline">' +
      '<div class="timeline-item is-done"><div class="ti-title">Application submitted</div><div class="ti-meta">' + SC.formatDateTime(application.createdAt) + " · " + SC.escape(application.channel || "Customer portal") + "</div></div>" +
      (application.decidedAt
        ? '<div class="timeline-item ' + (application.status === "rejected" ? "is-danger" : "is-done") + '"><div class="ti-title">' + (application.status === "rejected" ? "Rejected" : "Approved") + " by " + SC.escape(application.reviewedBy || "shop") + '</div><div class="ti-meta">' + SC.formatDateTime(application.decidedAt) + "</div>" +
          (application.decisionNote ? '<div class="ti-note">' + SC.escape(application.decisionNote) + "</div>" : "") + "</div>"
        : '<div class="timeline-item is-current"><div class="ti-title">Waiting for a decision</div><div class="ti-meta">Review capacity and repayment history before deciding.</div></div>') +
      (application.issuedAt
        ? '<div class="timeline-item is-done"><div class="ti-title">Credit issued</div><div class="ti-meta">' + SC.formatDateTime(application.issuedAt) + (existingAccount ? " · " + SC.escape(existingAccount.ref) : "") + "</div></div>"
        : application.status === "approved" ? '<div class="timeline-item is-current"><div class="ti-title">Ready to issue</div><div class="ti-meta">Approved. Issue the credit to open the account.</div></div>' : "") +
      "</div>";

    var decisionPanel;
    if (application.status === "pending" || application.status === "review") {
      decisionPanel =
        '<div class="callout warn mb-3">' + app.icon("fa-hourglass-half") + "<div>This application needs a decision. Approving creates an approval record; rejecting requires a written reason.</div></div>" +
        '<div class="d-flex gap-2 flex-wrap"><button class="btn btn-brand btn-sm flex-grow-1" type="button" data-shop-action="approve" data-id="' + application.id + '">' + app.icon("fa-check") + "Approve</button>" +
        '<button class="btn btn-danger-soft btn-sm flex-grow-1" type="button" data-shop-action="reject" data-id="' + application.id + '">' + app.icon("fa-xmark") + "Reject</button></div>";
    } else if (application.status === "approved") {
      decisionPanel =
        '<div class="callout good mb-3">' + app.icon("fa-circle-check") + "<div>Approved" + (application.decisionNote ? " — " + SC.escape(application.decisionNote) : "") + ". Issue the credit when the customer is ready.</div></div>" +
        '<button class="btn btn-brand btn-sm w-100" type="button" data-shop-action="issue" data-id="' + application.id + '">' + app.icon(application.type === "goods" ? "fa-bag-shopping" : "fa-money-bill-transfer") + "Issue credit</button>";
    } else if (application.status === "disbursed") {
      decisionPanel =
        '<div class="callout good mb-3">' + app.icon("fa-truck-fast") + "<div>This application was issued" + (existingAccount ? " as <strong>" + SC.escape(existingAccount.ref) + "</strong>" : "") + ".</div></div>" +
        (existingAccount ? '<a class="btn btn-brand btn-sm w-100" href="' + detail("shop/credit-details.html", existingAccount.id) + '">Open credit account</a>' : "");
    } else {
      decisionPanel =
        '<div class="callout danger mb-3">' + app.icon("fa-circle-xmark") + "<div><strong>Rejected</strong>" + (application.decisionNote ? " — " + SC.escape(application.decisionNote) : "") + "</div></div>" +
        '<p class="text-small text-muted-2 mb-0">A rejection is final for this request. The customer can submit a new application when circumstances change.</p>';
    }

    return app.title("Application " + SC.escape(application.ref), "Review the request, make a decision and issue the credit.",
        '<a class="btn btn-outline-brand btn-sm" href="' + href("shop/applications.html") + '">' + app.icon("fa-arrow-left") + "All applications</a>" +
        (application.status === "disbursed" && existingAccount ? '<a class="btn btn-brand btn-sm" href="' + detail("shop/credit-details.html", existingAccount.id) + '">Open account</a>' : "")) +
      '<div class="detail-grid">' +
      '<div class="dash-stack">' +
      '<div class="panel"><div class="panel-body">' +
      '<div class="d-flex justify-content-between align-items-start gap-3 flex-wrap mb-3">' +
      "<div>" + SC.ui.person(customer.name, customer.phone, { size: "md" }) + '<div class="mt-2"><a class="btn-link-brand text-small" href="' + detail("shop/customer-details.html", customer.id) + '">Open customer profile ' + app.icon("fa-arrow-right") + "</a></div></div>" +
      '<div class="text-end"><div class="text-micro text-faint text-uppercase" style="letter-spacing:.1em">Requested amount</div>' +
      '<div class="amount-display">' + SC.money(application.amount) + "</div>" +
      '<div class="d-flex gap-2 justify-content-end mt-1">' + SC.ui.typeBadge(application.type) + SC.ui.statusBadge(application.status) + "</div></div></div>" +
      '<div class="divider-label">Purpose</div><p class="text-muted-2 mb-3">' + SC.escape(application.purpose || "No purpose recorded.") + "</p>" +
      (application.items ? '<div class="divider-label mb-2">Items requested</div>' + items : items) +
      "</div></div>" +
      app.panel({ title: "Decision timeline", body: timeline }) +
      (existingAccount ? app.panel({
        title: "Issued account",
        body: '<div class="mini-stat"><span class="ms-label">Account</span><span class="ms-value">' + SC.escape(existingAccount.ref) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Balance</span><span class="ms-value">' + SC.money(existingAccount.balance) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Total payable</span><span class="ms-value">' + SC.money(existingAccount.totalPayable) + "</span></div>" +
          '<div class="mt-3"><button class="btn btn-outline-brand btn-sm w-100" type="button" data-shop-action="pay" data-id="' + existingAccount.id + '">' + app.icon("fa-hand-holding-dollar") + "Record repayment</button></div>"
      }) : "") +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Decision",
        body: decisionPanel
      }) +
      app.panel({
        title: "Credit summary",
        body: '<div class="pay-summary">' +
          '<div class="ps-row"><span>Principal</span><strong>' + SC.money(application.amount) + "</strong></div>" +
          '<div class="ps-row"><span>Interest at ' + application.interestRate + "% p.a.</span><strong>" + SC.money(total - application.amount) + "</strong></div>" +
          '<div class="ps-row"><span>Term</span><strong>' + SC.pluralize(application.termMonths, "month") + "</strong></div>" +
          '<div class="ps-row total"><span>Total payable</span><strong>' + SC.money(total) + "</strong></div></div>" +
          '<div class="mini-stat mt-2"><span class="ms-label">Monthly installment</span><span class="ms-value">' + SC.money(monthly) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Channel</span><span class="ms-value">' + SC.escape(application.channel || "—") + "</span></div>" +
          '<div class="mini-note mt-2">' + app.icon("fa-shield-halved") + "Validate identity and ability to repay before issuing.</div>"
      }) +
      app.panel({
        title: "Customer snapshot",
        body: '<div class="mini-stat"><span class="ms-label">Credit limit</span><span class="ms-value">' + SC.money(customer.creditLimit) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Occupation</span><span class="ms-value">' + SC.escape(customer.occupation || "—") + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Customer since</span><span class="ms-value">' + SC.formatDate(customer.joinedAt, "month") + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Applications at this shop</span><span class="ms-value">' + SC.data.appsForCustomer(customer.id).filter(function (a) { return a.shopId === shopId; }).length + "</span></div>"
      }) +
      "</div></div>";
  }

  function creditDetails() {
    var id = app.param("id");
    var account = SC.data.account(id);
    if (!account || account.shopId !== shopId) {
      return emptyPage("Account not found", "This credit account is not part of your shop's book.", "fa-solid fa-wallet", '<a class="btn btn-brand btn-sm" href="' + href("shop/credit-accounts.html") + '">Back to accounts</a>');
    }
    var customer = SC.data.customer(account.customerId) || { name: "Customer" };
    var payments = SC.data.repaymentsForAccount(account.id);
    var pct = SC.finance.progress(account.amountPaid, account.totalPayable);
    var monthly = SC.finance.monthlyDue(account.principal, account.interestRate, account.termMonths);
    var start = SC.toDate(account.startDate) || new Date();
    var scheduleRows = [];
    for (var i = 1; i <= account.termMonths; i++) {
      var dueDate = SC.addMonths(SC.iso(start), i);
      var dueNumber = i * monthly;
      var paidByDue = SC.sum(payments.filter(function (p) { return SC.toDate(p.date) <= SC.toDate(dueDate); }), "amount");
      var paid = Math.min(dueNumber, Math.max(0, paidByDue - (i - 1) * monthly));
      var state = paid >= monthly - 0.01 ? "Paid" : (SC.toDate(dueDate) < new Date() ? "Overdue" : "Upcoming");
      scheduleRows.push(
        "<tr><td>Installment " + i + '</td><td class="num">' + SC.formatDate(dueDate) + '</td><td class="num">' + SC.money(monthly) + '</td><td class="num">' + SC.money(paid) + "</td><td>" +
        '<span class="badge-status ' + (state === "Paid" ? "is-paid" : state === "Overdue" ? "is-overdue" : "is-pending") + '">' + state + "</span></td></tr>"
      );
    }

    var payRows = payments.length
      ? payments.map(function (r) {
        return '<tr class="row-link" data-href="' + detail("shop/payment-details.html", r.id) + '"><td>' + SC.escape(r.ref) + "</td><td>" + SC.ui.methodBadge(r.method) + '</td><td class="num">' + SC.money(r.amount) + '</td><td class="num text-faint">' + SC.formatDate(r.date) + "</td></tr>";
      }).join("")
      : app.emptyRow(4, { title: "No payments yet", text: "Record the first repayment to start tracking progress." });

    return app.title("Credit account " + SC.escape(account.ref), SC.escape(customer.name) + " · " + SC.escape(account.purpose || "Credit facility"),
        '<button class="btn btn-outline-brand btn-sm" type="button" data-shop-action="print-statement">' + app.icon("fa-print") + "Statement</button>" +
        (account.balance > 0.004 ? '<button class="btn btn-brand btn-sm" type="button" data-shop-action="pay" data-id="' + account.id + '">' + app.icon("fa-hand-holding-dollar") + "Record repayment</button>" : "")) +
      app.entityHero({
        name: customer.name,
        sub: SC.escape(account.ref) + " · " + SC.escape(account.purpose || "Credit facility") + " · Opened " + SC.formatDate(account.startDate),
        meta: '<div class="d-flex gap-2 flex-wrap align-items-center">' + SC.ui.statusBadge(account.status) + SC.ui.typeBadge(account.type) +
          '<span class="chip">' + app.icon("fa-calendar") + "Next due " + (account.nextDueDate ? SC.formatDate(account.nextDueDate) : "—") + "</span></div>",
        actions: '<a class="btn btn-outline-brand btn-sm" href="' + detail("shop/customer-details.html", customer.id) + '">Customer profile</a>'
      }) +
      app.statGrid([
        { label: "Outstanding balance", value: SC.money(account.balance), icon: "fa-solid fa-wallet", tone: account.status === "overdue" ? "danger" : "" },
        { label: "Total payable", value: SC.money(account.totalPayable), icon: "fa-solid fa-file-invoice-dollar", tone: "info" },
        { label: "Amount paid", value: SC.money(account.amountPaid), icon: "fa-solid fa-hand-holding-dollar", tone: "" },
        { label: "Monthly installment", value: SC.money(monthly), icon: "fa-solid fa-calendar-day", tone: "sand" }
      ]) +
      '<div class="detail-grid mt-3">' +
      '<div class="dash-stack">' +
      app.panel({
        title: "Repayment progress",
        body: '<div class="d-flex justify-content-between align-items-end mb-2"><div><div class="text-micro text-faint text-uppercase" style="letter-spacing:.1em">Repaid</div>' +
          '<div style="font-family:var(--font-display);font-size:1.8rem;font-weight:600;color:var(--forest-900)">' + pct + "%</div></div>" +
          '<div class="text-end text-small text-muted-2">' + SC.money(account.amountPaid) + " of " + SC.money(account.totalPayable) + "</div></div>" +
          SC.ui.progress(pct, account.status === "overdue" ? "warn" : "") +
          (account.status === "overdue" ? '<div class="callout danger mt-3">' + app.icon("fa-triangle-exclamation") + "<div>This account is <strong>" + SC.daysOverdue(account.nextDueDate) + " days overdue</strong>. Send a reminder or record a part payment.</div></div>" : ""),
        actions: account.status === "overdue" ? '<button class="btn btn-gold btn-sm" type="button" data-shop-action="remind" data-id="' + account.id + '">' + app.icon("fa-bell") + "Remind</button>" : ""
      }) +
      (account.items ? app.panel({
        title: "Goods financed",
        body: '<div class="table-shell"><table class="item-lines"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Total</th></tr></thead><tbody>' +
          account.items.map(function (it) {
            return "<tr><td>" + SC.escape(it.name) + '</td><td class="num">' + it.qty + '</td><td class="num">' + SC.money(it.unitPrice) + '</td><td class="num">' + SC.money(it.qty * it.unitPrice) + "</td></tr>";
          }).join("") + "</tbody></table></div>"
      }) : "") +
      app.panel({
        title: "Repayment schedule",
        sub: "Installments are indicative; part payments are allocated across principal and interest.",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Installment</th><th class="num">Due date</th><th class="num">Amount</th><th class="num">Allocated</th><th>Status</th></tr></thead><tbody>' + scheduleRows.join("") + "</tbody></table></div>"
      }) +
      app.panel({
        title: "Payment history",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Payment</th><th>Method</th><th class="num">Amount</th><th class="num">Date</th></tr></thead><tbody>' + payRows + "</tbody></table></div>"
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Account terms",
        body: '<div class="pay-summary">' +
          '<div class="ps-row"><span>Principal</span><strong>' + SC.money(account.principal) + "</strong></div>" +
          '<div class="ps-row"><span>Interest rate</span><strong>' + account.interestRate + "% p.a.</strong></div>" +
          '<div class="ps-row"><span>Term</span><strong>' + SC.pluralize(account.termMonths, "month") + "</strong></div>" +
          '<div class="ps-row"><span>Started</span><strong>' + SC.formatDate(account.startDate) + "</strong></div>" +
          '<div class="ps-row total"><span>Balance</span><strong>' + SC.money(account.balance) + "</strong></div></div>" +
          '<div class="mini-stat mt-2"><span class="ms-label">Issued by</span><span class="ms-value">' + SC.escape(account.issuedBy || "—") + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Due date</span><span class="ms-value">' + SC.formatDate(account.dueDate) + "</span></div>"
      }) +
      app.panel({
        title: "Customer",
        body: SC.ui.person(customer.name, customer.phone, { size: "md" }) +
          '<div class="mini-stat mt-3"><span class="ms-label">Occupation</span><span class="ms-value">' + SC.escape(customer.occupation || "—") + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Credit limit</span><span class="ms-value">' + SC.money(customer.creditLimit) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Email</span><span class="ms-value">' + SC.escape(customer.email || "—") + "</span></div>" +
          '<a class="btn btn-outline-brand btn-sm w-100 mt-3" href="' + detail("shop/customer-details.html", customer.id) + '">Open customer profile</a>'
      }) +
      app.panel({
        title: "Notes",
        body: '<p class="text-small text-muted-2 mb-0">' + SC.escape(account.notes || "No account notes yet.") + "</p>"
      }) +
      "</div></div>";
  }

  function paymentDetails() {
    var id = app.param("id");
    var repayment = SC.data.repayment(id);
    var receipt = repayment ? SC.data.receipt(repayment.receiptId) : SC.data.receipt(id);
    if (!repayment && receipt) {
      repayment = SC.data.repayment(receipt.repaymentId);
    }
    if (!repayment || repayment.shopId !== shopId) {
      return emptyPage("Payment not found", "This payment is not part of your shop's records.", "fa-regular fa-receipt", '<a class="btn btn-brand btn-sm" href="' + href("shop/repayments.html") + '">Back to repayments</a>');
    }
    if (!receipt) receipt = SC.store.query("receipts", function (r) { return r.repaymentId === repayment.id; })[0];
    var account = SC.data.account(repayment.accountId) || {};
    var customer = SC.data.customer(repayment.customerId) || { name: repayment.issuedTo || "Customer" };

    return app.title("Payment " + SC.escape(repayment.ref), "Recorded " + SC.formatDateTime(repayment.date) + " by " + SC.escape(repayment.recordedBy || "staff") + ".",
        '<a class="btn btn-outline-brand btn-sm" href="' + href("shop/repayments.html") + '">' + app.icon("fa-arrow-left") + "All payments</a>" +
        '<button class="btn btn-brand btn-sm" type="button" data-shop-action="print-receipt" data-id="' + (receipt ? receipt.id : "") + '">' + app.icon("fa-print") + "Print receipt</button>") +
      '<div class="detail-grid">' +
      '<div class="dash-stack">' +
      (receipt ? app.panel({ title: "Receipt document", body: SC.ui.receiptHTML(receipt) }) :
        app.panel({ title: "Receipt missing", body: SC.ui.callout("No receipt document is attached to this payment.", "warn") })) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Payment details",
        body: SC.ui.detailRows([
          ["Payment reference", repayment.ref],
          ["Amount", SC.money(repayment.amount)],
          ["Principal portion", SC.money(repayment.principalPortion)],
          ["Interest portion", SC.money(repayment.interestPortion)],
          ["Method", SC.ui.methodLabel(repayment.method)],
          ["Date", SC.formatDateTime(repayment.date)],
          ["Recorded by", repayment.recordedBy || "—"],
          ["Note", repayment.note || "—"]
        ])
      }) +
      app.panel({
        title: "Applied to",
        body: '<div class="mini-stat"><span class="ms-label">Account</span><span class="ms-value">' + SC.escape(account.ref || "—") + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Type</span><span class="ms-value">' + (account.type ? SC.ui.typeBadge(account.type) : "—") + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Outstanding after</span><span class="ms-value">' + SC.money(receipt ? receipt.balanceAfter : account.balance || 0) + "</span></div>" +
          (account.id ? '<a class="btn btn-outline-brand btn-sm w-100 mt-3" href="' + detail("shop/credit-details.html", account.id) + '">Open credit account</a>' : "")
      }) +
      app.panel({
        title: "Customer",
        body: SC.ui.person(customer.name, customer.phone || "", { size: "md" }) +
          (customer.id ? '<a class="btn btn-outline-brand btn-sm w-100 mt-3" href="' + detail("shop/customer-details.html", customer.id) + '">Open customer profile</a>' : "")
      }) +
      "</div></div>";
  }

  /* --------------------------------------------------------------- modals etc */

  function editShopModal() {
    var api = SC.ui.modal({
      title: "Edit shop profile",
      size: "lg",
      body:
        '<div id="es-error" hidden></div>' +
        '<div class="row g-3">' +
        '<div class="col-sm-7"><label class="form-label" for="es-name">Shop name</label><input class="form-control" id="es-name" value="' + SC.escape(shop.name) + '"></div>' +
        '<div class="col-sm-5"><label class="form-label" for="es-category">Category</label><input class="form-control" id="es-category" value="' + SC.escape(shop.category) + '"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="es-phone">Phone</label><input class="form-control" id="es-phone" value="' + SC.escape(shop.phone) + '"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="es-email">Email</label><input class="form-control" id="es-email" type="email" value="' + SC.escape(shop.email) + '"></div>' +
        '<div class="col-sm-7"><label class="form-label" for="es-address">Street address</label><input class="form-control" id="es-address" value="' + SC.escape(shop.address) + '"></div>' +
        '<div class="col-sm-5"><label class="form-label" for="es-city">City</label><input class="form-control" id="es-city" value="' + SC.escape(shop.city) + '"></div>' +
        '<div class="col-12"><label class="form-label" for="es-description">Description</label><textarea class="form-control" id="es-description" rows="3">' + SC.escape(shop.description) + "</textarea></div>" +
        "</div>",
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Cancel</button>' +
        '<button class="btn btn-brand btn-sm" type="button" id="es-save">Save profile</button>',
      onShown: function (m) {
        m.el.querySelector("#es-save").addEventListener("click", function () {
          var name = m.el.querySelector("#es-name").value.trim();
          var email = m.el.querySelector("#es-email").value.trim();
          var err = m.el.querySelector("#es-error");
          if (!name) {
            err.hidden = false;
            err.innerHTML = SC.ui.callout("Shop name is required.", "danger");
            return;
          }
          SC.api.request("/shops/" + encodeURIComponent(shopId), {
            method: "PATCH",
            body: {
            name: name,
            category: m.el.querySelector("#es-category").value.trim(),
            phone: m.el.querySelector("#es-phone").value.trim(),
            email: email,
            address: m.el.querySelector("#es-address").value.trim(),
            city: m.el.querySelector("#es-city").value.trim(),
            description: m.el.querySelector("#es-description").value.trim()
            }
          }).then(function (result) {
            var updated = result.shop;
            updated.status = String(updated.status || "").toLowerCase();
            updated.terms = shop.terms;
            SC.store.update("shops", shopId, updated);
            m.hide();
            SC.ui.toast("Profile saved", "Your shop details have been updated.", "success");
            renderPage();
          }).catch(function (error) {
            err.hidden = false;
            err.innerHTML = SC.ui.callout(SC.escape(error.message), "danger");
          });
        });
      }
    });
    return api;
  }

  function saveSettings() {
    var rate = Number(document.getElementById("set-rate").value);
    var limit = Number(document.getElementById("set-limit").value);
    var min = Number(document.getElementById("set-min").value);
    var max = Number(document.getElementById("set-max").value);
    var grace = Number(document.getElementById("set-grace").value);
    if (!(rate >= 0) || !(limit > 0) || !(min >= 1) || !(max >= min)) {
      SC.ui.toast("Check the terms", "Use a valid rate, limit and term range.", "error");
      return;
    }
    SC.api.request("/shops/" + encodeURIComponent(shopId) + "/settings", {
      method: "PATCH",
      body: {
        defaultRate: rate,
        maxLimit: limit,
        minTerm: min,
        maxTerm: max,
        graceDays: grace,
        autoReminders: document.getElementById("set-reminders").checked,
        smsAlerts: document.getElementById("set-sms").checked,
        emailReceipts: document.getElementById("set-email").checked
      }
    }).then(function (result) {
      shop.terms = {
        rate: Number(result.terms.defaultRate),
        maxLimit: Number(result.terms.maxLimit),
        minTerm: Number(result.terms.minTerm),
        maxTerm: Number(result.terms.maxTerm)
      };
      SC.store.data.settings.shops = SC.store.data.settings.shops || {};
      SC.store.data.settings.shops[shopId] = Object.assign({}, result.terms, result.prefs);
      SC.store.update("shops", shopId, {
        defaultRate: result.terms.defaultRate,
        maxLimit: result.terms.maxLimit,
        minTerm: result.terms.minTerm,
        maxTerm: result.terms.maxTerm,
        terms: shop.terms
      });
      SC.ui.toast("Settings saved", "New applications will use the updated terms.", "success");
      renderPage();
    }).catch(function (error) {
      SC.ui.toast("Settings not saved", error.message, "error");
    });
  }

  function exportApplications() {
    var rows = SC.data.appsForShop(shopId).map(function (a) {
      return [
        a.id, a.ref, a.customerId, customerName(a.customerId), a.type, a.amount, a.termMonths,
        a.interestRate, a.purpose, JSON.stringify(a.items || []), a.channel, a.status,
        a.createdAt, a.decidedAt || "", a.reviewedBy || "", a.decisionNote || "", a.issuedAt || "", a.dueDate || ""
      ];
    });
    SC.ui.exportCSV("applications-" + SC.iso(new Date()) + ".csv",
      ["Application ID", "Reference", "Customer ID", "Customer", "Type", "Amount (TZS)", "Term months", "Interest rate", "Purpose", "Items", "Channel", "Status", "Submitted", "Decided", "Reviewed by", "Decision note", "Issued", "Due date"], rows);
  }

  function exportAccounts() {
    var rows = SC.data.accountsForShop(shopId).map(function (a) {
      return [
        a.id, a.ref, a.applicationId, a.customerId, customerName(a.customerId), a.type, a.principal,
        a.interestRate, a.termMonths, a.totalPayable, a.amountPaid, a.balance, a.status, a.purpose,
        JSON.stringify(a.items || []), a.startDate, a.issuedAt, a.dueDate, a.nextDueDate || "", a.issuedBy, a.notes || ""
      ];
    });
    SC.ui.exportCSV("credit-accounts-" + SC.iso(new Date()) + ".csv",
      ["Account ID", "Account", "Application ID", "Customer ID", "Customer", "Type", "Principal (TZS)", "Interest rate", "Term months", "Total payable (TZS)", "Paid (TZS)", "Balance (TZS)", "Status", "Purpose", "Items", "Start date", "Issued", "Due date", "Next due", "Issued by", "Notes"], rows);
  }

  function exportRepayments() {
    var rows = SC.data.repaymentsForShop(shopId).map(function (r) {
      return [r.id, r.ref, r.customerId, customerName(r.customerId), r.accountId, accountLabel(r.accountId), r.amount, r.principalPortion, r.interestPortion, r.method, r.date, r.recordedBy, r.note || "", r.receiptId || ""];
    });
    SC.ui.exportCSV("repayments-" + SC.iso(new Date()) + ".csv", ["Payment ID", "Payment", "Customer ID", "Customer", "Account ID", "Account", "Amount (TZS)", "Principal (TZS)", "Interest (TZS)", "Method", "Date", "Recorded by", "Note", "Receipt ID"], rows);
  }

  function exportCustomers() {
    var rows = SC.data.shopCustomers(shopId).map(function (c) {
      return [c.id, c.name, c.phone, c.email, c.occupation, c.address, c.creditLimit, c.status, c.joinedAt, (c.shopIds || []).join(";")];
    });
    SC.ui.exportCSV("customers-" + SC.iso(new Date()) + ".csv", ["Customer ID", "Name", "Phone", "Email", "Occupation", "Address", "Credit limit (TZS)", "Status", "Joined", "Shop IDs"], rows);
  }

  function exportReportSummary() {
    var data = monthly(6);
    SC.ui.exportCSV(
      "shop-report-" + SC.iso(new Date()) + ".csv",
      ["Month", "Credit issued (TZS)", "Collected (TZS)"],
      data.map(function (m) { return [m.label + " " + m.year, m.issued, m.collected]; })
    );
  }

  function exportReceipts() {
    var rows = SC.data.receiptsForShop(shopId).map(function (r) {
      return [r.id, r.ref, r.repaymentId, r.customerId, r.issuedTo, r.accountId, accountLabel(r.accountId), r.amount, r.method, r.balanceAfter, r.date, r.issuedBy];
    });
    SC.ui.exportCSV("receipts-" + SC.iso(new Date()) + ".csv", ["Receipt ID", "Receipt", "Payment ID", "Customer ID", "Customer", "Account ID", "Account", "Amount (TZS)", "Method", "Balance after (TZS)", "Date", "Issued by"], rows);
  }

  function printReceipt(id) {
    var receipt = SC.data.receipt(id);
    if (receipt) SC.ui.printReceipt(receipt);
  }

  function openPaymentForAccount(accountId) {
    var account = SC.data.account(accountId);
    if (!account) { SC.ui.toast("Account not found", "Refresh and try again.", "error"); return; }
    app.paymentModal(account, { onDone: function () { renderPage(); } });
  }

  function remind(accountId) {
    SC.flows.sendReminder(accountId).then(function (result) {
      if (!result.ok) { SC.ui.toast("Could not send reminder", result.error, "error"); return; }
      SC.ui.toast("Reminder sent", "The customer will see it in their portal.", "success");
    });
  }

  /* ---------------------------------------------------------------- actions */

  actionMap = {
    "add-customer": function () {
      app.customerModal(shopId, { onDone: function (r) { SC.ui.toast("Customer saved", r.customer.name + " is now in your credit book.", "success"); renderPage(); } });
    },
    "add-attendant": function () {
      app.attendantModal(shopId, { onDone: function () { renderPage(); } });
    },
    "pay-picker": openPaymentPicker,
    "pay": openPaymentForAccount,
    "pay-customer": function (id) {
      var account = SC.data.accountsForCustomer(id).filter(function (a) { return a.shopId === shopId && a.balance > 0.004; })[0];
      if (!account) { SC.ui.toast("Nothing to collect", "This customer has no open balance at your shop.", "info"); return; }
      openPaymentForAccount(account.id);
    },
    "approve": function (id) {
      var a = SC.data.application(id);
      if (!a) return;
      app.approveModal(a, { onDone: function () { renderPage(); } });
    },
    "reject": function (id) {
      var a = SC.data.application(id);
      if (!a) return;
      app.rejectModal(a, { onDone: function () { renderPage(); } });
    },
    "issue": function (id) {
      var a = SC.data.application(id);
      if (!a) return;
      app.issueModal(a, { onDone: function () { renderPage(); } });
    },
    "receipt": function (id) {
      var receipt = SC.data.receipt(id);
      if (receipt) app.receiptModal(receipt);
    },
    "print-receipt": function (id) { printReceipt(id); },
    "remind": function (id) { remind(id); },
    "remind-all": function () {
      var overdue = SC.data.accountsForShop(shopId).filter(function (a) { return a.status === "overdue" && a.balance > 0; });
      if (!overdue.length) { SC.ui.toast("Nothing to follow up", "No overdue accounts right now.", "info"); return; }
      SC.ui.confirm({
        title: "Send reminders",
        icon: "fa-bell",
        tone: "brand",
        message: "Send a payment reminder to " + overdue.length + " customer" + (overdue.length === 1 ? "" : "s") + " with overdue balances?",
        confirmLabel: "Send reminders"
      }).then(function (ok) {
        if (!ok) return;
        Promise.all(overdue.map(function (a) { return SC.flows.sendReminder(a.id); }))
            .then(function (results) {
              var sent = results.filter(function (r) { return r.ok; }).length;
              var failed = results.length - sent;
              if (failed) {
                SC.ui.toast("Reminders partial", sent + " sent, " + failed + " skipped (notifications off or settled).", "info");
              } else {
                SC.ui.toast("Reminders sent", sent + " customer" + (sent === 1 ? "" : "s") + " notified in their portal.", "success");
              }
            });
      });
    },
    "edit-customer": function (id) {
      var customer = SC.data.customer(id);
      if (customer) saveCustomerEdit(customer);
    },
    "edit-shop": editShopModal,
    "save-settings": saveSettings,
    "mark-all-read": function () {
      SC.flows.markAllRead(user).then(function (count) {
        SC.ui.toast("All caught up", count + " update" + (count === 1 ? "" : "s") + " marked as read.", "success");
        renderPage();
      }).catch(function (error) {
        SC.ui.toast("Could not update notifications", error.message, "error");
      });
    },
    "open-notification": function (id, el) {
      var n = SC.data.notification ? SC.data.notification(id) : SC.store.get("notifications", id);
      if (n && !n.read) SC.flows.markRead(n.id).catch(function (error) {
        SC.ui.toast("Could not update notification", error.message, "error");
      });
    },
    "toggle-attendant": function (id) {
      var u = SC.data.user(id);
      if (!u) return;
      var next = u.status === "active" ? "inactive" : "active";
      SC.ui.confirm({
        title: next === "inactive" ? "Deactivate attendant?" : "Reactivate attendant?",
        message: next === "inactive"
          ? "<strong>" + SC.escape(u.name) + "</strong> will lose access to the credit desk immediately."
          : "<strong>" + SC.escape(u.name) + "</strong> will be able to sign in and use the credit desk again.",
        confirmLabel: next === "inactive" ? "Deactivate" : "Reactivate",
        tone: next === "inactive" ? "danger" : "brand"
      }).then(function (ok) {
        if (!ok) return;
        SC.flows.setUserStatus(u.id, next).then(function (result) {
          if (!result.ok) { SC.ui.toast("Could not update attendant", result.error, "error"); return; }
          SC.ui.toast("Attendant updated", u.name + " is now " + next + ".", "success");
          renderPage();
        });
      });
    },
    "export-apps": exportApplications,
    "export-repayments": exportRepayments,
    "export-customers": exportCustomers,
    "report-summary": exportReportSummary,
    "export-accounts": exportAccounts,
    "export-receipts": exportReceipts,
    "print-report": function () { window.print(); },
    "print-statement": function () {
      var sheet = document.getElementById("report-sheet") || content;
      if (!sheet) { window.print(); return; }
      var title = "Account statement";
      var node = document.createElement("div");
      node.className = "report-sheet";
      node.innerHTML = '<div class="report-sheet-head"><div><h2>' + SC.escape(shop.name) + "</h2><div class=\"text-small text-muted-2\">" + SC.escape(title) + "</div></div><div class=\"rsh-meta\">" + SC.formatDate(new Date(), "long") + "</div></div>" + content.innerHTML;
      SC.ui.printNode(node);
    }
  };

  /* ------------------------------------------------------------------ mounts */

  var routes = {
    dashboard: dashboard,
    reports: reports,
    applications: applicationsPage,
    "credit-accounts": function () { return accountsPage(null, "Credit accounts", "All open and closed credit facilities at your shop."); },
    "goods-credit": function () { return accountsPage("goods", "Goods on credit", "Physical goods financed for your customers, separate from cash loans."); },
    "cash-loans": function () { return accountsPage("cash", "Cash loans", "Money advanced to customers, tracked separately from goods credit."); },
    repayments: repaymentsPage,
    overdue: overduePage,
    receipts: receiptsPage,
    customers: customersPage,
    attendants: attendantsPage,
    "shop-profile": shopProfile,
    notifications: notificationsPage,
    settings: settingsPage,
    "customer-details": customerDetails,
    "application-details": applicationDetails,
    "credit-details": creditDetails,
    "payment-details": paymentDetails
  };

  function renderCharts() {
    if (page === "dashboard") {
      var series = monthly(6);
      SC.charts.area("chart-collections", series.map(function (m) { return m.label; }), [
        { label: "Collected", data: series.map(function (m) { return m.collected; }), borderColor: SC.charts.palette.emerald, backgroundColor: SC.charts.palette.emeraldSoft },
        { label: "Credit issued", data: series.map(function (m) { return m.issued; }), borderColor: SC.charts.palette.gold, backgroundColor: "rgba(166,124,55,.08)" }
      ]);
      var s = stats();
      SC.charts.doughnut("chart-mix", ["Goods credit", "Cash loans"], [s.goodsExposure, s.cashExposure], [SC.charts.palette.gold, SC.charts.palette.info]);
    }
    if (page === "reports") {
      var data = monthly(6);
      SC.charts.bar("chart-report-bars", data.map(function (m) { return m.label; }), [
        { label: "Credit issued", data: data.map(function (m) { return m.issued; }), backgroundColor: SC.charts.palette.gold },
        { label: "Collected", data: data.map(function (m) { return m.collected; }), backgroundColor: SC.charts.palette.emerald }
      ]);
      var aging = agingBuckets();
      SC.charts.bar("chart-report-aging", aging.map(function (b) { return b.label; }), [
        { label: "Outstanding", data: aging.map(function (b) { return b.value; }), backgroundColor: aging.map(function (b) { return agingColor(b.cls); }) }
      ], { plugins: { tooltip: { callbacks: { label: function (ctx) { return SC.money(ctx.parsed.y); } } } } });
    }
  }

  function renderPage() {
    var render = routes[page];
    if (!render) {
      app.render(emptyPage("Page not found", "This merchant page does not exist.", "fa-solid fa-compass", '<a class="btn btn-brand btn-sm" href="' + href("shop/dashboard.html") + '">Back to dashboard</a>'));
      return;
    }
    app.render(render());
    bindRowLinks();
    setTimeout(renderCharts, 40);
  }

  function bindRowLinks() {
    SC.$$("tr.row-link", content).forEach(function (tr) {
      tr.tabIndex = 0;
      tr.setAttribute("role", "link");
      function go() { window.location.href = tr.getAttribute("data-href"); }
      tr.addEventListener("click", function (e) {
        if (e.target.closest("a,button,input,select,label,[data-no-row-nav]")) return;
        go();
      });
      tr.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.target.closest("a,button,input,select")) { e.preventDefault(); go(); }
      });
    });
  }

  document.addEventListener("click", function (e) {
    var trigger = e.target.closest("[data-shop-action]");
    if (!trigger || !content.contains(trigger)) return;
    var action = trigger.getAttribute("data-shop-action");
    var id = trigger.getAttribute("data-id");
    var fn = actionMap[action];
    if (!fn) return;
    if (trigger.tagName !== "A" || action !== "open-notification") e.preventDefault();
    fn(id, trigger, e);
  });

  renderPage();
  }, function () {});
})();
