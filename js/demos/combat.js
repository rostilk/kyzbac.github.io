import * as THREE from "three";
import { Blocks, addLights, blobShadow, block, clamp, damp, glow, random } from "../3d/blocks.js";
import { Orbit, View, motion, orbitButtons, perspective } from "../3d/stage.js";
import { Figure } from "../3d/figure.js";

// Times are frames at 60 per second. An attack can follow the last one while its window is open.
const MOVES = {
  slash: { name: "Slash", startup: 9, active: 5, recovery: 24, window: [15, 34], damage: 8, next: "cross", push: 0.3, from: -2.7, to: -0.35, twist: [-0.6, 0.6], reach: 1.6 },
  cross: { name: "Cross cut", startup: 8, active: 5, recovery: 26, window: [14, 35], damage: 10, next: "finish", push: 0.35, from: -1.4, to: -1.5, twist: [0.95, -0.9], reach: 1.6 },
  finish: { name: "Finisher", startup: 17, active: 6, recovery: 34, window: null, damage: 22, next: null, push: 1.1, from: -3.0, to: -0.1, twist: [-0.25, 0.2], reach: 1.8, hop: 0.7 }
};
const total = (move) => move.startup + move.active + move.recovery;
const DUMMY_X = 1.15;

export function mount(stage) {
  const scene = new THREE.Scene();
  addLights(scene, { sun: 2.5, sky: 1.95, from: [-4, 9, 7], extent: 6, groundColor: "#e3a08c" });
  const camera = perspective(24);
  scene.add(arena());

  const view = new View(stage, { scene, camera, interactive: true, update, label: "3D arena with a fighter and a training dummy. Press Space or Enter to attack." });
  const orbit = new Orbit(view, { yaw: 0.2, pitch: 0.3, distance: 13, min: 8, max: 22, target: [0, 0.95, 0], keys: true, onTap: attack });

  const panel = document.createElement("div");
  panel.className = "demo-bar combat-bar";
  panel.innerHTML = `
    <div class="combat-top"><p class="combat-word" role="status">Press Attack three times.</p><p class="combat-count"></p></div>
    <div class="frames" aria-hidden="true"><div class="frames-track"></div><i class="frames-window"></i><i class="frames-head"></i></div>
    <div class="combat-keys" aria-hidden="true"><span class="k-startup">Startup</span><span class="k-active">Hit</span><span class="k-recovery">Recovery</span><span class="k-window">Next attack</span></div>
    <div class="combat-actions"><button class="btn" type="button" data-attack>Attack</button><button class="tool" type="button" data-slow aria-pressed="false">Slow motion</button><button class="tool" type="button" data-box aria-pressed="false">Show hitbox</button></div>`;
  stage.append(orbitButtons(orbit), panel);
  const word = panel.querySelector(".combat-word");
  const count = panel.querySelector(".combat-count");
  const track = panel.querySelector(".frames-track");
  const windowMark = panel.querySelector(".frames-window");
  const head = panel.querySelector(".frames-head");

  const fighter = new Figure({ top: "armor", accent: "#ffcb2e", hair: "none", hat: "helmet", face: "stern", legsColor: "#26304d" });
  fighter.group.rotation.y = Math.PI / 2 - 0.25;
  fighter.hold(new Blocks().box(0, -0.06, 0.08, 0.12, 0.12, 0.34, "#7a4b2a").box(0, -0.14, 0.28, 0.12, 0.3, 0.08, "#ffcb2e").box(0, -0.08, 0.9, 0.08, 0.17, 1.2, "#e6edf6").mesh());
  scene.add(fighter.group);

  const dummy = new THREE.Group();
  const flash = new THREE.MeshLambertMaterial({ vertexColors: true });
  dummy.add(new Blocks().box(0, 0.1, 0, 0.2, 0.8, 0.2, "#8a5a3a").box(0, 0.75, 0, 0.8, 0.86, 0.5, "#f4d9a8").box(0, 1.58, 0, 0.56, 0.52, 0.52, "#f4d9a8").box(-0.42, 1.05, 0, 0.05, 0.34, 0.34, "#e5432d", 0).box(0, 1.24, 0, 1.6, 0.18, 0.18, "#8a5a3a").mesh({ material: flash }));
  const foot = new Blocks().box(0, 0, 0, 1.0, 0.18, 1.0, "#7a4b2a").mesh();
  const post = new THREE.Group();
  post.add(foot, dummy);
  post.position.x = DUMMY_X;
  const shade = blobShadow(2, 0.25);
  shade.position.set(DUMMY_X, 0.015, 0);
  scene.add(post, shade);

  const hitbox = new THREE.Mesh(new THREE.BoxGeometry(1, 1.1, 1), new THREE.MeshBasicMaterial({ color: "#e5432d", transparent: true, opacity: 0.4, depthWrite: false }));
  hitbox.visible = false;
  scene.add(hitbox);

  const rng = random(4);
  const bits = Array.from({ length: 16 }, (_, i) => {
    const mesh = block(0.13, 0.13, 0.13, ["#ffcb2e", "#ffffff", "#e5432d"][i % 3], 0);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, v: new THREE.Vector3(), life: 0 };
  });
  const numbers = document.createElement("div");
  numbers.className = "combat-numbers";
  numbers.setAttribute("aria-hidden", "true");
  stage.append(numbers);

  let move = null;
  let at = 0;
  let landed = false;
  let queued = false;
  let hold = 0;
  let hits = 0;
  let damage = 0;
  let quiet = 0;
  let slow = false;
  let showBox = false;
  let x = -1.35;
  let tilt = 0;
  let tiltSpeed = 0;
  let shake = 0;
  let glowLeft = 0;

  function begin(key) {
    move = { key, ...MOVES[key] };
    at = 0;
    landed = false;
    queued = false;
    const all = total(move);
    track.innerHTML = [["startup", move.startup], ["active", move.active], ["recovery", move.recovery]].map(([name, n]) => `<b class="k-${name}" style="flex:${n}"></b>`).join("");
    windowMark.style.display = move.window ? "" : "none";
    if (move.window) {
      windowMark.style.left = `${(move.window[0] / all) * 100}%`;
      windowMark.style.width = `${((move.window[1] - move.window[0]) / all) * 100}%`;
    }
    view.invalidate();
  }

  function attack() {
    if (!move) {
      hits = 0;
      damage = 0;
      count.textContent = "";
      say("Slash");
      begin("slash");
      return;
    }
    if (!move.window) { say("The finisher has to end first."); return; }
    if (at < move.window[0]) { say("Too early. Wait for the yellow part."); return; }
    if (at > move.window[1]) { say("Too late. The combo is over."); return; }
    queued = true;
    say(`${MOVES[move.next].name} queued`);
  }

  function say(text) { word.textContent = text; }

  function strike() {
    landed = true;
    hits += 1;
    damage += move.damage;
    hold = move.key === "finish" ? 9 : 5;
    tiltSpeed += move.push * 9;
    shake = move.key === "finish" ? 0.12 : 0.05;
    glowLeft = 0.12;
    count.textContent = `${hits} ${hits === 1 ? "hit" : "hits"}, ${damage} damage`;
    bits.slice(0, move.key === "finish" ? 16 : 8).forEach((bit) => {
      bit.life = 0.5 + rng() * 0.25;
      bit.mesh.position.set(DUMMY_X - 0.4, 1.2 + rng() * 0.4, 0.1);
      bit.v.set(-1 + rng() * 4, 1 + rng() * 4, -2 + rng() * 4);
    });
    if (motion.on) {
      const tag = document.createElement("span");
      tag.textContent = move.damage;
      const p = new THREE.Vector3(DUMMY_X, 2.35, 0).project(camera);
      tag.style.left = `${(p.x * 0.5 + 0.5) * 100}%`;
      tag.style.top = `${(0.5 - p.y * 0.5) * 100}%`;
      if (move.key === "finish") tag.className = "is-big";
      tag.addEventListener("animationend", () => tag.remove());
      numbers.append(tag);
    }
  }

  function update(dt, time) {
    const speed = slow ? 0.22 : 1;
    const step = dt * 60 * speed;
    let frozen = false;
    if (hold > 0) { hold -= dt * 60; frozen = true; }
    if (move && !frozen) {
      at += step;
      const end = move.startup + move.active;
      if (!landed && at >= move.startup && at - step <= end && x + move.reach > DUMMY_X - 0.35) strike();
      hitbox.visible = showBox && at >= move.startup && at <= end;
      if (hitbox.visible) { hitbox.position.set(x + move.reach / 2 + 0.25, 1.1, 0); hitbox.scale.x = move.reach; }
      if (queued && at >= Math.max(move.window[0], end + 2)) begin(move.next);
      else if (at >= total(move)) {
        if (move.key === "finish") say("Full combo. Three attacks, three hits.");
        else say(hits === 1 ? "One hit. Press again inside the yellow part." : "Two hits. One more for the finisher.");
        move = null;
        quiet = 0;
      }
    }
    head.style.left = `${move ? Math.min(100, (at / total(move)) * 100) : 0}%`;

    if (move) {
      const wind = at < move.startup;
      const active = at < move.startup + move.active + 5;
      const f = wind ? clamp(at / move.startup, 0, 1) : 1;
      const rate = (wind ? 16 : active ? 48 : 9) * speed;
      const goal = move.key === "finish" ? -0.35 : move.key === "cross" ? -0.5 : -0.6;
      fighter.pose({
        armR: wind ? move.from * f : move.to, armRz: move.key === "cross" ? (wind ? 1.2 : -1.1) : 0,
        twist: wind ? move.twist[0] : active ? move.twist[1] : 0, lean: wind ? -0.08 : active ? 0.3 : 0.06,
        armL: wind ? -0.5 : 0.5, legs: active ? 0.55 : 0.1,
        bob: move.hop && at < move.startup + 1 ? Math.sin(clamp(at / move.startup, 0, 1) * Math.PI) * move.hop : 0,
        rate: motion.on ? rate : 1000, dt
      });
      x = damp(x, goal, 13 * speed, dt);
    } else {
      quiet += dt;
      if (motion.on) {
        const b = Math.sin(time * 2.4);
        fighter.pose({ armR: -0.9 + b * 0.06, armL: -0.4, legs: 0.18, lean: 0.06, bob: b * 0.012, rate: 7, dt });
      } else fighter.pose({ armR: -0.9, armL: -0.4, legs: 0.18, lean: 0.06 });
      if (quiet > 0.5) x = damp(x, -1.35, 5, dt);
    }
    fighter.group.position.x = x;

    if (!frozen) {
      tiltSpeed += (-tilt * 130 - tiltSpeed * 6) * dt * speed;
      tilt += tiltSpeed * dt * speed;
    }
    dummy.rotation.z = -clamp(tilt, -0.7, 0.7);
    glowLeft = Math.max(0, glowLeft - dt * speed);
    flash.emissive.set(glowLeft > 0 ? "#ff9a80" : "#000000");
    shake = motion.on ? damp(shake, 0, 10, dt) : 0;
    scene.position.set(Math.sin(time * 90) * shake, Math.cos(time * 70) * shake, 0);

    let flying = false;
    bits.forEach((bit) => {
      bit.mesh.visible = bit.life > 0;
      if (bit.life <= 0) return;
      flying = true;
      if (frozen) return;
      const s = dt * speed;
      bit.life -= s;
      bit.v.y -= 12 * s;
      bit.mesh.position.addScaledVector(bit.v, s);
      if (bit.mesh.position.y < 0.08) { bit.mesh.position.y = 0.08; bit.v.y *= -0.4; }
      bit.mesh.rotation.x += s * 9;
      bit.mesh.scale.setScalar(clamp(bit.life * 3, 0.01, 1));
    });
    const settling = Math.abs(tilt) + Math.abs(tiltSpeed) > 0.01 || Math.abs(x + 1.35) > 0.01;
    return motion.on || Boolean(move) || flying || settling;
  }

  panel.querySelector("[data-attack]").addEventListener("click", attack);
  view.canvas.addEventListener("keydown", (event) => {
    if ((event.key !== " " && event.key !== "Enter") || event.repeat) return;
    event.preventDefault();
    attack();
  });
  const toggle = (selector, run) => {
    const button = panel.querySelector(selector);
    button.addEventListener("click", () => {
      const on = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(on));
      run(on);
      view.invalidate();
    });
  };
  toggle("[data-slow]", (on) => { slow = on; });
  toggle("[data-box]", (on) => { showBox = on; hitbox.visible = false; });

  begin("slash");
  move = null;
  view.afterFit = () => orbit.fit([[-3.1, -0.5, 2.1], [3.1, -0.5, 2.1], [3.1, 0, -2.1], [-3.1, 0, -2.1], [-2, 2.35, 0], [1.8, 2.35, 0]], 1.02);
  view.resize();
  return { destroy() { view.destroy(); } };
}

function arena() {
  const b = new Blocks();
  b.box(0, -0.55, 0, 6.2, 0.3, 4.2, "#24305a", 0.08);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) b.box(i - 2.5, -0.25, j - 1.5, 1, 0.25, 1, (i + j) % 2 ? "#ffe9e1" : "#ffffff", 0.03);
  for (const x of [-2.85, 2.85]) for (const z of [-1.85, 1.85]) b.box(x, 0, z, 0.24, z < 0 ? 0.9 : 0.36, 0.24, "#24305a").box(x, z < 0 ? 0.9 : 0.36, z, 0.32, 0.14, 0.32, "#ffcb2e");
  b.box(0, 0.62, -1.85, 5.6, 0.09, 0.09, "#e5432d", 0.02).box(0, 0.32, -1.85, 5.6, 0.09, 0.09, "#e5432d", 0.02);
  return b.mesh();
}
