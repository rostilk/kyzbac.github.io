import * as THREE from "three";
import { GLTFLoader } from "../../lib/three/loaders/GLTFLoader.js";
import { Blocks, addLights } from "./blocks.js";
import { Orbit, View, motion, orbitButtons, perspective } from "./stage.js";

/** Shows a .glb file: scales it to fit, puts it on a base, plays its first animation. */
export function mount(stage, { project }) {
  const scene = new THREE.Scene();
  addLights(scene, { sun: 2.5, sky: 2, from: [-5, 9, 7], extent: 6 });
  scene.add(new Blocks().box(0, -0.2, 0, 4.4, 0.2, 4.4, "#ffffff", 0.06).box(0, -0.5, 0, 4.8, 0.3, 4.8, "#24305a", 0.08).mesh());

  const title = project?.title || "Model";
  const view = new View(stage, { scene, camera: perspective(26), interactive: true, update, label: `3D model for ${title}. Arrow keys turn it, plus and minus zoom.` });
  const orbit = new Orbit(view, { yaw: 0.6, pitch: 0.38, distance: 14, min: 4, max: 26 });
  const corners = (x, y, z) => [[-x, y, -z], [x, y, -z], [-x, y, z], [x, y, z]];
  let reach = [1.8, 3, 1.8];
  view.afterFit = () => orbit.fit([...corners(2.4, -0.5, 2.4), ...corners(...reach)]);
  stage.append(orbitButtons(orbit));
  const note = document.createElement("p");
  note.className = "model-status";
  note.setAttribute("role", "status");
  note.textContent = "Loading the model";
  stage.append(note);

  let mixer = null;
  let gone = false;
  function update(dt) {
    if (!motion.on || !mixer) return false;
    mixer.update(dt);
    return true;
  }

  new GLTFLoader().loadAsync(new URL(stage.dataset.model, document.baseURI).href).then((file) => {
    if (gone) return;
    const model = file.scene;
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const scale = 3.6 / Math.max(size.x, size.y, size.z, 0.001);
    const middle = box.getCenter(new THREE.Vector3());
    model.scale.multiplyScalar(scale);
    model.position.set(-middle.x * scale, -box.min.y * scale, -middle.z * scale);
    model.traverse((node) => { if (node.isMesh) node.castShadow = node.receiveShadow = true; });
    const holder = new THREE.Group();
    holder.add(model);
    scene.add(holder);
    const space = new THREE.Box3().setFromObject(holder);
    if (file.animations.length) {
      const [clip] = file.animations;
      mixer = new THREE.AnimationMixer(model);
      mixer.clipAction(clip).play();
      // Leave room for the widest pose, not only for the first one.
      for (let i = 1; i < 8; i++) {
        mixer.setTime((clip.duration * i) / 8);
        space.expandByObject(holder);
      }
      mixer.setTime(0);
    }
    const { min, max } = space;
    reach = [Math.max(-min.x, max.x), max.y, Math.max(-min.z, max.z)];
    note.remove();
    view.resize();
  }).catch((error) => {
    console.error(`Could not open ${stage.dataset.model}:`, error);
    note.textContent = "This model could not be loaded.";
  });

  view.resize();
  return { destroy() { gone = true; view.destroy(); } };
}
