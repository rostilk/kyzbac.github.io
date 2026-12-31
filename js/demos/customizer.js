import * as THREE from "three";
import { Blocks, addLights } from "../3d/blocks.js";
import { Orbit, View, motion, orbitButtons, perspective, snapshot } from "../3d/stage.js";
import { DEFAULT_LOOK, Figure, PARTS } from "../3d/figure.js";

const SAVE_KEY = "kyzbac-characters";
const SKIN = ["#ffdcc0", "#f2b98a", "#c98a5a", "#8a5a3a", "#5a3826", "#8fd06f"];
const HAIR = ["#2a2230", "#6b3f26", "#d9a441", "#e5432d", "#f4f6fa", "#7a55c7"];
const CLOTH = ["#2f62f0", "#e5432d", "#2f9e58", "#7a55c7", "#ffcb2e", "#f4f6fa", "#26304d"];

// Each category: which option it changes, which colour goes with it, how its pictures are framed.
const CATEGORIES = [
  { key: "hair", name: "Hair", color: "hairColor", colors: HAIR, shot: "head" },
  { key: "face", name: "Face", color: "skin", colors: SKIN, shot: "head" },
  { key: "hat", name: "Hat", color: "accent", colors: CLOTH, shot: "head" },
  { key: "top", name: "Top", color: "topColor", colors: CLOTH, shot: "body" },
  { key: "legs", name: "Legs", color: "legsColor", colors: CLOTH, shot: "legs" },
  { key: "back", name: "Back", color: "accent", colors: CLOTH, shot: "back" }
];
const OPTIONS = { ...PARTS, legs: ["trousers", "shorts", "robe"] };
const LABELS = { tee: "T-shirt", pack: "Backpack", armor: "Armor" };
const SHOTS = {
  head: { eye: [1.4, 1.9, 4], at: [0, 1.62, 0], fov: 21 },
  body: { eye: [1.6, 1.5, 4.4], at: [0, 0.98, 0], fov: 20 },
  legs: { eye: [1.6, 0.9, 4.4], at: [0, 0.35, 0], fov: 17 },
  back: { eye: [-1.8, 1.6, -4.6], at: [0, 1.05, 0], fov: 25 }
};
const STARTERS = [
  { hair: "short", top: "hoodie", topColor: "#2f62f0", face: "happy", back: "pack", accent: "#ffcb2e" },
  { hair: "none", hat: "helmet", top: "armor", face: "stern", accent: "#e5432d", back: "sword", legsColor: "#26304d" },
  { hair: "long", hairColor: "#f4f6fa", hat: "wizard", topColor: "#7a55c7", top: "tee", legs: "robe", legsColor: "#7a55c7", accent: "#ffcb2e", skin: "#c98a5a" }
].map((look) => ({ ...DEFAULT_LOOK, ...look }));

const isColor = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** Saved data can be old or edited by hand, so only known values are used. */
function clean(saved, fallback) {
  const look = { ...fallback };
  if (!saved || typeof saved !== "object") return look;
  for (const key of Object.keys(DEFAULT_LOOK)) {
    if (OPTIONS[key] ? OPTIONS[key].includes(saved[key]) : isColor(saved[key])) look[key] = saved[key];
  }
  return look;
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    return { slot: [0, 1, 2].includes(saved?.slot) ? saved.slot : 0, looks: STARTERS.map((look, i) => clean(saved?.looks?.[i], look)) };
  } catch {
    return { slot: 0, looks: STARTERS.map((look) => ({ ...look })) };
  }
}

const label = (name) => LABELS[name] || name[0].toUpperCase() + name.slice(1);

