/* ==========================================================================
   ShopCredit — Customer portal
   Renders all 12 customer pages from body[data-page]. Relies on app-common.js.
   ========================================================================== */

(function () {
  var SC = window.SC;
  SC.api.ready.then(function () {
  var app = SC.app;
  var user = app.init("customer");
  if (!user) return;

  var content = app.content();
  var customer = app.customer;
  if (!customer) {
    app.render(app.panel({
      body: SC.ui.empty({
        icon: "fa-solid fa-user-slash",
        title: "No customer profile linked",
        text: "Your login is active, but a shop must first create and link your customer record to this email. Contact the shop to finish setup; re-registering will not create the credit profile.",
        action: '<a class="btn btn-brand btn-sm" href="' + SC.url("login.html") + '">Back to sign in</a>'
      })
    }));
    return;
  }

  var page = app.page;
  var customerId = customer.id;

  /* ------------------------------------------------------------------ utils */

  function href(path) { return SC.url(path); }

  function detail(path, id) { return href(path) + "?id=" + encodeURIComponent(id); }

  function shopName(id) {
    var s = SC.data.shop(id);
    return s ? s.name : "Unknown shop";
  }

  function shopOf(id) { return SC.data.shop(id) || {}; }

  function applications() { return SC.data.appsForCustomer(customerId); }

  function accounts() { return SC.data.accountsForCustomer(customerId); }

  function openAccounts() {
    return accounts().filter(function (a) { return a.balance > 0.004; });
  }

  function repayments() { return SC.data.repaymentsForCustomer(customerId); }

  function receipts() { return SC.data.receiptsForCustomer(customerId); }

  function stats() { return SC.data.customerStats(customerId); }

  function accountLabel(id) {
    var a = SC.data.account(id);
    return a ? a.ref : "—";
  }

  function monthlyPayments(months) {
    var reps = repayments();
    return SC.data.monthsBack(months || 6).map(function (m) {
      var total = SC.sum(reps.filter(function (r) {
        var d = SC.toDate(r.date);
        return d && d >= m.start && d < m.end;
      }), "amount");
      return { label: m.label, year: m.year, total: total };
    });
  }

  function nextInstallments(limit) {
    var rows = openAccounts().filter(function (a) { return a.nextDueDate; }).map(function (a) {
      return {
        account: a,
        shop: shopOf(a.shopId),
        due: a.nextDueDate,
        amount: SC.finance.monthlyDue(a.principal, a.interestRate, a.termMonths),
        overdue: a.status === "overdue"
      };
    });
    rows.sort(function (a, b) { return new Date(a.due) - new Date(b.due); });
    return limit ? rows.slice(0, limit) : rows;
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
      warning: "fa-bell",
      customer: "fa-user",
      system: "fa-gear"
    }[type] || "fa-circle-info";
  }

  /* ------------------------------------------------------------------- pages */

  function dashboard() {
    var s = stats();
    var open = openAccounts();
    var apps = applications();
    var reps = repayments();
    var due = nextInstallments();
    var next = due[0];
    var shopCount = {};
    open.forEach(function (a) { shopCount[a.shopId] = true; });
    var hour = new Date().getHours();
    var greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    var pending = apps.filter(function (a) { return a.status === "pending" || a.status === "review"; });

    var upcoming = due.slice(0, 4).map(function (row) {
      return (
        '<a class="attention-item customer-dashboard-item' + (row.overdue ? " danger" : "") + '" href="' + detail("customer/credit-details.html", row.account.id) + '">' +
        '<span class="ai-icon">' + app.icon(row.overdue ? "fa-triangle-exclamation" : "fa-calendar-day") + "</span>" +
        '<div class="flex-grow-1"><div class="ai-title">' + SC.money(row.amount) + " due " + SC.formatDate(row.due) + "</div>" +
        '<div class="ai-sub">' + SC.escape(row.account.ref) + " · " + SC.escape(row.shop.name || "Shop") + (row.overdue ? " · overdue" : "") + "</div></div>" +
        '<i class="fa-solid fa-chevron-right text-faint" aria-hidden="true"></i></a>'
      );
    }).join("");
    if (!upcoming) {
      upcoming = SC.ui.empty({ icon: "fa-solid fa-circle-check", title: "Nothing due", text: "You have no open installments right now." });
    }

    var accountRows = open.slice(0, 4).map(function (a) {
      var pct = a.totalPayable ? SC.finance.progress(a.amountPaid, a.totalPayable) : 0;
      return (
        '<tr class="row-link" data-href="' + detail("customer/credit-details.html", a.id) + '">' +
        "<td>" + SC.ui.person(shopName(a.shopId), SC.escape(a.ref)) + "</td>" +
        "<td>" + SC.ui.typeBadge(a.type) + "</td>" +
        '<td class="num">' + SC.money(a.balance) + "</td>" +
        "<td>" + SC.ui.progress(pct) + "</td>" +
        "<td>" + SC.ui.statusBadge(a.status) + "</td></tr>"
      );
    }).join("");
    if (!accountRows) {
      accountRows = app.emptyRow(5, { title: "No open credit", text: "Apply at a shop to open your first credit account." });
    }

    var appRows = apps.slice(0, 4).map(function (a) {
      return (
        '<tr class="row-link" data-href="' + detail("customer/application-details.html", a.id) + '">' +
        "<td>" + SC.escape(a.ref) + "</td>" +
        "<td>" + SC.escape(shopName(a.shopId)) + "</td>" +
        "<td>" + SC.ui.typeBadge(a.type) + "</td>" +
        '<td class="num">' + SC.money(a.amount) + "</td>" +
        "<td>" + SC.ui.statusBadge(a.status) + "</td></tr>"
      );
    }).join("");
    if (!appRows) {
      appRows = app.emptyRow(5, { title: "No applications yet", text: "Your credit applications will appear here." });
    }

    var updates = SC.data.notificationsFor(user).slice(0, 4).map(function (n) {
      return (
        '<a class="feed-item customer-update-item" href="' + (n.href ? href(n.href) : "#") + '" data-cust-action="open-notification" data-id="' + n.id + '">' +
        '<span class="feed-icon"' + (!n.read ? ' style="background:var(--emerald-100);color:var(--emerald-800)"' : "") + ">" + app.icon(n.icon || "fa-bell") + "</span>" +
        '<div class="feed-body"><div class="feed-title">' + SC.escape(n.title) + "</div>" +
        '<div class="feed-meta">' + SC.escape(n.body) + "</div></div>" +
        '<span class="text-micro text-faint customer-update-time">' + SC.escape(SC.timeAgo(n.date)) + "</span></a>"
      );
    }).join("");
    if (!updates) {
      updates = SC.ui.empty({ icon: "fa-regular fa-bell-slash", title: "No updates", text: "News about your applications and payments will appear here." });
    }

    var recommended = SC.store.query("shops", function (sh) { return sh.status === "active"; })
      .sort(function (a, b) {
        var own = (customer.shopIds || []);
        var ao = own.indexOf(a.id) >= 0 ? 0 : 1;
        var bo = own.indexOf(b.id) >= 0 ? 0 : 1;
        return ao - bo || b.rating - a.rating;
      })
      .slice(0, 3)
      .map(function (sh) {
        return (
          '<a class="attention-item customer-dashboard-item" href="' + detail("customer/shop-details.html", sh.id) + '">' +
          '<span class="ai-icon">' + app.icon("fa-store") + "</span>" +
          '<div class="flex-grow-1"><div class="ai-title">' + SC.escape(sh.name) + "</div>" +
          '<div class="ai-sub">' + SC.escape(sh.category) + " · up to " + SC.money(sh.terms.maxLimit) + "</div></div>" +
          '<i class="fa-solid fa-chevron-right text-faint" aria-hidden="true"></i></a>'
        );
      }).join("");

    return app.title(greeting + ", " + SC.escape(user.name.split(" ")[0]), "Here is your credit position across " + SC.pluralize(Object.keys(shopCount).length || (customer.shopIds || []).length, "shop") + ".",
        '<a class="btn btn-outline-brand btn-sm" href="' + href("customer/shops.html") + '">' + app.icon("fa-shop") + "Browse shops</a>" +
        '<a class="btn btn-brand btn-sm" href="' + href("customer/apply-credit.html") + '">' + app.icon("fa-file-circle-plus") + "Apply for credit</a>") +
      '<div class="dash-hero">' +
      '<div><div class="dh-kicker">Your credit position</div>' +
      "<h2>" + SC.money(s.outstanding) + " outstanding across " + SC.pluralize(open.length, "account") + ".</h2>" +
      "<p>" + (next
        ? "Next installment of " + SC.money(next.amount) + " is due " + SC.formatDate(next.due) + " at " + SC.escape(next.shop.name || "your shop") + "."
        : "You have no installments outstanding. Your credit record stays ready for your next purchase.") + "</p>" +
      '<div class="dh-actions">' +
      '<a class="btn btn-emerald btn-sm" href="' + href("customer/apply-credit.html") + '">' + app.icon("fa-plus") + "Apply for credit</a>" +
      '<a class="btn btn-light-brand btn-sm" href="' + href("customer/repayments.html") + '">' + app.icon("fa-clock-rotate-left") + "Payment history</a>" +
      "</div></div>" +
      '<div class="dh-side"><div class="hd-label">Repaid to date</div><div class="hd-value">' + SC.money(s.repaid) + "</div>" +
      '<div class="hd-sub">' + SC.pluralize(reps.length, "payment") + " · " + SC.pluralize(receipts().length, "receipt") + "</div></div></div>" +
      app.statGrid([
        { label: "Outstanding", value: SC.money(s.outstanding), icon: "fa-solid fa-wallet", tone: s.overdue ? "danger" : "", meta: s.overdue ? SC.pluralize(s.overdue, "account") + " overdue" : "Everything on track" },
        { label: "Next installment", value: next ? SC.money(next.amount) : SC.money(0), icon: "fa-solid fa-calendar-day", tone: "sand", meta: next ? SC.formatDate(next.due) : "Nothing due" },
        { label: "Open applications", value: pending.length, icon: "fa-solid fa-file-signature", tone: "info", meta: SC.pluralize(apps.filter(function (a) { return a.status === "approved"; }).length, "approval") + " ready" },
        { label: "Total repaid", value: SC.money(s.repaid), icon: "fa-solid fa-hand-holding-dollar", tone: "", meta: "Across all shops" }
      ]) +
      '<div class="dash-grid mt-3">' +
      '<div class="dash-stack">' +
      app.chartPanel({
        title: "Repayment rhythm",
        sub: "What you paid over the last six months",
        canvas: "chart-cust-payments",
        legend: app.legend([{ label: "Repaid", color: SC.charts.palette.emerald }])
      }) +
      app.panel({
        title: "Open credit accounts",
        sub: "Balances you are currently repaying.",
        actions: '<a class="btn btn-ghost btn-sm" href="' + href("customer/credit-accounts.html") + '">View all ' + app.icon("fa-arrow-right") + "</a>",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Shop</th><th>Type</th><th class="num">Balance</th><th>Progress</th><th>Status</th></tr></thead><tbody>' +
          accountRows + "</tbody></table></div>"
      }) +
      app.panel({
        title: "Recent applications",
        sub: "Track decisions from every shop.",
        actions: '<a class="btn btn-ghost btn-sm" href="' + href("customer/applications.html") + '">View all ' + app.icon("fa-arrow-right") + "</a>",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Reference</th><th>Shop</th><th>Type</th><th class="num">Amount</th><th>Status</th></tr></thead><tbody>' +
          appRows + "</tbody></table></div>"
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Coming up",
        sub: "Your next installments, soonest first.",
        actions: '<span class="chip">' + app.icon("fa-calendar") + due.length + "</span>",
        flush: true,
        body: upcoming
      }) +
      app.panel({
        title: "Portfolio mix",
        sub: "Outstanding by credit type",
        body:
          '<div class="chart-wrap chart-sm"><canvas id="chart-cust-mix" role="img" aria-label="Outstanding balance by credit type"></canvas></div>' +
          '<div class="d-flex justify-content-between mt-3 small"><span class="text-muted-2">Goods credit</span><strong>' + SC.money(SC.sum(open.filter(function (a) { return a.type === "goods"; }), "balance")) + "</strong></div>" +
          '<div class="d-flex justify-content-between mt-1 small"><span class="text-muted-2">Cash loans</span><strong>' + SC.money(SC.sum(open.filter(function (a) { return a.type === "cash"; }), "balance")) + "</strong></div>"
      }) +
      app.panel({
        title: "Shops for you",
        sub: "Trusted places ready to extend credit.",
        actions: '<a class="btn btn-ghost btn-sm" href="' + href("customer/shops.html") + '">All shops ' + app.icon("fa-arrow-right") + "</a>",
        flush: true,
        body: recommended || SC.ui.empty({ icon: "fa-solid fa-shop", title: "No shops available", text: "Check back soon." })
      }) +
      app.panel({
        title: "Latest updates",
        flush: true,
        body: '<div class="feed">' + updates + "</div>"
      }) +
      "</div></div>";
  }

  function shopsPage() {
    var all = SC.store.query("shops", function (s) { return s.status === "active"; });
    var own = customer.shopIds || [];
    all.sort(function (a, b) {
      var ao = own.indexOf(a.id) >= 0 ? 0 : 1;
      var bo = own.indexOf(b.id) >= 0 ? 0 : 1;
      return ao - bo || b.rating - a.rating || a.name.localeCompare(b.name);
    });
    var categories = [];
    all.forEach(function (s) { if (categories.indexOf(s.category) < 0) categories.push(s.category); });

    function card(sh) {
      var mine = own.indexOf(sh.id) >= 0;
      return (
        '<article class="shop-card" data-name="' + SC.escape(sh.name.toLowerCase()) + '" data-category="' + SC.escape(sh.category.toLowerCase()) + '">' +
        '<div class="shop-cover" data-initial="' + SC.escape(SC.initials(sh.name)) + '"><span class="sc-cat">' + SC.escape(sh.category) + "</span>" +
        (mine ? '<span class="sc-status"><span class="badge-status is-active">Your shop</span></span>' : "") + "</div>" +
        '<div class="sc-body">' +
        '<div class="d-flex justify-content-between align-items-start gap-2"><div><div class="sc-name">' + SC.escape(sh.name) + "</div>" +
        '<div class="sc-loc">' + app.icon("fa-location-dot") + SC.escape(sh.city) + "</div></div>" +
        '<div class="text-end text-micro text-faint">' + SC.ui.stars(sh.rating) + "<br>" + sh.reviews + " reviews</div></div>" +
        '<p class="sc-desc">' + SC.escape(sh.description || "") + "</p>" +
        '<div class="sc-meta"><div class="sc-terms">Up to <strong>' + SC.money(sh.terms.maxLimit) + "</strong> · <strong>" + sh.terms.rate + "%</strong> p.a.</div>" +
        '<a class="btn btn-soft btn-sm" href="' + detail("customer/shop-details.html", sh.id) + '">Details</a></div>' +
        "</div></article>"
      );
    }

    return app.title("Available shops", "Browse the businesses extending credit on ShopCredit.",
        '<a class="btn btn-brand btn-sm" href="' + href("customer/apply-credit.html") + '">' + app.icon("fa-file-circle-plus") + "Apply for credit</a>") +
      app.statGrid([
        { label: "Active shops", value: all.length, icon: "fa-solid fa-shop" },
        { label: "Categories", value: categories.length, icon: "fa-solid fa-tags", tone: "info" },
        { label: "Shops you use", value: own.length, icon: "fa-solid fa-handshake", tone: "sand" },
        { label: "Typical maximum", value: all.length ? SC.money(Math.round(SC.sum(all, function (s) { return s.terms.maxLimit; }) / all.length)) : SC.money(0), icon: "fa-solid fa-scale-balanced", tone: "" }
      ]) +
      app.panel({
        className: "mt-3",
        body:
          '<div class="d-flex flex-wrap gap-2 align-items-center justify-content-between">' +
          '<div class="search-box" style="max-width:340px">' + app.icon("fa-magnifying-glass") +
          '<input class="form-control" type="search" id="shop-search" placeholder="Search shops by name…" aria-label="Search shops"></div>' +
          '<select class="form-select form-select-sm" id="shop-category" style="max-width:240px" aria-label="Filter by category">' +
          '<option value="all">All categories</option>' +
          categories.map(function (c) { return '<option value="' + SC.escape(c.toLowerCase()) + '">' + SC.escape(c) + "</option>"; }).join("") +
          "</select>" +
          '<span class="text-small text-muted-2" id="shop-count">' + SC.pluralize(all.length, "shop") + "</span></div>"
      }) +
      '<div class="mt-3" id="shop-results"><div class="shop-grid" id="shop-cards">' + all.map(card).join("") + "</div></div>" +
      (all.length ? "" : app.panel({
        body: SC.ui.empty({ icon: "fa-solid fa-shop-slash", title: "No shops available", text: "No shop is accepting applications right now." })
      })) +
      '<div class="mt-3">' + app.panel({
        title: "How applying works",
        body: '<div class="timeline">' +
          '<div class="timeline-item is-done"><div class="ti-title">Choose a shop and credit type</div><div class="ti-meta">Goods credit is for items; cash loans are paid out directly.</div></div>' +
          '<div class="timeline-item is-current"><div class="ti-title">Submit one application</div><div class="ti-meta">The shop reviews your request and your record with them.</div></div>' +
          '<div class="timeline-item"><div class="ti-title">Approval and issuance</div><div class="ti-meta">Approved credit is issued at the counter and appears under My credit.</div></div>' +
          "</div>"
      }) + "</div>";
  }

  function applicationsPage() {
    var apps = applications();
    var pending = apps.filter(function (a) { return a.status === "pending" || a.status === "review"; });
    return app.title("My applications", "Every request you have made, newest first.",
        '<a class="btn btn-brand btn-sm" href="' + href("customer/apply-credit.html") + '">' + app.icon("fa-file-circle-plus") + "New application</a>") +
      app.statGrid([
        { label: "Awaiting decision", value: pending.length, icon: "fa-solid fa-hourglass-half", tone: "sand" },
        { label: "Approved", value: apps.filter(function (a) { return a.status === "approved"; }).length, icon: "fa-solid fa-circle-check", tone: "" },
        { label: "Issued", value: apps.filter(function (a) { return a.status === "disbursed"; }).length, icon: "fa-solid fa-truck-fast", tone: "info" },
        { label: "Declined", value: apps.filter(function (a) { return a.status === "rejected"; }).length, icon: "fa-solid fa-circle-xmark", tone: "danger" }
      ]) +
      '<div class="mt-3">' + app.tablePanel({
        id: "cust-applications",
        title: "Application history",
        sub: "Open an application to see its decision timeline and credit terms.",
        searchPlaceholder: "Search reference, shop, type or purpose…",
        filters: [app.statusFilter(), app.typeFilter()],
        perPage: 10,
        columns: [
          { label: "Reference" },
          { label: "Shop" },
          { label: "Type" },
          { label: "Purpose" },
          { label: "Term", className: "num" },
          { label: "Amount", className: "num" },
          { label: "Status" },
          { label: "Submitted", className: "num" },
          { label: "", className: "num" }
        ],
        rows: apps,
        searchText: function (a) { return [a.ref, shopName(a.shopId), a.type, a.purpose, a.status].join(" "); },
        rowHref: function (a) { return detail("customer/application-details.html", a.id); },
        renderRow: function (a) {
          return (
            '<tr class="row-link" data-href="' + detail("customer/application-details.html", a.id) + '">' +
            "<td>" + SC.escape(a.ref) + "</td>" +
            '<td class="cell-sub">' + SC.escape(shopName(a.shopId)) + "</td>" +
            "<td>" + SC.ui.typeBadge(a.type) + "</td>" +
            '<td class="cell-sub" style="max-width:180px">' + SC.escape(a.purpose || "—") + "</td>" +
            '<td class="num">' + a.termMonths + " mo</td>" +
            '<td class="num">' + SC.money(a.amount) + "</td>" +
            "<td>" + SC.ui.statusBadge(a.status) + "</td>" +
            '<td class="num text-faint">' + SC.formatDate(a.createdAt) + "</td>" +
            '<td class="num"><a class="btn btn-ghost btn-sm btn-icon-only" href="' + detail("customer/application-details.html", a.id) + '" aria-label="Open application" title="Open application"><i class="fa-solid fa-arrow-up-right-from-square"></i></a></td></tr>'
          );
        },
        empty: { icon: "fa-solid fa-file-circle-plus", title: "No applications yet", text: "Apply for credit at a shop to start your history.", action: '<a class="btn btn-brand btn-sm" href="' + href("customer/apply-credit.html") + '">Apply for credit</a>' }
      }) + "</div>";
  }

  function accountsPage() {
    var list = accounts();
    var open = openAccounts();
    return app.title("My credit accounts", "Every credit facility opened for you, with live balances.",
        '<a class="btn btn-brand btn-sm" href="' + href("customer/apply-credit.html") + '">' + app.icon("fa-file-circle-plus") + "Apply for credit</a>") +
      app.statGrid([
        { label: "Outstanding", value: SC.money(stats().outstanding), icon: "fa-solid fa-wallet", tone: stats().overdue ? "danger" : "" },
        { label: "Open accounts", value: open.length, icon: "fa-solid fa-circle-play", tone: "info" },
        { label: "Overdue", value: stats().overdue, icon: "fa-solid fa-triangle-exclamation", tone: "danger" },
        { label: "Total borrowed", value: SC.money(stats().totalBorrowed), icon: "fa-solid fa-arrow-trend-up", tone: "sand" }
      ]) +
      '<div class="mt-3">' + app.tablePanel({
        id: "cust-accounts",
        title: "Credit facilities",
        sub: "Goods credit and cash loans are tracked separately at every shop.",
        searchPlaceholder: "Search shop, account or purpose…",
        filters: [app.accountStatusFilter(), app.typeFilter()],
        perPage: 10,
        columns: [
          { label: "Shop" },
          { label: "Account" },
          { label: "Type" },
          { label: "Principal", className: "num" },
          { label: "Balance", className: "num" },
          { label: "Progress" },
          { label: "Status" },
          { label: "Next due", className: "num" },
          { label: "", className: "num" }
        ],
        rows: list,
        searchText: function (a) { return [a.ref, shopName(a.shopId), a.type, a.purpose, a.status].join(" "); },
        rowHref: function (a) { return detail("customer/credit-details.html", a.id); },
        renderRow: function (a) {
          var pct = a.totalPayable ? SC.finance.progress(a.amountPaid, a.totalPayable) : 0;
          return (
            '<tr class="row-link" data-href="' + detail("customer/credit-details.html", a.id) + '">' +
            "<td>" + SC.ui.person(shopName(a.shopId), SC.escape(a.ref)) + "</td>" +
            '<td class="cell-sub">' + SC.escape(a.ref) + "</td>" +
            "<td>" + SC.ui.typeBadge(a.type) + "</td>" +
            '<td class="num">' + SC.money(a.principal) + "</td>" +
            '<td class="num"><strong>' + SC.money(a.balance) + "</strong></td>" +
            "<td>" + SC.ui.progress(pct) + "</td>" +
            "<td>" + SC.ui.statusBadge(a.status) + "</td>" +
            '<td class="num text-faint">' + (a.nextDueDate ? SC.formatDate(a.nextDueDate) : "—") + "</td>" +
            '<td class="num"><a class="btn btn-ghost btn-sm btn-icon-only" href="' + detail("customer/credit-details.html", a.id) + '" aria-label="Open account" title="Open account"><i class="fa-solid fa-arrow-up-right-from-square"></i></a></td></tr>'
          );
        },
        empty: { icon: "fa-solid fa-wallet", title: "No credit accounts yet", text: "Once an application is approved and issued, the account appears here.", action: '<a class="btn btn-brand btn-sm" href="' + href("customer/apply-credit.html") + '">Apply for credit</a>' }
      }) + "</div>";
  }

  function repaymentsPage() {
    var reps = repayments();
    var methods = {};
    reps.forEach(function (r) { methods[r.method] = (methods[r.method] || 0) + Number(r.amount); });
    return app.title("Repayment history", "Every payment you have made, with the receipt attached.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-cust-action="export-repayments">' + app.icon("fa-file-csv") + "Export</button>" +
        '<a class="btn btn-brand btn-sm" href="' + href("customer/receipts.html") + '">' + app.icon("fa-receipt") + "View receipts</a>") +
      app.statGrid([
        { label: "Total repaid", value: SC.money(stats().repaid), icon: "fa-solid fa-hand-holding-dollar" },
        { label: "Payments made", value: reps.length, icon: "fa-solid fa-receipt", tone: "info" },
        { label: "Cash payments", value: SC.money(methods.cash || 0), icon: "fa-solid fa-money-bill-wave", tone: "sand" },
        { label: "Mobile money", value: SC.money(methods.mobile || 0), icon: "fa-solid fa-mobile-screen", tone: "" }
      ]) +
      '<div class="mt-3">' + app.tablePanel({
        id: "cust-repayments",
        title: "Payment log",
        sub: "Click the receipt icon on any payment to view or reprint it.",
        searchPlaceholder: "Search reference, shop or method…",
        filters: [app.methodFilter()],
        perPage: 12,
        columns: [
          { label: "Payment" },
          { label: "Shop" },
          { label: "Account" },
          { label: "Method" },
          { label: "Amount", className: "num" },
          { label: "Principal", className: "num" },
          { label: "Date", className: "num" },
          { label: "", className: "num" }
        ],
        rows: reps,
        searchText: function (r) { return [r.ref, shopName(r.shopId), accountLabel(r.accountId), r.method, r.note].join(" "); },
        renderRow: function (r) {
          return (
            "<tr>" +
            "<td>" + SC.ui.person(SC.escape(r.ref), SC.escape(SC.timeAgo(r.date))) + "</td>" +
            '<td class="cell-sub">' + SC.escape(shopName(r.shopId)) + "</td>" +
            '<td class="cell-sub">' + SC.escape(accountLabel(r.accountId)) + "</td>" +
            "<td>" + SC.ui.methodBadge(r.method) + "</td>" +
            '<td class="num"><strong>' + SC.money(r.amount) + "</strong></td>" +
            '<td class="num text-muted-2">' + SC.money(r.principalPortion) + "</td>" +
            '<td class="num text-faint">' + SC.formatDate(r.date) + "</td>" +
            '<td class="num"><button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-cust-action="receipt" data-id="' + r.receiptId + '" aria-label="View receipt" title="View receipt"><i class="fa-regular fa-receipt"></i></button></td></tr>'
          );
        },
        empty: { icon: "fa-solid fa-receipt", title: "No payments yet", text: "Payments you make at the shop will appear here." }
      }) + "</div>";
  }

  function receiptsPage() {
    var list = receipts();
    return app.title("Receipts", "Proof of every payment, available whenever you need it.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-cust-action="export-receipts">' + app.icon("fa-file-csv") + "Export</button>") +
      app.statGrid([
        { label: "Receipts", value: list.length, icon: "fa-regular fa-receipt" },
        { label: "Total receipted", value: SC.money(SC.sum(list, "amount")), icon: "fa-solid fa-hand-holding-dollar", tone: "info" },
        { label: "This month", value: list.filter(function (r) { var d = SC.toDate(r.date); var m = new Date(); return d && d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); }).length, icon: "fa-solid fa-calendar-check", tone: "sand" },
        { label: "Fully settled", value: list.filter(function (r) { return Number(r.balanceAfter) <= 0.004; }).length, icon: "fa-solid fa-circle-check", tone: "" }
      ]) +
      '<div class="mt-3">' + app.tablePanel({
        id: "cust-receipts",
        title: "Receipt register",
        sub: "Open a receipt to view the document or print another copy.",
        searchPlaceholder: "Search receipt, shop or account…",
        perPage: 12,
        columns: [
          { label: "Receipt" },
          { label: "Shop" },
          { label: "Account" },
          { label: "Amount", className: "num" },
          { label: "Method" },
          { label: "Balance after", className: "num" },
          { label: "Date", className: "num" },
          { label: "", className: "num" }
        ],
        rows: list,
        searchText: function (r) { return [r.ref, shopName(r.shopId), accountLabel(r.accountId), r.method, r.issuedBy].join(" "); },
        renderRow: function (r) {
          return (
            "<tr>" +
            "<td>" + SC.ui.person(SC.escape(r.ref), SC.escape(r.issuedBy || "Shop")) + "</td>" +
            '<td class="cell-sub">' + SC.escape(shopName(r.shopId)) + "</td>" +
            '<td class="cell-sub">' + SC.escape(accountLabel(r.accountId)) + "</td>" +
            '<td class="num"><strong>' + SC.money(r.amount) + "</strong></td>" +
            "<td>" + SC.ui.methodBadge(r.method) + "</td>" +
            '<td class="num">' + SC.money(r.balanceAfter) + "</td>" +
            '<td class="num text-faint">' + SC.formatDate(r.date) + "</td>" +
            '<td class="num"><span class="table-actions">' +
            '<button class="btn btn-soft btn-sm" type="button" data-cust-action="receipt" data-id="' + r.id + '">' + app.icon("fa-eye") + "View</button>" +
            '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-cust-action="print-receipt" data-id="' + r.id + '" aria-label="Print receipt" title="Print receipt"><i class="fa-solid fa-print"></i></button>' +
            "</span></td></tr>"
          );
        },
        empty: { icon: "fa-solid fa-receipt", title: "No receipts yet", text: "Every payment creates a receipt you can print." }
      }) + "</div>";
  }

  function notificationsPage() {
    return app.notificationsPage(user, "cust-action");
  }

  function profilePage() {
    var s = stats();
    var ownShops = (customer.shopIds || []).map(function (id) { return SC.data.shop(id); }).filter(Boolean);
    return app.title("Profile", "Manage your contact details, password and notification preferences.") +
      app.statGrid([
        { label: "Member since", value: SC.formatDate(customer.joinedAt, "month"), icon: "fa-solid fa-calendar-check" },
        { label: "Shops connected", value: ownShops.length, icon: "fa-solid fa-shop", tone: "info" },
        { label: "Active accounts", value: s.activeAccounts, icon: "fa-solid fa-wallet", tone: "sand" },
        { label: "Credit limit", value: SC.money(customer.creditLimit), icon: "fa-solid fa-scale-balanced", tone: "" }
      ]) +
      '<div class="detail-grid mt-3">' +
      '<div class="dash-stack">' +
      app.panel({
        title: "Personal details",
        sub: "Shops use these details to verify you and issue receipts.",
        body:
          '<div class="row g-3">' +
          '<div class="col-sm-6"><label class="form-label" for="prof-name">Full name</label><input class="form-control" id="prof-name" value="' + SC.escape(customer.name) + '"></div>' +
          '<div class="col-sm-6"><label class="form-label" for="prof-phone">Phone</label><input class="form-control" id="prof-phone" type="tel" value="' + SC.escape(customer.phone) + '"></div>' +
          '<div class="col-sm-6"><label class="form-label" for="prof-email">Email</label><input class="form-control" id="prof-email" type="email" value="' + SC.escape(customer.email || "") + '"></div>' +
          '<div class="col-sm-6"><label class="form-label" for="prof-id">National ID</label><input class="form-control" id="prof-id" value="' + SC.escape(customer.nationalId || "") + '"></div>' +
          '<div class="col-sm-6"><label class="form-label" for="prof-job">Occupation</label><input class="form-control" id="prof-job" value="' + SC.escape(customer.occupation || "") + '"></div>' +
          '<div class="col-sm-6"><label class="form-label" for="prof-limit">Preferred credit limit</label><div class="input-affix has-prefix"><span class="input-prefix">' + SC.currencyLabel() + '</span><input class="form-control" id="prof-limit" type="number" min="0" step="50" placeholder="Enter preferred limit"></div></div>' +
          '<div class="col-12"><label class="form-label" for="prof-address">Address</label><input class="form-control" id="prof-address" value="' + SC.escape(customer.address || "") + '"></div>' +
          "</div>" +
          '<div class="d-flex justify-content-end mt-3"><button class="btn btn-brand btn-sm" type="button" data-cust-action="save-profile">' + app.icon("fa-check") + "Save profile</button></div>"
      }) +
      app.panel({
        title: "Password & security",
        sub: "Use at least 8 characters and avoid common words.",
        body:
          '<div class="row g-3">' +
          '<div class="col-sm-6"><label class="form-label" for="pw-current">Current password</label><input class="form-control" id="pw-current" type="password" autocomplete="current-password"></div>' +
          '<div class="col-sm-6"><label class="form-label" for="pw-new">New password</label><input class="form-control" id="pw-new" type="password" autocomplete="new-password"></div>' +
          '<div class="col-12"><label class="form-label" for="pw-confirm">Confirm new password</label><input class="form-control" id="pw-confirm" type="password" autocomplete="new-password"></div>' +
          "</div>" +
          '<div class="d-flex justify-content-between align-items-center mt-3 flex-wrap gap-2">' +
          '<span class="text-micro text-faint">Customer</span>' +
          '<button class="btn btn-outline-brand btn-sm" type="button" data-cust-action="change-password">Change password</button></div>'
      }) +
      app.notificationPreferencePanel(user) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Connected shops",
        flush: true,
        body: ownShops.length
          ? '<div class="feed">' + ownShops.map(function (sh) {
            return '<a class="feed-item" href="' + detail("customer/shop-details.html", sh.id) + '"><span class="feed-icon">' + app.icon("fa-store") + "</span>" +
              '<div class="feed-body"><div class="feed-title">' + SC.escape(sh.name) + '</div><div class="feed-meta">' + SC.escape(sh.category) + " · " + SC.escape(sh.city) + "</div></div>" +
              '<i class="fa-solid fa-chevron-right text-faint" aria-hidden="true"></i></a>';
          }).join("") + "</div>"
          : SC.ui.empty({ icon: "fa-solid fa-shop", title: "No shops yet", text: "Apply for credit to connect with a shop." })
      }) +
      app.panel({
        title: "Account summary",
        body: '<div class="mini-stat"><span class="ms-label">Customer since</span><span class="ms-value">' + SC.formatDate(customer.joinedAt) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Total borrowed</span><span class="ms-value">' + SC.money(s.totalBorrowed) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Outstanding</span><span class="ms-value">' + SC.money(s.outstanding) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Total repaid</span><span class="ms-value">' + SC.money(s.repaid) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Applications</span><span class="ms-value">' + applications().length + "</span></div>"
      }) +
      app.panel({
        title: "Need help?",
        body: '<p class="text-small text-muted-2 mb-3">Reach the ShopCredit support desk if a payment or application looks wrong.</p>' +
          '<div class="mini-stat"><span class="ms-label">Email</span><span class="ms-value">' + SC.escape(SC.brand.support) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Phone</span><span class="ms-value">' + SC.escape(SC.brand.phone) + "</span></div>" +
          '<a class="btn btn-outline-brand btn-sm w-100 mt-3" href="' + href("public/contact.html") + '">' + app.icon("fa-life-ring") + "Contact support</a>"
      }) +
      "</div></div>";
  }

  function shopDetailsPage() {
    var id = app.param("id");
    var shop = SC.data.shop(id);
    if (!shop) {
      return emptyPage("Shop not found", "This shop may no longer be available.", "fa-solid fa-shop-slash", '<a class="btn btn-brand btn-sm" href="' + href("customer/shops.html") + '">Browse shops</a>');
    }
    var shopAccounts = accounts().filter(function (a) { return a.shopId === shop.id; });
    var shopApps = applications().filter(function (a) { return a.shopId === shop.id; });
    var open = shopAccounts.filter(function (a) { return a.balance > 0.004; });
    var mine = (customer.shopIds || []).indexOf(shop.id) >= 0;

    return app.title(SC.escape(shop.name), "Shop terms, contact details and your relationship.",
        '<a class="btn btn-outline-brand btn-sm" href="' + href("customer/shops.html") + '">' + app.icon("fa-arrow-left") + "All shops</a>" +
        (shop.status === "active" ? '<a class="btn btn-brand btn-sm" href="' + href("customer/apply-credit.html") + "?shop=" + encodeURIComponent(shop.id) + '">' + app.icon("fa-file-circle-plus") + "Apply here</a>" : "")) +
      app.entityHero({
        title: SC.escape(shop.name),
        sub: SC.escape(shop.category) + " · " + SC.escape(shop.city) + " · Joined " + SC.formatDate(shop.joinedAt, "month"),
        tone: "dark",
        meta: '<div class="d-flex gap-2 align-items-center flex-wrap">' + SC.ui.statusBadge(shop.status) + SC.ui.stars(shop.rating) +
          '<span class="text-micro text-faint">' + shop.reviews + " reviews</span>" +
          (mine ? '<span class="chip">' + app.icon("fa-handshake") + "You have credit here</span>" : "") + "</div>",
        actions: '<a class="btn btn-outline-brand btn-sm" href="' + href("customer/apply-credit.html") + "?shop=" + encodeURIComponent(shop.id) + '">Apply for credit</a>'
      }) +
      app.statGrid([
        { label: "Your outstanding", value: SC.money(SC.sum(open, "balance")), icon: "fa-solid fa-wallet", tone: open.length ? "" : "info" },
        { label: "Your accounts", value: shopAccounts.length, icon: "fa-solid fa-file-invoice", tone: "sand" },
        { label: "Credit limit here", value: SC.money(shop.terms.maxLimit), icon: "fa-solid fa-scale-balanced", tone: "" },
        { label: "Interest rate", value: shop.terms.rate + "% p.a.", icon: "fa-solid fa-percent", tone: "info" }
      ]) +
      '<div class="detail-grid mt-3">' +
      '<div class="dash-stack">' +
      app.panel({
        title: "About this shop",
        body: '<p class="text-muted-2" style="line-height:1.7">' + SC.escape(shop.description || "No description provided.") + "</p>" +
          '<div class="divider-label my-3">Contact</div>' +
          SC.ui.detailRows([
            ["Phone", shop.phone],
            ["Email", shop.email],
            ["Address", shop.address + ", " + shop.city],
            ["Owner", (SC.data.user(shop.ownerId) || {}).name || "—"]
          ])
      }) +
      app.panel({
        title: "Credit terms",
        sub: "Shown to every customer before applying.",
        body: '<div class="grid-cards">' +
          app.summaryBox({ label: "Maximum credit", value: SC.money(shop.terms.maxLimit), note: "per customer" }) +
          app.summaryBox({ label: "Interest rate", value: shop.terms.rate + "%", note: "per annum, simple", tone: "gold" }) +
          "</div>" +
          '<div class="mini-stat mt-2"><span class="ms-label">Term range</span><span class="ms-value">' + shop.terms.minTerm + "–" + shop.terms.maxTerm + " months</span></div>" +
          '<div class="mini-note mt-2">' + app.icon("fa-circle-info") + "The shop reviews every request. Approval is not guaranteed.</div>"
      }) +
      app.panel({
        title: "Your applications here",
        flush: true,
        body: shopApps.length
          ? '<div class="table-shell"><table class="data-table"><thead><tr><th>Reference</th><th>Type</th><th class="num">Amount</th><th>Status</th><th class="num">Submitted</th></tr></thead><tbody>' +
            shopApps.map(function (a) {
              return '<tr class="row-link" data-href="' + detail("customer/application-details.html", a.id) + '"><td>' + SC.escape(a.ref) + "</td><td>" + SC.ui.typeBadge(a.type) +
                '</td><td class="num">' + SC.money(a.amount) + "</td><td>" + SC.ui.statusBadge(a.status) + '</td><td class="num text-faint">' + SC.formatDate(a.createdAt) + "</td></tr>";
            }).join("") + "</tbody></table></div>"
          : SC.ui.empty({ icon: "fa-solid fa-file-signature", title: "No applications yet", text: "Apply for credit to start a relationship with this shop." })
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Your accounts here",
        flush: true,
        body: shopAccounts.length
          ? '<div class="table-shell"><table class="data-table"><thead><tr><th>Account</th><th class="num">Balance</th><th>Status</th></tr></thead><tbody>' +
            shopAccounts.map(function (a) {
              return '<tr class="row-link" data-href="' + detail("customer/credit-details.html", a.id) + '"><td>' + SC.ui.person(SC.escape(a.ref), SC.ui.typeLabel ? SC.ui.typeLabel(a.type) : a.type) +
                '</td><td class="num"><strong>' + SC.money(a.balance) + "</strong></td><td>" + SC.ui.statusBadge(a.status) + "</td></tr>";
            }).join("") + "</tbody></table></div>"
          : SC.ui.empty({ icon: "fa-solid fa-wallet", title: "No accounts here", text: "An approved application becomes an account once issued." })
      }) +
      app.panel({
        title: "Why apply here?",
        body: '<div class="timeline">' +
          '<div class="timeline-item is-done"><div class="ti-title">Clear terms</div><div class="ti-meta">' + shop.terms.rate + "% per annum over " + shop.terms.minTerm + "–" + shop.terms.maxTerm + " months.</div></div>" +
          '<div class="timeline-item is-done"><div class="ti-title">Local and accountable</div><div class="ti-meta">' + SC.escape(shop.name) + " manages your credit directly.</div></div>" +
          '<div class="timeline-item"><div class="ti-title">Receipts for every payment</div><div class="ti-meta">Proof stored in your portal the moment you pay.</div></div>' +
          "</div>" +
          '<a class="btn btn-brand btn-sm w-100 mt-3" href="' + href("customer/apply-credit.html") + "?shop=" + encodeURIComponent(shop.id) + '">' + app.icon("fa-file-circle-plus") + "Apply for credit</a>"
      }) +
      "</div></div>";
  }

  function applicationDetails() {
    var id = app.param("id");
    var application = SC.data.application(id);
    if (!application || application.customerId !== customerId) {
      return emptyPage("Application not found", "This application is not part of your record.", "fa-solid fa-file-circle-xmark", '<a class="btn btn-brand btn-sm" href="' + href("customer/applications.html") + '">Back to applications</a>');
    }
    var shop = shopOf(application.shopId);
    var account = SC.store.query("accounts", function (a) { return a.applicationId === application.id; })[0];
    var total = SC.finance.totalPayable(application.amount, application.interestRate, application.termMonths);
    var monthly = SC.finance.monthlyDue(application.amount, application.interestRate, application.termMonths);

    var items = application.items
      ? '<div class="table-shell"><table class="item-lines"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Line total</th></tr></thead><tbody>' +
        application.items.map(function (i) {
          return "<tr><td>" + SC.escape(i.name) + '</td><td class="num">' + i.qty + '</td><td class="num">' + SC.money(i.unitPrice) + '</td><td class="num">' + SC.money(i.qty * i.unitPrice) + "</td></tr>";
        }).join("") +
        '<tr><td colspan="3" class="num"><strong>Goods total</strong></td><td class="num"><strong>' + SC.money(application.amount) + "</strong></td></tr></tbody></table></div>"
      : '<div class="callout info">' + app.icon("fa-money-bill-transfer") + "<div>Cash loan of <strong>" + SC.money(application.amount) + "</strong> requested.</div></div>";

    var timeline =
      '<div class="timeline">' +
      '<div class="timeline-item is-done"><div class="ti-title">Application submitted</div><div class="ti-meta">' + SC.formatDateTime(application.createdAt) + " · " + SC.escape(application.channel || "Customer portal") + "</div></div>" +
      (application.decidedAt
        ? '<div class="timeline-item ' + (application.status === "rejected" ? "is-danger" : "is-done") + '"><div class="ti-title">' + (application.status === "rejected" ? "Declined by shop" : "Approved by shop") + '</div><div class="ti-meta">' + SC.formatDateTime(application.decidedAt) + "</div>" +
          (application.decisionNote ? '<div class="ti-note">' + SC.escape(application.decisionNote) + "</div>" : "") + "</div>"
        : '<div class="timeline-item is-current"><div class="ti-title">Waiting for the shop</div><div class="ti-meta">Most decisions are made within a few days.</div></div>') +
      (application.issuedAt
        ? '<div class="timeline-item is-done"><div class="ti-title">Credit issued</div><div class="ti-meta">' + SC.formatDateTime(application.issuedAt) + (account ? " · " + SC.escape(account.ref) : "") + "</div></div>"
        : application.status === "approved" ? '<div class="timeline-item is-current"><div class="ti-title">Approved — visit the shop</div><div class="ti-meta">The shop will issue the credit at the counter.</div></div>' : "") +
      "</div>";

    var statusPanel;
    if (application.status === "pending" || application.status === "review") {
      statusPanel = '<div class="callout warn">' + app.icon("fa-hourglass-half") + "<div>Your application is with the shop. You will be notified as soon as a decision is made.</div></div>";
    } else if (application.status === "approved") {
      statusPanel = '<div class="callout good">' + app.icon("fa-circle-check") + "<div>Approved. Visit " + SC.escape(shop.name || "the shop") + " to collect the goods or receive the funds.</div></div>";
    } else if (application.status === "disbursed") {
      statusPanel = '<div class="callout good">' + app.icon("fa-truck-fast") + "<div>Issued. Your repayments and receipts are tracked on the credit account.</div></div>";
    } else {
      statusPanel = '<div class="callout danger">' + app.icon("fa-circle-xmark") + "<div><strong>Declined.</strong> You can apply again at any time if your circumstances change.</div></div>";
    }

    return app.title("Application " + SC.escape(application.ref), SC.escape(shop.name || "Shop") + " · submitted " + SC.formatDate(application.createdAt),
        '<a class="btn btn-outline-brand btn-sm" href="' + href("customer/applications.html") + '">' + app.icon("fa-arrow-left") + "All applications</a>" +
        (account ? '<a class="btn btn-brand btn-sm" href="' + detail("customer/credit-details.html", account.id) + '">Open credit account</a>' : "")) +
      '<div class="detail-grid">' +
      '<div class="dash-stack">' +
      app.panel({
        body:
          '<div class="d-flex justify-content-between align-items-start gap-3 flex-wrap mb-3">' +
          "<div>" + SC.ui.person(shop.name || "Shop", shop.city || "") + '<div class="mt-2"><a class="btn-link-brand text-small" href="' + detail("customer/shop-details.html", application.shopId) + '">View shop ' + app.icon("fa-arrow-right") + "</a></div></div>" +
          '<div class="text-end"><div class="text-micro text-faint text-uppercase" style="letter-spacing:.1em">Requested amount</div>' +
          '<div class="amount-display">' + SC.money(application.amount) + "</div>" +
          '<div class="d-flex gap-2 justify-content-end mt-1">' + SC.ui.typeBadge(application.type) + SC.ui.statusBadge(application.status) + "</div></div></div>" +
          '<div class="divider-label">Purpose</div><p class="text-muted-2 mb-3">' + SC.escape(application.purpose || "No purpose recorded.") + "</p>" +
          (application.items ? '<div class="divider-label mb-2">Items requested</div>' + items : items)
      }) +
      app.panel({ title: "Decision timeline", body: timeline }) +
      (account ? app.panel({
        title: "Your credit account",
        body: '<div class="mini-stat"><span class="ms-label">Account</span><span class="ms-value">' + SC.escape(account.ref) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Balance</span><span class="ms-value">' + SC.money(account.balance) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Total payable</span><span class="ms-value">' + SC.money(account.totalPayable) + "</span></div>" +
          '<a class="btn btn-outline-brand btn-sm w-100 mt-3" href="' + detail("customer/credit-details.html", account.id) + '">Open account</a>'
      }) : "") +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({ title: "Status", body: statusPanel }) +
      app.panel({
        title: "Credit summary",
        body: '<div class="pay-summary">' +
          '<div class="ps-row"><span>Principal</span><strong>' + SC.money(application.amount) + "</strong></div>" +
          '<div class="ps-row"><span>Interest at ' + application.interestRate + "% p.a.</span><strong>" + SC.money(total - application.amount) + "</strong></div>" +
          '<div class="ps-row"><span>Term</span><strong>' + SC.pluralize(application.termMonths, "month") + "</strong></div>" +
          '<div class="ps-row total"><span>Total payable</span><strong>' + SC.money(total) + "</strong></div></div>" +
          '<div class="mini-stat mt-2"><span class="ms-label">Monthly installment</span><span class="ms-value">' + SC.money(monthly) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Decision note</span><span class="ms-value">' + SC.escape(application.decisionNote || "—") + "</span></div>"
      }) +
      app.panel({
        title: "Shop contact",
        body: SC.ui.detailRows([
          ["Shop", shop.name || "—"],
          ["Phone", shop.phone || "—"],
          ["Email", shop.email || "—"],
          ["Address", shop.address ? shop.address + ", " + shop.city : "—"]
        ])
      }) +
      "</div></div>";
  }

  function creditDetails() {
    var id = app.param("id");
    var account = SC.data.account(id);
    if (!account || account.customerId !== customerId) {
      return emptyPage("Account not found", "This credit account is not part of your record.", "fa-solid fa-wallet", '<a class="btn btn-brand btn-sm" href="' + href("customer/credit-accounts.html") + '">Back to accounts</a>');
    }
    var shop = shopOf(account.shopId);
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

    return app.title("Account " + SC.escape(account.ref), SC.escape(shop.name || "Shop") + " · " + SC.escape(account.purpose || "Credit facility"),
        '<button class="btn btn-outline-brand btn-sm" type="button" data-cust-action="print-statement" data-id="' + account.id + '">' + app.icon("fa-print") + "Statement</button>" +
        '<a class="btn btn-brand btn-sm" href="' + detail("customer/shop-details.html", account.shopId) + '">View shop</a>') +
      app.entityHero({
        title: SC.escape(shop.name || "Shop"),
        sub: SC.escape(account.ref) + " · " + SC.escape(account.purpose || "Credit facility") + " · Opened " + SC.formatDate(account.startDate),
        meta: '<div class="d-flex gap-2 flex-wrap align-items-center">' + SC.ui.statusBadge(account.status) + SC.ui.typeBadge(account.type) +
          '<span class="chip">' + app.icon("fa-calendar") + "Next due " + (account.nextDueDate ? SC.formatDate(account.nextDueDate) : "—") + "</span></div>",
        actions: '<a class="btn btn-outline-brand btn-sm" href="' + href("customer/credit-accounts.html") + '">All accounts</a>'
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
          (account.status === "overdue" ? '<div class="callout danger mt-3">' + app.icon("fa-triangle-exclamation") + "<div>This account is <strong>" + SC.daysOverdue(account.nextDueDate) + " days overdue</strong>. Visit the shop to agree a payment plan.</div></div>" : "")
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
        body: payments.length
          ? '<div class="table-shell"><table class="data-table"><thead><tr><th>Payment</th><th>Method</th><th class="num">Amount</th><th class="num">Date</th><th class="num"></th></tr></thead><tbody>' +
            payments.map(function (r) {
              return "<tr><td>" + SC.escape(r.ref) + "</td><td>" + SC.ui.methodBadge(r.method) + '</td><td class="num">' + SC.money(r.amount) + '</td><td class="num text-faint">' + SC.formatDate(r.date) +
                '</td><td class="num"><button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-cust-action="receipt" data-id="' + r.receiptId + '" aria-label="View receipt" title="View receipt"><i class="fa-regular fa-receipt"></i></button></td></tr>';
            }).join("") + "</tbody></table></div>"
          : app.emptyRow(5, { title: "No payments yet", text: "Payments recorded at the shop will appear here." })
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
          '<div class="mini-stat"><span class="ms-label">Final due date</span><span class="ms-value">' + SC.formatDate(account.dueDate) + "</span></div>"
      }) +
      app.panel({
        title: "Shop",
        body: SC.ui.person(shop.name || "Shop", shop.city || "", { size: "md" }) +
          '<div class="mini-stat mt-3"><span class="ms-label">Phone</span><span class="ms-value">' + SC.escape(shop.phone || "—") + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Email</span><span class="ms-value">' + SC.escape(shop.email || "—") + "</span></div>" +
          '<a class="btn btn-outline-brand btn-sm w-100 mt-3" href="' + detail("customer/shop-details.html", account.shopId) + '">View shop</a>'
      }) +
      app.panel({
        title: "Notes",
        body: '<p class="text-small text-muted-2 mb-0">' + SC.escape(account.notes || "No notes on this account.") + "</p>"
      }) +
      "</div></div>";
  }

  function applyCreditPage() {
    var shopList = SC.store.query("shops", function (s) { return s.status === "active"; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
    if (!shopList.length) {
      return emptyPage("No shops available", "No shop is accepting applications right now.", "fa-solid fa-shop-slash", '<a class="btn btn-brand btn-sm" href="' + href("customer/dashboard.html") + '">Back to dashboard</a>');
    }
    var preselect = app.param("shop");
    if (!SC.data.shop(preselect) || SC.data.shop(preselect).status !== "active") preselect = shopList[0].id;
    var shop = SC.data.shop(preselect);

    var shopOptions = shopList.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === preselect ? " selected" : "") + ">" + SC.escape(s.name) + " · " + SC.escape(s.city) + "</option>";
    }).join("");

    var termOptions = [];
    for (var t = shop.terms.minTerm; t <= shop.terms.maxTerm; t++) {
      termOptions.push('<option value="' + t + '">' + SC.pluralize(t, "month") + "</option>");
    }

    return '<form id="apply-form" novalidate>' +
      app.title("Apply for credit", "Choose a shop, tell them what you need and pick a comfortable term.",
        '<a class="btn btn-outline-brand btn-sm" href="' + href("customer/applications.html") + '">' + app.icon("fa-file-lines") + "My applications</a>") +
      '<div class="detail-grid">' +
      '<div class="dash-stack">' +
      app.panel({
        title: "1. Choose a shop",
        body:
          '<label class="form-label" for="ap-shop">Shop you want to apply to</label>' +
          '<select class="form-select" id="ap-shop">' + shopOptions + "</select>" +
          '<div id="ap-shop-meta" class="mini-note mt-2"></div>'
      }) +
      app.panel({
        title: "2. Choose the credit type",
        body:
          '<div class="segmented mb-3" role="group" aria-label="Credit type">' +
          '<button type="button" class="active" data-ap-type="goods">' + app.icon("fa-bag-shopping") + " Goods credit</button>" +
          '<button type="button" data-ap-type="cash">' + app.icon("fa-money-bill-transfer") + " Cash loan</button></div>" +
          '<div id="ap-cash" hidden>' +
          '<label class="form-label" for="ap-amount">Amount needed</label>' +
          '<div class="input-affix"><span class="input-prefix">' + SC.currencyLabel() + '</span><input class="form-control" id="ap-amount" type="number" min="1" step="1" placeholder="500"></div>' +
          "</div>" +
          '<div id="ap-goods">' +
          '<div class="d-flex justify-content-between align-items-center mb-2"><span class="form-label mb-0">Items you want</span>' +
          '<button class="btn btn-soft btn-sm" type="button" id="ap-add-item">' + app.icon("fa-plus") + "Add item</button></div>" +
          '<div id="ap-items"></div>' +
          '<div class="mini-note mt-2">' + app.icon("fa-circle-info") + "The shop confirms prices when it issues the goods.</div>" +
          "</div>"
      }) +
      app.panel({
        title: "3. Purpose and term",
        body:
          '<label class="form-label" for="ap-purpose">What is this credit for?</label>' +
          '<textarea class="form-control" id="ap-purpose" rows="3" maxlength="200" placeholder="e.g. School supplies for the new term"></textarea>' +
          '<div class="row g-3 mt-1"><div class="col-sm-6"><label class="form-label" for="ap-term">Preferred term</label><select class="form-select" id="ap-term">' + termOptions.join("") + "</select></div>" +
          '<div class="col-sm-6"><label class="form-label">Estimated monthly</label><input class="form-control" id="ap-monthly" value="—" readonly></div></div>' +
          '<div class="callout info mt-3">' + app.icon("fa-shield-halved") + "<div>Applying does not commit you to anything. The shop reviews every request and you can decline the offer.</div></div>"
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Your offer summary",
        sub: "Updates as you change the shop, type, items or term.",
        body: '<div id="ap-summary"></div>'
      }) +
      app.panel({
        title: "Submit",
        body: '<div id="ap-error" hidden></div>' +
          '<button class="btn btn-brand w-100" type="submit" id="ap-submit">' + app.icon("fa-paper-plane") + "Submit application</button>" +
          '<p class="text-micro text-faint text-center mt-2 mb-0">You will receive a notification when the shop decides.</p>'
      }) +
      app.panel({
        title: "Selected shop",
        body: '<div id="ap-shop-card"></div>'
      }) +
      "</div></div></form>";
  }

  /* ------------------------------------------------------------------ binds */

  function bindShops() {
    var input = document.getElementById("shop-search");
    var select = document.getElementById("shop-category");
    var cards = SC.$$("#shop-cards .shop-card");
    var count = document.getElementById("shop-count");
    if (!input && !select) return;
    function filter() {
      var q = (input ? input.value : "").trim().toLowerCase();
      var cat = select ? select.value : "all";
      var shown = 0;
      cards.forEach(function (card) {
        var okName = !q || card.getAttribute("data-name").indexOf(q) >= 0;
        var okCat = cat === "all" || card.getAttribute("data-category") === cat;
        card.style.display = okName && okCat ? "" : "none";
        if (okName && okCat) shown++;
      });
      if (count) count.textContent = SC.pluralize(shown, "shop");
      var empty = document.getElementById("shop-empty");
      if (shown === 0) {
        if (!empty) {
          empty = document.createElement("div");
          empty.id = "shop-empty";
          empty.innerHTML = SC.ui.empty({ icon: "fa-solid fa-magnifying-glass", title: "No shops match", text: "Try another search or category." });
          document.getElementById("shop-results").appendChild(empty);
        }
        empty.hidden = false;
      } else if (empty) { empty.hidden = true; }
    }
    if (input) input.addEventListener("input", SC.debounce(filter, 120));
    if (select) select.addEventListener("change", filter);
  }

  function bindApply() {
    var form = document.getElementById("apply-form");
    if (!form) return;

    var shopEl = document.getElementById("ap-shop");
    var termEl = document.getElementById("ap-term");
    var amountEl = document.getElementById("ap-amount");
    var purposeEl = document.getElementById("ap-purpose");
    var itemsWrap = document.getElementById("ap-items");
    var cashBox = document.getElementById("ap-cash");
    var goodsBox = document.getElementById("ap-goods");
    var summaryEl = document.getElementById("ap-summary");
    var shopMeta = document.getElementById("ap-shop-meta");
    var shopCard = document.getElementById("ap-shop-card");
    var errEl = document.getElementById("ap-error");
    var type = "goods";

    function currentShop() { return SC.data.shop(shopEl.value); }

    function itemRow(i) {
      return '<div class="row g-2 align-items-end ap-item" data-row="' + i + '">' +
        '<div class="col-12 col-sm-5"><label class="form-label text-micro">Item</label><input class="form-control ap-item-name" placeholder="e.g. Cement 50kg"></div>' +
        '<div class="col-4 col-sm-2"><label class="form-label text-micro">Qty</label><input class="form-control ap-item-qty" type="number" min="1" step="1" value="1"></div>' +
        '<div class="col-5 col-sm-3"><label class="form-label text-micro">Unit price</label><div class="input-affix"><span class="input-prefix">' + SC.currencyLabel() + '</span><input class="form-control ap-item-price" type="number" min="0" step="0.01" placeholder="0.00"></div></div>' +
        '<div class="col-3 col-sm-2"><button class="btn btn-ghost btn-sm w-100 text-danger" type="button" data-remove-item aria-label="Remove item"><i class="fa-solid fa-trash-can"></i></button></div></div>';
    }

    function items() {
      return SC.$$(".ap-item", itemsWrap).map(function (row) {
        return {
          name: row.querySelector(".ap-item-name").value.trim(),
          qty: Number(row.querySelector(".ap-item-qty").value) || 1,
          unitPrice: Number(row.querySelector(".ap-item-price").value) || 0
        };
      });
    }

    function principal() {
      if (type === "cash") return Number(amountEl.value) || 0;
      return SC.round2(items().reduce(function (sum, i) { return sum + i.qty * i.unitPrice; }, 0));
    }

    function renderShopMeta() {
      var sh = currentShop();
      if (!sh) return;
      shopMeta.innerHTML = app.icon("fa-circle-info") + "Credit up to <strong>" + SC.money(sh.terms.maxLimit) + "</strong> at <strong>" + sh.terms.rate + "% p.a.</strong> · terms " + sh.terms.minTerm + "–" + sh.terms.maxTerm + " months.";
      shopCard.innerHTML =
        '<div class="d-flex gap-3 align-items-center mb-2">' + SC.ui.avatar(sh.name, { size: "lg", tone: "dark" }) +
        '<div><strong>' + SC.escape(sh.name) + '</strong><div class="text-micro text-faint">' + SC.escape(sh.category) + " · " + SC.escape(sh.city) + "</div></div></div>" +
        '<p class="text-small text-muted-2 mb-2">' + SC.escape(sh.description || "") + "</p>" +
        '<div class="d-flex justify-content-between text-small"><span class="text-muted-2">Rating</span><span>' + SC.ui.stars(sh.rating) + " " + sh.reviews + "</span></div>" +
        '<a class="btn btn-outline-brand btn-sm w-100 mt-3" href="' + detail("customer/shop-details.html", sh.id) + '">View full profile</a>';
    }

    function renderTerms() {
      var sh = currentShop();
      if (!sh) return;
      var current = Number(termEl.value) || sh.terms.minTerm;
      var opts = [];
      for (var t = sh.terms.minTerm; t <= sh.terms.maxTerm; t++) opts.push('<option value="' + t + '">' + SC.pluralize(t, "month") + "</option>");
      termEl.innerHTML = opts.join("");
      termEl.value = String(SC.clamp(current, sh.terms.minTerm, sh.terms.maxTerm));
    }

    function renderSummary() {
      var sh = currentShop();
      if (!sh) return;
      var p = principal();
      var term = Number(termEl.value) || sh.terms.minTerm;
      var total = SC.finance.totalPayable(p, sh.terms.rate, term);
      var monthly = SC.finance.monthlyDue(p, sh.terms.rate, term);
      var interest = SC.round2(total - p);
      document.getElementById("ap-monthly").value = p > 0 ? SC.money(monthly) : "—";
      summaryEl.innerHTML =
        '<div class="pay-summary">' +
        '<div class="ps-row"><span>Principal</span><strong>' + SC.money(p) + "</strong></div>" +
        '<div class="ps-row"><span>Interest at ' + sh.terms.rate + "% p.a.</span><strong>" + SC.money(interest) + "</strong></div>" +
        '<div class="ps-row"><span>Term</span><strong>' + SC.pluralize(term, "month") + "</strong></div>" +
        '<div class="ps-row total"><span>Total payable</span><strong>' + SC.money(total) + "</strong></div></div>" +
        '<div class="mini-stat mt-2"><span class="ms-label">Monthly installment</span><span class="ms-value">' + (p > 0 ? SC.money(monthly) : "—") + "</span></div>" +
        '<div class="mini-stat"><span class="ms-label">Credit type</span><span class="ms-value">' + (type === "cash" ? "Cash loan" : "Goods credit") + "</span></div>" +
        '<div class="mini-note mt-2">' + app.icon("fa-circle-info") + "Final terms are confirmed by the shop before issuance.</div>";
    }

    function syncType(next) {
      type = next;
      SC.$$("[data-ap-type]", form).forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-ap-type") === next); });
      cashBox.hidden = next !== "cash";
      goodsBox.hidden = next !== "goods";
      renderSummary();
    }

    if (!SC.$$(".ap-item", itemsWrap).length) itemsWrap.innerHTML = itemRow(0);
    renderShopMeta();
    renderTerms();
    renderSummary();

    shopEl.addEventListener("change", function () { renderShopMeta(); renderTerms(); renderSummary(); });

    SC.$$("[data-ap-type]", form).forEach(function (btn) {
      btn.addEventListener("click", function () { syncType(btn.getAttribute("data-ap-type")); });
    });

    amountEl.addEventListener("input", renderSummary);
    termEl.addEventListener("change", renderSummary);

    document.getElementById("ap-add-item").addEventListener("click", function () {
      var i = SC.$$(".ap-item", itemsWrap).length;
      itemsWrap.insertAdjacentHTML("beforeend", itemRow(i));
      var last = SC.$$(".ap-item", itemsWrap).pop();
      if (last) last.querySelector(".ap-item-name").focus();
      bindItemRows();
    });

    function bindItemRows() {
      SC.$$(".ap-item", itemsWrap).forEach(function (row) {
        if (row.getAttribute("data-bound") === "1") return;
        row.setAttribute("data-bound", "1");
        SC.$$("input", row).forEach(function (input) { input.addEventListener("input", renderSummary); });
        var remove = row.querySelector("[data-remove-item]");
        if (remove) remove.addEventListener("click", function () {
          if (SC.$$(".ap-item", itemsWrap).length <= 1) { row.querySelectorAll("input").forEach(function (i) { i.value = ""; }); renderSummary(); return; }
          row.remove();
          renderSummary();
        });
      });
    }
    bindItemRows();

    purposeEl.addEventListener("input", function () { errEl.hidden = true; });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      errEl.hidden = true;
      var sh = currentShop();
      if (!sh) { errEl.hidden = false; errEl.innerHTML = SC.ui.callout("Choose a shop first.", "danger"); return; }
      var list = type === "goods" ? items().filter(function (i) { return i.name && i.unitPrice > 0; }) : null;
      if (type === "goods" && !list.length) {
        errEl.hidden = false;
        errEl.innerHTML = SC.ui.callout("Add at least one item with a name and unit price.", "danger");
        return;
      }
      var p = principal();
      if (type === "cash" && p <= 0) {
        errEl.hidden = false;
        errEl.innerHTML = SC.ui.callout("Enter the amount you need.", "danger");
        return;
      }
      if (p > sh.terms.maxLimit) {
        errEl.hidden = false;
        errEl.innerHTML = SC.ui.callout("This request is above the shop's maximum of " + SC.money(sh.terms.maxLimit) + ".", "danger");
        return;
      }
      var submit = form.querySelector('[type="submit"]');
      if (submit) submit.disabled = true;
      SC.flows.applyForCredit({
        shopId: sh.id,
        customerId: customerId,
        type: type,
        amount: p,
        items: list,
        termMonths: Number(termEl.value),
        purpose: purposeEl.value.trim()
      }).then(function (result) {
        if (!result.ok) {
          errEl.hidden = false;
          errEl.innerHTML = SC.ui.callout(SC.escape(result.error), "danger");
          errEl.scrollIntoView({ behavior: "smooth", block: "center" });
          if (submit) submit.disabled = false;
          return;
        }
        SC.ui.toast("Application submitted", result.application.ref + " is with " + sh.name + ".", "success");
        renderSuccess(result.application, sh);
      });
    });
  }

  function renderSuccess(application, shop) {
    app.render(
      app.title("Application submitted", "The shop now has everything it needs to review your request.",
        '<a class="btn btn-outline-brand btn-sm" href="' + href("customer/applications.html") + '">' + app.icon("fa-file-lines") + "My applications</a>") +
      '<div class="detail-grid">' +
      '<div class="dash-stack">' +
      app.panel({
        body: '<div class="d-flex gap-3 align-items-start">' +
          '<span class="icon-square">' + app.icon("fa-paper-plane") + "</span>" +
          '<div><div class="text-micro text-faint text-uppercase" style="letter-spacing:.1em">Application</div>' +
          '<div style="font-family:var(--font-display);font-size:1.6rem;font-weight:600;color:var(--forest-900)">' + SC.escape(application.ref) + "</div>" +
          '<p class="text-muted-2 mt-2 mb-0">Submitted to <strong>' + SC.escape(shop.name) + "</strong> for " + SC.money(application.amount) +
          " over " + SC.pluralize(application.termMonths, "month") + ".</p></div></div>" +
          '<div class="divider-label my-3">What was submitted</div>' +
          '<div class="pay-summary">' +
          '<div class="ps-row"><span>Credit type</span><strong>' + (application.type === "goods" ? "Goods credit" : "Cash loan") + "</strong></div>" +
          '<div class="ps-row"><span>Principal</span><strong>' + SC.money(application.amount) + "</strong></div>" +
          '<div class="ps-row"><span>Total payable</span><strong>' + SC.money(SC.finance.totalPayable(application.amount, application.interestRate, application.termMonths)) + "</strong></div>" +
          '<div class="ps-row total"><span>Monthly installment</span><strong>' + SC.money(SC.finance.monthlyDue(application.amount, application.interestRate, application.termMonths)) + "</strong></div></div>" +
          '<div class="d-flex gap-2 flex-wrap mt-3">' +
          '<a class="btn btn-brand btn-sm" href="' + detail("customer/application-details.html", application.id) + '">View application</a>' +
          '<a class="btn btn-outline-brand btn-sm" href="' + href("customer/dashboard.html") + '">Back to dashboard</a></div>'
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "What happens next",
        body: '<div class="timeline">' +
          '<div class="timeline-item is-done"><div class="ti-title">Submitted</div><div class="ti-meta">' + SC.formatDateTime(new Date()) + "</div></div>" +
          '<div class="timeline-item is-current"><div class="ti-title">Shop review</div><div class="ti-meta">' + SC.escape(shop.name) + " checks your record and ability to repay.</div></div>" +
          '<div class="timeline-item"><div class="ti-title">Decision</div><div class="ti-meta">You will receive a notification the moment they decide.</div></div>' +
          '<div class="timeline-item"><div class="ti-title">Issuance</div><div class="ti-meta">Collect goods or funds, then repay on the agreed schedule.</div></div>' +
          "</div>"
      }) +
      app.panel({
        title: "Need to change something?",
        body: '<p class="text-small text-muted-2 mb-0">Contact ' + SC.escape(shop.name) + " on <strong>" + SC.escape(shop.phone) + "</strong> and quote application <strong>" + SC.escape(application.ref) + "</strong>.</p>"
      }) +
      "</div></div>"
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(renderCharts, 40);
  }

  /* ---------------------------------------------------------------- actions */

  function saveProfile() {
    var name = document.getElementById("prof-name").value.trim();
    var phone = document.getElementById("prof-phone").value.trim();
    var email = document.getElementById("prof-email").value.trim();
    if (!name || !phone) {
      SC.ui.toast("Check your details", "Name and phone number are required.", "error");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      SC.ui.toast("Check your details", "Enter a valid email address.", "error");
      return;
    }
    SC.api.request("/auth/me", {
      method: "PATCH",
      body: { name: name, phone: phone, email: email.trim().toLowerCase() }
    }).then(function (result) {
      var current = SC.auth.user() || {};
      SC.auth.startSession(Object.assign({}, current, result.user), false);
      SC.ui.toast("Profile saved", "Your details are up to date.", "success");
      renderPage();
    }).catch(function (error) {
      SC.ui.toast("Profile not saved", error.message, "error");
    });
  }

  function changePassword() {
    var current = document.getElementById("pw-current").value;
    var next = document.getElementById("pw-new").value;
    var confirm = document.getElementById("pw-confirm").value;
    if (!current) { SC.ui.toast("Password not changed", "Enter your current password.", "error"); return; }
    if (next.length < 8) { SC.ui.toast("Password not changed", "Use at least 8 characters.", "error"); return; }
    if (next !== confirm) { SC.ui.toast("Password not changed", "The new passwords do not match.", "error"); return; }
    SC.api.request("/auth/change-password", {
      method: "POST",
      body: { currentPassword: current, newPassword: next }
    }).then(function () {
      SC.ui.toast("Password changed", "Use your new password next time you sign in.", "success");
      document.getElementById("pw-current").value = "";
      document.getElementById("pw-new").value = "";
      document.getElementById("pw-confirm").value = "";
    }).catch(function (error) {
      SC.ui.toast("Password not changed", error.message, "error");
    });
  }

  function openNotification(id) {
    var n = SC.store.get("notifications", id);
    if (n && !n.read) SC.flows.markRead(n.id).catch(function (error) {
      SC.ui.toast("Could not update notification", error.message, "error");
    });
  }

  function printStatement(accountId) {
    var account = SC.data.account(accountId);
    if (!account) return;
    var shop = shopOf(account.shopId);
    var payments = SC.data.repaymentsForAccount(account.id);
    var monthly = SC.finance.monthlyDue(account.principal, account.interestRate, account.termMonths);
    var node = document.createElement("div");
    node.className = "report-sheet";
    node.innerHTML =
      '<div class="report-sheet-head"><div><div class="text-micro text-uppercase text-faint" style="letter-spacing:.14em">ShopCredit account statement</div>' +
      "<h2>" + SC.escape(shop.name || "Shop") + "</h2>" +
      '<div class="text-small text-muted-2">' + SC.escape(account.ref) + " · " + SC.escape(customer.name) + "</div></div>" +
      '<div class="rsh-meta">Generated ' + SC.formatDate(new Date(), "long") + "<br>Currency: " + SC.currency() + "</div></div>" +
      '<div class="pay-summary mb-3">' +
      '<div class="ps-row"><span>Principal</span><strong>' + SC.money(account.principal) + "</strong></div>" +
      '<div class="ps-row"><span>Interest at ' + account.interestRate + "% p.a.</span><strong>" + SC.money(account.totalPayable - account.principal) + "</strong></div>" +
      '<div class="ps-row"><span>Term</span><strong>' + SC.pluralize(account.termMonths, "month") + "</strong></div>" +
      '<div class="ps-row"><span>Opened</span><strong>' + SC.formatDate(account.startDate) + "</strong></div>" +
      '<div class="ps-row total"><span>Balance owing</span><strong>' + SC.money(account.balance) + "</strong></div></div>" +
      '<div class="table-shell"><table class="data-table"><thead><tr><th>Payment</th><th>Method</th><th class="num">Amount</th><th class="num">Date</th></tr></thead><tbody>' +
      (payments.length ? payments.map(function (r) {
        return "<tr><td>" + SC.escape(r.ref) + "</td><td>" + SC.ui.methodLabel(r.method) + '</td><td class="num">' + SC.money(r.amount) + '</td><td class="num">' + SC.formatDate(r.date) + "</td></tr>";
      }).join("") : '<tr><td colspan="4">No payments recorded.</td></tr>') +
      "</tbody></table></div>" +
      '<p class="text-small text-muted-2 mt-3">Monthly installment: <strong>' + SC.money(monthly) + "</strong>. Please quote " + SC.escape(account.ref) + " with every payment.</p>";
    SC.ui.printNode(node);
  }

  function exportRepayments() {
    var rows = repayments().map(function (r) {
      return [r.id, r.ref, r.shopId, shopName(r.shopId), r.accountId, accountLabel(r.accountId), r.amount, r.principalPortion, r.interestPortion, r.method, r.date, r.recordedBy, r.note || "", r.receiptId || ""];
    });
    SC.ui.exportCSV("my-repayments-" + SC.iso(new Date()) + ".csv", ["Payment ID", "Payment", "Shop ID", "Shop", "Account ID", "Account", "Amount (TZS)", "Principal (TZS)", "Interest (TZS)", "Method", "Date", "Recorded by", "Note", "Receipt ID"], rows);
  }

  function exportReceipts() {
    var rows = receipts().map(function (r) {
      return [r.id, r.ref, r.repaymentId, r.shopId, shopName(r.shopId), r.accountId, accountLabel(r.accountId), r.amount, r.method, r.balanceAfter, r.date, r.issuedBy, r.issuedTo];
    });
    SC.ui.exportCSV("my-receipts-" + SC.iso(new Date()) + ".csv", ["Receipt ID", "Receipt", "Payment ID", "Shop ID", "Shop", "Account ID", "Account", "Amount (TZS)", "Method", "Balance after (TZS)", "Date", "Issued by", "Issued to"], rows);
  }

  var actionMap = {
    "save-profile": saveProfile,
    "change-password": changePassword,
    "mark-all-read": function () {
      SC.flows.markAllRead(user).then(function (count) {
        SC.ui.toast("All caught up", count + " update" + (count === 1 ? "" : "s") + " marked as read.", "success");
        renderPage();
      }).catch(function (error) {
        SC.ui.toast("Could not update notifications", error.message, "error");
      });
    },
    "open-notification": function (id) { openNotification(id); },
    "receipt": function (id) {
      var receipt = SC.data.receipt(id);
      if (receipt) app.receiptModal(receipt);
    },
    "print-receipt": function (id) {
      var receipt = SC.data.receipt(id);
      if (receipt) SC.ui.printReceipt(receipt);
    },
    "print-statement": function (id) { printStatement(id); },
    "export-repayments": exportRepayments,
    "export-receipts": exportReceipts
  };

  /* ------------------------------------------------------------------ routes */

  var routes = {
    dashboard: dashboard,
    shops: shopsPage,
    "apply-credit": applyCreditPage,
    applications: applicationsPage,
    "credit-accounts": accountsPage,
    repayments: repaymentsPage,
    receipts: receiptsPage,
    notifications: notificationsPage,
    profile: profilePage,
    "shop-details": shopDetailsPage,
    "application-details": applicationDetails,
    "credit-details": creditDetails
  };

  var pageBinds = {
    shops: bindShops,
    "apply-credit": bindApply
  };

  function renderCharts() {
    if (page === "dashboard") {
      var series = monthlyPayments(6);
      SC.charts.area("chart-cust-payments", series.map(function (m) { return m.label; }), [
        { label: "Repaid", data: series.map(function (m) { return m.total; }), borderColor: SC.charts.palette.emerald, backgroundColor: SC.charts.palette.emeraldSoft }
      ]);
      var open = openAccounts();
      SC.charts.doughnut("chart-cust-mix", ["Goods credit", "Cash loans"],
        [SC.sum(open.filter(function (a) { return a.type === "goods"; }), "balance"), SC.sum(open.filter(function (a) { return a.type === "cash"; }), "balance")],
        [SC.charts.palette.gold, SC.charts.palette.info]);
    }
  }

  function renderPage() {
    var render = routes[page];
    if (!render) {
      app.render(emptyPage("Page not found", "This customer page does not exist.", "fa-solid fa-compass", '<a class="btn btn-brand btn-sm" href="' + href("customer/dashboard.html") + '">Back to dashboard</a>'));
      return;
    }
    app.render(render());
    bindRowLinks();
    if (pageBinds[page]) pageBinds[page]();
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
    var trigger = e.target.closest("[data-cust-action]");
    if (!trigger || !content.contains(trigger)) return;
    var action = trigger.getAttribute("data-cust-action");
    var id = trigger.getAttribute("data-id");
    var fn = actionMap[action];
    if (!fn) return;
    if (trigger.tagName !== "A" || action !== "open-notification") e.preventDefault();
    fn(id, trigger, e);
  });

  renderPage();
  }, function () {});
})();
