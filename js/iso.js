// Small isometric block drawings on a 2D canvas. window.Iso.draw(canvas, blocks, options)
(() => {
  "use strict";

  const COS = Math.cos(Math.PI / 6);

  function shade(hex, amount) {
    const target = amount < 0 ? [17, 28, 51] : [255, 255, 255];
    const t = Math.abs(amount);
    return `rgb(${[1, 3, 5].map((i, k) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + target[k] * t)).join(",")})`;
  }

  /** A block is [x, y, z, width, height, depth, color]. x runs right-down, z left-down, y up. */
  function drawBlock(ctx, unit, [x, y, z, w, h, d, color], lift, alpha) {
    const p = (px, py, pz) => [(px - pz) * COS * unit, ((px + pz) * 0.5 - py - lift) * unit];
    const face = (points, fill) => {
      ctx.fillStyle = ctx.strokeStyle = fill;
      ctx.beginPath();
      points.forEach((point, i) => (i ? ctx.lineTo(...point) : ctx.moveTo(...point)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 0.6;
    ctx.lineJoin = "round";
    const t = y + h;
    face([p(x, t, z), p(x + w, t, z), p(x + w, t, z + d), p(x, t, z + d)], shade(color, 0.12));
    face([p(x, t, z + d), p(x + w, t, z + d), p(x + w, y, z + d), p(x, y, z + d)], shade(color, -0.12));
    face([p(x + w, t, z), p(x + w, t, z + d), p(x + w, y, z + d), p(x + w, y, z)], shade(color, -0.3));
    ctx.globalAlpha = 1;
  }

  function fit(canvas) {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || canvas.width;
    const h = canvas.clientHeight || canvas.height;
    if (canvas.width !== Math.round(w * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  /** progress 0..1 drops the blocks in one after another. */
  function draw(canvas, blocks, { unit = 24, originY = 0.5, progress = 1 } = {}) {
    const { ctx, w, h } = fit(canvas);
    ctx.save();
    ctx.translate(w / 2, h * originY);
    blocks.forEach((item, i) => {
      const t = Math.min(1, Math.max(0, progress * (blocks.length * 0.35 + 1) - i * 0.35));
      if (t <= 0) return;
      const ease = 1 - (1 - t) ** 3;
      drawBlock(ctx, unit, item, (1 - ease) * 1.6, ease);
    });
    ctx.restore();
  }

  function play(canvas, blocks, options) {
    if (!window.SiteMotion?.on) { draw(canvas, blocks, options); return; }
    const length = 500 + blocks.length * 70;
    let start = 0;
    const step = (now) => {
      start ||= now;
      const progress = Math.min(1, (now - start) / length);
      draw(canvas, blocks, { ...options, progress });
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  const Y = "#ffcb2e", R = "#ff7a5c", B = "#5b93ff", G = "#86cf6a", W = "#ffffff", N = "#24305a", T = "#2a97a6", P = "#ffb3c7", D = "#7a4b2a";
  const PICTURES = {
    modules: { unit: 25, originY: 0.56, blocks: [[-2, -0.4, -2, 4, 0.4, 4, N], [-1.6, 0, -1.6, 1.4, 1, 1.4, B], [0.3, 0, -1.6, 1.4, 1.7, 1.4, Y], [-1.6, 0, 0.3, 1.4, 0.7, 1.4, R], [0.3, 0, 0.3, 1.4, 1.1, 1.4, G]] },
    reliable: { unit: 25, originY: 0.6, blocks: [[-2, -0.4, -2, 4, 0.4, 4, N], [-1.6, 0, -1.6, 0.7, 1.7, 0.7, B], [1, 0, -1.6, 0.7, 1.7, 0.7, B], [-1.6, 0, 1, 0.7, 1.7, 0.7, B], [1, 0, 1, 0.7, 1.7, 0.7, B], [-1.8, 1.7, -1.8, 3.6, 0.45, 3.6, Y], [-0.6, 2.15, -0.6, 1.2, 1, 1.2, W]] },
    details: { unit: 25, originY: 0.56, blocks: [[-2, -0.4, -2, 4, 0.4, 4, N], [-1.6, 0, -1.6, 3.2, 0.7, 3.2, P], [-1.2, 0.7, -1.2, 0.5, 0.5, 0.5, W], [-0.2, 0.7, -1.2, 0.5, 0.5, 0.5, Y], [0.8, 0.7, -1.2, 0.5, 0.5, 0.5, R], [-1.2, 0.7, 0.2, 2.5, 0.3, 0.9, W]] },
    brief: { unit: 27, originY: 0.58, blocks: [[-2, -0.4, -2, 4, 0.4, 4, G], [-1.5, 0, -1.5, 3, 0.12, 3, W], [-1.1, 0.12, -1.1, 1.8, 0.1, 0.3, N], [-1.1, 0.12, -0.3, 2.2, 0.1, 0.3, B], [-1.1, 0.12, 0.5, 1.3, 0.1, 0.3, R]] },
    quote: { unit: 27, originY: 0.58, blocks: [[-2, -0.4, -2, 4, 0.4, 4, G], [-1.6, 0, -1.6, 0.9, 0.5, 3.2, B], [-0.45, 0, -1.6, 0.9, 1, 3.2, Y], [0.7, 0, -1.6, 0.9, 1.5, 3.2, R]] },
    build: { unit: 27, originY: 0.66, blocks: [[-2, -0.4, -2, 4, 0.4, 4, G], [-1.4, 0, -1.4, 2.8, 1.1, 2.8, W], [-0.3, 0, 1.4, 0.8, 0.8, 0.1, N], [-1.6, 1.1, -1.6, 3.2, 0.35, 3.2, R], [-0.9, 1.45, -0.9, 1.8, 0.9, 1.8, W], [-1.1, 2.35, -1.1, 2.2, 0.35, 2.2, Y], [-0.1, 2.7, -0.1, 0.2, 1.1, 0.2, N], [0.1, 3.3, -0.05, 0.9, 0.5, 0.1, B]] },
    feature: { unit: 30, originY: 0.62, blocks: [[-2, -0.4, -2, 4, 0.4, 4, N], [-0.8, 0, -0.8, 1.6, 1.6, 1.6, Y]] },
    system: { unit: 30, originY: 0.7, blocks: [[-2, -0.4, -2, 4, 0.4, 4, N], [-1.6, 0, -1.6, 3.2, 0.9, 1.4, B], [-1.6, 0, 0.1, 1.4, 1.5, 1.5, R], [0.2, 0, 0.1, 1.4, 0.7, 1.5, G], [-1.2, 0.9, -1.4, 1, 1.5, 1, Y], [0.3, 0.9, -1.4, 1, 0.7, 1, W], [-1.3, 1.5, 0.4, 0.9, 0.6, 0.9, W]] },
    tooling: { unit: 30, originY: 0.7, blocks: [[-2, -0.4, -2, 4, 0.4, 4, N], [-1.7, 0, -0.5, 3.4, 0.45, 1.2, T], [-1.5, 0.45, -0.3, 0.8, 0.8, 0.8, W], [-0.35, 0.45, -0.3, 0.8, 0.8, 0.8, P], [0.8, 0.45, -0.3, 0.8, 0.8, 0.8, Y], [-1.8, 0, -1.8, 0.5, 2.8, 0.5, R], [-1.8, 2.8, -1.8, 2.7, 0.4, 0.5, R]] },
    quickcomplete: { originY: 0.66, blocks: [[-1.6, 0, -0.5, 3.2, 0.25, 1.2, W], [-0.3, 0.25, -0.1, 0.6, 0.5, 0.3, W], [-1.7, 0.7, -0.2, 3.4, 2.1, 0.35, N], [-1.4, 2.3, 0.15, 1.2, 0.24, 0.04, Y], [-1.4, 1.85, 0.15, 2, 0.24, 0.04, B], [-1, 1.4, 0.15, 1.4, 0.24, 0.04, R], [-1.4, 0.95, 0.15, 0.9, 0.24, 0.04, W]] },
    combat: { originY: 0.74, blocks: [[-1.6, 0, -1.6, 3.2, 0.4, 3.2, W], [-0.35, 0.4, -0.35, 0.7, 0.3, 0.7, Y], [-0.18, 0.7, -0.18, 0.36, 0.6, 0.36, D], [-0.85, 1.3, -0.22, 1.7, 0.32, 0.44, Y], [-0.3, 1.62, -0.1, 0.6, 2, 0.2, W]] },
    dungeon: { originY: 0.58, blocks: [[-2.3, -0.4, -2.3, 4.6, 0.4, 4.6, N], [-2, 0, -2, 1.6, 0.4, 1.6, G], [-0.4, 0, -1.4, 0.8, 0.15, 0.4, W], [0.4, 0, -2, 1.6, 0.4, 1.6, W], [-1.4, 0, -0.4, 0.4, 0.15, 0.8, W], [1, 0, -0.4, 0.4, 0.15, 0.8, W], [-2, 0, 0.4, 1.6, 0.4, 1.6, Y], [0.4, 0, 0.4, 1.6, 0.4, 1.6, R]] },
    npc: { originY: 0.72, blocks: person(R, N, [[-0.68, 2.95, -0.63, 1.36, 0.32, 1.26, N], [-0.6, 2.95, 0.63, 1.2, 0.12, 0.45, N]]) },
    customizer: { originY: 0.72, blocks: person(B, W, [[-0.68, 2.85, -0.63, 1.36, 0.42, 1.26, "#6b3f26"]]) },
    inventory: { originY: 0.64, blocks: [[-1.5, 0, -1, 3, 1.1, 2, "#a8683a"], [-1.6, 1.1, -1.1, 3.2, 0.65, 2.2, "#c98a52"], [-0.28, 0.75, 1, 0.56, 0.65, 0.14, Y]] }
  };

  function person(top, plate, extra) {
    return [[-1.5, -0.3, -1.5, 3, 0.3, 3, plate], [-0.55, 0, -0.3, 0.5, 1, 0.6, N], [0.05, 0, -0.3, 0.5, 1, 0.6, N], [-1, 0.95, -0.25, 0.4, 1.05, 0.5, top], [-0.6, 1, -0.35, 1.2, 1.1, 0.7, top], [0.6, 0.95, -0.25, 0.4, 1.05, 0.5, top], [-0.6, 2.05, -0.55, 1.2, 1.05, 1.1, "#f2b98a"], [-0.35, 2.45, 0.55, 0.2, 0.28, 0.03, N], [0.15, 2.45, 0.55, 0.2, 0.28, 0.03, N], ...extra];
  }

  /** Draws a named picture as large as its canvas allows. */
  function picture(canvas, name) {
    const item = PICTURES[name];
    if (!item) return;
    const unit = Math.min(canvas.clientWidth / 7.4, canvas.clientHeight / 5.7);
    draw(canvas, item.blocks, { ...item, unit });
  }

  function setup() {
    const watcher = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      watcher.unobserve(entry.target);
      const picture = PICTURES[entry.target.dataset.iso];
      if (picture) play(entry.target, picture.blocks, picture);
    }), { rootMargin: "0px 0px -10% 0px" });
    document.querySelectorAll("canvas[data-iso]").forEach((canvas) => watcher.observe(canvas));
    let width = innerWidth;
    addEventListener("resize", () => {
      if (width === innerWidth) return;
      width = innerWidth;
      document.querySelectorAll("canvas[data-iso]").forEach((canvas) => {
        const picture = PICTURES[canvas.dataset.iso];
        if (picture) draw(canvas, picture.blocks, picture);
      });
    });
  }

  window.Iso = { draw, drawBlock, fit, picture, setup, shade, COS };
})();
