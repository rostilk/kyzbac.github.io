// The empty plate in the contact section: visitors stack blocks on it.
window.mountBuilder = (root) => {
  "use strict";
  if (!root || !window.Iso) return;

  const { drawBlock, fit, COS } = window.Iso;
  const SIZE = 8;
  const MAX = 6;
  const COLORS = [["Yellow", "#ffcb2e"], ["Red", "#ff7a5c"], ["Blue", "#5b93ff"], ["White", "#ffffff"], ["Pink", "#ffb3c7"]];
  const cells = Array.from({ length: SIZE * SIZE }, () => []);
  const history = [];
  let color = COLORS[0][1];
  let cursor = null;
  let falling = null;
  let unit = 30;
  let origin = [0, 0];

  root.innerHTML = `
    <canvas class="builder-canvas" tabindex="0" role="application" aria-label="Building plate, ${SIZE} by ${SIZE} tiles. Arrow keys move, Enter places a block, Backspace removes one."></canvas>
    <div class="builder-tools">
      <p>Tap the plate to build.</p>
      <div class="swatches" role="group" aria-label="Block color">${COLORS.map(([name, value], i) => `<button type="button" aria-label="${name}" aria-pressed="${i === 0}" data-color="${value}" style="--s:${value}"></button>`).join("")}</div>
      <button type="button" class="tool" data-undo disabled>Undo</button>
      <button type="button" class="tool" data-clear disabled>Clear</button>
    </div>
    <p class="visually-hidden" role="status"></p>`;
  const canvas = root.querySelector("canvas");
  const live = root.querySelector("[role=status]");
  const undo = root.querySelector("[data-undo]");
  const clear = root.querySelector("[data-clear]");

  const at = (x, z) => cells[z * SIZE + x];
  const offset = SIZE / 2;

  function paint() {
    const { ctx, w, h } = fit(canvas);
    unit = Math.min(w / (SIZE * COS * 2 + 0.6), h / (SIZE + 4.2));
    origin = [w / 2, h - (SIZE / 2 + 1.05) * unit];
    ctx.save();
    ctx.translate(...origin);
    drawBlock(ctx, unit, [-offset - 0.15, -0.8, -offset - 0.15, SIZE + 0.3, 0.8, SIZE + 0.3, "#4fae42"], 0, 1);
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
      drawBlock(ctx, unit, [x - offset + 0.05, 0, z - offset + 0.05, 0.9, 0.07, 0.9, (x + z) % 2 ? "#63c353" : "#5bbb4b"], 0, 1);
      at(x, z).forEach((fill, level) => {
        const drop = falling && falling.x === x && falling.z === z && level === at(x, z).length - 1 ? falling.height : 0;
        drawBlock(ctx, unit, [x - offset + 0.03, 0.07 + level * 0.8, z - offset + 0.03, 0.94, 0.8, 0.94, fill], drop, 1);
      });
      if (cursor && cursor.x === x && cursor.z === z && at(x, z).length < MAX) {
        drawBlock(ctx, unit, [x - offset + 0.03, 0.07 + at(x, z).length * 0.8, z - offset + 0.03, 0.94, 0.8, 0.94, color], 0, 0.55);
      }
    }
    ctx.restore();
  }

  function pick(event) {
    const box = canvas.getBoundingClientRect();
    const px = (event.clientX - box.left - origin[0]) / unit;
    const py = (event.clientY - box.top - origin[1]) / unit;
    for (let sum = SIZE * 2 - 2; sum >= 0; sum--) for (let x = 0; x < SIZE; x++) {
      const z = sum - x;
      if (z < 0 || z >= SIZE) continue;
      const top = 0.07 + at(x, z).length * 0.8;
      const cx = (x + 0.5 - offset - (z + 0.5 - offset)) * COS;
      const cy = (x + z + 1 - offset * 2) * 0.5;
      const dx = Math.abs(px - cx) / COS;
      if (dx <= 1 && py >= cy - top - 0.5 + dx * 0.5 && py <= cy + 0.5 - dx * 0.5) return { x, z };
    }
    return null;
  }

  function place(x, z) {
    if (at(x, z).length >= MAX) { live.textContent = "This stack is full."; return; }
    at(x, z).push(color);
    history.push([x, z]);
    refresh();
    live.textContent = `Block placed. ${history.length} on the plate.`;
    if (!window.SiteMotion?.on) { paint(); return; }
    falling = { x, z, height: 2.4 };
    let speed = 0;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.03, (now - last) / 1000);
      last = now;
      speed += 38 * dt;
      falling.height -= speed * dt;
      if (falling.height <= 0) {
        falling.height = 0;
        speed = speed > 3 ? -speed * 0.28 : 0;
      }
      paint();
      if (speed !== 0 && falling.x === x && falling.z === z) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function refresh() {
    undo.disabled = clear.disabled = history.length === 0;
  }

  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const next = pick(event);
    if (next?.x === cursor?.x && next?.z === cursor?.z) return;
    cursor = next;
    paint();
  });
  canvas.addEventListener("pointerleave", () => { cursor = null; paint(); });
  canvas.addEventListener("click", (event) => {
    const spot = pick(event);
    if (spot) place(spot.x, spot.z);
  });
  canvas.addEventListener("focus", () => { if (canvas.matches(":focus-visible")) { cursor ||= { x: 3, z: 3 }; paint(); } });
  canvas.addEventListener("blur", () => { cursor = null; paint(); });
  canvas.addEventListener("keydown", (event) => {
    const moves = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
    cursor ||= { x: 3, z: 3 };
    if (moves[event.key]) {
      const [dx, dz] = moves[event.key];
      cursor = { x: Math.min(SIZE - 1, Math.max(0, cursor.x + dx)), z: Math.min(SIZE - 1, Math.max(0, cursor.z + dz)) };
      live.textContent = `Row ${cursor.z + 1}, column ${cursor.x + 1}, ${at(cursor.x, cursor.z).length} high`;
      paint();
    } else if (event.key === "Enter" || event.key === " ") {
      place(cursor.x, cursor.z);
    } else if (event.key === "Backspace" || event.key === "Delete") {
      const index = history.findLastIndex(([x, z]) => x === cursor.x && z === cursor.z);
      if (index < 0) return;
      history.splice(index, 1);
      at(cursor.x, cursor.z).pop();
      refresh();
      paint();
    } else return;
    event.preventDefault();
  });
  root.querySelectorAll("[data-color]").forEach((button) => button.addEventListener("click", () => {
    color = button.dataset.color;
    root.querySelectorAll("[data-color]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
  }));
  undo.addEventListener("click", () => {
    const last = history.pop();
    if (last) at(...last).pop();
    refresh();
    paint();
  });
  clear.addEventListener("click", () => {
    cells.forEach((stack) => { stack.length = 0; });
    history.length = 0;
    refresh();
    paint();
    live.textContent = "Plate cleared.";
  });
  new ResizeObserver(paint).observe(canvas);
};
