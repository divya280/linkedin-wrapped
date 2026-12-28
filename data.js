// Reads LinkedIn export files in the browser. Nothing is uploaded.
// Plain script (no modules) so index.html works when opened by double-click.
(function () {
  "use strict";

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  // The only files ever opened inside the archive. Messages are never read.
  const ARCHIVE_FILES = {
    "connections.csv": "connections",
    "shares.csv": "posts",
    "comments.csv": "comments",
    "reactions.csv": "reactions",
  };

  // ---------- ZIP (also used for .xlsx, which is a ZIP) ----------

  async function readZip(blob) {
    const tailStart = Math.max(0, blob.size - 65557);
    const tail = new DataView(await blob.slice(tailStart).arrayBuffer());
    let end = -1;
    for (let i = tail.byteLength - 22; i >= 0; i--) {
      if (tail.getUint32(i, true) === 0x06054b50) { end = i; break; }
    }
    if (end < 0) throw new Error("This file is damaged or is not a ZIP or Excel file.");

    const size = tail.getUint32(end + 12, true);
    const start = tail.getUint32(end + 16, true);
    if (start === 0xffffffff) throw new Error("This ZIP is too large to read.");
    const dir = new DataView(await blob.slice(start, start + size).arrayBuffer());

    const entries = new Map();
    let p = 0;
    while (p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50) {
      const nameLength = dir.getUint16(p + 28, true);
      const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLength));
      entries.set(name, {
        method: dir.getUint16(p + 10, true),
        size: dir.getUint32(p + 20, true),
        offset: dir.getUint32(p + 42, true),
      });
      p += 46 + nameLength + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
    }

    return {
      names: [...entries.keys()],
      async text(name) {
        const entry = entries.get(name);
        if (!entry) return "";
        const head = new DataView(await blob.slice(entry.offset, entry.offset + 30).arrayBuffer());
        const from = entry.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
        const body = blob.slice(from, from + entry.size);
        if (entry.method === 0) return body.text();
        if (entry.method !== 8) throw new Error("This ZIP uses a format that can't be read.");
        return new Response(body.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
      },
    };
  }

  // ---------- CSV ----------

  function parseCsv(text) {
    const rows = [];
    let row = [], cell = "", quoted = false;
    text = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && cell === "") quoted = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
    return rows;
  }

  // Finds the header row by its column names, so notes above it are skipped.
  function table(rows, required) {
    const clean = (v) => String(v ?? "").trim().toLowerCase();
    const at = rows.findIndex((r) => required.every((name) => r.some((v) => clean(v) === name)));
    if (at < 0) return null;
    const header = rows[at].map(clean);
    return rows.slice(at + 1).map((r) => {
      const out = {};
      header.forEach((h, i) => { if (h && !(h in out)) out[h] = String(r[i] ?? "").trim(); });
      return out;
    });
  }

  // ---------- Excel ----------

  const unescapeXml = (s) => s
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
    .replace(/&amp;/g, "&");

  const textRuns = (xml) =>
    [...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => unescapeXml(m[1])).join("");

  async function readSheets(zip) {
    const strings = [...(await zip.text("xl/sharedStrings.xml"))
      .matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => textRuns(m[1]));
    const names = zip.names.filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n));
    return Promise.all(names.map(async (name) => {
      const xml = await zip.text(name);
      return [...xml.matchAll(/<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)].map((r) => {
        const cells = [];
        for (const c of (r[1] || "").matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
          const ref = /\br="([A-Z]+)/.exec(c[1]);
          const col = ref ? [...ref[1]].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : cells.length;
          const type = (/\bt="(\w+)"/.exec(c[1]) || [])[1];
          const value = (/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2] || "") || [])[1] || "";
          cells[col] = type === "s" ? strings[+value] ?? ""
            : type === "inlineStr" ? textRuns(c[2] || "") : unescapeXml(value);
        }
        return Array.from(cells, (v) => v ?? "");
      });
    }));
  }

  // ---------- Dates (plain calendar dates, so time zones can't shift them) ----------

  const SLASH = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/;

  // Looks at a whole column to tell 25/12/2026 from 12/25/2026. Month-first if unclear.
  const isDayFirst = (values) => values.some((v) => { const m = SLASH.exec(v); return m && +m[1] > 12; });

  function parseDate(value, dayFirst) {
    const v = String(value).trim();
    let m;
    let y, mo, d;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v))) [y, mo, d] = [+m[1], +m[2], +m[3]];
    else if ((m = SLASH.exec(v))) [y, mo, d] = dayFirst ? [+m[3], +m[2], +m[1]] : [+m[3], +m[1], +m[2]];
    else if ((m = /^(\d{1,2})[ -]([a-z]{3})[a-z]*[ ,-]+(\d{4})/i.exec(v))) [y, mo, d] = [+m[3], monthNumber(m[2]), +m[1]];
    else if ((m = /^([a-z]{3})[a-z]* (\d{1,2}),? (\d{4})/i.exec(v))) [y, mo, d] = [+m[3], monthNumber(m[1]), +m[2]];
    else if (/^\d{5}(\.\d+)?$/.test(v)) { // Excel day number
      const t = new Date(Math.round((Math.floor(+v) - 25569) * 86400000));
      [y, mo, d] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
    } else return null;
    if (y < 100) y += 2000;
    return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? { y, m: mo, d } : null;
  }

  const monthNumber = (s) => MONTHS.findIndex((n) => n.slice(0, 3).toLowerCase() === s.toLowerCase()) + 1;

  function dated(rows, column) {
    const dayFirst = isDayFirst(rows.map((r) => r[column]));
    return rows.map((r) => ({ ...r, date: parseDate(r[column], dayFirst) })).filter((r) => r.date);
  }

  // ---------- Reading what the user dropped ----------

  function readCsvAs(kind, text) {
    const rows = parseCsv(text);
    const t = kind === "connections" ? table(rows, ["company", "connected on"]) : table(rows, ["date"]);
    if (!t) throw new Error(`The ${kind} file doesn't have the columns I expected.`);
    return dated(t, kind === "connections" ? "connected on" : "date");
  }

  // Returns any of: connections, posts, comments, reactions, impressions, followers.
  async function readFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith(".csv")) {
      const base = Object.keys(ARCHIVE_FILES).find((f) => name.startsWith(f.replace(".csv", "")));
      if (!base) throw new Error("I can read Connections, Shares, Comments and Reactions CSV files.");
      return { [ARCHIVE_FILES[base]]: readCsvAs(ARCHIVE_FILES[base], await file.text()) };
    }

    const zip = await readZip(file);
    const out = {};
    if (zip.names.includes("xl/workbook.xml")) {
      for (const rows of await readSheets(zip)) {
        const engagement = table(rows, ["date", "impressions"]);
        const followers = table(rows, ["date", "new followers"]);
        if (engagement) out.impressions = dated(engagement, "date");
        if (followers) out.followers = dated(followers, "date");
      }
      if (!Object.keys(out).length) throw new Error("I couldn't find daily impressions or followers in this Excel file.");
      return out;
    }

    for (const path of zip.names) {
      const kind = ARCHIVE_FILES[path.split("/").pop().toLowerCase()];
      if (kind) out[kind] = readCsvAs(kind, await zip.text(path));
    }
    if (!Object.keys(out).length) throw new Error("I couldn't find connections or activity in this ZIP.");
    return out;
  }

  // ---------- Yearly totals ----------

  const toNumber = (v) => Number(String(v ?? "").replace(/[,\s]/g, "")) || 0;

  function byMonth(rows, year, valueOf) {
    const months = Array(12).fill(0);
    for (const r of rows) if (r.date.y === year) months[r.date.m - 1] += valueOf(r);
    return months;
  }

  function top(rows, column, count) {
    const seen = new Map();
    for (const r of rows) {
      const label = r[column];
      if (!label) continue;
      const key = label.toLowerCase();
      const hit = seen.get(key) || { label, count: 0 };
      hit.count++;
      seen.set(key, hit);
    }
    return [...seen.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, count);
  }

  function summarize(raw, year) {
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    const out = {};
    for (const kind of ["posts", "comments", "reactions"]) {
      if (raw[kind]) out[kind] = raw[kind].filter((r) => r.date.y === year).length;
    }
    if (raw.impressions) {
      out.impressionsByMonth = byMonth(raw.impressions, year, (r) => toNumber(r.impressions));
      out.impressions = sum(out.impressionsByMonth);
    }
    if (raw.followers) out.followers = sum(byMonth(raw.followers, year, (r) => toNumber(r["new followers"])));
    if (raw.connections) {
      const mine = raw.connections.filter((r) => r.date.y === year);
      out.connectionsByMonth = byMonth(mine, year, () => 1);
      out.connections = mine.length;
      out.companies = top(mine, "company", 5);
    }
    return out;
  }

  globalThis.WrappedData = { MONTHS, readFile, summarize, parseCsv, parseDate, isDayFirst, table };
})();
