/* ==========================================================================
   ShopCredit — UI toolkit
   Small render helpers, modals, toasts, receipts, printing, command palette.
   ========================================================================== */

(function () {
  var SC = window.SC;

  var ui = (SC.ui = {});

  /* ------------------------------------------------------------------ brand */

  ui.logoMark = function () {
    return (
      '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">' +
      '<path d="M24.5 9.6C22.9 7.9 20.6 7 18 7c-4.1 0-7 2.1-7 5.3 0 3.1 2.5 4.4 6.3 5.1 3.4.6 4.8 1.3 4.8 2.6 0 1.5-1.7 2.4-4.2 2.4-2.6 0-4.6-.9-6.2-2.4" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>' +
      '<path d="M18 4.2v23.6" stroke="#57aa83" stroke-width="2.1" stroke-linecap="round"/>' +
      "</svg>"
    );
  };

  ui.brand = function (opts) {
    opts = opts || {};
    var tag = opts.href ? "a" : "div";
    return (
      "<" + tag + (opts.href ? ' href="' + opts.href + '"' : "") + ' class="brand">' +
      '<span class="brand-mark">' + ui.logoMark() + "</span>" +
      "<span><span class=\"brand-word\">Shop<em>Credit</em></span>" +
      (opts.sub === false ? "" : '<span class="brand-sub">' + SC.escape(opts.sub || "Credit infrastructure") + "</span>") +
      "</span></" + tag + ">"
    );
  };

  /* ---------------------------------------------------------------- avatars */

  ui.avatar = function (name, opts) {
    opts = opts || {};
    var cls = ["avatar"];
    if (opts.size) cls.push("avatar-" + opts.size);
    if (opts.square) cls.push("square");
    var tone = opts.tone;
    if (tone === undefined) tone = SC.avatarClass(name);
    if (tone) cls.push(tone);
    return (
      '<span class="' + cls.join(" ") + '" aria-hidden="true">' +
      SC.escape(SC.initials(name)) +
      "</span>"
    );
  };

  ui.avatarStack = function (names, max) {
    var shown = (names || []).slice(0, max || 3);
    return (
      '<div class="avatar-group">' +
      shown.map(function (n) { return ui.avatar(n, { size: "sm" }); }).join("") +
      (names.length > shown.length
        ? '<span class="avatar avatar-sm" aria-hidden="true">+' + (names.length - shown.length) + "</span>"
        : "") +
      "</div>"
    );
  };

  ui.person = function (name, sub, opts) {
    opts = opts || {};
    return (
      '<div class="table-person">' +
      ui.avatar(name, { size: opts.size || "sm", tone: opts.tone }) +
      "<div><div class=\"cell-title\">" + SC.escape(name || "—") + "</div>" +
      (sub ? '<div class="cell-sub">' + SC.escape(sub) + "</div>" : "") +
      "</div></div>"
    );
  };

  /* ---------------------------------------------------------------- badges */

  ui.statusBadge = function (status) {
    var meta = SC.statusMap[status] || { label: SC.titleCase(status || "unknown"), cls: "is-closed" };
    return '<span class="badge-status ' + meta.cls + '">' + SC.escape(meta.label) + "</span>";
  };

  ui.typeBadge = function (type) {
    if (type === "goods") {
      return '<span class="badge-type goods"><i class="fa-solid fa-bag-shopping" aria-hidden="true"></i>Goods</span>';
    }
    return '<span class="badge-type cash"><i class="fa-solid fa-money-bill-wave" aria-hidden="true"></i>Cash</span>';
  };

  ui.methodLabel = function (method) {
    return { cash: "Cash", mobile: "Mobile money", bank: "Bank transfer", card: "Card" }[method] || SC.titleCase(method || "—");
  };

  ui.methodIcon = function (method) {
    return { cash: "fa-money-bill", mobile: "fa-mobile-screen", bank: "fa-building-columns", card: "fa-credit-card" }[method] || "fa-wallet";
  };

  ui.methodBadge = function (method) {
    return (
      '<span class="chip"><i class="fa-solid ' + ui.methodIcon(method) + '" aria-hidden="true"></i>' +
      SC.escape(ui.methodLabel(method)) + "</span>"
    );
  };

  /* ------------------------------------------------------------- primitives */

  ui.progress = function (percent, tone) {
    var pct = SC.clamp(Math.round(Number(percent) || 0), 0, 100);
    return (
      '<div class="repayment-meter"><div class="progress">' +
      '<div class="progress-bar ' + (tone || "") + '" style="width:' + pct + '%"></div>' +
      '</div><span class="pct">' + pct + "%</span></div>"
    );
  };

  ui.stars = function (rating) {
    var value = Number(rating) || 0;
    var full = Math.round(value);
    var stars = "";
    for (var i = 1; i <= 5; i++) {
      stars += '<i class="fa-' + (i <= full ? "solid" : "regular") + ' fa-star" aria-hidden="true"></i>';
    }
    return '<span class="rating">' + stars + '<span class="score">' + value.toFixed(1) + "</span></span>";
  };

  ui.btn = function (opts) {
    opts = opts || {};
    var cls = ["btn", opts.variant || "btn-outline-brand"];
    if (opts.size) cls.push("btn-" + opts.size);
    var inner = (opts.icon ? '<i class="' + opts.icon + '" aria-hidden="true"></i>' : "") + (opts.label || "");
    if (opts.href) {
      return '<a class="' + cls.join(" ") + '" href="' + opts.href + '"' + (opts.attrs || "") + ">" + inner + "</a>";
    }
    return '<button type="' + (opts.type || "button") + '" class="' + cls.join(" ") + '"' + (opts.attrs || "") + ">" + inner + "</button>";
  };

  ui.stat = function (opts) {
    opts = opts || {};
    return (
      '<div class="stat-card">' +
      '<div class="sc-top"><span class="sc-label">' + SC.escape(opts.label) + "</span>" +
      (opts.icon ? '<span class="sc-icon ' + (opts.tone || "") + '"><i class="' + opts.icon + '" aria-hidden="true"></i></span>' : "") +
      "</div>" +
      '<div class="sc-value">' + (opts.value == null ? "—" : opts.value) + "</div>" +
      (opts.meta ? '<div class="sc-meta">' + opts.meta + "</div>" : "") +
      "</div>"
    );
  };

  ui.pageHead = function (opts) {
    opts = opts || {};
    var actions = "";
    if (opts.actions) {
      if (Array.isArray(opts.actions)) actions = opts.actions.join("");
      else actions = opts.actions;
      actions = '<div class="ph-actions">' + actions + "</div>";
    }
    return (
      '<div class="page-head">' +
      "<div>" +
      (opts.kicker ? '<div class="ph-kicker">' + SC.escape(opts.kicker) + "</div>" : "") +
      '<h1 class="ph-title">' + (opts.title || "") + "</h1>" +
      (opts.sub ? '<p class="ph-sub">' + opts.sub + "</p>" : "") +
      "</div>" + actions +
      "</div>"
    );
  };

  ui.empty = function (opts) {
    opts = opts || {};
    return (
      '<div class="empty-state">' +
      '<div class="es-icon"><i class="' + (opts.icon || "fa-solid fa-inbox") + '" aria-hidden="true"></i></div>' +
      "<h3>" + SC.escape(opts.title || "Nothing here yet") + "</h3>" +
      "<p>" + SC.escape(opts.text || "Records will appear here once they are created.") + "</p>" +
      (opts.action || "") +
      "</div>"
    );
  };

  ui.callout = function (message, tone, icon) {
    var icons = { good: "fa-circle-check", warn: "fa-triangle-exclamation", danger: "fa-circle-exclamation", info: "fa-circle-info" };
    return (
      '<div class="callout ' + (tone || "") + '">' +
      '<i class="fa-solid ' + (icon || icons[tone] || "fa-circle-info") + '" aria-hidden="true"></i>' +
      "<div>" + message + "</div></div>"
    );
  };

  ui.metaList = function (pairs) {
    return (
      '<dl class="meta-list">' +
      pairs.map(function (p) {
        return "<dt>" + SC.escape(p[0]) + "</dt><dd>" + (p[2] ? p[1] : SC.escape(p[1] == null ? "—" : p[1])) + "</dd>";
      }).join("") +
      "</dl>"
    );
  };

  ui.detailRows = function (rows) {
    return (
      '<div class="detail-list">' +
      rows.map(function (r) {
        return (
          '<div class="detail-row"><span class="dr-label">' + SC.escape(r[0]) + "</span>" +
          '<span class="dr-value">' + (r[2] ? r[1] : SC.escape(r[1] == null ? "—" : r[1])) + "</span></div>"
        );
      }).join("") +
      "</div>"
    );
  };

  ui.segmented = function (options, active, name) {
    return (
      '<div class="segmented" role="group" aria-label="' + SC.escape(name || "View") + '">' +
      options.map(function (o) {
        var value = o.value != null ? o.value : o;
        var label = o.label != null ? o.label : o;
        return '<button type="button" class="' + (value === active ? "active" : "") +
          '" data-value="' + SC.escape(value) + '">' +
          (o.icon ? '<i class="' + o.icon + '" aria-hidden="true"></i>' : "") +
          SC.escape(label) + "</button>";
      }).join("") +
      "</div>"
    );
  };

  /* ------------------------------------------------------------------ toasts */

  ui.toast = function (title, message, type) {
    var root = document.getElementById("toast-root");
    if (!root) {
      root = document.createElement("div");
      root.id = "toast-root";
      root.className = "toast-root";
      root.setAttribute("aria-live", "polite");
      root.setAttribute("aria-atomic", "true");
      document.body.appendChild(root);
    }
    var icons = { success: "fa-circle-check", error: "fa-circle-exclamation", warning: "fa-triangle-exclamation", info: "fa-circle-info" };
    var el = document.createElement("div");
    el.className = "sc-toast" + (type === "error" ? " is-error" : type === "warning" ? " is-warning" : "");
    el.setAttribute("role", type === "error" ? "alert" : "status");
    el.innerHTML =
      '<span class="t-icon"><i class="fa-solid ' + (icons[type] || icons.success) + '" aria-hidden="true"></i></span>' +
      '<div class="t-body"><div class="t-title">' + SC.escape(title) + "</div>" +
      (message ? '<div class="t-msg">' + SC.escape(message) + "</div>" : "") +
      "</div>" +
      '<button type="button" class="t-close" aria-label="Dismiss notification"><i class="fa-solid fa-xmark"></i></button>';
    root.appendChild(el);

    var timer = setTimeout(dismiss, 4800);
    function dismiss() {
      clearTimeout(timer);
      el.classList.add("is-out");
      setTimeout(function () { el.remove(); }, 260);
    }
    el.querySelector(".t-close").addEventListener("click", dismiss);
  };

  /* ------------------------------------------------------------------ modals */

  ui.modal = function (opts) {
    opts = opts || {};
    var root = document.getElementById("modal-root") || document.body;
    var el = document.createElement("div");
    el.className = "modal fade";
    el.tabIndex = -1;
    el.setAttribute("aria-hidden", "true");
    el.setAttribute("aria-labelledby", "sc-modal-title");
    var dialogClass = "modal-dialog modal-dialog-centered";
    if (opts.size) dialogClass += " modal-" + opts.size;
    if (opts.scrollable) dialogClass += " modal-dialog-scrollable";
    el.innerHTML =
      '<div class="' + dialogClass + '">' +
      '<div class="modal-content">' +
      (opts.title
        ? '<div class="modal-header"><h2 class="modal-title h5" id="sc-modal-title">' + opts.title + "</h2>" +
          '<button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>'
        : "") +
      '<div class="modal-body">' + (opts.body || "") + "</div>" +
      (opts.footer ? '<div class="modal-footer">' + opts.footer + "</div>" : "") +
      "</div></div>";
    root.appendChild(el);

    var api = {
      el: el,
      body: el.querySelector(".modal-body"),
      footer: el.querySelector(".modal-footer"),
      instance: null,
      hide: function () { if (api.instance) api.instance.hide(); else el.remove(); }
    };

    if (!window.bootstrap || !window.bootstrap.Modal) {
      el.classList.add("show");
      el.style.display = "block";
      el.style.background = "rgba(11,36,27,.45)";
      return api;
    }

    api.instance = window.bootstrap.Modal.getOrCreateInstance(el, {
      backdrop: opts.backdrop === false ? false : true,
      keyboard: opts.keyboard === false ? false : true
    });
    el.addEventListener("hidden.bs.modal", function () {
      el.remove();
      if (opts.onHidden) opts.onHidden();
    });
    if (opts.onShown) {
      el.addEventListener("shown.bs.modal", function () { opts.onShown(api); });
    }
    api.instance.show();
    return api;
  };

  ui.confirm = function (opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var settled = false;
      var tone = opts.tone || "brand";
      var btn = tone === "danger" ? "btn-danger-soft" : tone === "warning" ? "btn-gold" : "btn-brand";
      var api = ui.modal({
        title: opts.title || "Please confirm",
        size: "sm",
        body:
          '<div class="d-flex gap-3 align-items-start">' +
          '<span class="icon-square ' + (tone === "danger" ? "danger" : tone === "warning" ? "sand" : "") + '">' +
          '<i class="fa-solid ' + (opts.icon || "fa-circle-question") + '" aria-hidden="true"></i></span>' +
          '<div><div style="font-size:.9rem;color:var(--ink);line-height:1.55">' + (opts.message || "") + "</div>" +
          (opts.note ? '<div class="text-muted-2 text-small mt-2">' + opts.note + "</div>" : "") +
          "</div></div>",
        footer:
          '<button type="button" class="btn btn-outline-brand btn-sm" data-bs-dismiss="modal">' +
          SC.escape(opts.cancelLabel || "Cancel") + "</button>" +
          '<button type="button" class="btn ' + btn + ' btn-sm" id="sc-confirm-ok">' +
          SC.escape(opts.confirmLabel || "Confirm") + "</button>",
        onShown: function (a) {
          var ok = a.el.querySelector("#sc-confirm-ok");
          if (ok) {
            ok.addEventListener("click", function () {
              settled = true;
              resolve(true);
              a.hide();
            });
          }
        }
      });
      api.el.addEventListener("hidden.bs.modal", function () {
        if (!settled) resolve(false);
      });
    });
  };

  /* ----------------------------------------------------------------- receipt */

  ui.receiptHTML = function (input) {
    var receipt = typeof input === "string" ? SC.data.receipt(input) : input;
    if (!receipt) return ui.empty({ icon: "fa-regular fa-receipt", title: "Receipt not found" });
    var repayment = SC.data.repayment(receipt.repaymentId) || {};
    var account = SC.data.account(receipt.accountId) || {};
    var customer = SC.data.customer(receipt.customerId) || { name: receipt.issuedTo || "Customer" };
    var shop = SC.data.shop(receipt.shopId) || {};
    var settled = Number(receipt.balanceAfter) <= 0.004;

    return (
      '<div class="receipt-doc" id="receipt-document">' +
      '<div class="receipt-head">' +
      '<div style="display:flex;gap:.7rem;align-items:center">' +
      '<span class="brand-mark">' + ui.logoMark() + "</span>" +
      '<div><div class="brand-word">Shop<em>Credit</em></div>' +
      '<div class="brand-sub">Credit infrastructure</div></div></div>' +
      '<div class="r-meta"><strong style="font-size:.82rem;color:var(--ink)">Payment receipt</strong><br>' +
      SC.escape(receipt.ref) + "<br>" + SC.formatDateTime(receipt.date) + "</div>" +
      "</div>" +
      '<div class="receipt-title">Official receipt of payment</div>' +
      '<div class="receipt-grid">' +
      '<div class="receipt-block"><h3>Received from</h3><div>' +
      "<strong>" + SC.escape(customer.name) + "</strong><br>" +
      SC.escape(customer.phone || "") + "<br>" + SC.escape(customer.email || "") +
      "</div></div>" +
      '<div class="receipt-block"><h3>Received by</h3><div>' +
      "<strong>" + SC.escape(shop.name || "ShopCredit merchant") + "</strong><br>" +
      SC.escape(shop.address || "") + (shop.city ? ", " + SC.escape(shop.city) : "") + "<br>" +
      SC.escape(shop.phone || "") +
      "</div></div>" +
      "</div>" +
      '<div class="receipt-grid">' +
      '<div class="receipt-block"><h3>Applied to</h3><div>' +
      "Credit account <span class=\"mono\">" + SC.escape(account.ref || "—") + "</span><br>" +
      (account.type ? ui.typeBadge(account.type) : "") +
      " · " + SC.escape(account.purpose || "Credit facility") +
      "</div></div>" +
      '<div class="receipt-block"><h3>Payment method</h3><div>' +
      SC.escape(ui.methodLabel(receipt.method)) + "<br>" +
      "Recorded by " + SC.escape(receipt.issuedBy || "ShopCredit") + "<br>" +
      "Reference " + SC.escape(repayment.ref || "—") +
      "</div></div>" +
      "</div>" +
      '<table class="receipt-table"><thead><tr><th>Description</th><th class="num">Amount</th></tr></thead><tbody>' +
      "<tr><td>Principal repayment</td><td class=\"num\">" + SC.money(repayment.principalPortion || 0) + "</td></tr>" +
      "<tr><td>Interest / service charge</td><td class=\"num\">" + SC.money(repayment.interestPortion || 0) + "</td></tr>" +
      "</tbody></table>" +
      '<div class="receipt-total"><span class="rt-label">Amount received</span>' +
      '<span class="rt-value">' + SC.money(receipt.amount) + "</span></div>" +
      '<div class="d-flex justify-content-between align-items-end mt-4 gap-3 flex-wrap">' +
      '<div class="receipt-block"><h3>Balance after payment</h3>' +
      "<div><strong>" + SC.money(receipt.balanceAfter) + "</strong>" +
      (settled ? " · Account settled in full" : " · Remaining balance") + "</div></div>" +
      '<span class="receipt-stamp"><i class="fa-solid fa-circle-check" aria-hidden="true"></i>' +
      (settled ? "Paid in full" : "Part payment") + "</span>" +
      "</div>" +
      '<div class="receipt-foot"><span>Thank you for your payment. Keep this receipt for your records.</span>' +
      "<span>" + SC.escape(SC.brand.email) + " · " + SC.escape(SC.brand.phone) + "</span></div>" +
      "</div>"
    );
  };

  ui.receiptModal = function (receipt, title) {
    var api = ui.modal({
      title: title || "Payment receipt",
      body: ui.receiptHTML(receipt),
      footer:
        '<button type="button" class="btn btn-outline-brand btn-sm" data-bs-dismiss="modal">Close</button>' +
        '<button type="button" class="btn btn-brand btn-sm" id="print-receipt-btn"><i class="fa-solid fa-print" aria-hidden="true"></i>Print receipt</button>',
      onShown: function (a) {
        var btn = a.el.querySelector("#print-receipt-btn");
        if (btn) {
          btn.addEventListener("click", function () {
            var doc = a.el.querySelector(".receipt-doc");
            if (doc) ui.printNode(doc);
          });
        }
      }
    });
    api.el.querySelector(".modal-body").style.background = "var(--canvas)";
    api.el.querySelector(".modal-body").style.padding = "1rem";
    return api;
  };

  ui.printNode = function (node) {
    var root = document.getElementById("print-root");
    if (!root) {
      root = document.createElement("div");
      root.id = "print-root";
      document.body.appendChild(root);
    }
    root.innerHTML = node.outerHTML;
    document.body.classList.add("print-mode");
    var cleanup = function () {
      document.body.classList.remove("print-mode");
      root.innerHTML = "";
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 4000);
  };

  ui.printReceipt = function (receipt) {
    var root = document.getElementById("print-root");
    if (!root) {
      root = document.createElement("div");
      root.id = "print-root";
      document.body.appendChild(root);
    }
    root.innerHTML = ui.receiptHTML(receipt);
    document.body.classList.add("print-mode");
    var cleanup = function () {
      document.body.classList.remove("print-mode");
      root.innerHTML = "";
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 4000);
  };

  ui.printPage = function () { window.print(); };

  /* ------------------------------------------------------------------- pager */

  ui.pager = function (el, opts) {
    if (!el) return;
    opts = opts || {};
    var total = opts.total || 0;
    var perPage = opts.perPage || 10;
    var pages = Math.max(1, Math.ceil(total / perPage));
    var page = SC.clamp(opts.page || 1, 1, pages);
    var from = total ? (page - 1) * perPage + 1 : 0;
    var to = Math.min(page * perPage, total);
    var buttons = "";
    var start = Math.max(1, page - 2);
    var end = Math.min(pages, start + 4);
    start = Math.max(1, end - 4);
    for (var i = start; i <= end; i++) {
      buttons += '<button type="button" class="pg-btn ' + (i === page ? "active" : "") + '" data-page="' + i + '"' +
        (i === page ? ' aria-current="page"' : "") + ">" + i + "</button>";
    }
    el.innerHTML =
      '<div class="pg-info">Showing ' + from + "–" + to + " of " + total + "</div>" +
      '<div class="pg-btns">' +
      '<button type="button" class="pg-btn" data-page="' + (page - 1) + '" aria-label="Previous page"' + (page <= 1 ? " disabled" : "") +
      '><i class="fa-solid fa-chevron-left"></i></button>' +
      buttons +
      '<button type="button" class="pg-btn" data-page="' + (page + 1) + '" aria-label="Next page"' + (page >= pages ? " disabled" : "") +
      '><i class="fa-solid fa-chevron-right"></i></button>' +
      "</div>";
    el.querySelectorAll(".pg-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var next = Number(b.getAttribute("data-page"));
        if (next >= 1 && next <= pages && next !== page && opts.onChange) opts.onChange(next);
      });
    });
  };

  /* ---------------------------------------------------------------- exports */

  ui.exportCSV = function (filename, headers, rows) {
    SC.download(filename, SC.toCSV(rows, headers), "text/csv;charset=utf-8");
    ui.toast("Export ready", filename + " has been downloaded.", "success");
  };

  ui.copy = function (text, label) {
    function done() { ui.toast("Copied", (label || "Text") + " copied to your clipboard.", "success"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else {
      fallback();
    }
    function fallback() {
      var t = document.createElement("textarea");
      t.value = text;
      t.style.position = "fixed";
      t.style.opacity = "0";
      document.body.appendChild(t);
      t.select();
      try { document.execCommand("copy"); done(); } catch (e) { ui.toast("Copy failed", "Select and copy manually.", "error"); }
      t.remove();
    }
  };

  /* ------------------------------------------------------- command palette */

  ui.initCommandPalette = function (opts) {
    if (document.getElementById("cmdk-backdrop")) return;
    var role = opts && opts.role;
    var items = [];
    (SC.nav[role] || []).forEach(function (group) {
      group.items.forEach(function (item) {
        items.push({ label: item.label, group: group.group, icon: item.icon, href: SC.url(item.href) });
      });
    });
    items.push({ label: "Public website", group: "General", icon: "fa-solid fa-globe", href: SC.url("index.html") });
    items.push({
      label: "Sign out", group: "Account", icon: "fa-solid fa-arrow-right-from-bracket",
      action: function () { SC.auth.logout(); }
    });

    var backdrop = document.createElement("div");
    backdrop.id = "cmdk-backdrop";
    backdrop.className = "cmdk-backdrop";
    backdrop.innerHTML =
      '<div class="cmdk" role="dialog" aria-modal="true" aria-label="Quick search">' +
      '<div class="cmdk-input"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>' +
      '<input type="text" id="cmdk-input" placeholder="Search pages and actions…" autocomplete="off" aria-label="Search pages and actions">' +
      '<kbd>Esc</kbd></div>' +
      '<div class="cmdk-results" id="cmdk-results"></div>' +
      '<div class="cmdk-foot"><span><i class="fa-solid fa-arrow-up"></i><i class="fa-solid fa-arrow-down"></i> navigate</span><span>↵ open</span><span>Esc close</span></div>' +
      "</div>";
    document.body.appendChild(backdrop);

    var input = backdrop.querySelector("#cmdk-input");
    var results = backdrop.querySelector("#cmdk-results");
    var activeIndex = 0;
    var filtered = items;

    function render() {
      var q = input.value.trim().toLowerCase();
      filtered = items.filter(function (item) {
        return !q || item.label.toLowerCase().indexOf(q) >= 0 || item.group.toLowerCase().indexOf(q) >= 0;
      });
      if (activeIndex >= filtered.length) activeIndex = Math.max(0, filtered.length - 1);
      if (!filtered.length) {
        results.innerHTML = '<div class="cmdk-empty">No matches for “' + SC.escape(input.value) + '”.</div>';
        return;
      }
      results.innerHTML = filtered.map(function (item, i) {
        return '<div class="cmdk-item ' + (i === activeIndex ? "active" : "") + '" data-index="' + i + '" role="button" tabindex="-1">' +
          '<i class="' + item.icon + '" aria-hidden="true"></i>' +
          '<span>' + SC.escape(item.label) + "</span>" +
          '<span class="sub">' + SC.escape(item.group) + "</span></div>";
      }).join("");
      results.querySelectorAll(".cmdk-item").forEach(function (row) {
        row.addEventListener("mouseenter", function () {
          activeIndex = Number(row.getAttribute("data-index"));
          results.querySelectorAll(".cmdk-item").forEach(function (r) { r.classList.remove("active"); });
          row.classList.add("active");
        });
        row.addEventListener("click", function () {
          choose(Number(row.getAttribute("data-index")));
        });
      });
    }

    function choose(i) {
      var item = filtered[i];
      if (!item) return;
      close();
      if (item.action) item.action();
      else if (item.href) window.location.href = item.href;
    }

    function open() {
      backdrop.classList.add("open");
      document.body.style.overflow = "hidden";
      input.value = "";
      activeIndex = 0;
      render();
      setTimeout(function () { input.focus(); }, 30);
    }

    function close() {
      backdrop.classList.remove("open");
      document.body.style.overflow = "";
    }

    document.querySelectorAll("#cmd-trigger").forEach(function (btn) {
      btn.addEventListener("click", open);
    });

    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        backdrop.classList.contains("open") ? close() : open();
        return;
      }
      if (!backdrop.classList.contains("open")) return;
      if (e.key === "Escape") { close(); }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        activeIndex = Math.min(filtered.length - 1, activeIndex + 1);
        render();
        var a = results.querySelector(".cmdk-item.active");
        if (a) a.scrollIntoView({ block: "nearest" });
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        activeIndex = Math.max(0, activeIndex - 1);
        render();
        var b = results.querySelector(".cmdk-item.active");
        if (b) b.scrollIntoView({ block: "nearest" });
      }
      if (e.key === "Enter") { e.preventDefault(); choose(activeIndex); }
    });

    input.addEventListener("input", function () { activeIndex = 0; render(); });
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop) close(); });
    render();
  };

  /* ----------------------------------------------------------- small helpers */

  ui.escapeAttr = SC.escape;
  ui.bookCover = function (name) {
    return '<span class="avatar avatar-lg square dark" aria-hidden="true">' + SC.escape(SC.initials(name)) + "</span>";
  };
  ui.money = SC.money;
  ui.daysOverdue = SC.daysOverdue;

  /* ------------------------------------------------------- loading states */

  /* Thin top-of-page progress bar shown while a page is still loading. */
  ui.initPageProgress = function () {
    if (document.querySelector(".page-progress")) return;
    var bar = document.createElement("div");
    bar.className = "page-progress";
    bar.setAttribute("aria-hidden", "true");
    document.body.appendChild(bar);
    void bar.offsetWidth;
    bar.style.opacity = "1";
    bar.style.width = "58%";
    function finish() {
      bar.style.width = "100%";
      window.setTimeout(function () {
        bar.style.opacity = "0";
        window.setTimeout(function () { if (bar.parentNode) bar.parentNode.removeChild(bar); }, 420);
      }, 260);
    }
    if (document.readyState === "complete") finish();
    else window.addEventListener("load", finish);
  };
  ui.initPageProgress();
})();
