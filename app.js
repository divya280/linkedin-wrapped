(function () {
  "use strict";

  const { readFiles, merge, summarize, parseCount } = globalThis.WrappedData;
  const { W, H, build, draw } = globalThis.WrappedCards;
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
  let theme = "", custom = Themes.clean(null);
  try { // the theme someone made last time
    const saved = JSON.parse(localStorage.getItem("wrapped-theme"));
    if (saved) custom = Themes.clean(saved);
  } catch { /* nothing saved, or saving is blocked */ }
  let exampleOnly = false; // "See an example" was pressed
  let cards = [], index = 0, frame = 0, isSample = true;

  const thisYear = new Date().getFullYear();
  // In January people are still wrapping up the year that just ended.
  const defaultYear = new Date().getMonth() === 0 ? thisYear - 1 : thisYear;
  for (let y = thisYear; y > thisYear - 10; y--) form.year.add(new Option(y, y, y === defaultYear, y === defaultYear));

  const numberIn = (name) => parseCount(form[name].value) || 0;
  const nameIn = () => Themes.noNumbers(form.name.value, +form.year.value).trim(); // a name can't add a number either

  function current() {
    const d = { name: nameIn(), year: +form.year.value, viewsPeriod: form.viewsPeriod.value };
    for (const n of NUMBERS) d[n] = numberIn(n);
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

  // ---------- Captions ----------
  // People can reword a card's caption in any theme. The numbers always come from their data.

  let captions = {}; // for each built-in theme: { card: words }. A custom theme keeps its own.
  try {
    const saved = JSON.parse(localStorage.getItem("wrapped-captions"));
    for (const name of Object.keys(Themes.NAMES)) {
      const pairs = Object.entries(saved?.[name] || {}).filter(([, words]) => typeof words === "string");
      captions[name] = Object.fromEntries(pairs.map(([key, words]) => [key, words.slice(0, 40)]));
    }
  } catch { captions = {}; }
  // Captions tried out on the example cards, which never reach someone's own cards.
  let exampleCaptions = {};

  function withTrial(look, words) {
    if (!isSample || !exampleCaptions.custom) return look;
    const { cover = look.title, ...rest } = words(exampleCaptions.custom);
    return { ...look, title: cover, words: { ...look.words, ...rest } };
  }

  function cardsFor(name, look = custom) {
    const d = current(), words = (all) => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, Themes.noNumbers(v, d.year)]));
    if (name === "custom") return Themes.build(d, name, withTrial({ ...look, title: Themes.noNumbers(look.title, d.year), words: words(look.words) }, words));
    d.captions = words((isSample ? exampleCaptions : captions)[name] || {});
    return name === "classic" ? build(d) : Themes.build(d, name);
  }

  // ---------- Showing cards ----------

  const footer = () => `LinkedIn Wrapped ${form.year.value}${isSample ? "  |  Sample data" : ""}`;

  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches; // the person asked for less movement

  function show(animate) {
    cancelAnimationFrame(frame);
    const card = cards[index];
    canvas.setAttribute("aria-label", `Card ${index + 1} of ${cards.length}. ${isSample ? "Sample data. " : ""}${card.label}`);
    $("progress").innerHTML = cards.map((_, i) => `<i class="${i < index || (i === index && !playing) ? "on" : ""}"><b></b></i>`).join("");
    $("prev").disabled = index === 0;
    $("next").disabled = index === cards.length - 1;
    $("share").hidden = isSample; // example cards are only for looking at
    $("note").className = "";
    $("note").textContent = isSample ? "These are example cards. Press the back arrow to add your own." : "";

    const time = card.time ?? 900;
    // Theme cards move at half size, which draws much faster, and end at full size.
    const size = (part) => {
      if (canvas.width === W * part) return;
      canvas.width = W * part;
      canvas.height = H * part;
    };
    if (!animate || !time || calm()) { size(1); return draw(canvas, card, 1, footer()); }
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, Math.max(0, (now - start) / time));
      size(card.paint && p < 1 ? 0.5 : 1);
      draw(canvas, card, card.paint ? p : 1 - (1 - p) ** 3, footer());
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    size(card.paint ? 0.5 : 1);
    draw(canvas, card, 0, footer());
    frame = requestAnimationFrame(tick);
  }

  function refresh() {
    cards = cardsFor(theme || "classic");
    index = Math.min(index, cards.length - 1);
    show(false);
  }

  function go(step) {
    const to = index + step;
    if (to < 0 || to >= cards.length) return;
    closeCaption();
    turnPage(Math.sign(step));
    index = to;
    shown = 0;
    show(true);
  }

  // The old card slides away while the new one slides in.
  function turnPage(way) {
    for (const old of document.querySelectorAll(".leaving")) old.remove();
    if (calm()) return;
    const old = Object.assign(document.createElement("canvas"), { className: "leaving", width: 540, height: 960 });
    old.getContext("2d").drawImage(canvas, 0, 0, 540, 960);
    canvas.after(old);
    const timing = { duration: 240, easing: "cubic-bezier(.2,.7,.2,1)" };
    old.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${way * -60}%) scale(.92)`, opacity: 0 }], { ...timing, fill: "forwards" }).onfinish = () => old.remove();
    canvas.animate([{ transform: `translateX(${way * 60}%) scale(.92)`, opacity: 0 }, { transform: "none", opacity: 1 }], timing);
  }

  // ---------- Editing a caption ----------

  const captionForm = $("caption-form"), captionBox = $("caption");
  const savedCaption = () => (isSample && (theme !== "custom" || cards[index].key in (exampleCaptions.custom || {})) ? exampleCaptions[theme]?.[cards[index].key]
    : theme === "custom" ? (cards[index].key === "cover" ? custom.title : custom.words[cards[index].key]) : captions[theme]?.[cards[index].key]) || "";

  function setCaption(words) {
    const { key } = cards[index];
    if (isSample) {
      exampleCaptions[theme] = { ...exampleCaptions[theme], [key]: words };
      refresh();
      return;
    }
    if (theme !== "custom") captions[theme] = { ...captions[theme], [key]: words };
    else if (key === "cover") custom = { ...custom, title: words };
    else custom = { ...custom, words: { ...custom.words, [key]: words } };
    try {
      if (theme === "custom") localStorage.setItem("wrapped-theme", JSON.stringify(custom));
      else localStorage.setItem("wrapped-captions", JSON.stringify(captions));
    } catch { /* saving is blocked */ }
    refresh();
  }
  function closeCaption() {
    if (captionForm.hidden) return;
    captionForm.hidden = true;
    $("edit-caption").hidden = false;
    // Leaves out anything the card itself left out.
    const words = Themes.noNumbers(captionBox.value, +form.year.value).trim();
    if (words !== savedCaption()) setCaption(words);
  }
  $("edit-caption").onclick = () => {
    if (playing) stopPlaying();
    captionForm.hidden = false;
    $("edit-caption").hidden = true;
    captionBox.value = savedCaption();
    captionBox.placeholder = cards[index].usual || "Add a caption";
    $("caption-note").textContent = "Leave it empty to use the original.";
    captionBox.focus();
  };
  captionBox.oninput = () => {
    const words = captionBox.value;
    $("caption-note").textContent = Themes.noNumbers(words, +form.year.value) === words.replace(/\s{2,}/g, " ")
      ? "Leave it empty to use the original." : "Numbers can't be added to a caption, so they are left out.";
    setCaption(words);
  };
  captionForm.onsubmit = (e) => { e.preventDefault(); closeCaption(); $("edit-caption").focus(); };
  captionForm.onkeydown = (e) => { if (e.key === "Escape") { closeCaption(); $("edit-caption").focus(); } };

  // ---------- Playing by itself ----------

  let playing = false, shown = 0, last = 0; // shown: how long this card has been up, in milliseconds

  function setPlaying(on) {
    if (on) closeCaption();
    if (on && index === cards.length - 1) go(-index);
    playing = on;
    shown = 0;
    $("play").innerHTML = `<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${on ? "M8 5v14M16 5v14" : "M7 4l13 8-13 8z"}"/></svg></span>${on ? "Pause" : "Play"}`;
    if (!cards.length) return;
    show(on);
    if (on) { last = performance.now(); requestAnimationFrame(playOn); }
  }
  function playOn(now) {
    if (!playing) return;
    if ($("wrapped").hidden) return setPlaying(false);
    // Waits while a pop-up is open. A hidden tab gets no frames, so a long gap doesn't count.
    if (!dialog.open && !themeDialog.open) shown += now - last < 1000 ? now - last : 0;
    last = now;
    const stay = (cards[index].time ?? 900) + 1900;
    const bar = $("progress").children[index]?.firstChild;
    if (bar) bar.style.width = `${Math.min(100, (shown / stay) * 100)}%`;
    if (shown >= stay) {
      if (index === cards.length - 1) return stopPlaying();
      go(1);
    }
    requestAnimationFrame(playOn);
  }
  function stopPlaying() {
    playing = false;
    setPlaying(false);
  }
  $("play").onclick = () => setPlaying(!playing);

  $("prev").onclick = () => go(-1);
  $("next").onclick = () => go(1);
  let from = null, swiped = false;
  canvas.onpointerdown = (e) => { from = [e.clientX, e.clientY]; swiped = false; };
  canvas.onpointercancel = () => { from = null; };
  canvas.onpointerup = (e) => {
    if (!from) return;
    const x = e.clientX - from[0], y = e.clientY - from[1];
    from = null;
    if (Math.abs(x) < 40 || Math.abs(x) < Math.abs(y)) return;
    swiped = true;
    go(x < 0 ? 1 : -1);
  };
  canvas.onclick = (e) => {
    if (swiped) { swiped = false; return; } // the swipe already moved the card
    go(e.offsetX < canvas.clientWidth / 3 ? -1 : 1);
  };
  document.addEventListener("keydown", (e) => {
    if ($("wrapped").hidden || dialog.open || themeDialog.open || e.target.closest("input, select, textarea")) return;
    if (e.key === "ArrowLeft") go(-1);
    if (e.key === "ArrowRight") go(1);
  });

  // ---------- Saving ----------

  const fileName = (part) => `linkedin-wrapped-${form.year.value}${part}`;

  function cardImage(i, type = "image/png") {
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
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
    one.width = W;
    one.height = H;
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
      pages.push({ jpeg, width: W, height: H });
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
      tell("These are example cards. Press the back arrow and add your own, then share.");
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
    + "&family=Press+Start+2P&family=Space+Mono:wght@400;700&family=UnifrakturCook:wght@700&family=VT323"
    + "&family=Abril+Fatface&family=Archivo+Black&family=Bebas+Neue&family=Bungee&family=DM+Serif+Display"
    + "&family=Permanent+Marker&family=Shrikhand&family=Space+Grotesk:wght@400;700&display=swap";
  let sheet;

  // Gets a theme's fonts, for at most 4 seconds. Without them the cards use the device's own fonts.
  function fontsFor(name, look = custom) {
    if (name === "classic") return Promise.resolve();
    sheet ||= new Promise((done) => {
      const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: FONT_SHEET });
      link.onload = link.onerror = done;
      document.head.append(link);
    });
    const load = sheet.then(() => Promise.allSettled(Themes.faces(name, look).map((f) => document.fonts.load(f))));
    return Promise.race([load, new Promise((done) => setTimeout(done, 4000))]);
  }

  function picture(cardsOf, i, width) {
    const out = document.createElement("canvas");
    out.width = width;
    out.height = (width * 16) / 9;
    if (cardsOf[i].paint) cardsOf[i].paint(out.getContext("2d"), footer());
    else {
      const full = Object.assign(document.createElement("canvas"), { width: W, height: H });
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
      const paint = () => button.replaceChildren(picture(cardsFor(name), 0, 360), title);
      paint();
      fontsFor(name).then(paint);
      button.onclick = () => pick(name);
      return button;
    }));
    pick(picked);
  }

  function openThemes() {
    closeCaption();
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
    if (!onCards) closeCaption();
    $("details").hidden = onCards;
    $("wrapped").hidden = !onCards;
    const [back, ink] = !onCards ? ["", ""] : ROOMS[theme] || [custom.bg, Themes.readable(custom.fg, custom.bg)];
    document.body.style.setProperty("--room", back);
    document.body.style.setProperty("--room-ink", ink);
    document.body.classList.toggle("on-cards", onCards);
    scrollTo(0, 0);
    if (playing || !$("play").textContent) stopPlaying();
    if (!onCards) { exampleOnly = false; $("form").scrollIntoView(); return; }
    index = 0;
    refresh();
    show(true);
  }

  history.scrollRestoration = "manual"; // showStep decides where the page starts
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
    const unclear = NUMBERS.find((n) => Number.isNaN(parseCount(form[n].value)));
    if (unclear) {
      $("typed").open = true;
      missing(`I can't read "${form[unclear].value.trim()}" as a number. Type it like 12500 or 12.5k.`, form[unclear]);
    } else if (isSample) missing("Add your LinkedIn files, or type at least one number.", $("files"));
    else if (!nameIn()) missing("Add your name, so it can go on your cards.", form.name);
    else { missing(""); openThemes(); }
  });
  $("example").onclick = () => {
    // Shows the made-up person even if some details are already filled in.
    exampleOnly = true;
    refresh();
    openThemes();
  };

  $("begin").onclick = () => {
    $("make").focus({ preventScroll: true });
    $("form").scrollIntoView({ behavior: calm() ? "auto" : "smooth" });
  };
  // Pressing a card in the opening shows the example in that theme.
  for (const button of $("fan").children) button.onclick = () => {
    exampleOnly = true;
    refresh();
    useTheme(button.dataset.theme);
  };

  // A year of squares: 53 weeks of 7 days, with a word picked out in the bright ones.
  {
    const LETTERS = { W: "10001 10001 10101 11011 10001", R: "11110 10001 11110 10010 10001", A: "01110 10001 11111 10001 10001",
      P: "11110 10001 11110 10000 10000", E: "11111 10000 11110 10000 11111", D: "11110 10001 10001 10001 11110" };
    const word = [..."WRAPPED"].map((l) => LETTERS[l].split(" "));
    let n = 11;
    const chance = () => (n = (n * 16807) % 2147483647) / 2147483647; // the same squares every time
    const weeks = Array.from({ length: 53 }, (_, week) => {
      const days = Array.from({ length: 7 }, (_, day) => {
        const x = week - 6, lit = x >= 0 && word[Math.floor(x / 6)]?.[day - 1]?.[x % 6] === "1", r = chance();
        const level = lit ? (r < 0.3 ? 3 : 4) : r < 0.78 ? 0 : r < 0.95 ? 1 : 2;
        return `<rect class="l${level}" x="${week * 14}" y="${day * 14}" width="11" height="11" rx="2"/>`;
      });
      return `<g style="--week:${week}">${days.join("")}</g>`;
    });
    $("year").innerHTML = `<svg viewBox="0 0 739 95">${weeks.join("")}</svg>`;
  }

  // ---------- Making a theme ----------

  let seen = 0, drawing = 0, began = -1e9; // the card in the big preview, the next drawing, and when the card last came in

  // Draws at most once per frame, so dragging a slider or a colour stays smooth.
  function drawPreviews() {
    cancelAnimationFrame(drawing);
    drawing = requestAnimationFrame(() => {
      if (maker.hidden) return;
      const mine = cardsFor("custom"), big = $("see");
      seen = Math.min(seen, mine.length - 1);
      const move = () => {
        const { time } = mine[seen], p = !time || calm() ? 1 : Math.min(1, (performance.now() - began) / time);
        mine[seen].paint(big.getContext("2d"), footer(), p);
        if (p < 1) drawing = requestAnimationFrame(move);
      };
      move();
      big.setAttribute("aria-label", `Preview of card ${seen + 1} of ${mine.length}. ${mine[seen].label}`);
      $("see-prev").disabled = seen === 0;
      $("see-next").disabled = seen === mine.length - 1;
      const strip = $("previews");
      if (strip.children.length !== mine.length) {
        strip.replaceChildren(...mine.map((_, i) => {
          const button = Object.assign(document.createElement("button"), { type: "button" });
          button.setAttribute("aria-label", `Preview card ${i + 1}`);
          button.onclick = () => look(i);
          return button;
        }));
      }
      mine.forEach((_, i) => {
        strip.children[i].replaceChildren(picture(mine, i, 92));
        strip.children[i].setAttribute("aria-pressed", String(i === seen));
      });
    });
  }

  function look(i) {
    seen = i;
    began = performance.now();
    drawPreviews();
    const button = $("previews").children[i], strip = $("previews");
    if (button) strip.scrollLeft = button.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + 23;
  }
  $("see-prev").onclick = () => look(seen - 1);
  $("see-next").onclick = () => look(seen + 1);

  function customChanged() {
    try { localStorage.setItem("wrapped-theme", JSON.stringify(custom)); } catch { /* saving is blocked */ }
    showSettings();
    drawPreviews();
    fontsFor("custom").then(drawPreviews);
  }

  // Shows the settings that go with the current choices, and warns about text that is hard to read.
  function showSettings() {
    $("fade-set").hidden = custom.back !== "Fade";
    $("photo-set").hidden = custom.back !== "Photo";
    $("pace-set").hidden = $("replay").hidden = custom.motion === "None";
    $("pattern-set").hidden = custom.pattern === "Plain";
    $("undo").disabled = !past.length;
    const used = Themes.readable(custom.fg, custom.back === "Fade" ? [custom.bg, custom.bg2] : custom.bg);
    $("colour-note").textContent = used === custom.fg ? ""
      : `That text colour is hard to read on this background, so your cards use ${used === "#ffffff" ? "white" : "black"}.`;
  }

  function fillMaker() {
    for (const [name, value] of Object.entries(custom)) if (maker.elements[name]) maker.elements[name].value = value;
    for (const key of Object.keys(Themes.WORDS)) maker.elements["word-" + key].value = custom.words[key] || "";
  }

  // Earlier versions of the theme. Dragging one control counts as one change.
  const past = [];
  let lastControl = "", lastTime = 0;
  function remember(control) {
    const now = Date.now(), same = control && control === lastControl && now - lastTime < 1000;
    lastControl = control;
    lastTime = now;
    if (same) return;
    past.push(custom);
    if (past.length > 50) past.shift();
  }
  function change(values, control) {
    remember(control);
    custom = { ...custom, ...values };
    delete exampleCaptions.custom; // what is chosen in the theme maker comes first
    if (!control) fillMaker();
    if (!control || control === "motion" || control === "pace") began = performance.now();
    customChanged();
  }
  $("undo").onclick = () => {
    custom = past.pop() || custom;
    lastControl = "";
    fillMaker();
    customChanged();
  };

  function showMaker() {
    $("pick").hidden = true;
    maker.hidden = false;
    seen = 0;
    fillMaker();
    showSettings();
    drawPreviews();
    fontsFor("custom").then(drawPreviews);
    openTab("Looks");
    themeDialog.scrollTop = 0;
    $("tabs").firstChild.focus();
  }

  // ---------- Tabs ----------

  const sections = [...maker.querySelectorAll("[data-tab]")];
  $("tabs").replaceChildren(...sections.map((section) => {
    const name = section.dataset.tab, button = Object.assign(document.createElement("button"), { type: "button", textContent: name, id: "tab-" + name });
    section.id = "panel-" + name;
    section.setAttribute("role", "tabpanel");
    section.setAttribute("aria-labelledby", button.id);
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", section.id);
    button.onclick = () => openTab(name);
    return button;
  }));
  function openTab(name) {
    sections.forEach((section, i) => {
      const on = section.dataset.tab === name, button = $("tabs").children[i];
      section.hidden = !on;
      button.setAttribute("aria-selected", String(on));
      button.tabIndex = on ? 0 : -1;
    });
    if (name === "Looks") drawLooks();
  }
  $("tabs").onkeydown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    const all = [...$("tabs").children], next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length];
    next.click();
    next.focus();
  };

  function drawLooks() {
    $("looks").replaceChildren(...Object.entries(Themes.LOOKS).map(([name, values]) => {
      const button = Object.assign(document.createElement("button"), { type: "button" });
      const { title, words, emoji } = custom, whole = { ...Themes.START, ...values, title, words, emoji };
      const paint = () => button.replaceChildren(picture(cardsFor("custom", whole), 0, 240), name);
      paint();
      fontsFor("custom", whole).then(paint);
      button.onclick = () => change({ ...whole, title: custom.title, words: custom.words });
      return button;
    }));
  }

  // ---------- Controls ----------

  const icon = (d, size) => `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
  const options = (id, name, entries) => {
    $(id).innerHTML = entries.map(([value, art]) => `<label><input type="radio" name="${name}" value="${value}">${art}</label>`).join("");
  };
  const inFont = ([k, [family, weight]]) => [k, `<span style="font:${weight} 17px '${family}',sans-serif">${k}</span>`];
  // Little drawings of each arrangement.
  const ARRANGE = { Badge: ["Centred", "M50 8a22 22 0 1 0 .1 0ZM20 64H80V74H20ZM32 82H68V89H32Z"], Poster: ["Big and bold", "M8 10H66V38H8ZM8 46H50V54H8ZM76 60a18 18 0 1 0 .1 0Z"],
    Panel: ["Panel", "M22 6H78V13H22ZM16 22H84V84H16ZM32 45V60H68V45Z"] };
  options("fonts", "font", Object.entries(Themes.FONTS).map(inFont));
  options("smalls", "small", [["Same", "Same as titles"], ...Object.entries(Themes.FONTS).map(inFont)]);
  options("patterns", "pattern", Themes.PATTERNS.map((k) => [k, k === "Plain" ? "None" : k]));
  options("shapes", "shape", Object.entries(Themes.SHAPES).map(([k, d]) => [k, (d && icon(d, 100)) + k]));
  options("icons", "icon", Object.entries(Themes.ICONS).map(([k, d]) => [k, (d && icon(d, 24)) + (k === "Emoji" ? "My emoji" : k)]));
  options("layouts", "layout", Themes.LAYOUTS.map((k) => [k, icon(ARRANGE[k][1], 100) + ARRANGE[k][0]]));
  options("frames", "frame", Themes.FRAMES.map((k) => [k, k]));
  options("backs", "back", Themes.BACKS.map((k) => [k, { Plain: "One colour", Fade: "Fade", Photo: "My photo" }[k]]));
  options("ways", "way", Themes.WAYS.map((k) => [k, k]));
  options("changes", "change", Themes.CHANGES.map((k) => [k, { Same: "Keep the same", Swap: "Swap background and highlight", Rainbow: "New colours on every card" }[k]]));
  options("motions", "motion", Themes.MOTIONS.map((k) => [k, { Rise: "Float up", Slide: "Slide in", None: "Keep still" }[k] || k]));
  options("paces", "pace", Object.keys(Themes.PACES).map((k) => [k, k]));
  $("replay").onclick = () => look(seen);
  $("words").replaceChildren(...Object.entries(Themes.WORDS).map(([key, usual]) => {
    const label = document.createElement("label");
    label.append(usual, Object.assign(document.createElement("input"), { name: "word-" + key, maxLength: 40, placeholder: usual }));
    return label;
  }));
  $("palettes").replaceChildren(...Themes.PALETTES.map(([bg, fg, hi], i) => {
    const button = Object.assign(document.createElement("button"), { type: "button" });
    button.setAttribute("aria-label", `Colour set ${i + 1}`);
    button.style.background = `linear-gradient(90deg, ${bg} 33%, ${fg} 33% 67%, ${hi} 67%)`;
    button.onclick = () => change({ bg, fg, hi, bg2: Themes.turn(bg, 40) });
    return button;
  }));
  maker.addEventListener("input", (e) => {
    const { name, value, type } = e.target;
    if (!name) return;
    if (name.startsWith("word-")) change({ words: { ...custom.words, [name.slice(5)]: value } }, name);
    else if (name === "emoji") {
      const first = globalThis.Intl?.Segmenter ? [...new Intl.Segmenter().segment(value.replace(/\p{N}/gu, "").trim())].at(-1)?.segment : value.replace(/\p{N}/gu, "").trim();
      change({ emoji: first || "", icon: "Emoji" }, name);
      maker.elements.icon.value = "Emoji";
      e.target.value = first || "";
    } else change({ [name]: type === "range" ? +value : value }, name);
  });
  maker.addEventListener("submit", (e) => { e.preventDefault(); useTheme("custom"); });
  $("maker-back").onclick = showThemes;
  $("surprise").onclick = () => {
    const any = (list) => list[Math.floor(Math.random() * list.length)], keys = (o) => Object.keys(o).filter((k) => k !== "Emoji");
    const [bg, fg, hi] = any(Themes.PALETTES);
    change({ font: any(keys(Themes.FONTS)), small: any(["Same", "Clean", "Modern"]), bg, fg, hi, bg2: Themes.turn(bg, 40), back: any(["Plain", "Fade"]), way: any(Themes.WAYS),
      pattern: any(Themes.PATTERNS), strength: any([30, 50, 70]), scale: any([100, 100, 180]), shape: any(keys(Themes.SHAPES)), icon: any(keys(Themes.ICONS)),
      layout: any(Themes.LAYOUTS), frame: any(["None", "None", ...Themes.FRAMES]), change: any(Themes.CHANGES), motion: any(Themes.MOTIONS.filter((m) => m !== "None")) });
  };

  // ---------- Background photo ----------

  function showPhoto(image) {
    globalThis.WrappedSvg.setPhoto(image);
    $("photo-text").textContent = image ? "Change photo" : "Choose a photo";
    $("photo-clear").hidden = !image;
  }
  showPhoto(null);
  $("photo").onchange = async () => {
    const file = $("photo").files[0];
    $("photo").value = "";
    if (!file) return;
    try {
      const full = await createImageBitmap(file);
      // Big enough to fill a card, and small enough to remember.
      const s = Math.min(1, Math.max(1080 / full.width, 1920 / full.height));
      const small = Object.assign(document.createElement("canvas"), { width: Math.round(full.width * s), height: Math.round(full.height * s) });
      small.getContext("2d").drawImage(full, 0, 0, small.width, small.height);
      showPhoto(small);
      $("photo-note").textContent = "Your photo stays on this device.";
      try { localStorage.setItem("wrapped-photo", small.toDataURL("image/jpeg", 0.8)); }
      catch { try { localStorage.removeItem("wrapped-photo"); } catch { /* saving is blocked */ } }
      drawPreviews();
    } catch { $("photo-note").textContent = "That picture couldn't be opened. Try a JPG or PNG."; }
  };
  $("photo-clear").onclick = () => {
    showPhoto(null);
    try { localStorage.removeItem("wrapped-photo"); } catch { /* saving is blocked */ }
    drawPreviews();
    $("photo").focus();
  };
  try { // the photo someone used last time
    const saved = localStorage.getItem("wrapped-photo");
    if (saved?.startsWith("data:image/")) {
      const image = new Image();
      image.onload = () => { showPhoto(image); drawPreviews(); if (theme === "custom") refresh(); };
      image.src = saved;
    }
  } catch { /* saving is blocked */ }

  // ---------- Files ----------

  let sources = [];   // each file or dropped folder that was added: { name, size, data }
  let filledName = ""; // the name taken from a file, if any

  function fillFromFiles() {
    // Clears what the files filled in earlier, so another year or a removed file leaves nothing behind.
    for (const n of NUMBERS) if (n in fromFiles && form[n].value === fromFiles[n].toLocaleString("en")) form[n].value = "";
    fromFiles = summarize(raw, +form.year.value);
    for (const n of NUMBERS) if (n in fromFiles) form[n].value = fromFiles[n].toLocaleString("en");
    for (const n of NUMBERS) form[n].readOnly = n in fromFiles; // what the files say can't be changed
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
    const digits = e.target.name === "name" && Themes.noNumbers(e.target.value, +form.year.value) !== e.target.value.replace(/\s{2,}/g, " ");
    missing(digits ? "Numbers can't go in your name, so your cards leave them out." : "");
    refresh();
  });

  refresh();
})();
