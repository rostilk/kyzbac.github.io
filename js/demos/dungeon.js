import * as THREE from "three";
import { Blocks, addLights, backOut, blobShadow, clamp, glow, mix, random } from "../3d/blocks.js";
import { Orbit, View, motion, orbitButtons, perspective } from "../3d/stage.js";
import { generate } from "../3d/dungeon-logic.js";

const FLOORS = { start: "#7bd36c", exit: "#ff8a6b", treasure: "#ffd451", room: "#8fc9d4" };
const WALL = "#e8f1f4";
const HALL = "#6fb0bd";
const DROP = 0.5;

let remembered = { seed: 48213, rooms: 12 };

export function mount(stage) {
  const scene = new THREE.Scene();
  addLights(scene, { sun: 2.6, sky: 1.9, from: [-14, 26, 12], extent: 30, size: 2048, groundColor: "#5b8f9b" });
  const camera = perspective(24);
  const level = new THREE.Group();
  scene.add(level);

  const label = "3D dungeon. Rooms joined by hallways, with a green entrance and an orange exit. Arrow keys turn it, plus and minus zoom.";
  const view = new View(stage, { scene, camera, label, interactive: true, update });
  const orbit = new Orbit(view, { yaw: 0.65, pitch: 0.86, distance: 70, min: 20, max: 150 });

  const bar = document.createElement("div");
  bar.className = "demo-bar";
  bar.innerHTML = `
    <button class="btn" type="button">Generate again</button>
    <label class="range">Rooms <input type="range" min="5" max="24" value="${remembered.rooms}"><output>${remembered.rooms}</output></label>
    <p role="status"></p>`;
  stage.append(orbitButtons(orbit), bar);
  const slider = bar.querySelector("input");
  const output = bar.querySelector("output");
  const status = bar.querySelector("p");

  let plan = null;
  let parts = [];
  let trail = null;
  let clock = 0;
  let length = 0;

  function clear() {
    level.traverse((node) => {
      node.geometry?.dispose();
      if (node.material && !node.material.userData.shared) node.material.dispose();
    });
    level.clear();
    parts = [];
    trail = null;
  }

  function build() {
    clear();
    plan = generate(remembered.seed, remembered.rooms);
    const { bounds } = plan;
    level.position.set(-(bounds.x + bounds.w / 2), 0, -(bounds.z + bounds.d / 2));
    let at = 0;
    for (const step of plan.steps) {
      if (step.type === "reject") {
        // Refused spots stay as a short red outline, the way the placement check sees them.
        parts.push({ type: "reject", at, object: ghost(step.room) });
        at += 0.05;
      } else if (step.type === "hall") {
        parts.push({ type: "hall", at, object: hallway(step.hall), alongX: step.hall.w > step.hall.d });
        at += 0.08;
      } else {
        parts.push({ type: "room", at, object: room(step.room, plan.halls) });
        at += 0.12;
      }
    }
    parts.forEach((part) => level.add(part.object));
    trail = walker(plan.path);
    level.add(trail.object);
    length = at + DROP;
    clock = motion.on ? 0 : 99;
    frame();
    const { rooms, halls, rejected } = plan;
    status.textContent = `${rooms.length} rooms, ${halls.length} hallways. ${rejected} ${rejected === 1 ? "spot" : "spots"} refused because something was in the way.`;
    view.invalidate();
  }

  function frame() {
    const { x, z } = level.position;
    orbit.fit(plan.rooms.flatMap((r) => [[r.x + x, 0, r.z + z], [r.x + r.w + x, 0, r.z + z], [r.x + x, 0, r.z + r.d + z], [r.x + r.w + x, 0, r.z + r.d + z], [r.x + x, 1.6, r.z + z]]));
  }

  function update(dt, time) {
    if (!motion.on) clock = 99;
    clock += dt;
    parts.forEach((part) => {
      const t = clamp((clock - part.at) / DROP, 0, 1);
      if (part.type === "reject") {
        part.object.visible = t > 0 && t < 1;
        part.object.material.opacity = (1 - t) * 0.75;
      } else if (part.type === "hall") {
        part.object.visible = t > 0;
        part.object.scale.set(part.alongX ? Math.max(0.01, t) : 1, 1, part.alongX ? 1 : Math.max(0.01, t));
      } else {
        part.object.visible = t > 0;
        part.object.position.y = (1 - backOut(t)) * 7;
      }
    });
    const walking = trail.update(clock - length, time);
    return motion.on && (clock < length + 0.5 || walking);
  }

  bar.querySelector(".btn").addEventListener("click", () => {
    remembered.seed = 10000 + Math.floor(Math.random() * 89999);
    build();
  });
  slider.addEventListener("input", () => {
    remembered.rooms = Number(slider.value);
    output.textContent = slider.value;
    build();
  });

  view.afterFit = () => { if (plan) frame(); };
  view.resize();
  build();

  return { destroy() { clear(); view.destroy(); } };
}

function ghost(r) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(r.w, 1.2, r.d), new THREE.MeshBasicMaterial({ color: "#ff4b2e", transparent: true, opacity: 0.7, depthWrite: false }));
  mesh.position.set(r.x + r.w / 2, 0.6, r.z + r.d / 2);
  return mesh;
}

function hallway(h) {
  const b = new Blocks();
  const alongX = h.w > h.d;
  const n = alongX ? h.w : h.d;
  for (let i = 0; i < n; i++) {
    const k = i + 0.5 - n / 2;
    b.box(alongX ? k : 0, -0.5, alongX ? 0 : k, 1, 0.5, 1, i % 2 ? HALL : mix(HALL, "#ffffff", 0.12), 0.03);
  }
  const mesh = b.mesh();
  mesh.position.set(h.x + h.w / 2, 0, h.z + h.d / 2);
  return mesh;
}

