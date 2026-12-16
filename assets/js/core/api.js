/* ==========================================================================
   ShopCredit — backend API client and authenticated data bootstrap
   ========================================================================== */

(function () {
  var SC = window.SC;
  var csrfToken = "";
  var currentUser = null;
  var base = window.SC_API_BASE_URL || (
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
      ? window.location.protocol + "//" + window.location.hostname + ":4000/api/v1"
      : "/api/v1"
  );

  function request(path, options) {
    options = options || {};
    var headers = Object.assign({ "Content-Type": "application/json" }, options.headers || {});
    if (options.method && options.method !== "GET" && csrfToken) {
      headers["X-CSRF-Token"] = csrfToken;
    }
    return fetch(base + path, {
      method: options.method || "GET",
      credentials: "include",
      headers: headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (body) {
        if (!response.ok) {
          var message = body && body.error && body.error.message;
          var error = new Error(message || "The server could not complete the request.");
          error.status = response.status;
          throw error;
        }
        return body;
      });
    });
  }

  function pages(path) {
    var items = [];
    function load(page) {
      return request(path + (path.indexOf("?") < 0 ? "?" : "&") + "page=" + page + "&limit=100")
        .then(function (result) {
          var rows = Array.isArray(result.items) ? result.items : [];
          items = items.concat(rows);
          if (items.length < Number(result.total || rows.length) && rows.length) return load(page + 1);
          return items;
        });
    }
    return load(1);
  }

  function lower(value) {
    return String(value || "").toLowerCase();
  }

  function mapShop(shop) {
    return Object.assign({}, shop, {
      status: lower(shop.status),
      ownerId: shop.ownerId || (shop.owner && shop.owner.id) || "",
      joinedAt: shop.joinedAt || shop.createdAt,
      initials: SC.initials(shop.name),
      terms: {
        rate: Number(shop.defaultRate || 0),
        maxLimit: Number(shop.maxLimit || 0),
        minTerm: Number(shop.minTerm || 1),
        maxTerm: Number(shop.maxTerm || 1)
      }
    });
  }

  function mapCustomer(customer) {
    return Object.assign({}, customer, {
      shopIds: customer.shopId ? [customer.shopId] : [],
      joinedAt: customer.joinedAt || customer.createdAt,
      creditLimit: Number(customer.creditLimit || 0),
      status: lower(customer.status)
    });
  }

  function mapApplication(application) {
    var status = lower(application.status);
    if (status === "cancelled") status = "withdrawn";
    return Object.assign({}, application, {
      type: lower(application.type),
      status: status,
      amount: Number(application.amount || 0),
      interestRate: Number(application.interestRate || 0),
      items: (application.items || []).map(function (item) {
        return Object.assign({}, item, { unitPrice: Number(item.unitPrice || 0) });
      }),
      customerName: application.customerName || (application.customer || {}).name || "",
      shopName: application.shopName || (application.shop || {}).name || "",
      reviewedBy: application.reviewedByName || ""
    });
  }

  function mapAccount(account) {
    var status = lower(account.status);
    if (status === "paid") status = "closed";
    if (status === "partially_paid") status = "active";
    return Object.assign({}, account, {
      type: lower(account.type),
      status: status,
      principal: Number(account.principal || 0),
      interestRate: Number(account.interestRate || 0),
      totalPayable: Number(account.totalPayable || 0),
      amountPaid: Number(account.amountPaid || 0),
      balance: Number(account.balance || 0),
      items: account.items || [],
      issuedBy: account.issuedByName || ""
    });
  }

  function mapPayment(payment) {
    return Object.assign({}, payment, {
      amount: Number(payment.amount || 0),
      principalPortion: Number(payment.principalPortion || 0),
      interestPortion: Number(payment.interestPortion || 0),
      method: lower(payment.method),
      recordedBy: payment.recordedByName || ""
    });
  }

  function mapReceipt(receipt) {
    return Object.assign({}, receipt, {
      repaymentId: receipt.paymentId || receipt.repaymentId,
      amount: Number(receipt.amount || 0),
      balanceAfter: Number(receipt.balanceAfter || 0),
      method: lower(receipt.method),
      issuedBy: receipt.issuedByName || receipt.issuedBy || "",
      issuedTo: receipt.issuedToName || receipt.issuedTo || ""
    });
  }

  function mapNotification(notification) {
    var audience = lower(notification.audience);
    return Object.assign({}, notification, {
      date: notification.createdAt || notification.date,
      type: lower(notification.type),
      audience: audience === "customer" ? "user" : audience,
      userId: notification.userId || (audience === "customer" ? (currentUser || {}).id : undefined)
    });
  }

  function mapUser(me) {
    var user = me.user;
    var membership = (me.shops || [])[0] || null;
    var role = lower(user.role);
    currentUser = Object.assign({}, user, {
      role: role,
      status: lower(user.status),
      shopId: membership ? membership.shopId : "",
      customerId: me.customerId || "",
      shopIds: (me.shops || []).map(function (shop) { return shop.shopId; }),
      memberships: me.shops || []
    });
    csrfToken = me.csrfToken || "";
    return currentUser;
  }

  function loadData(user, page) {
    var jobs = [
      pages(user.role === "admin" ? "/admin/shops" : "/shops").then(function (rows) {
        return rows.map(mapShop);
      }),
      pages("/applications").then(function (rows) { return rows.map(mapApplication); }),
      pages("/accounts").then(function (rows) { return rows.map(mapAccount); }),
      pages("/payments").then(function (rows) { return rows.map(mapPayment); })
    ];
    if (user.role === "shop" || user.role === "attendant" || user.role === "admin") {
      jobs.push(pages("/customers").then(function (rows) { return rows.map(mapCustomer); }));
    } else {
      jobs.push(Promise.resolve([]));
    }
    if (user.role !== "customer" || user.customerId) {
      jobs.push(pages("/receipts").then(function (rows) { return rows.map(mapReceipt); }));
      jobs.push(pages("/notifications").then(function (rows) { return rows.map(mapNotification); }));
    } else {
      jobs.push(Promise.resolve([]), Promise.resolve([]));
    }
    if (user.role !== "customer" || user.customerId) {
      jobs.push(request("/reports/dashboard"));
    } else {
      jobs.push(Promise.resolve({}));
    }
    if (user.role === "shop" && user.shopId) {
      jobs.push(request("/shops/" + encodeURIComponent(user.shopId) + "/settings"));
    } else {
      jobs.push(Promise.resolve(null));
    }
    // Admin-only platform data: settings form, user directory, audit trail.
    if (user.role === "admin") {
      jobs.push(request("/admin/settings"));
      jobs.push(request("/admin/users"));
      jobs.push(request("/admin/audit"));
    } else {
      jobs.push(Promise.resolve(null), Promise.resolve(null), Promise.resolve(null));
    }

    return Promise.all(jobs).then(function (result) {
      var shops = result[0];
      var apps = result[1];
      var accounts = result[2];
      var payments = result[3];
      var customers = result[4];
      var receipts = result[5];
      var notifications = result[6];
      var report = result[7];
      var shopSettings = result[8];
      var adminSettings = result[9];
      var adminUsers = result[10];
      var adminAudit = result[11];

      if (user.shopId && !shops.some(function (shop) { return shop.id === user.shopId; })) {
        return request("/shops/" + encodeURIComponent(user.shopId)).then(function (data) {
          shops.push(mapShop(data.shop || data));
          return finish();
        });
      }
      return finish();

      function finish() {
        var users = [user];
        shops.forEach(function (shop) {
          if (shop.owner && shop.owner.id && !users.some(function (item) { return item.id === shop.owner.id; })) {
            users.push(Object.assign({}, shop.owner, { role: "shop", status: "active", shopId: shop.id }));
          }
        });
        if (user.role === "shop" && user.shopId) {
          var ownedShop = shops.find(function (shop) { return shop.id === user.shopId; });
          if (ownedShop) ownedShop.ownerId = user.id;
        }
        if (user.role === "shop" || user.role === "attendant") {
          return request("/shops/" + encodeURIComponent(user.shopId) + "/staff").then(function (data) {
            var staffList = (data.attendants || data.staff || data.items || []);
            if (data.owner) staffList = staffList.concat([data.owner]);
            staffList.forEach(function (staff) {
              if (users.some(function (item) { return item.id === staff.id; })) return;
              users.push(Object.assign({}, staff, {
                role: lower(staff.role),
                status: lower(staff.membershipStatus || staff.status),
                shopId: user.shopId
              }));
            });
            replaceStore();
          }, function (error) {
            if (error.status === 403 || error.status === 404) {
              replaceStore();
              return;
            }
            throw error;
          });
        }
        replaceStore();

        function replaceStore() {
          var data = {
            version: 1,
            shops: shops,
            customers: customers,
            users: (adminUsers && Array.isArray(adminUsers.items)) ? adminUsers.items : users,
            applications: apps,
            accounts: accounts,
            repayments: payments,
            receipts: receipts,
            notifications: notifications,
            logs: (adminAudit && Array.isArray(adminAudit.items)) ? adminAudit.items : [],
            settings: {
              platform: (adminSettings && adminSettings.settings)
                ? adminSettings.settings
                : { currency: "TZS" }
            },
            report: report
          };
          if (shopSettings) {
            data.settings.shops = {};
            data.settings.shops[user.shopId] = Object.assign({}, shopSettings.terms, shopSettings.prefs);
          }
          SC.store.replace(data);
          var id = new URLSearchParams(window.location.search).get("id");
          if (id && page === "credit-details") {
            return request("/accounts/" + encodeURIComponent(id)).then(function (detail) {
              var account = mapAccount(detail.account || detail);
              account.schedule = (detail.schedule || account.schedule || []).map(function (row) {
                return Object.assign({}, row, {
                  amountDue: Number(row.amountDue || 0),
                  amountPaid: Number(row.amountPaid || 0),
                  status: lower(row.status)
                });
              });
              SC.store.update("accounts", account.id, account);
              (detail.payments || []).forEach(function (payment) {
                var mapped = mapPayment(payment);
                var existing = SC.store.get("repayments", mapped.id);
                if (existing) SC.store.update("repayments", mapped.id, mapped);
                else SC.store.insert("repayments", mapped);
              });
            });
          }
          return undefined;
        }
      }
    });
  }

  SC.api = {
    request: request,
    get currentUser() { return currentUser; },
    get csrfToken() { return csrfToken; },
    setCurrentUser: function (user) { currentUser = user; },
    bootstrap: function (role, page) {
      return request("/auth/me").then(function (me) {
        var user = mapUser(me);
        if (role && user.role !== role) {
          throw new Error("This account does not have access to this workspace.");
        }
        return loadData(user, page).then(function () { return user; });
      });
    },
    signIn: function (email, password) {
      return request("/auth/login", { method: "POST", body: { email: email, password: password } })
        .then(function (result) {
          csrfToken = result.csrfToken || "";
          return request("/auth/me").then(function (me) { return mapUser(me); });
        });
    },
    signOut: function () {
      return request("/auth/logout", { method: "POST" }).then(function () {
        csrfToken = "";
        currentUser = null;
      });
    },
    register: function (role, payload) {
      return request("/auth/register/" + role, { method: "POST", body: payload });
    },
    mapApplication: mapApplication,
    mapAccount: mapAccount,
    mapPayment: mapPayment,
    mapReceipt: mapReceipt,
    refreshNotifications: function () {
      return pages("/notifications").then(function (items) {
        items = items.map(mapNotification);
        SC.store.replaceCollection("notifications", items);
        return items;
      });
    },
    markRead: function (id) {
      return request("/notifications/" + encodeURIComponent(id) + "/read", { method: "PATCH" });
    },
    markAllRead: function () {
      return request("/notifications/read-all", { method: "POST" });
    }
  };
})();
