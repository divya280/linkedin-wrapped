// Builds the deployed site into dist/. Only what the page needs is copied, with the code minified.
// The source still runs as is: opening index.html needs no build.
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

const out = path.join(__dirname, "dist");
const code = ["data.js", "cards.js", "svg.js", "themes.js", "pdf.js", "app.js", "style.css"];
const assets = ["index.html", "icon.svg", "cards"];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);

// Each file is minified on its own, not bundled, so the scripts still find each other's globals.
esbuild.buildSync({
  absWorkingDir: __dirname,
  entryPoints: code,
  outdir: out,
  minify: true,
  charset: "utf8",
});
for (const name of assets) {
  fs.cpSync(path.join(__dirname, name), path.join(out, name), { recursive: true });
}

// Fail the deploy if the page points at a local file that was not built.
const html = fs.readFileSync(path.join(out, "index.html"), "utf8");
for (const [, ref] of html.matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^":#]+)"/g)) {
  if (!fs.existsSync(path.join(out, ref))) throw new Error(`index.html needs ${ref}, which is not in dist/`);
}

// Count visits with Vercel Web Analytics. Only the deployed page does this, not index.html itself.
// The page may then talk to its own address, where Vercel takes the counts, and nowhere else.
function swap(text, from, to) {
  if (text.split(from).length !== 2) throw new Error(`index.html should have exactly one ${from}`);
  return text.replace(from, to);
}
let page = swap(html, "connect-src 'none'", "connect-src 'self'");
page = swap(page, "</head>", '  <script defer src="/_vercel/insights/script.js"></script>\n</head>');
fs.writeFileSync(path.join(out, "index.html"), page);
