// Draws the cards. The same drawing is used on screen and for the downloaded image.
(function () {
  "use strict";

  const W = 1080, H = 1920, M = 90;
  const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';
  const INK = "#10243e", CREAM = "#fbf4e4", TOMATO = "#ee6a4a", BUTTER = "#f6d066", MINT = "#b9e0cd", BLUE = "#2450c8";
  const { MONTHS, periodText } = globalThis.WrappedData;

  const fmt = (n) => Math.round(n).toLocaleString("en");
  const day = (date) => `${date.d} ${MONTHS[date.m - 1]}`;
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
    // Only a card's caption can be changed, never a number. "usual" is the caption it has otherwise.
    const mine = (key) => (d.captions?.[key] || "").trim();
    const add = (key, usual, bg, fg, label, draw) =>
      cards.push({ key, usual, bg, fg, label: mine(key) ? `${mine(key)}. ${label}` : label, draw: (ctx, t) => draw(ctx, t, mine(key) || usual) });
    const year = String(d.year);
    // The dates to show when the analytics cover only part of the year.
    const seenIn = d.impressionsPeriod ? periodText(d.impressionsPeriod) : "";
    const joinedIn = d.followersPeriod ? periodText(d.followersPeriod) : "";
    const said = (dates) => (dates ? `, ${dates}` : "");

    add("cover", "on LinkedIn", BLUE, CREAM, `${d.name ? d.name + "'s" : "Your"} ${year} on LinkedIn.`, (ctx, t, caption) => {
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
      text(ctx, caption, M, 1660, 110, { weight: 300 });
    });

    if (d.impressions) {
      add("seen", "Your posts were seen", TOMATO, INK, `Your posts were seen ${fmt(d.impressions)} ${plural(d.impressions, "time", "times")}${said(seenIn)}.`, (ctx, t, caption) => {
        wrapped(ctx, caption, M, 330, 88, { weight: 400 });
        text(ctx, fmt(d.impressions * t), M, 660, 300, { weight: 900, like: fmt(d.impressions) });
        text(ctx, plural(d.impressions, "time", "times"), M, 780, 88, { weight: 400 });
        if (seenIn) text(ctx, seenIn, M, 870, 52, { weight: 600 });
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

    if (d.reach) {
      const p = d.reachPeriod;
      const when = p && `${day(p.from)} ${p.from.y} to ${day(p.to)} ${p.to.y}`;
      add("reach", "You reached", INK, CREAM, `You reached ${fmt(d.reach)} ${plural(d.reach, "person", "people")}${when ? `, ${when}` : ""}.`, (ctx, t, caption) => {
        // Ripples spreading from the footer line
        [[720, BLUE], [560, MINT], [400, BUTTER], [240, TOMATO], [90, CREAM]].forEach(([r, colour]) => {
          ctx.beginPath();
          ctx.arc(W / 2, 1740, r * t, Math.PI, 0);
          ctx.fillStyle = colour;
          ctx.fill();
        });
        ctx.fillStyle = CREAM;
        text(ctx, caption, M, 330, 88, { weight: 400 });
        text(ctx, fmt(d.reach * t), M, 640, 300, { weight: 900, like: fmt(d.reach) });
        text(ctx, plural(d.reach, "person", "people"), M, 760, 88, { weight: 400 });
        if (when) text(ctx, when, M, 860, 44, { weight: 600 });
      });
    }

    if (d.topPost) {
      const p = d.topPost;
      const extra = [["reactions", "reaction"], ["comments", "comment"]].filter(([k]) => p[k])
        .map(([many, one]) => ({ n: p[many], word: plural(p[many], one, many) }));
      const label = [`One post stood out: ${day(p.date)}, seen ${fmt(p.impressions)} ${plural(p.impressions, "time", "times")}`,
        ...(p.outside ? [`${p.outside}% from outside your network`] : []), ...extra.map((e) => `${fmt(e.n)} ${e.word}`)].join(", ");
      add("post", "One post stood out", BUTTER, INK, `${label}.`, (ctx, t, caption) => {
        text(ctx, caption, M, 330, 88, { weight: 400 });
        text(ctx, day(p.date), M, 440, 80);
        text(ctx, fmt(p.impressions * t), M, 750, 290, { weight: 900, like: fmt(p.impressions) });
        text(ctx, plural(p.impressions, "time seen", "times seen"), M, 860, 80, { weight: 400 });
        if (p.outside) {
          ctx.fillStyle = CREAM;
          ctx.fillRect(M, 990, W - 2 * M, 130);
          ctx.fillStyle = TOMATO;
          ctx.fillRect(M, 990, (W - 2 * M) * (p.outside / 100) * t, 130);
          ctx.fillStyle = INK;
          text(ctx, `${p.outside}% from outside your network`, M, 1195, 52, { weight: 600 });
        }
        extra.forEach((e, i) => {
          const x = M + i * 470;
          text(ctx, fmt(e.n * t), x, 1500, 190, { weight: 900, width: 420, like: fmt(e.n) });
          text(ctx, e.word, x, 1590, 64, { weight: 600, width: 420 });
        });
      });
    }

    if (d.engagements) {
      const best = d.bestDay;
      add("engage", "People responded", BLUE, CREAM, `Your posts got ${fmt(d.engagements)} ${plural(d.engagements, "engagement", "engagements")}${said(seenIn)}.${best ? ` Your best day was ${day(best.date)}, with ${fmt(best.impressions)} impressions.` : ""}`, (ctx, t, caption) => {
        text(ctx, caption, M, 330, 88, { weight: 400 });
        // A speech bubble that pops up from its tail
        ctx.save();
        ctx.translate(M + 150, 1150);
        ctx.scale(0.6 + 0.4 * t, 0.6 + 0.4 * t);
        ctx.translate(-M - 150, -1150);
        ctx.fillStyle = CREAM;
        ctx.beginPath();
        ctx.roundRect(M, 440, W - 2 * M, 560, 60);
        ctx.moveTo(M + 120, 990); ctx.lineTo(M + 300, 990); ctx.lineTo(M + 120, 1150);
        ctx.fill();
        ctx.fillStyle = INK;
        text(ctx, fmt(d.engagements * t), M + 60, 780, 290, { weight: 900, width: W - 2 * M - 120, like: fmt(d.engagements) });
        text(ctx, plural(d.engagements, "engagement", "engagements"), M + 60, 890, 80, { weight: 600 });
        if (seenIn) text(ctx, seenIn, M + 60, 960, 48, { weight: 600, width: W - 2 * M - 120 });
        ctx.restore();
        if (best) {
          ctx.fillStyle = CREAM;
          text(ctx, "Your best day", M, 1360, 72, { weight: 400 });
          ctx.fillStyle = BUTTER;
          text(ctx, day(best.date), M, 1510, 140, { weight: 900 });
          ctx.fillStyle = CREAM;
          text(ctx, `${fmt(best.impressions)} ${plural(best.impressions, "impression", "impressions")}`, M, 1620, 72, { weight: 600 });
        }
      });
    }

    if (d.views) {
      const when = d.viewsPeriod === "90" ? "in the last 90 days" : `in ${year}`;
      add("views", "", MINT, INK, `${fmt(d.views)} ${plural(d.views, "profile view", "profile views")} ${when}.`, (ctx, t, caption) => {
        if (caption) text(ctx, caption, M, 270, 88, { weight: 400 });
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
      add("connections", "You met", BUTTER, INK, `You met ${fmt(d.connections)} new ${plural(d.connections, "person", "people")}.`, (ctx, t, caption) => {
        text(ctx, caption, M, 330, 88, { weight: 400 });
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
      add("social", "Your most social month", INK, CREAM, `${MONTHS[peak]} was your most social month, with ${fmt(n)} new ${plural(n, "connection", "connections")}.`, (ctx, t, caption) => {
        text(ctx, caption, M, 330, 80, { weight: 400 });
        ctx.fillStyle = BUTTER;
        text(ctx, MONTHS[peak], M, 580, 230, { weight: 900 });
        ctx.fillStyle = CREAM;
        text(ctx, `${fmt(n)} new ${plural(n, "connection", "connections")}`, M, 710, 72, { weight: 600 });
        monthBars(ctx, d.connectionsByMonth, t, 1620, 740, BUTTER);
      });
    }

    if (d.companies?.length) {
      add("companies", "You met the most people from", CREAM, INK, `The companies you met most people from: ${d.companies.map((c) => `${c.label}, ${c.count}`).join("; ")}.`, (ctx, t, caption) => {
        wrapped(ctx, caption, M, 330, 96, { weight: 400 });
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
      add("invites", "", MINT, INK, `You sent ${fmt(sent)} ${plural(sent, "invitation", "invitations")} and received ${fmt(got)}.`, (ctx, t, caption) => {
        if (caption) text(ctx, caption, M, 190, 72);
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
      add("courses", "You kept learning", INK, CREAM, `You watched ${fmt(d.courses)} ${plural(d.courses, "course", "courses")}. Most recent: ${d.courseTitles.join("; ")}.`, (ctx, t, caption) => {
        text(ctx, caption, M, 330, 88, { weight: 400 });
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
      add("activity", "You showed up with", TOMATO, INK, `You showed up with ${activity.map((a) => `${fmt(a.n)} ${a.word}`).join(", ")}.`, (ctx, t, caption) => {
        text(ctx, caption, M, 330, 88, { weight: 400 });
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
      add("people", "", BLUE, CREAM, `${fmt(d.followers)} new ${plural(d.followers, "follower", "followers")} joined you${said(joinedIn)}.`, (ctx, t, caption) => {
        if (caption) text(ctx, caption, M, 220, 80, { weight: 400 });
        // Steps climbing up
        for (let i = 0; i < 7; i++) {
          const h = (120 + i * 120) * t;
          ctx.fillStyle = i === 6 ? BUTTER : "#4a72de";
          ctx.fillRect((i * W) / 7, 1130 - h, W / 7 + 1, h);
        }
        ctx.fillStyle = CREAM;
        text(ctx, `+${fmt(d.followers * t)}`, M, 1440, 270, { weight: 900, like: `+${fmt(d.followers)}` });
        text(ctx, `new ${plural(d.followers, "follower", "followers")}`, M, 1570, 100, { weight: 400 });
        if (joinedIn) text(ctx, joinedIn, M, 1660, 52, { weight: 600 });
      });
    }

    if (d.audience?.length) {
      const titles = { location: "Where most of them are", industry: "Their top industry", seniority: "Their most common level" };
      add("audience", "Who follows you", BUTTER, INK, `Who follows you: ${d.audience.map((a) => `${a.label}, ${a.percent}`).join("; ")}.`, (ctx, t, caption) => {
        text(ctx, caption, M, 330, 100);
        d.audience.forEach((a, i) => {
          const y = 560 + i * 400;
          ctx.fillStyle = INK;
          text(ctx, titles[a.group], M, y, 48, { weight: 500 });
          text(ctx, a.label, M, y + 90, 72, { width: 690 });
          text(ctx, a.percent, W - M, y + 90, 90, { weight: 900, width: 190, align: "right" });
          ctx.fillStyle = CREAM;
          ctx.fillRect(M, y + 130, W - 2 * M, 70);
          ctx.fillStyle = [TOMATO, BLUE, INK][i];
          ctx.fillRect(M, y + 130, (W - 2 * M) * Math.min(1, parseInt(a.percent.replace(/\D*/, ""), 10) / 100 || 0) * t, 70);
        });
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
      const dates = (d.impressions && seenIn) || (d.followers && joinedIn);
      add("end", `${year} on LinkedIn`, CREAM, INK, `${year} in short: ${facts.map(([k, l]) => `${fmt(d[k])} ${l}`).join(", ")}.${dates ? ` Analytics cover ${dates}.` : ""}`, (ctx, t, caption) => {
        ctx.fillStyle = BLUE;
        ctx.fillRect(0, 0, W, 520);
        ctx.fillStyle = CREAM;
        text(ctx, d.name || "My year", M, 290, 100);
        text(ctx, caption, M, 410, 80, { weight: 300 });
        if (dates) text(ctx, `Analytics: ${dates}`, M, 480, 44, { weight: 600 });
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
    if (card.paint) return card.paint(ctx, footer, t); // a card from themes.js
    ctx.globalAlpha = 1;
    ctx.fillStyle = card.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = ctx.strokeStyle = card.fg;
    card.draw(ctx, t);
    ctx.fillStyle = card.fg;
    text(ctx, footer, M, H - 80, 36, { weight: 600 });
  }

  // The words filled in for the LinkedIn post. Only numbers the person has are mentioned.
  // No web address here: LinkedIn turns it into a preview, and then a picture cannot be added.
  function postText(d) {
    const count = (n, one, many) => `${fmt(n)} ${plural(n, one, many)}`;
    const posts = d.posts && count(d.posts, "post", "posts");
    const over = d.impressionsPeriod ? ` from ${periodText(d.impressionsPeriod)}` : "", joined = d.followersPeriod ? ` from ${periodText(d.followersPeriod)}` : "";
    const grew = [
      d.followers && `gained ${count(d.followers, "follower", "followers")}${joined}`,
      d.connections && `made ${count(d.connections, "new connection", "new connections")}`,
    ].filter(Boolean).join(" and ");
    const said = [
      posts && d.impressions ? `I shared ${posts}, with ${count(d.impressions, "view", "views")}${over || " across the year"}.`
        : posts ? `I shared ${posts}.`
        : d.impressions && `My posts were seen ${count(d.impressions, "time", "times")}${over}.`,
      grew && `I ${posts || d.impressions ? "also " : ""}${grew}.`,
      d.courses && `I watched ${count(d.courses, "LinkedIn Learning course", "LinkedIn Learning courses")}.`,
    ].filter(Boolean);
    if (!said.length && d.comments) said.push(`I wrote ${count(d.comments, "comment", "comments")}.`);
    return [
      `I took a look back at my ${d.year} on LinkedIn.`,
      said.join(" "),
      "Thank you to everyone who read my posts, left a comment or got in touch.",
      "I made these cards with LinkedIn Wrapped.",
      "#LinkedInWrapped",
    ].filter(Boolean).join("\n\n");
  }

  globalThis.WrappedCards = { W, H, build, draw, postText };
})();
