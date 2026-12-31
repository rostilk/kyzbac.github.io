import * as THREE from "three";
import { Blocks, addLights, blobShadow, damp, glow, mix, random } from "../3d/blocks.js";
import { Orbit, View, motion, orbitButtons, perspective } from "../3d/stage.js";
import { Figure } from "../3d/figure.js";
import { findPath } from "../3d/path.js";

// # wall, o crate, 1-4 patrol points, S player start, C chest
const MAP = [
  "..............",
  ".1....oo....2.",
  "......oo......",
  "..###....###..",
  "..#C......#...",
  "..#..oo...#...",
  "..####....##..",
  "......oo......",
  ".4..........3.",
  "S............."
];
const W = MAP[0].length;
const D = MAP.length;
const cellAt = (x, z) => MAP[z]?.[x];
const isOpen = (x, z) => { const c = cellAt(x, z); return c !== undefined && c !== "#" && c !== "o"; };
const locate = (mark) => { for (let z = 0; z < D; z++) { const x = MAP[z].indexOf(mark); if (x >= 0) return [x, z]; } return null; };

const STATES = {
  patrol: { name: "Patrol", hint: "Walks between four points.", color: "#ffffff" },
  alert: { name: "Alert", hint: "Saw something. Waits a moment to be sure.", color: "#ffcb2e" },
  chase: { name: "Chase", hint: "Finds a path to you and runs.", color: "#ff5a3c" },
  search: { name: "Search", hint: "Lost you. Looks around the last place it saw you.", color: "#ffcb2e" },
  back: { name: "Return", hint: "Gives up and walks back to its route.", color: "#ffffff" }
};
const ORDER = ["patrol", "alert", "chase", "search", "back"];
const SIGHT = 5.2;
const HALF_ANGLE = 0.62;

