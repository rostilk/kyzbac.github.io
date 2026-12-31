import * as THREE from "three";
import { Blocks, backOut, block, clamp, damp, glow, lerp, mix, random } from "./blocks.js";
import { Figure } from "./figure.js";
import { generate } from "./dungeon-logic.js";

export const ROOM_HEIGHT = 3.2;
export const ROOM_DEPTH = 3.4;

const INK = "#161f38";
const WHITE = "#f7f9fd";

/** One lit room. `demo` picks what happens inside; anything unknown gets a plain display room. */
export function buildRoom({ demo, color }, { w, h }) {
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const shell = new Blocks();
  const wall = mix(color, "#ffffff", 0.24);
  const side = mix(color, "#ffffff", 0.05);
  const floor = mix(color, INK, 0.22);
  const D = ROOM_DEPTH;
  shell.box(0, 0, -D, w, h, 0.2, wall, 0);
  const inset = 0.82; // the shell starts right behind the earth blocks
  const mid = -(D + inset) / 2;
  shell.box(-w / 2 - 0.1, 0, mid, 0.2, h, D - inset, side, 0).box(w / 2 + 0.1, 0, mid, 0.2, h, D - inset, side, 0);
  shell.box(0, h, mid, w + 0.4, 0.2, D - inset, mix(color, INK, 0.2), 0);
  shell.box(0, -0.2, mid, w + 0.4, 0.2, D - inset, floor, 0);
  const tiles = Math.max(3, Math.round(w / 0.8));
  for (let i = 0; i < tiles; i++) for (let j = 0; j < 4; j++) {
    if ((i + j) % 2) shell.box(-w / 2 + ((i + 0.5) * w) / tiles, -0.01, -D + 0.45 + j * 0.8, w / tiles, 0.03, 0.8, mix(floor, "#ffffff", 0.08), 0);
  }
  const room = { w, h, group, shell, color, material };
  const run = (SCENES[demo] || SCENES.plain)(room);
  group.add(shell.mesh({ material }));

  return {
    group,
    update({ dt, time, live, lit, hover }) {
      const glowTo = lerp(0.22, 1, lit) + (hover ? 0.14 : 0);
      const level = live ? damp(material.color.r, glowTo, 12, dt) : glowTo;
      material.color.setScalar(level);
      run({ dt, time, live, lit: live ? backOut(lit) : 1, hover });
    }
  };
}

