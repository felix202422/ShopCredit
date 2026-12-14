/* ==========================================================================
   ShopCredit — global configuration, routing metadata, nav definitions
   Loaded first on every page.
   ========================================================================== */

(function () {
  var SC = (window.SC = window.SC || {});

  /* Resolve the project root from this script's own URL so all generated
     links work from sub-folders on both file:// and http://. */
  var script = document.currentScript;
  var src = script ? script.src : "";
  var marker = "/assets/js/";
  var idx = src.indexOf(marker);
  SC.root = idx >= 0 ? src.slice(0, idx) : ".";

  SC.url = function (path) {
    var clean = String(path || "").replace(/^\/+/, "");
    return SC.root + "/" + clean;
  };

  SC.asset = function (path) {
    return SC.url("assets/" + String(path || "").replace(/^\/+/, ""));
  };

  SC.DEFAULT_PASSWORD = "shopcredit";

  SC.brand = {
    name: "ShopCredit",
    tagline: "Credit infrastructure for local commerce",
    email: "hello@shopcredit.co.tz",
    support: "support@shopcredit.co.tz",
    privacy: "privacy@shopcredit.co.tz",
    phone: "+255 715 014 886",
    phoneHref: "tel:+255715014886",
    whatsapp: "https://wa.me/255715014886",
    address: "48 Nyerere Road, Suite 200, Ilala, Dar es Salaam",
    hours: "Mon–Fri, 8:00–18:00 EAT",
    domain: "https://www.shopcredit.co.tz"
  };

  SC.statusMap = {
    pending: { label: "Pending", cls: "is-pending", icon: "fa-hourglass-half" },
    review: { label: "Under review", cls: "is-review", icon: "fa-magnifying-glass" },
    approved: { label: "Approved", cls: "is-approved", icon: "fa-circle-check" },
    rejected: { label: "Rejected", cls: "is-rejected", icon: "fa-circle-xmark" },
    disbursed: { label: "Issued", cls: "is-disbursed", icon: "fa-truck-fast" },
    active: { label: "Active", cls: "is-active", icon: "fa-circle-play" },
    overdue: { label: "Overdue", cls: "is-overdue", icon: "fa-triangle-exclamation" },
    closed: { label: "Closed", cls: "is-closed", icon: "fa-lock" },
    paid: { label: "Paid", cls: "is-paid", icon: "fa-circle-check" },
    suspended: { label: "Suspended", cls: "is-suspended", icon: "fa-ban" },
    inactive: { label: "Inactive", cls: "is-closed", icon: "fa-user-slash" },
    withdrawn: { label: "Withdrawn", cls: "is-closed", icon: "fa-rotate-left" }
  };

  SC.roleMeta = {
    shop: { label: "Merchant", console: "Merchant console", home: "shop/dashboard.html", icon: "fa-store" },
    customer: { label: "Customer", console: "Customer portal", home: "customer/dashboard.html", icon: "fa-user" },
    attendant: { label: "Attendant", console: "Attendant desk", home: "attendant/dashboard.html", icon: "fa-id-badge" },
    admin: { label: "Administrator", console: "Platform control", home: "admin/dashboard.html", icon: "fa-shield-halved" }
  };

  /* Authenticated navigation --------------------------------------------- */
  SC.nav = {
    shop: [
      {
        group: "Overview",
        items: [
          { key: "dashboard", label: "Dashboard", icon: "fa-solid fa-gauge-high", href: "shop/dashboard.html" },
          { key: "reports", label: "Reports", icon: "fa-solid fa-chart-pie", href: "shop/reports.html" }
        ]
      },
      {
        group: "Credit desk",
        items: [
          { key: "applications", label: "Applications", icon: "fa-solid fa-file-signature", href: "shop/applications.html", badgeKey: "pendingApplications" },
          { key: "accounts", label: "Credit accounts", icon: "fa-solid fa-wallet", href: "shop/credit-accounts.html" },
          { key: "goods", label: "Goods on credit", icon: "fa-solid fa-bag-shopping", href: "shop/goods-credit.html" },
          { key: "cash", label: "Cash loans", icon: "fa-solid fa-money-bill-transfer", href: "shop/cash-loans.html" },
          { key: "repayments", label: "Repayments", icon: "fa-solid fa-hand-holding-dollar", href: "shop/repayments.html" },
          { key: "overdue", label: "Overdue accounts", icon: "fa-solid fa-triangle-exclamation", href: "shop/overdue.html", badgeKey: "overdueAccounts" },
          { key: "receipts", label: "Receipts", icon: "fa-regular fa-receipt", href: "shop/receipts.html" }
        ]
      },
      {
        group: "People",
        items: [
          { key: "customers", label: "Customers", icon: "fa-solid fa-users", href: "shop/customers.html" },
          { key: "attendants", label: "Attendants", icon: "fa-solid fa-user-tie", href: "shop/attendants.html" }
        ]
      },
      {
        group: "Workspace",
        items: [
          { key: "settings", label: "Settings", icon: "fa-solid fa-gear", href: "shop/settings.html" }
        ]
      }
    ],
    customer: [
      {
        group: "Overview",
        items: [
          { key: "dashboard", label: "Dashboard", icon: "fa-solid fa-gauge-high", href: "customer/dashboard.html" }
        ]
      },
      {
        group: "Discover",
        items: [
          { key: "shops", label: "Available shops", icon: "fa-solid fa-shop", href: "customer/shops.html" },
          { key: "apply", label: "Apply for credit", icon: "fa-solid fa-file-circle-plus", href: "customer/apply-credit.html" }
        ]
      },
      {
        group: "My credit",
        items: [
          { key: "applications", label: "My applications", icon: "fa-solid fa-file-lines", href: "customer/applications.html", badgeKey: "pendingApplications" },
          { key: "accounts", label: "My credit accounts", icon: "fa-solid fa-wallet", href: "customer/credit-accounts.html" },
          { key: "repayments", label: "Repayment history", icon: "fa-solid fa-clock-rotate-left", href: "customer/repayments.html" },
          { key: "receipts", label: "Receipts", icon: "fa-regular fa-receipt", href: "customer/receipts.html" }
        ]
      },
    ],
    attendant: [
      {
        group: "Daily work",
        items: [
          { key: "dashboard", label: "Dashboard", icon: "fa-solid fa-gauge-high", href: "attendant/dashboard.html" },
          { key: "customers", label: "Customers", icon: "fa-solid fa-users", href: "attendant/customers.html" },
          { key: "issuance", label: "Credit issuance", icon: "fa-solid fa-truck-fast", href: "attendant/issue-credit.html", badgeKey: "approvedApplications" },
          { key: "repayments", label: "Repayments", icon: "fa-solid fa-hand-holding-dollar", href: "attendant/repayments.html" },
          { key: "transactions", label: "Transactions", icon: "fa-solid fa-arrow-right-arrow-left", href: "attendant/transactions.html" }
        ]
      }
    ],
    admin: [
      {
        group: "Overview",
        items: [
          { key: "dashboard", label: "Dashboard", icon: "fa-solid fa-gauge-high", href: "admin/dashboard.html" },
          { key: "reports", label: "Reports", icon: "fa-solid fa-chart-pie", href: "admin/reports.html" }
        ]
      },
      {
        group: "Platform",
        items: [
          { key: "shops", label: "Shops", icon: "fa-solid fa-store", href: "admin/shops.html" },
          { key: "users", label: "Users", icon: "fa-solid fa-user-group", href: "admin/users.html" },
          { key: "logs", label: "Activity logs", icon: "fa-solid fa-list-check", href: "admin/activity-logs.html" }
        ]
      },
      {
        group: "System",
        items: [
          { key: "settings", label: "System settings", icon: "fa-solid fa-gear", href: "admin/settings.html" }
        ]
      }
    ]
  };

  /* Parent page for detail routes (used for breadcrumb + active nav) */
  SC.detailParents = {
    "shop/customer-details.html": "customers",
    "shop/application-details.html": "applications",
    "shop/credit-details.html": "accounts",
    "shop/payment-details.html": "repayments",
    "customer/shop-details.html": "shops",
    "customer/application-details.html": "applications",
    "customer/credit-details.html": "accounts",
    "admin/shop-details.html": "shops"
  };

  /* Public site navigation ------------------------------------------------ */
  SC.publicNav = [
    { label: "Home", href: "index.html", key: "home" },
    { label: "About", href: "about.html", key: "about" },
    { label: "Platform", href: "platform-overview.html", key: "platform" },
    { label: "Features", href: "features.html", key: "features" },
    { label: "How it works", href: "how-it-works.html", key: "how" },
    { label: "Contact", href: "contact.html", key: "contact" }
  ];

  SC.footerNav = {
    Platform: [
      { label: "Overview", href: "platform-overview.html" },
      { label: "Features", href: "features.html" },
      { label: "How it works", href: "how-it-works.html" },
      { label: "For shops", href: "register-shop.html" },
      { label: "For customers", href: "register-customer.html" }
    ],
    Company: [
      { label: "About us", href: "about.html" },
      { label: "Contact", href: "contact.html" },
      { label: "Careers", href: "contact.html" },
      { label: "Press", href: "contact.html" }
    ],
    Resources: [
      { label: "Help centre", href: "contact.html" },
      { label: "Credit guide", href: "how-it-works.html" },
      { label: "Security", href: "features.html#security" },
      { label: "System status", href: "contact.html" }
    ]
  };

  SC.socials = [
    { name: "Facebook", icon: "fa-brands fa-facebook-f", cls: "facebook", href: "https://facebook.com" },
    { name: "Instagram", icon: "fa-brands fa-instagram", cls: "instagram", href: "https://instagram.com" },
    { name: "LinkedIn", icon: "fa-brands fa-linkedin-in", cls: "linkedin", href: "https://linkedin.com" },
    { name: "X", icon: "fa-brands fa-x-twitter", cls: "x", href: "https://x.com" },
    { name: "YouTube", icon: "fa-brands fa-youtube", cls: "youtube", href: "https://youtube.com" },
    { name: "WhatsApp", icon: "fa-brands fa-whatsapp", cls: "whatsapp", href: "https://wa.me/255715014886" }
  ];

  SC.currency = function () {
    return "TZS";
  };

  SC.currencyLabel = function () {
    return "TZS";
  };

  SC.money = function (value, opts) {
    var n = Number(value) || 0;
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: SC.currency(),
      minimumFractionDigits: opts && opts.cents === false ? 0 : 2,
      maximumFractionDigits: opts && opts.cents === false ? 0 : 2
    }).format(n);
  };

  SC.compactMoney = function (value) {
    var n = Number(value) || 0;
    if (Math.abs(n) >= 1000000) return SC.money(n / 1000000, { cents: false }) + "m";
    if (Math.abs(n) >= 1000) return SC.money(n / 1000, { cents: false }) + "k";
    return SC.money(n, { cents: false });
  };
})();
