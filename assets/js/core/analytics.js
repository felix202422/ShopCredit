/* ==========================================================================
   ShopCredit — first-party analytics and cookie consent
   • Consent-gated: nothing is recorded until the visitor chooses.
   • First-party only: consented events remain in memory, no third party.
   • The cookie banner appears on every page and can be reopened from the
     footer link "Cookie choices" on any page.
   ========================================================================== */

(function () {
  var SC = (window.SC = window.SC || {});

  var CONSENT_KEY = "shopcredit.consent.v1"; // "all" | "essential"
  var events = [];

  /* Resolve the project root from this script's own URL (works on file://). */
  var script = document.currentScript;
  var src = script ? script.src : "";
  var marker = "/assets/js/";
  var idx = src.indexOf(marker);
  var root = idx >= 0 ? src.slice(0, idx) : ".";

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }

  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }

  var consent = read(CONSENT_KEY, null);

  var analytics = (SC.analytics = {
    consent: function () { return consent; },
    has: function () { return consent === "all"; },

    setConsent: function (value) {
      consent = value === "all" ? "all" : "essential";
      write(CONSENT_KEY, consent);
      if (consent === "all") analytics.pageview();
      try {
        document.dispatchEvent(new CustomEvent("shopcredit:consent", { detail: { consent: consent } }));
      } catch (e) { /* no CustomEvent */ }
    },

    forget: function () {
      consent = null;
      try { localStorage.removeItem(CONSENT_KEY); } catch (e) {}
      events = [];
    },

    track: function (name, props) {
      if (consent !== "all") return false;
      events.push({
        event: name,
        props: props || {},
        path: location.pathname.split("/").pop() || "index.html",
        title: document.title,
        at: new Date().toISOString()
      });
      if (events.length > 200) events = events.slice(-200);
      return true;
    },

    pageview: function () {
      return analytics.track("pageview", { referrer: document.referrer || "" });
    },

    events: function () { return events.slice(); },
    clear: function () { events = []; }
  });

  /* ------------------------------------------------------------ banner UI */

  function showBanner() {
    if (document.querySelector(".cookie-banner")) return;
    if (read(CONSENT_KEY, null)) return;

    var banner = document.createElement("div");
    banner.className = "cookie-banner";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Cookie notice");
    banner.innerHTML =
      '<div class="cb-head"><i class="fa-solid fa-cookie-bite" aria-hidden="true"></i>We use cookies</div>' +
      "<p>Essential cookies keep you signed in and remember your choices. With your permission we also use " +
      'anonymous analytics to see which pages are useful. Read our <a href="' + root + '/privacy.html">Privacy Policy</a> and ' +
      '<a href="' + root + '/terms.html">Terms and Conditions</a>.</p>' +
      '<div class="cb-actions">' +
      '<button class="btn btn-emerald btn-sm" type="button" data-consent="all">Accept all</button>' +
      '<button class="btn btn-light-brand btn-sm" type="button" data-consent="essential">Essential only</button>' +
      '<button class="cb-choices" type="button" data-consent="essential">I will decide later</button>' +
      "</div>";
    document.body.appendChild(banner);
    /* Force a style flush so the entrance transition still plays without rAF. */
    void banner.offsetWidth;
    banner.classList.add("is-visible");

    banner.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-consent]");
      if (!btn) return;
      analytics.setConsent(btn.getAttribute("data-consent"));
      banner.classList.remove("is-visible");
      window.setTimeout(function () { if (banner.parentNode) banner.parentNode.removeChild(banner); }, 550);
    });
  }

  function hideBanner() {
    var banner = document.querySelector(".cookie-banner");
    if (!banner) return;
    banner.classList.remove("is-visible");
    window.setTimeout(function () { if (banner.parentNode) banner.parentNode.removeChild(banner); }, 550);
  }

  function reopenBanner() {
    try { localStorage.removeItem(CONSENT_KEY); } catch (e) {}
    consent = null;
    hideBanner();
    window.setTimeout(showBanner, 320);
  }

  /* Footer "Cookie choices" link re-opens the banner on any page. */
  document.addEventListener("click", function (e) {
    var link = e.target.closest("[data-cookie-choices]");
    if (!link) return;
    e.preventDefault();
    reopenBanner();
  });

  function start() {
    showBanner();
    if (consent === "all") analytics.pageview();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
