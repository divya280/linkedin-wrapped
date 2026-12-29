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

  function colour(ctx, value, box) {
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

  function node(ctx, el, from) {
    const tag = el.localName;
    if (tag === "clipPath") return;
    const get = (name) => el.getAttribute(name), num = (name) => Number(get(name) || 0);
    const style = { ...from };
    for (const name of ["fill", "stroke", "stroke-width", "stroke-linejoin", "stroke-linecap", "paint-order"]) {
      if (get(name) !== null) style[name] = get(name);
    }
    ctx.save();
    if (get("opacity") !== null) ctx.globalAlpha *= num("opacity");
    if (get("transform")) move(ctx, get("transform"));
    if (get("clip-path")) {
      const circle = el.ownerDocument.getElementById(get("clip-path").slice(5, -1)).firstElementChild;
      ctx.clip(shape(circle, (name) => Number(circle.getAttribute(name))));
    }
    if (tag === "g" || tag === "svg") {
      for (const child of el.children) node(ctx, child, style);
    } else {
      const words = tag === "text";
      let path, box = [num("x"), num("y"), num("width"), num("height")];
      if (words) {
        ctx.font = get("style").replace(/^font:/, "");
        ctx.textAlign = { middle: "center", end: "right" }[get("text-anchor")] || "left";
        const size = parseFloat(/([\d.]+)px/.exec(ctx.font)[1]);
        box = [0, num("y") - size, 0, size];
      } else path = shape(el, num);
      const fill = () => {
        if (style.fill === "none") return;
        ctx.fillStyle = colour(ctx, style.fill || "#000", box);
        if (words) ctx.fillText(el.textContent, num("x"), num("y")); else ctx.fill(path);
      };
      const stroke = () => {
        if (!style.stroke) return;
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = Number(style["stroke-width"] || 1);
        ctx.lineJoin = style["stroke-linejoin"] || "miter";
        ctx.lineCap = style["stroke-linecap"] || "butt";
        if (words) ctx.strokeText(el.textContent, num("x"), num("y")); else ctx.stroke(path);
      };
      if (style["paint-order"] === "stroke") { stroke(); fill(); } else { fill(); stroke(); }
    }
    ctx.restore();
  }

  const read = new Map(); // parsed cards, so animating doesn't read them again

  function paint(ctx, svg) {
    let root = read.get(svg);
    if (!root) {
      root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
      if (read.size > 60) read.clear();
      read.set(svg, root);
    }
    ctx.save();
    ctx.scale(ctx.canvas.width / 360, ctx.canvas.width / 360);
    node(ctx, root, {});
    ctx.restore();
  }

  globalThis.WrappedSvg = { paint };
})();
