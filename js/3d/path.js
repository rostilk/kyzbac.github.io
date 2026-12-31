// A* on a small grid with diagonal steps that never cut a corner.

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function findPath(isOpen, start, goal) {
  const key = (x, z) => `${x},${z}`;
  if (!isOpen(goal[0], goal[1])) return null;
  const guess = (x, z) => {
    const dx = Math.abs(x - goal[0]);
    const dz = Math.abs(z - goal[1]);
    return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
  };
  const open = [{ x: start[0], z: start[1], cost: 0, score: guess(...start) }];
  const best = new Map([[key(...start), 0]]);
  const came = new Map();
  while (open.length) {
    let pick = 0;
    for (let i = 1; i < open.length; i++) if (open[i].score < open[pick].score) pick = i;
    const [node] = open.splice(pick, 1);
    if (node.x === goal[0] && node.z === goal[1]) {
      const path = [[node.x, node.z]];
      for (let k = key(node.x, node.z); came.has(k); k = key(...path[0])) path.unshift(came.get(k));
      return path;
    }
    for (const [dx, dz] of STEPS) {
      const x = node.x + dx;
      const z = node.z + dz;
      if (!isOpen(x, z) || (dx && dz && (!isOpen(node.x + dx, node.z) || !isOpen(node.x, node.z + dz)))) continue;
      const cost = node.cost + (dx && dz ? 1.414 : 1);
      const k = key(x, z);
      if (cost >= (best.get(k) ?? Infinity)) continue;
      best.set(k, cost);
      came.set(k, [node.x, node.z]);
      open.push({ x, z, cost, score: cost + guess(x, z) });
    }
  }
  return null;
}
