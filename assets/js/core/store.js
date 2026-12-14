/* ==========================================================================
   ShopCredit — in-memory API data store + selectors
   ========================================================================== */

(function () {
  var SC = window.SC;
  var KEY = "shopcredit.db.v1";
  var db = null;

  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem("shopcredit.session.v1");
  } catch (error) {
    console.error("ShopCredit: unable to clear legacy browser records", error);
  }

  function persist() {
    return false;
  }

  function ensure() {
    if (db) return db;
    db = SC.seed.build();
    return db;
  }

  function emit(collection, action, payload) {
    document.dispatchEvent(new CustomEvent("sc:datachanged", {
      detail: { collection: collection, action: action, payload: payload || null }
    }));
  }

  SC.store = {
    KEY: KEY,
    get data() { return ensure(); },
    all: function (name) {
      var d = ensure();
      return Array.isArray(d[name]) ? d[name] : [];
    },
    get: function (name, id) {
      return ensure()[name] ? ensure()[name].find(function (x) { return x.id === id; }) || null : null;
    },
    query: function (name, predicate) {
      var items = ensure()[name] || [];
      return predicate ? items.filter(predicate) : items.slice();
    },
    count: function (name, predicate) {
      return SC.store.query(name, predicate).length;
    },
    insert: function (name, record) {
      ensure();
      if (!record.id) record.id = SC.uid(name);
      if (!Array.isArray(db[name])) db[name] = [];
      db[name].unshift(record);
      persist();
      emit(name, "insert", record);
      return record;
    },
    update: function (name, id, patch) {
      ensure();
      var record = (db[name] || []).find(function (x) { return x.id === id; });
      if (!record) return null;
      Object.assign(record, patch);
      persist();
      emit(name, "update", record);
      return record;
    },
    remove: function (name, id) {
      ensure();
      var list = db[name] || [];
      var idx = list.findIndex(function (x) { return x.id === id; });
      if (idx < 0) return false;
      var removed = list.splice(idx, 1)[0];
      persist();
      emit(name, "remove", removed);
      return true;
    },
    save: function () { ensure(); persist(); emit("*", "save"); },
    reset: function () {
      db = null;
      ensure();
      emit("*", "reset");
      return db;
    },
    replace: function (data) {
      if (!data || !Array.isArray(data.shops)) {
        throw new Error("The server returned an invalid workspace data set.");
      }
      db = data;
      db.settings = db.settings || {};
      db.settings.platform = db.settings.platform || { currency: "TZS" };
      emit("*", "load");
      return db;
    },
    replaceCollection: function (name, records) {
      ensure();
      db[name] = Array.isArray(records) ? records : [];
      emit(name, "load", db[name]);
      return db[name];
    },
    exportJSON: function () {
      var snapshot = JSON.parse(JSON.stringify(ensure()));
      snapshot.settings = snapshot.settings || {};
      snapshot.settings.platform = snapshot.settings.platform || {};
      snapshot.settings.platform.currency = "TZS";
      snapshot.users = (snapshot.users || []).map(function (user) {
        delete user.password;
        return user;
      });
      return JSON.stringify(snapshot, null, 2);
    },
    onChange: function (handler) {
      document.addEventListener("sc:datachanged", handler);
      return function () { document.removeEventListener("sc:datachanged", handler); };
    }
  };

  /* ------------------------------------------------------------------------
     Selectors & derived data
     ------------------------------------------------------------------------ */

  SC.data = {
    user: function (id) { return SC.store.get("users", id); },
    shop: function (id) { return SC.store.get("shops", id); },
    customer: function (id) { return SC.store.get("customers", id); },
    application: function (id) { return SC.store.get("applications", id); },
    account: function (id) { return SC.store.get("accounts", id); },
    repayment: function (id) { return SC.store.get("repayments", id); },
    receipt: function (id) { return SC.store.get("receipts", id); },

    shopCustomers: function (shopId) {
      return SC.store.query("customers", function (c) {
        return (c.shopIds || []).indexOf(shopId) >= 0;
      });
    },
    appsForShop: function (shopId) {
      return SC.store.query("applications", function (a) { return a.shopId === shopId; })
        .sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    },
    appsForCustomer: function (customerId) {
      return SC.store.query("applications", function (a) { return a.customerId === customerId; })
        .sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    },
    accountsForShop: function (shopId) {
      return SC.store.query("accounts", function (a) { return a.shopId === shopId; })
        .sort(function (a, b) { return new Date(b.issuedAt) - new Date(a.issuedAt); });
    },
    accountsForCustomer: function (customerId) {
      return SC.store.query("accounts", function (a) { return a.customerId === customerId; })
        .sort(function (a, b) { return new Date(b.issuedAt) - new Date(a.issuedAt); });
    },
    repaymentsForShop: function (shopId) {
      return SC.store.query("repayments", function (r) { return r.shopId === shopId; })
        .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    },
    repaymentsForCustomer: function (customerId) {
      return SC.store.query("repayments", function (r) { return r.customerId === customerId; })
        .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    },
    repaymentsForAccount: function (accountId) {
      return SC.store.query("repayments", function (r) { return r.accountId === accountId; })
        .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    },
    receiptsForShop: function (shopId) {
      return SC.store.query("receipts", function (r) { return r.shopId === shopId; })
        .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    },
    receiptsForCustomer: function (customerId) {
      return SC.store.query("receipts", function (r) { return r.customerId === customerId; })
        .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    },
    receiptsForAccount: function (accountId) {
      return SC.store.query("receipts", function (r) { return r.accountId === accountId; })
        .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    },

    notificationsFor: function (user) {
      if (!user || user.notificationsEnabled === false) return [];
      return SC.store.query("notifications", function (n) {
        if (user.role === "admin") return n.audience === "admin";
        if (user.role === "customer") return n.audience === "user" && n.userId === user.id;
        return n.audience === "shop" && n.shopId === user.shopId;
      }).sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    },
    unreadCount: function (user) {
      return SC.data.notificationsFor(user).filter(function (n) { return !n.read; }).length;
    },
    logsFor: function (user) {
      var logs = SC.store.query("logs").sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
      if (!user) return logs;
      if (user.role === "admin") return logs;
      return logs.filter(function (l) { return l.shopId === user.shopId; });
    },

    shopStats: function (shopId) {
      var accounts = SC.data.accountsForShop(shopId);
      var apps = SC.data.appsForShop(shopId);
      var reps = SC.data.repaymentsForShop(shopId);
      var customers = SC.data.shopCustomers(shopId);
      var outstandingAccounts = accounts.filter(function (a) { return a.balance > 0.004; });
      var overdue = accounts.filter(function (a) { return a.status === "overdue"; });
      var monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      var collectedMonth = SC.sum(reps.filter(function (r) { return new Date(r.date) >= monthStart; }), "amount");
      var collectedTotal = SC.sum(reps, "amount");
      var totalDue = SC.sum(accounts, "totalPayable");
      return {
        customers: customers.length,
        accounts: accounts.length,
        openAccounts: outstandingAccounts.length,
        pendingApplications: apps.filter(function (a) { return a.status === "pending"; }).length,
        approvedApplications: apps.filter(function (a) { return a.status === "approved"; }).length,
        activeAccounts: accounts.filter(function (a) { return a.status === "active"; }).length,
        overdueAccounts: overdue.length,
        closedAccounts: accounts.filter(function (a) { return a.status === "closed"; }).length,
        outstanding: SC.sum(outstandingAccounts, "balance"),
        overdueAmount: SC.sum(overdue, "balance"),
        collectedMonth: collectedMonth,
        collectedTotal: collectedTotal,
        portfolioPrincipal: SC.sum(accounts, "principal"),
        collectionRate: totalDue ? Math.round((collectedTotal / totalDue) * 100) : 0,
        goodsExposure: SC.sum(accounts.filter(function (a) { return a.type === "goods" && a.balance > 0; }), "balance"),
        cashExposure: SC.sum(accounts.filter(function (a) { return a.type === "cash" && a.balance > 0; }), "balance"),
        avgLoan: accounts.length ? SC.round2(SC.sum(accounts, "principal") / accounts.length) : 0
      };
    },

    customerStats: function (customerId) {
      var accounts = SC.data.accountsForCustomer(customerId);
      var apps = SC.data.appsForCustomer(customerId);
      var reps = SC.data.repaymentsForCustomer(customerId);
      var open = accounts.filter(function (a) { return a.balance > 0.004; });
      return {
        totalBorrowed: SC.sum(accounts, "principal"),
        outstanding: SC.sum(open, "balance"),
        repaid: SC.sum(reps, "amount"),
        overdue: accounts.filter(function (a) { return a.status === "overdue"; }).length,
        activeAccounts: open.length,
        pendingApplications: apps.filter(function (a) { return a.status === "pending"; }).length,
        accounts: accounts
      };
    },

    platformStats: function () {
      var shops = SC.store.all("shops");
      var accounts = SC.store.all("accounts");
      var reps = SC.store.all("repayments");
      var monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      var activeShops = shops.filter(function (s) { return s.status === "active"; });
      var pendingShops = shops.filter(function (s) { return s.status === "pending"; });
      var suspendedShops = shops.filter(function (s) { return s.status === "suspended"; });
      var outstanding = SC.sum(accounts.filter(function (a) { return a.balance > 0.004; }), "balance");
      var totalDue = SC.sum(accounts, "totalPayable");
      var collected = SC.sum(reps, "amount");
      return {
        shops: shops.length,
        activeShops: activeShops.length,
        pendingShops: pendingShops.length,
        suspendedShops: suspendedShops.length,
        users: SC.store.all("users").length,
        customers: SC.store.all("customers").length,
        accounts: accounts.length,
        openAccounts: accounts.filter(function (a) { return a.balance > 0.004; }).length,
        pendingApplications: SC.store.all("applications").filter(function (a) { return a.status === "pending"; }).length,
        approvedApplications: SC.store.all("applications").filter(function (a) { return a.status === "approved"; }).length,
        overdueAccounts: accounts.filter(function (a) { return a.status === "overdue"; }).length,
        outstanding: outstanding,
        collectedMonth: SC.sum(reps.filter(function (r) { return new Date(r.date) >= monthStart; }), "amount"),
        collectedTotal: collected,
        collectionRate: totalDue ? Math.round((collected / totalDue) * 100) : 0,
        goodsExposure: SC.sum(accounts.filter(function (a) { return a.type === "goods" && a.balance > 0; }), "balance"),
        cashExposure: SC.sum(accounts.filter(function (a) { return a.type === "cash" && a.balance > 0; }), "balance")
      };
    },

    shopLogs: function (shopId) {
      return SC.store.query("logs", function (l) { return l.shopId === shopId; })
        .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    },

    nextRef: function (collection, prefix, floor) {
      var items = SC.store.all(collection);
      var max = floor || 1000;
      items.forEach(function (item) {
        var n = parseInt(String(item.ref || "").replace(/\D+/g, ""), 10);
        if (!isNaN(n) && n > max) max = n;
      });
      return prefix + "-" + (max + 1);
    },

    monthsBack: function (count) {
      var out = [];
      var base = new Date();
      base.setDate(1);
      for (var i = count - 1; i >= 0; i--) {
        var d = new Date(base.getFullYear(), base.getMonth() - i, 1);
        out.push({
          key: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"),
          label: d.toLocaleDateString("en-US", { month: "short" }),
          year: d.getFullYear(),
          month: d.getMonth(),
          start: new Date(d.getFullYear(), d.getMonth(), 1),
          end: new Date(d.getFullYear(), d.getMonth() + 1, 1)
        });
      }
      return out;
    }
  };

  /* Reconcile stored statuses with real dates. Keep this idempotent. */
  SC.data.reconcile = function () {
    var changed = false;
    SC.store.all("accounts").forEach(function (a) {
      if (a.balance <= 0.004 && a.status !== "closed") {
        a.status = "closed";
        changed = true;
      } else if (a.balance > 0.004 && a.status === "active" && a.nextDueDate) {
        var due = SC.toDate(a.nextDueDate);
        if (due && due < new Date(new Date().toDateString())) {
          a.status = "overdue";
          changed = true;
        }
      }
    });
    if (changed) SC.store.save();
  };
})();
