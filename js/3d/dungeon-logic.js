import { random } from "./math.js";

// Room placement on a whole-number grid. A rectangle is { x, z, w, d } with x and z at its corner.

const SIDES = [
  { name: "east", dx: 1, dz: 0 },
  { name: "west", dx: -1, dz: 0 },
  { name: "south", dx: 0, dz: 1 },
  { name: "north", dx: 0, dz: -1 }
];

export function overlaps(a, b, gap = 0) {
  return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.z < b.z + b.d + gap && a.z + a.d + gap > b.z;
}

function candidate(rng, from, side) {
  const length = rng.int(2, 3);
  const w = rng.pick([3, 5, 5, 6, 7]);
  const d = rng.pick([3, 5, 5, 6, 7]);
  const alongX = side.dx !== 0;
  // The door sits anywhere on the wall except the corners, on both rooms.
  const door = alongX ? from.z + rng.int(1, from.d - 2) : from.x + rng.int(1, from.w - 2);
  const shift = rng.int(1, (alongX ? d : w) - 2);
  const hall = alongX
    ? { x: side.dx > 0 ? from.x + from.w : from.x - length, z: door, w: length, d: 1 }
    : { x: door, z: side.dz > 0 ? from.z + from.d : from.z - length, w: 1, d: length };
  const room = alongX
    ? { x: side.dx > 0 ? hall.x + length : hall.x - w, z: door - shift, w, d }
    : { x: door - shift, z: side.dz > 0 ? hall.z + length : hall.z - d, w, d };
  return { room, hall, length };
}

export function generate(seed, target = 12) {
  const rng = random(seed);
  const rooms = [{ id: 0, x: -2, z: -2, w: 5, d: 5, parent: -1, distance: 0, links: 0 }];
  const halls = [];
  const steps = [{ type: "room", room: rooms[0] }];
  let rejected = 0;

  for (let attempt = 0; rooms.length < target && attempt < target * 60; attempt++) {
    const open = rooms.filter((room) => room.links < (room.id === 0 ? 3 : 4));
    const from = rng() < 0.3 ? open[open.length - 1] : rng.pick(open);
    const { room, hall, length } = candidate(rng, from, rng.pick(SIDES));
    const blocked = rooms.some((other) => overlaps(room, other, 1) || (other !== from && overlaps(hall, other, 1)))
      || halls.some((other) => overlaps(room, other, 1) || overlaps(hall, other, 1));
    if (blocked) {
      rejected += 1;
      steps.push({ type: "reject", room });
      continue;
    }
    Object.assign(room, { id: rooms.length, parent: from.id, distance: from.distance + length + 1, links: 1 });
    Object.assign(hall, { from: from.id, to: room.id });
    from.links += 1;
    rooms.push(room);
    halls.push(hall);
    steps.push({ type: "hall", hall }, { type: "room", room });
  }

  const exit = rooms.reduce((far, room) => (room.distance > far.distance ? room : far), rooms[0]);
  rooms.forEach((room) => {
    room.kind = room.id === 0 ? "start" : room === exit ? "exit" : room.links === 1 ? "treasure" : "room";
  });
  return { seed, rooms, halls, steps, rejected, exit, path: pathTo(exit, rooms, halls), bounds: boundsOf(rooms) };
}

const centre = (r) => [r.x + r.w / 2, r.z + r.d / 2];

/** Points from the entrance to the exit, turning only inside rooms. */
function pathTo(exit, rooms, halls) {
  const chain = [];
  for (let room = exit; room; room = rooms[room.parent]) chain.unshift(room);
  const points = [centre(chain[0])];
  for (let i = 1; i < chain.length; i++) {
    const hall = halls.find((h) => h.to === chain[i].id);
    const alongX = hall.w > hall.d || (hall.w === hall.d && hall.x + hall.w === chain[i].x);
    const [hx, hz] = centre(hall);
    const [ax, az] = points[points.length - 1];
    const [bx, bz] = centre(chain[i]);
    if (alongX) points.push([ax, hz], [bx, hz], [bx, bz]);
    else points.push([hx, az], [hx, bz], [bx, bz]);
  }
  return points.filter((p, i) => !i || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
}

function boundsOf(rooms) {
  const x0 = Math.min(...rooms.map((r) => r.x));
  const z0 = Math.min(...rooms.map((r) => r.z));
  const x1 = Math.max(...rooms.map((r) => r.x + r.w));
  const z1 = Math.max(...rooms.map((r) => r.z + r.d));
  return { x: x0, z: z0, w: x1 - x0, d: z1 - z0 };
}
