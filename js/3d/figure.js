import * as THREE from "three";
import { Blocks, blobShadow, damp } from "./blocks.js";

export const DEFAULT_LOOK = {
  skin: "#f2b98a", hair: "short", hairColor: "#3a2a2a", hat: "none", face: "calm",
  top: "tee", topColor: "#2f62f0", legs: "trousers", legsColor: "#26304d", shoes: "#f4f6fa", back: "none", accent: "#ffcb2e"
};

const INK = "#161f38";

const HAIR = {
  none() {},
  short(b, c) { b.box(0, 0.5, -0.02, 0.72, 0.16, 0.7, c).box(0, 0.26, -0.3, 0.72, 0.28, 0.14, c).box(-0.2, 0.42, 0.33, 0.28, 0.12, 0.06, c); },
  long(b, c) { b.box(0, 0.5, -0.02, 0.72, 0.16, 0.7, c).box(0, -0.16, -0.3, 0.74, 0.7, 0.16, c).box(-0.35, 0.02, -0.06, 0.1, 0.52, 0.4, c).box(0.35, 0.02, -0.06, 0.1, 0.52, 0.4, c); },
  spikes(b, c) { b.box(0, 0.5, -0.02, 0.7, 0.1, 0.68, c); [[-0.24, 0.2], [0, 0.12], [0.24, 0.2], [-0.12, -0.16], [0.14, -0.18]].forEach(([x, z], i) => b.box(x, 0.56, z, 0.2, 0.18 + (i % 2) * 0.12, 0.2, c)); },
  bun(b, c) { b.box(0, 0.5, -0.02, 0.72, 0.13, 0.7, c).box(0, 0.24, -0.3, 0.72, 0.32, 0.14, c).box(0, 0.6, -0.16, 0.32, 0.26, 0.32, c); }
};

const HATS = {
  none() {},
  cap(b, c) { b.box(0, 0.5, 0, 0.76, 0.2, 0.74, c).box(0, 0.5, 0.48, 0.62, 0.07, 0.32, c); },
  helmet(b, c, a) { b.box(0, 0.42, 0, 0.82, 0.3, 0.8, "#aeb9c9").box(0, 0.1, -0.36, 0.82, 0.34, 0.12, "#aeb9c9").box(-0.38, 0.12, -0.02, 0.1, 0.34, 0.7, "#aeb9c9").box(0.38, 0.12, -0.02, 0.1, 0.34, 0.7, "#aeb9c9").box(0, 0.7, -0.05, 0.12, 0.22, 0.66, a); },
  crown(b, c, a) { b.box(0, 0.58, 0, 0.66, 0.12, 0.64, a); [[-0.26, 0.25], [0.26, 0.25], [-0.26, -0.25], [0.26, -0.25]].forEach(([x, z]) => b.box(x, 0.68, z, 0.14, 0.18, 0.14, a)); b.box(0, 0.62, 0.33, 0.1, 0.1, 0.04, "#e5432d"); },
  wizard(b, c, a) { b.box(0, 0.54, 0, 1.0, 0.07, 1.0, c).box(0, 0.6, 0, 0.6, 0.26, 0.6, c).box(0.03, 0.84, 0, 0.4, 0.24, 0.4, c).box(0.09, 1.06, 0, 0.2, 0.22, 0.2, c).box(0, 0.61, 0, 0.64, 0.08, 0.64, a); }
};

const FACES = {
  calm(b) { b.box(-0.15, 0.24, 0.32, 0.09, 0.14, 0.03, INK, 0).box(0.15, 0.24, 0.32, 0.09, 0.14, 0.03, INK, 0); },
  happy(b) { FACES.calm(b); b.box(0, 0.1, 0.32, 0.22, 0.05, 0.03, INK, 0).box(-0.12, 0.13, 0.32, 0.05, 0.05, 0.03, INK, 0).box(0.12, 0.13, 0.32, 0.05, 0.05, 0.03, INK, 0); },
  stern(b) { b.box(-0.15, 0.23, 0.32, 0.09, 0.1, 0.03, INK, 0).box(0.15, 0.23, 0.32, 0.09, 0.1, 0.03, INK, 0).box(-0.15, 0.36, 0.32, 0.17, 0.05, 0.03, INK, 0).box(0.15, 0.36, 0.32, 0.17, 0.05, 0.03, INK, 0); },
  shades(b) { b.box(0, 0.22, 0.33, 0.6, 0.16, 0.05, INK, 0.02).box(-0.18, 0.31, 0.36, 0.1, 0.03, 0.01, "#ffffff", 0); }
};

const TOPS = {
  tee(b, c) { b.box(0, 0, 0, 0.66, 0.62, 0.38, c); },
  vest(b, c, a) { b.box(0, 0, 0, 0.64, 0.62, 0.36, a).box(-0.21, 0, 0.02, 0.26, 0.62, 0.4, c).box(0.21, 0, 0.02, 0.26, 0.62, 0.4, c); },
  armor(b, c, a) { b.box(0, 0, 0, 0.62, 0.62, 0.36, "#46536e").box(0, 0.16, 0.03, 0.7, 0.46, 0.42, "#aeb9c9").box(0, 0.3, 0.25, 0.16, 0.16, 0.04, a).box(0, 0.02, 0.02, 0.68, 0.1, 0.4, a); },
  hoodie(b, c) { b.box(0, 0, 0, 0.68, 0.62, 0.42, c).box(0, 0.5, -0.14, 0.56, 0.2, 0.28, c).box(0, 0.08, 0.22, 0.4, 0.2, 0.04, "#ffffff"); }
};

