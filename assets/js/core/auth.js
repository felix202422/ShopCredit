/* ==========================================================================
   ShopCredit — session, guards, role routing
   ========================================================================== */

(function () {
  var SC = window.SC;
  var cached = null;

  function clearSession() {
    cached = null;
    if (SC.api) SC.api.setCurrentUser(null);
  }

  SC.auth = {
    quickAccounts: [
      { role: "shop", email: "owner@shopcredit.co.tz", label: "Shop owner", name: "Amina Yusuf", desc: "Mwangaza General Store" },
      { role: "customer", email: "customer@shopcredit.co.tz", label: "Customer", name: "Daniel Mwangi", desc: "Active borrower" },
      { role: "attendant", email: "attendant@shopcredit.co.tz", label: "Attendant", name: "Grace Njeri", desc: "Mwangaza credit desk" },
      { role: "admin", email: "admin@shopcredit.co.tz", label: "Administrator", name: "Peter Okafor", desc: "Platform control" }
    ],

    homeFor: function (role) {
      var meta = SC.roleMeta[role];
      return meta ? meta.home : "login.html";
    },

    session: function () {
      if (cached) return cached;
      var user = SC.api && SC.api.currentUser;
      if (!user) return null;
      cached = { session: { role: user.role }, user: user };
      return cached;
    },

    user: function () {
      var s = SC.auth.session();
      return s ? s.user : null;
    },

    isLoggedIn: function () { return !!SC.auth.session(); },

    startSession: function (user, redirect) {
      var session = { role: user.role };
      cached = { session: session, user: user };
      if (SC.api) SC.api.setCurrentUser(user);
      if (redirect !== false) {
        window.location.href = SC.url(SC.auth.homeFor(user.role));
      }
      return user;
    },

    login: function (email, password) {
      return SC.api.signIn(String(email || "").trim().toLowerCase(), password)
        .then(function (user) {
          SC.auth.startSession(user, false);
          return { ok: true, user: user };
        })
        .catch(function (error) {
          return { ok: false, error: error.message };
        });
    },

    loginAs: function (email) {
      return SC.auth.login(email, SC.DEFAULT_PASSWORD);
    },

    logout: function () {
      return SC.api.signOut().then(function () {
        clearSession();
        window.location.href = SC.url("login.html");
      }).catch(function (error) {
        if (error.status === 401) {
          clearSession();
          window.location.href = SC.url("login.html");
          return;
        }
        if (SC.ui && SC.ui.toast) SC.ui.toast("Could not sign out", error.message, "error");
      });
    },

    /** Guard used by the app shell + page scripts. Redirects when unauthorized. */
    require: function (roles) {
      var allowed = !roles ? null : (Array.isArray(roles) ? roles : [roles]);
      var current = SC.auth.session();
      if (!current) {
        var next = encodeURIComponent(window.location.pathname.split("/").pop() + window.location.search);
        window.location.replace(SC.url("login.html?next=" + next));
        return null;
      }
      if (allowed && allowed.indexOf(current.user.role) < 0) {
        window.location.replace(SC.url(SC.auth.homeFor(current.user.role)));
        return null;
      }
      return current.user;
    },

    requireGuest: function () {
      var current = SC.auth.session();
      if (current) {
        window.location.replace(SC.url(SC.auth.homeFor(current.user.role)));
        return false;
      }
      return true;
    }
  };
})();
