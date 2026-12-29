(function () {
  "use strict";

  const { readFiles, merge, summarize } = globalThis.WrappedData;
  const { build, draw } = globalThis.WrappedCards;
  const Themes = globalThis.WrappedThemes;
  const { makePdf } = globalThis.WrappedPdf;
  const $ = (id) => document.getElementById(id);
  const form = $("form"), canvas = $("card");
  const NUMBERS = ["impressions", "followers", "views", "connections", "posts", "comments", "reactions"];
  // Only known from files, so they have no box to type in.
  const FROM_FILES = ["invitesSent", "invitesReceived", "courses", "courseTitles", "follows",
    "reach", "reachPeriod", "topPost", "engagements", "bestDay", "audience"];

  const SAMPLE = {
    name: "Asha", impressions: 48210, followers: 312, views: 1284, viewsPeriod: "90",
    connections: 186, posts: 21, comments: 94, reactions: 407,
    impressionsByMonth: [1900, 2400, 3100, 2800, 4200, 3600, 2100, 3900, 5200, 9800, 6100, 3110],
    connectionsByMonth: [9, 12, 21, 11, 14, 8, 6, 13, 19, 41, 22, 10],
    companies: [{ label: "Northwind", count: 14 }, { label: "Contoso", count: 9 }, { label: "Fabrikam", count: 7 },
      { label: "Tailspin Toys", count: 4 }, { label: "Litware", count: 3 }],
    reach: 15730, engagements: 1935, bestDay: { date: { m: 10, d: 14 }, impressions: 3120 },
    topPost: { date: { m: 10, d: 14 }, impressions: 8460, reactions: 214, comments: 37, outside: 68 },
    audience: [{ group: "location", label: "Greater Chennai Area", percent: "41%" },
      { group: "industry", label: "Software Development", percent: "26%" }, { group: "seniority", label: "Senior", percent: "31%" }],
  };

  // ---------- State ----------

  let raw = {};        // rows read from the user's files
  let fromFiles = {};    // yearly totals worked out from those rows
  let theme = "", custom = { ...Themes.START };
  try { // the theme someone made last time
    const saved = JSON.parse(localStorage.getItem("wrapped-theme"));
    if (Themes.isValid(saved)) custom = saved;
  } catch { /* nothing saved, or saving is blocked */ }
  let exampleOnly = false; // "See an example" was pressed
  let cards = [], index = 0, frame = 0, isSample = true;

  const thisYear = new Date().getFullYear();
  // In January people are still wrapping up the year that just ended.
  const defaultYear = new Date().getMonth() === 0 ? thisYear - 1 : thisYear;
  for (let y = thisYear; y > thisYear - 10; y--) form.year.add(new Option(y, y, y === defaultYear, y === defaultYear));

  const numberIn = (name) => Math.min(1e12, Math.floor(Number(form[name].value.replace(/[,\s]/g, "")) || 0));

  function current() {
    const d = { name: form.name.value.trim(), year: +form.year.value, viewsPeriod: form.viewsPeriod.value };
    for (const n of NUMBERS) d[n] = Math.max(0, numberIn(n));
    // Monthly charts only fit the number if the user hasn't changed it by hand.
    if (fromFiles.impressions === d.impressions) d.impressionsByMonth = fromFiles.impressionsByMonth;
    if (fromFiles.connections === d.connections) {
      d.connectionsByMonth = fromFiles.connectionsByMonth;
      d.companies = fromFiles.companies;
    }
    for (const n of FROM_FILES) d[n] = fromFiles[n];
    isSample = exampleOnly || ![...NUMBERS, "invitesSent", "invitesReceived", "courses", "follows", "reach", "topPost", "engagements"].some((n) => d[n]);
    return isSample ? { ...SAMPLE, year: d.year, name: exampleOnly ? SAMPLE.name : d.name || SAMPLE.name } : d;
  }

  // ---------- Showing cards ----------

  const footer = () => `LinkedIn Wrapped ${form.year.value}${isSample ? "  |  Sample data" : ""}`;

  function show(animate) {
    cancelAnimationFrame(frame);
    const card = cards[index];
    canvas.setAttribute("aria-label", `Card ${index + 1} of ${cards.length}. ${isSample ? "Sample data. " : ""}${card.label}`);
    $("progress").innerHTML = cards.map((_, i) => `<i class="${i <= index ? "on" : ""}"></i>`).join("");
    $("prev").disabled = index === 0;
    $("next").disabled = index === cards.length - 1;
    $("note").className = "";
    $("note").textContent = isSample ? "These are example cards. Press Edit details to add your own." : "";

    if (!animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return draw(canvas, card, 1, footer());
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, Math.max(0, (now - start) / 900));
      draw(canvas, card, 1 - (1 - p) ** 3, footer());
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    draw(canvas, card, 0, footer());
    frame = requestAnimationFrame(tick);
  }

  function refresh() {
    cards = !theme || theme === "classic" ? build(current()) : Themes.build(current(), theme, custom);
    index = Math.min(index, cards.length - 1);
    show(false);
  }

  function go(step) {
    const to = index + step;
    if (to < 0 || to >= cards.length) return;
    index = to;
    show(true);
  }

  $("prev").onclick = () => go(-1);
  $("next").onclick = () => go(1);
  canvas.onclick = (e) => go(e.offsetX < canvas.clientWidth / 3 ? -1 : 1);
  document.addEventListener("keydown", (e) => {
    if ($("wrapped").hidden || dialog.open || themeDialog.open || e.target.closest("input, select, textarea")) return;
    if (e.key === "ArrowLeft") go(-1);
    if (e.key === "ArrowRight") go(1);
  });

  // ---------- Saving ----------

  const fileName = (part) => `linkedin-wrapped-${form.year.value}${part}`;

  function cardImage(i, type = "image/png") {
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    draw(out, cards[i], 1, footer());
    return new Promise((resolve, reject) =>
      out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't make the image."))), type, 0.92));
  }

  function save(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Every card side by side in one picture, so there is only one file to add to a post.
  function allCardsImage() {
    const w = 540, h = 960, gap = 36, n = cards.length;
    // Pick the grid closest to a slightly wide picture, with few empty places.
    const cost = (cols) => {
      const rows = Math.ceil(n / cols);
      return Math.abs(Math.log((cols * w) / (rows * h) / 1.25)) + (cols * rows - n) * 0.1;
    };
    const cols = cards.map((_, i) => i + 1).reduce((best, c) => (cost(c) < cost(best) ? c : best));
    const rows = Math.ceil(n / cols);
    const out = document.createElement("canvas");
    out.width = cols * w + (cols + 1) * gap;
    out.height = rows * h + (rows + 1) * gap;
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#e4dcc6";
    ctx.fillRect(0, 0, out.width, out.height);
    const one = document.createElement("canvas");
    one.width = canvas.width;
    one.height = canvas.height;
    cards.forEach((card, i) => {
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, n - row * cols);
      const left = (out.width - inRow * w - (inRow - 1) * gap) / 2;
      draw(one, card, 1, footer());
      ctx.drawImage(one, left + (i % cols) * (w + gap), gap + row * (h + gap), w, h);
    });
    return new Promise((resolve, reject) =>
      out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't make the image."))), "image/png"));
  }

  async function allCardsPdf() {
    const pages = [];
    for (let i = 0; i < cards.length; i++) {
      const jpeg = new Uint8Array(await (await cardImage(i, "image/jpeg")).arrayBuffer());
      pages.push({ jpeg, width: canvas.width, height: canvas.height });
    }
    return makePdf(pages);
  }

  function tell(message) {
    $("note").className = "message";
    $("note").textContent = message;
  }

  $("save").onclick = async () => {
    try { save(await cardImage(index), fileName(`-${index + 1}.png`)); }
    catch { tell("That didn't work. Please try again."); }
  };

  // ---------- Sharing ----------
  // LinkedIn lets a web page fill in the caption but not attach a picture, so the picture is
  // copied for the user to paste. It is also saved, in case pasting doesn't work.
  // LinkedIn opens in its own window beside the steps.

  const dialog = $("share-dialog");
  // Phones can pass pictures straight to the LinkedIn app through the share menu.
  const viaMenu = () => matchMedia("(pointer: coarse)").matches && !!navigator.canShare
    && navigator.canShare({ files: [new File(["x"], "x.png", { type: "image/png" })] });

  const choice = () => dialog.querySelector("[name=what]:checked").value;

  function showChoices() {
    const pdf = choice() === "pdf";
    $("share-title").textContent = "Share on LinkedIn";
    $("share-pick").hidden = false;
    $("share-add").hidden = true;
    $("share-note").hidden = true;
    $("share-how").textContent = viaMenu() ? "Choose LinkedIn in the menu that opens."
      : `This saves the ${pdf ? "PDF" : "picture"} to your downloads. Then LinkedIn opens with your caption.`;
    $("share-go").textContent = viaMenu() ? "Share" : "Open LinkedIn";
  }

  $("share").onclick = () => {
    if (isSample) {
      tell("These are example cards. Press Edit details and add your own, then share.");
      return;
    }
    $("all-label").textContent = `All ${cards.length} cards in one picture`;
    showChoices();
    if (viaMenu()) dialog.showModal();
    else {
      // Straight to LinkedIn with all the cards. The other choices are one press away afterwards.
      dialog.querySelector("[name=what][value=all]").checked = true;
      startSharing();
    }
  };

  // Each step is a list of plain text and <b> parts.
  function showAdding(title, steps, blob) {
    const line = (parts) => {
      const el = document.createElement("li");
      el.append(...parts.map((p) => (typeof p === "string" ? p : Object.assign(document.createElement("b"), { textContent: p[0] }))));
      return el;
    };
    $("share-title").textContent = title;
    $("steps").replaceChildren(...steps.map((s) => line(s)));
    URL.revokeObjectURL($("share-preview").src);
    $("share-preview").hidden = !blob;
    if (blob) $("share-preview").src = URL.createObjectURL(blob);
    $("share-pick").hidden = true;
    $("share-add").hidden = false;
    if (!dialog.open) dialog.showModal();
    $("share-title").focus();
  }

  // Browsers only allow copying a picture while this page is in front, so copy before opening LinkedIn.
  async function copyPicture(blob) {
    try {
      // Don't wait long: browsers block the LinkedIn window if it opens too late after the press.
      await Promise.race([
        navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Copying took too long.")), 1500)),
      ]);
      return true;
    } catch { return false; }
  }

  // Returns false if the browser blocked the window. The Open LinkedIn button still works then.
  function openLinkedIn(url) {
    const width = Math.max(600, Math.min(1000, screen.availWidth - 520));
    const left = (screen.availLeft || 0) + screen.availWidth - width;
    const win = window.open("", "_blank", `popup,width=${width},height=${screen.availHeight},left=${left},top=${screen.availTop || 0}`);
    if (!win) return false;
    win.opener = null;
    win.location.href = url;
    return true;
  }

  async function shareNow() {
    const what = choice(), pdf = what === "pdf";
    const make = () => (pdf ? allCardsPdf() : what === "all" ? allCardsImage() : cardImage(index));
    const name = fileName(pdf ? ".pdf" : what === "all" ? "-all.png" : `-${index + 1}.png`);
    const text = `My ${form.year.value} on LinkedIn, wrapped. #LinkedInWrapped`;

    if (viaMenu()) {
      await navigator.share({ files: [new File([await make()], name, { type: pdf ? "application/pdf" : "image/png" })], text });
      dialog.close();
      return;
    }

    const url = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`;
    $("share-open").href = url;
    const file = await make();
    const copied = !pdf && await copyPicture(file);
    save(file, name);
    const opened = openLinkedIn(url);
    $("share-open").textContent = opened ? "Open LinkedIn again" : "Open LinkedIn";
    const first = opened ? [] : [["Press ", ["Open LinkedIn"], " below."]];
    if (pdf) {
      showAdding("Your PDF is saved. Now add it to your post", [
        ...first,
        ["In the post, press ", ["+"], " and choose ", ["Add a document"], "."],
        ["Pick ", [name], " from your downloads, give it a title, then press Post."],
      ]);
    } else if (copied) {
      const keys = /Mac/.test(navigator.platform) ? "Cmd + V" : "Ctrl + V";
      showAdding("Now paste your cards into the post", [
        ...first,
        ["Click in the post under your caption and press ", [keys], "."],
        ["Press Post."],
        ["If nothing appears, press the ", ["picture icon"], " and pick ", [name], " from your downloads."],
      ], file);
    } else {
      showAdding("Your picture is saved. Now add it to your post", [
        ...first,
        ["In the post, press the ", ["picture icon"], " at the bottom."],
        ["Pick ", [name], " from your downloads."],
        ["Press Next, then Post."],
      ], file);
    }
  }

  dialog.addEventListener("change", showChoices);
  $("share-close").onclick = () => dialog.close();
  $("share-other").onclick = showChoices;

  async function startSharing() {
    $("share").disabled = $("share-go").disabled = true;
    try { await shareNow(); }
    catch (error) {
      if (error.name !== "AbortError") { // AbortError: closed the share menu
        console.warn("Sharing failed:", error.message);
        $("share-note").textContent = "That didn't work. Please try again, or download the card instead.";
        $("share-note").hidden = false;
        if (!dialog.open) dialog.showModal();
      }
    }
    $("share").disabled = $("share-go").disabled = false;
  }
  $("share-go").onclick = startSharing;

  // ---------- Themes ----------

  const themeDialog = $("theme-dialog"), maker = $("maker");
  const FONT_SHEET = "https://fonts.googleapis.com/css2?family=Anton&family=Barlow+Condensed:wght@700&family=Caveat:wght@700"
    + "&family=Figtree:wght@400;900&family=Fredoka:wght@400;600&family=Josefin+Sans:wght@400;700&family=Kaushan+Script"
    + "&family=Old+Standard+TT:wght@400;700&family=Oswald:wght@400;700&family=Pacifico&family=Playfair+Display:wght@400;800"
    + "&family=Press+Start+2P&family=Space+Mono:wght@400;700&family=UnifrakturCook:wght@700&family=VT323&display=swap";
  let sheet;

  // Gets a theme's fonts, for at most 4 seconds. Without them the cards use the device's own fonts.
  function fontsFor(name) {
    if (name === "classic") return Promise.resolve();
    sheet ||= new Promise((done) => {
      const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: FONT_SHEET });
      link.onload = link.onerror = done;
      document.head.append(link);
    });
    const load = sheet.then(() => Promise.allSettled(Themes.faces(name, custom).map((f) => document.fonts.load(f))));
    return Promise.race([load, new Promise((done) => setTimeout(done, 4000))]);
  }

  function picture(cardsOf, i, width) {
    const out = document.createElement("canvas");
    out.width = width;
    out.height = (width * 16) / 9;
    if (cardsOf[i].paint) cardsOf[i].paint(out.getContext("2d"), footer());
    else {
      const full = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
      draw(full, cardsOf[i], 1, footer());
      out.getContext("2d").drawImage(full, 0, 0, out.width, out.height);
    }
    return out;
  }

  let picked = ""; // the theme marked in the pop-up, used once Next is pressed

  function pick(name) {
    picked = name;
    for (const button of $("themes").children) button.setAttribute("aria-pressed", String(button.dataset.theme === name));
    $("theme-next").disabled = !name;
    $("theme-next").textContent = !name ? "Choose one to continue" : name === "custom" ? "Next: design it" : "Next: see my cards";
  }

  function showThemes() {
    maker.hidden = true;
    $("pick").hidden = false;
    $("themes").replaceChildren(...Object.entries(Themes.NAMES).map(([name, title]) => {
      const button = Object.assign(document.createElement("button"), { type: "button" });
      button.dataset.theme = name;
      const paint = () => button.replaceChildren(picture(name === "classic" ? build(current()) : Themes.build(current(), name, custom), 0, 360), title);
      paint();
      fontsFor(name).then(paint);
      button.onclick = () => pick(name);
      return button;
    }));
    pick(picked);
  }

  function openThemes() {
    picked = theme;
    showThemes();
    themeDialog.showModal();
    themeDialog.scrollTop = 0;
  }

  async function useTheme(name) {
    theme = name;
    themeDialog.close();
    await fontsFor(name);
    if (theme !== name) return; // changed again while the fonts loaded
    if ($("wrapped").hidden) history.pushState({ step: "cards" }, "");
    showStep("cards");
  }

  // Page colours behind the cards: background, then text.
  const ROOMS = { classic: ["#2b1720", "#fbf4e4"], movie: ["#2a0509", "#fff3e2"], newspaper: ["#d9d9d3", "#111111"],
    night: ["#081632", "#eef6ff"], y2k: ["#b9a0ff", "#1b2a6b"], city: ["#1c0d30", "#ffffff"] };

  // The page is either the details or the cards. The browser's Back button moves between them.
  function showStep(step) {
    const onCards = step === "cards";
    $("details").hidden = onCards;
    $("wrapped").hidden = !onCards;
    const [back, ink] = !onCards ? ["", ""] : ROOMS[theme] || [custom.bg, Themes.readable(custom.fg, custom.bg)];
    document.body.style.setProperty("--room", back);
    document.body.style.setProperty("--room-ink", ink);
    document.body.classList.toggle("on-cards", onCards);
    scrollTo(0, 0);
    if (!onCards) { exampleOnly = false; return; }
    index = 0;
    refresh();
    show(true);
  }

  history.replaceState(null, "");
  addEventListener("popstate", (e) => {
    for (const d of [dialog, themeDialog]) if (d.open) d.close();
    showStep(e.state?.step === "cards" && theme ? "cards" : "details");
  });
  $("edit").onclick = () => history.back();
  $("change-theme").onclick = openThemes;
  for (const button of themeDialog.querySelectorAll("[data-close]")) button.onclick = () => themeDialog.close();
  $("theme-next").onclick = () => (picked === "custom" ? showMaker() : useTheme(picked));

  function missing(message, field) {
    $("missing").textContent = message;
    $("missing").hidden = !message;
    field?.focus();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    exampleOnly = false;
    refresh();
    if (isSample) missing("Add your LinkedIn files, or type at least one number.", $("files"));
    else if (!form.name.value.trim()) missing("Add your name, so it can go on your cards.", form.name);
    else { missing(""); openThemes(); }
  });
  $("example").onclick = () => {
    // Shows the made-up person even if some details are already filled in.
    exampleOnly = true;
    refresh();
    openThemes();
  };

  // ---------- Making a theme ----------

  function drawPreviews() {
    const mine = Themes.build(current(), "custom", custom);
    $("previews").replaceChildren(...mine.slice(0, 4).map((_, i) => picture(mine, i, 360)));
    const used = Themes.readable(custom.fg, custom.bg);
    $("colour-note").textContent = used === custom.fg ? ""
      : `That text colour is hard to read on this background, so your cards use ${used === "#ffffff" ? "white" : "black"}.`;
  }

  function customChanged() {
    try { localStorage.setItem("wrapped-theme", JSON.stringify(custom)); } catch { /* saving is blocked */ }
    drawPreviews();
    fontsFor("custom").then(drawPreviews);
  }

  function fillMaker() {
    for (const [name, value] of Object.entries(custom)) if (maker.elements[name]) maker.elements[name].value = value;
  }

  function showMaker() {
    $("pick").hidden = true;
    maker.hidden = false;
    fillMaker();
    drawPreviews();
    fontsFor("custom").then(drawPreviews);
    themeDialog.scrollTop = 0;
    maker.elements.title.focus();
  }

  const icon = (d, size) => `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
  const options = (id, name, entries) => {
    $(id).innerHTML = entries.map(([value, art]) => `<label><input type="radio" name="${name}" value="${value}">${art}</label>`).join("");
  };
  options("fonts", "font", Object.entries(Themes.FONTS).map(([k, [family, weight]]) => [k, `<span style="font:${weight} 17px '${family}',sans-serif">${k}</span>`]));
  options("patterns", "pattern", Themes.PATTERNS.map((k) => [k, k]));
  options("shapes", "shape", Object.entries(Themes.SHAPES).map(([k, d]) => [k, icon(d, 100) + k]));
  options("icons", "icon", Object.entries(Themes.ICONS).map(([k, d]) => [k, icon(d, 24) + k]));
  $("palettes").replaceChildren(...Themes.PALETTES.map(([bg, fg, hi], i) => {
    const button = Object.assign(document.createElement("button"), { type: "button" });
    button.setAttribute("aria-label", `Colour set ${i + 1}`);
    button.style.background = `linear-gradient(90deg, ${bg} 33%, ${fg} 33% 67%, ${hi} 67%)`;
    button.onclick = () => { Object.assign(custom, { bg, fg, hi }); fillMaker(); customChanged(); };
    return button;
  }));
  maker.addEventListener("input", (e) => { custom[e.target.name] = e.target.value; customChanged(); });
  maker.addEventListener("submit", (e) => { e.preventDefault(); useTheme("custom"); });
  $("maker-back").onclick = showThemes;
  $("surprise").onclick = () => {
    const any = (list) => list[Math.floor(Math.random() * list.length)];
    const [bg, fg, hi] = any(Themes.PALETTES);
    custom = { title: custom.title, font: any(Object.keys(Themes.FONTS)), bg, fg, hi, pattern: any(Themes.PATTERNS),
      shape: any(Object.keys(Themes.SHAPES)), icon: any(Object.keys(Themes.ICONS)) };
    fillMaker();
    customChanged();
  };

  // ---------- Files ----------

  let sources = [];   // each file or dropped folder that was added: { name, size, data }
  let filledName = ""; // the name taken from a file, if any

  function fillFromFiles() {
    // Clears what the files filled in earlier, so another year or a removed file leaves nothing behind.
    for (const n of NUMBERS) if (n in fromFiles && form[n].value === fromFiles[n].toLocaleString("en")) form[n].value = "";
    fromFiles = summarize(raw, +form.year.value);
    for (const n of NUMBERS) if (n in fromFiles) form[n].value = fromFiles[n].toLocaleString("en");
  }

  function status(message, bad) {
    const li = document.createElement("li");
    li.textContent = message;
    if (bad) li.className = "bad";
    $("status").append(li);
  }

  const NAMES = { impressions: "impressions", followers: "followers", connections: "connections", posts: "posts",
    comments: "comments", reactions: "reactions", invitations: "invitations", courses: "courses",
    follows: "followed companies", postStats: "post results", reach: "people reached", audience: "audience", profile: "your name" };

  const found = (data) => Object.keys(data).map((k) => NAMES[k]).join(", ");

  function showSources() {
    $("added").replaceChildren(...sources.map((source) => {
      const li = document.createElement("li"), text = document.createElement("div");
      const name = document.createElement("b"), detail = document.createElement("span");
      name.textContent = source.name;
      detail.textContent = `Found ${found(source.data)}`;
      text.append(name, detail);
      const remove = Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: "Remove" });
      remove.setAttribute("aria-label", `Remove ${source.name}`);
      remove.onclick = () => {
        sources = sources.filter((s) => s !== source);
        $("status").replaceChildren();
        useSources();
        $("files").focus();
      };
      li.append(text, remove);
      return li;
    }));
    $("pick-text").textContent = sources.length ? "Add more files" : "Choose files";
  }

  // Works everything out again from the files that are still in the list.
  function useSources() {
    raw = {};
    for (const source of sources) merge(raw, source.data);
    const name = raw.profile?.[0]?.["first name"] || "";
    if (!form.name.value || form.name.value === filledName) form.name.value = filledName = name;
    fillFromFiles();
    showSources();
    index = 0;
    exampleOnly = false;
    missing("");
    refresh();
    if (!sources.length) return;
    if (raw.invitations && !raw.connections) {
      status("Your ZIP is the first part of your LinkedIn data. Connections, posts and comments come in a second download, which LinkedIn emails you if you asked for the larger archive.");
    }
    if (isSample) status(`Nothing in these files is from ${form.year.value}. Try another year.`, true);
  }

  // Takes a list of { name, files }: one for each file, or one for a whole folder.
  async function addFiles(added) {
    if (!added.length) return;
    $("status").replaceChildren();
    for (const { name, files } of added) {
      const { data, errors } = await readFiles(files);
      for (const error of errors) status(error, true);
      if (Object.keys(data).length) {
        const size = files.reduce((sum, f) => sum + f.size, 0);
        // Adding the same file again replaces it.
        sources = [...sources.filter((s) => s.name !== name || s.size !== size), { name, size, data }];
      } else if (!errors.length) {
        status(`I couldn't find anything I can use in ${name}. Add the LinkedIn ZIP or the analytics Excel file.`, true);
      }
    }
    useSources();
  }

  const single = (file) => ({ name: file.name, files: [file] });

  // Browsers hand over a dropped folder as an entry that has to be opened step by step.
  async function filesIn(entry) {
    if (entry.isFile) return [await new Promise((ok, no) => entry.file(ok, no))];
    const reader = entry.createReader(), found = [];
    for (;;) {
      const batch = await new Promise((ok, no) => reader.readEntries(ok, no));
      if (!batch.length) break;
      for (const child of batch) found.push(...await filesIn(child));
    }
    return found;
  }

  const unreadable = () => status("I couldn't open that. Please try again.", true);
  $("files").onchange = (e) => { addFiles([...e.target.files].map(single)).catch(unreadable); e.target.value = ""; };
  const drop = $("drop");
  // Dropping a file beside the box shouldn't make the browser leave the page.
  for (const type of ["dragover", "drop"]) document.addEventListener(type, (e) => e.preventDefault());
  drop.addEventListener("dragover", () => drop.classList.add("over"));
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", async (e) => {
    drop.classList.remove("over");
    const entries = [...e.dataTransfer.items].map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
    const plain = [...e.dataTransfer.files];
    try {
      await addFiles(entries.length ? await Promise.all(entries.map(async (entry) => ({ name: entry.name, files: await filesIn(entry) }))) : plain.map(single));
    } catch { unreadable(); }
  });

  form.addEventListener("input", (e) => {
    if (e.target.type === "file") return;
    if (e.target.name === "year") fillFromFiles();
    missing("");
    refresh();
  });

  refresh();
})();