export function mount(stage) {
  const scene = new THREE.Scene();
  addLights(scene, { sun: 2.5, sky: 1.9, from: [-7, 13, 7], extent: 11, groundColor: "#93b98a" });
  const camera = perspective(24);
  const world = new THREE.Group();
  world.position.set(-W / 2, 0, -D / 2);
  scene.add(world);
  world.add(buildYard());

  const view = new View(stage, { scene, camera, interactive: true, update, label: "3D yard with a guard, a chest and you. Arrow keys walk. Tap a tile to walk there." });
  const orbit = new Orbit(view, { yaw: 0.42, pitch: 0.88, distance: 34, min: 16, max: 48, keys: false, onTap });

  const panel = document.createElement("div");
  panel.className = "demo-bar npc-bar";
  panel.innerHTML = `
    <ol class="states" aria-label="Guard states">${ORDER.map((key) => `<li data-state="${key}">${STATES[key].name}</li>`).join("")}</ol>
    <p><span class="npc-hint"></span></p>
    <div class="npc-actions"><button class="btn" type="button" data-go>Sneak to the chest</button><button class="tool" type="button" data-reset>Start over</button></div>
    <p class="visually-hidden" role="status"></p>`;
  stage.append(orbitButtons(orbit), panel);
  const hint = panel.querySelector(".npc-hint");
  const status = panel.querySelector("[role=status]");

  const guard = new Figure({ top: "vest", topColor: "#26304d", accent: "#ff7257", hat: "cap", hair: "none", face: "stern", legsColor: "#26304d" });
  const player = new Figure({ topColor: "#7a55c7", hair: "spikes", hairColor: "#ffcb2e", face: "happy", legsColor: "#3a2a5e" });
  guard.group.scale.setScalar(0.72);
  player.group.scale.setScalar(0.66);
  world.add(guard.group, player.group);
  const sign = bubble();
  world.add(sign.group);

  const cone = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
  const RAYS = 26;
  cone.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array((RAYS + 2) * 3), 3));
  cone.geometry.setIndex(Array.from({ length: RAYS }, (_, i) => [0, i + 1, i + 2]).flat());
  cone.frustumCulled = false;
  world.add(cone);

  const dots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.05, 0.16), glow("#111c33"), 60);
  dots.frustumCulled = false;
  world.add(dots);
  const matrix = new THREE.Matrix4();

  const route = ["2", "1", "4", "3"].map(locate);
  const chest = locate("C");
  const centre = ([x, z]) => ({ x: x + 0.5, z: z + 0.5 });
  let npc;
  let hero;
  let clock = 0;
  let pause = 0;
  let round = 0;
  const held = new Set();

  function reset(message) {
    // Each round starts at another corner, so the right moment to go is never the same.
    const from = round++ % route.length;
    const to = (from + 1) % route.length;
    const angle = Math.atan2(route[to][0] - route[from][0], route[to][1] - route[from][1]);
    npc = { ...centre(route[from]), angle, path: [], target: to, state: "", timer: 0, seen: null, phase: 0 };
    hero = { ...centre(locate("S")), angle: 0.6, path: [], phase: 0 };
    enter("patrol");
    if (message) { hint.textContent = message; pause = 1.6; status.textContent = message; }
    view.invalidate();
  }

  function enter(state) {
    if (npc.state === state) return;
    npc.state = state;
    npc.timer = 0;
    npc.path = [];
    panel.querySelectorAll("[data-state]").forEach((node) => node.classList.toggle("is-active", node.dataset.state === state));
    hint.textContent = STATES[state].hint;
    cone.material.color.set(STATES[state].color);
    sign.show(state === "alert" ? "?" : state === "chase" ? "!" : state === "search" ? "?" : "");
  }

  const cellOf = (p) => [Math.floor(p.x), Math.floor(p.z)];

  function travel(actor, goal, speed, dt) {
    const here = cellOf(actor);
    if (!actor.path.length || actor.goal !== goal.join()) {
      actor.goal = goal.join();
      actor.path = (findPath(isOpen, here, goal) || []).slice(1);
      if (!actor.path.length) return true;
    }
    const next = centre(actor.path[0]);
    const dx = next.x - actor.x;
    const dz = next.z - actor.z;
    const gap = Math.hypot(dx, dz);
    const step = speed * dt;
    face(actor, Math.atan2(dx, dz), 9, dt);
    actor.phase += dt * speed * 4.4;
    if (gap <= step) {
      actor.x = next.x;
      actor.z = next.z;
      actor.path.shift();
      return !actor.path.length;
    }
    actor.x += (dx / gap) * step;
    actor.z += (dz / gap) * step;
    return false;
  }

  function face(actor, angle, rate, dt) {
    const turn = Math.atan2(Math.sin(angle - actor.angle), Math.cos(angle - actor.angle));
    actor.angle += turn * (1 - Math.exp(-rate * dt));
  }

  function clear(ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.12);
    for (let i = 1; i < n; i++) if (!isOpen(Math.floor(ax + ((bx - ax) * i) / n), Math.floor(az + ((bz - az) * i) / n))) return false;
    return true;
  }

  function sees() {
    const dx = hero.x - npc.x;
    const dz = hero.z - npc.z;
    const gap = Math.hypot(dx, dz);
    if (gap > SIGHT) return false;
    const off = Math.atan2(dx, dz) - npc.angle;
    return (gap < 0.9 || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < HALF_ANGLE) && clear(npc.x, npc.z, hero.x, hero.z);
  }

  function think(dt) {
    const visible = sees();
    if (visible) npc.seen = cellOf(hero);
    npc.timer += dt;
    npc.moving = false;
    if (npc.state === "patrol") {
      if (visible) return enter("alert");
      if (npc.timer < 0) { npc.angle += Math.sin(clock * 3) * dt * 1.1; return; }
      npc.moving = true;
      if (travel(npc, route[npc.target], 1.5, dt)) { npc.target = (npc.target + 1) % route.length; npc.timer = -0.9; }
    } else if (npc.state === "alert") {
      if (npc.seen) face(npc, Math.atan2(npc.seen[0] + 0.5 - npc.x, npc.seen[1] + 0.5 - npc.z), 7, dt);
      if (npc.timer > 0.75) enter(visible ? "chase" : "search");
    } else if (npc.state === "chase") {
      npc.moving = true;
      if (!visible && npc.timer > 0.6) {
        if (travel(npc, npc.seen, 2.5, dt)) enter("search");
      } else {
        travel(npc, cellOf(hero), 2.5, dt);
      }
      if (Math.hypot(hero.x - npc.x, hero.z - npc.z) < 0.62) reset("Caught. Try waiting behind a wall.");
    } else if (npc.state === "search") {
      if (visible) return enter("chase");
      npc.angle += Math.sin(npc.timer * 2.4) * dt * 2.6;
      if (npc.timer > 2.8) enter("back");
    } else if (npc.state === "back") {
      if (visible) return enter("alert");
      npc.moving = true;
      if (travel(npc, route[npc.target], 1.5, dt)) enter("patrol");
    }
  }

  function steer(dt) {
    hero.moving = false;
    const vx = (held.has("ArrowRight") ? 1 : 0) - (held.has("ArrowLeft") ? 1 : 0);
    const vz = (held.has("ArrowDown") ? 1 : 0) - (held.has("ArrowUp") ? 1 : 0);
    if (vx || vz) {
      hero.path = [];
      hero.goalCell = null;
      const yaw = orbit.now.yaw;
      const dx = vx * Math.cos(yaw) + vz * Math.sin(yaw);
      const dz = -vx * Math.sin(yaw) + vz * Math.cos(yaw);
      const k = (2.1 * dt) / Math.hypot(dx, dz);
      const fits = (x, z) => [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]].every(([ox, oz]) => isOpen(Math.floor(x + ox), Math.floor(z + oz)));
      if (fits(hero.x + dx * k, hero.z)) hero.x += dx * k;
      if (fits(hero.x, hero.z + dz * k)) hero.z += dz * k;
      face(hero, Math.atan2(dx, dz), 12, dt);
      hero.phase += dt * 9;
      hero.moving = true;
    } else if (hero.goalCell) {
      hero.moving = true;
      if (travel(hero, hero.goalCell, 2.1, dt)) hero.goalCell = null;
    }
    const [cx, cz] = cellOf(hero);
    if (cx === chest[0] && cz === chest[1]) {
      reset("You reached the chest without being caught.");
    }
  }

  function drawCone() {
    const attribute = cone.geometry.attributes.position;
    attribute.setXYZ(0, npc.x, 0.05, npc.z);
    for (let i = 0; i <= RAYS; i++) {
      const a = npc.angle - HALF_ANGLE + (i / RAYS) * HALF_ANGLE * 2;
      let r = 0.2;
      while (r < SIGHT && isOpen(Math.floor(npc.x + Math.sin(a) * r), Math.floor(npc.z + Math.cos(a) * r))) r += 0.08;
      attribute.setXYZ(i + 1, npc.x + Math.sin(a) * r, 0.05, npc.z + Math.cos(a) * r);
    }
    attribute.needsUpdate = true;
  }

  function drawPath() {
    const path = npc.state === "chase" || npc.state === "back" ? npc.path : hero.goalCell ? hero.path : [];
    dots.count = Math.min(60, path.length);
    path.slice(0, 60).forEach((cell, i) => { const p = centre(cell); dots.setMatrixAt(i, matrix.makeTranslation(p.x, 0.07, p.z)); });
    dots.instanceMatrix.needsUpdate = true;
  }

  function place(figure, actor, dt) {
    figure.group.position.set(actor.x, 0, actor.z);
    figure.group.rotation.y = actor.angle;
    if (actor.moving) figure.walk(actor.phase, 1);
    else figure.pose({ rate: 10, dt });
  }

  function update(dt, time) {
    // With motion paused the yard only runs while the visitor is walking.
    const active = motion.on || held.size > 0 || Boolean(hero.goalCell);
    if (active) {
      clock += dt;
      pause = Math.max(0, pause - dt);
      if (!pause) { steer(dt); think(dt); }
    }
    place(guard, npc, dt);
    place(player, hero, dt);
    sign.group.position.set(npc.x, 1.75 + Math.sin(time * 6) * 0.04, npc.z);
    sign.group.rotation.y = orbit.now.yaw;
    drawCone();
    drawPath();
    return active;
  }

  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function onTap(event) {
    const box = view.canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera);
    const spot = ray.ray.intersectPlane(ground, new THREE.Vector3());
    if (!spot) return;
    const cell = [Math.floor(spot.x + W / 2), Math.floor(spot.z + D / 2)];
    if (isOpen(...cell)) { hero.goalCell = cell; view.invalidate(); }
  }

  view.canvas.addEventListener("keydown", (event) => {
    if (!event.key.startsWith("Arrow")) return;
    event.preventDefault();
    held.add(event.key);
    view.invalidate();
  });
  view.canvas.addEventListener("keyup", (event) => held.delete(event.key));
  view.canvas.addEventListener("blur", () => held.clear());
  panel.querySelector("[data-go]").addEventListener("click", () => { hero.goalCell = chest; view.invalidate(); });
  panel.querySelector("[data-reset]").addEventListener("click", () => reset());

  const [ex, ez] = [W / 2 + 0.3, D / 2 + 0.3];
  const edge = [[-ex, ez], [ex, ez], [-ex, -ez], [ex, -ez]];
  view.afterFit = () => orbit.fit(edge.flatMap(([x, z]) => [[x, -0.8, z], [x, 1.2, z]]));
  reset();
  view.resize();
  return { destroy() { view.destroy(); } };
}

