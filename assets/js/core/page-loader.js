/* ==========================================================================
   ShopCredit — page-transition loader
   --------------------------------------------------------------------------
   Clicking an internal link raises a full-screen branded loader *before* the
   browser navigates, and the incoming page keeps it up until it has finished
   loading. That closes the blank frame between two documents, so moving
   between pages reads as one continuous transition instead of a white flash.

   This file is loaded as a BLOCKING script from <head> (no `defer`), so the
   overlay is already in the DOM by the time the new page first paints.
   It must stay dependency-free: nothing here may rely on SC, Bootstrap or
   any other script having run yet.

   It also prefetches the target document on hover/focus, so the click that
   follows usually finds the HTML already in the HTTP cache.

   Requires: the .page-loader styles in assets/css/components.css, and the
   <meta name="sc-shell"> marker that tools/generate-pages.js emits on the 46
   authenticated console shells.
   ========================================================================== */

(function () {
  "use strict";

  var FLAG = "sc:page-loader";  // sessionStorage key: "the previous page asked for the loader"
  var FADE_MS = 160;            // keep in sync with .page-loader's transition
  var FAILSAFE_MS = 8000;       // never leave the overlay stuck on screen

  var node = null;

  /* ------------------------------------------------------------ the flag */
  /* Set on the outgoing page, read (and cleared) by the incoming one. */

  function takeFlag() {
    try {
      var value = window.sessionStorage.getItem(FLAG);
      if (value) window.sessionStorage.removeItem(FLAG);
      return value === "1";
    } catch (err) {
      return false;
    }
  }

  function setFlag() {
    try {
      window.sessionStorage.setItem(FLAG, "1");
    } catch (err) {
      /* Private mode / storage disabled: navigation still works, the incoming
         page just will not know to hold the overlay up. */
    }
  }

  function clearFlag() {
    try {
      window.sessionStorage.removeItem(FLAG);
    } catch (err) {
      /* ignore */
    }
  }

  /* ------------------------------------------------------------- overlay */

  function ensure() {
    if (node && node.parentNode) return node;
    node = document.createElement("div");
    node.className = "page-loader";
    node.setAttribute("role", "status");
    node.setAttribute("aria-label", "Loading ShopCredit");
    node.innerHTML =
      '<div class="page-loader__ring">' +
        '<span class="page-loader__icon"><i class="fa-solid fa-store" aria-hidden="true"></i></span>' +
      "</div>" +
      '<p class="page-loader__name">ShopCredit</p>' +
      '<p class="page-loader__sub">Loading&hellip;</p>';
    /* From <head> there is no <body> yet; a fixed-position child of <html>
       paints exactly the same, so use whichever exists. */
    (document.body || document.documentElement).appendChild(node);
    return node;
  }

  function dismiss() {
    if (!node || !node.parentNode) return;
    var leaving = node;
    node = null;
    leaving.classList.add("is-leaving");
    window.setTimeout(function () {
      if (leaving.parentNode) leaving.parentNode.removeChild(leaving);
    }, FADE_MS);
  }

  function hardRemove() {
    if (node && node.parentNode) node.parentNode.removeChild(node);
    node = null;
  }

  /* ------------------------------------------------------------- links */

  function isInternalLink(anchor) {
    if (!anchor) return false;
    if (anchor.target && anchor.target !== "_self") return false;
    if (anchor.hasAttribute("download")) return false;
    var rel = anchor.getAttribute("rel");
    if (rel && /\bexternal\b/i.test(rel)) return false;

    var raw = anchor.getAttribute("href");
    if (!raw) return false;
    if (raw.charAt(0) === "#") return false;                    // in-page anchor
    if (/^(mailto|tel|javascript):/i.test(raw)) return false;   // not a page

    var url;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch (err) {
      return false;
    }
    if (url.origin !== window.location.origin) return false;    // off-site
    // A hash change on the page we are already on is not a transition.
    if (
      url.pathname === window.location.pathname &&
      url.search === window.location.search &&
      url.hash
    ) {
      return false;
    }
    return true;
  }

  /* ------------------------------------------------------- prefetching */
  /* Warms the HTTP cache for the document the user is about to ask for, so
     the click itself does not have to wait out a TTFB. One entry per href,
     and nothing at all on data-saver / 2G connections. */

  var prefetched = Object.create(null);

  function prefetch(anchor) {
    var href = anchor.href;
    if (prefetched[href]) return;
    prefetched[href] = true;

    var conn = navigator.connection;
    if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ""))) return;

    var link = document.createElement("link");
    link.rel = "prefetch";
    link.as = "document";
    link.href = href;
    document.head.appendChild(link);
  }

  function onIntent(event) {
    var target = event.target;
    var anchor = target && target.closest ? target.closest("a") : null;
    if (isInternalLink(anchor)) prefetch(anchor);
  }

  /* ------------------------------------------------------- navigation */

  function onLinkClick(event) {
    // Let browser gestures through: middle/right click, new-tab modifiers,
    // and anything another handler already handled.
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    var target = event.target;
    var anchor = target && target.closest ? target.closest("a") : null;
    if (!isInternalLink(anchor)) return;

    setFlag();
    ensure();

    /* If navigation never happens (something downstream cancels it), take the
       overlay back down rather than stranding the user behind it. */
    window.setTimeout(dismiss, FAILSAFE_MS);
  }

  /* ----------------------------------------------------- page lifecycle */

  function dismissWhenReady() {
    function reveal() {
      // One frame: let the fade-in commit before we start fading out.
      window.requestAnimationFrame(dismiss);
    }
    if (document.readyState === "complete") reveal();
    else window.addEventListener("load", reveal, { once: true });
    window.setTimeout(dismiss, FAILSAFE_MS);
  }

  /* ---------------------------------------------------------- bootstrap */
  /* Runs from <head>, i.e. before the first paint, which is the whole point:
     there must never be a frame of empty page between two documents. */

  function start() {
    var hadFlag = takeFlag();
    var isShell = !!document.querySelector('meta[name="sc-shell"]');

    if (!isShell && !hadFlag) return;   // public page with nothing pending

    ensure();

    if (isShell) {
      /* A console shell ships an empty #app-content; its real content only
         exists after /auth/me and the data bootstrap return. `load` fires
         BEFORE that, so it is not the signal here - app.render() hides us. */
      window.setTimeout(dismiss, FAILSAFE_MS);
    } else {
      dismissWhenReady();
    }
  }

  /* Always listen for link clicks and hover intent, whether or not this page
     owes a loader. Capture phase, so the prefetch wins the race with any
     handler that might stop propagation. */
  document.addEventListener("click", onLinkClick, false);
  document.addEventListener("pointerover", onIntent, true);
  document.addEventListener("focusin", onIntent, true);

  /* Small surface for app-common.js; absent everywhere else. */
  window.SCPageLoader = { show: ensure, hide: dismiss };

  /* Coming back through the back/forward cache restores this document with
     the overlay still mounted - drop it (and any stale flag) on the spot. */
  window.addEventListener("pageshow", function (event) {
    if (!event.persisted) return;
    clearFlag();
    hardRemove();
  });

  start();
})();
