/* ==========================================================================
   ShopCredit — Chart.js helpers with brand defaults
   ========================================================================== */

(function () {
  var SC = window.SC;
  if (!SC) return;

  SC.charts = {};
  var charts = SC.charts;

  charts.palette = {
    emerald: "#2c7c5a",
    emeraldSoft: "rgba(44, 124, 90, 0.14)",
    forest: "#16402f",
    gold: "#a67c37",
    goldSoft: "rgba(166, 124, 55, 0.16)",
    info: "#356b85",
    infoSoft: "rgba(53, 107, 133, 0.14)",
    danger: "#a63d34",
    dangerSoft: "rgba(166, 61, 52, 0.12)",
    line: "#dde6e1",
    muted: "#64756d",
    canvas: "#f5f7f5"
  };

  function available() {
    return typeof window.Chart !== "undefined";
  }

  function fontDefaults() {
    if (!available()) return;
    var Chart = window.Chart;
    Chart.defaults.font.family = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    Chart.defaults.font.size = 11.5;
    Chart.defaults.color = "#64756d";
    Chart.defaults.borderColor = "rgba(221, 230, 225, 0.9)";
    Chart.defaults.plugins.legend.display = false;
    Chart.defaults.plugins.tooltip.backgroundColor = "#16241f";
    Chart.defaults.plugins.tooltip.titleColor = "#ffffff";
    Chart.defaults.plugins.tooltip.bodyColor = "rgba(255,255,255,0.78)";
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 7;
    Chart.defaults.plugins.tooltip.boxPadding = 4;
    Chart.defaults.plugins.tooltip.usePointStyle = true;
    Chart.defaults.animation.duration = 600;
  }

  charts.baseOptions = function (extra) {
    var base = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: function (ctx) {
              var label = ctx.dataset.label ? ctx.dataset.label + ": " : "";
              var value = ctx.parsed.y != null ? ctx.parsed.y : ctx.parsed;
              if (typeof value === "number") return label + SC.money(value, { cents: false });
              return label + value;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { maxRotation: 0, autoSkipPadding: 12 }
        },
        y: {
          beginAtZero: true,
          grid: { color: "rgba(221, 230, 225, 0.7)", drawTicks: false },
          border: { display: false },
          ticks: {
            padding: 8,
            callback: function (v) {
              if (Math.abs(v) >= 1000) return SC.compactMoney(v);
              return v;
            }
          }
        }
      }
    };
    return charts.merge(base, extra || {});
  };

  charts.merge = function (base, extra) {
    if (!extra) return base;
    var out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
    Object.keys(extra).forEach(function (key) {
      var value = extra[key];
      if (value && typeof value === "object" && !Array.isArray(value) && typeof base[key] === "object" && !Array.isArray(base[key])) {
        out[key] = charts.merge(base[key], value);
      } else {
        out[key] = value;
      }
    });
    return out;
  };

  charts.instances = {};

  charts.render = function (target, type, data, options) {
    if (!available() || !target) return null;
    var canvas = typeof target === "string" ? document.getElementById(target) : target;
    if (!canvas) return null;
    if (canvas._scChart) {
      canvas._scChart.destroy();
      canvas._scChart = null;
    }
    fontDefaults();
    var chart = new window.Chart(canvas, {
      type: type,
      data: data,
      options: charts.baseOptions(options)
    });
    canvas._scChart = chart;
    return chart;
  };

  charts.line = function (target, labels, datasets, options) {
    return charts.render(target, "line", {
      labels: labels,
      datasets: datasets.map(function (d) {
        return Object.assign({
          tension: 0.35,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: "#fff",
          pointHoverBorderWidth: 2,
          fill: false
        }, d);
      })
    }, options);
  };

  charts.area = function (target, labels, datasets, options) {
    return charts.render(target, "line", {
      labels: labels,
      datasets: datasets.map(function (d) {
        return Object.assign({
          tension: 0.38,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 4,
          fill: true,
          backgroundColor: charts.palette.emeraldSoft
        }, d);
      })
    }, charts.merge({
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, grid: { color: "rgba(221, 230, 225, 0.7)" } }
      }
    }, options || {}));
  };

  charts.bar = function (target, labels, datasets, options) {
    return charts.render(target, "bar", {
      labels: labels,
      datasets: datasets.map(function (d) {
        return Object.assign({
          borderRadius: 5,
          borderSkipped: false,
          maxBarThickness: 30
        }, d);
      })
    }, charts.merge({
      scales: {
        x: { grid: { display: false }, stacked: false },
        y: { beginAtZero: true, stacked: false }
      }
    }, options || {}));
  };

  charts.doughnut = function (target, labels, values, colors, options) {
    return charts.render(target, "doughnut", {
      labels: labels,
      datasets: [{
        data: values,
        backgroundColor: colors || [charts.palette.emerald, charts.palette.gold, charts.palette.info, charts.palette.danger],
        borderWidth: 0,
        hoverOffset: 4
      }]
    }, charts.merge({
      cutout: "68%",
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: function (ctx) {
              return ctx.label + ": " + SC.money(ctx.parsed);
            }
          }
        }
      }
    }, options || {}));
  };

  /* Stacked bars for collections vs. expected, goods vs. cash, etc. */
  charts.stackedBar = function (target, labels, datasets, options) {
    return charts.bar(target, labels, datasets, charts.merge({
      scales: {
        x: { stacked: true },
        y: { stacked: true }
      }
    }, options || {}));
  };
})();