const BACKS = {
  none() {},
  cape(b, c, a) { b.box(0, -0.42, -0.27, 0.62, 1.0, 0.07, a).box(0, 0.5, -0.24, 0.66, 0.1, 0.12, a); },
  pack(b, c, a) { b.box(0, 0.02, -0.34, 0.5, 0.52, 0.28, a).box(0, 0.08, -0.5, 0.36, 0.24, 0.08, "#7a4b2a").box(0, 0.52, -0.34, 0.4, 0.08, 0.2, "#7a4b2a"); },
  sword(b, c, a) { for (let i = 0; i < 6; i++) b.box(-0.3 + i * 0.13, -0.24 + i * 0.16, -0.26, 0.15, 0.19, 0.06, "#dbe4ef", 0.02); b.box(0.48, 0.7, -0.26, 0.16, 0.16, 0.12, a).box(0.58, 0.82, -0.26, 0.12, 0.14, 0.1, "#7a4b2a"); },
  wings(b, c, a) { [-1, 1].forEach((s) => b.box(s * 0.34, 0.2, -0.28, 0.34, 0.42, 0.07, a).box(s * 0.62, 0.3, -0.31, 0.26, 0.46, 0.06, a).box(s * 0.84, 0.44, -0.34, 0.2, 0.4, 0.05, a)); }
};

export const PARTS = { hair: Object.keys(HAIR), hat: Object.keys(HATS), face: Object.keys(FACES), top: Object.keys(TOPS), back: Object.keys(BACKS) };

/** Blocky character about 2 units tall, facing +z, with simple walk, idle and strike poses. */
export class Figure {
  constructor(look = {}, { shadow = true } = {}) {
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.slots = {};
    const joint = (name, x, y, parent = this.body) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      parent.add(g);
      this.slots[name] = g;
      return g;
    };
    joint("legL", -0.17, 0.6);
    joint("legR", 0.17, 0.6);
    const torso = joint("torso", 0, 0.6);
    joint("head", 0, 0.66, torso);
    joint("armL", -0.45, 0.56, torso);
    joint("armR", 0.45, 0.56, torso);
    if (shadow) this.group.add(blobShadow(1.5, 0.4));
    this.setLook(look);
  }

  setLook(change) {
    this.look = { ...DEFAULT_LOOK, ...this.look, ...change };
    const l = this.look;
    const sleeve = l.top === "vest" ? l.accent : l.top === "armor" ? "#46536e" : l.topColor;
    const parts = {
      legL: (b) => leg(b, l), legR: (b) => leg(b, l),
      torso: (b) => { TOPS[l.top](b, l.topColor, l.accent); BACKS[l.back](b, l.topColor, l.accent); },
      head: (b) => {
        b.box(0, 0, 0, 0.64, 0.56, 0.62, l.skin, 0.06);
        FACES[l.face](b);
        if (l.hat === "none" || l.hat === "crown" || l.hair === "long") HAIR[l.hair](b, l.hairColor);
        HATS[l.hat](b, l.topColor, l.accent);
      },
      armL: (b) => arm(b, l, sleeve, -1), armR: (b) => arm(b, l, sleeve, 1)
    };
    for (const [name, build] of Object.entries(parts)) {
      const key = JSON.stringify(l);
      const slot = this.slots[name];
      if (slot.userData.key === key) continue;
      slot.userData.key = key;
      slot.userData.mesh?.geometry.dispose();
      slot.userData.mesh?.removeFromParent();
      const b = new Blocks();
      build(b);
      slot.userData.mesh = b.mesh();
      slot.add(slot.userData.mesh);
    }
    return this;
  }

  hold(object) {
    object.position.set(0, -0.5, 0.12);
    this.slots.armR.add(object);
    return this;
  }

  pose({ legs = 0, armL = 0, armR = 0, armRz = 0, lean = 0, twist = 0, bob = 0, head = 0, rate = 0, dt = 0 }) {
    const s = this.slots;
    const to = (object, axis, value) => { object.rotation[axis] = rate ? damp(object.rotation[axis], value, rate, dt) : value; };
    to(s.legL, "x", legs); to(s.legR, "x", -legs);
    to(s.armL, "x", armL); to(s.armR, "x", armR); to(s.armR, "z", armRz);
    to(s.torso, "x", lean); to(s.torso, "y", twist); to(s.head, "y", head);
    this.body.position.y = rate ? damp(this.body.position.y, bob, rate, dt) : bob;
  }

  walk(phase, amount = 1) {
    const swing = Math.sin(phase) * 0.75 * amount;
    this.pose({ legs: swing, armL: -swing * 0.9, armR: swing * 0.9, bob: Math.abs(Math.cos(phase)) * 0.06 * amount, lean: 0.06 * amount });
  }

  idle(time) {
    const breath = Math.sin(time * 2.2);
    this.pose({ armL: breath * 0.05, armR: -breath * 0.05, bob: breath * 0.012, head: Math.sin(time * 0.7) * 0.18 });
  }
}

function leg(b, l) {
  if (l.legs === "shorts") b.box(0, -0.3, 0, 0.29, 0.3, 0.34, l.legsColor).box(0, -0.5, 0, 0.24, 0.24, 0.28, l.skin);
  else if (l.legs === "robe") b.box(0, -0.5, 0, 0.33, 0.52, 0.42, l.legsColor);
  else b.box(0, -0.48, 0, 0.28, 0.48, 0.32, l.legsColor);
  b.box(0, -0.6, 0.04, 0.31, 0.15, 0.42, l.shoes);
}

function arm(b, l, sleeve, side) {
  b.box(0, -0.5, 0, 0.2, 0.32, 0.24, l.skin).box(0, -0.24, 0, 0.23, 0.32, 0.28, sleeve);
  if (l.top === "armor") b.box(side * 0.02, -0.04, 0, 0.32, 0.18, 0.38, l.accent);
}
