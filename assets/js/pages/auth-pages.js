/* ==========================================================================
   ShopCredit — auth pages
   Login, quick sign-in chips, shop registration and customer registration.
   Fills #auth-root based on body[data-page].
   ========================================================================== */

(function () {
  var SC = window.SC;
  var root = document.getElementById("auth-root");
  if (!root) return;

  var page = document.body.getAttribute("data-page") || "login";

  var CATEGORIES = [
    "Groceries & household",
    "Fresh produce",
    "Beauty & personal care",
    "Hardware & building",
    "Fashion & apparel",
    "Electronics & appliances",
    "Food & beverage",
    "Books & stationery",
    "Kitchen & home",
    "Other retail"
  ];

  /* ------------------------------------------------------------- chrome bits */

  function paintChrome() {
    SC.$$("[data-logo]").forEach(function (el) {
      el.innerHTML = SC.ui.logoMark();
    });

    var socialHost = document.getElementById("auth-socials");
    if (socialHost) {
      socialHost.innerHTML = SC.socials.map(function (s) {
        return '<a class="social-link ' + s.cls + '" href="' + s.href +
          '" target="_blank" rel="noopener" aria-label="ShopCredit on ' + s.name + '">' +
          '<i class="' + s.icon + '" aria-hidden="true"></i></a>';
      }).join("");
    }
  }

  function passwordField(id, label, opts) {
    opts = opts || {};
    return (
      '<div class="mb-3">' +
      '<label class="form-label" for="' + id + '">' + label + ' <span class="req">*</span></label>' +
      '<div class="pw-wrap">' +
      '<input class="form-control" id="' + id + '" name="' + (opts.name || id) + '" type="password" autocomplete="' +
      (opts.autocomplete || "new-password") + '" placeholder="' + (opts.placeholder || "At least 8 characters") + '" required>' +
      '<button class="pw-toggle" type="button" data-toggle-password="' + id + '" aria-label="Show password">' +
      '<i class="fa-regular fa-eye" aria-hidden="true"></i></button>' +
      "</div>" +
      '<div class="invalid-feedback" data-feedback-for="' + id + '"></div>' +
      (opts.help ? '<div class="form-hint">' + opts.help + "</div>" : "") +
      "</div>"
    );
  }

  function textField(opts) {
    return (
      '<div class="' + (opts.col || "mb-3") + '">' +
      '<label class="form-label" for="' + opts.id + '">' + opts.label +
      (opts.required === false ? "" : ' <span class="req">*</span>') + "</label>" +
      '<input class="form-control" id="' + opts.id + '" name="' + (opts.name || opts.id) + '" type="' + (opts.type || "text") +
      '" autocomplete="' + (opts.autocomplete || "off") + '" placeholder="' + (opts.placeholder || "") + '"' +
      (opts.required === false ? "" : " required") + ">" +
      '<div class="invalid-feedback" data-feedback-for="' + opts.id + '"></div>' +
      "</div>"
    );
  }

  function setFieldError(id, message) {
    var input = document.getElementById(id);
    var fb = document.querySelector('[data-feedback-for="' + id + '"]');
    if (!input) return;
    if (message) {
      input.classList.add("is-invalid");
      input.setAttribute("aria-invalid", "true");
      if (fb) {
        fb.textContent = message;
        fb.classList.add("d-block");
      }
    } else {
      input.classList.remove("is-invalid");
      input.removeAttribute("aria-invalid");
      if (fb) fb.classList.remove("d-block");
    }
  }

  function clearErrors(form) {
    SC.$$(".is-invalid", form).forEach(function (el) { el.classList.remove("is-invalid"); });
    SC.$$(".invalid-feedback.d-block", form).forEach(function (el) { el.classList.remove("d-block"); });
    SC.$$('[aria-invalid="true"]', form).forEach(function (el) { el.removeAttribute("aria-invalid"); });
    var err = form.querySelector("[data-form-error]");
    if (err) { err.hidden = true; err.innerHTML = ""; }
  }

  function showFormError(form, message) {
    var box = form.querySelector("[data-form-error]");
    if (!box) {
      box = document.createElement("div");
      box.setAttribute("data-form-error", "");
      box.className = "mb-3";
      form.insertBefore(box, form.firstChild);
    }
    box.hidden = false;
    box.innerHTML = SC.ui.callout(message, "danger");
    box.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function bindFieldClearing(form) {
    form.addEventListener("input", function (e) {
      var id = e.target.id;
      if (id) setFieldError(id, "");
      var box = form.querySelector("[data-form-error]");
      if (box) box.hidden = true;
    });
    form.addEventListener("change", function (e) {
      var id = e.target.id;
      if (id) setFieldError(id, "");
    });
  }

  function bindPasswordToggles(scope) {
    SC.$$("[data-toggle-password]", scope).forEach(function (btn) {
      btn.addEventListener("click", function () {
        var input = document.getElementById(btn.getAttribute("data-toggle-password"));
        if (!input) return;
        var show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
        var icon = btn.querySelector("i");
        if (icon) icon.className = show ? "fa-regular fa-eye-slash" : "fa-regular fa-eye";
      });
    });
  }

  function safeEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || "").trim());
  }

  function redirectFor(user) {
    var home = SC.auth.homeFor(user.role);
    var next = SC.param("next");
    if (next) {
      var folder = home.split("/")[0];
      var pattern = new RegExp("^" + folder + "/[a-z0-9-]+\\.html(\\?.*)?$", "i");
      if (pattern.test(next) && next.indexOf("..") < 0) home = next;
    }
    SC.auth.startSession(user, false);
    window.location.href = SC.url(home);
  }

  function busy(button, label) {
    button.disabled = true;
    button.dataset.original = button.innerHTML;
    button.innerHTML = '<span class="spinner-border spinner-border-sm" aria-hidden="true"></span>' +
      (label ? " " + label : "");
  }

  function signedInNotice() {
    var current = SC.auth.session();
    if (!current) return "";
    var user = current.user;
    var meta = SC.roleMeta[user.role];
    return (
      '<div class="mb-4" id="signed-in-notice">' +
      SC.ui.callout(
        "You are signed in as <strong>" + SC.escape(user.name) + "</strong> (" + SC.escape(meta.label) + "). " +
        '<a href="' + SC.url(SC.auth.homeFor(user.role)) + '">Open your console</a> · ' +
        '<a href="#" data-auth-logout>Sign out</a>',
        "info"
      ) +
      "</div>"
    );
  }

  function bindSignedInNotice() {
    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-auth-logout]")) {
        e.preventDefault();
        SC.auth.logout();
      }
    });
  }

  /* ------------------------------------------------------- forgot password */

  function openForgotPassword() {
    var token = "";
    SC.ui.modal({
      title: "Reset your password",
      size: "sm",
      body:
        '<div id="fp-request">' +
        '<p class="text-small text-muted-2 mb-3">Enter your account email and we will send a reset link that expires in 15 minutes.</p>' +
        '<label class="form-label" for="fp-email">Email address <span class="req">*</span></label>' +
        '<input class="form-control" id="fp-email" type="email" autocomplete="email" placeholder="you@gmail.com">' +
        '<div id="fp-error" class="mt-2" hidden></div>' +
        '<button class="btn btn-brand btn-sm w-100 mt-3" type="button" id="fp-send">Send reset link</button>' +
        "</div>" +
        '<div id="fp-sent" hidden>' +
        '<div id="fp-note" class="mb-3"></div>' +
        '<div id="fp-form" hidden>' +
        '<label class="form-label" for="fp-password">New password <span class="req">*</span></label>' +
        '<input class="form-control" id="fp-password" type="password" autocomplete="new-password" placeholder="At least 8 characters">' +
        '<label class="form-label mt-3" for="fp-confirm">Confirm new password <span class="req">*</span></label>' +
        '<input class="form-control" id="fp-confirm" type="password" autocomplete="new-password">' +
        '<div id="fp-error2" class="mt-2" hidden></div>' +
        '<button class="btn btn-brand btn-sm w-100 mt-3" type="button" id="fp-save">Set new password</button>' +
        "</div>" +
        "</div>",
      footer: '<button class="btn btn-outline-brand btn-sm" type="button" data-bs-dismiss="modal">Close</button>',
      onShown: function (m) {
        var el = m.el;

        el.querySelector("#fp-send").addEventListener("click", function (event) {
          var email = el.querySelector("#fp-email").value.trim().toLowerCase();
          var errBox = el.querySelector("#fp-error");
          errBox.hidden = true;
          if (!safeEmail(email)) {
            errBox.hidden = false;
            errBox.innerHTML = SC.ui.callout("Enter a valid email address.", "danger");
            return;
          }
          var btn = event.currentTarget;
          busy(btn, "Sending…");
          SC.api.request("/auth/forgot-password", { method: "POST", body: { email: email } })
            .then(function (res) {
              token = (res && res.devToken) || "";
              el.querySelector("#fp-request").hidden = true;
              el.querySelector("#fp-sent").hidden = false;
              var note = el.querySelector("#fp-note");
              if (token) {
                // Dev/test echo of the token (DEV_RESET_TOKENS): no mail provider.
                note.innerHTML = SC.ui.callout(
                  "Development mode: the API returned the reset token, so no email is needed. Choose a new password to continue.",
                  "info"
                );
                el.querySelector("#fp-form").hidden = false;
                el.querySelector("#fp-password").focus();
              } else {
                note.innerHTML = SC.ui.callout(
                  "If an account exists for <strong>" + SC.escape(email) +
                  "</strong>, a reset link is on its way. It expires in 15 minutes - check your spam folder if you do not see it.",
                  "success"
                );
              }
            })
            .catch(function (error) {
              btn.disabled = false;
              btn.innerHTML = btn.dataset.original;
              errBox.hidden = false;
              errBox.innerHTML = SC.ui.callout(SC.escape(error.message), "danger");
            });
        });

        var save = el.querySelector("#fp-save");
        if (save) {
          save.addEventListener("click", function (event) {
            var password = el.querySelector("#fp-password").value;
            var confirm = el.querySelector("#fp-confirm").value;
            var errBox = el.querySelector("#fp-error2");
            errBox.hidden = true;
            if (password.length < 8 || !/[a-zA-Z]/.test(password)) {
              errBox.hidden = false;
              errBox.innerHTML = SC.ui.callout("Use at least 8 characters including a letter.", "danger");
              return;
            }
            if (password !== confirm) {
              errBox.hidden = false;
              errBox.innerHTML = SC.ui.callout("Passwords do not match.", "danger");
              return;
            }
            var btn = event.currentTarget;
            busy(btn, "Saving…");
            SC.api.request("/auth/reset-password", {
              method: "POST",
              body: { token: token, newPassword: password }
            })
              .then(function () {
                SC.ui.toast("Password updated", "Sign in with your new password.", "success");
                m.hide();
              })
              .catch(function (error) {
                btn.disabled = false;
                btn.innerHTML = btn.dataset.original;
                errBox.hidden = false;
                errBox.innerHTML = SC.ui.callout(SC.escape(error.message), "danger");
              });
          });
        }
      }
    });
  }

  /* -------------------------------------------------------------------- login */

  function renderLogin() {
    root.innerHTML =
      signedInNotice() +
      '<div class="auth-card">' +
      '<span class="eyebrow">Welcome back</span>' +
      "<h1>Sign in to ShopCredit</h1>" +
      '<p class="auth-sub">One account, one workspace. Pick up your credit book exactly where you left it.</p>' +
      '<form id="login-form" novalidate>' +
      '<div class="mb-3">' +
      '<label class="form-label" for="login-email">Email address <span class="req">*</span></label>' +
      '<input class="form-control" id="login-email" name="email" type="email" autocomplete="email" placeholder="you@gmail.com" required>' +
      '<div class="invalid-feedback" data-feedback-for="login-email"></div>' +
      "</div>" +
      '<div class="mb-2">' +
      '<div class="d-flex justify-content-between align-items-center">' +
      '<label class="form-label" for="login-password">Password <span class="req">*</span></label>' +
      '<button class="btn-link-brand text-small mb-2" type="button" id="forgot-password">Forgot password?</button>' +
      "</div>" +
      '<div class="pw-wrap">' +
      '<input class="form-control" id="login-password" name="password" type="password" autocomplete="current-password" placeholder="Your password" required>' +
      '<button class="pw-toggle" type="button" data-toggle-password="login-password" aria-label="Show password">' +
      '<i class="fa-regular fa-eye" aria-hidden="true"></i></button>' +
      "</div>" +
      '<div class="invalid-feedback" data-feedback-for="login-password"></div>' +
      "</div>" +
      '<div class="d-flex align-items-center justify-content-between my-3">' +
      '<span class="text-micro text-faint">This device stays signed in for 7 days</span>' +
      '<span class="text-micro text-faint">Protected session</span>' +
      "</div>" +
      '<button class="btn btn-brand btn-lg w-100" type="submit" id="login-submit">' +
      'Sign in <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>' +
      "</form>" +
      '<p class="auth-switch">New to ShopCredit? <a href="' + SC.url("register-shop.html") + '">Register your shop</a> ' +
      'or <a href="' + SC.url("register-customer.html") + '">create a customer account</a>.</p>' +
      "</div>";

    bindSignedInNotice();
    bindPasswordToggles(root);
    var form = document.getElementById("login-form");
    bindFieldClearing(form);

    document.getElementById("forgot-password").addEventListener("click", function () {
      openForgotPassword();
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      clearErrors(form);
      var email = document.getElementById("login-email").value.trim();
      var password = document.getElementById("login-password").value;
      var ok = true;
      if (!email) { setFieldError("login-email", "Enter your email address."); ok = false; }
      else if (!safeEmail(email)) { setFieldError("login-email", "Enter a valid email address."); ok = false; }
      if (!password) { setFieldError("login-password", "Enter your password."); ok = false; }
      if (!ok) {
        var first = form.querySelector(".is-invalid");
        if (first) first.focus();
        return;
      }

      var button = document.getElementById("login-submit");
      busy(button, "Signing in…");
      SC.auth.login(email, password).then(function (result) {
        if (!result.ok) {
          button.disabled = false;
          button.innerHTML = button.dataset.original;
          showFormError(form, SC.escape(result.error));
          return;
        }
        setTimeout(function () { redirectFor(result.user); }, 320);
      });
    });
  }

  /* ---------------------------------------------------------- register: shop */

  function renderShopRegister() {
    root.innerHTML =
      signedInNotice() +
      '<div class="auth-card">' +
      '<span class="eyebrow">For shop owners</span>' +
      "<h1>Open your credit desk</h1>" +
      '<p class="auth-sub">Create a merchant workspace. Your shop starts with sensible default terms you can change in Settings.</p>' +
      '<form id="shop-register-form" novalidate>' +
      '<div class="row g-3">' +
      textField({ id: "sr-owner", label: "Owner name", col: "col-sm-6", autocomplete: "name", placeholder: "Amina Yusuf" }) +
      textField({ id: "sr-shop", label: "Shop name", col: "col-sm-6", autocomplete: "organization", placeholder: "Mwangaza General Store" }) +
      '<div class="col-sm-6">' +
      '<label class="form-label" for="sr-category">Category <span class="req">*</span></label>' +
      '<select class="form-select" id="sr-category" required>' +
      '<option value="">Choose a category</option>' +
      CATEGORIES.map(function (c) { return "<option>" + SC.escape(c) + "</option>"; }).join("") +
      "</select>" +
      '<div class="invalid-feedback" data-feedback-for="sr-category"></div>' +
      "</div>" +
      textField({ id: "sr-city", label: "City", col: "col-sm-6", autocomplete: "address-level2", placeholder: "Ilala, Dar es Salaam" }) +
      textField({ id: "sr-email", label: "Email address", col: "col-sm-6", type: "email", autocomplete: "email", placeholder: "you@shop.com" }) +
      textField({ id: "sr-phone", label: "Phone number", col: "col-sm-6", type: "tel", autocomplete: "tel", placeholder: "+255 715 010 000" }) +
      textField({ id: "sr-address", label: "Street address", col: "col-12", autocomplete: "street-address", placeholder: "14 Uhuru Road" }) +
      '<div class="col-sm-6">' +
      passwordField("sr-password", "Password", { help: "At least 8 characters. You will use this to sign in." }) +
      "</div>" +
      '<div class="col-sm-6">' +
      passwordField("sr-confirm", "Confirm password", { placeholder: "Repeat your password" }) +
      "</div>" +
      "</div>" +
      '<div class="form-check mt-2 mb-3">' +
      '<input class="form-check-input" type="checkbox" id="sr-terms" required>' +
      '<label class="form-check-label" for="sr-terms">I agree to the ShopCredit terms of service and privacy policy.</label>' +
      '<div class="invalid-feedback" data-feedback-for="sr-terms">Please accept the terms to continue.</div>' +
      "</div>" +
      '<button class="btn btn-brand btn-lg w-100" type="submit" id="sr-submit">' +
      'Create merchant account <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>' +
      "</form>" +
      '<p class="auth-switch">Already have an account? <a href="' + SC.url("login.html") + '">Sign in</a> · ' +
      '<a href="' + SC.url("register-customer.html") + '">I am a customer</a></p>' +
      "</div>";

    bindSignedInNotice();
    bindPasswordToggles(root);
    var form = document.getElementById("shop-register-form");
    bindFieldClearing(form);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      clearErrors(form);
      var platform = (SC.store.data.settings || {}).platform || {};
      if (platform.allowRegistrations === false) {
        showFormError(form, SC.escape("New registrations are temporarily closed on ShopCredit. Try again later or contact support."));
        return;
      }
      var owner = document.getElementById("sr-owner").value.trim();
      var shopName = document.getElementById("sr-shop").value.trim();
      var category = document.getElementById("sr-category").value;
      var city = document.getElementById("sr-city").value.trim();
      var email = document.getElementById("sr-email").value.trim();
      var phone = document.getElementById("sr-phone").value.trim();
      var address = document.getElementById("sr-address").value.trim();
      var password = document.getElementById("sr-password").value;
      var confirm = document.getElementById("sr-confirm").value;
      var terms = document.getElementById("sr-terms").checked;

      var ok = true;
      if (!owner) { setFieldError("sr-owner", "Enter the owner's full name."); ok = false; }
      if (!shopName) { setFieldError("sr-shop", "Enter your shop name."); ok = false; }
      if (!category) { setFieldError("sr-category", "Choose the closest category."); ok = false; }
      if (!city) { setFieldError("sr-city", "Enter your city."); ok = false; }
      if (!email) { setFieldError("sr-email", "Enter a business email address."); ok = false; }
      else if (!safeEmail(email)) { setFieldError("sr-email", "Enter a valid email address."); ok = false; }
      if (!phone) { setFieldError("sr-phone", "Enter a contact phone number."); ok = false; }
      if (!address) { setFieldError("sr-address", "Enter your shop's street address."); ok = false; }
      if (!password) { setFieldError("sr-password", "Choose a password."); ok = false; }
      else if (password.length < 8) { setFieldError("sr-password", "Use at least 8 characters."); ok = false; }
      if (!confirm) { setFieldError("sr-confirm", "Repeat your password."); ok = false; }
      else if (confirm !== password) { setFieldError("sr-confirm", "Passwords do not match."); ok = false; }
      if (!terms) { setFieldError("sr-terms", "Please accept the terms to continue."); ok = false; }
      if (!ok) {
        var first = form.querySelector(".is-invalid");
        if (first) first.focus();
        return;
      }

      busy(document.getElementById("sr-submit"), "Creating workspace…");

      SC.api.register("shop", {
        ownerName: owner,
        shopName: shopName,
        category: category,
        city: city,
        email: email,
        phone: phone,
        address: address,
        password: password
      }).then(function () {
        return SC.auth.login(email, password);
      }).then(function (result) {
        if (!result.ok) throw new Error(result.error);
        window.location.href = SC.url(SC.auth.homeFor("shop")) + "?welcome=1";
      }).catch(function (error) {
        showFormError(form, SC.escape(error.message));
        var button = document.getElementById("sr-submit");
        button.disabled = false;
        button.innerHTML = button.dataset.original;
      });
    });
  }

  /* ------------------------------------------------------ register: customer */

  function renderCustomerRegister() {
    root.innerHTML =
      signedInNotice() +
      '<div class="auth-card">' +
      '<span class="eyebrow">For customers</span>' +
      "<h1>Create your account</h1>" +
      '<p class="auth-sub">Apply for goods credit or a cash loan at shops you already trust — and keep every receipt in one place.</p>' +
      '<form id="cust-register-form" novalidate>' +
      '<div class="row g-3">' +
      textField({ id: "cr-name", label: "Full name", col: "col-sm-6", autocomplete: "name", placeholder: "Daniel Mwangi" }) +
      textField({ id: "cr-phone", label: "Phone number", col: "col-sm-6", type: "tel", autocomplete: "tel", placeholder: "+255 765 011 224" }) +
      textField({ id: "cr-email", label: "Email address", col: "col-12", type: "email", autocomplete: "email", placeholder: "you@gmail.com" }) +
      textField({ id: "cr-address", label: "Home address", col: "col-sm-7", autocomplete: "street-address", placeholder: "14 Mlimani Street, Ilala, Dar es Salaam" }) +
      textField({ id: "cr-occupation", label: "Occupation", col: "col-sm-5", autocomplete: "organization-title", placeholder: "Market trader" }) +
      textField({ id: "cr-national", label: "National ID (optional)", col: "col-sm-6", required: false, placeholder: "ID-000000" }) +
      '<div class="col-sm-6">' +
      passwordField("cr-password", "Password", { help: "At least 8 characters." }) +
      "</div>" +
      '<div class="col-sm-6">' +
      passwordField("cr-confirm", "Confirm password", { placeholder: "Repeat your password" }) +
      "</div>" +
      "</div>" +
      '<div class="form-check mt-3 mb-3">' +
      '<input class="form-check-input" type="checkbox" id="cr-terms" required>' +
      '<label class="form-check-label" for="cr-terms">I agree to the ShopCredit terms of service and privacy policy.</label>' +
      '<div class="invalid-feedback" data-feedback-for="cr-terms">Please accept the terms to continue.</div>' +
      "</div>" +
      '<button class="btn btn-brand btn-lg w-100" type="submit" id="cr-submit">' +
      'Create customer account <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>' +
      "</form>" +
      '<p class="auth-switch">Already registered? <a href="' + SC.url("login.html") + '">Sign in</a> · ' +
      '<a href="' + SC.url("register-shop.html") + '">I own a shop</a></p>' +
      "</div>";

    bindSignedInNotice();
    bindPasswordToggles(root);
    var form = document.getElementById("cust-register-form");
    bindFieldClearing(form);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      clearErrors(form);
      var platform = (SC.store.data.settings || {}).platform || {};
      if (platform.allowRegistrations === false) {
        showFormError(form, SC.escape("New registrations are temporarily closed on ShopCredit. Try again later or contact support."));
        return;
      }
      var name = document.getElementById("cr-name").value.trim();
      var phone = document.getElementById("cr-phone").value.trim();
      var email = document.getElementById("cr-email").value.trim();
      var address = document.getElementById("cr-address").value.trim();
      var occupation = document.getElementById("cr-occupation").value.trim();
      var nationalId = document.getElementById("cr-national").value.trim();
      var password = document.getElementById("cr-password").value;
      var confirm = document.getElementById("cr-confirm").value;
      var terms = document.getElementById("cr-terms").checked;

      var ok = true;
      if (!name) { setFieldError("cr-name", "Enter your full name."); ok = false; }
      if (!phone) { setFieldError("cr-phone", "Enter a phone number."); ok = false; }
      if (!email) { setFieldError("cr-email", "Enter your email address."); ok = false; }
      else if (!safeEmail(email)) { setFieldError("cr-email", "Enter a valid email address."); ok = false; }
      if (!address) { setFieldError("cr-address", "Enter your home address."); ok = false; }
      if (!occupation) { setFieldError("cr-occupation", "Tell us how you earn a living."); ok = false; }
      if (!password) { setFieldError("cr-password", "Choose a password."); ok = false; }
      else if (password.length < 8) { setFieldError("cr-password", "Use at least 8 characters."); ok = false; }
      if (!confirm) { setFieldError("cr-confirm", "Repeat your password."); ok = false; }
      else if (confirm !== password) { setFieldError("cr-confirm", "Passwords do not match."); ok = false; }
      if (!terms) { setFieldError("cr-terms", "Please accept the terms to continue."); ok = false; }
      if (!ok) {
        var first = form.querySelector(".is-invalid");
        if (first) first.focus();
        return;
      }

      busy(document.getElementById("cr-submit"), "Setting up your portal…");

      SC.api.register("customer", {
        name: name,
        phone: phone,
        email: email,
        address: address,
        occupation: occupation,
        nationalId: nationalId,
        password: password
      }).then(function () {
        return SC.auth.login(email, password);
      }).then(function (result) {
        if (!result.ok) throw new Error(result.error);
        window.location.href = SC.url(SC.auth.homeFor("customer")) + "?welcome=1";
      }).catch(function (error) {
        showFormError(form, SC.escape(error.message));
        var button = document.getElementById("cr-submit");
        button.disabled = false;
        button.innerHTML = button.dataset.original;
      });
    });
  }

  /* --------------------------------------------------------------------- init */

  paintChrome();

  if (page === "register-shop") renderShopRegister();
  else if (page === "register-customer") renderCustomerRegister();
  else renderLogin();

  /* Warn before leaving with a half-filled registration form */
  var dirtyForm = null;
  document.addEventListener("input", function (e) {
    var form = e.target.closest("form");
    if (form && form.id !== "login-form") dirtyForm = form;
  });
  window.addEventListener("beforeunload", function (e) {
    if (dirtyForm && dirtyForm.querySelector(".form-control") && dirtyForm.querySelector(".form-control").value) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
})();
