/* Generate the authenticated HTML shells for ShopCredit.
   Run: node tools/generate-pages.js
   Each page is a thin shell; the role script renders its content. */

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");

const pages = {
  shop: [
    ["dashboard", "Dashboard", ""],
    ["reports", "Reports", ""],
    ["applications", "Applications", ""],
    ["credit-accounts", "Credit accounts", ""],
    ["goods-credit", "Goods on credit", ""],
    ["cash-loans", "Cash loans", ""],
    ["repayments", "Repayments", ""],
    ["overdue", "Overdue accounts", ""],
    ["receipts", "Receipts", ""],
    ["customers", "Customers", ""],
    ["attendants", "Attendants", ""],
    ["shop-profile", "Shop profile", ""],
    ["notifications", "Notifications", ""],
    ["settings", "Settings", ""],
    ["customer-details", "Customer profile", "customers"],
    ["application-details", "Application details", "applications"],
    ["credit-details", "Credit account", "accounts"],
    ["payment-details", "Payment details", "repayments"]
  ],
  customer: [
    ["dashboard", "Dashboard", ""],
    ["shops", "Available shops", ""],
    ["apply-credit", "Apply for credit", ""],
    ["applications", "My applications", ""],
    ["credit-accounts", "My credit accounts", ""],
    ["repayments", "Repayment history", ""],
    ["receipts", "Receipts", ""],
    ["notifications", "Notifications", ""],
    ["profile", "Profile", ""],
    ["shop-details", "Shop details", "shops"],
    ["application-details", "Application details", "applications"],
    ["credit-details", "Credit account", "accounts"]
  ],
  attendant: [
    ["dashboard", "Dashboard", ""],
    ["customers", "Customers", ""],
    ["issue-credit", "Credit issuance", ""],
    ["repayments", "Repayments", ""],
    ["transactions", "Transactions", ""],
    ["settings", "Profile & settings", ""],
    ["notifications", "Notifications", ""]
  ],
  admin: [
    ["dashboard", "Dashboard", ""],
    ["reports", "Reports", ""],
    ["shops", "Shops", ""],
    ["users", "Users", ""],
    ["activity-logs", "Activity logs", ""],
    ["settings", "System settings", ""],
    ["profile", "Profile", ""],
    ["notifications", "Notifications", ""],
    ["shop-details", "Shop details", "shops"]
  ]
};

const labels = {
  shop: "Merchant console",
  customer: "Customer portal",
  attendant: "Attendant desk",
  admin: "Platform control"
};

function shell(role, page, title, parent) {
  const attrs = [
    'data-role="' + role + '"',
    'data-page="' + page + '"',
    'data-title="' + title + '"'
  ];
  if (parent) attrs.push('data-parent="' + parent + '"');

  const rel = `${role}/${page}.html`;
  const url = `https://www.shopcredit.co.tz/${rel}`;
  const desc = `ShopCredit ${labels[role]} — ${title}.`;

  const head = `  <title>${title} · ShopCredit ${labels[role]}</title>
  <meta name="description" content="${desc}">
  <link rel="canonical" href="${url}">
  <meta name="theme-color" content="#123529">
  <link rel="icon" href="../favicon.ico" sizes="48x48">
  <link rel="icon" type="image/svg+xml" href="../favicon.svg">
  <link rel="icon" type="image/png" sizes="32x32" href="../assets/img/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="../assets/img/favicon-16x16.png">
  <link rel="apple-touch-icon" sizes="180x180" href="../apple-touch-icon.png">
  <link rel="manifest" href="../site.webmanifest">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="ShopCredit">
  <meta property="og:locale" content="en_TZ">
  <meta property="og:title" content="${title} · ShopCredit ${labels[role]}">
  <meta property="og:description" content="${desc}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="https://www.shopcredit.co.tz/assets/img/og-image.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="ShopCredit — credit infrastructure for local commerce">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title} · ShopCredit ${labels[role]}">
  <meta name="twitter:description" content="${desc}">
  <meta name="twitter:image" content="https://www.shopcredit.co.tz/assets/img/og-image.jpg">
  <meta name="twitter:image:alt" content="ShopCredit — credit infrastructure for local commerce">`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
${head}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..700;1,9..144,300..700&family=Inter:wght@300..700&display=swap" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" integrity="sha384-QWTKZyjpPEjISv5WaRU9OFeRpok6YctnYmDr5pNlyT2bRjXh0JMhjY6hW+ALEwIH" crossorigin="anonymous" rel="stylesheet">
  <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" integrity="sha384-PPIZEGYM1v8zp5Py7UjFb79S58UeqCL9pYVnVPURKEqvioPROaVAJKKLzvH2rDnI" crossorigin="anonymous" rel="stylesheet">
  <link rel="stylesheet" href="../assets/css/tokens.css">
  <link rel="stylesheet" href="../assets/css/base.css">
  <link rel="stylesheet" href="../assets/css/layout.css">
  <link rel="stylesheet" href="../assets/css/components.css">
  <link rel="stylesheet" href="../assets/css/pages.css">
  <link rel="stylesheet" href="../assets/css/app.css">
  <link rel="stylesheet" href="../assets/css/print.css">
  <!-- Marks this document as an authenticated console shell: page-loader.js
       raises the overlay from <head> (before first paint) and holds it until
       the page has rendered its real content. -->
  <meta name="sc-shell" content="1">
  <!-- Blocking (not defer): raises the page-transition overlay before this
       page's first paint, so navigation never shows a blank frame. -->
  <script src="../assets/js/core/page-loader.js"></script>
</head>
<body class="app-body" ${attrs.join(" ")}>
  <a class="skip-link" href="#app-content">Skip to content</a>
  <div id="shell"></div>
  <main class="app-main" id="app">
    <div class="app-content" id="app-content"></div>
  </main>
  <div id="modal-root"></div>
  <div id="toast-root" class="toast-root" aria-live="polite" aria-atomic="true"></div>
  <div id="print-root"></div>

  <script defer src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js" integrity="sha384-YvpcrYf0tY3lHB60NNkmXc5s9fDVZLESaAA55NDzOxhy9GkcIdslK1eN7N6jIeHz" crossorigin="anonymous"></script>
  <script defer src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js" integrity="sha384-JUh163oCRItcbPme8pYnROHQMC6fNKTBWtRG3I3I0erJkzNgL7uxKlNwcrcFKeqF" crossorigin="anonymous"></script>
  <script defer src="../assets/js/core/config.js"></script>
  <script defer src="../assets/js/core/utils.js"></script>
  <script defer src="../assets/js/core/seed.js"></script>
  <script defer src="../assets/js/core/store.js"></script>
  <script defer src="../assets/js/core/api.js"></script>
  <script defer src="../assets/js/core/auth.js"></script>
  <script defer src="../assets/js/core/ui.js"></script>
  <script defer src="../assets/js/core/analytics.js"></script>
  <script defer src="../assets/js/components/charts.js"></script>
  <script defer src="../assets/js/core/flows.js"></script>
  <script defer src="../assets/js/pages/app-common.js"></script>
  <script defer src="../assets/js/core/layout.js"></script>
  <script defer src="../assets/js/pages/${role}.js"></script>
</body>
</html>
`;
}

let count = 0;
Object.keys(pages).forEach((role) => {
  const dir = path.join(root, role);
  fs.mkdirSync(dir, { recursive: true });
  pages[role].forEach(([page, title, parent]) => {
    fs.writeFileSync(path.join(dir, page + ".html"), shell(role, page, title, parent), "utf8");
    count += 1;
  });
});

console.log(`Wrote ${count} app shells.`);
