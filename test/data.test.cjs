// Run with: node --test
const test = require("node:test");
const assert = require("node:assert");
const { deflateRawSync } = require("node:zlib");
require("../data.js");
require("../pdf.js");
require("../themes.js");
require("../cards.js");
const { readFiles, merge, summarize, parseCount, parseCsv, parseDate, isDayFirst } = globalThis.WrappedData;

const read = async (...files) => (await readFiles(files)).data;

// Builds a small ZIP. The reader doesn't check CRCs, so they are left at 0.
function zip(files) {
  const parts = [], dir = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const n = Buffer.from(name), body = deflateRawSync(Buffer.from(content));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(offset, 42);
    parts.push(local, n, body);
    dir.push(central, n);
    offset += 30 + n.length + body.length;
  }
  const d = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt32LE(d.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, d, end]);
}

const CONNECTIONS = `Notes:
"When exporting your connection data, some emails are missing."

First Name,Last Name,URL,Email Address,Company,Position,Connected On
A,One,u,,"Acme, Inc",Engineer,01 Jan 2026
B,Two,u,,"acme, inc",Designer,31 Dec 2026
C,Three,u,,Beta,"Lead ""X""",05 Mar 2026
D,Four,u,,Beta,PM,31 Dec 2025
E,Five,u,,,PM,06 Mar 2026
`;

test("CSV handles quotes, commas and line breaks", () => {
  assert.deepEqual(parseCsv('a,"b, ""c""\nd"\r\ne,f'), [["a", 'b, "c"\nd'], ["e", "f"]]);
});

test("dates in every supported format", () => {
  const d = { y: 2026, m: 3, d: 5 };
  for (const v of ["2026-03-05 10:11:12 UTC", "3/5/2026", "3/5/26, 9:00 AM", "05 Mar 2026", "5-Mar-2026", "Mar 5, 2026", "46086", "Thu Mar 05 10:11:12 GMT 2026"]) {
    assert.deepEqual(parseDate(v, false), d, v);
  }
  assert.deepEqual(parseDate("5/3/2026", true), d);
  assert.equal(isDayFirst(["01/02/2026", "25/02/2026"]), true);
  assert.equal(isDayFirst(["01/02/2026", "02/25/2026"]), false);
  assert.equal(parseDate("nonsense", false), null);
});

