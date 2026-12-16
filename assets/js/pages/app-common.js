/* ==========================================================================
   ShopCredit — shared app page toolkit
   Table panels, filters, payment/decision modals, export helpers.
   Loaded before every role page script.
   ========================================================================== */

(function () {
  var SC = window.SC;

  var app = (SC.app = {});

  /* ------------------------------------------------------------------- init */

  app.init = function (role) {
    var user = SC.auth.require([role]);
    if (!user) return null;
    app.role = role;
    app.user = user;
    app.page = document.body.getAttribute("data-page") || "";
    app.shop = user.shopId ? SC.data.shop(user.shopId) : null;
    app.customer = user.customerId ? SC.data.customer(user.customerId) : null;

    var content = document.getElementById("app-content");
    if (content) content.innerHTML = "";
    if (content && app.bindAccountSettings) app.bindAccountSettings(user, content);

    if (SC.param("welcome") === "1") {
      setTimeout(function () {
        SC.ui.toast(
          "Welcome to ShopCredit",
          role === "shop" ? "Your credit desk is ready. Seed data is loaded so you can explore." :
          role === "customer" ? "Your customer portal is ready. Apply at any shop you trust." :
          "Your workspace is ready.",
          "success"
        );
      }, 500);
    }
    return user;
  };

  app.content = function () {
    return document.getElementById("app-content");
  };

  app.render = function (html) {
    var content = app.content();
    if (content) content.innerHTML = html;
    /* Drop the page-transition overlay now that the shell has real content. */
    if (window.SCPageLoader) window.SCPageLoader.hide();
    app.mountPendingTables();
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  /* Table panels register their options when built; render() mounts them
     automatically so page scripts only need to return tablePanel(...) HTML. */
  app.pendingTables = [];

  app.mountPendingTables = function () {
    var list = app.pendingTables;
    app.pendingTables = [];
    list.forEach(function (opts) {
      if (document.getElementById("panel-" + opts.id)) app.mountTable(opts);
    });
  };

  app.refresh = function () { window.location.reload(); };

  app.param = function (name) {
    return new URLSearchParams(window.location.search).get(name);
  };

  app.link = function (path) {
    return path.indexOf("http") === 0 ? path : SC.url(path);
  };

  app.money = SC.money;

  app.date = SC.formatDate;

  app.ago = SC.timeAgo;

  app.icon = function (name, cls) {
    return '<i class="' + (cls || "fa-solid") + " " + name + '" aria-hidden="true"></i>';
  };

  app.escape = SC.escape;

  app.title = function (text, sub, actions) {
    return (
      '<div class="page-head"><div>' +
      "<h1 class=\"ph-title\">" + text + "</h1>" +
      (sub ? '<p class="ph-sub">' + sub + "</p>" : "") +
      "</div>" +
      (actions ? '<div class="ph-actions">' + actions + "</div>" : "") +
      "</div>"
    );
  };

  app.kicker = function (text) {
    return '<div class="ph-kicker">' + SC.escape(text) + "</div>";
  };

  app.statGrid = function (items, cls) {
    return (
      '<div class="stat-grid ' + (cls || "") + '">' +
      items.map(function (s) {
        return SC.ui.stat({
          label: s.label,
          value: s.value,
          icon: s.icon,
          tone: s.tone,
          meta: s.meta
        });
      }).join("") +
      "</div>"
    );
  };

  app.panel = function (opts) {
    opts = opts || {};
    var actions = "";
    if (opts.actions) {
      actions = '<div class="d-flex gap-2 flex-wrap align-items-center">' +
        (Array.isArray(opts.actions) ? opts.actions.join("") : opts.actions) + "</div>";
    }
    return (
      '<div class="panel ' + (opts.className || "") + '"' + (opts.id ? ' id="' + opts.id + '"' : "") + ">" +
      (opts.title
        ? '<div class="panel-head"><div><h2 class="panel-title">' + opts.title +
          (opts.count != null ? ' <span class="count">(' + opts.count + ")</span>" : "") + "</h2>" +
          (opts.sub ? '<p class="panel-sub">' + opts.sub + "</p>" : "") + "</div>" + actions + "</div>"
        : "") +
      '<div class="panel-body' + (opts.flush ? " flush" : "") + '">' + (opts.body || "") + "</div>" +
      (opts.foot ? '<div class="panel-foot">' + opts.foot + "</div>" : "") +
      "</div>"
    );
  };

  app.accountSettingsPanel = function (user) {
    return app.panel({
      title: "Personal account",
      sub: "Update your contact details, password and notification preference.",
      body:
        '<div class="row g-3">' +
        '<div class="col-sm-6"><label class="form-label" for="acct-name">Full name</label><input class="form-control" id="acct-name" value="' + SC.escape(user.name || "") + '"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="acct-phone">Phone</label><input class="form-control" id="acct-phone" type="tel" value="' + SC.escape(user.phone || "") + '"></div>' +
        '<div class="col-12"><label class="form-label" for="acct-email">Email</label><input class="form-control" id="acct-email" type="email" value="' + SC.escape(user.email || "") + '"></div>' +
        "</div>" +
        '<div class="d-flex justify-content-end mt-3"><button class="btn btn-brand btn-sm" type="button" data-account-action="save-details">' + app.icon("fa-check") + "Save contact details</button></div>" +
        '<div class="divider-label my-4">Password & security</div>' +
        '<div class="row g-3">' +
        '<div class="col-sm-6"><label class="form-label" for="acct-password-current">Current password</label><input class="form-control" id="acct-password-current" type="password" autocomplete="current-password"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="acct-password-new">New password</label><input class="form-control" id="acct-password-new" type="password" autocomplete="new-password"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="acct-password-confirm">Confirm new password</label><input class="form-control" id="acct-password-confirm" type="password" autocomplete="new-password"></div>' +
        "</div>" +
        '<div class="d-flex justify-content-end mt-3"><button class="btn btn-outline-brand btn-sm" type="button" data-account-action="change-password">Change password</button></div>' +
        '<div class="divider-label my-4">Notifications</div>' +
        '<div class="setting-row d-flex align-items-center justify-content-between gap-3">' +
        '<div><div class="sr-title">In-app notifications</div><div class="sr-sub">Show updates in the notification bell and full notifications page.</div></div>' +
        '<div class="form-check form-switch mb-0"><input class="form-check-input" type="checkbox" id="acct-notifications"' + (user.notificationsEnabled === false ? "" : " checked") + ' aria-label="Enable in-app notifications"></div></div>' +
        '<div class="d-flex justify-content-end mt-3"><button class="btn btn-outline-brand btn-sm" type="button" data-account-action="save-notifications">Save preference</button></div>'
    });
  };

  app.notificationPreferencePanel = function (user) {
    return app.panel({
      title: "Notification preference",
      sub: "Choose whether updates appear in your notification bell and full notifications page.",
      body:
        '<div class="setting-row d-flex align-items-center justify-content-between gap-3">' +
        '<div><div class="sr-title">In-app notifications</div><div class="sr-sub">Show application, account and payment updates.</div></div>' +
        '<div class="form-check form-switch mb-0"><input class="form-check-input" type="checkbox" id="acct-notifications"' + (user.notificationsEnabled === false ? "" : " checked") + ' aria-label="Enable in-app notifications"></div></div>' +
        '<div class="d-flex justify-content-end mt-3"><button class="btn btn-outline-brand btn-sm" type="button" data-account-action="save-notifications">Save preference</button></div>'
    });
  };

  app.notificationsPage = function (user, actionName) {
    var notifications = SC.data.notificationsFor(user);
    var unread = notifications.filter(function (n) { return !n.read; }).length;
    var rows = notifications.map(function (n) {
      return (
        '<a class="feed-item" href="' + (n.href ? SC.url(n.href) : "#") + '" data-' + actionName + '="open-notification" data-id="' + SC.escape(n.id) + '">' +
        '<span class="feed-icon"' + (!n.read ? ' style="background:var(--emerald-100);color:var(--emerald-800)"' : "") + ">" + app.icon(n.icon || "fa-bell") + "</span>" +
        '<div class="feed-body"><div class="feed-title d-flex align-items-center gap-2">' + SC.escape(n.title) +
        (!n.read ? '<span class="badge-status is-pending" style="font-size:.58rem">New</span>' : "") + "</div>" +
        '<div class="feed-meta">' + SC.escape(n.body) + "</div></div>" +
        '<span class="text-micro text-faint">' + SC.escape(SC.timeAgo(n.date)) + "</span></a>"
      );
    }).join("");

    return app.title("Notifications", unread ? SC.pluralize(unread, "unread update") + " waiting for you." : "You are all caught up.",
        '<button class="btn btn-outline-brand btn-sm" type="button" data-' + actionName + '="mark-all-read">' + app.icon("fa-check-double") + "Mark all read</button>") +
      app.statGrid([
        { label: "Unread", value: unread, icon: "fa-solid fa-bell", tone: "sand" },
        { label: "Total updates", value: notifications.length, icon: "fa-solid fa-list", tone: "info" },
        { label: "Applications", value: notifications.filter(function (n) { return String(n.href || "").indexOf("application") >= 0; }).length, icon: "fa-solid fa-file-signature" },
        { label: "Payments", value: notifications.filter(function (n) { return String(n.icon || "").indexOf("receipt") >= 0 || String(n.icon || "").indexOf("dollar") >= 0; }).length, icon: "fa-solid fa-receipt" }
      ]) +
      '<div class="mt-3">' + app.panel({
        title: "Your updates",
        sub: "Click an update to open the record it refers to.",
        flush: true,
        body: '<div class="feed notification-feed">' + (rows || SC.ui.empty({ icon: "fa-regular fa-bell-slash", title: "No notifications", text: "Updates about applications, payments and accounts will appear here." })) + "</div>"
      }) + "</div>";
  };

  app.bindAccountSettings = function (user, content) {
    if (app.accountSettingsBound) return;
    app.accountSettingsBound = true;
    document.addEventListener("click", function (event) {
      var trigger = event.target.closest("[data-account-action]");
      if (!trigger || !content.contains(trigger)) return;
      var action = trigger.getAttribute("data-account-action");
      event.preventDefault();
      if (action === "save-details") {
        var name = document.getElementById("acct-name").value.trim();
        var phone = document.getElementById("acct-phone").value.trim();
        var email = document.getElementById("acct-email").value.trim().toLowerCase();
        if (name.length < 2) {
          SC.ui.toast("Details not saved", "Enter your full name.", "error");
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
          SC.ui.toast("Details not saved", "Enter a valid email address.", "error");
          return;
        }
        SC.api.request("/auth/me", {
          method: "PATCH",
          body: { name: name, phone: phone, email: email }
        }).then(function (result) {
          var current = SC.auth.user() || {};
          SC.auth.startSession(Object.assign({}, current, result.user), false);
          SC.ui.toast("Details saved", "Your contact details are up to date.", "success");
        }).catch(function (error) {
          SC.ui.toast("Details not saved", error.message, "error");
        });
      } else if (action === "change-password") {
        var current = document.getElementById("acct-password-current").value;
        var next = document.getElementById("acct-password-new").value;
        var confirm = document.getElementById("acct-password-confirm").value;
        if (!current) {
          SC.ui.toast("Password not changed", "Enter your current password.", "error");
        } else if (next.length < 8) {
          SC.ui.toast("Password not changed", "Use at least 8 characters.", "error");
        } else if (next !== confirm) {
          SC.ui.toast("Password not changed", "The new passwords do not match.", "error");
        } else {
          SC.api.request("/auth/change-password", {
            method: "POST",
            body: { currentPassword: current, newPassword: next }
          }).then(function () {
            document.getElementById("acct-password-current").value = "";
            document.getElementById("acct-password-new").value = "";
            document.getElementById("acct-password-confirm").value = "";
            SC.ui.toast("Password changed", "Use your new password next time you sign in.", "success");
          }).catch(function (error) {
            SC.ui.toast("Password not changed", error.message, "error");
          });
        }
      } else if (action === "save-notifications") {
        var enabled = document.getElementById("acct-notifications").checked;
        SC.api.request("/auth/me", {
          method: "PATCH",
          body: { notificationsEnabled: enabled }
        }).then(function (result) {
          var current = SC.auth.user() || {};
          SC.auth.startSession(Object.assign({}, current, result.user), false);
          SC.ui.toast("Preference saved",
            enabled ? "In-app notifications are on." : "New in-app notifications are paused.", "success");
        }).catch(function (error) {
          SC.ui.toast("Preference not saved", error.message, "error");
        });
      }
    });
  };

  app.chartPanel = function (opts) {
    return (
      '<div class="panel"' + (opts.id ? ' id="' + opts.id + '"' : "") + ">" +
      '<div class="panel-head"><div><h2 class="panel-title">' + opts.title + "</h2>" +
      (opts.sub ? '<p class="panel-sub">' + opts.sub + "</p>" : "") + "</div>" +
      (opts.legend || "") + "</div>" +
      '<div class="panel-body"><div class="chart-wrap ' + (opts.height || "chart-md") + '">' +
      '<canvas id="' + opts.canvas + '" aria-label="' + SC.escape(opts.title.replace(/<[^>]*>/g, "")) + '" role="img"></canvas>' +
      "</div></div></div>"
    );
  };

  app.legend = function (items) {
    return (
      '<div class="chart-legend">' + items.map(function (i) {
        return '<span class="cl-item"><span class="cl-dot" style="background:' + i.color + '"></span>' + SC.escape(i.label) + "</span>";
      }).join("") + "</div>"
    );
  };

  app.summaryBox = function (opts) {
    return (
      '<div class="summary-box ' + (opts.tone || "") + '">' +
      '<div class="sb-label">' + SC.escape(opts.label) + "</div>" +
      '<div class="sb-value">' + opts.value + "</div>" +
      (opts.note ? '<div class="sb-note">' + opts.note + "</div>" : "") +
      "</div>"
    );
  };

  app.detailRows = function (rows) {
    return SC.ui.detailRows(rows);
  };

  app.metaList = function (pairs) {
    return SC.ui.metaList(pairs);
  };

  app.entityHero = function (opts) {
    return (
      '<div class="entity-hero">' +
      (opts.leading || SC.ui.avatar(opts.name || "ShopCredit", { size: "xl", tone: opts.tone })) +
      '<div class="eh-main">' +
      "<h2>" + (opts.title || SC.escape(opts.name || "")) + "</h2>" +
      '<div class="eh-sub">' + (opts.sub || "") + "</div>" +
      (opts.meta ? '<div class="mt-2">' + opts.meta + "</div>" : "") +
      "</div>" +
      (opts.actions ? '<div class="eh-actions">' + opts.actions + "</div>" : "") +
      "</div>"
    );
  };

  app.emptyRow = function (colspan, opts) {
    opts = opts || {};
    return (
      '<tr><td colspan="' + colspan + '">' +
      SC.ui.empty({
        icon: opts.icon || "fa-solid fa-inbox",
        title: opts.title || "Nothing matches yet",
        text: opts.text || "Adjust your search or filters, or create the first record."
      }) +
      "</td></tr>"
    );
  };

  /* -------------------------------------------------------------- table list */

  /**
   * Build a filterable, searchable, paginated table panel.
   * opts: id, title, sub, actions, search, searchPlaceholder, filters,
   *       columns, rows (array or function), renderRow(row), rowHref(row),
   *       rowClass(row), perPage, empty, toolbarRight, onMount(controller)
   */
  app.tablePanel = function (opts) {
    var id = opts.id;
    app.pendingTables.push(opts);
    var filters = opts.filters || [];
    var hasToolbar = opts.search !== false || filters.length || opts.toolbarRight;

    var filterHTML = filters.map(function (f) {
      var options = f.options.map(function (o) {
        var value = o.value != null ? o.value : o;
        var label = o.label != null ? o.label : o;
        return '<option value="' + SC.escape(value) + '"' + (String(value) === String(f.value || "all") ? " selected" : "") + ">" +
          SC.escape(label) + "</option>";
      }).join("");
      return (
        '<select class="form-select form-select-sm" style="width:auto;min-width:130px" data-filter="' + f.id + '" aria-label="' + SC.escape(f.label) + '">' +
        options + "</select>"
      );
    }).join("");

    var toolbar = hasToolbar
      ? '<div class="table-toolbar">' +
        (opts.search === false ? "" :
          '<div class="search-box">' + app.icon("fa-magnifying-glass") +
          '<input class="form-control" type="search" id="search-' + id + '" placeholder="' + SC.escape(opts.searchPlaceholder || "Search…") + '" aria-label="' + SC.escape(opts.searchPlaceholder || "Search records") + '"></div>') +
        filterHTML +
        (opts.toolbarRight ? '<div class="toolbar-right">' + opts.toolbarRight + "</div>" : "") +
        "</div>"
      : "";

    var headers = opts.columns.map(function (c) {
      return '<th' + (c.className ? ' class="' + c.className + '"' : "") + ">" + (c.label || "") + "</th>";
    }).join("");

    return (
      '<div class="panel" id="panel-' + id + '">' +
      (opts.title
        ? '<div class="panel-head"><div><h2 class="panel-title">' + opts.title +
          ' <span class="count" id="count-' + id + '"></span></h2>' +
          (opts.sub ? '<p class="panel-sub">' + opts.sub + "</p>" : "") + "</div>" +
          (opts.actions ? '<div class="d-flex gap-2 flex-wrap">' + (Array.isArray(opts.actions) ? opts.actions.join("") : opts.actions) + "</div>" : "") +
          "</div>"
        : "") +
      toolbar +
      '<div class="table-shell"><table class="data-table"><thead><tr>' + headers + "</tr></thead>" +
      '<tbody id="tbody-' + id + '"></tbody></table></div>' +
      '<div class="pager" id="pager-' + id + '"></div>' +
      "</div>"
    );
  };

  app.mountTable = function (opts) {
    var id = opts.id;
    var panel = document.getElementById("panel-" + id);
    if (!panel) return null;
    var tbody = document.getElementById("tbody-" + id);
    var pager = document.getElementById("pager-" + id);
    var countEl = document.getElementById("count-" + id);
    var filters = opts.filters || [];
    var perPage = opts.perPage || 10;
    var state = { q: "", page: 1, filters: {} };
    filters.forEach(function (f) {
      state.filters[f.id] = f.value != null ? String(f.value) : "all";
    });

    function data() {
      return typeof opts.rows === "function" ? opts.rows() : opts.rows || [];
    }

    function searchText(row) {
      if (opts.searchText) return String(opts.searchText(row) || "").toLowerCase();
      return Object.keys(row).map(function (k) {
        var v = row[k];
        return typeof v === "string" || typeof v === "number" ? String(v) : "";
      }).join(" ").toLowerCase();
    }

    function matches(row) {
      if (state.q && searchText(row).indexOf(state.q) < 0) return false;
      for (var i = 0; i < filters.length; i++) {
        var f = filters[i];
        var value = state.filters[f.id];
        if (value == null || value === "all" || value === "") continue;
        if (f.match) {
          if (!f.match(row, value)) return false;
        } else {
          var raw = typeof f.value === "function" ? f.value(row) : row[f.key];
          if (String(raw) !== String(value)) return false;
        }
      }
      return true;
    }

    function render() {
      if (!tbody) return;
      var all = data();
      var rows = all.filter(matches);
      var pages = Math.max(1, Math.ceil(rows.length / perPage));
      state.page = SC.clamp(state.page, 1, pages);
      var start = (state.page - 1) * perPage;
      var pageRows = rows.slice(start, start + perPage);
      var colspan = opts.columns.length;

      if (countEl) countEl.textContent = "(" + rows.length + ")";
      tbody.innerHTML = pageRows.length
        ? pageRows.map(function (row, i) { return opts.renderRow(row, start + i); }).join("")
        : app.emptyRow(colspan, opts.empty);

      if (opts.rowHref) {
        Array.prototype.forEach.call(tbody.querySelectorAll("tr[data-href]"), function (tr) {
          tr.classList.add("row-link");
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

      SC.ui.pager(pager, {
        total: rows.length,
        page: state.page,
        perPage: perPage,
        onChange: function (p) { state.page = p; render(); }
      });

      panel.dispatchEvent(new CustomEvent("sc:tablerendered", { detail: { rows: rows, page: state.page } }));
    }

    var input = document.getElementById("search-" + id);
    if (input) {
      input.addEventListener("input", SC.debounce(function () {
        state.q = input.value.trim().toLowerCase();
        state.page = 1;
        render();
      }, 140));
    }

    filters.forEach(function (f) {
      var sel = panel.querySelector('[data-filter="' + f.id + '"]');
      if (!sel) return;
      sel.addEventListener("change", function () {
        state.filters[f.id] = sel.value;
        state.page = 1;
        render();
      });
    });

    var controller = {
      panel: panel,
      state: state,
      render: render,
      refresh: function (rows) {
        if (rows) opts.rows = rows;
        render();
      },
      setFilter: function (key, value) {
        state.filters[key] = value;
        var sel = panel.querySelector('[data-filter="' + key + '"]');
        if (sel) sel.value = value;
        state.page = 1;
        render();
      }
    };

    render();
    if (opts.onMount) opts.onMount(controller);
    return controller;
  };

  app.exportButton = function (id, label) {
    return '<button class="btn btn-outline-brand btn-sm" type="button" data-export="' + id + '">' +
      app.icon("fa-file-csv") + (label || "Export CSV") + "</button>";
  };

  app.printButton = function (label) {
    return '<button class="btn btn-outline-brand btn-sm" type="button" data-print>' +
      app.icon("fa-print") + (label || "Print") + "</button>";
  };

  app.exportCSV = function (filename, headers, rows) {
    SC.ui.exportCSV(filename, headers, rows);
  };

  /* ------------------------------------------------------------ payment modal */

  app.paymentModal = function (account, options) {
    options = options || {};
    if (!account) return;
    var customer = SC.data.customer(account.customerId) || {};
    var balance = SC.round2(account.balance);
    var ratio = account.totalPayable ? account.principal / account.totalPayable : 0;
    var monthly = account.termMonths ? SC.round2(balance / Math.max(1, account.termMonths)) : balance;

    var body =
      '<div class="d-flex justify-content-between align-items-start gap-3 mb-3 flex-wrap">' +
      "<div>" + SC.ui.person(customer.name || "Customer", customer.phone || "", { size: "md" }) + "</div>" +
      '<div class="text-end"><div class="text-micro text-faint text-uppercase" style="letter-spacing:.1em">Outstanding</div>' +
      '<div class="amount-display">' + SC.money(balance) + "</div>" +
      '<div class="text-micro text-faint">' + SC.escape(account.ref || "") + " · " + SC.escape(account.purpose || "") + "</div></div>" +
      "</div>" +
      '<div id="pay-error" hidden></div>' +
      '<div class="row g-3">' +
      '<div class="col-sm-6"><label class="form-label" for="pay-amount">Amount received <span class="req">*</span></label>' +
      '<div class="input-affix"><span class="input-prefix">' + SC.currencyLabel() + '</span><input class="form-control" id="pay-amount" type="number" min="0.01" step="0.01" value="' + balance.toFixed(2) + '"></div>' +
      '<div class="d-flex gap-1 mt-2 flex-wrap">' +
      '<button class="btn btn-soft btn-sm" type="button" data-quick="' + balance.toFixed(2) + '">Full balance</button>' +
      '<button class="btn btn-soft btn-sm" type="button" data-quick="' + monthly.toFixed(2) + '">Monthly</button>' +
      '<button class="btn btn-soft btn-sm" type="button" data-quick="' + (balance / 2).toFixed(2) + '">Half</button>' +
      "</div></div>" +
      '<div class="col-sm-6"><label class="form-label" for="pay-method">Payment method</label>' +
      '<select class="form-select" id="pay-method">' +
      ["cash", "mobile", "bank", "card"].map(function (m) {
        return '<option value="' + m + '">' + SC.ui.methodLabel(m) + "</option>";
      }).join("") +
      "</select>" +
      '<label class="form-label mt-3" for="pay-date">Payment date</label>' +
      '<input class="form-control" id="pay-date" type="date" value="' + SC.iso(new Date()) + '"></div>' +
      '<div class="col-12"><label class="form-label" for="pay-note">Note (optional)</label>' +
      '<input class="form-control" id="pay-note" type="text" maxlength="120" placeholder="e.g. Part payment at the counter"></div>' +
      "</div>" +
      '<div class="pay-summary mt-3" id="pay-summary"></div>';

    var api = SC.ui.modal({
      title: "Record repayment",
      size: "md",
      body: body,
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Cancel</button>' +
        '<button class="btn btn-brand btn-sm" type="button" id="pay-submit">' + app.icon("fa-receipt") + "Record & issue receipt</button>",
      onShown: bind
    });

    function updateSummary() {
      var input = api.el.querySelector("#pay-amount");
      var value = Math.max(0, Number(input.value) || 0);
      var principal = value >= balance - 0.004 ? Math.max(0, account.principal - SC.sum(SC.data.repaymentsForAccount(account.id), "principalPortion")) : SC.round2(value * ratio);
      if (principal > value) principal = value;
      var interest = SC.round2(value - principal);
      var after = SC.round2(Math.max(0, balance - value));
      api.el.querySelector("#pay-summary").innerHTML =
        '<div class="ps-row"><span>Current balance</span><strong>' + SC.money(balance) + "</strong></div>" +
        '<div class="ps-row"><span>Principal portion</span><strong>' + SC.money(principal) + "</strong></div>" +
        '<div class="ps-row"><span>Interest portion</span><strong>' + SC.money(interest) + "</strong></div>" +
        '<div class="ps-row total"><span>Balance after payment</span><strong>' + SC.money(after) + "</strong></div>";
    }

    function bind() {
      var input = api.el.querySelector("#pay-amount");
      input.addEventListener("input", updateSummary);
      api.el.querySelectorAll("[data-quick]").forEach(function (b) {
        b.addEventListener("click", function () {
          input.value = Number(b.getAttribute("data-quick")).toFixed(2);
          updateSummary();
        });
      });
      api.el.querySelector("#pay-submit").addEventListener("click", function (event) {
        var err = api.el.querySelector("#pay-error");
        err.hidden = true;
        var value = Number(input.value);
        if (!value || value <= 0) {
          err.hidden = false;
          err.innerHTML = SC.ui.callout("Enter an amount greater than zero.", "danger");
          input.focus();
          return;
        }
        if (value > balance + 0.01) {
          err.hidden = false;
          err.innerHTML = SC.ui.callout("The amount cannot exceed the outstanding balance of " + SC.money(balance) + ".", "danger");
          input.focus();
          return;
        }
        var method = api.el.querySelector("#pay-method").value;
        var date = api.el.querySelector("#pay-date").value;
        var note = api.el.querySelector("#pay-note").value;
        var submit = event.currentTarget;
        var idempotencyKey = submit.dataset.idempotencyKey;
        if (!idempotencyKey) {
          idempotencyKey = "web-" + SC.uid("payment") + "-" + Date.now();
          submit.dataset.idempotencyKey = idempotencyKey;
        }
        submit.disabled = true;
        SC.flows.recordRepayment(account.id, value, method, note, date, idempotencyKey).then(function (result) {
          if (!result.ok) {
            err.hidden = false;
            err.innerHTML = SC.ui.callout(SC.escape(result.error), "danger");
            submit.disabled = false;
            return;
          }
          api.hide();
          if (result.receipt) {
            SC.ui.toast("Repayment recorded", SC.money(value) + " received for " + account.ref + ". Receipt " + result.receipt.ref + ".", "success");
            SC.ui.receiptModal(result.receipt);
          } else {
            SC.ui.toast("Repayment recorded", result.receiptError || "The payment is saved, but its receipt could not be loaded.", "warning");
          }
          if (options.onDone) options.onDone(result);
        });
      });
      updateSummary();
      setTimeout(function () { input.focus(); input.select(); }, 80);
    }
  };

  /* ----------------------------------------------------------- decision modals */

  app.approveModal = function (application, options) {
    options = options || {};
    if (!application) return;
    var api = SC.ui.modal({
      title: "Approve application",
      size: "sm",
      body:
        '<div class="d-flex gap-3 align-items-start mb-3">' +
        '<span class="icon-square">' + app.icon("fa-circle-check") + "</span>" +
        '<div><div style="font-weight:600;color:var(--ink)">' + SC.escape(application.ref) + " · " + SC.money(application.amount) + "</div>" +
        '<div class="text-small text-muted-2">' + SC.escape((SC.data.customer(application.customerId) || {}).name || "") + " · " +
        SC.ui.typeBadge(application.type) + "</div></div></div>" +
        '<label class="form-label" for="approve-note">Decision note</label>' +
        '<textarea class="form-control" id="approve-note" rows="3" placeholder="Why is this credit appropriate?" maxlength="240"></textarea>' +
        '<div class="mini-note mt-2">' + app.icon("fa-lock") + "The note is stored on the application and shown to the customer.</div>",
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Cancel</button>' +
        '<button class="btn btn-brand btn-sm" type="button" id="approve-confirm">' + app.icon("fa-check") + "Approve</button>",
      onShown: function (a) {
        a.el.querySelector("#approve-confirm").addEventListener("click", function (event) {
          var note = a.el.querySelector("#approve-note").value.trim();
          var button = event.currentTarget;
          button.disabled = true;
          SC.flows.approveApplication(application.id, note).then(function (result) {
            if (!result.ok) {
              SC.ui.toast("Could not approve", result.error, "error");
              button.disabled = false;
              return;
            }
            a.hide();
            SC.ui.toast("Application approved", application.ref + " is approved. Issue it from the issuance queue.", "success");
            if (options.onDone) options.onDone(result);
          });
        });
      }
    });
    return api;
  };

  app.rejectModal = function (application, options) {
    options = options || {};
    if (!application) return;
    var api = SC.ui.modal({
      title: "Reject application",
      size: "sm",
      tone: "danger",
      body:
        '<div class="d-flex gap-3 align-items-start mb-3">' +
        '<span class="icon-square danger">' + app.icon("fa-circle-xmark") + "</span>" +
        '<div><div style="font-weight:600;color:var(--ink)">' + SC.escape(application.ref) + " · " + SC.money(application.amount) + "</div>" +
        '<div class="text-small text-muted-2">' + SC.escape((SC.data.customer(application.customerId) || {}).name || "") + "</div></div></div>" +
        '<div id="reject-error" hidden></div>' +
        '<label class="form-label" for="reject-reason">Reason for rejection <span class="req">*</span></label>' +
        '<textarea class="form-control" id="reject-reason" rows="3" placeholder="This is shown to the customer." maxlength="240"></textarea>' +
        '<div class="mini-note mt-2">' + app.icon("fa-shield-halved") + "A written reason keeps the decision fair and auditable.</div>",
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Cancel</button>' +
        '<button class="btn btn-danger-soft btn-sm" type="button" id="reject-confirm">' + app.icon("fa-xmark") + "Reject application</button>",
      onShown: function (a) {
        var input = a.el.querySelector("#reject-reason");
        setTimeout(function () { input.focus(); }, 80);
        a.el.querySelector("#reject-confirm").addEventListener("click", function (event) {
          var err = a.el.querySelector("#reject-error");
          err.hidden = true;
          var reason = input.value.trim();
          if (!reason) {
            err.hidden = false;
            err.innerHTML = SC.ui.callout("Enter a reason before rejecting.", "danger");
            input.focus();
            return;
          }
          var button = event.currentTarget;
          button.disabled = true;
          SC.flows.rejectApplication(application.id, reason).then(function (result) {
            if (!result.ok) {
              err.hidden = false;
              err.innerHTML = SC.ui.callout(SC.escape(result.error), "danger");
              button.disabled = false;
              return;
            }
            a.hide();
            SC.ui.toast("Application rejected", application.ref + " was closed with a recorded reason.", "warning");
            if (options.onDone) options.onDone(result);
          });
        });
      }
    });
    return api;
  };

  app.issueModal = function (application, options) {
    options = options || {};
    if (!application) return;
    var customer = SC.data.customer(application.customerId) || {};
    var total = SC.finance.totalPayable(application.amount, application.interestRate, application.termMonths);
    var monthly = SC.finance.monthlyDue(application.amount, application.interestRate, application.termMonths);
    var api = SC.ui.modal({
      title: application.type === "goods" ? "Issue goods credit" : "Disburse cash loan",
      size: "md",
      body:
        '<div class="d-flex justify-content-between align-items-start gap-3 flex-wrap mb-3">' +
        "<div>" + SC.ui.person(customer.name || "Customer", (SC.data.shop(application.shopId) || {}).name || "", { size: "md" }) + "</div>" +
        '<div class="text-end"><div class="text-micro text-faint text-uppercase" style="letter-spacing:.1em">Amount</div>' +
        '<div class="amount-display">' + SC.money(application.amount) + "</div>" + SC.ui.typeBadge(application.type) + "</div></div>" +
        '<div class="pay-summary mb-3">' +
        '<div class="ps-row"><span>Principal</span><strong>' + SC.money(application.amount) + "</strong></div>" +
        '<div class="ps-row"><span>Interest at ' + application.interestRate + "% p.a. · " + application.termMonths + " months</span><strong>" +
        SC.money(total - application.amount) + "</strong></div>" +
        '<div class="ps-row total"><span>Total payable</span><strong>' + SC.money(total) + "</strong></div>" +
        '<div class="ps-row"><span>Monthly installment</span><strong>' + SC.money(monthly) + "</strong></div>" +
        "</div>" +
        (application.type === "goods" && application.items
          ? '<div class="table-shell mb-3"><table class="item-lines"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Total</th></tr></thead><tbody>' +
            application.items.map(function (i) {
              return "<tr><td>" + SC.escape(i.name) + '</td><td class="num">' + i.qty + '</td><td class="num">' + SC.money(i.unitPrice) + '</td><td class="num">' + SC.money(i.qty * i.unitPrice) + "</td></tr>";
            }).join("") + "</tbody></table></div>"
          : "") +
        '<label class="form-label" for="issue-note">Issuance note (optional)</label>' +
        '<input class="form-control" id="issue-note" type="text" placeholder="e.g. Goods collected at the counter" maxlength="140">',
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Cancel</button>' +
        '<button class="btn btn-brand btn-sm" type="button" id="issue-confirm">' +
        app.icon(application.type === "goods" ? "fa-bag-shopping" : "fa-money-bill-transfer") +
        (application.type === "goods" ? "Issue credit" : "Disburse loan") + "</button>",
      onShown: function (a) {
        a.el.querySelector("#issue-confirm").addEventListener("click", function (event) {
          var note = a.el.querySelector("#issue-note").value.trim();
          var button = event.currentTarget;
          button.disabled = true;
          SC.flows.issueCredit(application.id, note).then(function (result) {
            if (!result.ok) {
              SC.ui.toast("Could not issue credit", result.error, "error");
              button.disabled = false;
              return;
            }
            a.hide();
            SC.ui.toast("Credit issued", result.account.ref + " is active with a balance of " + SC.money(result.account.balance) + ".", "success");
            if (options.onDone) options.onDone(result);
          });
        });
      }
    });
    return api;
  };

  /* ---------------------------------------------------------- add/edit modals */

  app.customerModal = function (shopId, options) {
    options = options || {};
    var api = SC.ui.modal({
      title: "Add a customer",
      size: "md",
      body:
        '<div id="cust-error" hidden></div>' +
        '<div class="row g-3">' +
        '<div class="col-sm-6"><label class="form-label" for="nc-name">Full name <span class="req">*</span></label><input class="form-control" id="nc-name" placeholder="Faith Achieng"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="nc-phone">Phone <span class="req">*</span></label><input class="form-control" id="nc-phone" type="tel" placeholder="+255 785 011 331"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="nc-email">Email</label><input class="form-control" id="nc-email" type="email" placeholder="faith@gmail.com"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="nc-id">National ID</label><input class="form-control" id="nc-id" placeholder="ID-000000"></div>' +
        '<div class="col-12"><label class="form-label" for="nc-address">Address</label><input class="form-control" id="nc-address" placeholder="9 Uhuru Road, Ilala, Dar es Salaam"></div>' +
        '<div class="col-sm-7"><label class="form-label" for="nc-job">Occupation</label><input class="form-control" id="nc-job" placeholder="Primary school teacher"></div>' +
        '<div class="col-sm-5"><label class="form-label" for="nc-limit">Credit limit</label><input class="form-control" id="nc-limit" type="number" min="0" step="50" value="1000"></div>' +
        '<div class="col-12"><label class="form-label" for="nc-notes">Notes</label><textarea class="form-control" id="nc-notes" rows="2" placeholder="Anything the credit desk should know."></textarea></div>' +
        "</div>" +
        '<div class="mini-note mt-3">' + app.icon("fa-circle-info") + "If this phone number already exists, the customer is simply linked to your shop.</div>",
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Cancel</button>' +
        '<button class="btn btn-brand btn-sm" type="button" id="nc-submit">' + app.icon("fa-user-plus") + "Add customer</button>",
      onShown: function (a) {
        setTimeout(function () { a.el.querySelector("#nc-name").focus(); }, 80);
        a.el.querySelector("#nc-submit").addEventListener("click", function (event) {
          var err = a.el.querySelector("#cust-error");
          err.hidden = true;
          var payload = {
            name: a.el.querySelector("#nc-name").value,
            phone: a.el.querySelector("#nc-phone").value,
            email: a.el.querySelector("#nc-email").value,
            nationalId: a.el.querySelector("#nc-id").value,
            address: a.el.querySelector("#nc-address").value,
            occupation: a.el.querySelector("#nc-job").value,
            creditLimit: a.el.querySelector("#nc-limit").value,
            notes: a.el.querySelector("#nc-notes").value
          };
          var submit = event.currentTarget;
          submit.disabled = true;
          SC.flows.addCustomer(shopId, payload).then(function (result) {
            if (!result.ok) {
              err.hidden = false;
              err.innerHTML = SC.ui.callout(SC.escape(result.error), "danger");
              submit.disabled = false;
              return;
            }
            a.hide();
            SC.ui.toast(result.linked ? "Customer linked" : "Customer added",
              result.customer.name + (result.linked ? " now has a linked customer portal account." : " is now in your credit book."),
              "success");
            if (options.onDone) options.onDone(result);
          });
        });
      }
    });
    return api;
  };

  app.attendantModal = function (shopId, options) {
    options = options || {};
    var api = SC.ui.modal({
      title: "Invite an attendant",
      size: "md",
      body:
        '<div id="att-error" hidden></div>' +
        '<div class="row g-3">' +
        '<div class="col-sm-6"><label class="form-label" for="na-name">Full name <span class="req">*</span></label><input class="form-control" id="na-name" placeholder="Grace Njeri"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="na-email">Email <span class="req">*</span></label><input class="form-control" id="na-email" type="email" placeholder="grace@yourshop.co.tz"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="na-phone">Phone</label><input class="form-control" id="na-phone" type="tel" placeholder="+255 784 031 117"></div>' +
        '<div class="col-sm-6"><label class="form-label" for="na-password">Password <span class="req">*</span></label><input class="form-control" id="na-password" type="password" autocomplete="new-password" placeholder="At least 8 characters"><div class="form-text">Share it securely - the attendant can change it from their profile.</div></div>' +
        "</div>" +
        '<div class="callout info mt-3">' + app.icon("fa-circle-info") +
        "<div>Attendants can issue approved credit and record repayments. They cannot change shop terms or delete records.</div></div>",
      footer:
        '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Cancel</button>' +
        '<button class="btn btn-brand btn-sm" type="button" id="na-submit">' + app.icon("fa-paper-plane") + "Create attendant</button>",
      onShown: function (a) {
        setTimeout(function () { a.el.querySelector("#na-name").focus(); }, 80);
        a.el.querySelector("#na-submit").addEventListener("click", function (event) {
          var err = a.el.querySelector("#att-error");
          err.hidden = true;
          var submit = event.currentTarget;
          submit.disabled = true;
          SC.flows.addAttendant(shopId, {
            name: a.el.querySelector("#na-name").value,
            email: a.el.querySelector("#na-email").value,
            phone: a.el.querySelector("#na-phone").value,
            password: a.el.querySelector("#na-password").value
          }).then(function (result) {
            if (!result.ok) {
              err.hidden = false;
              err.innerHTML = SC.ui.callout(SC.escape(result.error), "danger");
              submit.disabled = false;
              return;
            }
            a.hide();
            SC.ui.toast("Attendant added", result.user.name + " can now sign in at the attendant desk.", "success");
            if (options.onDone) options.onDone(result);
          });
        });
      }
    });
    return api;
  };

  /* ---------------------------------------------------------------- misc UI */

  app.typeBadge = SC.ui.typeBadge;

  app.statusBadge = SC.ui.statusBadge;

  app.methodBadge = SC.ui.methodBadge;

  app.progress = SC.ui.progress;

  app.person = SC.ui.person;

  app.avatar = SC.ui.avatar;

  app.callout = SC.ui.callout;

  app.toast = SC.ui.toast;

  app.confirm = SC.ui.confirm;

  app.receiptModal = SC.ui.receiptModal;

  app.printReceipt = SC.ui.printReceipt;

  app.printNode = SC.ui.printNode;

  app.segmented = SC.ui.segmented;

  app.rating = SC.ui.stars;

  app.today = function () { return SC.iso(new Date()); };

  app.methodLabel = SC.ui.methodLabel;

  app.daysOverdue = SC.daysOverdue;

  app.round2 = SC.round2;

  /* Common filters ------------------------------------------------------- */

  app.statusFilter = function (value) {
    return {
      id: "status",
      label: "Status",
      value: value || "all",
      key: "status",
      options: [
        { value: "all", label: "All statuses" },
        { value: "pending", label: "Pending" },
        { value: "approved", label: "Approved" },
        { value: "rejected", label: "Rejected" },
        { value: "disbursed", label: "Issued" },
        { value: "active", label: "Active" },
        { value: "overdue", label: "Overdue" },
        { value: "closed", label: "Closed" }
      ]
    };
  };

  app.accountStatusFilter = function (value) {
    return {
      id: "status",
      label: "Status",
      value: value || "all",
      key: "status",
      options: [
        { value: "all", label: "All statuses" },
        { value: "active", label: "Active" },
        { value: "overdue", label: "Overdue" },
        { value: "closed", label: "Closed" }
      ]
    };
  };

  app.typeFilter = function (value) {
    return {
      id: "type",
      label: "Type",
      value: value || "all",
      key: "type",
      options: [
        { value: "all", label: "Goods & cash" },
        { value: "goods", label: "Goods credit" },
        { value: "cash", label: "Cash loans" }
      ]
    };
  };

  app.termFilter = function (value) {
    return {
      id: "term",
      label: "Term",
      value: value || "all",
      key: "termMonths",
      options: [
        { value: "all", label: "Any term" },
        { value: "1", label: "1 month" },
        { value: "2", label: "2 months" },
        { value: "3", label: "3 months" },
        { value: "4", label: "4 months" },
        { value: "5", label: "5 months" },
        { value: "6", label: "6 months" },
        { value: "8", label: "8 months" }
      ]
    };
  };

  app.methodFilter = function (value) {
    return {
      id: "method",
      label: "Method",
      value: value || "all",
      key: "method",
      options: [
        { value: "all", label: "All methods" },
        { value: "cash", label: "Cash" },
        { value: "mobile", label: "Mobile money" },
        { value: "bank", label: "Bank transfer" },
        { value: "card", label: "Card" }
      ]
    };
  };
})();
