/* ==========================================================================
   ShopCredit — Platform administration
   Network oversight: shops, users, credit exposure, audit trail and settings.
   Renders all 7 admin pages from body[data-page]. Uses app-common.js.
   ========================================================================== */

(function () {
  var SC = window.SC;
  SC.api.ready.then(function () {
  var app = SC.app;
  var user = app.init("admin");
  if (!user) return;

  var content = app.content();
  var page = app.page;
  var todayISO = SC.iso(new Date());

  /* ------------------------------------------------------------------ utils */

  function href(path) { return SC.url(path); }

  function detail(path, id) { return href(path) + "?id=" + encodeURIComponent(id); }

  function allShops() { return SC.store.all("shops"); }

  function allUsers() { return SC.store.all("users"); }

  function allAccounts() { return SC.store.all("accounts"); }

  function allReps() { return SC.store.all("repayments"); }

  function allApps() { return SC.store.all("applications"); }

  function allLogs() {
    return SC.store.all("logs").sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }

  function shopName(id) {
    var s = SC.data.shop(id);
    return s ? s.name : "Platform";
  }

  function ownerOf(shop) {
    return (shop && SC.data.user(shop.ownerId)) || {};
  }

  function usersForShop(shopId) {
    return SC.store.query("users", function (u) { return u.shopId === shopId; });
  }

  function roleLabel(role) {
    return { shop: "Merchant", attendant: "Attendant", customer: "Customer", admin: "Administrator" }[role] || role;
  }

  function roleIcon(role) {
    return { shop: "fa-store", attendant: "fa-id-badge", customer: "fa-user", admin: "fa-shield-halved" }[role] || "fa-user";
  }

  function roleTone(role) {
    return { shop: "info", attendant: "sand", customer: "", admin: "danger" }[role] || "";
  }

  function roleChip(role) {
    return '<span class="chip">' + app.icon(roleIcon(role)) + SC.escape(roleLabel(role)) + "</span>";
  }

  function isToday(value) {
    return SC.iso(value) === todayISO;
  }

  function emptyPage(title, text, icon, action) {
    return app.title(SC.escape(title), SC.escape(text)) +
      app.panel({ body: SC.ui.empty({ icon: icon || "fa-regular fa-folder-open", title: title, text: text, action: action }) });
  }

  function logIcon(type) {
    return {
      application: "fa-file-signature",
      account: "fa-wallet",
      repayment: "fa-hand-holding-dollar",
      customer: "fa-user",
      user: "fa-user-tie",
      shop: "fa-store",
      system: "fa-gear"
    }[type] || "fa-circle-info";
  }

  function monthly(count) {
    var apps = allApps();
    var accounts = allAccounts();
    var reps = allReps();
    return SC.data.monthsBack(count || 6).map(function (m) {
      var issued = SC.sum(accounts.filter(function (a) {
        var d = SC.toDate(a.startDate);
        return d && d >= m.start && d < m.end;
      }), "principal");
      var collected = SC.sum(reps.filter(function (r) {
        var d = SC.toDate(r.date);
        return d && d >= m.start && d < m.end;
      }), "amount");
      var applications = apps.filter(function (a) {
        var d = SC.toDate(a.createdAt);
        return d && d >= m.start && d < m.end;
      }).length;
      return { label: m.label, year: m.year, issued: issued, collected: collected, applications: applications };
    });
  }

  function shopRows() {
    return allShops().map(function (s) {
      return { shop: s, owner: ownerOf(s), stats: SC.data.shopStats(s.id) };
    });
  }

  function agingBuckets() {
    var open = allAccounts().filter(function (a) { return a.balance > 0.004; });
    var buckets = [
      { label: "Current", value: 0, cls: "dot-green" },
      { label: "1–30 days", value: 0, cls: "dot-gold" },
      { label: "31–60 days", value: 0, cls: "dot-amber" },
      { label: "60+ days", value: 0, cls: "dot-red" }
    ];
    open.forEach(function (a) {
      var late = a.nextDueDate ? SC.daysOverdue(a.nextDueDate) : 0;
      if (a.status !== "overdue" && late <= 0) buckets[0].value += a.balance;
      else if (late <= 30) buckets[1].value += a.balance;
      else if (late <= 60) buckets[2].value += a.balance;
      else buckets[3].value += a.balance;
    });
    return buckets;
  }

  function agingColor(cls) {
    return { "dot-green": SC.charts.palette.emerald, "dot-gold": SC.charts.palette.gold, "dot-amber": "#b57b3a", "dot-red": SC.charts.palette.danger }[cls] || SC.charts.palette.info;
  }

  function categoryRows() {
    var map = {};
    shopRows().forEach(function (r) {
      var key = r.shop.category || "Uncategorised";
      if (!map[key]) map[key] = { category: key, shops: 0, accounts: 0, outstanding: 0, collected: 0 };
      map[key].shops += 1;
      map[key].accounts += r.stats.accounts;
      map[key].outstanding += r.stats.outstanding;
      map[key].collected += r.stats.collectedTotal;
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return b.outstanding - a.outstanding; });
  }

  /* ------------------------------------------------------------------ shared UI */

  function statusToggleButton(entity, kind) {
    if (kind === "shop" && entity.status === "pending") {
      return '<button class="btn btn-soft btn-sm" type="button" data-admin-action="approve-shop" data-id="' + entity.id + '">' +
        app.icon("fa-circle-check") + "Approve</button>";
    }
    var suspended = entity.status === "suspended" || entity.status === "inactive";
    return '<button class="btn ' + (suspended ? "btn-emerald" : "btn-danger-soft") + ' btn-sm" type="button" data-admin-action="toggle-' + kind + '" data-id="' + entity.id + '">' +
      app.icon(suspended ? "fa-circle-play" : "fa-ban") +
      (suspended ? "Reactivate" : "Suspend") + "</button>";
  }

  function approveShop(shopId) {
    var shop = SC.data.shop(shopId);
    if (!shop) return;
    SC.ui.confirm({
      title: "Approve shop",
      icon: "fa-circle-check",
      tone: "brand",
      message: "Approve <strong>" + SC.escape(shop.name) + "</strong>? The owner will be able to sign in and open the credit desk.",
      confirmLabel: "Approve shop"
    }).then(function (ok) {
      if (!ok) return;
      SC.flows.setShopStatus(shopId, "active", "Approved after review by platform administration.").then(function (result) {
        if (!result.ok) { SC.ui.toast("Could not approve", result.error, "error"); return; }
        SC.ui.toast("Shop approved", shop.name + " can now accept credit applications.", "success");
        renderPage();
      });
    });
  }

  function viewUser(userId) {
    var u = SC.data.user(userId);
    if (!u) return;
    var shop = u.shopId ? SC.data.shop(u.shopId) : null;
    var logs = allLogs().filter(function (l) { return l.actorName === u.name; }).slice(0, 5);
    var stats = "";
    if (shop) {
      var s = SC.data.shopStats(shop.id);
      stats =
        '<div class="row g-3 mb-3">' +
        '<div class="col-sm-4"><div class="mini-stat"><span class="ms-label">Shop outstanding</span><span class="ms-value">' + SC.money(s.outstanding) + "</span></div></div>" +
        '<div class="col-sm-4"><div class="mini-stat"><span class="ms-label">Accounts</span><span class="ms-value">' + s.accounts + "</span></div></div>" +
        '<div class="col-sm-4"><div class="mini-stat"><span class="ms-label">Customers</span><span class="ms-value">' + s.customers + "</span></div></div>" +
        "</div>";
    }
    var logRows = logs.length
      ? '<div class="feed admin-activity-feed">' + logs.map(function (l) {
        return '<div class="feed-item"><span class="feed-icon">' + app.icon(logIcon(l.type)) + "</span>" +
          '<div class="feed-body"><div class="feed-title">' + SC.escape(l.action) + '</div><div class="feed-meta">' + SC.escape(l.detail) + "</div></div>" +
          '<time class="admin-activity-time" datetime="' + SC.escape(l.date) + '">' + SC.escape(SC.timeAgo(l.date)) + "</time></div>";
      }).join("") + "</div>"
      : '<p class="text-small text-muted-2 mb-0">No activity recorded for this account yet.</p>';

    SC.ui.modal({
      title: "User account",
      size: "md",
      body:
        '<div class="d-flex justify-content-between align-items-start gap-3 flex-wrap mb-3">' +
        "<div>" + SC.ui.person(u.name, u.email, { size: "md" }) +
        '<div class="text-micro text-faint mt-1">Joined ' + SC.formatDate(u.joinedAt) + " · Last active " + SC.formatDate(u.lastActive) + "</div></div>" +
        '<div class="text-end">' + roleChip(u.role) + '<div class="mt-1">' + SC.ui.statusBadge(u.status) + "</div></div></div>" +
        '<div class="row g-3 mb-3">' +
        '<div class="col-sm-6"><div class="mini-stat"><span class="ms-label">Phone</span><span class="ms-value" style="font-size:.95rem">' + SC.escape(u.phone || "—") + "</span></div></div>" +
        '<div class="col-sm-6"><div class="mini-stat"><span class="ms-label">Shop</span><span class="ms-value" style="font-size:.95rem">' +
        (shop ? '<a href="' + detail("admin/shop-details.html", shop.id) + '">' + SC.escape(shop.name) + "</a>" : "Platform") + "</span></div></div>" +
        "</div>" + stats +
        '<div class="divider-label">Recent activity</div>' + logRows,
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Close</button>' +
        (u.id === user.id ? "" : statusToggleButton(u, "user"))
    });
  }

  function toggleShop(shopId) {
    var shop = SC.data.shop(shopId);
    if (!shop) return;
    if (shop.status === "suspended") {
      SC.ui.confirm({
        title: "Reactivate shop",
        icon: "fa-circle-play",
        tone: "brand",
        message: "Reactivate <strong>" + SC.escape(shop.name) + "</strong>? The owner and attendants will regain access to the credit desk.",
        confirmLabel: "Reactivate shop"
      }).then(function (ok) {
        if (!ok) return;
        SC.flows.setShopStatus(shopId, "active").then(function (result) {
          if (!result.ok) { SC.ui.toast("Could not reactivate", result.error, "error"); return; }
          SC.ui.toast("Shop reactivated", shop.name + " is back online.", "success");
          renderPage();
        });
      });
      return;
    }
    SC.ui.modal({
      title: "Suspend shop",
      size: "sm",
      body:
        '<div class="callout warn mb-3">' + app.icon("fa-triangle-exclamation") +
        "<div>Suspending blocks new credit activity and notifies the owner. Existing accounts remain on record.</div></div>" +
        '<label class="form-label" for="suspend-reason">Reason for suspension</label>' +
        '<textarea class="form-control" id="suspend-reason" rows="3" maxlength="180" placeholder="e.g. Pending compliance review"></textarea>',
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Cancel</button>' +
        '<button class="btn btn-danger-soft btn-sm" type="button" id="suspend-confirm">' + app.icon("fa-ban") + "Suspend shop</button>",
      onShown: function (m) {
        m.el.querySelector("#suspend-confirm").addEventListener("click", function (event) {
          var reason = m.el.querySelector("#suspend-reason").value.trim();
          var button = event.currentTarget;
          button.disabled = true;
          SC.flows.setShopStatus(shopId, "suspended", reason || "Suspended by platform administration.").then(function (result) {
            if (!result.ok) {
              SC.ui.toast("Could not suspend", result.error, "error");
              button.disabled = false;
              return;
            }
            m.hide();
            SC.ui.toast("Shop suspended", shop.name + " has been suspended.", "warning");
            renderPage();
          });
        });
      }
    });
  }

  function toggleUser(userId, trigger) {
    var u = SC.data.user(userId);
    if (!u) return;
    var deactivating = u.status === "active";
    SC.ui.confirm({
      title: deactivating ? "Deactivate user" : "Reactivate user",
      icon: deactivating ? "fa-user-slash" : "fa-circle-play",
      tone: deactivating ? "danger" : "brand",
      message: (deactivating ? "Deactivate " : "Reactivate ") + "<strong>" + SC.escape(u.name) + "</strong>? " +
        (deactivating ? "They will be unable to sign in until reactivated." : "They will be able to sign in again."),
      confirmLabel: deactivating ? "Deactivate" : "Reactivate"
    }).then(function (ok) {
      if (!ok) return;
      SC.flows.setUserStatus(userId, deactivating ? "inactive" : "active").then(function (result) {
      if (!result.ok) { SC.ui.toast("Could not update user", result.error, "error"); return; }
      var parentModal = trigger && trigger.closest(".modal");
      var modalInstance = parentModal && window.bootstrap && window.bootstrap.Modal
        ? window.bootstrap.Modal.getInstance(parentModal)
        : null;
      if (modalInstance) modalInstance.hide();
      SC.ui.toast(deactivating ? "User deactivated" : "User reactivated", u.name + " has been updated.", "success");
      renderPage();
      });
    });
  }

  /* -------------------------------------------------------------------- pages */

  function dashboard() {
    var s = SC.data.platformStats();
    var shops = allShops();
    var suspended = shops.filter(function (x) { return x.status !== "active"; });
    var series = monthly(6);
    var top = shopRows().sort(function (a, b) { return b.stats.outstanding - a.stats.outstanding; }).slice(0, 5);
    var overdue = allAccounts().filter(function (a) { return a.status === "overdue" && a.balance > 0; })
      .sort(function (a, b) { return SC.daysOverdue(b.nextDueDate) - SC.daysOverdue(a.nextDueDate); }).slice(0, 5);
    var logs = allLogs().slice(0, 7);
    var hour = new Date().getHours();
    var greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

    var topRows = top.length
      ? top.map(function (r) {
        return '<tr class="row-link" data-href="' + detail("admin/shop-details.html", r.shop.id) + '">' +
          "<td>" + SC.ui.person(r.shop.name, SC.escape(r.shop.category)) + "</td>" +
          '<td class="num"><strong>' + SC.money(r.stats.outstanding) + "</strong></td>" +
          '<td class="num text-faint">' + SC.money(r.stats.collectedMonth) + "</td>" +
          "<td>" + SC.ui.statusBadge(r.shop.status) + "</td></tr>";
      }).join("")
      : app.emptyRow(4, { title: "No shops yet", text: "Registered shops will appear here." });

    var overdueRows = overdue.length
      ? '<div class="risk-watch-feed">' + overdue.map(function (a) {
        var shop = SC.data.shop(a.shopId) || {};
        return '<a class="attention-item danger" href="' + detail("admin/shop-details.html", a.shopId) + '">' +
          '<span class="ai-icon">' + app.icon("fa-triangle-exclamation") + "</span>" +
          '<div class="flex-grow-1"><div class="ai-title">' + SC.escape(SC.data.customer(a.customerId) ? SC.data.customer(a.customerId).name : "Customer") + " · " + SC.money(a.balance) + "</div>" +
          '<div class="ai-sub">' + SC.escape(shop.name || "Shop") + " · " + SC.escape(a.ref) + " · " + SC.daysOverdue(a.nextDueDate) + " days past due</div></div>" +
          '<i class="fa-solid fa-chevron-right text-faint" aria-hidden="true"></i></a>';
      }).join("") + "</div>"
      : SC.ui.empty({ icon: "fa-solid fa-circle-check", title: "Nothing overdue", text: "Every open account on the network is current." });

    var feed = logs.map(function (l) {
      return '<div class="feed-item"><span class="feed-icon">' + app.icon(logIcon(l.type)) + "</span>" +
        '<div class="feed-body"><div class="feed-title">' + SC.escape(l.action) + "</div>" +
        '<div class="feed-meta">' + SC.escape(l.actorName) + " · " + SC.escape(l.detail) + "</div></div>" +
        '<time class="admin-activity-time" datetime="' + SC.escape(l.date) + '">' + SC.escape(SC.timeAgo(l.date)) + "</time></div>";
    }).join("");
    if (!feed) feed = SC.ui.empty({ icon: "fa-regular fa-clock", title: "No activity yet", text: "Platform events will show up here." });

    return app.title(greeting + ", " + SC.escape(user.name.split(" ")[0]), SC.formatDate(new Date(), "long") + " · A live view of shops, credit and collections across ShopCredit.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-admin-action="export-platform">' + app.icon("fa-file-csv") + "Export snapshot</button>" +
        '<a class="btn btn-brand btn-sm" href="' + href("admin/reports.html") + '">' + app.icon("fa-chart-pie") + "Open reports</a>") +
      '<div class="dash-hero">' +
      '<div><div class="dh-kicker">Network snapshot</div>' +
      "<h2>" + SC.money(s.outstanding) + " in credit is working across " + SC.pluralize(s.activeShops, "active shop") + ".</h2>" +
      "<p>" + SC.money(s.collectedMonth) + " collected this month. " + SC.pluralize(s.pendingApplications, "application") + " waiting for merchant decisions and " +
      SC.pluralize(s.overdueAccounts, "overdue account") + " needing attention.</p>" +
      '<div class="dh-actions">' +
      '<a class="btn btn-emerald btn-sm" href="' + href("admin/shops.html") + '">' + app.icon("fa-store") + "Manage shops</a>" +
      '<a class="btn btn-light-brand btn-sm" href="' + href("admin/users.html") + '">' + app.icon("fa-user-group") + "Manage users</a>" +
      "</div></div>" +
      '<div class="dh-side"><div class="hd-label">Collection rate</div><div class="hd-value">' + s.collectionRate + "%</div>" +
      '<div class="hd-sub">' + SC.money(s.collectedTotal) + " collected all time</div></div></div>" +
      app.statGrid([
        { label: "Active shops", value: s.activeShops, icon: "fa-solid fa-store", meta: SC.pluralize(s.suspendedShops, "suspended shop") },
        { label: "Registered users", value: s.users, icon: "fa-solid fa-user-group", tone: "info", meta: s.customers + " customer profiles" },
        { label: "Credit outstanding", value: SC.money(s.outstanding), icon: "fa-solid fa-wallet", tone: "sand", meta: SC.pluralize(s.openAccounts, "open account") },
        { label: "Collected this month", value: SC.money(s.collectedMonth), icon: "fa-solid fa-sack-dollar", tone: "danger", meta: SC.money(s.collectedTotal) + " all time" }
      ]) +
      '<div class="dash-grid mt-3">' +
      '<div class="dash-stack">' +
      app.chartPanel({
        title: "Network flow",
        sub: "Credit issued against repayments collected over the last six months",
        canvas: "chart-adm-flow",
        legend: app.legend([{ label: "Issued", color: SC.charts.palette.gold }, { label: "Collected", color: SC.charts.palette.emerald }])
      }) +
      app.panel({
        title: "Shops by exposure",
        sub: "Where the network's outstanding balance sits.",
        actions: '<a class="btn btn-ghost btn-sm" href="' + href("admin/shops.html") + '">All shops ' + app.icon("fa-arrow-right") + "</a>",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Shop</th><th class="num">Outstanding</th><th class="num">This month</th><th>Status</th></tr></thead><tbody>' + topRows + "</tbody></table></div>"
      }) +
      app.panel({
        title: "Risk watch",
        sub: "The oldest overdue balances on the network.",
        actions: '<a class="btn btn-ghost btn-sm" href="' + href("admin/reports.html") + '">Risk report ' + app.icon("fa-arrow-right") + "</a>",
        flush: true,
        body: overdueRows
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Platform actions",
        sub: "The controls used most often.",
        body:
          '<div class="mini-stat"><span class="ms-label">Pending merchant decisions</span><span class="ms-value">' + s.pendingApplications + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Approved, awaiting issuance</span><span class="ms-value">' + s.approvedApplications + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Suspended shops</span><span class="ms-value">' + s.suspendedShops + "</span></div>" +
          '<div class="d-grid gap-2 mt-3">' +
          '<a class="btn btn-brand btn-sm" href="' + href("admin/shops.html") + '">' + app.icon("fa-store") + "Review shops</a>" +
          '<a class="btn btn-outline-brand btn-sm" href="' + href("admin/users.html") + '">' + app.icon("fa-user-group") + "Review users</a>" +
          '<a class="btn btn-ghost btn-sm" href="' + href("admin/activity-logs.html") + '">' + app.icon("fa-list-check") + "Open audit trail</a>" +
          "</div>"
      }) +
      app.panel({
        title: "Exposure mix",
        sub: "Goods credit and cash loans across all shops",
        body:
          '<div class="chart-wrap chart-sm"><canvas id="chart-adm-mix" role="img" aria-label="Platform exposure by credit type"></canvas></div>' +
          '<div class="d-flex justify-content-between mt-3 small"><span class="text-muted-2">Goods credit</span><strong>' + SC.money(s.goodsExposure) + "</strong></div>" +
          '<div class="d-flex justify-content-between mt-1 small"><span class="text-muted-2">Cash loans</span><strong>' + SC.money(s.cashExposure) + "</strong></div>"
      }) +
      app.panel({
        title: "Recent activity",
        sub: "Every important event is written to the audit trail.",
        actions: '<a class="btn btn-ghost btn-sm" href="' + href("admin/activity-logs.html") + '">View all ' + app.icon("fa-arrow-right") + "</a>",
        flush: true,
        body: '<div class="feed admin-activity-feed">' + feed + "</div>"
      }) +
      "</div></div>";
  }

  function reportsPage() {
    var s = SC.data.platformStats();
    var series = monthly(6);
    var aging = agingBuckets();
    var categories = categoryRows();
    var shops = shopRows().sort(function (a, b) { return b.stats.outstanding - a.stats.outstanding; });
    var issuedTotal = SC.sum(allAccounts(), "principal");

    var categoryTable = categories.length
      ? categories.map(function (c) {
        return "<tr><td>" + SC.escape(c.category) + '</td><td class="num">' + c.shops + '</td><td class="num">' + c.accounts + '</td><td class="num"><strong>' + SC.money(c.outstanding) + '</strong></td><td class="num text-faint">' + SC.money(c.collected) + "</td></tr>";
      }).join("")
      : app.emptyRow(5, { title: "No category data", text: "Shop categories will appear here." });

    return app.title("Platform reports", "Portfolio performance, risk distribution and shop-level comparisons.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-admin-action="export-report">' + app.icon("fa-file-csv") + "Export CSV</button>" +
        '<button class="btn btn-brand btn-sm" type="button" data-admin-action="print-report">' + app.icon("fa-print") + "Print report</button>") +
      app.statGrid([
        { label: "Credit issued all time", value: SC.money(issuedTotal), icon: "fa-solid fa-arrow-up-long", tone: "sand", meta: SC.pluralize(s.accounts, "account") + " created" },
        { label: "Collected all time", value: SC.money(s.collectedTotal), icon: "fa-solid fa-arrow-down-long", meta: SC.pluralize(allReps().length, "payment") + " recorded" },
        { label: "Collection rate", value: s.collectionRate + "%", icon: "fa-solid fa-chart-line", tone: "info", meta: "Collected against total payable" },
        { label: "Overdue balance", value: SC.money(SC.sum(allAccounts().filter(function (a) { return a.status === "overdue"; }), "balance")), icon: "fa-solid fa-triangle-exclamation", tone: "danger", meta: SC.pluralize(s.overdueAccounts, "account") + " past due" }
      ]) +
      '<div class="grid-cards mt-3">' +
      app.chartPanel({
        title: "Issuance and collections",
        sub: "Monthly totals across every shop",
        canvas: "chart-adm-report-bars",
        legend: app.legend([{ label: "Issued", color: SC.charts.palette.gold }, { label: "Collected", color: SC.charts.palette.emerald }])
      }) +
      app.chartPanel({
        title: "Aging of open balances",
        sub: "How overdue the network's book is",
        canvas: "chart-adm-report-aging",
        legend: app.legend(aging.map(function (b) { return { label: b.label, color: agingColor(b.cls) }; }))
      }) +
      "</div>" +
      '<div class="mt-3">' + app.tablePanel({
        id: "adm-report-shops",
        title: "Shop performance",
        sub: "Compare credit exposure, collections and overdue balances across the network.",
        searchPlaceholder: "Search shop, owner or category…",
        filters: [
          {
            id: "status",
            label: "Status",
            value: "all",
            options: [
              { value: "all", label: "All statuses" },
              { value: "active", label: "Active" },
              { value: "pending", label: "Pending" },
              { value: "suspended", label: "Suspended" }
            ],
            match: function (r, v) { return v === "all" || r.shop.status === v; }
          },
          {
            id: "category",
            label: "Category",
            value: "all",
            options: [{ value: "all", label: "All categories" }].concat(
              categories.map(function (c) { return { value: c.category, label: c.category }; })
            ),
            match: function (r, v) { return v === "all" || r.shop.category === v; }
          }
        ],
        perPage: 10,
        columns: [
          { label: "Shop" },
          { label: "Category" },
          { label: "Accounts", className: "num" },
          { label: "Outstanding", className: "num" },
          { label: "Collected", className: "num" },
          { label: "Overdue", className: "num" },
          { label: "Rate", className: "num" }
        ],
        rows: shops,
        searchText: function (r) { return [r.shop.name, r.owner.name, r.shop.category, r.shop.city, r.shop.status].join(" "); },
        renderRow: function (r) {
          return '<tr class="row-link" data-href="' + detail("admin/shop-details.html", r.shop.id) + '">' +
            "<td>" + SC.ui.person(r.shop.name, SC.escape(r.owner.name || "No owner")) + "</td>" +
            '<td class="cell-sub">' + SC.escape(r.shop.category) + "</td>" +
            '<td class="num">' + r.stats.accounts + "</td>" +
            '<td class="num"><strong>' + SC.money(r.stats.outstanding) + "</strong></td>" +
            '<td class="num text-faint">' + SC.money(r.stats.collectedTotal) + "</td>" +
            '<td class="num">' + (r.stats.overdueAmount ? '<span class="text-danger">' + SC.money(r.stats.overdueAmount) + "</span>" : '<span class="text-faint">—</span>') + "</td>" +
            '<td class="num">' + r.stats.collectionRate + "%</td></tr>";
        },
        rowHref: true,
        empty: { icon: "fa-solid fa-store", title: "No shops match", text: "Try another search, status or category." }
      }) + "</div>" +
      '<div class="mt-3">' + app.panel({
        title: "Category breakdown",
        sub: "Exposure and collections grouped by shop category.",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Category</th><th class="num">Shops</th><th class="num">Accounts</th><th class="num">Outstanding</th><th class="num">Collected</th></tr></thead><tbody>' + categoryTable + "</tbody></table></div>"
      }) + "</div>";
  }

  function shopsPage() {
    var shops = allShops();
    var s = SC.data.platformStats();
    var categories = Object.keys(shops.reduce(function (a, x) { a[x.category] = true; return a; }, {})).sort();
    return app.title("Shops", "Every merchant on the network, with exposure and account status in one place.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-admin-action="export-shops">' + app.icon("fa-file-csv") + "Export</button>") +
      app.statGrid([
        { label: "Shops", value: shops.length, icon: "fa-solid fa-store" },
        { label: "Active", value: s.activeShops, icon: "fa-solid fa-circle-check", tone: "info" },
        { label: "Awaiting approval", value: s.pendingShops, icon: "fa-solid fa-hourglass-half", tone: "sand" },
        { label: "Suspended", value: s.suspendedShops, icon: "fa-solid fa-ban", tone: "danger" },
        { label: "Network outstanding", value: SC.money(s.outstanding), icon: "fa-solid fa-wallet", tone: "sand" }
      ]) +
      '<div class="mt-3">' + app.tablePanel({
        id: "adm-shops",
        title: "Shop directory",
        sub: "Open a shop to review its owner, terms, accounts and activity.",
        searchPlaceholder: "Search shop, owner, city or category…",
        filters: [
          {
            id: "status",
            label: "Status",
            value: "all",
            key: "status",
            options: [
              { value: "all", label: "All statuses" },
              { value: "active", label: "Active" },
              { value: "pending", label: "Pending" },
              { value: "suspended", label: "Suspended" }
            ]
          },
          {
            id: "category",
            label: "Category",
            value: "all",
            key: "category",
            options: [{ value: "all", label: "All categories" }].concat(categories.map(function (c) { return { value: c, label: c }; }))
          }
        ],
        perPage: 10,
        columns: [
          { label: "Shop" },
          { label: "Owner" },
          { label: "Category" },
          { label: "Customers", className: "num" },
          { label: "Outstanding", className: "num" },
          { label: "Status" },
          { label: "", className: "num" }
        ],
        rows: shops,
        searchText: function (shop) {
          return [shop.name, shop.category, shop.city, shop.email, ownerOf(shop).name].join(" ");
        },
        renderRow: function (shop) {
          var stats = SC.data.shopStats(shop.id);
          var owner = ownerOf(shop);
          return '<tr class="row-link" data-href="' + detail("admin/shop-details.html", shop.id) + '">' +
            "<td>" + SC.ui.person(shop.name, SC.escape(shop.city + " · " + shop.category)) + "</td>" +
            "<td>" + SC.ui.person(owner.name || "No owner", SC.escape(owner.email || "")) + "</td>" +
            '<td class="cell-sub">' + SC.escape(shop.category) + "</td>" +
            '<td class="num">' + stats.customers + "</td>" +
            '<td class="num"><strong>' + SC.money(stats.outstanding) + "</strong></td>" +
            "<td>" + SC.ui.statusBadge(shop.status) + "</td>" +
            '<td class="num"><span class="table-actions">' +
            '<a class="btn btn-ghost btn-sm btn-icon-only" href="' + detail("admin/shop-details.html", shop.id) + '" aria-label="Open shop" title="Open shop"><i class="fa-solid fa-eye"></i></a>' +
            statusToggleButton(shop, "shop") +
            "</span></td></tr>";
        },
        rowHref: true,
        empty: { icon: "fa-solid fa-store", title: "No shops match", text: "Try another search, status or category." }
      }) + "</div>" +
      '<div class="callout info mt-3">' + app.icon("fa-shield-halved") +
      "<div><strong>Platform authority:</strong> suspending a shop stops new credit activity and notifies the owner, but keeps every account, repayment and receipt on record for audit.</div></div>";
  }

  function usersPage() {
    var users = allUsers();
    var counts = users.reduce(function (a, u) { a[u.role] = (a[u.role] || 0) + 1; return a; }, {});
    var inactive = users.filter(function (u) { return u.status === "inactive"; }).length;
    return app.title("Users", "Owners, attendants, customers and administrators with access to ShopCredit.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-admin-action="export-users">' + app.icon("fa-file-csv") + "Export</button>") +
      app.statGrid([
        { label: "Total accounts", value: users.length, icon: "fa-solid fa-user-group" },
        { label: "Merchants", value: counts.shop || 0, icon: "fa-solid fa-store", tone: "info" },
        { label: "Attendants", value: counts.attendant || 0, icon: "fa-solid fa-id-badge", tone: "sand" },
        { label: "Inactive", value: inactive, icon: "fa-solid fa-user-slash", tone: "danger" }
      ]) +
      '<div class="mt-3">' + app.tablePanel({
        id: "adm-users",
        title: "User directory",
        sub: "Deactivating an account blocks sign-in without deleting its history.",
        searchPlaceholder: "Search name, email, phone or shop…",
        filters: [
          {
            id: "role",
            label: "Role",
            value: "all",
            key: "role",
            options: [
              { value: "all", label: "All roles" },
              { value: "shop", label: "Merchants" },
              { value: "attendant", label: "Attendants" },
              { value: "customer", label: "Customers" },
              { value: "admin", label: "Administrators" }
            ]
          },
          {
            id: "status",
            label: "Status",
            value: "all",
            key: "status",
            options: [
              { value: "all", label: "All statuses" },
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" }
            ]
          }
        ],
        perPage: 12,
        columns: [
          { label: "User" },
          { label: "Role" },
          { label: "Shop" },
          { label: "Phone" },
          { label: "Last active", className: "num" },
          { label: "Status" },
          { label: "", className: "num" }
        ],
        rows: users,
        searchText: function (u) { return [u.name, u.email, u.phone, u.role, shopName(u.shopId)].join(" "); },
        renderRow: function (u) {
          return "<tr>" +
            "<td>" + SC.ui.person(u.name, SC.escape(u.email)) + "</td>" +
            "<td>" + roleChip(u.role) + "</td>" +
            '<td class="cell-sub">' + SC.escape(u.shopId ? shopName(u.shopId) : "Platform") + "</td>" +
            '<td class="cell-sub">' + SC.escape(u.phone || "—") + "</td>" +
            '<td class="num text-faint">' + SC.formatDate(u.lastActive) + "</td>" +
            "<td>" + SC.ui.statusBadge(u.status) + "</td>" +
            '<td class="num"><span class="table-actions">' +
            '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-admin-action="view-user" data-id="' + u.id + '" aria-label="View user" title="View user"><i class="fa-solid fa-eye"></i></button>' +
            (u.id === user.id ? "" : statusToggleButton(u, "user")) +
            "</span></td></tr>";
        },
        empty: { icon: "fa-solid fa-user-group", title: "No users match", text: "Try another search, role or status." }
      }) + "</div>";
  }

  function logsPage() {
    var logs = allLogs();
    var today = logs.filter(function (l) { return isToday(l.date); }).length;
    var shops = allShops();
    var types = Object.keys(logs.reduce(function (a, l) { a[l.type || "system"] = true; return a; }, {})).sort();
    var typeLabels = { application: "Applications", account: "Accounts", repayment: "Repayments", customer: "Customers", user: "Users", shop: "Shops", system: "System" };

    return app.title("Activity logs", "A permanent audit trail of decisions, issuances, payments and account changes.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-admin-action="export-logs">' + app.icon("fa-file-csv") + "Export</button>") +
      app.statGrid([
        { label: "Total events", value: logs.length, icon: "fa-solid fa-list-check" },
        { label: "Today", value: today, icon: "fa-solid fa-calendar-day", tone: "info" },
        { label: "Shops covered", value: shops.filter(function (s) { return logs.some(function (l) { return l.shopId === s.id; }); }).length, icon: "fa-solid fa-store", tone: "sand" },
        { label: "Event types", value: types.length, icon: "fa-solid fa-tags" }
      ]) +
      '<div class="mt-3">' + app.tablePanel({
        id: "adm-logs",
        title: "Audit trail",
        sub: "Newest events first. Every record carries the actor and the affected shop.",
        searchPlaceholder: "Search action, actor, detail or shop…",
        filters: [
          {
            id: "type",
            label: "Type",
            value: "all",
            key: "type",
            options: [{ value: "all", label: "All types" }].concat(types.map(function (t) { return { value: t, label: typeLabels[t] || t }; }))
          },
          {
            id: "shop",
            label: "Shop",
            value: "all",
            options: [{ value: "all", label: "All shops" }].concat(shops.map(function (s) { return { value: s.id, label: s.name }; })),
            match: function (l, value) { return value === "all" || l.shopId === value; }
          }
        ],
        perPage: 12,
        columns: [
          { label: "When", className: "num" },
          { label: "Actor" },
          { label: "Action" },
          { label: "Type" },
          { label: "Shop" },
          { label: "Detail" }
        ],
        rows: logs,
        searchText: function (l) { return [l.action, l.actorName, l.detail, l.type, shopName(l.shopId)].join(" "); },
        renderRow: function (l) {
          return "<tr>" +
            '<td class="num text-faint">' + SC.formatDateTime(l.date) + "</td>" +
            "<td>" + SC.ui.person(l.actorName || "System", SC.escape(roleLabel(l.actorRole || "system"))) + "</td>" +
            "<td>" + SC.escape(l.action) + "</td>" +
            "<td>" + roleChip(l.type === "repayment" ? "customer" : l.type === "shop" ? "shop" : l.type === "user" ? "attendant" : "admin") + "</td>" +
            '<td class="cell-sub">' + SC.escape(l.shopId ? shopName(l.shopId) : "Platform") + "</td>" +
            '<td class="cell-sub" style="max-width:260px">' + SC.escape(l.detail || "—") + "</td></tr>";
        },
        empty: { icon: "fa-solid fa-list-check", title: "No events match", text: "Try another search, type or shop." }
      }) + "</div>";
  }

  function settingsPage() {
    var settings = SC.store.data.settings || {};
    var p = Object.assign({
      name: "ShopCredit",
      supportEmail: "support@shopcredit.co.tz",
      supportPhone: "+255 715 010 000",
      defaultRate: 12,
      maxCreditLimit: 8000,
      currency: "TZS",
      timezone: "Africa/Dar_es_Salaam",
      allowRegistrations: true,
      requireShopApproval: true,
      maintenanceMode: false
    }, settings.platform || {});

    return app.title("System settings", "Platform defaults, registration policy and data tools.",
        '<button class="btn btn-brand btn-sm" type="button" data-admin-action="save-settings">' + app.icon("fa-check") + "Save changes</button>") +
      '<div class="detail-grid">' +
      '<div class="dash-stack">' +
      app.panel({
        title: "Platform identity",
        sub: "Shown in support messages and the sign-in experience.",
        body: '<div class="row g-3">' +
          '<div class="col-sm-6"><label class="form-label" for="adm-set-name">Platform name</label><input class="form-control" id="adm-set-name" type="text" value="' + SC.escape(p.name) + '"></div>' +
          '<div class="col-sm-6"><label class="form-label" for="adm-set-email">Support email</label><input class="form-control" id="adm-set-email" type="email" value="' + SC.escape(p.supportEmail) + '"></div>' +
          '<div class="col-sm-6"><label class="form-label" for="adm-set-phone">Support phone</label><input class="form-control" id="adm-set-phone" type="tel" value="' + SC.escape(p.supportPhone) + '"></div>' +
          "</div>"
      }) +
      app.panel({
        title: "Credit policy",
        sub: "Defaults applied to new merchant accounts. Shops can tighten them but not exceed the platform ceiling.",
        body: '<div class="row g-3">' +
          '<div class="col-sm-6"><label class="form-label" for="adm-set-rate">Default interest rate (% p.a.)</label><input class="form-control" id="adm-set-rate" type="number" min="0" max="40" step="0.5" value="' + p.defaultRate + '"></div>' +
          '<div class="col-sm-6"><label class="form-label" for="adm-set-max">Maximum credit limit</label><div class="input-affix"><span class="input-prefix">' + SC.currencyLabel() + '</span><input class="form-control" id="adm-set-max" type="number" min="0" step="500" value="' + p.maxCreditLimit + '"></div></div>' +
          '<div class="col-sm-6"><label class="form-label" for="adm-set-timezone">Reporting timezone</label><select class="form-select" id="adm-set-timezone">' +
            ["Africa/Dar_es_Salaam", "Africa/Nairobi", "Europe/London", "Asia/Dubai", "UTC"].map(function (tz) {
              return '<option value="' + tz + '"' + (p.timezone === tz ? " selected" : "") + ">" + tz.replace(/_/g, " ") + "</option>";
            }).join("") + "</select></div>" +
          "</div>"
      }) +
      app.panel({
        title: "Access policy",
        body:
          settingRow("adm-set-registrations", "Allow new registrations", "Let new shops and customers create accounts from the public site.", p.allowRegistrations) +
          settingRow("adm-set-approval", "Require shop approval", "New merchant accounts stay pending until an administrator reviews them.", p.requireShopApproval) +
          settingRow("adm-set-maintenance", "Maintenance mode", "Block sign-ins for merchants, attendants and customers. Administrators keep access.", p.maintenanceMode)
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Workspace",
        body: '<div class="mini-stat"><span class="ms-label">Environment</span><span class="ms-value">Production</span></div>' +
          '<div class="mini-stat"><span class="ms-label">Data storage</span><span class="ms-value">Encrypted</span></div>' +
          '<div class="mini-stat"><span class="ms-label">Records</span><span class="ms-value">' + (allShops().length + allUsers().length + allAccounts().length + allReps().length + allApps().length) + "</span></div>" +
          '<div class="mini-note mt-3">' + app.icon("fa-circle-info") + "Every change is saved automatically and survives a refresh.</div>"
      }) +
      app.panel({
        title: "Data tools",
        sub: "Export the dataset for inspection or backup.",
        body:
          '<div class="d-grid gap-2">' +
          '<button class="btn btn-outline-brand btn-sm" type="button" data-admin-action="download-json">' + app.icon("fa-file-code") + "Download JSON snapshot</button>" +
          '<button class="btn btn-outline-brand btn-sm" type="button" data-admin-action="export-logs">' + app.icon("fa-file-csv") + "Export audit trail</button>" +
          "</div>"
      }) +
      app.panel({
        title: "Danger zone",
        sub: "Server data is maintained through the backend.",
        body: '<div class="callout warn mb-3">' + app.icon("fa-triangle-exclamation") +
          "<div>There is no platform-wide reset endpoint. No local reset is available for backend-owned records.</div></div>"
      }) +
      "</div></div>";
  }

  function settingRow(id, title, sub, checked) {
    return (
      '<div class="setting-row d-flex align-items-start justify-content-between gap-3">' +
      '<div><div class="sr-title">' + SC.escape(title) + '</div><div class="sr-sub">' + SC.escape(sub) + "</div></div>" +
      '<div class="form-check form-switch mb-0"><input class="form-check-input" type="checkbox" id="' + id + '"' + (checked ? " checked" : "") + "></div></div>"
    );
  }

  function shopDetails() {
    var id = app.param("id");
    var shop = SC.data.shop(id);
    if (!shop) {
      return emptyPage("Shop not found", "This shop may have been removed from the platform.", "fa-solid fa-store-slash",
        '<a class="btn btn-brand btn-sm" href="' + href("admin/shops.html") + '">Back to shops</a>');
    }
    var stats = SC.data.shopStats(shop.id);
    var owner = ownerOf(shop);
    var team = usersForShop(shop.id);
    var accounts = SC.data.accountsForShop(shop.id);
    var applications = SC.data.appsForShop(shop.id).slice(0, 7);
    var repayments = SC.data.repaymentsForShop(shop.id).slice(0, 7);
    var logs = SC.data.shopLogs(shop.id).slice(0, 8);

    var accountRows = accounts.length
      ? accounts.slice(0, 8).map(function (a) {
        return "<tr><td>" + SC.escape(a.ref) + "</td><td>" + SC.ui.typeBadge(a.type) + "</td>" +
          '<td class="num">' + SC.money(a.principal) + '</td><td class="num"><strong>' + SC.money(a.balance) + "</strong></td><td>" + SC.ui.statusBadge(a.status) + "</td></tr>";
      }).join("")
      : app.emptyRow(5, { title: "No credit accounts", text: "Issued applications will appear here." });

    var appRows = applications.length
      ? applications.map(function (a) {
        return "<tr><td>" + SC.escape(a.ref) + "</td><td>" + SC.escape((SC.data.customer(a.customerId) || {}).name || "Customer") + "</td>" +
          "<td>" + SC.ui.typeBadge(a.type) + '</td><td class="num">' + SC.money(a.amount) + "</td><td>" + SC.ui.statusBadge(a.status) + "</td></tr>";
      }).join("")
      : app.emptyRow(5, { title: "No applications", text: "Customer requests will appear here." });

    var repRows = repayments.length
      ? repayments.map(function (r) {
        return "<tr><td>" + SC.escape(r.ref) + "</td><td>" + SC.escape((SC.data.customer(r.customerId) || {}).name || "Customer") + "</td>" +
          '<td class="num">' + SC.money(r.amount) + "</td><td>" + SC.ui.methodBadge(r.method) + '</td><td class="num text-faint">' + SC.formatDate(r.date) + "</td></tr>";
      }).join("")
      : app.emptyRow(5, { title: "No payments", text: "Repayments recorded at this shop will appear here." });

    var teamRows = team.length
      ? team.map(function (u) {
        return '<div class="feed-item"><span class="feed-icon">' + app.icon(u.role === "shop" ? "fa-store" : "fa-id-badge") + "</span>" +
          '<div class="feed-body"><div class="feed-title">' + SC.escape(u.name) + "</div>" +
          '<div class="feed-meta">' + SC.escape(roleLabel(u.role)) + " · " + SC.escape(u.email) + " · " + SC.ui.statusBadge(u.status) + "</div></div>" +
          '<button class="btn btn-ghost btn-sm btn-icon-only" type="button" data-admin-action="view-user" data-id="' + u.id + '" aria-label="View user"><i class="fa-solid fa-eye"></i></button></div>';
      }).join("")
      : SC.ui.empty({ icon: "fa-solid fa-user-group", title: "No team accounts", text: "The owner has not invited attendants yet." });

    var feed = logs.map(function (l) {
      return '<div class="feed-item"><span class="feed-icon">' + app.icon(logIcon(l.type)) + "</span>" +
        '<div class="feed-body"><div class="feed-title">' + SC.escape(l.action) + "</div>" +
        '<div class="feed-meta">' + SC.escape(l.actorName) + "</div></div>" +
        '<time class="admin-activity-time" datetime="' + SC.escape(l.date) + '">' + SC.escape(SC.timeAgo(l.date)) + "</time></div>";
    }).join("");
    if (!feed) feed = SC.ui.empty({ icon: "fa-regular fa-clock", title: "No activity", text: "Shop events will appear here." });

    return app.title("Shop details", "A complete platform view of this merchant.",
        '<a class="btn btn-outline-brand btn-sm" href="' + href("admin/shops.html") + '">' + app.icon("fa-arrow-left") + "All shops</a>" +
        statusToggleButton(shop, "shop")) +
      app.entityHero({
        name: shop.name,
        sub: SC.escape(shop.category) + " · " + SC.escape(shop.city) + " · Joined " + SC.formatDate(shop.joinedAt, "month"),
        meta: '<div class="d-flex gap-2 flex-wrap align-items-center">' + SC.ui.statusBadge(shop.status) +
          '<span class="chip">' + app.icon("fa-star") + shop.rating + " (" + shop.reviews + " reviews)</span>" +
          '<span class="chip">' + app.icon("fa-location-dot") + SC.escape(shop.address) + "</span>" +
          '<span class="chip">' + app.icon("fa-envelope") + SC.escape(shop.email) + "</span></div>",
        actions: '<a class="btn btn-outline-brand btn-sm" href="mailto:' + SC.escape(shop.email) + '">' + app.icon("fa-paper-plane") + "Contact owner</a>"
      }) +
      app.statGrid([
        { label: "Outstanding", value: SC.money(stats.outstanding), icon: "fa-solid fa-wallet", tone: "sand", meta: SC.pluralize(stats.openAccounts, "open account") },
        { label: "Collected all time", value: SC.money(stats.collectedTotal), icon: "fa-solid fa-sack-dollar", meta: SC.money(stats.collectedMonth) + " this month" },
        { label: "Customers", value: stats.customers, icon: "fa-solid fa-users", tone: "info", meta: SC.pluralize(stats.accounts, "account") + " created" },
        { label: "Overdue", value: SC.money(stats.overdueAmount), icon: "fa-solid fa-triangle-exclamation", tone: "danger", meta: SC.pluralize(stats.overdueAccounts, "account") + " past due" }
      ]) +
      '<div class="detail-grid mt-3">' +
      '<div class="dash-stack">' +
      app.panel({
        title: "Merchant profile",
        body: app.detailRows([
          { label: "Owner", value: SC.escape(owner.name || "—") },
          { label: "Owner email", value: SC.escape(owner.email || shop.email) },
          { label: "Phone", value: SC.escape(shop.phone) },
          { label: "Address", value: SC.escape(shop.address + ", " + shop.city) },
          { label: "Joined", value: SC.formatDate(shop.joinedAt, "long") },
          { label: "Status", value: SC.ui.statusBadge(shop.status) }
        ])
      }) +
      app.panel({
        title: "Credit terms",
        sub: "The shop's published terms at a glance.",
        body: '<div class="row g-3">' +
          '<div class="col-6"><div class="mini-stat"><span class="ms-label">Interest rate</span><span class="ms-value">' + shop.terms.rate + "% p.a.</span></div></div>" +
          '<div class="col-6"><div class="mini-stat"><span class="ms-label">Maximum limit</span><span class="ms-value">' + SC.money(shop.terms.maxLimit) + "</span></div></div>" +
          '<div class="col-6"><div class="mini-stat"><span class="ms-label">Minimum term</span><span class="ms-value">' + SC.pluralize(shop.terms.minTerm, "month") + "</span></div></div>" +
          '<div class="col-6"><div class="mini-stat"><span class="ms-label">Maximum term</span><span class="ms-value">' + SC.pluralize(shop.terms.maxTerm, "month") + "</span></div></div>" +
          "</div>"
      }) +
      app.panel({
        title: "Recent credit accounts",
        sub: "The newest facilities issued by this shop.",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Account</th><th>Type</th><th class="num">Principal</th><th class="num">Balance</th><th>Status</th></tr></thead><tbody>' + accountRows + "</tbody></table></div>"
      }) +
      app.panel({
        title: "Recent applications",
        sub: "Decisions taken by the merchant.",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Reference</th><th>Customer</th><th>Type</th><th class="num">Amount</th><th>Status</th></tr></thead><tbody>' + appRows + "</tbody></table></div>"
      }) +
      "</div>" +
      '<div class="dash-stack">' +
      app.panel({
        title: "Owner and team",
        sub: "Everyone with access to this shop's credit desk.",
        flush: true,
        body: '<div class="feed">' + teamRows + "</div>"
      }) +
      app.panel({
        title: "Performance",
        body: '<div class="mini-stat"><span class="ms-label">Collection rate</span><span class="ms-value">' + stats.collectionRate + "%</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Average account</span><span class="ms-value">' + SC.money(stats.avgLoan) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Goods exposure</span><span class="ms-value">' + SC.money(stats.goodsExposure) + "</span></div>" +
          '<div class="mini-stat"><span class="ms-label">Cash exposure</span><span class="ms-value">' + SC.money(stats.cashExposure) + "</span></div>"
      }) +
      app.panel({
        title: "Recent repayments",
        flush: true,
        body: '<div class="table-shell"><table class="data-table"><thead><tr><th>Payment</th><th>Customer</th><th class="num">Amount</th><th>Method</th><th class="num">Date</th></tr></thead><tbody>' + repRows + "</tbody></table></div>"
      }) +
      app.panel({
        title: "Shop activity",
        sub: "The latest audit entries for this merchant.",
        flush: true,
        body: '<div class="feed admin-activity-feed">' + feed + "</div>"
      }) +
      "</div></div>";
  }

  /* ----------------------------------------------------------------- actions */

  function suspendReasonPrompt(shop, status) {
    return { shop: shop, status: status };
  }

  function exportShops() {
    var rows = shopRows().map(function (r) {
      return [
        r.shop.id, r.shop.name, r.shop.category, r.owner.name || "", r.owner.email || "", r.owner.phone || "",
        r.shop.phone, r.shop.email, r.shop.address, r.shop.city, r.shop.description, r.shop.rating, r.shop.reviews,
        r.shop.status, SC.iso(r.shop.joinedAt), r.shop.terms.rate, r.shop.terms.maxLimit,
        r.shop.terms.minTerm, r.shop.terms.maxTerm, r.stats.customers, r.stats.accounts,
        r.stats.outstanding, r.stats.collectedTotal
      ];
    });
    SC.ui.exportCSV("shops-" + SC.iso(new Date()) + ".csv",
      ["Shop ID", "Shop", "Category", "Owner", "Owner email", "Owner phone", "Shop phone", "Shop email", "Address", "City", "Description", "Rating", "Reviews", "Status", "Joined", "Interest rate", "Maximum credit limit (TZS)", "Minimum term months", "Maximum term months", "Customers", "Accounts", "Outstanding (TZS)", "Collected all time (TZS)"], rows);
  }

  function exportUsers() {
    var rows = allUsers().map(function (u) {
      return [u.id, u.name, u.email, u.phone, roleLabel(u.role), u.shopId || "", u.customerId || "", u.shopId ? shopName(u.shopId) : "Platform", u.status, u.joinedAt ? SC.iso(u.joinedAt) : "", u.lastActive ? SC.iso(u.lastActive) : ""];
    });
    SC.ui.exportCSV("users-" + SC.iso(new Date()) + ".csv",
      ["User ID", "Name", "Email", "Phone", "Role", "Shop ID", "Customer ID", "Shop", "Status", "Joined", "Last active"], rows);
  }

  function exportLogs() {
    var rows = allLogs().map(function (l) {
      return [SC.iso(l.date), l.actorName, roleLabel(l.actorRole), l.action, l.type, l.shopId ? shopName(l.shopId) : "Platform", l.detail];
    });
    SC.ui.exportCSV("activity-logs-" + SC.iso(new Date()) + ".csv",
      ["Date", "Actor", "Actor role", "Action", "Type", "Shop", "Detail"], rows);
  }

  function exportReport() {
    var series = monthly(6);
    var rows = series.map(function (m) { return [m.label + " " + m.year, m.applications, m.issued, m.collected]; });
    SC.ui.exportCSV("platform-report-" + SC.iso(new Date()) + ".csv",
      ["Month", "Applications", "Credit issued (TZS)", "Collected (TZS)"], rows);
  }

  function exportPlatform() {
    var s = SC.data.platformStats();
    SC.ui.exportCSV("platform-snapshot-" + SC.iso(new Date()) + ".csv",
      ["Metric", "Value"],
      [
        ["Active shops", s.activeShops],
        ["Suspended shops", s.suspendedShops],
        ["Registered users", s.users],
        ["Customer profiles", s.customers],
        ["Credit accounts", s.accounts],
        ["Open accounts", s.openAccounts],
        ["Overdue accounts", s.overdueAccounts],
        ["Outstanding (TZS)", s.outstanding],
        ["Collected this month (TZS)", s.collectedMonth],
        ["Collected all time (TZS)", s.collectedTotal],
        ["Collection rate", s.collectionRate + "%"],
        ["Goods exposure (TZS)", s.goodsExposure],
        ["Cash exposure (TZS)", s.cashExposure]
      ]);
  }

  function printReport() {
    var s = SC.data.platformStats();
    var series = monthly(6);
    var shops = shopRows().sort(function (a, b) { return b.stats.outstanding - a.stats.outstanding; });
    var node = document.createElement("div");
    node.className = "report-sheet";
    node.innerHTML =
      '<div class="report-sheet-head"><div><div class="text-micro text-uppercase text-faint" style="letter-spacing:.14em">ShopCredit platform report</div>' +
      "<h2>Network performance</h2>" +
      '<div class="text-small text-muted-2">Generated ' + SC.formatDate(new Date(), "long") + " by " + SC.escape(user.name) + "</div></div>" +
      '<div class="rsh-meta">Currency: ' + SC.currency() + "<br>" + SC.pluralize(s.activeShops, "active shop") + "</div></div>" +
      '<div class="pay-summary mb-3">' +
      '<div class="ps-row"><span>Credit outstanding</span><strong>' + SC.money(s.outstanding) + "</strong></div>" +
      '<div class="ps-row"><span>Collected all time</span><strong>' + SC.money(s.collectedTotal) + "</strong></div>" +
      '<div class="ps-row"><span>Overdue balance</span><strong>' + SC.money(SC.sum(allAccounts().filter(function (a) { return a.status === "overdue"; }), "balance")) + "</strong></div>" +
      '<div class="ps-row total"><span>Collection rate</span><strong>' + s.collectionRate + "%</strong></div></div>" +
      '<div class="divider-label">Monthly flow</div>' +
      '<div class="table-shell mb-3"><table class="data-table"><thead><tr><th>Month</th><th class="num">Applications</th><th class="num">Issued</th><th class="num">Collected</th></tr></thead><tbody>' +
      series.map(function (m) {
        return "<tr><td>" + m.label + " " + m.year + '</td><td class="num">' + m.applications + '</td><td class="num">' + SC.money(m.issued) + '</td><td class="num">' + SC.money(m.collected) + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      '<div class="divider-label">Shop performance</div>' +
      '<div class="table-shell"><table class="data-table"><thead><tr><th>Shop</th><th>Owner</th><th class="num">Accounts</th><th class="num">Outstanding</th><th class="num">Collected</th><th class="num">Rate</th></tr></thead><tbody>' +
      shops.map(function (r) {
        return "<tr><td>" + SC.escape(r.shop.name) + "</td><td>" + SC.escape(r.owner.name || "—") + '</td><td class="num">' + r.stats.accounts + '</td><td class="num">' + SC.money(r.stats.outstanding) + '</td><td class="num">' + SC.money(r.stats.collectedTotal) + '</td><td class="num">' + r.stats.collectionRate + "%</td></tr>";
      }).join("") + "</tbody></table></div>";
    SC.ui.printNode(node);
  }

  function downloadJSON() {
    var blob = new Blob([SC.store.exportJSON()], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "shopcredit-snapshot-" + SC.iso(new Date()) + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 500);
    SC.ui.toast("Snapshot ready",
      "Exported the records loaded in this session. This is a data snapshot, not a database backup - run scripts/backup.sh for that.", "success");
  }

  function saveSettings() {
    var existing = ((SC.store.data.settings || {}).platform) || {};
    var payload = {
      name: document.getElementById("adm-set-name").value.trim(),
      supportEmail: document.getElementById("adm-set-email").value.trim(),
      supportPhone: document.getElementById("adm-set-phone").value.trim(),
      defaultRate: Number(document.getElementById("adm-set-rate").value),
      maxCreditLimit: Number(document.getElementById("adm-set-max").value),
      currency: existing.currency || "TZS",
      timezone: document.getElementById("adm-set-timezone").value,
      allowRegistrations: document.getElementById("adm-set-registrations").checked,
      requireShopApproval: document.getElementById("adm-set-approval").checked,
      maintenanceMode: document.getElementById("adm-set-maintenance").checked
    };
    if (!payload.name || !payload.supportEmail || !payload.supportPhone) {
      SC.ui.toast("Missing details", "Platform name, support email and phone are required.", "error");
      return;
    }
    if (!isFinite(payload.defaultRate) || payload.defaultRate < 0 || !isFinite(payload.maxCreditLimit) || payload.maxCreditLimit < 0) {
      SC.ui.toast("Check the credit policy", "Enter a valid default rate and maximum credit limit.", "error");
      return;
    }
    SC.api.request("/admin/settings", { method: "PATCH", body: payload }).then(function (result) {
      SC.store.data.settings = SC.store.data.settings || {};
      SC.store.data.settings.platform = result.settings;
      SC.store.save();
      SC.ui.toast("Settings saved", "Platform defaults are now in effect.", "success");
      renderPage();
    }).catch(function (error) {
      SC.ui.toast("Could not save settings", error.message, "error");
    });
  }

  var actionMap = {
    "view-user": viewUser,
    "toggle-shop": toggleShop,
    "approve-shop": approveShop,
    "toggle-user": toggleUser,
    "export-shops": exportShops,
    "export-users": exportUsers,
    "export-logs": exportLogs,
    "export-report": exportReport,
    "export-platform": exportPlatform,
    "print-report": printReport,
    "download-json": downloadJSON,
    "save-settings": saveSettings,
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
    }
  };

  /* ------------------------------------------------------------------ routes */

  var routes = {
    dashboard: dashboard,
    reports: reportsPage,
    shops: shopsPage,
    users: usersPage,
    "activity-logs": logsPage,
    logs: logsPage,
    settings: settingsPage,
    profile: function () {
      return app.title("My profile", "Manage your administrator account and notification preference.") +
        app.accountSettingsPanel(user);
    },
    notifications: function () { return app.notificationsPage(user, "admin-action"); },
    "shop-details": shopDetails
  };

  function renderCharts() {
    if (page === "dashboard") {
      var series = monthly(6);
      SC.charts.area("chart-adm-flow", series.map(function (m) { return m.label; }), [
        { label: "Issued", data: series.map(function (m) { return m.issued; }), borderColor: SC.charts.palette.gold, backgroundColor: SC.charts.palette.goldSoft },
        { label: "Collected", data: series.map(function (m) { return m.collected; }), borderColor: SC.charts.palette.emerald, backgroundColor: SC.charts.palette.emeraldSoft }
      ]);
      var s = SC.data.platformStats();
      SC.charts.doughnut("chart-adm-mix", ["Goods credit", "Cash loans"], [s.goodsExposure, s.cashExposure], [SC.charts.palette.gold, SC.charts.palette.info]);
    }
    if (page === "reports") {
      var data = monthly(6);
      SC.charts.bar("chart-adm-report-bars", data.map(function (m) { return m.label; }), [
        { label: "Issued", data: data.map(function (m) { return m.issued; }), backgroundColor: SC.charts.palette.gold },
        { label: "Collected", data: data.map(function (m) { return m.collected; }), backgroundColor: SC.charts.palette.emerald }
      ]);
      var aging = agingBuckets();
      SC.charts.bar("chart-adm-report-aging", aging.map(function (b) { return b.label; }), [
        { label: "Outstanding", data: aging.map(function (b) { return b.value; }), backgroundColor: aging.map(function (b) { return agingColor(b.cls); }) }
      ], { plugins: { tooltip: { callbacks: { label: function (ctx) { return SC.money(ctx.parsed.y); } } } } });
    }
  }

  function renderPage() {
    var render = routes[page];
    if (!render) {
      app.render(emptyPage("Page not found", "This administration page does not exist.", "fa-solid fa-compass",
        '<a class="btn btn-brand btn-sm" href="' + href("admin/dashboard.html") + '">Back to dashboard</a>'));
      return;
    }
    app.render(render());
    setTimeout(renderCharts, 40);
  }

  document.addEventListener("click", function (e) {
    var trigger = e.target.closest("[data-admin-action]");
    var modalRoot = document.getElementById("modal-root");
    if (!trigger || (!content.contains(trigger) && !(modalRoot && modalRoot.contains(trigger)))) return;
    var action = trigger.getAttribute("data-admin-action");
    var id = trigger.getAttribute("data-id");
    var fn = actionMap[action];
    if (!fn) return;
    e.preventDefault();
    fn(id, trigger, e);
  });

  renderPage();
  }, function () {});
})();