function room(r, halls) {
  const b = new Blocks();
  const floor = FLOORS[r.kind];
  const rng = random(r.x * 71 + r.z * 131 + r.w);
  for (let i = 0; i < r.w; i++) for (let j = 0; j < r.d; j++) {
    b.box(i + 0.5, -0.5, j + 0.5, 1, 0.5, 1, (i + j) % 2 ? floor : mix(floor, "#ffffff", 0.16), 0.03);
  }
  const doors = halls.filter((h) => h.from === r.id || h.to === r.id);
  const open = (x, z) => doors.some((h) => x > h.x - 0.6 && x < h.x + h.w + 0.6 && z > h.z - 0.1 && z < h.z + h.d + 0.1)
    || doors.some((h) => z > h.z - 0.6 && z < h.z + h.d + 0.6 && x > h.x - 0.1 && x < h.x + h.w + 0.1);
  // Low walls sit on the rim, with a gap wherever a hallway arrives.
  for (let i = 0; i < r.w; i++) for (const z of [0, r.d]) {
    if (!open(r.x + i + 0.5, r.z + z)) b.box(i + 0.5, 0, z === 0 ? 0.12 : r.d - 0.12, 1, z === 0 ? 1.0 : 0.42, 0.24, WALL, 0.03);
  }
  for (let j = 0; j < r.d; j++) for (const x of [0, r.w]) {
    if (!open(r.x + x, r.z + j + 0.5)) b.box(x === 0 ? 0.12 : r.w - 0.12, 0, j + 0.5, 0.24, x === 0 ? 1.0 : 0.42, 1, WALL, 0.03);
  }
  const cx = r.w / 2;
  const cz = r.d / 2;
  if (r.kind === "treasure") {
    b.box(cx, 0, cz, 0.9, 0.42, 0.62, "#a8683a").box(cx, 0.42, cz, 0.96, 0.24, 0.68, "#c07f49").box(cx, 0.3, cz + 0.34, 0.2, 0.24, 0.06, "#fff3c4", 0);
  } else if (r.kind === "exit") {
    b.box(cx - 0.6, 0, cz, 0.36, 1.7, 0.42, "#24305a").box(cx + 0.6, 0, cz, 0.36, 1.7, 0.42, "#24305a").box(cx, 1.6, cz, 1.7, 0.36, 0.48, "#24305a").box(cx, 0, cz, 0.84, 1.6, 0.08, "#fff3c4", 0);
  } else if (r.kind === "start") {
    b.box(cx, 0, cz, 1.7, 0.18, 1.7, "#ffffff").box(cx, 0.18, cz, 1.2, 0.14, 1.2, "#d7f2d2");
  } else if (r.w * r.d >= 25) {
    const count = rng.int(1, 3);
    const spots = [[0.75, 0.75], [r.w - 0.75, r.d - 0.75], [r.w - 0.75, 0.75], [0.75, r.d - 0.75]].sort(() => rng() - 0.5);
    spots.slice(0, count).forEach(([x, z], i) => {
      if (i % 2) b.box(x, 0, z, 0.5, 1.25, 0.5, "#dbe7ec").box(x, 1.25, z, 0.66, 0.16, 0.66, "#ffffff");
      else b.box(x, 0, z, 0.66, 0.66, 0.66, "#b97f4a");
    });
  }
  const mesh = b.mesh();
  const group = new THREE.Group();
  mesh.position.set(r.x, 0, r.z);
  group.add(mesh);
  return group;
}

/** A small walker shows that the exit can be reached. */
function walker(path) {
  const object = new THREE.Group();
  const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const total = lengths.reduce((sum, v) => sum + v, 0);
  const at = (distance) => {
    let left = distance;
    for (let i = 0; i < lengths.length; i++) {
      if (left <= lengths[i]) {
        const f = lengths[i] ? left / lengths[i] : 0;
        return [path[i][0] + (path[i + 1][0] - path[i][0]) * f, path[i][1] + (path[i + 1][1] - path[i][1]) * f];
      }
      left -= lengths[i];
    }
    return path[path.length - 1];
  };
  const count = Math.max(1, Math.floor(total / 0.9));
  const dots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.08, 0.26), glow("#111c33"), count);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const [x, z] = at((i + 0.5) * 0.9);
    dots.setMatrixAt(i, matrix.makeTranslation(x, 0.05, z));
  }
  dots.frustumCulled = false;
  const body = new Blocks().box(0, 0, 0, 0.62, 0.5, 0.5, "#2f62f0").box(0, 0.5, 0, 0.7, 0.6, 0.64, "#f2b98a").box(0, 1.02, 0, 0.78, 0.2, 0.72, "#24305a").mesh();
  const hero = new THREE.Group();
  hero.add(body, blobShadow(1.3, 0.35));
  object.add(dots, hero);
  const speed = 7;
  return {
    object,
    update(clock) {
      object.visible = clock > 0;
      if (clock <= 0) return true;
      const walked = Math.min(total, clock * speed);
      dots.count = Math.max(1, Math.min(count, Math.floor(walked / 0.9)));
      const [x, z] = at(walked);
      const moving = walked < total;
      hero.position.set(x, moving ? Math.abs(Math.sin(clock * 12)) * 0.18 : 0.02, z);
      if (moving) {
        const [nx, nz] = at(Math.min(total, walked + 0.4));
        if (nx !== x || nz !== z) hero.rotation.y = Math.atan2(nx - x, nz - z);
      }
      return moving;
    }
  };
}
