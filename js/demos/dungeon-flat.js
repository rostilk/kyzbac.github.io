// Flat map of the same generator, for browsers without 3D graphics.
import { generate } from "../3d/dungeon-logic.js";

const COLORS = { start: "#4f9f41", exit: "#d9482c", treasure: "#e0a800", room: "#5fa3b0" };

export function mount(stage) {
  stage.classList.remove("is-off");
  stage.classList.add("is-flat");
  const map = document.createElement("div");
  map.className = "flat-map";
  const bar = document.createElement("div");
  bar.className = "demo-bar";
  bar.innerHTML = '<button class="btn" type="button">Generate again</button><p role="status"></p>';
  stage.replaceChildren(map, bar);

  function draw() {
    const plan = generate(Math.floor(Math.random() * 1e6), 12);
    const { x, z, w, d } = plan.bounds;
    const rect = (r, fill) => `<rect x="${r.x}" y="${r.z}" width="${r.w}" height="${r.d}" fill="${fill}"/>`;
    map.innerHTML = `<svg viewBox="${x - 1} ${z - 1} ${w + 2} ${d + 2}" role="img" aria-label="Map of a generated dungeon">
      ${plan.halls.map((h) => rect(h, "#9dc5cd")).join("")}${plan.rooms.map((r) => rect(r, COLORS[r.kind])).join("")}
      <polyline points="${plan.path.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#111c33" stroke-width=".3"/></svg>`;
    bar.querySelector("p").textContent = `${plan.rooms.length} rooms, ${plan.halls.length} hallways, ${plan.rejected} spots refused.`;
  }
  bar.querySelector("button").addEventListener("click", draw);
  draw();
}
