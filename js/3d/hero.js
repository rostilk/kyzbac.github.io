import * as THREE from "three";
import { Blocks, addLights, block, clamp, damp, easeOut, glow, lerp, mix, random } from "./blocks.js";
import { View, motion } from "./stage.js";
import { Figure } from "./figure.js";
import { buildRoom, ROOM_HEIGHT, ROOM_DEPTH } from "./hero-rooms.js";

const EARTH = ["#1c2747", "#202c50", "#182241", "#243158"];
const GRASS = ["#5fc24f", "#57b848", "#67ca57"];
const EYE_HEIGHT = 3.2;
const eyeDistance = (layout) => Math.max(17, layout.width * 1.25);

export function mountHero({ host, copy, ground, rooms, onReady }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  camera.matrixAutoUpdate = true;
  const { light } = addLights(scene, { sun: 2.3, sky: 2.25, from: [-5, 4.6, 15], size: 2048, groundColor: "#b4bee6" });
  const eye = { x: 0, y: 3, z: 18 };
  const pointer = { x: 0, y: 0 };
  let layout = null;
  let world = null;
  let covered = 0;
  let coverGoal = 0;
  let age = 0;

  function measure() {
    const box = host.getBoundingClientRect();
    const top = ground.getBoundingClientRect().top - box.top;
    const first = rooms[0].element.getBoundingClientRect();
    const unit = first.height / ROOM_HEIGHT;
    const middle = box.left + box.width / 2;
    const words = document.createRange();
    words.selectNodeContents(copy.querySelector("h1"));
    const title = words.getBoundingClientRect();
    const lastButton = copy.querySelector(".actions").lastElementChild.getBoundingClientRect();
    return {
      phone: matchMedia("(max-width: 760px)").matches,
      title: { right: (title.right - middle) / unit, top: (box.top + top - title.top) / unit, bottom: (box.top + top - title.bottom) / unit },
      buttonsRight: (lastButton.right - middle) / unit,
      unit,
      width: box.width / unit,
      up: top / unit,
      down: (box.height - top) / unit,
      rooms: rooms.map((room) => {
        const r = room.element.getBoundingClientRect();
        return { x: (r.left - box.left + r.width / 2 - box.width / 2) / unit, y: -(r.bottom - box.top - top) / unit, w: r.width / unit, h: r.height / unit };
      })
    };
  }

  function build() {
    const next = measure();
    if (!Number.isFinite(next.unit) || next.unit <= 0) return;
    const same = layout && Math.abs(next.width - layout.width) < 0.02 && Math.abs(next.down - layout.down) < 0.02;
    layout = next;
    if (same) return;
    if (world) {
      world.group.removeFromParent();
      world.free();
    }
    world = buildWorld(layout, rooms);
    scene.add(world.group);
    const cam = light.shadow.camera;
    cam.left = -layout.width / 2 - 4;
    cam.right = layout.width / 2 + 4;
    cam.top = 9;
    cam.bottom = -layout.down - 2;
    cam.updateProjectionMatrix();
    eye.z = eyeDistance(layout);
  }

  function frameCamera() {
    const near = 1;
    const k = near / eye.z;
    const half = layout.width / 2;
    camera.near = near;
    camera.position.set(eye.x, eye.y, eye.z);
    camera.projectionMatrix.makePerspective((-half - eye.x) * k, (half - eye.x) * k, (layout.up - eye.y) * k, (-layout.down - eye.y) * k, near, 90);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  const view = new View(host, {
    scene,
    camera,
    onResize() { build(); if (layout) frameCamera(); },
    update(dt, time) {
      if (!layout) return false;
      const live = motion.on;
      const scrolled = clamp(scrollY / Math.max(1, host.clientHeight), 0, 1);
      const goalX = live ? pointer.x * layout.width * 0.2 : 0;
      const goalY = live ? lerp(EYE_HEIGHT, -layout.down * 1.5, scrolled) - pointer.y * 1.8 : 2.6;
      eye.x = live ? damp(eye.x, goalX, 5, dt) : goalX;
      eye.y = live ? damp(eye.y, goalY, 7, dt) : goalY;
      covered = live ? damp(covered, coverGoal, 3.2, dt) : coverGoal;
      if (Math.abs(covered - coverGoal) < 0.002) covered = coverGoal;
      age = live ? age + dt : 99;
      world.update({ dt, time, live, covered, age });
      frameCamera();
      const settling = Math.abs(eye.x - goalX) + Math.abs(eye.y - goalY) > 0.004 || covered !== coverGoal;
      return live || settling;
    }
  });

  const abort = new AbortController();
  if (matchMedia("(hover: hover)").matches) {
    addEventListener("pointermove", (event) => {
      pointer.x = (event.clientX / innerWidth) * 2 - 1;
      pointer.y = (event.clientY / innerHeight) * 2 - 1;
    }, { passive: true, signal: abort.signal });
  }
  rooms.forEach((room, i) => {
    const set = (value) => () => { if (world) world.hover(i, value); view.invalidate(); };
    room.element.addEventListener("pointerenter", set(true), { signal: abort.signal });
    room.element.addEventListener("pointerleave", set(false), { signal: abort.signal });
    room.element.addEventListener("focus", set(true), { signal: abort.signal });
    room.element.addEventListener("blur", set(false), { signal: abort.signal });
  });

  view.resize();
  requestAnimationFrame(() => onReady?.());

  return {
    cover(value) { coverGoal = value ? 1 : 0; view.invalidate(); },
    destroy() { abort.abort(); world?.free(); view.destroy(); }
  };
}

function buildWorld(layout, rooms) {
  const group = new THREE.Group();
  const rng = random(77);
  const animated = [];
  const half = layout.width / 2 + 1.5;

  group.add(earthFront(layout, half, rng), surface(half, rng));

  const built = layout.rooms.map((place, i) => {
    const room = buildRoom(rooms[i], place);
    room.group.position.set(place.x, place.y, 0);
    group.add(room.group);
    return room;
  });

  const facade = buildFacade(layout, rng);
  group.add(facade.mesh);

  const level = buildLevel(layout);
  group.add(level.group);
  animated.push(level.update);

  const hovered = rooms.map(() => false);
  return {
    group,
    hover(i, value) { hovered[i] = value; },
    update({ dt, time, live, covered, age }) {
      animated.forEach((run) => run(dt, time, live));
      facade.update(covered);
      built.forEach((room, i) => {
        room.group.visible = covered < 0.99;
        const lit = clamp((age - 0.25 - i * 0.16) / 0.5, 0, 1);
        room.update({ dt, time: time + i * 1.7, live: live && covered < 0.95 && lit > 0, lit: easeOut(lit), hover: hovered[i] });
      });
    },
    free() {
      const seen = new Set();
      group.traverse((node) => {
        if (node.geometry && !seen.has(node.geometry)) { seen.add(node.geometry); node.geometry.dispose(); }
        [].concat(node.material || []).forEach((m) => { if (!m.userData.shared) m.dispose(); });
      });
    }
  };
}

function earthFront(layout, half, rng) {
  const b = new Blocks();
  const holes = layout.rooms.map((r) => ({ x0: r.x - r.w / 2, x1: r.x + r.w / 2, y0: r.y, y1: r.y + r.h }));
  const lines = [...new Set([-0.3, -layout.down - 0.4, ...holes.flatMap((h) => [h.y0, h.y1])].map((v) => +v.toFixed(3)))].sort((a, c) => c - a);
  const lowest = Math.min(...holes.map((h) => h.y0));
  const ores = ["#ffcb2e", "#ff7257", "#7fd3e8", "#ffb3c7"];
  for (let i = 0; i < lines.length - 1; i++) {
    const count = Math.max(1, Math.round((lines[i] - lines[i + 1]) / 0.55));
    const h = (lines[i] - lines[i + 1]) / count;
    for (let row = 0; row < count; row++) {
      const y = lines[i] - (row + 1) * h;
      const gaps = holes.filter((o) => y + h / 2 > o.y0 && y + h / 2 < o.y1).sort((a, c) => a.x0 - c.x0);
      let x = -half;
      for (const gap of [...gaps, { x0: half, x1: half }]) {
        while (gap.x0 - x > 0.01) {
          const room = gap.x0 - x;
          let w = 0.5 + rng() * 1.3;
          if (room - w < 0.4) w = room;
          const ore = w > 0.5 && w < 0.95 && gaps.length === 0 && y > lowest && rng() < 0.12;
          b.box(x + w / 2, y, -0.4 + rng() * 0.07, w, h, 0.8, ore ? rng.pick(ores) : rng.pick(EARTH), 0.045);
          x += w;
        }
        x = gap.x1;
      }
    }
  }
  b.box(0, -layout.down - 1, -ROOM_DEPTH - 1.4, half * 2 + 6, layout.down + 0.6, 0.4, "#141c36", 0);
  return b.mesh();
}

function surface(half, rng) {
  const b = new Blocks();
  b.box(0, -0.34, -2.9, half * 2 + 6, 0.33, 5.8, GRASS[1], 0);
  for (let x = -half; x < half; x += 0.5) {
    const drop = rng.pick([0.04, 0.12, 0.12, 0.24]);
    b.box(x + 0.25, -0.34 - drop, 0.02, 0.5, drop + 0.36, 0.34, rng.pick(GRASS), 0.03);
  }
  for (let i = 0; i < 46; i++) {
    const w = 0.4 + rng() * 1.1;
    b.box((rng() * 2 - 1) * half, -0.03, -0.6 - rng() * 4.6, w, 0.05, w * 0.7, rng.pick(GRASS), 0);
  }
  return b.mesh();
}

function buildFacade(layout, rng) {
  const cells = [];
  layout.rooms.forEach((r) => {
    const cols = Math.max(3, Math.round(r.w / 0.85));
    const rows = 4;
    for (let c = 0; c < cols; c++) for (let row = 0; row < rows; row++) {
      cells.push({ x: r.x - r.w / 2 + ((c + 0.5) * r.w) / cols, y: r.y + ((row + 0.5) * r.h) / rows, w: r.w / cols, h: r.h / rows, delay: rng() * 0.55 });
    }
  });
  const base = new Blocks().box(0, -0.5, 0, 1, 1, 1, "#ffffff", 0.05).geometry();
  const material = new THREE.MeshLambertMaterial();
  const mesh = new THREE.InstancedMesh(base, material, cells.length);
  const color = new THREE.Color();
  cells.forEach((_, i) => mesh.setColorAt(i, color.set(rng.pick(EARTH))));
  mesh.frustumCulled = false;
  mesh.visible = false;
  const matrix = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const euler = new THREE.Euler();
  let shown = -1;
  return {
    mesh,
    update(covered) {
      if (covered === shown) return;
      shown = covered;
      mesh.visible = covered > 0.001;
      mesh.castShadow = covered > 0.5;
      cells.forEach((cell, i) => {
        const t = easeOut(clamp((covered - cell.delay * 0.6) / 0.6, 0, 1));
        const away = 1 - t;
        spot.set(cell.x, cell.y - away * 0.5, -0.32 + away * 1.6);
        turn.setFromEuler(euler.set(away * 1.4, away * 0.6, 0));
        size.set(cell.w * t + 0.0001, cell.h * t + 0.0001, 0.6 * t + 0.0001);
        mesh.setMatrixAt(i, matrix.compose(spot, turn, size));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

function buildLevel(layout) {
  const group = new THREE.Group();
  const narrow = layout.phone;
  const scale = (narrow ? 23 : clamp((layout.width * layout.unit) / 46, 24, 40)) / layout.unit;
  const reach = layout.width / 2 / scale;
  group.scale.setScalar(scale);
  const b = new Blocks();
  const tree = (x, z, s = 1, tone = "#3f9f4a") => b.box(x, 0, z, 0.4 * s, 0.9 * s, 0.4 * s, "#8a5a3a").box(x, 0.8 * s, z, 1.5 * s, 0.8 * s, 1.5 * s, tone).box(x, 1.55 * s, z, 1.0 * s, 0.7 * s, 1.0 * s, mix(tone, "#a7e07a", 0.3));

  const towerX = reach - (narrow ? 3 : 6.4);
  const stone = ["#eef2f8", "#dfe6f0", "#d3dcea"];
  const rng = random(5);
  for (let row = 0; row < 6; row++) for (let i = 0; i < 3; i++) b.box(towerX - 1 + i, row * 0.72, -3.2, 1, 0.72, 3, rng.pick(stone), 0.05);
  for (const dx of [-1.55, -0.5, 0.55, 1.6]) for (const dz of [-1.7, -3.2, -4.7]) b.box(towerX + dx, 4.3, dz, 0.62, 0.62, 0.62, "#ffffff");
  b.box(towerX, 4.25, -3.2, 3.7, 0.22, 3.6, "#ff7257");
  b.box(towerX, 0, -1.66, 1.1, 1.7, 0.2, "#7a4b2a").box(towerX, 1.7, -1.62, 1.4, 0.24, 0.3, "#ffcb2e");
  b.box(towerX - 0.9, 2.6, -1.66, 0.4, 0.7, 0.12, "#2b3a66", 0).box(towerX + 0.9, 2.6, -1.66, 0.4, 0.7, 0.12, "#2b3a66", 0);
  b.box(towerX, 4.4, -3.2, 0.14, 2.3, 0.14, "#8a5a3a");

  const pads = [];
  if (!narrow) {
    const colors = ["#ffcb2e", "#ff7257", "#2f62f0", "#ffb3c7", "#18a999"];
    const clear = layout.buttonsRight / scale + 1.3;
    const spots = [0, 1, 2, 3, 4].map((i) => towerX - 13.4 + i * 2.25);
    spots.filter((x, i) => x > clear || i > 2).forEach((x, i) => {
      const y = 0.35 + i * 0.72;
      pads.push([x, y + 0.42, -2.6]);
      b.box(x, y, -2.6, 1.5, 0.42, 1.5, colors[i], 0.06);
    });
  } else {
    pads.push([-reach + 2, 0, -1.4], [-reach + 5, 0, -1.4], [towerX - 3, 0, -1.4]);
  }

  tree(towerX + 3.3, -2.4, 1.1);
  tree(towerX - 3.4, -4.8, 1.25, "#48a84f");
  if (!narrow) { tree(towerX + 5.2, -4.4, 1.3, "#55b355"); }
  for (let i = 0; i < (narrow ? 5 : 16); i++) {
    const x = -reach + rng() * reach * 2;
    b.box(x, 0, -0.9 - rng() * 1.2, 0.14, 0.2, 0.14, "#3f9f4a", 0).box(x, 0.2, -1, 0.2, 0.16, 0.2, rng.pick(["#ffffff", "#ffcb2e", "#ff7257"]), 0);
  }
  group.add(b.mesh());

  const flag = block(1.3, 0.8, 0.1, "#2f62f0");
  flag.position.set(towerX + 0.75, 5.8, -3.2);
  group.add(flag);

  const clouds = [];
  const depth = 5;
  const eyeZ = eyeDistance(layout);
  const shrink = eyeZ / (eyeZ + depth * scale);
  const from = layout.title.right / scale + 3.6 * shrink;
  const to = Math.max(from, reach - 1.9 * shrink);
  const low = layout.title.bottom / scale + 0.3;
  const high = Math.max(low, layout.title.top / scale - 1.2 * shrink);
  const rest = EYE_HEIGHT / scale;
  const sky = (across, up) => [lerp(from, to, across) / shrink, rest + (lerp(low, high, up) - rest) / shrink, -depth];
  const spots = narrow ? [[-0.5 * reach, 6.4, -4], [0.12 * reach, 5, -4]] : [sky(0.1, 0.1), sky(0.5, 0.95), sky(1, 0.35)];
  spots.forEach(([x, y, z], i) => {
    const cloud = new Blocks().box(0, 0, 0, 3.4, 0.7, 1.6, "#ffffff", 0.08).box(0.5, 0.55, 0, 1.9, 0.7, 1.3, "#ffffff", 0.08).box(-1.3, 0.15, 0.2, 1.4, 0.6, 1.2, "#f4f9ff", 0.08)
      .mesh({ material: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#8fb4d6", emissiveIntensity: 0.45 }), cast: false, receive: false });
    cloud.position.set(x, y, z);
    group.add(cloud);
    clouds.push({ cloud, x: cloud.position.x, speed: 0.11 + i * 0.04 });
  });

  const runner = new Figure({ topColor: "#ff7257", legsColor: "#26304d", hat: "cap", accent: "#ffcb2e", hair: "none" });
  runner.group.scale.setScalar(0.92);
  group.add(runner.group);

  const HOP = 0.95;
  return {
    group,
    update(dt, time, live) {
      clouds.forEach(({ cloud, x, speed }) => { cloud.position.x = x + (live ? Math.sin(time * speed) * 1.6 : 0); });
      flag.rotation.y = live ? Math.sin(time * 3) * 0.16 : 0;
      const legs = (pads.length - 1) * 2;
      const step = live ? (time / HOP) % legs : 0;
      const i = Math.floor(step);
      const at = (n) => pads[n < pads.length ? n : legs - n];
      const from = at(i);
      const to = at((i + 1) % legs);
      const f = clamp((step - i) * 1.5 - 0.35, 0, 1);
      runner.group.position.set(lerp(from[0], to[0], f), lerp(from[1], to[1], f) + Math.sin(f * Math.PI) * 1.15, from[2]);
      runner.group.rotation.y = damp(runner.group.rotation.y, to[0] >= from[0] ? 1.25 : -1.25, 10, dt);
      if (f > 0 && f < 1) runner.pose({ legs: 0.5, armL: -2.4, armR: -2.4, bob: 0.04, rate: 18, dt });
      else runner.pose({ legs: 0, armL: 0.1, armR: 0.1, bob: 0, rate: 14, dt });
    }
  };
}
