/* ==========================================================================
   ShopCredit — business flows
   Approval, issuance, repayments, applications, notifications and audit trail.
   ========================================================================== */

(function () {
  var SC = window.SC;

  function actor() {
    return SC.auth.user() || { name: "System", role: "system", shopId: "" };
  }

  function nowISO() { return new Date().toISOString(); }

  function addLog(action, detail, type, shopId) {
    var user = actor();
    return SC.store.insert("logs", {
      actorName: user.name,
      actorRole: user.role,
      action: action,
      detail: detail,
      type: type || "system",
      date: nowISO(),
      shopId: shopId || user.shopId || ""
    });
  }

  function notify(payload) {
    return SC.store.insert("notifications", Object.assign({
      id: SC.uid("n"),
      read: false,
      date: nowISO(),
      type: "info",
      icon: "fa-circle-info"
    }, payload));
  }

  function notifyCustomer(customerId, payload) {
    var customer = SC.data.customer(customerId);
    if (!customer || !customer.userId) return null;
    return notify(Object.assign({ audience: "user", userId: customer.userId }, payload));
  }

  function itemsTotal(items) {
    return SC.round2((items || []).reduce(function (sum, item) {
      return sum + Number(item.qty) * Number(item.unitPrice);
    }, 0));
  }

  function describeApplication(app) {
    var customer = SC.data.customer(app.customerId);
    var label = app.type === "goods" ? "goods credit" : "cash loan";
    return (customer ? customer.name : "A customer") + " · " + SC.money(app.amount) + " " + label;
  }

  function upsert(collection, record) {
    var existing = SC.store.get(collection, record.id);
    if (existing) return SC.store.update(collection, record.id, record);
    return SC.store.insert(collection, record);
  }

  SC.flows = {
    itemsTotal: itemsTotal,

    /* ------------------------------------------------------------- decisions */

    approveApplication: function (appId, note) {
      var app = SC.data.application(appId);
      if (!app) return { ok: false, error: "Application not found." };
      if (app.status !== "pending" && app.status !== "review") {
        return { ok: false, error: "This application has already been decided." };
      }
      return SC.api.request("/applications/" + encodeURIComponent(appId) + "/approve", {
        method: "POST",
        body: { note: note || "" }
      }).then(function (result) {
        var application = SC.api.mapApplication(result.application);
        upsert("applications", application);
        return { ok: true, application: application };
      }).catch(function (error) {
        return { ok: false, error: error.message };
      });
    },

    rejectApplication: function (appId, reason) {
      var app = SC.data.application(appId);
      if (!app) return { ok: false, error: "Application not found." };
      if (app.status !== "pending" && app.status !== "review") {
        return { ok: false, error: "This application has already been decided." };
      }
      if (!reason || !String(reason).trim()) {
        return { ok: false, error: "A rejection reason is required." };
      }
      return SC.api.request("/applications/" + encodeURIComponent(appId) + "/reject", {
        method: "POST",
        body: { reason: String(reason).trim() }
      }).then(function (result) {
        var application = SC.api.mapApplication(result.application);
        upsert("applications", application);
        return { ok: true, application: application };
      }).catch(function (error) {
        return { ok: false, error: error.message };
      });
    },

    /* -------------------------------------------------------------- issuance */

    issueCredit: function (appId, note) {
      var app = SC.data.application(appId);
      if (!app) return { ok: false, error: "Application not found." };
      if (app.status !== "approved") return { ok: false, error: "Only approved applications can be issued." };

      return SC.api.request("/applications/" + encodeURIComponent(appId) + "/issue", {
        method: "POST",
        body: { note: note || "" }
      }).then(function (result) {
        var account = SC.api.mapAccount(result.account);
        var application = SC.api.mapApplication(result.application);
        upsert("accounts", account);
        upsert("applications", application);
        return { ok: true, account: account, application: application };
      }).catch(function (error) {
        return { ok: false, error: error.message };
      });
    },

    /* ------------------------------------------------------------ repayments */

    recordRepayment: function (accountId, amount, method, note, date, idempotencyKey) {
      var account = SC.data.account(accountId);
      if (!account) return { ok: false, error: "Credit account not found." };
      if (account.balance <= 0.004) return { ok: false, error: "This account is already settled." };

      var value = SC.round2(Number(amount));
      if (!value || value <= 0) return { ok: false, error: "Enter a repayment amount greater than zero." };
      if (value > account.balance + 0.01) return { ok: false, error: "Repayment cannot exceed the outstanding balance of " + SC.money(account.balance) + "." };

      var methodValue = method || "cash";
      idempotencyKey = idempotencyKey || ("web-" + SC.uid("payment") + "-" + Date.now());
      return SC.api.request("/accounts/" + encodeURIComponent(accountId) + "/payments", {
        method: "POST",
        body: { amount: value, method: methodValue, note: note || "", date: date || SC.iso(new Date()), idempotencyKey: idempotencyKey }
      }).then(function (result) {
        var repayment = SC.api.mapPayment(result.payment);
        var updatedAccount = SC.api.mapAccount(result.account);
        upsert("repayments", repayment);
        upsert("accounts", updatedAccount);
        if (!repayment.receiptId) {
          return {
            ok: true,
            repayment: repayment,
            receipt: null,
            account: updatedAccount,
            receiptError: "The payment was recorded, but the server did not include its receipt reference."
          };
        }
        return SC.api.request("/receipts/" + encodeURIComponent(repayment.receiptId)).then(function (data) {
          var receipt = SC.api.mapReceipt(data.receipt || data);
          upsert("receipts", receipt);
          return { ok: true, repayment: repayment, receipt: receipt, account: updatedAccount };
        }).catch(function (error) {
          return {
            ok: true,
            repayment: repayment,
            receipt: null,
            account: updatedAccount,
            receiptError: error.message
          };
        });
      }).catch(function (error) {
        return { ok: false, error: error.message };
      });
    },

    /* ---------------------------------------------------------- notifications */

    markRead: function (id) {
      return SC.api.markRead(id).then(function () {
        return SC.store.update("notifications", id, { read: true });
      });
    },

    markAllRead: function (user) {
      var list = SC.data.notificationsFor(user || SC.auth.user());
      return SC.api.markAllRead().then(function (result) {
        list.forEach(function (n) {
          if (!n.read) SC.store.update("notifications", n.id, { read: true });
        });
        return Number(result.updated || 0);
      });
    },

    /* ---------------------------------------------------------- applications */

    applyForCredit: function (payload) {
      var shop = SC.data.shop(payload.shopId);
      var customer = SC.data.customer(payload.customerId);
      if (!shop) return { ok: false, error: "Select a shop to apply to." };
      if (!customer) return { ok: false, error: "Customer record not found." };
      var type = payload.type === "cash" ? "cash" : "goods";
      var amount = type === "goods" ? itemsTotal(payload.items) : SC.round2(Number(payload.amount));
      if (!amount || amount <= 0) return { ok: false, error: "Enter the value of the credit you need." };
      if (type === "cash" && amount > (shop.terms.maxLimit || 5000)) {
        return { ok: false, error: "Requested amount is above this shop's maximum of " + SC.money(shop.terms.maxLimit) + "." };
      }
      var term = Number(payload.termMonths) || shop.terms.minTerm || 1;
      if (term < (shop.terms.minTerm || 1) || term > (shop.terms.maxTerm || 6)) {
        return { ok: false, error: "Choose a term between " + shop.terms.minTerm + " and " + shop.terms.maxTerm + " months." };
      }

      return SC.api.request("/applications", {
        method: "POST",
        body: {
          shopId: shop.id,
          customerId: customer.id,
          type: type,
          amount: type === "cash" ? amount : undefined,
          termMonths: term,
          purpose: payload.purpose || "",
          items: type === "goods" ? (payload.items || []).map(function (item) {
            return { name: item.name, qty: Number(item.qty) || 1, unitPrice: Number(item.unitPrice) || 0 };
          }) : undefined
        }
      }).then(function (result) {
        var application = SC.api.mapApplication(result.application);
        upsert("applications", application);
        return { ok: true, application: application };
      }).catch(function (error) {
        return { ok: false, error: error.message };
      });
    },

    /* --------------------------------------------------------------- customers */

    addCustomer: function (shopId, payload) {
      var name = String(payload.name || "").trim();
      var phone = String(payload.phone || "").trim();
      if (!name || !phone) return Promise.resolve({ ok: false, error: "Name and phone number are required." });
      return SC.api.request("/customers", {
        method: "POST",
        headers: { "X-Shop-Id": shopId },
        body: {
          name: name,
          phone: phone,
          email: String(payload.email || "").trim(),
          nationalId: String(payload.nationalId || "").trim(),
          address: String(payload.address || "").trim(),
          occupation: String(payload.occupation || "").trim(),
          creditLimit: Number(payload.creditLimit) || 1000,
          notes: String(payload.notes || "").trim()
        }
      }).then(function (result) {
        var customer = result.customer;
        customer = Object.assign({}, customer, {
          shopIds: [customer.shopId],
          creditLimit: Number(customer.creditLimit || 0),
          status: String(customer.status || "").toLowerCase(),
          joinedAt: customer.joinedAt || customer.createdAt
        });
        upsert("customers", customer);
        return { ok: true, customer: customer, linked: !!customer.hasPortalLogin };
      }).catch(function (error) {
        return { ok: false, error: error.message };
      });
    },

    addAttendant: function (shopId, payload) {
      var name = String(payload.name || "").trim();
      var email = String(payload.email || "").trim().toLowerCase();
      var password = String(payload.password || "");
      if (!name || !email) return Promise.resolve({ ok: false, error: "Name and email are required." });
      if (password.length < 8 || !/[a-zA-Z]/.test(password)) {
        return Promise.resolve({ ok: false, error: "Use a password of at least 8 characters including a letter." });
      }
      return SC.api.request("/shops/" + encodeURIComponent(shopId) + "/staff", {
        method: "POST",
        body: {
          name: name,
          email: email,
          phone: String(payload.phone || "").trim(),
          password: password
        }
      }).then(function (result) {
        var user = Object.assign({}, result.user, {
          role: "attendant",
          shopId: shopId,
          status: String(result.user.status || "ACTIVE").toLowerCase(),
          joinedAt: result.user.createdAt || nowISO()
        });
        upsert("users", user);
        return { ok: true, user: user, tempPassword: result.tempPassword };
      }).catch(function (error) {
        return { ok: false, error: error.message };
      });
    },

    /* --------------------------------------------------------------- platform */

    setShopStatus: function (shopId, status, reason) {
      var shop = SC.data.shop(shopId);
      if (!shop) return { ok: false, error: "Shop not found." };
      return SC.api.request("/admin/shops/" + encodeURIComponent(shopId) + "/status", {
        method: "POST",
        body: { status: String(status).toUpperCase(), reason: reason || "" }
      }).then(function (result) {
        var updated = Object.assign({}, result.shop, { status: String(result.shop.status || "").toLowerCase() });
        upsert("shops", updated);
        return { ok: true, shop: updated };
      }).catch(function (error) {
        return { ok: false, error: error.message };
      });
    },

    setUserStatus: function (userId, status) {
      var user = SC.data.user(userId);
      if (!user) return Promise.resolve({ ok: false, error: "User not found." });
      var me = SC.auth.user() || {};
      if (user.id === me.id) {
        return Promise.resolve({ ok: false, error: "You cannot change the status of your own account." });
      }
      // Platform admins manage every account; shop owners only their staff.
      if (me.role === "admin") {
        return SC.api.request("/admin/users/" + encodeURIComponent(userId) + "/status", {
          method: "PATCH",
          body: { status: String(status).toUpperCase() }
        }).then(function (result) {
          var nextStatus = String((result.user && result.user.status) || status).toLowerCase();
          SC.store.update("users", userId, { status: nextStatus });
          return { ok: true, user: SC.data.user(userId) };
        }).catch(function (error) {
          return { ok: false, error: error.message };
        });
      }
      if (user.role !== "attendant" || !user.shopId) {
        return Promise.resolve({ ok: false, error: "Only platform administrators can change this account." });
      }
      return SC.api.request("/shops/" + encodeURIComponent(user.shopId) + "/staff/" + encodeURIComponent(userId), {
        method: "PATCH",
        body: { status: String(status).toUpperCase() }
      }).then(function (result) {
        SC.store.update("users", userId, { status: String(result.status || status).toLowerCase() });
        return { ok: true, user: SC.data.user(userId) };
      }).catch(function (error) {
        return { ok: false, error: error.message };
      });
    },

    sendReminder: function (accountId) {
      var account = SC.data.account(accountId);
      if (!account) return Promise.resolve({ ok: false, error: "Account not found." });
      return SC.api.request("/accounts/" + encodeURIComponent(accountId) + "/reminders", {
        method: "POST",
        headers: account.shopId ? { "X-Shop-Id": account.shopId } : {},
        body: {}
      }).then(function () {
        return { ok: true };
      }).catch(function (error) {
        return { ok: false, error: error.message };
      });
    }

  };
})();
