import * as THREE from "three";
import { Blocks, addLights, backOut, clamp } from "../3d/blocks.js";
import { Orbit, View, motion, orbitButtons, perspective, snapshot } from "../3d/stage.js";

// Models are lists of boxes: x, y, z, width, height, depth, colour. x and z are the centre, y is the bottom.
const ITEMS = {
  sword: { name: "Iron sword", max: 1, note: "Weapon. One per slot.", blocks: [[0, 0, 0, 0.24, 0.24, 0.24, "#ffcb2e"], [0, 0.22, 0, 0.17, 0.42, 0.17, "#7a4b2a"], [0, 0.6, 0, 0.86, 0.17, 0.26, "#ffcb2e"], [0, 0.76, 0, 0.32, 1.25, 0.13, "#dfe8f2"], [0, 2.0, 0, 0.18, 0.2, 0.12, "#dfe8f2"]] },
  pickaxe: { name: "Pickaxe", max: 1, note: "Tool. One per slot.", blocks: [[0, 0, 0, 0.2, 1.85, 0.2, "#8a5a3a"], [0, 1.6, 0, 1.0, 0.3, 0.28, "#5a6a88"], [-0.62, 1.46, 0, 0.34, 0.3, 0.24, "#7d8dab"], [0.62, 1.46, 0, 0.34, 0.3, 0.24, "#7d8dab"], [-0.84, 1.28, 0, 0.2, 0.26, 0.2, "#dfe8f2"], [0.84, 1.28, 0, 0.2, 0.26, 0.2, "#dfe8f2"]] },
  torch: { name: "Torch", max: 16, note: "Stacks up to 16.", blocks: [[0, 0, 0, 0.24, 1.15, 0.24, "#8a5a3a"], [0, 1.1, 0, 0.36, 0.22, 0.36, "#3a2a2a"], [0, 1.3, 0, 0.42, 0.36, 0.42, "#ff7a2e"], [0, 1.62, 0, 0.24, 0.28, 0.24, "#ffcb2e"]] },
  apple: { name: "Apple", max: 8, note: "Food. Stacks up to 8.", blocks: [[0, 0.1, 0, 1.05, 0.9, 1.05, "#e5432d"], [0, 0, 0, 0.76, 0.12, 0.76, "#b9301f"], [0, 0.98, 0, 0.13, 0.36, 0.13, "#7a4b2a"], [0.24, 1.14, 0, 0.4, 0.13, 0.26, "#57b848"]] },
  potion: { name: "Health potion", max: 4, note: "Stacks up to 4.", blocks: [[0, 0, 0, 0.95, 0.72, 0.95, "#ff4f7b"], [0, 0.7, 0, 0.95, 0.22, 0.95, "#ffd3df"], [0, 0.9, 0, 0.42, 0.4, 0.42, "#ffd3df"], [0, 1.28, 0, 0.34, 0.24, 0.34, "#b97f4a"]] },
  gem: { name: "Gem", max: 32, note: "Stacks up to 32.", blocks: [[0, 0, 0, 0.36, 0.24, 0.36, "#1fa98c"], [0, 0.22, 0, 0.72, 0.28, 0.72, "#2cc7a5"], [0, 0.48, 0, 1.04, 0.42, 1.04, "#4fe0c0"], [0, 0.88, 0, 0.72, 0.2, 0.72, "#b6f7e8"]] },
  plank: { name: "Plank", max: 32, note: "Building block. Stacks up to 32.", blocks: [[0, 0, 0, 1.35, 0.3, 0.86, "#a8683a"], [0, 0.32, 0.03, 1.35, 0.3, 0.86, "#c98a52"], [0, 0.64, -0.03, 1.35, 0.3, 0.86, "#e0a76c"]] }
};
const LOOT = [["gem", 9], ["torch", 6], ["apple", 3], ["potion", 2], ["plank", 14], ["pickaxe", 1], ["sword", 1]];
const COLS = 5;
const BAG = 15;
const TOTAL = BAG + COLS;
const START = { 0: ["torch", 12], 1: ["plank", 28], 3: ["gem", 7], 5: ["apple", 5], 7: ["torch", 9], 8: ["potion", 1], 11: ["plank", 10], 15: ["sword", 1], 16: ["pickaxe", 1], 17: ["potion", 2] };

