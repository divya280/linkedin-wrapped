// Run with: node --test
const test = require("node:test");
const assert = require("node:assert");
const { deflateRawSync } = require("node:zlib");
require("../data.js");
require("../pdf.js");
const { readFiles, merge, summarize, parseCsv, parseDate, isDayFirst } = globalThis.WrappedData;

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
