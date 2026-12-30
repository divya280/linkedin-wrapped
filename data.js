// Reads LinkedIn export files in the browser. Nothing is uploaded.
// Plain script (no modules) so index.html works when opened by double-click.
(function () {
  "use strict";

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  // The only CSV files ever opened, with the columns each must have. Messages are never read.
  // "date" is the column that decides which year a row belongs to.
  const CSV_FILES = {
    connections: { kind: "connections", date: "connected on", needs: [] },
    shares: { kind: "posts", date: "date", needs: [] },
    comments: { kind: "comments", date: "date", needs: [] },
    reactions: { kind: "reactions", date: "date", needs: [] },
    invitations: { kind: "invitations", date: "sent at", needs: ["direction"] },
    learning: { kind: "courses", date: "content last watched date (if viewed)", needs: ["content title"] },
    "company follows": { kind: "follows", date: "followed on", needs: ["organization"] },
    profile: { kind: "profile", needs: ["first name"] },
  };

  // Matches "Connections.csv" and browser copies such as "Connections (1).csv".
  function csvSpec(path) {
    const m = /^(.*?)(?: ?\(\d+\))?\.csv$/.exec(path.split("/").pop().toLowerCase());
    return m && Object.hasOwn(CSV_FILES, m[1]) ? CSV_FILES[m[1]] : null;
  }

  // Far above any real export, so a file made to be huge is refused instead of freezing the page.
  const MAX_FILE = 100e6, MAX_ALL = 400e6;
  const tooBig = () => new Error("this file is too large to read");

  // Unpacks a file, and stops as soon as it grows past the limit, whatever size it claimed to be.
  async function unpack(body) {
    const reader = body.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return new Blob(parts);
      size += value.length;
      if (size > MAX_FILE) { reader.cancel().catch(() => {}); throw tooBig(); }
      parts.push(value);
    }
  }

  // ---------- ZIP (also used for .xlsx, which is a ZIP) ----------

  const DAMAGED = "this file is damaged";

  async function readZip(blob) {
    const tailStart = Math.max(0, blob.size - 65557);
    const tail = new DataView(await blob.slice(tailStart).arrayBuffer());
    let end = -1;
    for (let i = tail.byteLength - 22; i >= 0; i--) {
      if (tail.getUint32(i, true) === 0x06054b50) { end = i; break; }
    }
    if (end < 0) throw new Error("this file is damaged or isn't a ZIP or Excel file");

    const size = tail.getUint32(end + 12, true);
    const start = tail.getUint32(end + 16, true);
    if (start === 0xffffffff) throw new Error("this ZIP is too large to read");
    const dir = new DataView(await blob.slice(start, start + size).arrayBuffer());

    const entries = new Map();
    let p = 0;
    while (p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50) {
      const nameLength = dir.getUint16(p + 28, true);
      const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLength));
      entries.set(name, {
        method: dir.getUint16(p + 10, true),
        size: dir.getUint32(p + 20, true),
        full: dir.getUint32(p + 24, true),
        offset: dir.getUint32(p + 42, true),
      });
      p += 46 + nameLength + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
    }

    return {
      names: [...entries.keys()],
      async text(name) {
        return entries.has(name) ? (await this.blob(name)).text() : "";
      },
      async blob(name) {
        const entry = entries.get(name);
        const head = new DataView(await blob.slice(entry.offset, entry.offset + 30).arrayBuffer());
        const from = entry.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
        const body = blob.slice(from, from + entry.size);
        if (entry.method !== 0 && entry.method !== 8) throw new Error("this ZIP uses a format I can't read");
        const full = entry.method === 0 ? body : await unpack(body);
        if (entry.full && entry.full !== full.size) throw new Error(DAMAGED);
        return full;
      },
    };
  }

  // ---------- CSV ----------

  function parseCsv(text) {
    const rows = [];
    let row = [], i = text.startsWith("\uFEFF") ? 1 : 0;
    while (i < text.length) {
      let cell = "";
      if (text[i] === '"') { // a quoted cell, where "" stands for one quote
        for (i++; ;) {
          const quote = text.indexOf('"', i), end = quote < 0 ? text.length : quote;
          cell += text.slice(i, end);
          i = end + 1;
          if (text[i] !== '"' || quote < 0) break;
          cell += '"';
          i++;
        }
      }
      const from = i;
      while (i < text.length && text[i] !== "," && text[i] !== "\n") i++;
      cell += text.slice(from, i);
      if (text[i] === ",") {
        row.push(cell);
        i++;
        if (i >= text.length) row.push(""); // the file ends with an empty cell
        else continue;
      } else { row.push(cell.replace(/\r$/, "")); i++; }
      rows.push(row);
      row = [];
    }
    return rows;
  }

  const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();

  // Finds the header row by its column names, so notes above it are skipped.
  function table(rows, required) {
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
    // Tab titles are kept in the workbook and point to the sheet files through an id.
    const attr = (tag, name) => unescapeXml((new RegExp(`\\b${name}="([^"]*)"`).exec(tag) || [])[1] || "");
    const tags = (xml, name) => xml.match(new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>`, "g")) || [];
    const files = new Map(tags(await zip.text("xl/_rels/workbook.xml.rels"), "Relationship")
      .map((t) => [attr(t, "Id"), attr(t, "Target").split("/").pop()]));
    const titles = new Map(tags(await zip.text("xl/workbook.xml"), "sheet")
      .map((t) => [files.get(attr(t, "r:id")), attr(t, "name")]));
    return Promise.all(names.map(async (name) => {
      const xml = await zip.text(name);
      const rows = [...xml.matchAll(/<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)].map((r) => {
        const cells = [];
        for (const c of (r[1] || "").matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
          const ref = /\br="([A-Z]+)/.exec(c[1]);
          const col = ref ? [...ref[1]].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : cells.length;
          if (col >= 16384) throw new Error(DAMAGED); // Excel's own limit
          const type = (/\bt="(\w+)"/.exec(c[1]) || [])[1];
          const value = (/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2] || "") || [])[1] || "";
          cells[col] = type === "s" ? strings[+value] ?? ""
            : type === "inlineStr" ? textRuns(c[2] || "") : unescapeXml(value);
        }
        return Array.from(cells, (v) => v ?? "");
      });
      return { title: titles.get(name.split("/").pop()) || "", rows };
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
    else if ((m = /^[a-z]{3} ([a-z]{3}) (\d{1,2}) [\d:]+ \S+ (\d{4})$/i.exec(v))) [y, mo, d] = [+m[3], monthNumber(m[1]), +m[2]];
    else if (/^\d{5}(\.\d+)?$/.test(v)) { // Excel day number
      const t = new Date(Math.round((Math.floor(+v) - 25569) * 86400000));
      [y, mo, d] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
    } else return null;
    if (y < 100) y += 2000;
    return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? { y, m: mo, d } : null;
  }

  const monthNumber = (s) => MONTHS.findIndex((n) => n.slice(0, 3).toLowerCase() === s.toLowerCase()) + 1;

  function dated(rows, column, dayFirst = isDayFirst(rows.map((r) => r[column]))) {
    return rows.map((r) => ({ ...r, date: parseDate(r[column], dayFirst) })).filter((r) => r.date);
  }

  // ---------- Reading what the user dropped ----------

  function readCsv(spec, text) {
    if (!text.includes("\n")) text = text.replace(/\r/g, "\n"); // line ends from old Macs
    const needs = spec.date ? [spec.date, ...spec.needs] : spec.needs;
    const all = parseCsv(text);
    let rows = table(all, needs);
    if (!rows) {
      // A stray quote in the notes above the table can swallow the header, so look for it line by line.
      const lines = text.split("\n");
      const at = lines.findIndex((line) => table(parseCsv(line), needs));
      if (at >= 0) rows = table(parseCsv(lines.slice(at).join("\n")), needs);
    }
    if (!rows) {
      // Notes are one cell wide, so without a wider row there is no table at all.
      if (!all.some((r) => r.length > 1)) throw new Error("LinkedIn left this file empty");
      const lost = needs.filter((name) => !all.some((r) => r.some((v) => clean(v) === name)));
      throw new Error(`I can't find the column ${(lost.length ? lost : needs).map((n) => `"${n}"`).join(" or ")}`);
    }
    return spec.date ? dated(rows, spec.date) : rows;
  }

  // "Top posts" holds two lists side by side. The right-hand one has the impressions.
  function postRows(rows) {
    const header = rows.find((r) => r.some((v) => /^post url$/i.test(v.trim()))) || [];
    const from = header.findLastIndex((v) => /^post url$/i.test(v.trim()));
    return from < 0 ? null : table(rows.map((r) => r.slice(from)), ["post url", "post publish date", "impressions"]);
  }

  async function readAnalytics(zip) {
    const out = {}, posts = [];
    let days, followers, reach = 0, audience;
    for (const { title, rows } of await readSheets(zip)) {
      days = table(rows, ["date", "impressions"]) || days;
      followers = table(rows, ["date", "new followers"]) || followers;
      posts.push(...(postRows(rows) || []));
      reach = toNumber(rows.find((r) => /^members reached$/i.test((r[0] || "").trim()))?.[1]) || reach;
      // "Content demographics" has the same columns but is about viewers, not followers.
      if (/audience/i.test(title)) audience = table(rows, ["top demographics", "value", "percentage"]) || audience;
    }
    // One answer for the whole file, because a short list of dates can be unclear on its own.
    const dayFirst = isDayFirst([...(days || []), ...(followers || [])].map((r) => r.date)
      .concat(posts.map((r) => r["post publish date"])));
    if (days) out.impressions = dated(days, "date", dayFirst);
    if (followers) out.followers = dated(followers, "date", dayFirst);
    if (posts.length) out.postStats = dated(posts, "post publish date", dayFirst);

    // Reach and audience are single figures for the file's whole period, so keep that period.
    const order = (out.impressions || out.followers || []).map((r) => r.date).sort((a, b) => dayNumber(a) - dayNumber(b));
    if (order.length) {
      const period = { from: order[0], to: order[order.length - 1] };
      if (reach) out.reach = [{ ...period, people: reach }];
      if (audience?.length) out.audience = [{ ...period, rows: audience }];
    }
    return out;
  }

  const dayNumber = (d) => Date.UTC(d.y, d.m - 1, d.d) / 86400000;

  // The period that covers most of the year. Periods mostly outside the year don't count.
  function periodFor(periods, year) {
    let best = null, most = 0;
    for (const p of periods || []) {
      const from = dayNumber(p.from), to = dayNumber(p.to);
      const inside = Math.min(to, dayNumber({ y: year, m: 12, d: 31 })) - Math.max(from, dayNumber({ y: year, m: 1, d: 1 })) + 1;
      if (inside * 2 > to - from + 1 && inside >= most) { best = p; most = inside; }
    }
    return best;
  }

  // The days that daily figures cover, if they miss part of the year. Up to a week off at either end is fine.
  function partOf(rows, year) {
    const days = rows.map((r) => r.date).filter((d) => d.y === year).sort((a, b) => dayNumber(a) - dayNumber(b));
    if (!days.length) return null;
    const from = days[0], to = days[days.length - 1];
    const late = dayNumber(from) - dayNumber({ y: year, m: 1, d: 1 }), early = dayNumber({ y: year, m: 12, d: 31 }) - dayNumber(to);
    return late > 7 || early > 7 ? { from, to } : null;
  }

  // "22 to 28 December", or "5 March to 28 December".
  function periodText({ from, to }) {
    const end = `${to.d} ${MONTHS[to.m - 1]}`;
    if (from.m !== to.m) return `${from.d} ${MONTHS[from.m - 1]} to ${end}`;
    return from.d === to.d ? end : `${from.d} to ${end}`;
  }

  // What makes two rows the same thing. Without this, the whole row is compared.
  const SAME = { connections: "url", posts: "sharelink" };

  // Joins two lists that may overlap, such as an older and a newer export. Rows in both count once,
  // the newer row wins, and rows repeated inside one file stay repeated.
  function join(older, newer, kind) {
    const key = (r) => (SAME[kind] && r[SAME[kind]]) || JSON.stringify(r), left = new Map();
    for (const r of newer) left.set(key(r), (left.get(key(r)) || 0) + 1);
    return [...newer, ...older.filter((r) => {
      const n = left.get(key(r)) || 0;
      left.set(key(r), n - 1);
      return n <= 0;
    })];
  }

  // Adds newly read rows. Daily figures from several exports are combined, one row per day.
  function merge(into, found) {
    for (const [kind, rows] of Object.entries(found)) {
      if (kind === "impressions" || kind === "followers") {
        const days = new Map([...(into[kind] || []), ...rows].map((r) => [`${r.date.y}-${r.date.m}-${r.date.d}`, r]));
        into[kind] = [...days.values()];
      } else if (kind === "postStats") {
        // The same post can be in two lists. "Top posts" only counts views inside the file's period, while
        // "Most recent posts" has the post's full figures, so the row with more views wins.
        const posts = new Map((into[kind] || []).map((r) => [r["post url"], r]));
        for (const r of rows) {
          const old = posts.get(r["post url"]);
          posts.set(r["post url"], old && toNumber(old.impressions) > toNumber(r.impressions) ? { ...r, ...old } : { ...old, ...r });
        }
        into[kind] = [...posts.values()];
      } else if (kind === "reach" || kind === "audience") {
        into[kind] = [...(into[kind] || []), ...rows];
      } else if (kind === "profile") into[kind] = rows;
      else into[kind] = join(into[kind] || [], rows, kind);
    }
    return into;
  }

  // Errors made here are plain ones with a message. The browser's own are unclear or empty.
  const reason = (error) => (error.constructor === Error && error.message) || DAMAGED;

  // Reads any mix of ZIP, Excel and CSV files, including Excel files and ZIPs inside a ZIP.
  // One bad file doesn't stop the others. Returns { data, errors }.
  async function readFiles(files, depth = 0, used = { size: 0 }) {
    const data = {}, errors = [];
    for (const file of files) {
      const name = file.name.split("/").pop();
      const spec = csvSpec(name);
      try {
        if (spec && file.size > MAX_FILE) throw tooBig();
        if (spec) merge(data, { [spec.kind]: readCsv(spec, await file.text()) });
        else if (/\.(zip|xlsx)$/i.test(name) && !name.startsWith("~$")) {
          const zip = await readZip(file);
          if (zip.names.includes("xl/workbook.xml")) merge(data, await readAnalytics(zip));
          else if (depth < 3) {
            const inside = zip.names.filter((n) => csvSpec(n) || (/\.(zip|xlsx)$/i.test(n) && !n.startsWith("__MACOSX")));
            for (const n of inside) {
              // A damaged file inside the ZIP doesn't stop the others.
              try {
                const blob = await zip.blob(n);
                used.size += blob.size;
                if (used.size > MAX_ALL) throw tooBig();
                const inner = await readFiles([new File([blob], n)], depth + 1, used);
                merge(data, inner.data);
                errors.push(...inner.errors);
              } catch (error) { errors.push(`${n.split("/").pop()}: ${reason(error)}`); }
            }
          }
        }
      } catch (error) {
        errors.push(`${name}: ${reason(error)}`);
      }
    }
    return { data, errors };
  }

  // ---------- Yearly totals ----------

  // 1.234.567 is how some countries write 1,234,567.
  const DOTTED = /^\d{1,3}(\.\d{3})+$/;
  const toNumber = (v) => {
    const s = String(v ?? "").trim();
    return Number(s.replace(DOTTED.test(s) ? /\./g : /[,\s]/g, "")) || 0;
  };

  // A number typed by hand: 12500, 12,500, 12.500 or 12.5k. Gives 0 for a blank and NaN for anything unclear.
  function parseCount(value) {
    const s = value.trim().replace(/(\d)\s+(?=\d{3})/g, "$1").toLowerCase();
    if (!s) return 0;
    const short = /^(\d+(?:[.,]\d{1,2})?)\s*([km])$/.exec(s);
    if (short) return Math.round(Number(short[1].replace(",", ".")) * (short[2] === "k" ? 1e3 : 1e6));
    if (!/^\d+$|^\d{1,3}(,\d{2,3})*,\d{3}$/.test(s) && !DOTTED.test(s)) return NaN;
    return Math.min(1e12, Number(s.replace(/[.,]/g, "")));
  }

  // Excel can keep 68% as 0.68.
  const percent = (v) => {
    const p = parseFloat(v) || 0;
    return Math.round(p > 0 && p < 1 && !/%/.test(v) ? p * 100 : p);
  };

  function byMonth(rows, year, valueOf) {
    const months = Array(12).fill(0);
    for (const r of rows) if (r.date.y === year) months[r.date.m - 1] += valueOf(r);
    return months;
  }

  // The row with the most impressions that year, if any had some.
  const largest = (rows, year) => rows.filter((r) => r.date.y === year && toNumber(r.impressions) > 0)
    .reduce((a, b) => (a && toNumber(a.impressions) >= toNumber(b.impressions) ? a : b), null);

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
    for (const kind of ["posts", "comments", "reactions", "follows"]) {
      if (raw[kind]) out[kind] = raw[kind].filter((r) => r.date.y === year).length;
    }
    if (raw.impressions) {
      out.impressionsByMonth = byMonth(raw.impressions, year, (r) => toNumber(r.impressions));
      out.impressions = sum(out.impressionsByMonth);
      out.engagements = sum(byMonth(raw.impressions, year, (r) => toNumber(r.engagements)));
      const part = partOf(raw.impressions, year);
      if (part) out.impressionsPeriod = part;
      const best = largest(raw.impressions, year);
      if (best) out.bestDay = { date: best.date, impressions: toNumber(best.impressions) };
    }
    const post = largest(raw.postStats || [], year);
    if (post) {
      out.topPost = {
        date: post.date, impressions: toNumber(post.impressions), reactions: toNumber(post.reactions), comments: toNumber(post.comments),
        outside: Math.min(100, percent(post["impressions (out-of-network)"])),
      };
    }
    const reach = periodFor(raw.reach, year);
    if (reach) Object.assign(out, { reach: reach.people, reachPeriod: { from: reach.from, to: reach.to } });
    const audience = periodFor(raw.audience, year);
    if (audience) {
      // LinkedIn lists the biggest group first.
      out.audience = ["location", "industry", "seniority"].flatMap((group) => {
        const row = audience.rows.find((r) => r["top demographics"].toLowerCase() === group);
        return row ? [{ group, label: row.value, percent: /^0?\.\d+$/.test(row.percentage) ? `${percent(row.percentage)}%` : row.percentage }] : [];
      });
    }
    if (raw.followers) {
      out.followers = sum(byMonth(raw.followers, year, (r) => toNumber(r["new followers"])));
      const part = partOf(raw.followers, year);
      if (part) out.followersPeriod = part;
    }
    if (raw.invitations) {
      const mine = raw.invitations.filter((r) => r.date.y === year);
      out.invitesSent = mine.filter((r) => r.direction.toUpperCase() === "OUTGOING").length;
      out.invitesReceived = mine.filter((r) => r.direction.toUpperCase() === "INCOMING").length;
    }
    if (raw.courses) {
      const day = (r) => r.date.m * 100 + r.date.d;
      // The list also has single videos, which aren't courses.
      const mine = raw.courses.filter((r) => r.date.y === year && !/video/i.test(r["content type"] || "")).sort((a, b) => day(b) - day(a));
      out.courses = mine.length;
      out.courseTitles = mine.slice(0, 4).map((r) => r["content title"]);
    }
    if (raw.connections) {
      const mine = raw.connections.filter((r) => r.date.y === year);
      out.connectionsByMonth = byMonth(mine, year, () => 1);
      out.connections = mine.length;
      out.companies = top(mine, "company", 5);
    }
    return out;
  }

  globalThis.WrappedData = { MONTHS, readFiles, merge, summarize, periodText, parseCount, parseCsv, parseDate, isDayFirst, table };
})();