export function mount(stage, { has3D }) {
  stage.innerHTML = `
    <div class="bag-side">
      <div class="bag-view"></div>
      <div class="bag-info"><strong></strong><span></span></div>
    </div>
    <div class="bag-panel">
      <div class="bag-grid" role="group" aria-label="Bag"></div>
      <div class="bag-grid is-hotbar" role="group" aria-label="Hotbar"></div>
      <p class="bag-status" role="status"></p>
      <div class="bag-actions"><button class="btn" type="button" data-do="chest">Open a chest</button><button class="tool" type="button" data-do="split">Split stack</button><button class="tool" type="button" data-do="sort">Sort</button></div>
    </div>`;
  const [bagGrid, hotGrid] = stage.querySelectorAll(".bag-grid");
  const info = stage.querySelector(".bag-info");
  const status = stage.querySelector(".bag-status");
  const splitButton = stage.querySelector("[data-do=split]");
  const pictures = {};

  const slots = Array.from({ length: TOTAL }, (_, i) => (START[i] ? { id: START[i][0], count: START[i][1] } : null));
  let selected = BAG;
  let held = null;
  let chest = 0;

  const cells = slots.map((_, index) => {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "slot";
    cell.dataset.slot = index;
    if (index >= BAG) cell.dataset.number = index - BAG + 1;
    cell.tabIndex = index === selected ? 0 : -1;
    (index < BAG ? bagGrid : hotGrid).append(cell);
    return cell;
  });
  const name = (index) => (index < BAG ? `Bag ${index + 1}` : `Hotbar ${index - BAG + 1}`);
  const say = (text) => { status.textContent = text; };

  /* 3D look at the selected item */

  let view = null;
  let orbit = null;
  let scene = null;
  let shown = null;
  let entered = 1;
  if (has3D) {
    scene = new THREE.Scene();
    addLights(scene, { sun: 2.5, sky: 2, from: [-4, 7, 6], extent: 4, groundColor: "#5d79bd" });
    scene.add(new Blocks().box(0, -0.24, 0, 1.7, 0.18, 1.7, "#ffffff").box(0, -0.54, 0, 1.94, 0.3, 1.94, "#24305a").mesh());
    view = new View(stage.querySelector(".bag-view"), { scene, camera: perspective(24), interactive: true, update, label: "3D view of the selected item. Arrow keys turn it, plus and minus zoom." });
    orbit = new Orbit(view, { yaw: 0.6, pitch: 0.34, distance: 9, min: 4, max: 15 });
    view.afterFit = () => orbit.fit([[-0.95, -0.55, 0.95], [0.95, -0.55, 0.95], [0.95, -0.55, -0.95], [-0.9, 2.3, 0], [0.9, 2.3, 0]]);
    stage.querySelector(".bag-view").append(orbitButtons(orbit, true));
    takePictures();
  } else {
    stage.classList.add("is-flat");
    takeFlatPictures();
  }

  function modelOf(id) {
    const b = new Blocks();
    ITEMS[id].blocks.forEach((block) => b.box(...block));
    return b.mesh();
  }

  function takePictures() {
    const studio = new THREE.Scene();
    addLights(studio, { sun: 2.4, sky: 2.2, from: [-3, 6, 7], extent: 3, size: 512 });
    const lens = perspective(20);
    lens.position.set(3, 3.4, 5);
    for (const id in ITEMS) {
      const mesh = modelOf(id);
      const box = new THREE.Box3().setFromObject(mesh);
      const size = box.getSize(new THREE.Vector3());
      const holder = new THREE.Group();
      mesh.position.y = -(box.min.y + size.y / 2);
      if (size.y > 1.7) holder.rotation.z = -0.7;
      holder.add(mesh);
      holder.scale.setScalar((size.y > 1.7 ? 2.2 : 1.75) / Math.max(size.x, size.y, 1.2));
      studio.add(holder);
      lens.lookAt(0, 0, 0);
      pictures[id] = snapshot(studio, lens, 128);
      studio.remove(holder);
      mesh.geometry.dispose();
    }
    studio.traverse((node) => node.shadow?.map?.dispose());
  }

  function takeFlatPictures() {
    for (const id in ITEMS) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const blocks = ITEMS[id].blocks.map(([x, y, z, w, h, d, color]) => [x - w / 2, y, z - d / 2, w, h, d, color]);
      window.Iso.draw(canvas, blocks, { unit: 24, originY: 0.82 });
      pictures[id] = canvas;
    }
  }

  function update(dt) {
    if (!shown) return false;
    entered = motion.on ? Math.min(1, entered + dt * 2.6) : 1;
    shown.scale.setScalar(Math.max(0.01, backOut(entered)));
    if (motion.on) shown.rotation.y += dt * 0.7;
    return motion.on;
  }

  function inspect() {
    const item = slots[selected];
    const kind = item && ITEMS[item.id];
    info.firstElementChild.textContent = kind ? kind.name : "Empty slot";
    info.lastElementChild.textContent = kind ? kind.note : "Pick an item to look at it.";
    splitButton.disabled = !item || item.count < 2;
    if (!view || shown?.userData.id === item?.id) return;
    if (shown) { scene.remove(shown); shown.geometry.dispose(); shown = null; }
    if (item) {
      shown = modelOf(item.id);
      shown.userData.id = item.id;
      entered = 0;
      scene.add(shown);
    }
    view.invalidate();
  }

  /* Slots */

  function drawPicture(id) {
    const canvas = document.createElement("canvas");
    canvas.width = pictures[id].width;
    canvas.height = pictures[id].height;
    canvas.getContext("2d").drawImage(pictures[id], 0, 0);
    canvas.setAttribute("aria-hidden", "true");
    return canvas;
  }

  function render(changed = []) {
    cells.forEach((cell, index) => {
      const item = slots[index];
      const key = item ? `${item.id}:${item.count}` : "";
      if (cell.dataset.key !== key) {
        cell.dataset.key = key;
        cell.replaceChildren();
        if (item) {
          cell.append(drawPicture(item.id));
        }
        cell.dataset.count = item && item.count > 1 ? item.count : "";
      }
      cell.classList.toggle("is-selected", index === selected);
      cell.classList.toggle("is-held", index === held);
      cell.setAttribute("aria-label", `${name(index)}: ${item ? `${ITEMS[item.id].name}, ${item.count}` : "empty"}${index === held ? ", picked up" : ""}`);
    });
    changed.forEach((index) => {
      cells[index].classList.remove("is-new");
      void cells[index].offsetWidth;
      cells[index].classList.add("is-new");
    });
    inspect();
  }

  function select(index, focus = false) {
    selected = index;
    cells.forEach((cell, i) => { cell.tabIndex = i === index ? 0 : -1; });
    if (focus) cells[index].focus();
    render();
  }

  function move(from, to) {
    held = null;
    if (from === to || !slots[from]) { render(); return; }
    const a = slots[from];
    const b = slots[to];
    const kind = ITEMS[a.id];
    if (b && b.id === a.id && b.count < kind.max) {
      const moved = Math.min(a.count, kind.max - b.count);
      b.count += moved;
      a.count -= moved;
      if (!a.count) slots[from] = null;
      say(`${moved} added to the stack of ${kind.name.toLowerCase()}.${a.count ? ` ${a.count} did not fit.` : ""}`);
    } else {
      slots[to] = a;
      slots[from] = b;
      say(b ? `${kind.name} and ${ITEMS[b.id].name.toLowerCase()} swapped places.` : `${kind.name} moved to ${name(to).toLowerCase()}.`);
    }
    selected = to;
    cells.forEach((cell, i) => { cell.tabIndex = i === to ? 0 : -1; });
    render([to]);
  }

  /** Fills open stacks first, then empty bag slots. Returns the slots it touched and what is left over. */
  function add(id, count) {
    const touched = [];
    const { max } = ITEMS[id];
    for (let i = 0; i < TOTAL && count; i++) {
      if (slots[i]?.id !== id || slots[i].count >= max) continue;
      const n = Math.min(count, max - slots[i].count);
      slots[i].count += n;
      count -= n;
      touched.push(i);
    }
    for (let i = 0; i < TOTAL && count; i++) {
      if (slots[i]) continue;
      const n = Math.min(count, max);
      slots[i] = { id, count: n };
      count -= n;
      touched.push(i);
    }
    return { touched, left: count };
  }

  function activate(index) {
    if (held !== null) { move(held, index); return; }
    if (slots[index]) {
      held = index;
      say(`${ITEMS[slots[index].id].name} picked up. Choose a slot for it.`);
    }
    select(index);
  }

  const actions = {
    chest() {
      const loot = [LOOT[chest % LOOT.length], LOOT[(chest + 1) % LOOT.length]];
      chest += 2;
      const results = loot.map(([id, count]) => ({ id, count, ...add(id, count) }));
      const got = results.filter((r) => r.left < r.count).map((r) => `${r.count - r.left} ${ITEMS[r.id].name.toLowerCase()}`);
      say(got.length ? `You got ${got.join(" and ")}.` : "The bag is full. Sort it or stack some items.");
      if (results[0].touched.length) selected = results[0].touched[0];
      render(results.flatMap((r) => r.touched));
    },
    split() {
      const item = slots[selected];
      const free = slots.indexOf(null);
      if (!item || item.count < 2) return;
      if (free < 0) { say("There is no empty slot for the second half."); return; }
      const half = Math.floor(item.count / 2);
      item.count -= half;
      slots[free] = { id: item.id, count: half };
      say(`Split into ${item.count} and ${half}.`);
      render([selected, free]);
    },
    sort() {
      const totals = {};
      slots.slice(0, BAG).forEach((item) => { if (item) totals[item.id] = (totals[item.id] || 0) + item.count; });
      slots.fill(null, 0, BAG);
      let at = 0;
      Object.keys(ITEMS).forEach((id) => {
        for (let left = totals[id] || 0; left > 0; left -= ITEMS[id].max) slots[at++] = { id, count: Math.min(left, ITEMS[id].max) };
      });
      held = null;
      say("Bag sorted. Matching stacks were joined.");
      render(Array.from({ length: at }, (_, i) => i));
    }
  };
  stage.querySelector(".bag-actions").addEventListener("click", (event) => {
    const button = event.target.closest("[data-do]");
    if (!button) return;
    if (button.dataset.do !== "split") held = null;
    actions[button.dataset.do]();
  });

  /* Drag: mouse starts at once, touch after a short hold so the page can still scroll */

  const panel = stage.querySelector(".bag-panel");
  let drag = null;
  let justDragged = false;

  const slotAt = (x, y) => {
    const cell = document.elementFromPoint(x, y)?.closest(".slot");
    return cell && stage.contains(cell) ? Number(cell.dataset.slot) : null;
  };

  function lift() {
    if (!drag || drag.ghost) return;
    held = null;
    drag.ghost = document.createElement("div");
    drag.ghost.className = "slot-ghost";
    drag.ghost.append(drawPicture(slots[drag.from].id));
    drag.ghost.style.width = `${cells[drag.from].offsetWidth}px`;
    document.body.append(drag.ghost);
    cells[drag.from].classList.add("is-lifted");
    follow();
  }

  function follow() {
    drag.ghost.style.transform = `translate(${drag.x}px, ${drag.y}px) translate(-50%, -50%) rotate(-6deg) scale(1.15)`;
    const over = slotAt(drag.x, drag.y);
    cells.forEach((cell, i) => cell.classList.toggle("is-over", i === over && i !== drag.from));
  }

  function endDrag(drop) {
    if (!drag) return;
    clearTimeout(drag.timer);
    const { ghost, from, x, y } = drag;
    drag = null;
    if (!ghost) return;
    ghost.remove();
    justDragged = true;
    setTimeout(() => { justDragged = false; }, 0);
    cells.forEach((cell) => cell.classList.remove("is-over", "is-lifted"));
    const to = drop ? slotAt(x, y) : null;
    if (to === null) render();
    else move(from, to);
  }

  const abort = new AbortController();
  const { signal } = abort;
  panel.addEventListener("pointerdown", (event) => {
    const cell = event.target.closest(".slot");
    if (!cell || event.button > 0 || drag) return;
    const from = Number(cell.dataset.slot);
    if (!slots[from]) return;
    drag = { id: event.pointerId, from, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, touch: event.pointerType !== "mouse" };
    if (drag.touch) drag.timer = setTimeout(lift, 170);
  }, { signal });
  addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    const far = Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > 6;
    if (!drag.ghost && far) {
      if (drag.touch) { endDrag(false); return; }
      lift();
    }
    if (drag?.ghost) follow();
  }, { signal });
  addEventListener("pointerup", (event) => { if (event.pointerId === drag?.id) endDrag(true); }, { signal });
  addEventListener("pointercancel", (event) => { if (event.pointerId === drag?.id) endDrag(false); }, { signal });
  panel.addEventListener("touchmove", (event) => { if (drag?.ghost) event.preventDefault(); }, { signal, passive: false });
  panel.addEventListener("contextmenu", (event) => { if (event.target.closest(".slot")) event.preventDefault(); }, { signal });
  panel.addEventListener("dragstart", (event) => event.preventDefault(), { signal });

  panel.addEventListener("click", (event) => {
    const cell = event.target.closest(".slot");
    if (cell && !justDragged) activate(Number(cell.dataset.slot));
  });
  panel.addEventListener("keydown", (event) => {
    const cell = event.target.closest(".slot");
    if (!cell) return;
    const index = Number(cell.dataset.slot);
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[event.key];
    if (step) {
      event.preventDefault();
      const next = index + step;
      if (next >= 0 && next < TOTAL) select(next, true);
    } else if (event.key === "Escape" && held !== null) {
      held = null;
      say("Put back.");
      render();
    } else if (/^[1-5]$/.test(event.key)) {
      select(BAG + Number(event.key) - 1, true);
    }
  });

  say("Drag items, or tap one and then tap a slot.");
  render();
  view?.resize();

  return {
    destroy() {
      endDrag(false);
      abort.abort();
      view?.destroy();
    }
  };
}
