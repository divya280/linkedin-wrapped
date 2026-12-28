// Draws the cards. The same drawing is used on screen and for the downloaded image.
(function () {
  "use strict";

  const W = 1080, H = 1920, M = 90;
  const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';
  const INK = "#10243e", CREAM = "#fbf4e4", TOMATO = "#ee6a4a", BUTTER = "#f6d066", MINT = "#b9e0cd", BLUE = "#2450c8";
  const MONTHS = globalThis.WrappedData.MONTHS;

  const fmt = (n) => Math.round(n).toLocaleString("en");
  const plural = (n, one, many) => (n === 1 ? one : many);

  // ---------- Text helpers ----------

  function text(ctx, value, x, y, size, { weight = 800, width = W - 2 * M, align = "left", like = value } = {}) {
    // "like" sets the size from the final text, so counting numbers don't jump about.
    let s = size;
    const set = () => { ctx.font = `${weight} ${s}px ${FONT}`; };
    set();
    while (s > size * (value === like && /[a-z]/i.test(value) ? 0.6 : 0.4) && ctx.measureText(like).width > width) { s -= 2; set(); }
    let shown = value;
    while (shown.length > 1 && ctx.measureText(shown).width > width) shown = shown.slice(0, -2).trimEnd() + "…";
    ctx.textAlign = align;
    ctx.fillText(shown, x, y);
    return s;
  }

  function wrapped(ctx, value, x, y, size, { weight = 800, lead = 1.12, width = W - 2 * M } = {}) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = "left";
    let line = "";
    for (const word of value.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) {
        ctx.fillText(line, x, y);
        y += size * lead;
        line = word;
      } else line = next;
    }
    ctx.fillText(line, x, y);
    return y + size * lead;
  }

  function monthBars(ctx, months, t, base, height, highlight) {
    const max = Math.max(...months, 1), step = (W - 2 * M) / 12;
    const peak = months.indexOf(Math.max(...months));
    months.forEach((v, i) => {
      const h = Math.max(6, (v / max) * height * t);
      ctx.globalAlpha = i === peak ? 1 : 0.4;
      ctx.fillStyle = i === peak ? highlight : ctx.strokeStyle;
      ctx.fillRect(M + i * step, base - h, step - 14, h);
      ctx.globalAlpha = 1;
      ctx.fillStyle = ctx.strokeStyle;
      text(ctx, MONTHS[i][0], M + i * step + (step - 14) / 2, base + 48, 32, { weight: 600, align: "center" });
    });
  }

  // ---------- Cards ----------
  // Each card: colours, a spoken description, and draw(ctx, t) where t runs 0 to 1.

  function build(d) {
    const cards = [];
    const add = (bg, fg, label, draw) => cards.push({ bg, fg, label, draw });
    const year = String(d.year);

    add(BLUE, CREAM, `${d.name ? d.name + "'s" : "Your"} ${year} on LinkedIn.`, (ctx, t) => {
      ctx.font = `900 640px ${FONT}`;
      ctx.textAlign = "center";
      ctx.globalAlpha = 0.2 + 0.8 * t;
      ctx.fillStyle = BUTTER;
      ctx.fillText(year.slice(0, 2), W / 2, 760 - (1 - t) * 60);
      ctx.fillStyle = TOMATO;
      ctx.fillText(year.slice(2), W / 2, 1290 + (1 - t) * 60);
      ctx.globalAlpha = 1;
      ctx.fillStyle = CREAM;
      text(ctx, d.name || "My year", M, 1540, 110);
      text(ctx, "on LinkedIn", M, 1660, 110, { weight: 300 });
    });

    if (d.impressions) {
      add(TOMATO, INK, `Your posts were seen ${fmt(d.impressions)} ${plural(d.impressions, "time", "times")}.`, (ctx, t) => {
        wrapped(ctx, "Your posts were seen", M, 330, 88, { weight: 400 });
        text(ctx, fmt(d.impressions * t), M, 660, 300, { weight: 900, like: fmt(d.impressions) });
        text(ctx, plural(d.impressions, "time", "times"), M, 780, 88, { weight: 400 });
        if (d.impressionsByMonth) {
          const best = MONTHS[d.impressionsByMonth.indexOf(Math.max(...d.impressionsByMonth))];
          text(ctx, `${best} was your biggest month`, M, 1010, 52, { weight: 600 });
          monthBars(ctx, d.impressionsByMonth, t, 1620, 520, CREAM);
        } else {
          for (let i = 6; i > 0; i--) {
            ctx.beginPath();
            ctx.arc(W / 2, 1330, i * 58 * t, 0, Math.PI * 2);
            ctx.fillStyle = i % 2 ? INK : CREAM;
            ctx.fill();
          }
        }
      });
    }

    if (d.views) {
      const when = d.viewsPeriod === "90" ? "in the last 90 days" : `in ${year}`;
      add(MINT, INK, `${fmt(d.views)} ${plural(d.views, "profile view", "profile views")} ${when}.`, (ctx, t) => {
        // An eye that opens
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(W / 2, 640, 400, 400 * Math.max(0.02, t) * 0.6, 0, 0, Math.PI * 2);
        ctx.fillStyle = CREAM;
        ctx.fill();
        ctx.clip();
        ctx.beginPath(); ctx.arc(W / 2, 640, 190, 0, Math.PI * 2); ctx.fillStyle = BLUE; ctx.fill();
        ctx.beginPath(); ctx.arc(W / 2, 640, 90, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
        ctx.restore();
        ctx.fillStyle = INK;
        text(ctx, fmt(d.views * t), M, 1300, 300, { weight: 900, like: fmt(d.views) });
        text(ctx, plural(d.views, "profile view", "profile views"), M, 1430, 100);
        text(ctx, when, M, 1540, 72, { weight: 400 });
      });
    }

    if (d.connections) {
      const per = Math.ceil(d.connections / 900), dots = Math.ceil(d.connections / per);
      add(BUTTER, INK, `You met ${fmt(d.connections)} new ${plural(d.connections, "person", "people")}.`, (ctx, t) => {
        text(ctx, "You met", M, 330, 88, { weight: 400 });
        text(ctx, fmt(d.connections * t), M, 620, 290, { weight: 900, like: fmt(d.connections) });
        text(ctx, `new ${plural(d.connections, "person", "people")}`, M, 740, 88, { weight: 400 });
        const cols = Math.max(1, Math.ceil(Math.sqrt((dots * (W - 2 * M)) / 720)));
        const cell = Math.min(120, (W - 2 * M) / cols);
        const perRow = Math.floor((W - 2 * M) / cell + 0.001);
        for (let i = 0; i < Math.round(dots * t); i++) {
          ctx.beginPath();
          ctx.arc(M + (i % perRow) * cell + cell / 2, 850 + Math.floor(i / perRow) * cell + cell / 2, cell * 0.38, 0, Math.PI * 2);
          ctx.fillStyle = i % 7 === 3 ? TOMATO : INK;
          ctx.fill();
        }
        ctx.fillStyle = INK;
        text(ctx, per === 1 ? "Each dot is one person" : `Each dot is about ${per} people`, M, 1690, 44, { weight: 600 });
      });
    }

    if (d.connections && d.connectionsByMonth) {
      const peak = d.connectionsByMonth.indexOf(Math.max(...d.connectionsByMonth));
      const n = d.connectionsByMonth[peak];
      add(INK, CREAM, `${MONTHS[peak]} was your most social month, with ${fmt(n)} new ${plural(n, "connection", "connections")}.`, (ctx, t) => {
        text(ctx, "Your most social month", M, 330, 80, { weight: 400 });
        ctx.fillStyle = BUTTER;
        text(ctx, MONTHS[peak], M, 580, 230, { weight: 900 });
        ctx.fillStyle = CREAM;
        text(ctx, `${fmt(n)} new ${plural(n, "connection", "connections")}`, M, 710, 72, { weight: 600 });
        monthBars(ctx, d.connectionsByMonth, t, 1620, 740, BUTTER);
      });
    }

    if (d.companies?.length) {
      add(CREAM, INK, `The companies you met most people from: ${d.companies.map((c) => `${c.label}, ${c.count}`).join("; ")}.`, (ctx, t) => {
        wrapped(ctx, "You met the most people from", M, 330, 96, { weight: 400 });
        const max = d.companies[0].count;
        d.companies.forEach((c, i) => {
          const y = 700 + i * 200;
          ctx.fillStyle = INK;
          text(ctx, c.label, M, y, 68, { width: 760 });
          text(ctx, fmt(c.count), W - M, y, 68, { weight: 400, align: "right" });
          ctx.fillStyle = [TOMATO, BLUE, "#d9a520", "#4f9f7f", INK][i];
          ctx.fillRect(M, y + 28, (W - 2 * M) * (c.count / max) * t, 36);
        });
      });
    }

    if (d.invitesSent || d.invitesReceived) {
      const sent = d.invitesSent || 0, got = d.invitesReceived || 0;
      add(MINT, INK, `You sent ${fmt(sent)} ${plural(sent, "invitation", "invitations")} and received ${fmt(got)}.`, (ctx, t) => {
        const max = Math.max(sent, got);
        [["You reached out to", sent, BLUE, "ltr"], ["Reached out to you", got, TOMATO, "rtl"]].forEach(([label, n, colour, way], i) => {
          const y = 330 + i * 740;
          ctx.fillStyle = INK;
          text(ctx, label, M, y, 80, { weight: 400 });
          text(ctx, fmt(n * t), M, y + 270, 260, { weight: 900, like: fmt(n) });
          text(ctx, plural(n, "person", "people"), M, y + 370, 72, { weight: 600 });
          const w = (W - M) * (n / max) * t;
          ctx.fillStyle = colour;
          ctx.fillRect(way === "ltr" ? 0 : W - w, y + 430, w, 90);
        });
      });
    }

    if (d.courses) {
      add(INK, CREAM, `You watched ${fmt(d.courses)} ${plural(d.courses, "course", "courses")}. Most recent: ${d.courseTitles.join("; ")}.`, (ctx, t) => {
        text(ctx, "You kept learning", M, 330, 88, { weight: 400 });
        ctx.fillStyle = BUTTER;
        text(ctx, fmt(d.courses * t), M, 640, 300, { weight: 900, like: fmt(d.courses) });
        ctx.fillStyle = CREAM;
        text(ctx, `${plural(d.courses, "course", "courses")} watched`, M, 760, 88, { weight: 400 });
        text(ctx, "Most recent", M, 960, 44, { weight: 600 });
        ctx.globalAlpha = t;
        d.courseTitles.forEach((title, i) => {
          const y = 1010 + i * 170;
          ctx.fillStyle = [TOMATO, BUTTER, MINT, CREAM][i];
          ctx.fillRect(M, y, W - 2 * M, 146);
          ctx.fillStyle = INK;
          text(ctx, title, M + 36, y + 90, 50, { weight: 700, width: W - 2 * M - 72 });
        });
        ctx.globalAlpha = 1;
      });
    }

    const activity = [["posts", "post", "posts"], ["comments", "comment", "comments"], ["reactions", "reaction", "reactions"],
      ["follows", "company followed", "companies followed"]]
      .filter(([k]) => d[k]).slice(0, 3).map(([k, one, many]) => ({ n: d[k], word: plural(d[k], one, many) }));
    if (activity.length) {
      add(TOMATO, INK, `You showed up with ${activity.map((a) => `${fmt(a.n)} ${a.word}`).join(", ")}.`, (ctx, t) => {
        text(ctx, "You showed up with", M, 330, 88, { weight: 400 });
        activity.forEach((a, i) => {
          const y = 680 + i * 400;
          ctx.fillStyle = i % 2 ? CREAM : INK;
          text(ctx, fmt(a.n * t), M, y, 280, { weight: 900, like: fmt(a.n) });
          ctx.fillStyle = INK;
          text(ctx, a.word, M, y + 96, 80, { weight: 600 });
        });
      });
    }

    if (d.followers) {
      add(BLUE, CREAM, `${fmt(d.followers)} new ${plural(d.followers, "follower", "followers")} joined you.`, (ctx, t) => {
        // Steps climbing up
        for (let i = 0; i < 7; i++) {
          const h = (120 + i * 120) * t;
          ctx.fillStyle = i === 6 ? BUTTER : "#4a72de";
          ctx.fillRect((i * W) / 7, 1130 - h, W / 7 + 1, h);
        }
        ctx.fillStyle = CREAM;
        text(ctx, `+${fmt(d.followers * t)}`, M, 1440, 270, { weight: 900, like: `+${fmt(d.followers)}` });
        text(ctx, `new ${plural(d.followers, "follower", "followers")}`, M, 1570, 100, { weight: 400 });
      });
    }

    const facts = [
      ["impressions", "post views"], ["views", plural(d.views, "profile view", "profile views") + (d.viewsPeriod === "90" ? ", 90 days" : "")],
      ["connections", plural(d.connections, "new connection", "new connections")],
      ["followers", plural(d.followers, "new follower", "new followers")],
      ["posts", plural(d.posts, "post", "posts")], ["comments", plural(d.comments, "comment", "comments")],
      ["reactions", plural(d.reactions, "reaction", "reactions")],
      ["invitesSent", plural(d.invitesSent, "invitation sent", "invitations sent")], ["courses", plural(d.courses, "course watched", "courses watched")],
      ["follows", plural(d.follows, "company followed", "companies followed")],
    ].filter(([k]) => d[k]).slice(0, 5);
    if (facts.length) {
      add(CREAM, INK, `${year} in short: ${facts.map(([k, l]) => `${fmt(d[k])} ${l}`).join(", ")}.`, (ctx, t) => {
        ctx.fillStyle = BLUE;
        ctx.fillRect(0, 0, W, 520);
        ctx.fillStyle = CREAM;
        text(ctx, d.name || "My year", M, 290, 100);
        text(ctx, `${year} on LinkedIn`, M, 410, 80, { weight: 300 });
        ctx.globalAlpha = t;
        facts.forEach(([k, l], i) => {
          const y = 720 + i * 220;
          ctx.fillStyle = INK;
          text(ctx, fmt(d[k]), M, y, 140, { weight: 900 });
          text(ctx, l, M, y + 58, 48, { weight: 500 });
        });
        ctx.globalAlpha = 1;
      });
    }
    return cards;
  }

  function draw(canvas, card, t, footer) {
    const ctx = canvas.getContext("2d");
    ctx.globalAlpha = 1;
    ctx.fillStyle = card.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = ctx.strokeStyle = card.fg;
    card.draw(ctx, t);
    ctx.fillStyle = card.fg;
    text(ctx, footer, M, H - 80, 36, { weight: 600 });
  }

  globalThis.WrappedCards = { W, H, build, draw };
})();
