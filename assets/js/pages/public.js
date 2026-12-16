/* ==========================================================================
   ShopCredit — public website
   Shared navigation, footer, editorial page compositions and interactions.
   ========================================================================== */

(function () {
  var SC = window.SC;
  var page = document.body.getAttribute("data-page") || "home";

  function icon(name, cls) {
    return '<i class="' + (cls || "fa-solid") + " " + name + '" aria-hidden="true"></i>';
  }

  /* ------------------------------------------------------------- navigation */

  function navHTML() {
    var links = SC.publicNav.map(function (item) {
      var active = item.key === page ? " active" : "";
      var href = page === "home" ? "#" + item.key : item.href;
      return '<li class="nav-item"><a class="nav-link' + active + '" href="' + href + '"' +
        (active ? ' aria-current="' + (page === "home" ? "location" : "page") + '"' : "") + ">" + item.label + "</a></li>";
    }).join("");

    return (
      '<header class="site-nav' + (page === "home" ? " home-onepage" : "") + '" id="site-header">' +
      '<nav class="navbar navbar-expand-lg" aria-label="Main navigation">' +
      '<div class="container">' +
      SC.ui.brand({ href: "index.html", sub: "Credit infrastructure" }) +
      '<button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#public-nav" aria-controls="public-nav" aria-expanded="false" aria-label="Toggle navigation">' +
      '<i class="fa-solid fa-bars" aria-hidden="true"></i></button>' +
      '<div class="collapse navbar-collapse" id="public-nav">' +
      '<ul class="navbar-nav mx-lg-auto mb-2 mb-lg-0">' + links + "</ul>" +
      '<div class="navbar-cta align-items-center gap-2 flex-shrink-0">' +
      '<a class="btn btn-ghost btn-sm" href="login.html">Sign in</a>' +
      '<div class="dropdown">' +
      '<button class="btn btn-brand btn-sm dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false">Get started</button>' +
      '<ul class="dropdown-menu dropdown-menu-end">' +
      '<li><a class="dropdown-item" href="register-customer.html">' + icon("fa-user", "fa-solid me-2 text-faint") + "I am a customer</a></li>" +
      '<li><a class="dropdown-item" href="register-shop.html">' + icon("fa-store", "fa-solid me-2 text-faint") + "I own a shop</a></li>" +
      '<li><hr class="dropdown-divider"></li>' +
      '<li><a class="dropdown-item" href="login.html">' + icon("fa-arrow-right-to-bracket", "fa-solid me-2 text-faint") + "Sign in to the platform</a></li>" +
      "</ul></div></div></div></div></nav></header>"
    );
  }

  /* ---------------------------------------------------------------- footer */

  function footerHTML() {
    var cols = Object.keys(SC.footerNav).map(function (title) {
      return (
        '<div class="col-6 col-lg-2"><h2 class="footer-head">' + title + "</h2>" +
        SC.footerNav[title].map(function (l) {
          return '<a class="footer-link" href="' + l.href + '">' + l.label + "</a>";
        }).join("") +
        "</div>"
      );
    }).join("");

    var socials = SC.socials.map(function (s) {
      return '<a class="social-link ' + s.cls + '" href="' + s.href + '" target="_blank" rel="noopener" aria-label="ShopCredit on ' + s.name + '">' +
        '<i class="' + s.icon + '" aria-hidden="true"></i></a>';
    }).join("");

    return (
      '<footer class="site-footer">' +
      '<div class="container position-relative">' +
      '<div class="row g-4 g-lg-5">' +
      '<div class="col-lg-4">' +
      SC.ui.brand({ href: "index.html", sub: "Credit infrastructure" }) +
      '<p class="mt-3" style="max-width:38ch">Structured credit for neighbourhood commerce. Built for shops that know their customers, and customers who deserve a fair ledger.</p>' +
      '<div class="footer-contact">' +
      '<a href="tel:+255715014886"><i class="fa-solid fa-phone" aria-hidden="true"></i>' + SC.brand.phone + "</a>" +
      '<a href="mailto:' + SC.brand.email + '"><i class="fa-solid fa-envelope" aria-hidden="true"></i>' + SC.brand.email + "</a>" +
      '<a href="' + SC.brand.whatsapp + '" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i>Chat on WhatsApp · ' + SC.brand.phone + "</a>" +
      '<span><i class="fa-solid fa-location-dot" aria-hidden="true"></i>' + SC.brand.address + "</span>" +
      '<span><i class="fa-solid fa-clock" aria-hidden="true"></i>' + SC.brand.hours + "</span>" +
      "</div>" +
      '<div class="social-row mt-3">' + socials + "</div>" +
      "</div>" +
      '<div class="col-lg-2 col-6"><h2 class="footer-head">Platform</h2>' +
      '<a class="footer-link" href="platform-overview.html">Overview</a>' +
      '<a class="footer-link" href="features.html">Features</a>' +
      '<a class="footer-link" href="how-it-works.html">How it works</a>' +
      '<a class="footer-link" href="register-shop.html">For shops</a>' +
      '<a class="footer-link" href="register-customer.html">For customers</a>' +
      "</div>" +
      '<div class="col-lg-2 col-6"><h2 class="footer-head">Company</h2>' +
      '<a class="footer-link" href="about.html">About us</a>' +
      '<a class="footer-link" href="contact.html">Contact</a>' +
      '<a class="footer-link" href="contact.html">Careers</a>' +
      '<a class="footer-link" href="contact.html">Press</a>' +
      "</div>" +
      '<div class="col-lg-4">' +
      '<h2 class="footer-head">Stay in the loop</h2>' +
      '<p class="mb-2">Monthly notes on fair credit, shop operations and what we are building.</p>' +
      '<form id="newsletter-form" class="d-flex gap-2" novalidate>' +
      '<label class="visually-hidden" for="newsletter-email">Email address</label>' +
      '<input class="form-control form-control-sm" id="newsletter-email" type="email" placeholder="you@gmail.com" required>' +
      '<button class="btn btn-emerald btn-sm flex-shrink-0" type="submit">Subscribe</button>' +
      "</form>" +
      '<div class="text-micro mt-2" style="color:rgba(255,255,255,.35)">No spam. Unsubscribe anytime.</div>' +
      "</div></div>" +
      '<div class="footer-bottom d-flex justify-content-between align-items-center flex-wrap gap-3">' +
      '<span>© <span id="footer-year"></span> ShopCredit. All rights reserved.</span>' +
      '<div class="d-flex gap-4 flex-wrap"><a href="privacy.html" style="color:inherit">Privacy</a><a href="terms.html" style="color:inherit">Terms</a><a href="features.html#security" style="color:inherit">Security</a><a href="#" data-cookie-choices style="color:inherit">Cookie choices</a></div>' +
      "</div></div></footer>"
    );
  }

  /* ------------------------------------------------------------- shared bits */

  function pageHero(opts) {
    var stats = opts.stats
      ? '<div class="ph-stats">' + opts.stats.map(function (s) {
          return '<div><div class="ps-num">' + s[0] + '</div><div class="ps-label">' + s[1] + "</div></div>";
        }).join("") + "</div>"
      : "";
    var cta = opts.cta === false
      ? ""
      : '<div class="ph-cta">' +
        '<a class="btn btn-brand" href="' + (opts.ctaPrimaryHref || "register-shop.html") + '">' + (opts.ctaPrimary || "Get started free") + ' <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>' +
        '<a class="btn btn-outline-brand" href="' + (opts.ctaSecondaryHref || "login.html") + '">' + (opts.ctaSecondary || "Sign in") + "</a>" +
        "</div>";
    return (
      '<header class="page-hero"><div class="container position-relative">' +
      '<div class="ph-crumbs"><a href="index.html">Home</a>' + icon("fa-chevron-right") +
      "<span>" + SC.escape(opts.crumb || opts.title.replace(/<[^>]+>/g, "")) + "</span></div>" +
      '<span class="eyebrow">' + opts.eyebrow + "</span>" +
      "<h1>" + opts.title + "</h1>" +
      '<p class="ph-lead">' + opts.lead + "</p>" +
      cta +
      stats +
      "</div></header>"
    );
  }

  function ctaBand(opts) {
    opts = opts || {};
    return (
      '<section class="section"' + (opts.id ? ' id="' + SC.escape(opts.id) + '"' : "") + '><div class="container">' +
      '<div class="cta-band">' +
      '<span class="eyebrow eyebrow--light">' + (opts.eyebrow || "Start today") + "</span>" +
      "<h2>" + (opts.title || "Bring your credit book into the light.") + "</h2>" +
      "<p>" + (opts.text || "Open an account in under a minute. Explore the full workspace with your team, no setup required.") + "</p>" +
      '<div class="d-flex gap-2 flex-wrap">' +
      '<a class="btn btn-emerald" href="' + (opts.primaryHref || "register-shop.html") + '">' + (opts.primary || "Register your shop") + ' <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>' +
      '<a class="btn btn-light-brand" href="' + (opts.secondaryHref || "login.html") + '">' + (opts.secondary || "Sign in") + "</a>" +
      "</div></div></div></section>"
    );
  }

  function featureCards(items) {
    return (
      '<div class="feature-grid">' + items.map(function (f) {
        return '<div class="feature-card reveal"><div class="fc-icon">' + icon(f.icon) + "</div>" +
          "<h3>" + f.title + "</h3><p>" + f.text + "</p></div>";
      }).join("") + "</div>"
    );
  }

  /* ------------------------------------------------------------------- home */

  function homePage() {
    var hero =
      '<section class="hero" id="home"><div class="container"><div class="hero-grid">' +
      '<div class="hero-copy">' +
      '<span class="eyebrow">Credit infrastructure for local commerce</span>' +
      '<h1>Credit that moves at the speed of your <em>neighbourhood.</em></h1>' +
      '<p class="hero-lead">ShopCredit gives independent shops a structured credit ledger for goods on credit and cash loans — applications, approvals, repayments, receipts and reporting in one calm workspace.</p>' +
      '<div class="hero-actions">' +
      '<a class="btn btn-brand btn-lg" href="register-shop.html">Open a shop account <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>' +
      '<a class="btn btn-outline-brand btn-lg" href="how-it-works.html">See how it works</a>' +
      "</div>" +
      '<div class="hero-note">' + icon("fa-shield-halved") + "No card required · secure by design · cancel anytime</div>" +
      '<div class="hero-proof">' +
      '<div class="hp-item"><div class="hp-num">1,240</div><div class="hp-label">Shops in the pilot</div></div>' +
      '<div class="hp-item"><div class="hp-num">TZS 4.8m</div><div class="hp-label">Credit managed</div></div>' +
      '<div class="hp-item"><div class="hp-num">98.2%</div><div class="hp-label">On-time collection</div></div>' +
      '<div class="hp-item"><div class="hp-num">46k</div><div class="hp-label">Receipts issued</div></div>' +
      "</div></div>" +
      '<div class="hero-media">' +
      '<div class="hero-photo" role="img" aria-label="A shop owner serving a customer across a wooden counter in a neighbourhood store">' +
      '<span class="hero-photo-tag">' + icon("fa-store") + "Mwangaza General Store · Ilala, Dar es Salaam</span>" +
      '<div class="hero-stamp">' + icon("fa-leaf") + "Trusted<br>since 2014</div>" +
      '<div class="hero-widget">' +
      '<div class="hw-top"><span class="hw-label">Credit account · ACC-3042</span>' + SC.ui.statusBadge("active") + "</div>" +
      '<div class="hw-amount">TZS 1,280.50</div>' +
      '<div class="hw-sub">Outstanding balance · next installment in 15 days</div>' +
      '<div class="hw-row">' +
      '<div class="hw-pill"><div class="p-l">Goods</div><div class="p-v">TZS 864.00</div></div>' +
      '<div class="hw-pill gold"><div class="p-l">Cash</div><div class="p-v">TZS 416.50</div></div>' +
      "</div></div></div></div>" +
      "</div></div></section>";

    var trust =
      '<div class="trust-strip"><div class="container"><div class="ts-inner">' +
      '<span class="ts-label">Built for the way shops already work</span>' +
      '<span class="ts-item">' + icon("fa-book-open") + "One shared ledger</span>" +
      '<span class="ts-item">' + icon("fa-bag-shopping") + "Goods &amp; cash separated</span>" +
      '<span class="ts-item">' + icon("fa-print") + "Receipts that print</span>" +
      '<span class="ts-item">' + icon("fa-list-check") + "Full audit trail</span>" +
      "</div></div></div>";

    var editorial =
      '<section class="section" id="about"><div class="container"><div class="editorial-split">' +
      '<div class="reveal"><span class="eyebrow">Why we built this</span>' +
      "<h2>A shopper you know should not have to choose between <em>today and next week.</em></h2>" +
      '<p class="lead-editorial">Informal credit keeps neighbourhood commerce alive. But paper books, chat messages and memory make it fragile — for the shop and for the customer.</p>' +
      '<div class="number-list">' +
      '<div class="nl-item"><div class="nl-num">01</div><div><h3>Credit is already happening</h3><p>Goods on account and small cash advances are how loyal customers bridge a difficult week. The informal ledger is real; it is just invisible.</p></div></div>' +
      '<div class="nl-item"><div class="nl-num">02</div><div><h3>Paper loses money quietly</h3><p>Missed installments, duplicated receipts and forgotten balances erode margin. No one is at fault — the system is.</p></div></div>' +
      '<div class="nl-item"><div class="nl-num">03</div><div><h3>Trust needs structure</h3><p>Clear terms, a written balance and a receipt turn a favour into a fair, repeatable relationship. That is the whole product.</p></div></div>' +
      "</div></div>" +
      '<div class="editorial-figure reveal reveal-d1"><div class="figure-img" role="img" aria-label="Shopkeeper weighing goods for a customer at the counter of a neighbourhood shop" style="background-image:url(\'assets/img/about-community.jpg\')">' +
      '<div class="figure-caption">' + icon("fa-quote-left") + "<div><strong>“The shop is the bank on this street.”</strong>Every credit decision starts with a relationship the platform should protect, not replace.</div></div></div>" +
      '<div class="figure-note"><div class="fn-label">Reconciliation time</div><div class="fn-value">−72%</div><div class="fn-sub">after moving from paper books to ShopCredit</div></div>' +
      "</div></div></div></section>";

    var roles =
      '<section class="section section--canvas" id="platform"><div class="container">' +
      '<div class="section-head section-head--center"><span class="eyebrow">One platform, four clear views</span>' +
      "<h2>Everyone sees exactly what they need.</h2>" +
      "<p>Role-based workspaces keep the credit book coherent without exposing more than each person should see.</p></div>" +
      '<div class="role-grid">' +
      roleCard("fa-store", "Shop owners", "Run the credit book. Review applications, set terms, watch the portfolio and export reports.", "Merchant console", "login.html") +
      roleCard("fa-user", "Customers", "Apply with shops you trust, follow your balance and download every receipt.", "Customer portal", "register-customer.html") +
      roleCard("fa-id-badge", "Attendants", "Serve at the counter. Issue approved credit, record repayments and print receipts.", "Attendant desk", "login.html") +
      roleCard("fa-shield-halved", "Administrators", "Keep the platform sound. Manage shops, users, settings and the audit trail.", "Platform control", "login.html") +
      "</div></div></section>";

    var compare =
      '<section class="section"><div class="container">' +
      '<div class="section-head"><span class="eyebrow">Two products, never blurred</span>' +
      "<h2>Goods credit and cash loans are different. Treat them that way.</h2>" +
      "<p>Separate ledgers, separate limits and separate reporting keep your book honest and your decisions defensible.</p></div>" +
      '<div class="compare-grid">' +
      '<div class="compare-card goods reveal"><div class="cc-head"><div class="cc-icon">' + icon("fa-bag-shopping") + "</div>" +
      "<h3>Goods on credit</h3><div class=\"cc-sub\">The customer takes goods now and pays over an agreed term.</div></div>" +
      '<div class="cc-body"><p>Itemised baskets, quantities and prices are attached to the application. Stock leaves the shelf once, against a named customer and a written plan.</p>' +
      '<ul class="list-check"><li>Itemised basket and unit pricing</li><li>Term aligned to the goods and season</li><li>Issuance recorded against stock</li><li>Goods exposure tracked separately</li></ul>' +
      '<div class="compare-highlight"><span class="ch-l">Best for</span><span class="ch-v">Restocks, equipment, school terms</span></div></div></div>' +
      '<div class="compare-card cash reveal reveal-d1"><div class="cc-head"><div class="cc-icon">' + icon("fa-money-bill-transfer") + "</div>" +
      "<h3>Cash loans</h3><div class=\"cc-sub\">A fixed amount is advanced and repaid on a schedule.</div></div>" +
      '<div class="cc-body"><p>A clear principal, a flat rate and a term. No hidden compounding, no informal renegotiation — just a documented facility with a receipt for every payment.</p>' +
      '<ul class="list-check"><li>Fixed principal and transparent rate</li><li>Affordability reviewed before approval</li><li>Installments tracked to the day</li><li>Cash exposure separated in reports</li></ul>' +
      '<div class="compare-highlight"><span class="ch-l">Best for</span><span class="ch-v">Working capital, fees, emergencies</span></div></div></div>' +
      "</div></div></section>";

    var features =
      '<section class="section section--sand" id="features"><div class="container">' +
      '<div class="section-head section-head--center"><span class="eyebrow">Everything the desk needs</span>' +
      "<h2>Quietly powerful tools, nothing you have to babysit.</h2>" +
      "<p>From the first application to the final receipt, every step is recorded, printable and easy to explain.</p></div>" +
      featureCards([
        { icon: "fa-file-signature", title: "Application intake", text: "Walk-in or portal requests capture the customer, purpose, basket, term and price in one record." },
        { icon: "fa-scale-balanced", title: "Decisions with context", text: "See exposure, repayment history and limits before approving. Record the reason either way." },
        { icon: "fa-arrow-right-arrow-left", title: "Goods and cash, split", text: "Two ledgers that never blur — each with its own exposure, terms and reports." },
        { icon: "fa-hand-holding-dollar", title: "Repayment engine", text: "Allocate every payment to principal and interest, update the balance and issue a receipt." },
        { icon: "fa-print", title: "Receipts and statements", text: "Print or reprint any receipt. Customer statements and reports are print-ready." },
        { icon: "fa-chart-pie", title: "Portfolio reporting", text: "Collections, aging, exposure and shop performance — exportable to CSV for your records." }
      ]) + "</div></section>";

    var steps =
      '<section class="section" id="how"><div class="container">' +
      '<div class="section-head"><span class="eyebrow">The credit loop</span><h2>Four steps, repeated until trust is boring.</h2></div>' +
      '<div class="steps-row">' +
      step("01", "Apply", "A customer requests goods or cash. The shop captures the terms, purpose and basket.") +
      step("02", "Review", "The owner checks exposure and history, then approves or rejects with a recorded reason.") +
      step("03", "Issue", "Approved credit becomes an account. Goods are handed over or cash is disbursed.") +
      step("04", "Repay", "Each payment updates the balance, allocates principal and interest, and prints a receipt.") +
      "</div></div></section>";

    var stats =
      '<section class="section stats-band section--dark"><div class="container position-relative">' +
      '<div class="section-head"><span class="eyebrow eyebrow--light">By the numbers</span>' +
      "<h2>Small shops, serious infrastructure.</h2>" +
      "<p>Metrics from the current ShopCredit pilot, updated monthly.</p></div>" +
      '<div class="sb-grid">' +
      '<div class="sb-item"><div class="sb-num" data-count-to="1240" data-suffix="">0</div><div class="sb-label">Independent shops onboarded</div></div>' +
      '<div class="sb-item"><div class="sb-num"><span>TZS </span><span data-count-to="4.8" data-decimals="1">0</span><span>m</span></div><div class="sb-label">Credit facilitated across the pilot</div></div>' +
      '<div class="sb-item"><div class="sb-num"><span data-count-to="98.2" data-decimals="1">0</span><span>%</span></div><div class="sb-label">Installments collected on time</div></div>' +
      '<div class="sb-item"><div class="sb-num"><span data-count-to="46" data-suffix="k">0</span></div><div class="sb-label">Receipts issued to customers</div></div>' +
      "</div></div></section>";

    var testimonials =
      '<section class="section"><div class="container">' +
      '<div class="section-head section-head--center"><span class="eyebrow">From the counter</span><h2>People who stopped guessing.</h2></div>' +
      '<div class="testimonial-grid">' +
      testimonial("Amina Yusuf", "Owner, Mwangaza General Store", "I used to spend Sunday evening reconstructing the week from notebooks. Now the book is already right. I just open it.", 5) +
      testimonial("Daniel Mwangi", "Customer, Ilala, Dar es Salaam", "I know exactly what I owe and when it is due. The receipt makes it feel official — and it keeps me on time.", 5) +
      testimonial("Grace Njeri", "Attendant, Mwangaza credit desk", "Recording a repayment takes twenty seconds. The receipt prints before the customer finishes putting their wallet away.", 5) +
      "</div></div></section>";

    var security =
      '<section class="section section--canvas"><div class="container"><div class="split-feature">' +
      '<div class="reveal"><span class="eyebrow">Security &amp; trust</span>' +
      "<h2>A ledger you can defend.</h2>" +
      '<p class="lead-editorial">Every approval, issuance, repayment and status change is written to an audit trail with the actor, time and context. Role-based access means an attendant sees the counter, not the whole business.</p>' +
      '<ul class="list-check mt-3">' +
      "<li>Separate permissions for owners, attendants, customers and administrators</li>" +
      "<li>Immutable-style activity log for every sensitive action</li>" +
      "<li>Receipts numbered and tied to a repayment record</li>" +
      "<li>End-to-end encryption on every record</li>" +
      "</ul>" +
      '<a class="btn btn-outline-brand mt-3" href="features.html#security">Explore security features <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>' +
      "</div>" +
      '<div class="sf-media reveal reveal-d1" style="background-image:url(\'assets/img/platform-mobile.jpg\')" role="img" aria-label="Customers at a phone shop counter in a Tanzanian town">' +
      '<div class="sf-float">' + icon("fa-lock") + "Every action logged and attributable</div></div>" +
      "</div></div></section>";

    return hero + trust + editorial + roles + compare + features + steps + stats + testimonials + security + ctaBand({
      id: "contact",
      eyebrow: "Contact the team",
      title: "Let’s talk about your credit desk.",
      text: "Questions about the pilot or ready to get started? Our team is here to help.",
      primary: "Contact us",
      primaryHref: "contact.html",
      secondary: "Open a shop account",
      secondaryHref: "register-shop.html"
    });
  }

  function roleCard(ic, title, text, cue, href) {
    return (
      '<div class="role-card reveal"><div class="rc-icon">' + icon(ic) + "</div>" +
      "<h3>" + title + "</h3><p>" + text + "</p>" +
      '<a class="rc-link" href="' + href + '">' + cue + ' <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a></div>'
    );
  }

  function step(num, title, text) {
    return '<div class="step-item reveal"><div class="st-num">' + num + "</div><h3>" + title + "</h3><p>" + text + "</p></div>";
  }

  function testimonial(name, role, quote, stars) {
    var rating = "";
    for (var i = 0; i < 5; i++) rating += '<i class="fa-solid fa-star" aria-hidden="true"></i>';
    return (
      '<figure class="testimonial reveal"><div class="t-stars" role="img" aria-label="' + stars + ' out of 5 stars">' + rating + "</div>" +
      "<blockquote>“" + quote + "”</blockquote>" +
      '<figcaption class="t-person">' + SC.ui.avatar(name, { size: "sm" }) +
      "<div><div class=\"t-name\">" + name + '</div><div class="t-role">' + role + "</div></div></figcaption></figure>"
    );
  }

  /* ------------------------------------------------------------------ about */

  function aboutPage() {
    return (
      pageHero({
        crumb: "About",
        eyebrow: "Our story",
        title: 'We build the ledger layer for <em>main street.</em>',
        lead: "ShopCredit began with a simple observation: the most important credit relationships in a neighbourhood were the least documented. We are here to change that without changing the relationship.",
        stats: [["2019", "First prototype"], ["1,240", "Shops in pilot"], ["14", "Cities"], ["32", "Team members"]]
      }) +
      '<section class="section"><div class="container"><div class="editorial-split">' +
      '<div class="reveal"><span class="eyebrow">The beginning</span>' +
      "<h2>It started at a counter in <em>Ilala, Dar es Salaam.</em></h2>" +
      '<p class="lead-editorial">Our co-founder spent a week shadowing a general store owner. By Wednesday it was clear that credit was not an edge case — it was the operating system of the shop.</p>' +
      '<p>Customers bought on account, paid in installments, and trusted the owner to remember. The owner trusted a notebook. When the notebook disagreed with memory, the relationship carried the cost.</p>' +
      '<p>We built the first version of ShopCredit to do one thing: keep a truthful, shared record of a credit relationship without adding friction to the counter. Everything else followed.</p>' +
      '<div class="number-list mt-4">' +
      '<div class="nl-item"><div class="nl-num">01</div><div><h3>Relationship first</h3><p>The platform records trust; it does not manufacture it. Shops decide who they serve.</p></div></div>' +
      '<div class="nl-item"><div class="nl-num">02</div><div><h3>Clarity is kindness</h3><p>A written balance and a printed receipt protect both sides of the counter.</p></div></div>' +
      '<div class="nl-item"><div class="nl-num">03</div><div><h3>Small is not simple</h3><p>A corner shop deserves the same rigour as a bank branch — without the bureaucracy.</p></div></div>' +
      "</div></div>" +
      '<div class="editorial-figure reveal reveal-d1"><div class="figure-img" role="img" aria-label="The first ShopCredit pilot: a general store counter in Ilala, Dar es Salaam" style="background-image:url(\'assets/img/about-community.jpg\')">' +
      '<div class="figure-caption">' + icon("fa-location-dot") + "<div><strong>Ilala, Dar es Salaam, first pilot</strong>Ten shops, one shared credit desk, and a very patient owner who let us watch.</div></div></div>" +
      '<div class="figure-note"><div class="fn-label">Since the first pilot</div><div class="fn-value">1,240</div><div class="fn-sub">independent shops now run on ShopCredit</div></div>' +
      "</div></div></div></section>" +

      '<section class="section section--canvas"><div class="container">' +
      '<div class="section-head"><span class="eyebrow">What we believe</span><h2>Four principles, held tightly.</h2></div>' +
      '<div class="value-grid">' +
      valueItem("01", "Dignity by default", "A customer asking for credit is not a risk to be minimised. They are a relationship to be understood.") +
      valueItem("02", "Transparent arithmetic", "Rates, terms and balances are written plainly. If a customer cannot explain the deal, we have not finished the design.") +
      valueItem("03", "The shop owns the decision", "We provide the ledger, the context and the guardrails. The owner decides who to trust.") +
      valueItem("04", "Boring reliability", "The best credit infrastructure is the kind nobody talks about because it simply works every day.") +
      "</div></div></section>" +

      '<section class="section"><div class="container">' +
      '<div class="section-head"><span class="eyebrow">The team</span><h2>Operators, builders and former shopkeepers.</h2>' +
      "<p>We are a small team with an unreasonable attachment to receipts.</p></div>" +
      '<div class="team-grid">' +
      team("Lindiwe Mokoena", "Co-founder & CEO", "Former microfinance operator") +
      team("Tomas Reyes", "Co-founder & CTO", "Payments infrastructure") +
      team("Priya Shah", "Head of Product", "Designed for the counter") +
      team("Noah Bennett", "Head of Merchant Success", "Third-generation shop family") +
      "</div></div></section>" +

      '<section class="section section--sand"><div class="container">' +
      '<div class="section-head"><span class="eyebrow">Milestones</span><h2>The road so far.</h2></div>' +
      '<div class="timeline-roadmap">' +
      milestone("2019", "The notebook study", "A week behind the counter in Ilala, Dar es Salaam makes the case for a shared credit ledger.") +
      milestone("2021", "First ten shops", "A private pilot with ten independent shops and a single-page ledger.") +
      milestone("2023", "Goods and cash separated", "The product splits into two ledgers with distinct reporting, limits and controls.") +
      milestone("2025", "1,240 shops", "ShopCredit expands to fourteen cities with attendant workspaces and print-ready statements.") +
      "</div></div></section>" +
      ctaBand({
        eyebrow: "Join the pilot",
        title: "Put your credit book on firmer ground.",
        primary: "Register your shop",
        primaryHref: "register-shop.html",
        secondary: "Contact the team",
        secondaryHref: "login.html"
      })
    );
  }

  function valueItem(num, title, text) {
    return '<div class="value-item reveal"><div class="v-num">' + num + "</div><h3>" + title + "</h3><p>" + text + "</p></div>";
  }

  function team(name, role, note) {
    return (
      '<div class="team-card reveal">' + SC.ui.avatar(name, { size: "xl" }) +
      '<div class="tm-name">' + name + '</div><div class="tm-role">' + role + "</div>" +
      '<div class="text-micro text-faint mt-2">' + note + "</div></div>"
    );
  }

  function milestone(year, title, text) {
    return (
      '<div class="tr-item"><div class="tr-label">' + year + "</div><h3>" + title + "</h3><p>" + text + "</p></div>"
    );
  }

  /* --------------------------------------------------------------- platform */

  function platformPage() {
    var mock =
      '<div class="mock-grid">' +
      '<div class="mock-frame reveal">' +
      '<div class="mock-bar"><span></span><span></span><span></span><div class="mock-url"></div></div>' +
      '<div class="mock-body"><div class="mock-side">' +
      '<div class="ms-logo"></div>' +
      '<div class="ms-item active"></div><div class="ms-item"></div><div class="ms-item"></div><div class="ms-item"></div><div class="ms-item"></div><div class="ms-item"></div>' +
      "</div>" +
      '<div class="mock-main">' +
      '<div class="mock-head"><div class="mh-1"></div></div>' +
      '<div class="mock-cards"><div class="mock-card"><div class="mc-label"></div><div class="mc-value"></div></div>' +
      '<div class="mock-card"><div class="mc-label"></div><div class="mc-value"></div></div>' +
      '<div class="mock-card"><div class="mc-label"></div><div class="mc-value"></div></div></div>' +
      '<div class="mock-chart"><span style="height:38%"></span><span style="height:52%"></span><span style="height:44%"></span><span style="height:66%"></span><span style="height:58%"></span><span style="height:72%"></span><span style="height:64%"></span><span style="height:86%"></span><span style="height:78%"></span><span style="height:92%"></span></div>' +
      '<div class="mock-table"><div></div><div></div><div></div><div></div><div></div></div>' +
      "</div></div></div>" +
      '<div class="reveal reveal-d1">' +
      '<div class="mock-float"><div class="mf-top"><span class="icon-square">' + icon("fa-check") + '</span><div><div class="mf-title">Application approved</div><div class="mf-sub">Faith Achieng · TZS 211.00</div></div></div>' +
      '<div class="mini-note">' + icon("fa-clock") + "Decision recorded 2 minutes ago</div></div>" +
      '<div class="mock-float"><div class="mf-top"><span class="icon-square sand">' + icon("fa-receipt") + '</span><div><div class="mf-title">Receipt RCT-7018</div><div class="mf-sub">TZS 180.00 · Cash</div></div></div>' +
      '<div class="mini-note">' + icon("fa-print") + "Ready to print or reprint</div></div>" +
      '<div class="mock-float"><div class="mf-top"><span class="icon-square info">' + icon("fa-chart-line") + '</span><div><div class="mf-title">Collections this month</div><div class="mf-sub">TZS 8,420.00 · up 12.4%</div></div></div>' +
      '<div class="mini-note">' + icon("fa-arrow-trend-up") + "Against TZS 9,100 expected</div></div>" +
      "</div></div>";

    return (
      pageHero({
        crumb: "Platform",
        eyebrow: "Platform overview",
        title: 'A complete credit desk, <em>without the noise.</em>',
        lead: "Six connected modules cover the full life of a credit relationship — from the first request to the final receipt and the report that proves it.",
        stats: [["6", "Core modules"], ["4", "Role-based views"], ["100%", "Actions audited"], ["1", "Shared ledger"]]
      }) +
      '<section class="section"><div class="container">' + mock + "</div></section>" +

      '<section class="section section--canvas"><div class="container">' +
      '<div class="section-head"><span class="eyebrow">The modules</span><h2>One system, six dependable parts.</h2></div>' +
      featureCards([
        { icon: "fa-file-signature", title: "Application intake", text: "A single record for walk-in and portal requests: customer, purpose, basket, amount, term and channel." },
        { icon: "fa-scale-balanced", title: "Decisioning", text: "Exposure, history and limits in one view. Approve or reject with a recorded reason and a timestamp." },
        { icon: "fa-bag-shopping", title: "Goods ledger", text: "Itemised baskets, issuance against stock, and exposure tracked separately from cash." },
        { icon: "fa-money-bill-transfer", title: "Cash ledger", text: "Fixed principal, transparent rate, scheduled installments and a clean repayment record." },
        { icon: "fa-hand-holding-dollar", title: "Repayment engine", text: "Every payment splits into principal and interest, updates the balance and produces a numbered receipt." },
        { icon: "fa-chart-pie", title: "Reporting", text: "Collections, aging, exposure and shop performance — on screen, printable and exportable to CSV." }
      ]) + "</div></section>" +

      '<section class="section"><div class="container">' +
      '<div class="section-head"><span class="eyebrow">Role-based views</span><h2>The same truth, shaped for the person reading it.</h2></div>' +
      '<div class="role-grid">' +
      roleCard("fa-store", "Merchant console", "Portfolio, decisions, customers, attendants, settings and reports.", "Open merchant console", "login.html") +
      roleCard("fa-user", "Customer portal", "Applications, balances, installments and receipts.", "Create customer account", "register-customer.html") +
      roleCard("fa-id-badge", "Attendant desk", "Issuance queue, repayment capture and transaction history.", "Open attendant desk", "login.html") +
      roleCard("fa-shield-halved", "Platform control", "Shops, users, activity logs and system settings.", "Open admin console", "login.html") +
      "</div></div></section>" +

      '<section class="section section--sand"><div class="container">' +
      '<div class="section-head"><span class="eyebrow">The data journey</span><h2>How a credit decision becomes a receipt.</h2></div>' +
      '<div class="steps-row">' +
      step("01", "Capture", "The application is created with a customer, purpose, basket or amount, and term.") +
      step("02", "Decide", "The owner reviews exposure and history, then records an approval or rejection.") +
      step("03", "Issue", "An account is opened with a total payable, schedule and named issuer.") +
      step("04", "Settle", "Repayments allocate principal and interest, print receipts and write the audit trail.") +
      "</div></div></section>" +
      ctaBand({
        eyebrow: "See it with data",
        title: "Everything is already filled in.",
        text: "Ten shops, thirty-one applications, fifteen credit accounts and a full repayment history. Sign in with one click.",
        primary: "Open the merchant console",
        primaryHref: "login.html",
        secondary: "Read the feature list",
        secondaryHref: "features.html"
      })
    );
  }

  /* --------------------------------------------------------------- features */

  function featuresPage() {
    var groups = [
      {
        id: "credit-desk",
        eyebrow: "Credit desk",
        title: "Decide well, then write it down.",
        text: "The owner's workspace is built around the application, the customer and the current exposure — not around a dashboard for its own sake.",
        items: [
          { icon: "fa-inbox", title: "A single intake queue", text: "Pending applications from the counter and the customer portal land in one queue with age, amount and purpose visible at a glance." },
          { icon: "fa-magnifying-glass-chart", title: "Context before approval", text: "Outstanding balance, repayment history and existing limits sit beside every request. No tab-hopping." },
          { icon: "fa-file-circle-check", title: "Decisions with reasons", text: "Approvals and rejections require a note. The note is visible to the customer and stored in the audit log." }
        ]
      },
      {
        id: "ledgers",
        eyebrow: "Ledgers",
        title: "Two products. Two clean books.",
        text: "Goods credit is not a cash loan with different branding. ShopCredit keeps the mechanics, terms and reporting genuinely separate.",
        items: [
          { icon: "fa-bag-shopping", title: "Itemised goods credit", text: "Attach products, quantities and unit prices. The basket total becomes the principal, and issuance is tied to the account." },
          { icon: "fa-money-bill-transfer", title: "Documented cash loans", text: "A fixed amount, a flat annual rate and a term. Total payable is calculated before approval, never after." },
          { icon: "fa-layer-group", title: "Separate exposure", text: "Portfolio views always show goods and cash exposure as distinct numbers, with distinct aging." }
        ]
      },
      {
        id: "repayments",
        eyebrow: "Repayments & receipts",
        title: "Every payment has a paper trail.",
        text: "Recording a repayment is a single, deliberate action that updates the account, issues a receipt and writes the log entry.",
        items: [
          { icon: "fa-calculator", title: "Principal and interest split", text: "Each payment is allocated proportionally, with the final payment reconciling the remaining principal exactly." },
          { icon: "fa-arrow-trend-down", title: "Live balances", text: "The account balance, amount paid and status update immediately. Settled accounts close themselves." },
          { icon: "fa-print", title: "Numbered receipts", text: "Every receipt is tied to a repayment, a customer and an account. Reprint any receipt at any time." }
        ]
      },
      {
        id: "operations",
        eyebrow: "Operations",
        title: "Built for the whole team.",
        text: "Owners, attendants and administrators need different views of the same truth. Permissions keep the boundary clear.",
        items: [
          { icon: "fa-users-gear", title: "Attendant access", text: "Attendants can issue approved credit and record repayments — without editing shop settings or deleting history." },
          { icon: "fa-list-check", title: "Activity log", text: "Approvals, rejections, issuances, repayments and status changes are written with actor, time and context." },
          { icon: "fa-file-export", title: "Reports and exports", text: "Portfolio, collection and overdue reports print cleanly or export to CSV for your accountant." }
        ]
      }
    ];

    var sections = groups.map(function (g) {
      return (
        '<section class="section' + (g.id === "ledgers" ? " section--canvas" : "") + '" id="' + g.id + '">' +
        '<div class="container"><div class="section-head"><span class="eyebrow">' + g.eyebrow + "</span>" +
        "<h2>" + g.title + "</h2><p>" + g.text + "</p></div>" +
        featureCards(g.items) + "</div></section>"
      );
    }).join("");

    return (
      pageHero({
        crumb: "Features",
        eyebrow: "Product features",
        title: 'Every tool, in its <em>right place.</em>',
        lead: "A deliberately complete credit desk: intake, decisions, two ledgers, repayment capture, receipts, reporting and an audit trail that holds together.",
        stats: [["51", "Screens"], ["4", "Roles"], ["2", "Ledgers"], ["1", "Audit trail"]]
      }) +
      '<div class="container"><div class="category-pills py-4">' +
      '<a class="category-pill" href="#credit-desk">Credit desk</a>' +
      '<a class="category-pill" href="#ledgers">Ledgers</a>' +
      '<a class="category-pill" href="#repayments">Repayments &amp; receipts</a>' +
      '<a class="category-pill" href="#operations">Operations</a>' +
      '<a class="category-pill" href="#security">Security</a>' +
      "</div></div>" +
      sections +
      '<section class="section section--dark" id="security"><div class="container"><div class="split-feature">' +
      '<div class="reveal"><span class="eyebrow eyebrow--light">Security &amp; governance</span>' +
      "<h2>Access that matches responsibility.</h2>" +
      '<p class="lead-editorial" style="color:rgba(255,255,255,.62)">Every role has a narrow, explicit surface. Sensitive actions are logged. Nothing important happens silently.</p>' +
      '<ul class="list-check mt-3" style="color:rgba(255,255,255,.78)">' +
      "<li>Session-based authentication with role guards on every route</li>" +
      "<li>Attendants cannot change shop terms or delete records</li>" +
      "<li>Each repayment produces an immutable receipt record</li>" +
      "<li>Activity log captures actor, role, action, detail and time</li>" +
      "<li>Full export and one-click reset from settings</li>" +
      "</ul>" +
      '<a class="btn btn-light-brand mt-3" href="how-it-works.html">See the operating model <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>' +
      "</div>" +
      '<div class="sf-media reveal reveal-d1" style="background-image:url(\'assets/img/platform-mobile.jpg\')" role="img" aria-label="A phone shop kiosk on a Tanzanian street">' +
      '<div class="sf-float">' + icon("fa-shield-halved") + "Role-scoped by default</div></div>" +
      "</div></div></section>" +

      '<section class="section"><div class="container">' +
      '<div class="report-toolbar"><div class="section-head mb-0"><span class="eyebrow">At a glance</span><h2>What is included.</h2></div>' +
      '<a class="btn btn-brand" href="login.html">Explore the platform</a></div>' +
      '<div class="panel"><div class="table-shell"><table class="data-table">' +
      "<thead><tr><th>Capability</th><th>Merchant</th><th>Customer</th><th>Attendant</th><th>Admin</th></tr></thead><tbody>" +
      [
        ["Review applications", "Full", "Own only", "View queue", "View all"],
        ["Issue approved credit", "Yes", "No", "Yes", "No"],
        ["Record repayments", "Yes", "No", "Yes", "No"],
        ["Goods & cash ledgers", "Full", "Own only", "Counter view", "Portfolio"],
        ["Reports & CSV export", "Yes", "No", "No", "Platform-wide"],
        ["Shop & user settings", "Own shop", "Own profile", "No", "Yes"],
        ["Activity log", "Own shop", "No", "Own actions", "All"]
      ].map(function (row) {
        return "<tr><td class=\"cell-title\">" + row[0] + "</td><td>" + row[1] + "</td><td>" + row[2] + "</td><td>" + row[3] + "</td><td>" + row[4] + "</td></tr>";
      }).join("") +
      "</tbody></table></div></div></div></section>" +
      ctaBand({ eyebrow: "Try it", title: "See the whole desk in action.", primary: "Sign in", primaryHref: "login.html", secondary: "How it works", secondaryHref: "how-it-works.html" })
    );
  }

  /* ------------------------------------------------------------- how it works */

  function howPage() {
    var detailed = [
      { n: "01", title: "A customer applies", text: "At the counter or from their own portal, the customer requests goods credit or a cash loan. The shop records the purpose, the basket or amount, and the term.", points: ["Itemised basket for goods credit", "Fixed amount and term for cash", "Customer record linked to the shop"] },
      { n: "02", title: "The shop reviews", text: "The owner sees the current balance, repayment history and exposure before deciding. Every decision is recorded with a reason, whether approved or rejected.", points: ["Context beside the request", "Written decision note", "Customer notified automatically"] },
      { n: "03", title: "Credit is issued", text: "An approved application becomes an account with a total payable, a first due date and a named issuer. Goods leave the shelf against a named customer; cash is disbursed once.", points: ["Account reference generated", "Total payable calculated upfront", "Issuance written to the audit trail"] },
      { n: "04", title: "Repayments settle the account", text: "Each payment updates the balance, splits principal and interest, issues a numbered receipt and moves the next due date. The account closes when the balance reaches zero.", points: ["Printable receipt every time", "Principal and interest separated", "Automatic close at zero balance"] }
    ];

    var stepsHTML = detailed.map(function (s, i) {
      return (
        '<div class="detail-grid mb-4"' + (i === 3 ? ' id="repay"' : "") + ">" +
        '<div class="panel"><div class="panel-body">' +
        '<div class="d-flex gap-3 align-items-start">' +
        '<div class="icon-square charcoal" style="font-family:var(--font-display);font-weight:600">' + s.n + "</div>" +
        '<div><h2 style="font-size:1.2rem;margin-bottom:.4rem">' + s.title + "</h2>" +
        '<p style="font-size:.9rem;margin-bottom:1rem">' + s.text + "</p>" +
        '<div class="inline-list">' + s.points.map(function (p) {
          return '<span class="chip">' + icon("fa-check") + p + "</span>";
        }).join("") + "</div></div></div></div></div>" +
        '<div class="panel"><div class="panel-body">' +
        howVisual(i) +
        "</div></div></div>"
      );
    }).join("");

    return (
      pageHero({
        crumb: "How it works",
        eyebrow: "Operating model",
        title: 'From a handshake to a <em>receipt.</em>',
        lead: "ShopCredit formalises what already happens at the counter — without turning a relationship into a bureaucracy. Here is the full loop, step by step.",
        stats: [["4", "Steps"], ["~2 min", "From approval to issuance"], ["1 click", "To print a receipt"], ["0", "Hidden charges"]]
      }) +
      '<section class="section"><div class="container">' + stepsHTML + "</div></section>" +

      '<section class="section section--canvas"><div class="container">' +
      '<div class="section-head"><span class="eyebrow">What “on time” means</span><h2>A schedule the customer can actually keep.</h2></div>' +
      '<div class="compare-grid">' +
      '<div class="compare-card goods"><div class="cc-head"><div class="cc-icon">' + icon("fa-bag-shopping") + "</div><h3>Goods credit example</h3><div class=\"cc-sub\">Household restock · 3 months</div></div>" +
      '<div class="cc-body"><div class="pay-summary">' +
      '<div class="ps-row"><span>Basket total (principal)</span><strong>TZS 211.00</strong></div>' +
      '<div class="ps-row"><span>Interest at 12% p.a. · 3 months</span><strong>TZS 6.33</strong></div>' +
      '<div class="ps-row total"><span>Total payable</span><strong>TZS 217.33</strong></div>' +
      '<div class="ps-row"><span>Monthly installment</span><strong>TZS 72.44</strong></div>' +
      "</div></div></div>" +
      '<div class="compare-card cash"><div class="cc-head"><div class="cc-icon">' + icon("fa-money-bill-transfer") + "</div><h3>Cash loan example</h3><div class=\"cc-sub\">Working capital · 6 months</div></div>" +
      '<div class="cc-body"><div class="pay-summary">' +
      '<div class="ps-row"><span>Principal</span><strong>TZS 500.00</strong></div>' +
      '<div class="ps-row"><span>Interest at 12% p.a. · 6 months</span><strong>TZS 30.00</strong></div>' +
      '<div class="ps-row total"><span>Total payable</span><strong>TZS 530.00</strong></div>' +
      '<div class="ps-row"><span>Monthly installment</span><strong>TZS 88.33</strong></div>' +
      "</div></div></div>" +
      "</div>" +
      '<p class="mini-note mt-3">' + icon("fa-circle-info") + "Illustrative figures using a 12% annual rate. Shops set their own rates and terms." + "</p>" +
      "</div></section>" +

      '<section class="section"><div class="container"><div class="faq-wrap">' +
      '<div class="section-head section-head--center"><span class="eyebrow">Questions</span><h2>A few honest answers.</h2></div>' +
      '<div class="accordion faq-accordion" id="faq">' +
      faq("Do customers need a bank account?", "No. A customer account needs a name, phone number and a shop relationship. Cash repayments are recorded at the counter and produce the same receipt as any other method.", true) +
      faq("Can a shop issue both goods credit and cash loans?", "Yes — but they stay separate. Goods credit is tied to an itemised basket; cash loans have a fixed principal and schedule. Exposure and aging are reported separately so neither hides the other.", false) +
      faq("What stops an attendant from changing the terms?", "Role guards. Attendants can issue approved credit and record repayments, but cannot edit shop settings, approve applications or delete records. Every action is logged against their account.", false) +
      faq("How is interest calculated?", "ShopCredit uses a flat annual rate applied to the principal over the term: principal × rate × months ÷ 12. The total payable is shown before approval. No compounding, no hidden fees.", false) +
      faq("What happens when a payment is late?", "The account becomes overdue on the workspace and in reports. An owner or attendant can send a reminder to the customer. The balance and original schedule stay visible and unchanged.", false) +
      faq("Is this connected to a real bank or payment provider?", "No. Repayments are recorded at the counter and reconciled in the ledger, and every receipt is numbered. Bank and mobile-money integrations are on the roadmap.", false) +
      "</div></div></div></section>" +
      ctaBand({ eyebrow: "Walk the loop yourself", title: "Your credit desk is one click away.", primary: "Get started", primaryHref: "login.html", secondary: "Create a customer account", secondaryHref: "register-customer.html" })
    );
  }

  function howVisual(index) {
    if (index === 0) {
      return '<div class="receipt-preview">' +
        '<div class="rp-row"><span>Customer</span><strong>Faith Achieng</strong></div>' +
        '<div class="rp-row"><span>Request</span><strong>Goods credit</strong></div>' +
        '<div class="rp-row"><span>Items</span><strong>Rice, oil, sugar, flour</strong></div>' +
        '<div class="rp-row"><span>Term</span><strong>3 months</strong></div>' +
        '<div class="rp-row"><span>Basket total</span><strong>TZS 211.00</strong></div>' +
        "</div>";
    }
    if (index === 1) {
      return '<div class="receipt-preview">' +
        '<div class="rp-row"><span>Application</span><strong>APP-2041</strong></div>' +
        '<div class="rp-row"><span>Existing exposure</span><strong>TZS 0.00</strong></div>' +
        '<div class="rp-row"><span>Repayment history</span><strong>4 on-time payments</strong></div>' +
        '<div class="rp-row"><span>Decision</span><strong>' + SC.ui.statusBadge("approved") + "</strong></div>" +
        '<div class="rp-row"><span>Note</span><strong>“Regular customer, stable income.”</strong></div>' +
        "</div>";
    }
    if (index === 2) {
      return '<div class="receipt-preview">' +
        '<div class="rp-row"><span>Account</span><strong>ACC-3042</strong></div>' +
        '<div class="rp-row"><span>Principal</span><strong>TZS 211.00</strong></div>' +
        '<div class="rp-row"><span>Total payable</span><strong>TZS 217.33</strong></div>' +
        '<div class="rp-row"><span>First due</span><strong>' + SC.formatDate(SC.daysFromNow(30)) + "</strong></div>" +
        '<div class="rp-row"><span>Status</span><strong>' + SC.ui.statusBadge("active") + "</strong></div>" +
        "</div>";
    }
    return '<div class="receipt-preview">' +
      '<div class="rp-row"><span>Repayment</span><strong>PAY-6019</strong></div>' +
      '<div class="rp-row"><span>Amount</span><strong>TZS 72.44</strong></div>' +
      '<div class="rp-row"><span>Principal</span><strong>TZS 70.33</strong></div>' +
      '<div class="rp-row"><span>Interest</span><strong>TZS 2.11</strong></div>' +
      '<div class="rp-row"><span>Receipt</span><strong>RCT-7019</strong></div>' +
      '<div class="rp-row"><span>Balance after</span><strong>TZS 144.89</strong></div>' +
      "</div>";
  }

  function faq(question, answer, open) {
    var id = "faq-" + Math.random().toString(36).slice(2, 7);
    return (
      '<div class="accordion-item">' +
      '<h3 class="accordion-header"><button class="accordion-button' + (open ? "" : " collapsed") + '" type="button" data-bs-toggle="collapse" data-bs-target="#' + id + '" aria-expanded="' + (open ? "true" : "false") + '" aria-controls="' + id + '">' + question + "</button></h3>" +
      '<div id="' + id + '" class="accordion-collapse collapse' + (open ? " show" : "") + '" data-bs-parent="#faq"><div class="accordion-body">' + answer + "</div></div></div>"
    );
  }

  /* ---------------------------------------------------------------- contact */

  function contactPage() {
    return (
      pageHero({
        crumb: "Contact",
        eyebrow: "Contact",
        title: 'Let’s talk about your <em>credit desk.</em>',
        lead: "Questions about the pilot, a walkthrough for your team, or help getting started — send a note and we will reply within one business day.",
        stats: [["< 1 day", "Typical reply"], ["Mon–Fri", "Support hours"], ["14", "Cities covered"], ["100%", "Requests answered"]]
      }) +
      '<section class="section"><div class="container"><div class="contact-grid">' +
      '<div class="panel reveal"><div class="panel-body">' +
      '<h2 style="font-size:1.35rem;margin-bottom:.3rem">Send us a message</h2>' +
      '<p class="text-muted-2 text-small mb-4">Tell us about your shop and we will get back to you within one business day.</p>' +
      '<form id="contact-form" class="mt-3" novalidate>' +
      '<div class="row g-3">' +
      '<div class="col-md-6"><label class="form-label" for="c-name">Full name <span class="req">*</span></label><input class="form-control" id="c-name" name="name" required placeholder="Amina Yusuf"><div class="invalid-feedback">Please enter your name.</div></div>' +
      '<div class="col-md-6"><label class="form-label" for="c-email">Email address <span class="req">*</span></label><input class="form-control" id="c-email" name="email" type="email" required placeholder="you@gmail.com"><div class="invalid-feedback">Enter a valid email address.</div></div>' +
      '<div class="col-md-6"><label class="form-label" for="c-role">I am a</label><select class="form-select" id="c-role" name="role"><option>Shop owner</option><option>Customer</option><option>Attendant</option><option>Partner or press</option><option>Other</option></select></div>' +
      '<div class="col-md-6"><label class="form-label" for="c-topic">Topic</label><select class="form-select" id="c-topic" name="topic"><option>Bring ShopCredit to my shop</option><option>Product walkthrough</option><option>Product support</option><option>Partnership</option><option>Something else</option></select></div>' +
      '<div class="col-12"><label class="form-label" for="c-message">Message <span class="req">*</span></label><textarea class="form-control" id="c-message" name="message" required placeholder="Tell us a little about your shop and what you need."></textarea><div class="invalid-feedback">Please write a short message.</div></div>' +
      '<div class="col-12"><div class="form-check"><input class="form-check-input" type="checkbox" id="c-consent" required><label class="form-check-label" for="c-consent">I agree to be contacted about ShopCredit. No marketing lists.</label><div class="invalid-feedback">Please confirm before sending.</div></div></div>' +
      '<div class="col-12 d-flex gap-2 align-items-center flex-wrap"><button class="btn btn-brand" type="submit">Send message <i class="fa-solid fa-paper-plane" aria-hidden="true"></i></button><span class="text-micro text-faint">We reply within one business day</span></div>' +
      "</div></form></div></div>" +

      '<div class="reveal reveal-d1">' +
      '<div class="contact-info-card"><div class="ci-icon">' + icon("fa-envelope") + '</div><div><h3>Email us</h3><p><a href="mailto:' + SC.brand.email + '">' + SC.brand.email + "</a><br><a href=\"mailto:" + SC.brand.support + '">' + SC.brand.support + "</a></p></div></div>" +
      '<div class="contact-info-card"><div class="ci-icon">' + icon("fa-phone") + '</div><div><h3>Call the team</h3><p><a href="' + SC.brand.phoneHref + '">' + SC.brand.phone + "</a><br>" + SC.brand.hours + "</p></div></div>" +
      '<div class="contact-info-card"><div class="ci-icon">' + icon("fa-location-dot") + "</div><div><h3>Visit the studio</h3><p>" + SC.brand.address + "</p></div></div>" +
      '<div class="contact-info-card"><div class="ci-icon">' + icon("fa-life-ring") + '</div><div><h3>WhatsApp support</h3><p>Message us any time on <a href="' + SC.brand.whatsapp + '" target="_blank" rel="noopener"><span class="mono">' + SC.brand.phone + "</span></a> — we reply within one business day.</p></div></div>" +
      '<div class="spotlight-card mt-3"><span class="eyebrow eyebrow--light">Office hours</span>' +
      '<h3 style="color:#fff;font-size:1.3rem;margin:.5rem 0 .3rem">Come sit at the counter.</h3>' +
      '<p style="color:rgba(255,255,255,.65);font-size:.82rem;margin:0">We host a small merchant breakfast every second Thursday. Bring your toughest ledger question.</p>' +
      "</div></div></div></div></section>" +
      ctaBand({
        eyebrow: "Faster than a form",
        title: "Try the workspace first.",
        text: "One click opens a fully populated merchant, customer, attendant or admin session.",
        primary: "Get started",
        primaryHref: "login.html",
        secondary: "Read how it works",
        secondaryHref: "how-it-works.html"
      })
    );
  }

  /* ----------------------------------------------------------- legal pages */

  function legalToc(items, meta) {
    return (
      '<aside class="legal-aside"><div class="legal-toc">' +
      '<span class="eyebrow">On this page</span><ol class="lt-list">' +
      items.map(function (s) {
        return '<li><a href="#' + s[0] + '">' + s[1] + "</a></li>";
      }).join("") +
      "</ol></div>" +
      '<div class="legal-meta">' +
      '<div class="lm-row"><span>Effective</span><strong>' + meta.effective + "</strong></div>" +
      '<div class="lm-row"><span>Version</span><strong>' + meta.version + "</strong></div>" +
      '<a class="lm-link" href="contact.html">' + icon("fa-envelope") + "Ask a question</a>" +
      "</div></aside>"
    );
  }

  function legalSection(id, num, title, plain, body) {
    return (
      '<section class="legal-section" id="' + id + '">' +
      '<div class="ls-head"><span class="ls-num">' + num + "</span><h2>" + title + "</h2></div>" +
      (plain ? '<p class="ls-plain">' + icon("fa-lightbulb") + "<span>" + plain + "</span></p>" : "") +
      '<div class="ls-body">' + body + "</div>" +
      "</section>"
    );
  }

  function legalContactBlock(kind) {
    var isPrivacy = kind === "privacy";
    return (
      '<div class="legal-contact">' +
      '<span class="eyebrow eyebrow--light">' + (isPrivacy ? "Data protection contact" : "Questions about these terms") + "</span>" +
      "<h3>Talk to a person, not a ticket.</h3>" +
      '<div class="lc-grid">' +
      '<a href="mailto:' + (isPrivacy ? SC.brand.privacy : SC.brand.email) + '"><i class="fa-solid fa-envelope" aria-hidden="true"></i><span><strong>' + (isPrivacy ? SC.brand.privacy : SC.brand.email) + "</strong>" + (isPrivacy ? "Privacy &amp; data requests" : "General enquiries") + "</span></a>" +
      '<a href="' + SC.brand.phoneHref + '"><i class="fa-solid fa-phone" aria-hidden="true"></i><span><strong>' + SC.brand.phone + "</strong>" + SC.brand.hours + "</span></a>" +
      '<a href="' + SC.brand.whatsapp + '" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i><span><strong>WhatsApp</strong>' + SC.brand.phone + "</span></a>" +
      '<div><i class="fa-solid fa-location-dot" aria-hidden="true"></i><span><strong>Office</strong>' + SC.brand.address + "</span></div>" +
      "</div></div>"
    );
  }

  function termsPage() {
    var toc = legalToc([
      ["who-we-are", "1. Who we are"],
      ["who-can-use", "2. Who can use ShopCredit"],
      ["your-account", "3. Your account"],
      ["shop-duties", "4. What shops must do"],
      ["credit-products", "5. Goods credit &amp; cash loans"],
      ["rates-fees", "6. Interest, rates and fees"],
      ["repayments", "7. Repayments and receipts"],
      ["records", "8. Records and statements"],
      ["acceptable-use", "9. Acceptable use"],
      ["suspension", "10. Suspension and closure"],
      ["our-responsibility", "11. What we are responsible for"],
      ["changes", "12. Changes to these terms"],
      ["governing-law", "13. Governing law"]
    ], { effective: "1 December 2026", version: "2.1" });

    var body =
      legalSection("who-we-are", "01", "Who we are",
        "ShopCredit is the company behind this platform. These terms are the agreement between you and us — please read them once, they are written to be understood.",
        "<p>“ShopCredit”, “we” and “us” mean ShopCredit Limited, registered in the United Republic of Tanzania and operating from 48 Nyerere Road, Suite 200, Ilala, Dar es Salaam. “You” means the shop, customer or attendant using the platform.</p>" +
        "<p>By creating an account or using ShopCredit, you agree to these terms. If you do not agree, please do not use the platform.</p>" +
        '<div class="inline-list mt-3"><span class="chip">' + icon("fa-envelope") + SC.brand.email + '</span><span class="chip">' + icon("fa-phone") + SC.brand.phone + '</span><span class="chip">' + icon("fa-location-dot") + "Ilala, Dar es Salaam</span></div>") +

      legalSection("who-can-use", "02", "Who can use ShopCredit",
        "You must be 18 or older, and the information you give us must be true. One person, one account.",
        "<p>Three kinds of people use the platform:</p>" +
        '<ul class="list-check"><li><strong>Shop owners</strong> — register the shop, set credit terms, review applications and manage the team.</li>' +
        "<li><strong>Customers</strong> — apply for goods credit or cash loans, follow balances and download receipts.</li>" +
        "<li><strong>Attendants</strong> — work at the counter: issue approved credit and record repayments. They are invited and controlled by the shop owner.</li></ul>" +
        "<p>You must be at least 18 years old and provide accurate, complete information. You are responsible for keeping it up to date.</p>") +

      legalSection("your-account", "03", "Your account",
        "Keep your password to yourself. Tell us straight away if you think someone else has used your account.",
        "<p>Your account is personal to you. Keep your password confidential and do not share it — including with colleagues or family.</p>" +
        "<p>If you believe your account has been used without your permission, contact us immediately at " + SC.brand.email + " and we will suspend access while we investigate.</p>" +
        "<p>You are responsible for everything that happens through your account until we have suspended it.</p>") +

      legalSection("shop-duties", "04", "What shops must do",
        "The shop decides who gets credit, and carries the responsibility for that decision. We provide the ledger, not the judgement.",
        "<p>As a shop owner you agree to:</p>" +
        '<ul class="list-check"><li>Decide every application yourself, using the context the platform provides.</li>' +
        "<li>Show customers the full cost of any credit — rate, term and total payable — before it is issued.</li>" +
        "<li>Treat customers fairly and follow Tanzanian consumer and lending rules that apply to you.</li>" +
        "<li>Keep your team’s accounts accurate; you are responsible for what your attendants record.</li>" +
        "<li>Use the platform only for genuine credit relationships with real customers.</li></ul>") +

      legalSection("credit-products", "05", "Goods credit and cash loans",
        "Two different products, kept separate on purpose. Goods credit is tied to an itemised basket; a cash loan is a fixed amount on a schedule.",
        "<p><strong>Goods on credit</strong> means the customer takes goods now and pays later. The basket — items, quantities and unit prices — is attached to the application, and the basket total becomes the principal.</p>" +
        "<p><strong>Cash loans</strong> mean a fixed amount is advanced and repaid in installments on an agreed schedule.</p>" +
        "<p>The two are never blended. Limits, exposure and reporting stay separate so both you and the customer always know which is which.</p>" +
        "<p>An application becomes binding only once the shop approves it and credit is issued. Until then, nothing has been promised.</p>") +

      legalSection("rates-fees", "06", "Interest, rates and fees",
        "Interest is simple, flat and shown in full before anyone signs anything. No compounding, no surprises.",
        "<p>Shops set their own rate. ShopCredit applies it as a flat annual rate on the principal:</p>" +
        '<div class="legal-formula">Interest = Principal × Rate × Months ÷ 12</div>' +
        "<p>The total payable and the installment amount are calculated and displayed <strong>before</strong> the shop approves an application. The customer sees the same numbers you do.</p>" +
        '<ul class="list-check"><li>No compounding — interest never earns interest.</li>' +
        "<li>No hidden platform fees added at repayment.</li>" +
        "<li>Late or renegotiated terms only ever apply if the shop recorded them in writing at the start.</li></ul>") +

      legalSection("repayments", "07", "Repayments and receipts",
        "Every payment updates the balance, splits principal and interest, and prints a numbered receipt. Check your receipts — tell us within 14 days if something looks wrong.",
        "<p>When a repayment is recorded, the balance updates immediately and the payment is split between principal and interest. The final payment settles the remaining principal exactly.</p>" +
        "<p>Each repayment produces a numbered receipt tied to the customer, the account and the payment. You can reprint any receipt at any time.</p>" +
        "<p>If a receipt or balance looks wrong, contact the shop (and us, if the platform is at fault) within 14 days. We will investigate and correct the record.</p>") +

      legalSection("records", "08", "Records and statements",
        "The ledger is the source of truth. Export or print it whenever you like, and ask for a correction if it disagrees with your own books.",
        "<p>The platform ledger is the shared record of every application, decision, account, repayment and receipt.</p>" +
        '<ul class="list-check"><li>Shop owners can print or export their records to CSV at any time.</li>' +
        "<li>Customers can view and download their own statements and receipts.</li>" +
        "<li>Every sensitive action is written to an activity log with who did it and when.</li></ul>" +
        "<p>If your own books disagree with the ledger, tell us. We investigate with both sets of records and correct what is wrong.</p>") +

      legalSection("acceptable-use", "09", "Acceptable use",
        "Use ShopCredit honestly. Do not use it to harm others, break the law or get around the rules built into the product.",
        "<p>You must not:</p>" +
        '<ul class="list-check"><li>Provide false information, or impersonate another person or business.</li>' +
        "<li>Record credit or repayments for customers who do not exist.</li>" +
        "<li>Harass, threaten or defame a customer or another user.</li>" +
        "<li>Try to bypass role limits, tamper with records or probe the platform for weaknesses.</li>" +
        "<li>Use the platform for any unlawful purpose, including money laundering or fraud.</li>" +
        "<li>Copy, scrape or resell the platform or its data without our written permission.</li></ul>" +
        "<p>If you break these rules, we may restrict or close the account.</p>") +

      legalSection("suspension", "10", "Suspension and closure",
        "We can suspend an account that breaks these terms or puts others at risk. You can close your account whenever you want.",
        "<p>We may suspend or close an account if:</p>" +
        '<ul class="list-check"><li>these terms are broken, or we reasonably suspect fraud or abuse;</li>' +
        "<li>an account is used to harm another person or the platform;</li>" +
        "<li>we are required to do so by Tanzanian law or a competent authority;</li>" +
        "<li>an account has been inactive for a long period.</li></ul>" +
        "<p>Where it is reasonable, we will tell you first and give you a chance to respond. You can close your account at any time from your settings — outstanding credit relationships with shops are settled between you and the shop.</p>") +

      legalSection("our-responsibility", "11", "What we are responsible for (and what we are not)",
        "We keep the ledger accurate and available. The credit decision itself always belongs to the shop.",
        "<p>We provide the software: the ledger, the calculations, the receipts and the audit trail. We will keep it working and keep your data accurate, subject to planned maintenance and events beyond our control.</p>" +
        "<p>We are <strong>not</strong> a bank or a lender. We do not approve credit, set rates or collect money — shops do that. A shop’s decision to lend is the shop’s own.</p>" +
        "<p>To the extent the law allows, our total liability for any claim connected with the platform is limited to the fees you paid to us in the twelve months before the claim arose. Nothing in these terms limits liability that Tanzanian law does not allow us to limit.</p>") +

      legalSection("changes", "12", "Changes to these terms",
        "If a change affects you, we will tell you at least 30 days before it takes effect.",
        "<p>We may update these terms as the platform evolves. For material changes we will give you at least 30 days’ notice by email or an in-platform message.</p>" +
        "<p>Continuing to use ShopCredit after a change takes effect means you accept it. If you do not accept a change, close your account before it applies.</p>") +

      legalSection("governing-law", "13", "Governing law",
        "These terms follow the laws of the United Republic of Tanzania, and its courts decide any dispute.",
        "<p>These terms are governed by the laws of the United Republic of Tanzania. Any dispute that cannot be resolved directly with us will be handled by the competent courts of Tanzania.</p>" +
        "<p>Before starting any legal action, please contact us — most disagreements are settled with a conversation.</p>") +
      legalContactBlock("terms");

    return (
      pageHero({
        crumb: "Terms of Service",
        eyebrow: "Terms of Service",
        title: 'Terms that read like a <em>conversation,</em> not a trap.',
        lead: "This is the agreement between you and ShopCredit. Short sections, plain words and a one-paragraph summary — so you always know where you stand.",
        ctaPrimary: "Create an account",
        ctaSecondary: "Read the privacy policy",
        ctaSecondaryHref: "privacy.html"
      }) +
      '<section class="section section--legal"><div class="container"><div class="legal-layout">' +
      toc +
      '<div class="legal-content">' +
      '<div class="legal-summary"><div class="ls-summary-head">' + icon("fa-scroll") + "<strong>In one paragraph</strong></div>" +
      "<p>Use ShopCredit honestly and you are covered: we give you an accurate ledger, numbered receipts and an audit trail. Shops decide who gets credit and must show the full cost before issuing it. Interest is flat, simple and shown up front. Keep your password safe, tell us if something looks wrong, and we will do the same. Either side can end the agreement with notice.</p></div>" +
      body +
      "</div></div></div></section>" +
      ctaBand({
        eyebrow: "Ready when you are",
        title: "Agree to the terms, open the ledger.",
        primary: "Create an account",
        primaryHref: "register-shop.html",
        secondary: "Read the privacy policy",
        secondaryHref: "privacy.html"
      })
    );
  }

  function privacyPage() {
    var toc = legalToc([
      ["privacy-who", "1. Who we are"],
      ["privacy-collect", "2. What we collect"],
      ["privacy-why", "3. Why we collect it"],
      ["privacy-use", "4. How we use it"],
      ["privacy-never", "5. What we never do"],
      ["privacy-share", "6. Who we share it with"],
      ["privacy-cookies", "7. Cookies and analytics"],
      ["privacy-security", "8. Keeping it safe"],
      ["privacy-retention", "9. How long we keep it"],
      ["privacy-rights", "10. Your rights"],
      ["privacy-children", "11. Children"],
      ["privacy-changes", "12. Changes to this policy"]
    ], { effective: "1 December 2026", version: "2.1" });

    var body =
      legalSection("privacy-who", "01", "Who we are",
        "ShopCredit collects your data to run your credit book — nothing more. This policy explains what we collect, why, and what you can do about it.",
        "<p>ShopCredit Limited, 48 Nyerere Road, Suite 200, Ilala, Dar es Salaam, is responsible for your personal information. We are the “data controller” under the Personal Data Protection Act, 2022 of Tanzania.</p>" +
        "<p>This policy applies to shops, customers, attendants, administrators and visitors to this website.</p>") +

      legalSection("privacy-collect", "02", "What we collect",
        "Three kinds of information: what you give us, what the credit relationship creates, and how you use the platform.",
        "<p><strong>Information you give us</strong></p>" +
        '<ul class="list-check"><li>Name, phone number, email address and home or shop address.</li>' +
        "<li>National ID number for customers, and occupation for affordability checks.</li>" +
        "<li>Shop details: name, location, trading hours and team members you invite.</li>" +
        "<li>Messages you send us through forms, email or WhatsApp.</li></ul>" +
        "<p><strong>Information a credit relationship creates</strong></p>" +
        '<ul class="list-check"><li>Applications, decisions and decision notes.</li>' +
        "<li>Credit accounts, balances, repayment schedules and receipts.</li>" +
        "<li>Activity log entries — who did what, and when.</li></ul>" +
        "<p><strong>Information from using the platform</strong></p>" +
        '<ul class="list-check"><li>Pages visited, device type and general location (city level).</li>' +
        "<li>Cookie identifiers and, if you agree, anonymous usage statistics.</li></ul>") +

      legalSection("privacy-why", "03", "Why we collect it",
        "Every piece of data has a job. Here is the job, the data, and the legal reason for holding it.",
        '<div class="table-shell legal-table"><table class="data-table">' +
        "<thead><tr><th>Why</th><th>What we use</th><th>Legal basis</th></tr></thead><tbody>" +
        "<tr><td>Run your account and the ledger</td><td>Profile, credit records, receipts</td><td>To perform our contract with you</td></tr>" +
        "<tr><td>Check affordability and prevent fraud</td><td>ID, repayment history, usage signals</td><td>Legitimate interests and legal duties</td></tr>" +
        "<tr><td>Send transactional messages</td><td>Phone, email</td><td>To perform our contract with you</td></tr>" +
        "<tr><td>Improve the product</td><td>Anonymous usage statistics</td><td>Your consent</td></tr>" +
        "<tr><td>Meet Tanzanian legal obligations</td><td>Financial and activity records</td><td>Required by law</td></tr>" +
        "</tbody></table></div>") +

      legalSection("privacy-use", "04", "How we use it",
        "To give you the product, keep it safe, improve it and tell you things that matter. That is the whole list.",
        '<ul class="list-check"><li>Provide the ledger: accounts, balances, receipts and statements.</li>' +
        "<li>Verify identity and keep out fraud.</li>" +
        "<li>Notify you about applications, repayments, due dates and platform updates.</li>" +
        "<li>Answer support requests — we reply within one business day.</li>" +
        "<li>Produce aggregated, anonymous statistics about how the platform is used.</li>" +
        "<li>Comply with Tanzanian law and respond to lawful requests.</li></ul>") +

      legalSection("privacy-never", "05", "What we never do",
        "We do not sell your data, share it between shops, or send marketing you did not ask for.",
        '<ul class="list-check"><li><strong>We never sell your personal information</strong> — not to advertisers, brokers or anyone else.</li>' +
        "<li><strong>We never share your data between shops.</strong> A shop sees only its own customers.</li>" +
        "<li><strong>We never read your credit records for marketing.</strong></li>" +
        "<li><strong>We never send marketing without your consent</strong>, and every message has a one-click unsubscribe.</li>" +
        "<li><strong>We never use your data to make lending decisions for you.</strong> The shop decides.</li></ul>") +

      legalSection("privacy-share", "06", "Who we share it with",
        "Only when it is necessary: the shop you deal with, the service providers who help us run, and the authorities when the law requires it.",
        '<ul class="list-check"><li><strong>The shop you have a credit relationship with</strong> — your name, contact details, applications and repayment record for that shop only.</li>' +
        "<li><strong>Service providers</strong> — hosting, email delivery and support tooling, bound by contract to use your data only on our instructions.</li>" +
        "<li><strong>Your own team</strong> — attendants you invite see only what their role allows.</li>" +
        "<li><strong>Authorities</strong> — when Tanzanian law requires disclosure, or to protect someone from harm.</li>" +
        "<li><strong>An acquirer</strong> — if the business is ever sold, this policy travels with your data and you will be told first.</li></ul>") +

      legalSection("privacy-cookies", "07", "Cookies and analytics",
        "Essential cookies keep you signed in. Analytics run only if you agree — and you can change your mind at any time.",
        "<p><strong>Essential cookies</strong> remember your session, your sidebar state and your cookie choices. The platform cannot work without them, so they are always on.</p>" +
        "<p><strong>Analytics</strong> help us understand which pages are useful and where people get stuck. They are off until you accept them in the cookie banner. We measure page views and general device information — never your credit records.</p>" +
        "<p>To change your choice at any time, click <strong>Cookie choices</strong> in the footer of any page, or clear your browser’s site data.</p>") +

      legalSection("privacy-security", "08", "Keeping it safe",
        "Encryption, strict role-based access and an audit trail on every sensitive action.",
        '<ul class="list-check"><li>Encrypted connections on every page and encrypted storage of records.</li>' +
        "<li>Role-based access: attendants see the counter, customers see their own account, shops see their shop.</li>" +
        "<li>An activity log records who performed every sensitive action, with a timestamp.</li>" +
        "<li>Staff access is limited to what their job requires and is logged.</li>" +
        "<li>We back up regularly and test our recovery process.</li></ul>" +
        "<p>No system is perfect. If we ever become aware of a breach that affects you, we will tell you and the relevant Tanzanian authority without undue delay.</p>") +

      legalSection("privacy-retention", "09", "How long we keep it",
        "While your account is active, then only as long as Tanzanian financial-record rules require.",
        "<p>We keep personal information for as long as your account is open, plus the period required by Tanzanian financial-record and tax rules — normally six years after a credit relationship ends, so receipts and statements can still be audited.</p>" +
        "<p>When the retention period ends, the data is deleted or irreversibly anonymised.</p>" +
        "<p>You can ask us to delete your account earlier; we will delete what we legally can and explain what must stay.</p>") +

      legalSection("privacy-rights", "10", "Your rights",
        "Under Tanzania’s Personal Data Protection Act, 2022 you can see, fix, delete or restrict your data — and withdraw consent whenever you gave it.",
        '<ul class="list-check"><li><strong>Access</strong> — ask for a copy of what we hold about you.</li>' +
        "<li><strong>Correction</strong> — fix anything inaccurate or incomplete.</li>" +
        "<li><strong>Deletion</strong> — ask us to erase your data where we no longer need it.</li>" +
        "<li><strong>Restriction</strong> — ask us to pause processing while a dispute is resolved.</li>" +
        "<li><strong>Withdraw consent</strong> — turn off analytics or marketing at any time; it never affects the past.</li>" +
        "<li><strong>Objection</strong> — object to processing based on legitimate interests.</li></ul>" +
        "<p>Write to " + SC.brand.privacy + " and we will respond within 30 days. If you are unhappy with our answer, you may complain to the Personal Data Protection Commission of Tanzania.</p>") +

      legalSection("privacy-children", "11", "Children",
        "ShopCredit is for adults. We do not knowingly collect data from anyone under 18.",
        "<p>The platform is designed for people aged 18 and over. We do not knowingly collect personal information from anyone under 18. If you believe a minor has given us data, contact " + SC.brand.privacy + " and we will remove it promptly.</p>") +

      legalSection("privacy-changes", "12", "Changes to this policy",
        "We will tell you 30 days before any material change, and keep the previous versions available.",
        "<p>We may update this policy as the product and the law evolve. For material changes we will give at least 30 days’ notice by email or an in-platform message before they take effect.</p>" +
        "<p>The effective date and version at the top of this page always show the current document.</p>") +
      legalContactBlock("privacy");

    return (
      pageHero({
        crumb: "Privacy Policy",
        eyebrow: "Privacy Policy",
        title: 'Your data, explained in <em>plain words.</em>',
        lead: "What we collect, why we collect it, who can see it and how to control it — written to be read, not skimmed past.",
        ctaPrimary: "Create an account",
        ctaSecondary: "Read the terms of service",
        ctaSecondaryHref: "terms.html"
      }) +
      '<section class="section section--legal"><div class="container"><div class="legal-layout">' +
      toc +
      '<div class="legal-content">' +
      '<div class="legal-summary"><div class="ls-summary-head">' + icon("fa-shield-halved") + "<strong>In one paragraph</strong></div>" +
      "<p>We collect only what a credit book needs: your contact details, the credit records you or your shop create, and anonymous usage statistics you agree to share. We use it to run the product, keep it safe and improve it. We never sell it, never share it between shops and never send unwanted marketing. It is encrypted, access is role-based and every sensitive action is logged. You can see, correct, delete or restrict your data at any time by writing to " + SC.brand.privacy + ".</p></div>" +
      body +
      "</div></div></div></section>" +
      ctaBand({
        eyebrow: "Trust, then verify",
        title: "Read the policy, then try the product.",
        primary: "Create an account",
        primaryHref: "register-shop.html",
        secondary: "Read the terms",
        secondaryHref: "terms.html"
      })
    );
  }

  /* ------------------------------------------------------------ error page */

  function notFoundPage() {
    var links = [
      ["platform-overview.html", "fa-layer-group", "Platform overview", "Six modules, one ledger"],
      ["features.html", "fa-list-check", "Features", "Everything included"],
      ["how-it-works.html", "fa-arrow-right-arrow-left", "How it works", "The credit loop, step by step"],
      ["contact.html", "fa-envelope", "Contact us", "Reply within one business day"],
      ["login.html", "fa-arrow-right-to-bracket", "Sign in", "Back to your workspace"],
      ["register-shop.html", "fa-store", "Register a shop", "Open an account in a minute"]
    ];
    return (
      '<section class="section nf-section"><div class="container">' +
      '<div class="nf-card">' +
      '<div class="nf-code" aria-hidden="true">404</div>' +
      '<span class="eyebrow">Page not found</span>' +
      "<h1>That page is not in the ledger.</h1>" +
      '<p class="nf-lead">The link may be old, or the address was mistyped. Nothing is lost — everything worth seeing is one click away.</p>' +
      '<div class="nf-actions">' +
      '<a class="btn btn-brand btn-lg" href="index.html"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to home</a>' +
      '<a class="btn btn-outline-brand btn-lg" href="contact.html">Contact support</a>' +
      "</div>" +
      '<div class="nf-links">' + links.map(function (l) {
        return '<a class="nf-link" href="' + l[0] + '"><span class="nf-icon">' + icon(l[1]) + "</span>" +
          '<span><strong>' + l[2] + "</strong>" + l[3] + "</span>" +
          '<i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>';
      }).join("") + "</div>" +
      "</div></div></section>"
    );
  }

  /* ----------------------------------------------------------- thank you */

  function thankYouPage() {
    var from = "";
    try { from = new URLSearchParams(window.location.search).get("from") || ""; } catch (e) { from = ""; }
    var copy = {
      contact: { title: "Your message is with the team.", text: "Thanks for reaching out. A real person will reply within one business day — usually much sooner." },
      newsletter: { title: "You are on the list.", text: "The next field note lands in your inbox once a month. No spam, unsubscribe in one click." },
      register: { title: "Welcome to ShopCredit.", text: "Your account is ready. Open your workspace to finish setting things up." }
    }[from] || { title: "Thank you.", text: "We have received what you sent. Our team will get back to you within one business day." };

    var steps = [
      ["01", "We read it", "Your note lands with the team — not in an automated queue."],
      ["02", "You get a reply", "Expect an answer within one business day, from a person who knows the product."],
      ["03", "Or talk to us now", "Call or WhatsApp " + SC.brand.phone + " — Mon–Fri, 8:00–18:00 EAT."]
    ];

    return (
      '<section class="section ty-section"><div class="container">' +
      '<div class="ty-card">' +
      '<div class="ty-badge">' + icon("fa-check") + "</div>" +
      '<span class="eyebrow">Message received</span>' +
      "<h1>" + copy.title + "</h1>" +
      '<p class="ty-lead">' + copy.text + "</p>" +
      '<div class="ty-actions">' +
      '<a class="btn btn-brand btn-lg" href="index.html">Back to home <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>' +
      '<a class="btn btn-outline-brand btn-lg" href="login.html">Open the workspace</a>' +
      "</div>" +
      '<div class="ty-steps">' + steps.map(function (s) {
        return '<div class="ty-step"><div class="ty-num">' + s[0] + "</div><div><h2>" + s[1] + "</h2><p>" + s[2] + "</p></div></div>";
      }).join("") + "</div>" +
      '<div class="ty-contact">' +
      '<a href="mailto:' + SC.brand.email + '"><i class="fa-solid fa-envelope" aria-hidden="true"></i>' + SC.brand.email + "</a>" +
      '<a href="' + SC.brand.phoneHref + '"><i class="fa-solid fa-phone" aria-hidden="true"></i>' + SC.brand.phone + "</a>" +
      '<a href="' + SC.brand.whatsapp + '" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i>WhatsApp</a>' +
      "</div>" +
      "</div></div></section>"
    );
  }

  /* -------------------------------------------------------------- page table */

  var renders = {
    home: homePage,
    about: aboutPage,
    platform: platformPage,
    features: featuresPage,
    how: howPage,
    contact: contactPage,
    terms: termsPage,
    privacy: privacyPage,
    notfound: notFoundPage,
    thankyou: thankYouPage
  };

  /* ------------------------------------------------------------- interactions */

  function initNav() {
    var header = document.getElementById("site-header");
    if (!header) return;
    var homeLinks = page === "home"
      ? Array.prototype.slice.call(header.querySelectorAll('.nav-link[href^="#"]'))
      : [];
    function onScroll() {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
      if (!homeLinks.length) return;
      var marker = header.getBoundingClientRect().height + 40;
      var current = homeLinks[0];
      homeLinks.forEach(function (link) {
        var target = document.getElementById(link.getAttribute("href").slice(1));
        if (target && target.getBoundingClientRect().top <= marker) current = link;
      });
      homeLinks.forEach(function (link) {
        var active = link === current;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    var collapse = document.getElementById("public-nav");
    if (collapse && window.bootstrap) {
      collapse.querySelectorAll(".nav-link").forEach(function (link) {
        link.addEventListener("click", function () {
          if (window.innerWidth < 992) {
            var inst = window.bootstrap.Collapse.getInstance(collapse);
            if (inst) inst.hide();
          }
        });
      });
    }
  }

  function initBackToTop() {
    if (page !== "home") return;
    var button = document.createElement("button");
    button.className = "back-to-top";
    button.type = "button";
    button.setAttribute("aria-label", "Back to top");
    button.title = "Back to top";
    button.innerHTML = icon("fa-arrow-up");
    document.body.appendChild(button);

    function updateVisibility() {
      button.classList.toggle("is-visible", window.scrollY > 400);
    }

    window.addEventListener("scroll", updateVisibility, { passive: true });
    button.addEventListener("click", function () {
      var behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      button.classList.remove("is-visible");
      window.scrollTo({ top: 0, behavior: behavior });
    });
    updateVisibility();
  }

  function initReveal() {
    var items = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      items.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  }

  function initCounters() {
    var nodes = document.querySelectorAll("[data-count-to]");
    if (!nodes.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      nodes.forEach(function (el) {
        var decimals = Number(el.getAttribute("data-decimals")) || 0;
        el.textContent = Number(el.getAttribute("data-count-to")).toFixed(decimals) + (el.getAttribute("data-suffix") || "");
      });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        io.unobserve(el);
        var target = Number(el.getAttribute("data-count-to"));
        var decimals = Number(el.getAttribute("data-decimals")) || 0;
        var suffix = el.getAttribute("data-suffix") || "";
        var start = performance.now();
        function tick(now) {
          var p = Math.min(1, (now - start) / 1300);
          var eased = 1 - Math.pow(1 - p, 3);
          el.textContent = (target * eased).toFixed(decimals) + (p === 1 ? suffix : "");
          if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.4 });
    nodes.forEach(function (el) { io.observe(el); });
  }

  function initFooter() {
    var year = document.getElementById("footer-year");
    if (year) year.textContent = new Date().getFullYear();

    var form = document.getElementById("newsletter-form");
    if (form) {
      var input = document.getElementById("newsletter-email");
      var btn = form.querySelector('button[type="submit"]');
      input.addEventListener("input", function () {
        input.classList.remove("is-invalid");
        input.removeAttribute("aria-invalid");
        var err = form.parentNode.querySelector(".nl-error");
        if (err) err.remove();
      });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var err = form.parentNode.querySelector(".nl-error");
        if (!input.value || !input.checkValidity()) {
          input.classList.add("is-invalid");
          input.setAttribute("aria-invalid", "true");
          if (!err) {
            err = document.createElement("div");
            err.className = "nl-error";
            err.setAttribute("role", "alert");
            form.insertAdjacentElement("afterend", err);
          }
          err.textContent = "Enter a valid email address.";
          input.focus();
          return;
        }
        if (err) err.remove();
        var original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Subscribing…';
        window.setTimeout(function () {
          btn.disabled = false;
          btn.innerHTML = original;
          SC.ui.toast("You're on the list", "Thanks — we'll send the next field note to " + input.value + ".", "success");
          form.reset();
        }, 700);
      });
    }
  }

  function initContact() {
    var form = document.getElementById("contact-form");
    if (!form) return;
    var btn = form.querySelector('button[type="submit"]');
    var btnOriginal = btn.innerHTML;

    function clearFieldError(field) {
      field.classList.remove("is-invalid");
      field.removeAttribute("aria-invalid");
      var summary = form.querySelector("[data-form-errors]");
      if (summary && !form.querySelector(".is-invalid")) summary.hidden = true;
    }

    form.querySelectorAll("input, textarea, select").forEach(function (field) {
      field.addEventListener("input", function () { clearFieldError(field); });
      field.addEventListener("change", function () { clearFieldError(field); });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      form.classList.add("was-validated");

      if (!form.checkValidity()) {
        var invalid = Array.prototype.slice.call(form.querySelectorAll(":invalid"));
        invalid.forEach(function (field) {
          field.classList.add("is-invalid");
          field.setAttribute("aria-invalid", "true");
        });

        var summary = form.querySelector("[data-form-errors]");
        if (!summary) {
          summary = document.createElement("div");
          summary.setAttribute("data-form-errors", "");
          summary.setAttribute("role", "alert");
          form.insertAdjacentElement("afterbegin", summary);
        }
        summary.hidden = false;
        summary.innerHTML =
          '<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>' +
          "<div><strong>We could not send that yet.</strong><span>Please fix " +
          invalid.length + (invalid.length === 1 ? " field below." : " fields below.") + "</span></div>";
        if (invalid[0]) invalid[0].focus();
        return;
      }

      var summaryOk = form.querySelector("[data-form-errors]");
      if (summaryOk) summaryOk.hidden = true;

      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Sending…';

      var payload = {
        name: document.getElementById("c-name").value.trim(),
        email: document.getElementById("c-email").value.trim(),
        role: document.getElementById("c-role").value,
        topic: document.getElementById("c-topic").value,
        message: document.getElementById("c-message").value.trim()
      };

      SC.api.request("/contact", { method: "POST", body: payload })
        .then(function () {
          window.location.href = "thank-you.html?from=contact";
        })
        .catch(function (error) {
          btn.disabled = false;
          btn.innerHTML = btnOriginal;
          var summary = form.querySelector("[data-form-errors]");
          if (!summary) {
            summary = document.createElement("div");
            summary.setAttribute("data-form-errors", "");
            summary.setAttribute("role", "alert");
            form.insertAdjacentElement("afterbegin", summary);
          }
          summary.hidden = false;
          summary.innerHTML =
            '<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>' +
            "<div><strong>Message not sent.</strong><span>" +
            SC.escape(error.message || "Please try again in a moment.") +
            "</span></div>";
          summary.scrollIntoView({ block: "nearest" });
        });
    });
  }

  /* --------------------------------------------------- sticky mobile call-to-action */

  function initStickyCta() {
    if (page === "notfound" || page === "thankyou") return;
    if (document.querySelector(".sticky-cta")) return;
    var bar = document.createElement("div");
    bar.className = "sticky-cta";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Quick actions");
    bar.innerHTML =
      '<div class="sc-copy"><strong>Open your credit desk</strong><span>No card required · ready in a minute</span></div>' +
      '<div class="sc-actions">' +
      '<a class="btn btn-outline-brand btn-sm" href="login.html">Sign in</a>' +
      '<a class="btn btn-brand btn-sm" href="register-shop.html">Get started</a>' +
      "</div>";
    document.body.appendChild(bar);
    document.body.classList.add("has-sticky-cta");
  }

  /* -------------------------------------------------------------------- init */

  document.getElementById("site-nav").innerHTML = navHTML();
  document.getElementById("site-footer").innerHTML = footerHTML();
  document.getElementById("app").innerHTML = (renders[page] || renders.home)();

  document.querySelectorAll(".auth-visual [data-logo]").forEach(function (el) {
    el.innerHTML = SC.ui.logoMark();
  });

  initNav();
  initBackToTop();
  initFooter();
  initContact();
  initStickyCta();
  initReveal();
  initCounters();
})();
