import * as THREE from "three";
import { clamp, damp, dispose } from "./blocks.js";

// One WebGL context draws every 3D view on the page. Each view owns a plain 2D canvas
// and receives a copy of its frame, which keeps memory and shader work low on phones.

const coarse = matchMedia("(pointer: coarse)").matches;
const PIXEL_BUDGET = coarse ? 1.3e6 : 2.6e6;
const views = new Set();

let renderer = null;
let frame = 0;
let last = 0;
let clock = 0;
let slowFrames = 0;

export const motion = window.SiteMotion || { on: true, chosen: true, subscribe() {}, set() {} };
motion.subscribe(() => views.forEach((view) => view.invalidate()));
let quality = window.SiteGpu?.weak ? 0.6 : 1;

function getRenderer() {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "default" });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setScissorTest(true);
  renderer.domElement.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
  });
  renderer.domElement.addEventListener("webglcontextrestored", () => views.forEach((view) => view.invalidate()));
  return renderer;
}

function draw(scene, camera, w, h) {
  const gl = getRenderer();
  const size = gl.getSize(new THREE.Vector2());
  if (size.x < w || size.y < h) gl.setSize(Math.max(size.x, w), Math.max(size.y, h), false);
  gl.setViewport(0, 0, w, h);
  gl.setScissor(0, 0, w, h);
  gl.render(scene, camera);
  return gl.domElement;
}

function schedule() {
  if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
}

function tick(now) {
  frame = 0;
  const elapsed = last ? now - last : 16;
  const dt = Math.min(0.05, elapsed / 1000);
  last = now;
  clock += dt;
  let again = false;
  views.forEach((view) => {
    if (!view.visible || !view.width) return;
    const moving = view.orbit?.update(dt) || false;
    const running = view.update ? view.update(dt, clock) === true : false;
    if (moving || running || view.dirty) {
      view.dirty = false;
      view.render();
    }
    again ||= moving || running || view.dirty;
  });
  if (again) {
    // Slow frames first lower the sharpness, then stop movement that nobody asked for.
    if (elapsed < 400) slowFrames = elapsed > 42 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 40) {
      slowFrames = 0;
      if (quality > 0.7) {
        quality -= 0.2;
        views.forEach((view) => view.resize());
      } else if (!motion.chosen) {
        motion.set(false, false);
      }
    }
    schedule();
  } else {
    last = 0;
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  } else {
    views.forEach((view) => view.invalidate());
  }
});

export class View {
  /** host: element that sizes the view. update(dt, time) returns true while it is animating. */
  constructor(host, { scene, camera, label = "", update = null, onResize = null, interactive = false }) {
    Object.assign(this, { host, scene, camera, update, onResize, visible: false, dirty: true, width: 0, height: 0 });
    this.canvas = document.createElement("canvas");
    this.canvas.className = "view-canvas";
    if (label) {
      this.canvas.setAttribute("role", "img");
      this.canvas.setAttribute("aria-label", label);
    } else {
      this.canvas.setAttribute("aria-hidden", "true");
    }
    if (interactive) this.canvas.tabIndex = 0;
    this.context = this.canvas.getContext("2d");
    host.prepend(this.canvas);
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(host);
    this.watcher = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.invalidate();
    }, { rootMargin: "60px" });
    this.watcher.observe(host);
    views.add(this);
  }

  resize() {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(PIXEL_BUDGET / (width * height))) * quality;
    const w = Math.max(2, Math.round(width * ratio));
    const h = Math.max(2, Math.round(height * ratio));
    this.width = width;
    this.height = height;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (this.onResize) this.onResize(width, height);
    else this.fitCamera();
    this.dirty = true;
    if (this.visible) this.render();
    this.invalidate();
  }

  /** Keeps the subject centred in the part of the view that the control bar leaves free. */
  fitCamera() {
    const { camera, width, height } = this;
    const bar = this.host.querySelector(".demo-bar, .view-buttons.is-low");
    this.covered = bar ? bar.offsetHeight : 0;
    if (bar) this.resizer.observe(bar);
    camera.aspect = width / height;
    if (this.covered) camera.setViewOffset(width, height, 0, this.covered / 2, width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    this.afterFit?.();
  }

  render() {
    const { width: w, height: h } = this.canvas;
    const source = draw(this.scene, this.camera, w, h);
    this.context.clearRect(0, 0, w, h);
    this.context.drawImage(source, 0, source.height - h, w, h, 0, 0, w, h);
  }

  invalidate() {
    this.dirty = true;
    if (this.visible) schedule();
  }

  destroy() {
    views.delete(this);
    this.resizer.disconnect();
    this.watcher.disconnect();
    this.orbit?.destroy();
    dispose(this.scene);
    this.canvas.remove();
  }
}

