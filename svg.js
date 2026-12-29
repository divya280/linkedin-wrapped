// Paints the small SVGs from themes.js onto a canvas, so the cards on screen and in downloads
// are the same and web fonts work in both. It handles only what those SVGs use.
(function () {
  "use strict";

  // Direction as a share of the shape's box, then colour stops.
  const FADES = {
    dusk: [0, 1, [0, "#0b1d3f"], [0.6, "#1d5673"], [1, "#f0a98c"]],
    deep: [0, 1, [0, "#081632"], [1, "#1b4a69"]],
    heat: [0, 1, [0, "#5a2a9c"], [0.35, "#e0407f"], [0.75, "#ff9a5c"]],
    aqua: [0, 1, [0, "#5fd0f0"], [1, "#c8f3ea"]],
    beam: [0, 1, [0, "rgb(255 243 226 / 0.5)"], [1, "rgb(255 243 226 / 0.04)"]],
    chrome: [0, 1, [0, "#7fb2ff"], [0.5, "#2a3f9e"], [0.55, "#a9d3ff"], [1, "#5a5fd0"]],
    tail: [1, 0, [0, "rgb(255 255 255 / 0)"], [1, "#fff"]],
    bar: [1, 0, [0, "#7a4df0"], [1, "#ff5fb0"]],
  };
  // Boxes of the two paths that use a fade.
  const BOXES = { beam: [20, 60, 320, 580], tail: [-60, 222, 323, 26] };

  const tiles = {};
  function tile(name) {
    if (tiles[name]) return tiles[name];
    const c = document.createElement("canvas"), ctx = c.getContext("2d");
    if (name === "fold") { // curtain
      c.width = 120; c.height = 4;
      const g = ctx.createLinearGradient(0, 0, 120, 0);
      g.addColorStop(0, "#a3172a"); g.addColorStop(0.5, "#c9243a"); g.addColorStop(1, "#7d0f1c");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 120, 4);
    } else { // newspaper dots
      c.width = c.height = 28;
      ctx.fillStyle = "#111";
      ctx.arc(14, 14, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    return (tiles[name] = c);
  }

  let photo = null; // the person's own background picture, if they chose one

  function colour(ctx, value, box) {
    // A custom theme's fade: fade(#from #to Way)
    const own = /^fade\((#\w+) (#\w+) (\w+)\)$/.exec(value);
    if (own) {
      const [x, y, w, h] = box, [, from, to, way] = own;
      const g = way === "Glow" ? ctx.createRadialGradient(x + w / 2, y + h * 0.4, 0, x + w / 2, y + h * 0.4, h * 0.65)
        : ctx.createLinearGradient(x, y, x + (way === "Down" ? 0 : w), y + (way === "Across" ? 0 : h));
      g.addColorStop(0, way === "Glow" ? to : from);
      g.addColorStop(1, way === "Glow" ? from : to);
      return g;
    }
    const name = /^url\(#(\w+)\)$/.exec(value)?.[1];
    if (!name) return value;
    if (!FADES[name]) {
      const p = ctx.createPattern(tile(name), "repeat");
      p.setTransform(new DOMMatrix().rotate(name === "half" ? 45 : 0).scale(0.25));
      return p;
    }
    const [dx, dy, ...stops] = FADES[name], [x, y, w, h] = BOXES[name] || box;
    const g = ctx.createLinearGradient(x, y, x + dx * w, y + dy * h);
    for (const [at, c] of stops) g.addColorStop(at, c);
    return g;
  }

  function move(ctx, value) {
    for (const [, kind, args] of value.matchAll(/(\w+)\(([^)]*)\)/g)) {
      const [a, b = 0, c = 0] = args.trim().split(/[\s,]+/).map(Number);
      if (kind === "translate") ctx.translate(a, b);
      if (kind === "scale") ctx.scale(a, a);
      if (kind === "rotate") { ctx.translate(b, c); ctx.rotate((a * Math.PI) / 180); ctx.translate(-b, -c); }
    }
  }

  function shape(el, num) {
    const p = new Path2D(), tag = el.localName;
    if (tag === "path") return new Path2D(el.getAttribute("d"));
    if (tag === "rect") p.roundRect(num("x"), num("y"), num("width"), num("height"), num("rx"));
    if (tag === "circle") p.arc(num("cx"), num("cy"), num("r"), 0, Math.PI * 2);
    if (tag === "polyline") el.getAttribute("points").split(" ").forEach((q) => p.lineTo(...q.split(",").map(Number)));
    return p;
  }

  // How far one part of a card has got while the card comes in. Parts start one after another.
  function arrive(play) {
    const wait = (play.next++ / Math.max(1, play.parts)) * 0.55;
    return Math.min(1, Math.max(0, (play.t - wait) / 0.45));
  }
  const slow = (q) => 1 - (1 - q) ** 3;
  const bounce = (q) => 1 + 2.4 * (q - 1) ** 3 + 1.4 * (q - 1) ** 2; // goes a little too far, then settles
  const COUNT = /^(?!\d{4}$)\d[\d,]*%?$/; // a number that counts up, but not a year

  // Moves one part from where it starts to where it belongs. cx and cy are its middle.
  function enter(ctx, play, q, cx, cy) {
    ctx.globalAlpha *= Math.min(1, q * 1.6);
    if (play.motion === "Rise") ctx.translate(0, 26 * (1 - slow(q)));
    if (play.motion === "Slide") ctx.translate(-70 * (1 - slow(q)), 0);
    if (play.motion === "Pop") {
      const s = Math.max(0.01, bounce(q));
      ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
    }
  }

  function node(ctx, el, from, play) {
    const tag = el.localName;
    if (tag === "clipPath") return;
    if (tag === "image") { // fills the card with the photo, cropping what doesn't fit
      if (!photo) return;
      const s = Math.max(360 / photo.width, 640 / photo.height), w = 360 / s, h = 640 / s;
      ctx.drawImage(photo, (photo.width - w) / 2, (photo.height - h) / 2, w, h, 0, 0, 360, 640);
      return;
    }
    const get = (name) => el.getAttribute(name), num = (name) => Number(get(name) || 0);
    const style = { ...from };
    const how = get("data-m") || (tag === "text" ? "in" : "");
    if (how === "still") play = null;
    const q = play && how ? arrive(play) : 1; // 1 is in place
    for (const name of ["fill", "stroke", "stroke-width", "stroke-linejoin", "stroke-linecap", "paint-order"]) {
      if (get(name) !== null) style[name] = get(name);
    }
    ctx.save();
    if (get("opacity") !== null) ctx.globalAlpha *= num("opacity");
    if (get("transform")) move(ctx, get("transform"));
    if (q < 1 && how === "pop") { // shapes and icons grow from their middle
      const c = num("data-c"), x = c || num("x") + num("width") / 2, y = c || num("y") + num("height") / 2;
      const s = Math.max(0.01, play.motion === "Fade" ? 1 : play.motion === "Pop" ? bounce(q) : slow(q));
      ctx.globalAlpha *= Math.min(1, q * 2);
      ctx.translate(x, y); ctx.scale(s, s); ctx.translate(-x, -y);
    }
    if (q < 1 && how === "grow") { // bars grow from the bottom
      const y = num("y") + num("height");
      ctx.translate(0, y); ctx.scale(1, Math.max(0.01, slow(q))); ctx.translate(0, -y);
    }
    if (get("clip-path")) {
      const circle = el.ownerDocument.getElementById(get("clip-path").slice(5, -1)).firstElementChild;
      ctx.clip(shape(circle, (name) => Number(circle.getAttribute(name))));
    }
    if (tag === "g" || tag === "svg") {
      for (const child of el.children) node(ctx, child, style, play);
    } else {
      const words = tag === "text";
      let path, said = words ? el.textContent : "", box = [num("x"), num("y"), num("width"), num("height")];
      if (words) {
        ctx.font = get("style").replace(/^font:/, "");
        ctx.textAlign = { middle: "center", end: "right" }[get("text-anchor")] || "left";
        const size = parseFloat(/([\d.]+)px/.exec(ctx.font)[1]);
        box = [0, num("y") - size, 0, size];
        if (q < 1) {
          const wide = ctx.measureText(said).width, side = { center: 0, right: -0.5, left: 0.5 }[ctx.textAlign];
          enter(ctx, play, q, num("x") + wide * side, num("y") - size * 0.35);
          if (play.counts && COUNT.test(said)) {
            said = Math.round(parseInt(said.replace(/,/g, ""), 10) * slow(q)).toLocaleString("en") + (said.endsWith("%") ? "%" : "");
          }
        }
      } else path = shape(el, num);
      const fill = () => {
        if (style.fill === "none") return;
        ctx.fillStyle = colour(ctx, style.fill || "#000", box);
        if (words) ctx.fillText(said, num("x"), num("y")); else ctx.fill(path);
      };
      const stroke = () => {
        if (!style.stroke) return;
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = Number(style["stroke-width"] || 1);
        ctx.lineJoin = style["stroke-linejoin"] || "miter";
        ctx.lineCap = style["stroke-linecap"] || "butt";
        if (words) ctx.strokeText(said, num("x"), num("y")); else ctx.stroke(path);
      };
      if (style["paint-order"] === "stroke") { stroke(); fill(); } else { fill(); stroke(); }
    }
    ctx.restore();
  }

  const read = new Map(); // parsed cards, so animating doesn't read them again

  // t is how far the card has come in, from 0 to 1. Pictures to save are always drawn at 1.
  function paint(ctx, svg, t = 1, motion = "Rise") {
    let root = read.get(svg);
    if (!root) {
      root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
      if (read.size > 60) read.clear();
      read.set(svg, root);
    }
    ctx.save();
    ctx.scale(ctx.canvas.width / 360, ctx.canvas.width / 360);
    let play = null;
    if (t < 1) {
      play = { t, motion, next: 0, counts: root.getAttribute("data-count") !== "0",
        parts: [...root.querySelectorAll("text, [data-m=pop], [data-m=grow]")].filter((el) => !el.closest("[data-m=still]")).length };
      const s = 1 + 0.05 * (1 - slow(t)); // the whole card settles into place
      ctx.translate(180, 320); ctx.scale(s, s); ctx.translate(-180, -320);
    }
    node(ctx, root, {}, play);
    ctx.restore();
  }

  globalThis.WrappedSvg = { paint, setPhoto: (image) => { photo = image; } };
})();
