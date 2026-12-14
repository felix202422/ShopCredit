/* ==========================================================================
   ShopCredit — shared utilities
   ========================================================================== */

(function () {
  var SC = window.SC;

  SC.$ = function (sel, root) { return (root || document).querySelector(sel); };
  SC.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  SC.escape = function (value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  };

  SC.initials = function (name) {
    var parts = String(name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) return "SC";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  SC.toDate = function (value) {
    if (!value) return null;
    if (value instanceof Date) return value;
    var s = String(value);
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    var d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  };

  SC.formatDate = function (value, style) {
    var d = SC.toDate(value);
    if (!d) return "—";
    if (style === "short") {
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    }
    if (style === "long") {
      return d.toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric" });
    }
    if (style === "month") {
      return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
    }
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  SC.formatDateTime = function (value) {
    var d = SC.toDate(value);
    if (!d) return "—";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
      " · " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  };

  SC.timeAgo = function (value) {
    var d = SC.toDate(value);
    if (!d) return "—";
    var diff = Date.now() - d.getTime();
    var mins = Math.round(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return mins + "m ago";
    var hours = Math.round(mins / 60);
    if (hours < 24) return hours + "h ago";
    var days = Math.round(hours / 24);
    if (days < 7) return days + "d ago";
    if (days < 30) return Math.round(days / 7) + "w ago";
    if (days < 365) return Math.round(days / 30) + "mo ago";
    return Math.round(days / 365) + "y ago";
  };

  SC.iso = function (date) {
    var d = date instanceof Date ? date : SC.toDate(date) || new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  };

  SC.nowISO = function () { return new Date().toISOString(); };

  SC.daysAgo = function (n, withTime) {
    var d = new Date();
    d.setDate(d.getDate() - Number(n || 0));
    if (withTime) return d.toISOString();
    return SC.iso(d);
  };

  SC.daysFromNow = function (n, withTime) {
    var d = new Date();
    d.setDate(d.getDate() + Number(n || 0));
    if (withTime) return d.toISOString();
    return SC.iso(d);
  };

  SC.addDays = function (value, n) {
    var d = SC.toDate(value) || new Date();
    d.setDate(d.getDate() + Number(n || 0));
    return SC.iso(d);
  };

  SC.addMonths = function (value, n) {
    var d = SC.toDate(value) || new Date();
    d.setMonth(d.getMonth() + Number(n || 0));
    return SC.iso(d);
  };

  SC.daysBetween = function (from, to) {
    var a = SC.toDate(from);
    var b = SC.toDate(to) || new Date();
    if (!a) return 0;
    a.setHours(0, 0, 0, 0);
    b.setHours(0, 0, 0, 0);
    return Math.round((b - a) / 86400000);
  };

  SC.daysOverdue = function (dueDate) {
    var n = SC.daysBetween(dueDate, new Date());
    return n > 0 ? n : 0;
  };

  SC.uid = function (prefix) {
    return (prefix || "id") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  };

  SC.ref = function (prefix) {
    return prefix + "-" + Math.floor(1000 + Math.random() * 9000);
  };

  SC.param = function (name) {
    return new URLSearchParams(window.location.search).get(name);
  };

  SC.round2 = function (n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; };

  SC.sum = function (items, getter) {
    return SC.round2((items || []).reduce(function (acc, item) {
      var v = typeof getter === "function" ? getter(item) : (getter ? item[getter] : item);
      return acc + (Number(v) || 0);
    }, 0));
  };

  SC.clamp = function (n, min, max) { return Math.min(Math.max(n, min), max); };

  SC.debounce = function (fn, wait) {
    var t;
    return function () {
      var ctx = this, args = arguments;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, wait || 250);
    };
  };

  SC.titleCase = function (str) {
    return String(str || "")
      .replace(/[_-]+/g, " ")
      .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  };

  SC.pluralize = function (n, word, plural) {
    return n + " " + (Number(n) === 1 ? word : plural || word + "s");
  };

  SC.hashCode = function (str) {
    var h = 0;
    for (var i = 0; i < String(str).length; i++) {
      h = (h << 5) - h + String(str).charCodeAt(i);
      h |= 0;
    }
    return Math.abs(h);
  };

  SC.avatarClass = function (name) {
    var classes = ["", "gold", "info", "dark", "sand", "danger"];
    return classes[SC.hashCode(name) % classes.length];
  };

  /* Financial helpers ---------------------------------------------------- */

  SC.finance = {
    interest: function (principal, annualRate, termMonths) {
      return SC.round2(Number(principal) * (Number(annualRate) / 100) * (Number(termMonths) / 12));
    },
    totalPayable: function (principal, annualRate, termMonths) {
      return SC.round2(Number(principal) + SC.finance.interest(principal, annualRate, termMonths));
    },
    monthlyDue: function (principal, annualRate, termMonths) {
      var term = Math.max(1, Number(termMonths));
      return SC.round2(SC.finance.totalPayable(principal, annualRate, termMonths) / term);
    },
    progress: function (paid, total) {
      if (!Number(total)) return 0;
      return SC.clamp(Math.round((Number(paid) / Number(total)) * 100), 0, 100);
    }
  };

  /* Files ---------------------------------------------------------------- */

  SC.download = function (filename, content, mime) {
    var blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  };

  SC.toCSV = function (rows, headers) {
    function cell(v) {
      var s = String(v == null ? "" : v);
      if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
      return s;
    }
    var lines = [];
    if (headers) lines.push(headers.map(cell).join(","));
    (rows || []).forEach(function (row) {
      lines.push(row.map(cell).join(","));
    });
    return lines.join("\r\n");
  };

  SC.qs = function (name) { return SC.param(name); };

  SC.debounceInput = function (input, handler, wait) {
    if (!input) return;
    input.addEventListener("input", SC.debounce(handler, wait || 220));
  };

  SC.parsePhone = function (v) { return String(v || "").replace(/[^\d+]/g, ""); };
})();