/** Renders a scene once into a small canvas. Used for option and item pictures. */
export function snapshot(scene, camera, size, target = document.createElement("canvas")) {
  target.width = target.height = size;
  const source = draw(scene, camera, size, size);
  const ctx = target.getContext("2d");
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(source, 0, source.height - size, size, size, 0, 0, size, size);
  return target;
}

const KEYS = { ArrowLeft: [-0.3, 0, 1], ArrowRight: [0.3, 0, 1], ArrowUp: [0, 0.18, 1], ArrowDown: [0, -0.18, 1], "+": [0, 0, 0.85], "=": [0, 0, 0.85], "-": [0, 0, 1.18] };

/** Turn and zoom around a point: drag, pinch, arrow keys, plus, minus and on-screen buttons. */
export class Orbit {
  constructor(view, { yaw = 0.7, pitch = 0.6, distance = 14, min = 6, max = 26, target = [0, 0, 0], pitchMin = 0.08, pitchMax = 1.35, keys = true, onTap = null }) {
    this.view = view;
    view.orbit = this;
    this.home = { yaw, pitch, distance };
    this.goal = { yaw, pitch, distance };
    this.now = { yaw, pitch, distance };
    this.limits = { min, max, pitchMin, pitchMax };
    this.target = new THREE.Vector3(...target);
    this.targetGoal = this.target.clone();
    this.pointers = new Map();
    this.onTap = onTap;
    this.abort = new AbortController();
    const on = (type, handler, options = {}) => view.canvas.addEventListener(type, handler, { signal: this.abort.signal, ...options });

    on("pointerdown", (event) => {
      if (event.button > 0) return;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      this.travel = 0;
      this.pinch = 0;
      if (event.pointerType === "mouse") view.canvas.setPointerCapture(event.pointerId);
      view.canvas.classList.add("is-dragging");
    });
    on("pointermove", (event) => {
      const previous = this.pointers.get(event.pointerId);
      if (!previous) return;
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      this.travel += Math.abs(dx) + Math.abs(dy);
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const gap = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.zoom(this.pinch / gap);
        this.pinch = gap;
      } else if (this.travel > 5) {
        this.turn(-dx * 0.0085, event.pointerType === "touch" ? 0 : dy * 0.006);
      }
    });
    const release = (event) => {
      const tapped = this.pointers.has(event.pointerId) && event.type === "pointerup" && this.travel < 8 && this.pointers.size === 1;
      this.pointers.delete(event.pointerId);
      this.pinch = 0;
      if (!this.pointers.size) view.canvas.classList.remove("is-dragging");
      if (tapped && this.onTap) this.onTap(event);
    };
    on("pointerup", release);
    on("pointercancel", release);
    on("wheel", (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      this.zoom(Math.exp(event.deltaY * 0.01));
    }, { passive: false });
    if (keys) {
      on("keydown", (event) => {
        if (event.key === "0" || event.key === "Home") { event.preventDefault(); this.reset(); return; }
        const step = KEYS[event.key];
        if (!step || event.ctrlKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        this.turn(step[0], step[1]);
        this.zoom(step[2]);
      });
    }
    this.apply();
  }

  turn(yaw, pitch) {
    this.goal.yaw += yaw;
    this.goal.pitch = clamp(this.goal.pitch + pitch, this.limits.pitchMin, this.limits.pitchMax);
    this.touched = true;
    this.view.invalidate();
  }

