/* Inject SEO/social/favicon head tags into every ShopCredit HTML shell.
   Run: node tools/add-meta.js
   Idempotent — pages that already have a canonical link are skipped. */

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const BASE = "https://www.shopcredit.co.tz";

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, out);
    else if (entry.name.endsWith(".html")) out.push(abs);
  }
  return out;
}

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const files = walk(root, []);
let touched = 0;
const problems = [];

for (const abs of files) {
  let html = fs.readFileSync(abs, "utf8");
  if (html.includes('rel="canonical"')) continue;

  const rel = path.relative(root, abs).split(path.sep).join("/");
  const depth = rel.includes("/") ? "../" : "";
  const url = BASE + "/" + rel;

  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/);
  const descMatch = html.match(/<meta name="description" content="([\s\S]*?)">/);
  if (!titleMatch) { problems.push(rel + " :: no <title>"); continue; }
  const title = esc(titleMatch[1].trim());
  const desc = descMatch ? descMatch[1].trim() : "";
  const descEsc = esc(desc);

  const is404 = rel === "404.html";
  const robots = is404 ? '\n  <meta name="robots" content="noindex, follow">' : "";

  const block = `
  <link rel="canonical" href="${url}">
  <meta name="theme-color" content="#123529">${robots}
  <link rel="icon" href="${depth}favicon.ico" sizes="48x48">
  <link rel="icon" type="image/svg+xml" href="${depth}favicon.svg">
  <link rel="icon" type="image/png" sizes="32x32" href="${depth}assets/img/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="${depth}assets/img/favicon-16x16.png">
  <link rel="apple-touch-icon" sizes="180x180" href="${depth}apple-touch-icon.png">
  <link rel="manifest" href="${depth}site.webmanifest">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="ShopCredit">
  <meta property="og:locale" content="en_TZ">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${descEsc}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${BASE}/assets/img/og-image.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="ShopCredit — credit infrastructure for local commerce">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${descEsc}">
  <meta name="twitter:image" content="${BASE}/assets/img/og-image.jpg">
  <meta name="twitter:image:alt" content="ShopCredit — credit infrastructure for local commerce">`;

  // Insert after the description meta (or after </title> if absent)
  if (descMatch) {
    const anchor = '<meta name="description" content="' + descMatch[1] + '">';
    if (!html.includes(anchor)) { problems.push(rel + " :: description anchor mismatch"); continue; }
    html = html.replace(anchor, anchor + block);
  } else {
    html = html.replace(/<\/title>/, "</title>" + block);
  }

  // Load consent-gated analytics after ui.js on every page
  const uiLine = html.split("\n").find((l) => l.includes("assets/js/core/ui.js"));
  if (uiLine) {
    const indent = uiLine.match(/^\s*/)[0];
    const rel1 = uiLine.includes("../") ? "../" : "";
    html = html.replace(uiLine, uiLine + "\n" + indent + '<script defer src="' + rel1 + 'assets/js/core/analytics.js"></script>');
  } else {
    problems.push(rel + " :: no ui.js script line");
  }

  fs.writeFileSync(abs, html, "utf8");
  touched += 1;
  console.log("updated:", rel);
}

console.log(`\n${touched} page(s) updated, ${files.length} scanned.`);
if (problems.length) {
  console.log("PROBLEMS:");
  problems.forEach((p) => console.log(" -", p));
  process.exitCode = 1;
}