const SCENES = {
  plain({ shell, group, color }) {
    shell.box(0, 0, -1.7, 1.5, 0.5, 1.5, WHITE);
    const cube = block(0.95, 0.95, 0.95, mix(color, "#ffffff", 0.5));
    cube.position.set(0, 0.8, -1.7);
    group.add(cube);
    return ({ time, live, lit }) => { cube.rotation.y = live ? time * 0.8 : 0.6; cube.scale.setScalar(Math.max(0.01, lit)); };
  },

  quickcomplete({ shell, group, w, color }) {
    const z = -2.95;
    const sw = Math.min(w * 0.5, 2.7);
    const sx = -w / 2 + sw / 2 + 0.16;
    const fork = w < 3.6 ? 0.3 : 0.42;
    shell.box(sx, 0.95, z, sw, 1.75, 0.16, INK, 0.05).box(sx, 0, z + 0.4, sw * 0.95, 0.8, 0.9, WHITE).box(sx, 0.8, z + 0.75, sw * 0.6, 0.06, 0.34, "#c9d3e4", 0.02);
    const lines = [];
    const rng = random(9);
    for (let row = 0; row < 5; row++) {
      let x = sx - sw / 2 + 0.22 + (row % 3 ? 0.22 : 0);
      for (let k = 0; k < 2 + (row % 2); k++) {
        const len = 0.24 + rng() * sw * 0.16;
        const bar = block(len, 0.13, 0.05, ["#ffcb2e", "#7fd3e8", "#ff8d76", "#f7f9fd"][(row + k) % 4], 0);
        bar.position.set(x + len / 2, 2.32 - row * 0.29, z + 0.11);
        bar.castShadow = false;
        group.add(bar);
        lines.push({ bar, at: lines.length });
        x += len + 0.1;
      }
    }
    const tx = Math.min(w / 2 - fork - 0.3, sx + sw / 2 + 0.95);
    const nodes = [[tx, 2.45], [tx - fork, 1.75], [tx + fork, 1.75], [tx - fork, 1.05], [tx + fork, 1.05]];
    shell.box(tx, 2.05, z + 0.12, 0.07, 0.5, 0.05, INK, 0).box(tx, 2.05, z + 0.12, fork * 2 + 0.07, 0.07, 0.05, INK, 0);
    [-fork, fork].forEach((dx) => shell.box(tx + dx, 1.2, z + 0.12, 0.07, 0.9, 0.05, INK, 0));
    const cubes = nodes.map(([x, y], i) => {
      const cube = block(fork * 0.9, fork * 0.9, fork * 0.9, i ? WHITE : "#ff7257");
      cube.position.set(x, y - fork * 0.45, z + 0.24);
      group.add(cube);
      return cube;
    });
    return ({ time, live, lit }) => {
      const beat = live ? (time * 2.4) % (lines.length + 5) : 99;
      lines.forEach(({ bar, at }) => {
        const t = clamp(beat - at, 0, 1);
        bar.visible = t > 0;
        bar.scale.x = Math.max(0.01, t);
      });
      const active = live ? Math.floor(time * 1.2) % cubes.length : 3;
      cubes.forEach((cube, i) => cube.scale.setScalar(Math.max(0.01, lit * (i === active ? 1.32 : 1))));
    };
  },

  combat({ shell, group, w }) {
    const reach = Math.min(1.05, w * 0.24);
    shell.box(0, 0, -1.75, Math.min(w - 0.4, 4), 0.16, 2.2, "#fff0ea").box(0, 2.6, -3.2, 1.7, 0.4, 0.12, WHITE).box(-0.42, 2.7, -3.12, 0.72, 0.2, 0.06, "#c92f1b", 0);
    const hero = new Figure({ top: "armor", topColor: "#2f62f0", accent: "#ffcb2e", hair: "none", hat: "helmet", face: "stern" });
    const sword = new Blocks().box(0, -0.06, 0.1, 0.12, 0.12, 0.34, "#7a4b2a").box(0, -0.12, 0.3, 0.12, 0.26, 0.08, "#ffcb2e").box(0, -0.07, 0.86, 0.08, 0.15, 1.05, "#e6edf6").mesh();
    hero.hold(sword);
    hero.group.position.set(-reach, 0.16, -1.7);
    hero.group.rotation.y = 1.35;
    const dummy = new Blocks().box(0, 0, 0, 0.8, 0.14, 0.8, "#7a4b2a").box(0, 0.1, 0, 0.18, 0.8, 0.18, "#8a5a3a").box(0, 0.72, 0, 0.72, 0.78, 0.44, "#f4d9a8").box(0, 1.46, 0, 0.5, 0.46, 0.46, "#f4d9a8").box(0, 1.02, 0.23, 0.3, 0.3, 0.04, "#c92f1b", 0).mesh();
    const post = new THREE.Group();
    post.add(dummy);
    post.position.set(reach, 0.16, -1.7);
    post.rotation.y = -1.3;
    group.add(hero.group, post);
    const sparks = [0, 1, 2, 3, 4].map(() => { const s = block(0.14, 0.14, 0.14, "#ffcb2e", 0); s.castShadow = false; s.visible = false; group.add(s); return s; });
    return ({ time, live, dt, lit }) => {
      hero.group.scale.setScalar(Math.max(0.01, lit * 0.95));
      if (!live) { hero.pose({ armR: -1.5, lean: 0.12, legs: 0.3 }); return; }
      const t = time % 1.7;
      const wind = t < 0.35;
      const strike = t >= 0.35 && t < 0.75;
      hero.pose({ armR: wind ? -2.7 : strike ? -0.55 : -1.1, twist: wind ? -0.5 : strike ? 0.55 : 0, lean: strike ? 0.24 : 0, legs: strike ? 0.5 : 0.12, armL: strike ? 0.6 : 0, rate: wind ? 12 : 26, dt });
      const since = t - 0.44;
      post.rotation.x = since > 0 ? Math.exp(-since * 4) * Math.sin(since * 22) * 0.3 : 0;
      sparks.forEach((s, i) => {
        const f = since / 0.42;
        s.visible = f > 0 && f < 1;
        if (!s.visible) return;
        const angle = -0.9 + i * 0.75;
        s.position.set(reach - 0.35 + Math.cos(angle) * f * 1.1, 1.3 + Math.sin(angle) * f * 0.9 - f * f * 0.5, -1.35);
        s.scale.setScalar(1 - f * 0.8);
      });
    };
  },

  dungeon({ shell, group, w }) {
    const tw = Math.min(w - 0.5, 3.9);
    shell.box(0, 0, -1.75, tw * 0.86, 0.5, 2.0, "#0d2a32").box(0, 0.5, -1.75, tw, 0.16, 2.5, "#e7eef2");
    const map = new THREE.Group();
    map.position.set(0, 0.7, -1.75);
    group.add(map);
    let pieces = [];
    let seed = 3;
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const tones = { start: "#6fd06a", exit: "#ff7257", treasure: "#ffcb2e", room: "#9fd4dd" };
    function lay() {
      pieces.forEach((p) => { p.mesh.geometry.dispose(); p.mesh.removeFromParent(); });
      const plan = generate(seed, 8);
      const { bounds: B } = plan;
      const k = Math.min((tw - 0.5) / B.w, 2.2 / B.d);
      const place = (r, color, height) => {
        const mesh = new Blocks().box(0, 0, 0, r.w * k - 0.02, height, r.d * k - 0.02, color, 0.025).mesh({ material });
        mesh.position.set((r.x + r.w / 2 - B.x - B.w / 2) * k, 0, (r.z + r.d / 2 - B.z - B.d / 2) * k);
        map.add(mesh);
        return mesh;
      };
      pieces = plan.steps.filter((s) => s.type !== "reject").map((s) => ({ mesh: s.type === "hall" ? place(s.hall, "#5f98a6", 0.1) : place(s.room, tones[s.room.kind], s.room.kind === "room" ? 0.26 : 0.4) }));
    }
    lay();
    let local = 0;
    return ({ dt, live, lit }) => {
      if (!live) { pieces.forEach((p) => { p.mesh.scale.setScalar(1); p.mesh.position.y = 0; }); return; }
      local += dt * lit;
      if (local > 6) { local = 0; seed += 1; lay(); }
      pieces.forEach((p, i) => {
        const t = clamp((local - i * 0.13) / 0.35, 0, 1);
        const out = clamp((local - 5.5) / 0.4, 0, 1);
        p.mesh.scale.setScalar(Math.max(0.01, t * (1 - out)));
        p.mesh.position.y = (1 - backOut(t)) * 1.1;
      });
    };
  },

  npc({ shell, group, w }) {
    const span = Math.max(0.6, w / 2 - 0.85);
    shell.box(-w / 2 + 0.42, 0, -2.75, 0.75, 0.75, 0.75, "#a8703f").box(-w / 2 + 0.42, 0.75, -2.75, 0.55, 0.55, 0.55, "#b97f4a").box(w / 2 - 0.4, 0, -2.8, 0.65, 0.95, 0.65, "#a8703f");
    for (let x = -w / 2 + 0.5; x < w / 2; x += 0.55) shell.box(x, 0, -1.55, 0.22, 0.04, 0.22, WHITE, 0);
    const guard = new Figure({ top: "vest", topColor: "#26304d", accent: "#ff7257", hat: "cap", hair: "none", face: "stern", legsColor: "#26304d" });
    guard.group.position.set(0, 0, -1.55);
    group.add(guard.group);
    const cone = new THREE.Mesh(new THREE.CircleGeometry(1.9, 18, Math.PI / 2 - 0.5, 1), glow("#fff3a8", 0.55));
    cone.rotation.x = -Math.PI / 2;
    cone.rotation.z = Math.PI;
    cone.position.set(0, 0.06, 0.1);
    guard.group.add(cone);
    const sneak = new Figure({ topColor: "#8a5cd0", hair: "spikes", hairColor: "#ffcb2e", face: "happy" });
    sneak.group.scale.setScalar(0.8);
    sneak.group.position.set(w / 2 - 0.42, 0, -2.9);
    group.add(sneak.group);
    return ({ time, live, dt, lit }) => {
      guard.group.scale.setScalar(Math.max(0.01, lit));
      if (!live) { guard.group.rotation.y = 0.6; guard.pose({}); return; }
      const cycle = 7;
      const t = time % cycle;
      const right = t < cycle / 2;
      const f = clamp(((t % (cycle / 2)) - 0.6) / (cycle / 2 - 0.9), 0, 1);
      guard.group.position.x = right ? lerp(-span, span, f) : lerp(span, -span, f);
      guard.group.rotation.y = damp(guard.group.rotation.y, right ? Math.PI / 2 - 0.35 : -Math.PI / 2 + 0.35, 6, dt);
      if (f > 0 && f < 1) guard.walk(time * 7, 1); else guard.pose({ head: Math.sin(time * 3) * 0.6, rate: 8, dt });
      sneak.group.position.y = damp(sneak.group.position.y, right ? 0 : 0.62, 7, dt);
      sneak.pose({ head: -0.5, armL: -2.2, armR: -2.2, rate: 8, dt });
    };
  },

  customizer({ shell, group, w }) {
    const mx = Math.min(w / 2 - 0.55, 1.7);
    shell.box(0, 0, -1.8, 1.9, 0.28, 1.9, WHITE, 0.07).box(0, 0.28, -1.8, 1.5, 0.08, 1.5, "#ffcb2e", 0.02);
    shell.box(mx, 0.5, -3.05, 0.9, 2.1, 0.14, WHITE).box(mx, 0.62, -2.96, 0.7, 1.86, 0.03, "#bfe3f5", 0);
    shell.box(-mx, 2.1, -2.9, 1.0, 0.1, 0.5, "#7a4b2a").box(-mx, 1.2, -2.9, 1.0, 0.1, 0.5, "#7a4b2a");
    shell.box(-mx - 0.22, 2.2, -2.85, 0.34, 0.26, 0.34, "#2f62f0").box(-mx + 0.22, 2.2, -2.85, 0.3, 0.2, 0.3, "#e5432d").box(-mx, 1.3, -2.85, 0.46, 0.3, 0.34, "#18a999");
    const looks = [
      { hat: "none", hair: "long", hairColor: "#e5432d", topColor: "#2f62f0", back: "none", top: "hoodie", face: "happy" },
      { hat: "wizard", hair: "none", topColor: "#7a55c7", back: "cape", accent: "#ffcb2e", top: "tee", face: "calm" },
      { hat: "helmet", hair: "none", top: "armor", accent: "#e5432d", back: "sword", face: "stern" },
      { hat: "cap", hair: "none", topColor: "#18a999", top: "vest", accent: "#f7f9fd", back: "pack", face: "shades" }
    ];
    const model = new Figure(looks[0]);
    model.group.position.set(0, 0.36, -1.8);
    group.add(model.group);
    let shown = 0;
    let pop = 1;
    return ({ time, live, dt, lit }) => {
      const pick = live ? Math.floor(time / 2.1) % looks.length : 0;
      if (pick !== shown) { shown = pick; model.setLook(looks[pick]); pop = 0; }
      pop = live ? Math.min(1, pop + dt * 3) : 1;
      const s = lit * (0.82 + 0.18 * backOut(pop));
      model.group.scale.set(Math.max(0.01, s), Math.max(0.01, s), Math.max(0.01, s));
      model.group.rotation.y = live ? Math.sin(time * 0.9) * 0.9 : 0.4;
      if (live) model.idle(time); else model.pose({});
    };
  },

  inventory({ shell, group, w }) {
    const cols = w > 4 ? 4 : 3;
    const cw = Math.min(0.98, (w - 0.5) / cols);
    const total = cols * cw;
    shell.box(0, 0.62, -3.0, total + 0.2, 2.2, 0.16, mix("#2f62f0", "#ffffff", 0.75));
    const slots = [];
    for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) {
      const x = -total / 2 + (c + 0.5) * cw;
      const y = 1.78 - r * 1.02;
      shell.box(x, y, -2.72, cw - 0.12, 0.08, 0.56, WHITE, 0.02);
      slots.push([x, y + 0.08, -2.66]);
    }
    shell.box(0, 0, -1.2, 1.5, 0.62, 0.95, "#a8703f").box(0, 0.24, -0.7, 0.24, 0.26, 0.08, "#ffcb2e").box(0, 0.6, -1.64, 1.5, 0.5, 0.14, "#8a5a3a");
    const kinds = [
      (b) => b.box(0, 0, 0, 0.34, 0.34, 0.34, "#e5432d").box(0, 0.32, 0, 0.16, 0.16, 0.16, WHITE),
      (b) => b.box(0, 0, 0, 0.4, 0.4, 0.4, "#ffcb2e", 0.1),
      (b) => b.box(0, 0, 0, 0.14, 0.58, 0.1, WHITE).box(0, 0.12, 0, 0.36, 0.1, 0.12, "#7a4b2a"),
      (b) => b.box(0, 0, 0, 0.44, 0.3, 0.36, "#6fd06a").box(0, 0.3, 0, 0.2, 0.14, 0.2, "#3f9f4a")
    ];
    const items = slots.map((_, i) => { const b = new Blocks(); kinds[(i * 3 + (i > 3 ? 1 : 0)) % 4](b); const m = b.mesh(); group.add(m); return m; });
    return ({ time, live, lit }) => {
      const n = items.length;
      const cycle = n * 0.55 + 3;
      const t = live ? time % cycle : cycle - 1.2;
      items.forEach((item, i) => {
        const f = clamp((t - i * 0.55) / 0.6, 0, 1);
        const gone = clamp((t - (cycle - 0.5)) / 0.4, 0, 1);
        const [x, y, z] = slots[i];
        item.visible = f > 0 && gone < 1;
        item.position.set(lerp(0, x, f), lerp(0.5, y, f) + Math.sin(f * Math.PI) * 0.9, lerp(-1.2, z, f));
        item.rotation.y = f * Math.PI * 2;
        item.scale.setScalar(Math.max(0.01, lit * (1 - gone) * lerp(0.6, 1.15, f)));
      });
    };
  }
};