  zoom(factor) {
    if (factor === 1) return;
    this.goal.distance = clamp(this.goal.distance * factor, this.limits.min, this.limits.max);
    this.touched = true;
    this.view.invalidate();
  }

  reset() {
    Object.assign(this.goal, this.home);
    this.touched = false;
    this.view.invalidate();
  }

  frame(target, distance) {
    this.targetGoal.copy(target);
    this.home.distance = distance;
    if (!this.touched) this.goal.distance = distance;
    this.view.invalidate();
  }

  /** Moves the home view as close as possible while every point stays visible. */
  fit(points, pad = 1.05) {
    const { camera, covered = 0, height } = this.view;
    const { yaw, pitch } = this.home;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const spanX = (tan * camera.aspect) / pad;
    const spanY = (tan * Math.max(0.3, 1 - (covered + 16) / height)) / pad;
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const up = new THREE.Vector3().crossVectors(back, right);
    const flat = points.map((point) => { const v = new THREE.Vector3(...point); return [v.dot(right), v.dot(up), v.dot(back)]; });
    const middle = (axis) => (Math.min(...flat.map((v) => v[axis])) + Math.max(...flat.map((v) => v[axis]))) / 2;
    const [x, y] = [middle(0), middle(1)];
    const reach = Math.max(...flat.map(([a, b, c]) => c + Math.max(Math.abs(a - x) / spanX, Math.abs(b - y) / spanY)));
    const target = right.multiplyScalar(x).addScaledVector(up, y);
    // Slide along the view line to the ground, so turning feels anchored.
    const slide = Math.abs(back.y) > 0.3 ? -target.y / back.y : middle(2);
    target.addScaledVector(back, slide);
    const distance = Math.max(reach - slide, this.limits.min);
    this.limits.max = Math.max(this.limits.max, distance * 1.4);
    this.frame(target, distance);
  }

  update(dt) {
    const { now, goal } = this;
    const rate = motion.on ? 9 : 1000;
    let rest = this.target.distanceTo(this.targetGoal);
    for (const key of ["yaw", "pitch", "distance"]) {
      now[key] = damp(now[key], goal[key], rate, dt);
      const gap = Math.abs(now[key] - goal[key]);
      if (gap < 0.0008) now[key] = goal[key];
      else rest += gap;
    }
    this.target.lerp(this.targetGoal, 1 - Math.exp(-(motion.on ? 5 : 1000) * dt));
    if (this.target.distanceTo(this.targetGoal) < 0.002) this.target.copy(this.targetGoal);
    this.apply();
    return rest > 0.0008;
  }

  apply() {
    const { yaw, pitch, distance } = this.now;
    const { camera } = this.view;
    camera.position.set(
      this.target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
      this.target.y + Math.sin(pitch) * distance,
      this.target.z + Math.cos(yaw) * Math.cos(pitch) * distance
    );
    camera.lookAt(this.target);
  }

  destroy() {
    this.abort.abort();
  }
}

const ICONS = {
  left: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  right: "m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
  in: "M12 5v14M5 12h14",
  out: "M5 12h14",
  home: "M4 12a8 8 0 1 0 2.3-5.6M4 4v4.5h4.5"
};

/** Buttons for people who cannot drag or pinch. */
export function orbitButtons(orbit, low = false) {
  const bar = document.createElement("div");
  bar.className = low ? "view-buttons is-low" : "view-buttons";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Move the camera");
  const actions = [
    ["left", "Turn left", () => orbit.turn(-0.6, 0)],
    ["right", "Turn right", () => orbit.turn(0.6, 0)],
    ["in", "Zoom in", () => orbit.zoom(0.8)],
    ["out", "Zoom out", () => orbit.zoom(1.25)],
    ["home", "Reset view", () => orbit.reset()]
  ];
  actions.forEach(([icon, label, run]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.title = label;
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;
    button.addEventListener("click", run);
    bar.append(button);
  });
  return bar;
}

export function perspective(fov = 28) {
  return new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
}
