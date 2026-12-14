/* ==========================================================================
   ShopCredit — authenticated app shell
   Renders the sidebar, topbar, notifications and user menus.
   ========================================================================== */

(function () {
  var SC = window.SC;
  var body = document.body;
  var role = body.getAttribute("data-role");
  if (!role || !SC.nav[role]) return;

  var pageKey = body.getAttribute("data-page") || "";
  SC.api.ready = SC.api.bootstrap(role, pageKey);
  SC.api.ready.then(function (user) {
    SC.auth.startSession(user, false);
    initialize(user);
  }).catch(function (error) {
    if (error.status === 401) {
      var next = encodeURIComponent(window.location.pathname.split("/").pop() + window.location.search);
      window.location.replace(SC.url("login.html?next=" + next));
      return;
    }
    var content = document.getElementById("app-content");
    if (content) {
      content.innerHTML = '<div class="alert alert-danger" role="alert">' +
        SC.escape(error.message) + ' <button class="btn btn-sm btn-outline-danger ms-2" type="button" onclick="window.location.reload()">Retry</button></div>';
    }
  });

  function initialize(user) {
  SC.data.reconcile();

  var SIDEBAR_KEY = "shopcredit.sidebar";
  var pageFile = window.location.pathname.split("/").pop() || "";
  var detailParent = SC.detailParents[role + "/" + pageFile] || "";
  var parentKey = body.getAttribute("data-parent") || detailParent || "";
  var activeKey = parentKey || pageKey;
  var title = body.getAttribute("data-title") || "";
  var navGroups = SC.nav[role] || [];
  var roleMeta = SC.roleMeta[role];

  function findItem(key) {
    var found = null;
    navGroups.forEach(function (group) {
      group.items.forEach(function (item) {
        if (item.key === key) found = item;
      });
    });
    return found;
  }

  var activeItem = findItem(activeKey);
  if (!title && activeItem) title = activeItem.label;
  if (!title) title = SC.titleCase(pageKey);

  var shop = user.shopId ? SC.data.shop(user.shopId) : null;
  /* ---------------------------------------------------------------- counts */

  function badgeCount(key) {
    if (role === "shop") {
      var stats = SC.data.shopStats(user.shopId);
      if (key === "applications") return stats.pendingApplications;
      if (key === "overdue") return stats.overdueAccounts;
      if (key === "notifications") return SC.data.unreadCount(user);
    }
    if (role === "attendant") {
      var shopStats = SC.data.shopStats(user.shopId);
      if (key === "issuance") return shopStats.approvedApplications;
    }
    if (role === "customer") {
      if (key === "applications") {
        return SC.store.count("applications", function (a) {
          return a.customerId === user.customerId && a.status === "pending";
        });
      }
      if (key === "notifications") return SC.data.unreadCount(user);
    }
    return 0;
  }

  /* --------------------------------------------------------------- sidebar */

  function sidebarHTML() {
    var groups = navGroups
      .map(function (group) {
        var items = group.items
          .map(function (item) {
            var count = badgeCount(item.key);
            var active = item.key === activeKey ? " active" : "";
            return (
              '<a href="' + SC.url(item.href) + '" class="' + active.trim() + '"' +
              (active ? ' aria-current="page"' : "") +
              "><i class=\"" + item.icon + '" aria-hidden="true"></i>' +
              '<span class="nav-label">' + SC.escape(item.label) + "</span>" +
              (count > 0 ? '<span class="nav-badge">' + count + "</span>" : "") +
              "</a>"
            );
          })
          .join("");
        return (
          '<div class="nav-group">' +
          '<div class="nav-group-label">' + SC.escape(group.group) + "</div>" +
          '<nav class="sidebar-nav" aria-label="' + SC.escape(group.group) + '">' +
          items +
          "</nav></div>"
        );
      })
      .join("");

    var footMain = shop ? shop.name : roleMeta.console;
    var footSub = roleMeta.console;

    return (
      '<aside class="app-sidebar" id="app-sidebar" aria-label="Primary navigation">' +
      '<div class="sidebar-inner">' +
      '<div class="sidebar-brand">' +
      '<span class="brand-mark">' + SC.ui.logoMark() + "</span>" +
      '<span class="brand-text">' +
      '<span class="brand-word">Shop<em>Credit</em></span>' +
      '<span class="brand-sub">' + SC.escape(roleMeta.console) + "</span>" +
      "</span></div>" +
      '<button class="sidebar-toggle" id="sidebar-toggle" type="button" aria-label="Collapse navigation" aria-expanded="true">' +
      '<i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>' +
      '<div class="sidebar-scroll">' + groups + "</div>" +
      '<div class="sidebar-foot">' +
      "<strong>" + SC.escape(footMain) + "</strong>" +
      "<span>Secure workspace · Encrypted</span>" +
      "</div></div></aside>" +
      '<div class="sidebar-overlay" id="sidebar-overlay" hidden></div>'
    );
  }

  /* --------------------------------------------------------- notifications */

  function notificationsForShell() {
    return SC.data.notificationsFor(user);
  }

  function notifTypeClass(type) {
    if (type === "danger" || type === "warning") return "warn";
    if (type === "info") return "info";
    return "";
  }

  function notifInner() {
    var list = notificationsForShell();
    var unread = list.filter(function (n) { return !n.read; }).length;
    var items = list.slice(0, 6).map(function (n) {
      var inner =
        '<div class="notice-dot ' + notifTypeClass(n.type) + '"><i class="fa-solid ' +
        SC.escape(n.icon || "fa-circle-info") + '" aria-hidden="true"></i></div>' +
        '<div class="notice-body">' +
        '<div class="notice-title">' + SC.escape(n.title) + "</div>" +
        '<div class="notice-text">' + SC.escape(n.body) + "</div>" +
        '<div class="notice-time">' + SC.timeAgo(n.date) + "</div>" +
        "</div>" +
        (n.read ? "" : '<span class="notice-unread-dot" aria-label="Unread"></span>');
      if (n.href) {
        return (
          '<a class="notice-row dropdown-item ' + (n.read ? "" : "unread") + '" href="' +
          SC.url(n.href) + '" data-notif-id="' + n.id + '">' + inner + "</a>"
        );
      }
      return '<div class="notice-row ' + (n.read ? "" : "unread") + '">' + inner + "</div>";
    }).join("");

    if (!items) {
      items = '<div class="empty-state" style="padding:1.6rem 1rem"><div class="es-icon"><i class="fa-regular fa-bell-slash"></i></div><h3>You are all caught up</h3><p>New alerts will appear here.</p></div>';
    }

    var allHref = role + "/notifications.html";
    var foot = '<a class="notif-foot" href="' + SC.url(allHref) + '">View all notifications <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>';

    return (
      '<div class="notif-head"><span>Notifications' + (unread ? ' <span class="notif-count">' + unread + "</span>" : "") + "</span>" +
      '<button type="button" class="btn-link-brand" id="mark-all-read">Mark all read</button></div>' +
      '<div class="notif-list">' + items + "</div>" + foot
    );
  }

  function notifButtonHTML() {
    var unread = notificationsForShell().filter(function (n) { return !n.read; }).length;
    return (
      '<button class="icon-btn" type="button" data-bs-toggle="dropdown" data-bs-auto-close="outside" aria-expanded="false" aria-label="Notifications' +
      (unread ? " (" + unread + " unread)" : "") + '">' +
      '<i class="fa-regular fa-bell" aria-hidden="true"></i>' +
      (unread ? '<span class="dot"></span>' : "") +
      "</button>"
    );
  }

  /* ----------------------------------------------------------------- topbar */

  function profileHref() {
    if (role === "shop") return "shop/settings.html";
    if (role === "customer") return "customer/profile.html";
    if (role === "admin") return "admin/profile.html";
    return "attendant/settings.html";
  }

  function topbarHTML() {
    var profileLabel = role === "customer" ? "Profile" : "View profile";
    var profileIcon = "fa-user";
    var home = SC.url(roleMeta.home);
    var midCrumb = activeKey !== (navGroups[0] && navGroups[0].items[0] && navGroups[0].items[0].key)
      ? '<a href="' + home + '" class="crumb-mid">' + SC.escape(roleMeta.console) + "</a>" +
        '<i class="fa-solid fa-chevron-right sep" aria-hidden="true"></i>'
      : "";

    return (
      '<header class="app-topbar">' +
      '<button class="icon-btn mobile-menu-btn" id="mobile-menu" type="button" aria-label="Open navigation" aria-controls="app-sidebar" aria-expanded="false">' +
      '<i class="fa-solid fa-bars" aria-hidden="true"></i></button>' +
      '<nav class="topbar-crumbs" aria-label="Breadcrumb">' +
      '<a href="' + home + '" class="home-crumb" aria-label="' + SC.escape(roleMeta.console) + ' home"><i class="fa-solid fa-house" aria-hidden="true"></i></a>' +
      '<i class="fa-solid fa-chevron-right sep" aria-hidden="true"></i>' +
      midCrumb +
      '<span class="current" aria-current="page">' + SC.escape(title) + "</span>" +
      "</nav>" +
      '<div class="topbar-actions">' +
      '<button class="topbar-search" id="cmd-trigger" type="button" aria-label="Search and jump to pages">' +
      '<i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><span>Search or jump to…</span><kbd>Ctrl K</kbd></button>' +
      '<div class="dropdown" id="notif-wrap">' + notifButtonHTML() +
      '<div class="dropdown-menu dropdown-menu-end notif-menu" id="notif-menu">' + notifInner() + "</div></div>" +
      '<div class="dropdown">' +
      '<button class="topbar-user" type="button" data-bs-toggle="dropdown" aria-expanded="false">' +
      '<span class="avatar avatar-sm dark" aria-hidden="true"><i class="fa-solid fa-user"></i></span>' +
      '<span class="d-none d-sm-block"><span class="u-name">' + SC.escape(user.name) + "</span></span>" +
      '<i class="fa-solid fa-chevron-down text-faint" style="font-size:.55rem" aria-hidden="true"></i>' +
      '<span class="visually-hidden">Account menu</span>' +
      "</button>" +
      '<ul class="dropdown-menu dropdown-menu-end" style="min-width:230px">' +
      '<li><span class="dropdown-header">' + SC.escape(roleMeta.label) + "</span></li>" +
      '<li><a class="dropdown-item" href="' + SC.url(profileHref()) + '"><i class="fa-solid ' + profileIcon + ' me-2 text-faint"></i>' + profileLabel + "</a></li>" +
      '<li><hr class="dropdown-divider"></li>' +
      '<li><button class="dropdown-item text-danger" type="button" data-action="logout"><i class="fa-solid fa-arrow-right-from-bracket me-2"></i>Sign out</button></li>' +
      "</ul></div>" +
      "</div></header>"
    );
  }

  /* --------------------------------------------------------------- mounting */

  var shell = document.getElementById("shell");
  if (!shell) return;
  shell.innerHTML = sidebarHTML() + topbarHTML();

  var overlay = document.getElementById("sidebar-overlay");
  overlay.hidden = false;

  var app = document.getElementById("app");
  if (app) app.classList.add("app-main");

  document.body.classList.add("app-body");

  /* Collapse state — desktop only, persisted */
  try {
    if (window.innerWidth >= 992 && localStorage.getItem(SIDEBAR_KEY) === "collapsed") {
      document.body.classList.add("sidebar-collapsed");
    }
  } catch (e) { /* ignore */ }

  var toggle = document.getElementById("sidebar-toggle");
  function syncToggleLabel() {
    if (!toggle) return;
    var collapsed = document.body.classList.contains("sidebar-collapsed");
    toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    toggle.setAttribute("aria-label", collapsed ? "Expand navigation" : "Collapse navigation");
  }
  syncToggleLabel();

  if (toggle) {
    toggle.addEventListener("click", function () {
      var collapsed = document.body.classList.toggle("sidebar-collapsed");
      try { localStorage.setItem(SIDEBAR_KEY, collapsed ? "collapsed" : "expanded"); } catch (e) { /* ignore */ }
      syncToggleLabel();
      hideTooltip();
    });
  }

  /* Mobile drawer */
  var mobileBtn = document.getElementById("mobile-menu");
  function openDrawer() {
    document.body.classList.add("sidebar-open");
    if (mobileBtn) mobileBtn.setAttribute("aria-expanded", "true");
  }
  function closeDrawer() {
    document.body.classList.remove("sidebar-open");
    if (mobileBtn) mobileBtn.setAttribute("aria-expanded", "false");
  }
  if (mobileBtn) mobileBtn.addEventListener("click", openDrawer);
  if (overlay) overlay.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeDrawer();
  });
  SC.$$(".sidebar-nav a").forEach(function (link) {
    link.addEventListener("click", closeDrawer);
  });
  window.addEventListener("resize", function () {
    if (window.innerWidth >= 992) closeDrawer();
  });

  /* Collapsed nav tooltips */
  var tooltipEl = document.createElement("div");
  tooltipEl.className = "nav-tooltip";
  tooltipEl.setAttribute("role", "tooltip");
  tooltipEl.setAttribute("aria-hidden", "true");
  document.body.appendChild(tooltipEl);

  function hideTooltip() { tooltipEl.classList.remove("show"); }

  function showTooltip(link) {
    if (!document.body.classList.contains("sidebar-collapsed")) return;
    if (window.innerWidth < 992) return;
    var label = link.querySelector(".nav-label");
    if (!label) return;
    tooltipEl.textContent = label.textContent;
    tooltipEl.style.visibility = "hidden";
    tooltipEl.classList.add("show");
    var r = link.getBoundingClientRect();
    var t = tooltipEl.getBoundingClientRect();
    tooltipEl.style.left = Math.round(r.right + 10) + "px";
    var top = Math.round(r.top + r.height / 2 - t.height / 2);
    tooltipEl.style.top = Math.max(8, top) + "px";
    tooltipEl.style.visibility = "";
  }

  SC.$$(".sidebar-nav a").forEach(function (link) {
    link.addEventListener("mouseenter", function () { showTooltip(link); });
    link.addEventListener("mouseleave", hideTooltip);
    link.addEventListener("focus", function () { showTooltip(link); });
    link.addEventListener("blur", hideTooltip);
  });

  /* Notification refreshing ------------------------------------------------ */

  function refreshNotifications() {
    var menu = document.getElementById("notif-menu");
    if (menu) menu.innerHTML = notifInner();
    var wrap = document.getElementById("notif-wrap");
    if (wrap) {
      var oldBtn = wrap.querySelector("button.icon-btn");
      var temp = document.createElement("div");
      temp.innerHTML = notifButtonHTML();
      var newBtn = temp.firstElementChild;
      if (oldBtn && newBtn) {
        oldBtn.innerHTML = newBtn.innerHTML;
        oldBtn.setAttribute("aria-label", newBtn.getAttribute("aria-label"));
      }
    }
    syncToggleLabel();
  }

  document.addEventListener("click", function (e) {
    var markAll = e.target.closest("#mark-all-read");
    if (markAll) {
      SC.flows.markAllRead(user).then(function () {
        refreshNotifications();
        SC.ui.toast("Notifications cleared", "All alerts marked as read.");
      }).catch(function (error) {
        SC.ui.toast("Could not update notifications", error.message, "error");
      });
      return;
    }
    var logout = e.target.closest('[data-action="logout"]');
    if (logout) {
      e.preventDefault();
      SC.auth.logout();
      return;
    }
    var notifLink = e.target.closest("[data-notif-id]");
    if (notifLink) {
      var id = notifLink.getAttribute("data-notif-id");
      var n = SC.store.get("notifications", id);
      if (n && !n.read) {
        SC.flows.markRead(id).then(refreshNotifications).catch(function (error) {
          SC.ui.toast("Could not update notification", error.message, "error");
        });
      }
    }
  });

  document.addEventListener("sc:datachanged", function (e) {
    var c = e.detail && e.detail.collection;
    if (c === "notifications" || c === "applications" || c === "accounts") refreshNotifications();
  });

  /* Command palette */
  if (SC.ui && SC.ui.initCommandPalette) {
    SC.ui.initCommandPalette({ role: role, user: user });
  }

  /* Page script hook */
  document.dispatchEvent(new CustomEvent("sc:shellready", { detail: { user: user, role: role, page: pageKey } }));
  }
})();