export function mount(stage) {
  const state = load();
  let category = CATEGORIES[0];
  const look = () => state.looks[state.slot];

  stage.innerHTML = `
    <div class="fit-view"></div>
    <div class="fit-panel">
      <div class="fit-slots" role="group" aria-label="Save slots"></div>
      <div class="fit-tabs" role="group" aria-label="Category">${CATEGORIES.map((c) => `<button type="button" data-tab="${c.key}">${c.name}</button>`).join("")}</div>
      <div class="fit-options" role="group"></div>
      <div class="fit-colors" role="group"></div>
      <div class="fit-actions"><button class="btn" type="button" data-random>Random look</button><button class="tool" type="button" data-default>Reset slot</button></div>
      <p class="fit-status" role="status"></p>
    </div>`;
  const host = stage.querySelector(".fit-view");
  const slots = stage.querySelector(".fit-slots");
  const options = stage.querySelector(".fit-options");
  const colors = stage.querySelector(".fit-colors");
  const status = stage.querySelector(".fit-status");

  const scene = new THREE.Scene();
  addLights(scene, { sun: 2.4, sky: 2, from: [-4, 7, 6], extent: 4, groundColor: "#d58ea2" });
  const camera = perspective(24);
  const figure = new Figure(look());
  scene.add(figure.group, plinth());
  const view = new View(host, { scene, camera, interactive: true, update, label: "3D character. Arrow keys turn it, plus and minus zoom." });
  const orbit = new Orbit(view, { yaw: 0.45, pitch: 0.16, distance: 8, min: 3.4, max: 14, pitchMin: -0.05, pitchMax: 1.1 });
  view.afterFit = () => orbit.fit([[-0.85, -0.45, 0.85], [0.85, -0.45, 0.85], [0.85, -0.45, -0.85], [-0.7, 2.3, 0], [0.7, 2.3, 0]], 1.06);
  host.append(orbitButtons(orbit, true));

  // A second small scene takes the pictures on the buttons.
  const studio = new THREE.Scene();
  addLights(studio, { sun: 2.2, sky: 2.2, from: [-3, 6, 7], extent: 3, size: 512 });
  const model = new Figure(look(), { shadow: false });
  studio.add(model.group);
  const lens = perspective(20);

  let pop = 1;
  function update(dt, time) {
    if (motion.on) figure.idle(time);
    else figure.pose({});
    pop = motion.on ? Math.min(1, pop + dt * 3.4) : 1;
    const squash = 1 + Math.sin(pop * Math.PI) * 0.09;
    figure.group.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    return motion.on;
  }

  function shoot(change, shot, canvas, size) {
    const { eye, at, fov } = SHOTS[shot];
    lens.fov = fov;
    lens.position.set(...eye);
    lens.lookAt(...at);
    lens.updateProjectionMatrix();
    model.setLook({ ...look(), ...change });
    snapshot(studio, lens, size, canvas);
  }

  function pickButton(text, pressed, run) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-pressed", String(pressed));
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const span = document.createElement("span");
    span.textContent = text;
    button.append(canvas, span);
    button.addEventListener("click", run);
    return button;
  }

  function drawSlots() {
    slots.replaceChildren(...state.looks.map((saved, i) => {
      const button = pickButton(`Slot ${i + 1}`, i === state.slot, () => { state.slot = i; changed(`Slot ${i + 1} loaded.`); slots.children[i].focus(); });
      shoot(saved, "head", button.firstChild, 96);
      return button;
    }));
  }

  function drawOptions() {
    stage.querySelectorAll("[data-tab]").forEach((tab) => tab.setAttribute("aria-pressed", String(tab.dataset.tab === category.key)));
    options.setAttribute("aria-label", category.name);
    options.replaceChildren(...OPTIONS[category.key].map((name, i) => {
      const button = pickButton(label(name), look()[category.key] === name, () => {
        look()[category.key] = name;
        changed(`${category.name}: ${label(name)}. Saved in slot ${state.slot + 1}.`);
        options.children[i].focus();
      });
      const change = { [category.key]: name };
      if (category.key === "hair") change.hat = "none";
      shoot(change, category.shot, button.firstChild, 128);
      return button;
    }));
    colors.setAttribute("aria-label", `${category.key === "face" ? "Skin" : category.name} color`);
    colors.replaceChildren(...category.colors.map((color, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.style.setProperty("--s", color);
      button.setAttribute("aria-label", `Color ${i + 1}`);
      button.setAttribute("aria-pressed", String(look()[category.color] === color));
      button.addEventListener("click", () => {
        look()[category.color] = color;
        changed(`Color saved in slot ${state.slot + 1}.`);
        colors.children[i].focus();
      });
      return button;
    }));
  }

  function changed(message) {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* Private mode: the look lasts until the page closes. */ }
    figure.setLook(look());
    pop = 0;
    drawSlots();
    drawOptions();
    status.textContent = message;
    view.invalidate();
  }

  stage.querySelector(".fit-tabs").addEventListener("click", (event) => {
    const tab = event.target.closest("[data-tab]");
    if (!tab) return;
    category = CATEGORIES.find((c) => c.key === tab.dataset.tab);
    orbit.turn((category.key === "back" ? Math.PI + 0.5 : 0.45) - orbit.goal.yaw, 0);
    drawOptions();
  });
  stage.querySelector("[data-random]").addEventListener("click", () => {
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const next = { shoes: "#f4f6fa" };
    CATEGORIES.forEach((c) => { next[c.key] = pick(OPTIONS[c.key]); next[c.color] = pick(c.colors); });
    state.looks[state.slot] = next;
    changed(`New look saved in slot ${state.slot + 1}.`);
  });
  stage.querySelector("[data-default]").addEventListener("click", () => {
    state.looks[state.slot] = { ...STARTERS[state.slot] };
    changed(`Slot ${state.slot + 1} is back to its first look.`);
  });

  drawSlots();
  drawOptions();
  status.textContent = "Every change saves to the open slot, in this browser only.";
  view.resize();

  return {
    destroy() {
      studio.traverse((node) => { node.geometry?.dispose(); node.shadow?.map?.dispose(); });
      view.destroy();
    }
  };
}

function plinth() {
  return new Blocks().box(0, -0.16, 0, 1.5, 0.16, 1.5, "#ffffff", 0.04).box(0, -0.42, 0, 1.7, 0.26, 1.7, "#24305a", 0.05).mesh();
}
