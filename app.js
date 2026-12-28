(function () {
  "use strict";

  const { readFiles, merge, summarize } = globalThis.WrappedData;
  const { build, draw } = globalThis.WrappedCards;
  const $ = (id) => document.getElementById(id);
  const form = $("form"), canvas = $("card");
  const NUMBERS = ["impressions", "followers", "views", "connections", "posts", "comments", "reactions"];
  // Only known from files, so they have no box to type in.
  const FROM_FILES = ["invitesSent", "invitesReceived", "courses", "courseTitles", "follows"];

  const SAMPLE = {
    name: "Asha", impressions: 48210, followers: 312, views: 1284, viewsPeriod: "90",
    connections: 186, posts: 21, comments: 94, reactions: 407,
    impressionsByMonth: [1900, 2400, 3100, 2800, 4200, 3600, 2100, 3900, 5200, 9800, 6100, 3110],
    connectionsByMonth: [9, 12, 21, 11, 14, 8, 6, 13, 19, 41, 22, 10],
    companies: [{ label: "Northwind", count: 14 }, { label: "Contoso", count: 9 }, { label: "Fabrikam", count: 7 },
      { label: "Tailspin Toys", count: 4 }, { label: "Litware", count: 3 }],
  };

  // ---------- State ----------

  const raw = {};        // rows read from the user's files
  let fromFiles = {};    // yearly totals worked out from those rows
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
    isSample = ![...NUMBERS, "invitesSent", "invitesReceived", "courses", "follows"].some((n) => d[n]);
    return isSample ? { ...SAMPLE, year: d.year, name: d.name || SAMPLE.name } : d;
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
    $("note").className = "hint";
    $("note").textContent = isSample ? "This is an example. Add a number to see your own." : "";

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
    cards = build(current());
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
    if (e.target.closest("input, select, textarea")) return;
    if (e.key === "ArrowLeft") go(-1);
    if (e.key === "ArrowRight") go(1);
  });

  // ---------- Saving and sharing ----------

  const imageName = () => `linkedin-wrapped-${form.year.value}-${index + 1}.png`;

  function cardImage() {
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    draw(out, cards[index], 1, footer());
    return new Promise((resolve, reject) =>
      out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't make the image."))), "image/png"));
  }

  async function download() {
    const name = imageName();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await cardImage());
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // LinkedIn doesn't let a web page post for someone without a login and a server, so the
  // user always presses Post themselves.
  function tell(message) {
    $("note").className = "message";
    $("note").textContent = message;
  }

  async function share() {
    if (isSample) {
      tell("These are example cards. Type at least one of your own numbers, then share.");
      form.impressions.focus();
      return;
    }
    const text = `My ${form.year.value} on LinkedIn, wrapped. #LinkedInWrapped`;

    // Phones and tablets: pass the image to the LinkedIn app through the share menu.
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare) {
      const file = new File([await cardImage()], imageName(), { type: "image/png" });
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text });
          return;
        } catch (error) {
          if (error.name === "AbortError") return; // closed the share menu
        }
      }
    }

    // Computers: copy the image and open a new post. If copying is blocked, download it instead.
    let next = "Image copied. Click in your LinkedIn post and paste it (Ctrl+V, or Cmd+V on a Mac), then press Post.";
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": cardImage() })]);
    } catch {
      await download();
      next = "Image downloaded. Add it to your LinkedIn post, then press Post.";
    }
    const url = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`;
    const opened = window.open(url, "_blank");
    if (opened) opened.opener = null;
    tell(next + " ");
    if (!opened) {
      const link = Object.assign(document.createElement("a"), { href: url, target: "_blank", rel: "noopener", textContent: "Open LinkedIn" });
      $("note").append(link);
    }
  }

  const failed = () => { tell("That didn't work. Please try again."); };
  $("save").onclick = () => download().catch(failed);
  $("share").onclick = () => share().catch(failed);

  // ---------- Files ----------

  function fillFromFiles() {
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
    follows: "followed companies", profile: "your name" };

  async function addFiles(files) {
    $("status").replaceChildren();
    if (!files.length) return;
    const { data, errors } = await readFiles(files);
    const kinds = Object.keys(data);
    merge(raw, data);
    for (const error of errors) status(error, true);
    if (!kinds.length) {
      status("I couldn't find anything I can use here. Add the LinkedIn ZIP, its unzipped folder, or the analytics Excel file.", true);
      return;
    }
    status(`Found ${kinds.map((k) => NAMES[k]).join(", ")}.`);
    if (data.invitations && !raw.connections) {
      status("This is the first part of your LinkedIn data. Connections, posts and comments come in a second download, which LinkedIn emails you if you asked for the larger archive.");
    }
    if (!form.name.value && raw.profile?.[0]) form.name.value = raw.profile[0]["first name"];
    fillFromFiles();
    index = 0;
    refresh();
    if (isSample) status(`Nothing in these files is from ${form.year.value}. Try another year.`, true);
  }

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
  for (const id of ["files", "folder"]) {
    $(id).onchange = (e) => { addFiles([...e.target.files]).catch(unreadable); e.target.value = ""; };
  }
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
      await addFiles(entries.length ? (await Promise.all(entries.map(filesIn))).flat() : plain);
    } catch { unreadable(); }
  });

  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", (e) => {
    if (e.target.type === "file") return;
    if (e.target.name === "year") fillFromFiles();
    refresh();
  });

  refresh();
})();