test("archive: counts only the chosen year and never opens messages", async () => {
  const bytes = zip({
    "Export/Connections.csv": CONNECTIONS,
    "Export/Shares.csv": "Date,ShareLink,ShareCommentary\n2026-02-01 10:00:00,x,\"Hi,\nall\"\n2025-02-01 10:00:00,x,old\n",
    "Export/Reactions.csv": "Date,Type,Link\n2026-02-01 10:00:00,LIKE,x\n",
    "Export/messages.csv": "SECRET",
  });
  const raw = await read(new File([bytes], "export.zip"));
  assert.deepEqual(Object.keys(raw).sort(), ["connections", "posts", "reactions"]);
  assert.ok(!JSON.stringify(raw).includes("SECRET"));

  const s = summarize(raw, 2026);
  assert.equal(s.connections, 4);
  assert.deepEqual(s.connectionsByMonth, [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  assert.deepEqual(s.companies, [{ label: "Acme, Inc", count: 2 }, { label: "Beta", count: 1 }]);
  assert.equal(s.posts, 1);
  assert.equal(s.reactions, 1);
  assert.equal(summarize(raw, 2025).connections, 1);
});

test("analytics Excel: shared strings, gaps and rows above the header", async () => {
  const cell = (ref, v, s) => `<c r="${ref}"${s ? ' t="s"' : ""}><v>${v}</v></c>`;
  const bytes = zip({
    "xl/workbook.xml": "<workbook/>",
    "xl/sharedStrings.xml": "<sst><si><t>Date</t></si><si><t>Impressions</t></si><si><r><t>New </t></r><r><t>followers</t></r></si><si><t>Total &amp; more</t></si><si><t>12/31/2025</t></si><si><t>1/13/2026</t></si></sst>",
    "xl/worksheets/sheet1.xml": `<sheetData><row r="1">${cell("A1", 0, 1)}${cell("B1", 1, 1)}</row><row r="2">${cell("A2", 4, 1)}${cell("B2", 999)}</row><row r="3">${cell("A3", 5, 1)}${cell("B3", 120)}</row></sheetData>`,
    "xl/worksheets/sheet2.xml": `<sheetData><row r="1">${cell("A1", 3, 1)}</row><row r="2"/><row r="3">${cell("A3", 0, 1)}<c r="B3"/>${cell("C3", 2, 1)}</row><row r="4">${cell("A4", 5, 1)}${cell("C4", 7)}</row></sheetData>`,
  });
  const s = summarize(await read(new File([bytes], "Content.xlsx")), 2026);
  assert.equal(s.impressions, 120);
  assert.equal(s.impressionsByMonth[0], 120);
  assert.equal(s.followers, 7);
});

test("analytics Excel: reach, standout post, engagement and audience", async () => {
  const xml = (rows) => rows.map((r) => `<row>${r.map((v) => `<c t="inlineStr"><is><t>${v}</t></is></c>`).join("")}</row>`).join("");
  const sheets = {
    DISCOVERY: [["Overall Performance", "12/30/2025 - 1/4/2026"], ["Impressions", "999"], ["Members reached", "1,234"]],
    ENGAGEMENT: [["Date", "Impressions", "Engagements"], ["12/30/2025", "900", "90"], ["1/2/2026", "50", "5"], ["1/3/2026", "70", "2"], ["1/4/2026", "10", "1"]],
    "TOP POSTS": [["Maximum of 50 posts"], [], ["Post URL", "Post Publish Date", "Engagements", "", "Post URL", "Post Publish Date", "Impressions"],
      ["a", "1/2/2026", "9", "", "b", "1/3/2026", "80"], ["b", "1/3/2026", "4", "", "a", "1/2/2026", "60"]],
    "MOST RECENT POSTS": [["Post URL", "Post Publish Date", "Impressions", "Impressions (out-of-network)", "Reactions", "Comments"],
      ["b", "1/3/2026", "80", "83%", "7", "1"], ["old", "12/30/2025", "500", "10%", "1", "1"]],
    "CONTENT DEMOGRAPHICS": [["Top Demographics", "Value", "Percentage"], ["Location", "Viewers", "9%"]],
    "AUDIENCE DEMOGRAPHICS": [["Top Demographics", "Value", "Percentage"], ["Company", "Acme", "1%"], ["Location", "Pune", "40%"], ["Location", "Goa", "5%"], ["Seniority", "Entry", "&lt; 1%"]],
  };
  const names = Object.keys(sheets);
  const files = {
    "xl/workbook.xml": `<workbook><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    // Files are numbered backwards, so tab titles must be looked up and not guessed from the order.
    "xl/_rels/workbook.xml.rels": `<Relationships>${names.map((_, i) => `<Relationship Id="rId${i + 1}" Target="/xl/worksheets/sheet${9 - i}.xml"/>`).join("")}</Relationships>`,
  };
  names.forEach((n, i) => { files[`xl/worksheets/sheet${9 - i}.xml`] = xml(sheets[n]); });
  const raw = await read(new File([zip(files)], "a.xlsx"));
  const s = summarize(raw, 2026);
  assert.equal(s.reach, 1234);
  assert.deepEqual(s.reachPeriod, { from: { y: 2025, m: 12, d: 30 }, to: { y: 2026, m: 1, d: 4 } });
  assert.deepEqual(s.topPost, { date: { y: 2026, m: 1, d: 3 }, impressions: 80, reactions: 7, comments: 1, outside: 83 });
  assert.equal(s.engagements, 8);
  assert.deepEqual(s.bestDay, { date: { y: 2026, m: 1, d: 3 }, impressions: 70 });
  assert.deepEqual(s.audience, [{ group: "location", label: "Pune", percent: "40%" }, { group: "seniority", label: "Entry", percent: "< 1%" }]);

  // The period is mostly 2026, so 2025 gets neither reach nor audience.
  const before = summarize(raw, 2025);
  assert.deepEqual([before.reach, before.audience], [undefined, undefined]);
  assert.equal(before.topPost.impressions, 500);
  assert.equal(summarize(raw, 2024).topPost, undefined);
});

const sheet = (day, n) => zip({
  "xl/workbook.xml": "<workbook/>",
  "xl/worksheets/sheet1.xml": `<row><c t="inlineStr"><is><t>Date</t></is></c><c t="inlineStr"><is><t>Impressions</t></is></c></row><row><c t="str"><v>${day}</v></c><c><v>${n}</v></c></row>`,
});

test("basic archive: invitations, courses, follows and name", async () => {
  const raw = await read(new File([zip({
    "Invitations.csv": 'From,To,Sent At,Message,Direction,inviterProfileUrl,inviteeProfileUrl\nA,B,"12/28/26, 9:00 AM",,OUTGOING,u,u\nC,A,"1/2/26, 9:00 PM",,INCOMING,u,u\nC,A,"1/2/25, 9:00 PM",,INCOMING,u,u\n',
    "Learning.csv": "Content Title,Content Last Watched Date (if viewed)\nOlder,2026-01-05 10:00 UTC\nNewer,2026-06-05 10:00 UTC\nNever,N/A\n",
    "Company Follows.csv": "Organization,Followed On\nAcme,Mon Dec 28 10:00:00 GMT 2026\n",
    "Profile.csv": "First Name,Last Name\nAsha,X\n",
    "learning_coach_messages.csv": "SECRET",
  })], "Basic.zip.zip"));
  const s = summarize(raw, 2026);
  assert.deepEqual([s.invitesSent, s.invitesReceived, s.courses, s.follows], [1, 1, 2, 1]);
  assert.deepEqual(s.courseTitles, ["Newer", "Older"]);
  assert.equal(raw.profile[0]["first name"], "Asha");
  assert.ok(!JSON.stringify(raw).includes("SECRET"));
});

test("a ZIP holding several Excel files, another ZIP and junk", async () => {
  const outer = zip({
    "a.xlsx": sheet("1/13/2026", 10), "b.xlsx": sheet("1/14/2026", 5), "same-day.xlsx": sheet("1/14/2026", 5),
    "more.zip": zip({ "Connections (1).csv": CONNECTIONS }), "notes.txt": "x", "broken.xlsx": "x",
  });
  const { data, errors } = await readFiles([new File([outer], "all.zip")]);
  const s = summarize(data, 2026);
  assert.equal(s.impressions, 15);
  assert.equal(s.connections, 4);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^broken.xlsx: /);
});

test("files added later join the earlier ones", async () => {
  const raw = merge({}, await read(new File([sheet("1/13/2026", 10)], "a.xlsx")));
  merge(raw, await read(new File([sheet("1/14/2026", 5)], "b.xlsx")));
  assert.equal(summarize(raw, 2026).impressions, 15);
});

test("unusable files are reported or ignored, never crash", async () => {
  const bad = await readFiles([new File(["hello"], "photo.zip"), new File(["a,b"], "messages.csv"), new File(["a,b"], "Connections.csv")]);
  assert.deepEqual(bad.data, {});
  assert.equal(bad.errors.length, 2);
});

test("PDF has one page per card and correct object positions", async () => {
  const page = { jpeg: new Uint8Array([255, 216, 0, 10, 255, 217]), width: 1080, height: 1920 };
  const pdf = Buffer.from(await globalThis.WrappedPdf.makePdf([page, page, page]).arrayBuffer()).toString("latin1");
  assert.match(pdf, /\/Count 3 /);
  const start = +/startxref\n(\d+)/.exec(pdf)[1];
  assert.ok(pdf.startsWith("xref\n0 12\n", start));
  const offsets = [...pdf.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((m) => +m[1]);
  assert.equal(offsets.length, 11);
  offsets.forEach((at, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, at)));
});

test("every theme shows the same numbers and copes with missing ones", () => {
  const { NAMES, START, isValid, build } = globalThis.WrappedThemes;
  const full = {
    name: "A <b> & Co", year: 2026, impressions: 48210, impressionsByMonth: [1900, 2400, 3100, 2800, 4200, 3600, 2100, 3900, 5200, 9800, 6100, 3110],
    followers: 312, views: 1284, viewsPeriod: "90", connections: 186, reach: 15730, engagements: 1935, bestDay: { date: { m: 10, d: 14 }, impressions: 3120 },
    topPost: { date: { m: 10, d: 14 }, impressions: 8460, reactions: 214, comments: 37, outside: 68 }, companies: [{ label: "Acme", count: 14 }],
    invitesSent: 71, invitesReceived: 83, courses: 18, courseTitles: ["Maths"], posts: 21, comments: 94, reactions: 407,
    audience: [{ group: "location", label: "Pune", percent: "41%" }],
  };
  const before = JSON.stringify(full);
  const sparse = [{ name: "", year: 2026, followers: 1 }, { name: "", year: 2026, impressions: 5, topPost: { date: { m: 1, d: 2 }, impressions: 3, reactions: 0, comments: 0, outside: 0 } },
    { name: "", year: 2026, impressions: 9, impressionsByMonth: [9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], followers: 9000 }];
  for (const theme of Object.keys(NAMES).filter((t) => t !== "classic")) {
    const all = build(full, theme).map((c) => c.svg("foot")).join("");
    for (const shown of ["48,210", "8,460", "214", "37", "68%", "312", "1,284", "186", "15,730", "1,935", "3,120", "14", "71", "83", "18", "21", "94", "407", "41%"]) {
      assert.ok(all.includes(`>${shown}`) || all.includes(` ${shown}`), `${theme} is missing ${shown}`);
    }
    assert.ok(!all.includes("<b>"), theme);
    for (const d of [full, ...sparse]) {
      for (const card of build(d, theme)) assert.doesNotMatch(card.svg("foot") + card.label, /undefined|NaN|null|Infinity/, theme);
    }
  }
  assert.equal(JSON.stringify(full), before);
  assert.ok(isValid(START));
  for (const bad of [null, {}, { ...START, font: "toString" }, { ...START, bg: "red" }]) assert.equal(isValid(bad), false);
});

test("custom themes: every option draws every card, in readable colours", () => {
  const T = globalThis.WrappedThemes;
  const data = { name: "Asha", year: 2026, impressions: 900, impressionsByMonth: [9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 891], followers: 3, views: 5, viewsPeriod: "90",
    companies: [{ label: "Acme", count: 14 }], posts: 2, comments: 9, topPost: { date: { m: 1, d: 2 }, impressions: 80, reactions: 4, comments: 1, outside: 7 } };
  const choices = { font: Object.keys(T.FONTS), small: ["Same", ...Object.keys(T.FONTS)], pattern: T.PATTERNS, shape: Object.keys(T.SHAPES), icon: Object.keys(T.ICONS),
    layout: T.LAYOUTS, frame: T.FRAMES, back: T.BACKS, way: T.WAYS, change: T.CHANGES, motion: T.MOTIONS, pace: Object.keys(T.PACES) };
  const looks = Object.values(T.LOOKS).map((l) => ({ ...T.START, ...l }));
  for (const [key, values] of Object.entries(choices)) for (const v of values) for (const layout of T.LAYOUTS) looks.push({ ...T.START, back: "Fade", layout, [key]: v });
  for (const look of looks) {
    assert.ok(T.isValid(look), JSON.stringify(look));
    const cards = T.build(data, "custom", look).map((c) => c.svg("foot"));
    assert.equal(cards.length, 8);
    for (const svg of cards) assert.doesNotMatch(svg, /undefined|NaN|null|Infinity/, JSON.stringify(look));
    for (const shown of ["900", "80", "14"]) assert.ok(cards.join("").includes(`>${shown}<`), shown);
  }
  const said = T.build(data, "custom", { ...T.START, words: { views: "<i>Fans</i>" } }).map((c) => c.svg("") + c.label).join("");
  assert.ok(said.includes("Fans") && !said.split("</svg>")[3].includes("<i>"));
});

test("turning a colour", () => {
  const { turn } = globalThis.WrappedThemes;
  for (const c of ["#263c8f", "#ffd9e4", "#808080", "#000000", "#ffffff"]) for (const by of [0, 360]) assert.equal(turn(c, by), c);
  assert.deepEqual([turn("#ff0000", 120), turn("#ff0000", 240), turn("#808080", 90)], ["#00ff00", "#0000ff", "#808080"]);
});

test("a theme saved by an older version keeps its choices and gains the new ones", () => {
  const { clean, isValid, START } = globalThis.WrappedThemes;
  const old = { title: "Hi", font: "Tall", bg: "#101010", fg: "#ffffff", hi: "#ff5a7a", pattern: "Dots", shape: "Hexagon", icon: "Case" };
  assert.deepEqual(clean(old), { ...START, ...old });
  for (const odd of [null, "x", { font: "toString", tint: 900, words: { nope: "x" } }]) assert.ok(isValid(clean(odd)));
});

test("every theme: a caption can be changed on every card, and no number changes with it", () => {
  const { NAMES, START, build, noNumbers } = globalThis.WrappedThemes;
  const data = { name: "Asha", year: 2026, impressions: 48210, impressionsByMonth: [1900, 2400, 3100, 2800, 4200, 3600, 2100, 3900, 5200, 9800, 6100, 3110], followers: 312, views: 1284,
    viewsPeriod: "90", connections: 186, reach: 15730, engagements: 1935, companies: [{ label: "Acme", count: 14 }], invitesSent: 71, courses: 18, courseTitles: ["Maths"], posts: 21, comments: 94,
    topPost: { date: { m: 10, d: 14 }, impressions: 8460, reactions: 214, comments: 37, outside: 68 }, audience: [{ group: "location", label: "Pune", percent: "41%" }] };
  const figures = (svg) => (svg.replace(/<svg[^>]*>/, "").match(/>[^<]+</g) || []).flatMap((s) => s.match(/\d[\d,]*/g) || []).sort().join();
  for (const theme of Object.keys(NAMES).filter((t) => t !== "classic")) {
    const plain = build(data, theme, START);
    plain.forEach((card, i) => {
      const own = { [card.key]: "Zebra" };
      const look = { ...START, words: own, title: card.key === "cover" ? "Zebra" : START.title };
      const changed = build({ ...data, captions: own }, theme, look)[i];
      assert.equal(changed.svg("").split("Zebra").length, 2, `${theme} ${card.key}`);
      const usual = (card.usual.match(/\d+/g) || []).sort().join();
      if (!usual) assert.equal(figures(changed.svg("")), figures(card.svg("")), `${theme} ${card.key}`);
    });
  }
  const classic = globalThis.WrappedCards.build({ ...data, captions: { reach: "Zebra" } });
  assert.ok(classic.every((c) => c.key && typeof c.usual === "string") && classic.filter((c) => c.label.startsWith("Zebra. You reached 15,730")).length === 1);
  assert.equal(new Set(classic.map((c) => c.key)).size, classic.length);
  assert.deepEqual(["99,999 views", "My 2026", "Top \u0661\u0662", "in 20260", "41% up", "2026, done"].map((s) => noNumbers(s, 2026)), [" views", "My 2026", "Top ", "in ", " up", "2026, done"]);
});

test("files of the same kind are joined, and rows in both count once", async () => {
  const shares = (...rows) => ["Date,ShareLink", ...rows].join("\n");
  const two = await read(new File([shares("2026-01-01,a", "2026-01-02,b")], "Shares.csv"), new File([shares("2026-01-02,b", "2026-02-01,c")], "Shares (1).csv"));
  assert.equal(summarize(two, 2026).posts, 3);
  const people = (company) => `First Name,URL,Company,Connected On\nA,http://x/1,${company},05 Jan 2026\n`;
  const moved = summarize(await read(new File([people("Old")], "Connections.csv"), new File([people("New")], "Connections (1).csv")), 2026);
  assert.deepEqual([moved.connections, moved.companies], [1, [{ label: "New", count: 1 }]]);
  const same = summarize(await read(new File(["Date,Type\n2026-01-01,LIKE\n2026-01-01,LIKE\n"], "Reactions.csv")), 2026);
  assert.equal(same.reactions, 2);
});

test("numbers typed by hand", () => {
  assert.deepEqual(["", " 7 ", "12500", "12,500", "1,23,456", "12.500", "12 500", "12.5k", "2M"].map(parseCount), [0, 7, 12500, 12500, 123456, 12500, 12500, 12500, 2000000]);
  for (const bad of ["abc", "-5", "1.5", "1e3", "12 fans"]) assert.ok(Number.isNaN(parseCount(bad)), bad);
});

test("a damaged or huge file inside a ZIP is reported and the rest is still read", async () => {
  const good = { "Shares.csv": "Date,ShareLink\n2026-01-01,a\n", "Comments.csv": "Date,Message\n" + "2026-01-01,hello there\n".repeat(50) };
  const broken = zip(good), at = broken.indexOf("Comments.csv") + 12;
  broken.fill(0xff, at, at + 8);
  const { data, errors } = await readFiles([new File([broken], "x.zip")]);
  assert.equal(data.posts.length, 1);
  assert.deepEqual(errors, ["Comments.csv: this file is damaged"]);
  const huge = await readFiles([new File([zip({ "Shares.csv": Buffer.alloc(101e6, 97) })], "h.zip")]);
  assert.deepEqual(huge.errors, ["Shares.csv: this file is too large to read"]);
  const wide = await readFiles([new File([zip({ "xl/workbook.xml": "", "xl/worksheets/sheet1.xml": '<row><c r="ZZZZZZ1"><v>1</v></c></row>' })], "w.xlsx")]);
  assert.deepEqual(wide.errors, ["w.xlsx: this file is damaged"]);
});

test("videos aren't counted as courses, and percentages work in either form", async () => {
  const learning = "Content Title,Content Type,Content Last Watched Date (if viewed)\nC,Course,2026-01-05\nV,Video,2026-01-05\n";
  assert.equal(summarize(await read(new File([learning], "Learning.csv")), 2026).courses, 1);
  const outside = (v) => summarize({ postStats: [{ date: { y: 2026, m: 1, d: 1 }, impressions: "10", "impressions (out-of-network)": v }] }, 2026).topPost.outside;
  assert.deepEqual(["0.68", "68%", "68", "", undefined].map(outside), [68, 68, 68, 0, 0]);
});

test("invisible characters are left out, and an emoji can't be a number", () => {
  const { NAMES, START, build, isValid } = globalThis.WrappedThemes;
  for (const theme of Object.keys(NAMES).filter((t) => t !== "classic")) {
    for (const card of build({ name: "A\u0001B\u000b\uffff", year: 2026, posts: 3, companies: [{ label: "C\u0000o", count: 2 }] }, theme, START)) {
      assert.doesNotMatch(card.svg("x"), /[\u0000-\u0008\u000b\u000c\u000e-\u001f\uffff]/, theme);
    }
  }
  assert.ok(isValid({ ...START, emoji: "\u{1F680}" }) && !isValid({ ...START, emoji: "9" }));
});

test("the post text mentions only the numbers someone has", () => {
  const { postText } = globalThis.WrappedCards;
  const said = (d) => postText({ year: 2026, ...d }).split("\n\n")[1];
  assert.equal(said({ posts: 21, impressions: 48210, followers: 312, connections: 186 }),
    "I shared 21 posts, with 48,210 views across the year. I also gained 312 followers and made 186 new connections.");
  assert.equal(said({ impressions: 1, followers: 1 }), "My posts were seen 1 time. I also gained 1 follower.");
  assert.equal(said({ posts: 0, connections: 1, courses: 2 }), "I made 1 new connection. I watched 2 LinkedIn Learning courses.");
  assert.equal(said({ comments: 5 }), "I wrote 5 comments.");
  const none = postText({ year: 2026, reach: 50 });
  assert.match(none, /my 2026 on LinkedIn/);
  assert.match(none, /made these cards with LinkedIn Wrapped/);
  assert.doesNotMatch(none, /https?:|\.app\b/); // a link stops people adding their picture
  assert.doesNotMatch(none, /undefined|NaN|\n{3}/);
});

test("a post's full views win over its views in a short period, whichever list comes first", () => {
  const date = { y: 2026, m: 8, d: 24 }, other = { y: 2026, m: 12, d: 8 };
  const recent = [{ "post url": "a", date, impressions: "4922", reactions: "133", comments: "2" }, { "post url": "b", date: other, impressions: "1797", reactions: "83", comments: "14" }];
  const week = [{ "post url": "b", date: other, impressions: "61" }, { "post url": "a", date, impressions: "3" }];
  for (const lists of [[recent, week], [week, recent], [[...recent, ...week]]]) {
    const raw = {};
    for (const postStats of lists) merge(raw, { postStats });
    assert.deepEqual(summarize(raw, 2026).topPost, { date, impressions: 4922, reactions: 133, comments: 2, outside: 0 });
  }
});

test("analytics for part of the year carry their dates onto every card that uses them", () => {
  const { periodText } = globalThis.WrappedData;
  const on = (m, d, y = 2026) => ({ date: { y, m, d }, impressions: "10", engagements: "1", "new followers": "2" });
  const sum = (...rows) => summarize({ impressions: rows, followers: rows }, 2026);
  const week = sum(on(12, 28), on(12, 22));
  assert.deepEqual([week.impressionsPeriod, week.followersPeriod].map(periodText), ["22 to 28 December", "22 to 28 December"]);
  assert.equal(periodText(sum(on(3, 5), on(12, 28)).impressionsPeriod), "5 March to 28 December");
  assert.equal(periodText(sum(on(3, 5)).impressionsPeriod), "5 March");
  assert.equal(sum(on(12, 29, 2025), on(1, 1), on(12, 28)).impressionsPeriod, undefined);

  const d = { ...week, name: "Asha", year: 2026 }, { impressionsByMonth, ...noChart } = d;
  const { build, postText } = globalThis.WrappedCards, { NAMES, build: themed } = globalThis.WrappedThemes;
  const dated = ["seen", "year", "engage", "people", "end"];
  for (const data of [d, noChart]) {
    const decks = [build(data), ...Object.keys(NAMES).filter((t) => t !== "classic").map((t) => themed(data, t))];
    for (const cards of decks) for (const card of cards) {
      if (!dated.includes(card.key)) continue;
      assert.match(card.label, /22 to 28 December/, card.key);
      if (card.svg) assert.match(card.svg("foot"), /22 to 28 December/, card.key);
      if (card.svg) assert.doesNotMatch(card.svg("foot"), /this year|across the year/, card.key);
    }
  }
  assert.match(themed(d, "newspaper")[0].svg("foot"), /22 to 28 December/); // its cover has the views on it
  assert.match(postText(d), /seen 20 times from 22 to 28 December\. I also gained 4 followers from 22 to 28 December\./);
});

test("connections files in unusual layouts", async () => {
  const note = 'Notes:\n"When exporting your connection data, some emails are missing."\n\n';
  const head = "First Name,URL,Company,Connected On\n", rows = 'A,u1,"Acme, Inc",01 Jan 2026\nB,u2,Beta,05 Mar 2026\n';
  const load = (text) => readFiles([new File([text], "Connections.csv")]);
  for (const text of [note + head + rows, note.replace('missing."', "missing.") + head + rows, (note + head + rows).replace(/\n/g, "\r"),
    (note + head + rows).replace(/\n/g, "\r\n"), note + head.replace("Connected On", "Connected\u00a0On") + rows]) {
    const { data, errors } = await load(text);
    assert.deepEqual(errors, []);
    const s = summarize(data, 2026);
    assert.deepEqual([s.connections, s.companies.map((c) => c.label)], [2, ["Acme, Inc", "Beta"]]);
  }
  const plain = summarize((await load(note + "First Name,URL,Connected On\nA,u1,01 Jan 2026\n")).data, 2026);
  assert.deepEqual([plain.connections, plain.companies], [1, []]);
  for (const text of ["", note]) assert.deepEqual((await load(text)).errors, ["Connections.csv: LinkedIn left this file empty"]);
  assert.deepEqual((await load("Name,Added\nA,B\n")).errors, ['Connections.csv: I can\'t find the column "connected on"']);
});
