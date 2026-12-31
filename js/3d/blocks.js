import * as THREE from "three";

export * from "./math.js";

// Bevelled box template: every corner owns one vertex per axis, pulled in on the other two.
const SIGNS = [];
for (let i = 0; i < 8; i++) SIGNS.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);

const TEMPLATE = buildTemplate();

function buildTemplate() {
  const verts = [];
  const index = [];
  const cornerAt = (x, y, z) => (x > 0 ? 1 : 0) | (y > 0 ? 2 : 0) | (z > 0 ? 4 : 0);
  const point = (corner, axis) => SIGNS[corner].map((s, a) => (a === axis ? s : s * 0.8));

  function face(points, normal) {
    const base = verts.length;
    const [a, b, c] = points.map(([corner, axis]) => point(corner, axis));
    const u = b.map((v, i) => v - a[i]);
    const w = c.map((v, i) => v - a[i]);
    const cross = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const outward = cross[0] * normal[0] + cross[1] * normal[1] + cross[2] * normal[2] > 0;
    const length = Math.hypot(...normal);
    points.forEach(([corner, axis]) => verts.push({ sign: SIGNS[corner], axis, normal: normal.map((v) => v / length) }));
    for (let i = 1; i < points.length - 1; i++) {
      if (outward) index.push(base, base + i, base + i + 1);
      else index.push(base, base + i + 1, base + i);
    }
  }

  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const s of [-1, 1]) {
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => {
        const c = [0, 0, 0];
        c[axis] = s; c[u] = p; c[v] = q;
        return [cornerAt(...c), axis];
      });
      const n = [0, 0, 0];
      n[axis] = s;
      face(ring, n);
    }
  }
  const flat = index.length;
  for (let along = 0; along < 3; along++) {
    const [u, v] = [(along + 1) % 3, (along + 2) % 3];
    for (const p of [-1, 1]) for (const q of [-1, 1]) {
      const at = (end) => { const c = [0, 0, 0]; c[along] = end; c[u] = p; c[v] = q; return cornerAt(...c); };
      const n = [0, 0, 0];
      n[u] = p; n[v] = q;
      face([[at(-1), u], [at(1), u], [at(1), v], [at(-1), v]], n);
    }
  }
  for (let c = 0; c < 8; c++) face([[c, 0], [c, 1], [c, 2]], SIGNS[c]);
  return { verts, index, flatVerts: 24, flatIndex: flat };
}

const colorCache = new Map();
function linear(hex) {
  let entry = colorCache.get(hex);
  if (!entry) {
    const c = new THREE.Color(hex);
    entry = [c.r, c.g, c.b];
    colorCache.set(hex, entry);
  }
  return entry;
}

const matte = new THREE.MeshLambertMaterial({ vertexColors: true });
matte.userData.shared = true;

/** Collects boxes and merges them into one mesh, so a whole room costs a single draw call. */
export class Blocks {
  constructor() {
    this.position = [];
    this.normal = [];
    this.color = [];
    this.index = [];
  }

  /** x and z are the centre, y is the bottom face. */
  box(x, y, z, w, h, d, color, bevel = 0.04) {
    const half = [w / 2, h / 2, d / 2];
    const centre = [x, y + h / 2, z];
    const b = Math.min(bevel, w / 3, h / 3, d / 3);
    const flat = b <= 0;
    const count = flat ? TEMPLATE.flatVerts : TEMPLATE.verts.length;
    const indices = flat ? TEMPLATE.flatIndex : TEMPLATE.index.length;
    const base = this.position.length / 3;
    const [r, g, bl] = linear(color);
    for (let i = 0; i < count; i++) {
      const v = TEMPLATE.verts[i];
      for (let a = 0; a < 3; a++) {
        this.position.push(centre[a] + v.sign[a] * (a === v.axis ? half[a] : half[a] - b));
        this.normal.push(v.normal[a]);
      }
      this.color.push(r, g, bl);
    }
    for (let i = 0; i < indices; i++) this.index.push(base + TEMPLATE.index[i]);
    return this;
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(Int8Array.from(this.normal, (n) => Math.round(n * 127)), 3, true));
    g.setAttribute("color", new THREE.BufferAttribute(Uint16Array.from(this.color, (c) => Math.round(c * 65535)), 3, true));
    g.setIndex(this.index);
    return g;
  }

  mesh({ material = matte, cast = true, receive = true } = {}) {
    const mesh = new THREE.Mesh(this.geometry(), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }
}

export function block(w, h, d, color, bevel, options) {
  return new Blocks().box(0, 0, 0, w, h, d, color, bevel).mesh(options);
}

/** Soft round shadow for things that move. */
let blobTexture = null;
export function blobShadow(size = 1, opacity = 0.35) {
  if (!blobTexture) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
    g.addColorStop(0, "rgba(8,14,30,1)");
    g.addColorStop(1, "rgba(8,14,30,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    blobTexture = new THREE.CanvasTexture(c);
    blobTexture.userData = { shared: true };
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: blobTexture, transparent: true, opacity, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  mesh.renderOrder = 1;
  return mesh;
}

export function glow(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
}

export function addLights(scene, { sun = 2.5, sky = 1.65, from = [-5, 9, 7], extent = 9, size = 1024, skyColor = "#ffffff", groundColor = "#8d95b8" } = {}) {
  const hemi = new THREE.HemisphereLight(skyColor, groundColor, sky);
  const light = new THREE.DirectionalLight("#fff4e0", sun);
  light.position.set(...from);
  light.castShadow = true;
  light.shadow.mapSize.set(size, size);
  light.shadow.radius = 3;
  light.shadow.bias = -0.0008;
  light.shadow.normalBias = 0.03;
  const cam = light.shadow.camera;
  cam.left = cam.bottom = -extent;
  cam.right = cam.top = extent;
  cam.near = 0.5;
  cam.far = 60;
  scene.add(hemi, light, light.target);
  return { hemi, light };
}

export function dispose(root) {
  root.traverse((node) => {
    node.geometry?.dispose();
    node.shadow?.map?.dispose();
    const materials = node.material ? [].concat(node.material) : [];
    materials.forEach((m) => {
      if (m.userData.shared) return;
      Object.values(m).forEach((value) => { if (value?.isTexture && !value.userData?.shared) value.dispose(); });
      m.dispose();
    });
  });
}