function bubble() {
  const group = new THREE.Group();
  const marks = {
    "!": new Blocks().box(0, 0.2, 0, 0.16, 0.46, 0.14, "#e5432d", 0.02).box(0, 0, 0, 0.16, 0.13, 0.14, "#e5432d", 0.02).mesh(),
    "?": new Blocks().box(0, 0, 0, 0.13, 0.12, 0.12, "#111c33", 0.02).box(0, 0.18, 0, 0.13, 0.14, 0.12, "#111c33", 0.02).box(0.1, 0.32, 0, 0.13, 0.14, 0.12, "#111c33", 0.02).box(0, 0.46, 0, 0.3, 0.12, 0.12, "#111c33", 0.02).box(-0.13, 0.38, 0, 0.11, 0.12, 0.12, "#111c33", 0.02).mesh()
  };
  Object.values(marks).forEach((mark) => group.add(mark));
  return { group, show(name) { for (const key in marks) marks[key].visible = key === name; } };
}

function buildYard() {
  const b = new Blocks();
  const rng = random(12);
  b.box(W / 2, -0.9, D / 2, W + 0.5, 0.55, D + 0.5, "#7a5234", 0.08);
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const c = cellAt(x, z);
    const paved = z >= 4 && z <= 5 && x > 2 && x < 10;
    const tone = paved ? "#e9e2cf" : "#56a94a";
    b.box(x + 0.5, -0.4, z + 0.5, 1, 0.4, 1, (x + z) % 2 ? tone : mix(tone, "#ffffff", 0.1), 0.025);
    if (c === "#") {
      b.box(x + 0.5, 0, z + 0.5, 1, 0.95, 1, rng.pick(["#f3f6fa", "#e4eaf2"]), 0.05).box(x + 0.5, 0.95, z + 0.5, 1.06, 0.16, 1.06, "#ff7a5c", 0.03);
    } else if (c === "o") {
      const h = 0.72 + rng() * 0.35;
      b.box(x + 0.5, 0, z + 0.5, 0.9, h, 0.9, "#b97f4a", 0.05).box(x + 0.5, h * 0.42, z + 0.5, 0.94, 0.12, 0.94, "#8a5a3a", 0.02);
    } else if ("1234".includes(c)) {
      b.box(x + 0.5, 0, z + 0.5, 0.62, 0.05, 0.62, "#ffffff", 0.02);
    } else if (c === "C") {
      b.box(x + 0.5, 0, z + 0.4, 0.74, 0.34, 0.5, "#a8683a").box(x + 0.5, 0.34, z + 0.4, 0.8, 0.2, 0.56, "#ffcb2e");
    }
  }
  const tree = (x, z) => b.box(x, 0, z, 0.26, 0.6, 0.26, "#8a5a3a").box(x, 0.5, z, 0.9, 0.55, 0.9, "#3f9f4a").box(x, 1.0, z, 0.6, 0.45, 0.6, "#55b355");
  tree(13.4, 5.6); tree(0.6, 5.4); tree(12.6, 0.4);
  return b.mesh();
}
