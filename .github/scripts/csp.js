#!/usr/bin/env node
// Adds a Content-Security-Policy <meta> tag to every HTML page, with SHA-256 hashes of that
// page's own inline scripts. GitHub Pages can't send headers, so the policy has to live in the page.
// Run it LAST, after every step that changes HTML (build.js, pages.js, og.js, augment, copying into
// the repo): any later byte change to an inline script breaks its hash and the script is blocked.
//   node scripts/csp.js <dir>          write/refresh the tag in every .html under <dir>
//   node scripts/csp.js <dir> --check  only verify (exit 1 if a page has a missing or stale policy)
// A copy lives in the site repo at .github/scripts/csp.js, where a workflow runs --check on each push.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const dir = process.argv[2], check = process.argv.includes("--check");
if (!dir) { console.error("usage: node csp.js <dir> [--check]"); process.exit(2); }

const sha = s => "'sha256-" + crypto.createHash("sha256").update(s, "utf8").digest("base64") + "'";
const META_RE = /<meta http-equiv="Content-Security-Policy" content="[^"]*">\n?/g;

function policy(html) {
  const body = html.replace(META_RE, "");
  const scripts = new Set(), handlers = new Set();
  // Inline scripts. JSON-LD and other data blocks are not executed, so CSP ignores them.
  for (const m of body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const type = (attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
    if (type && !/^(text\/javascript|module|application\/javascript)$/i.test(type)) continue;
    scripts.add(sha(m[2]));
  }
  // Inline event handlers such as onsubmit="return false" need 'unsafe-hashes'.
  for (const m of body.matchAll(/\son[a-z]+="([^"]*)"/g)) handlers.add(sha(m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")));
  const scriptSrc = ["'self'", ...scripts, ...(handlers.size ? ["'unsafe-hashes'", ...handlers] : [])].join(" ");
  return [
    "default-src 'self'",
    "script-src " + scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://api.polar.sh",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith(".html")) out.push(p);
  }
  return out;
}

let bad = 0, written = 0;
for (const f of walk(dir)) {
  const html = fs.readFileSync(f, "utf8");
  const tag = `<meta http-equiv="Content-Security-Policy" content="${policy(html)}">`;
  if (check) {
    const found = html.match(META_RE) || [];
    if (found.length !== 1 || found[0].trim() !== tag) { console.error("CSP missing or stale: " + f); bad++; }
    continue;
  }
  let out = html.replace(META_RE, "");
  const cs = out.match(/<meta charset="[^"]*">\n?/i);
  if (!cs) { console.error("no <meta charset> in " + f); bad++; continue; }
  const at = cs.index + cs[0].length;
  out = out.slice(0, at) + (cs[0].endsWith("\n") ? tag + "\n" : tag) + out.slice(at);
  // Nothing that runs may come before the policy.
  if (/<script\b/i.test(out.slice(0, out.indexOf(tag)))) { console.error("script before CSP in " + f); bad++; continue; }
  if (out !== html) { fs.writeFileSync(f, out); written++; }
}
if (check) { if (bad) { console.error(bad + " page(s) need `node csp.js <dir>`"); process.exit(1); } console.log("CSP OK"); }
else { console.log("CSP written to " + written + " page(s)"); if (bad) process.exit(1); }
