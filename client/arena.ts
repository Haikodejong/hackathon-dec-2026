import Phaser from "phaser";

export const ARENA = { width: 800, height: 600, wall: 24 };
const PLAYER_RADIUS = 18;

type Point = { x: number; y: number };

// Blocks moves into another player, but still lets overlapping players drive apart.
function hitsOtherPlayer(x: number, y: number, from: Point, others: Point[]) {
  const minDistance = PLAYER_RADIUS * 2;
  return others.some((other) => {
    const next = Math.hypot(x - other.x, y - other.y);
    const current = Math.hypot(from.x - other.x, from.y - other.y);
    return next < minDistance && next < current;
  });
}

// Cover blocks (top-left x/y, width, height). Keep identical to MainRoom.ts.
export const OBSTACLES = [
  { x: 160, y: 130, w: 64, h: 64 },
  { x: 576, y: 130, w: 64, h: 64 },
  { x: 160, y: 406, w: 64, h: 64 },
  { x: 576, y: 406, w: 64, h: 64 },
  { x: 336, y: 288, w: 128, h: 24 },
];

function isFree(x: number, y: number) {
  const min = ARENA.wall + PLAYER_RADIUS;
  if (x < min || x > ARENA.width - min || y < min || y > ARENA.height - min) {
    return false;
  }

  return !OBSTACLES.some(
    (obstacle) =>
      x > obstacle.x - PLAYER_RADIUS &&
      x < obstacle.x + obstacle.w + PLAYER_RADIUS &&
      y > obstacle.y - PLAYER_RADIUS &&
      y < obstacle.y + obstacle.h + PLAYER_RADIUS,
  );
}

export function movePlayerInArena(
  player: { x: number; y: number },
  dx: number,
  dy: number,
  others: Point[] = [],
) {
  let blocked = false;

  if (
    isFree(player.x + dx, player.y) &&
    !hitsOtherPlayer(player.x + dx, player.y, player, others)
  ) {
    player.x += dx;
  } else if (dx !== 0) {
    blocked = true;
  }

  if (
    isFree(player.x, player.y + dy) &&
    !hitsOtherPlayer(player.x, player.y + dy, player, others)
  ) {
    player.y += dy;
  } else if (dy !== 0) {
    blocked = true;
  }

  return blocked;
}

export function createArena(scene: Phaser.Scene) {
  const { width, height, wall } = ARENA;
  const g = scene.add.graphics();
  const rnd = new Phaser.Math.RandomDataGenerator(["arena"]); // same look for every player

  // floor tiles
  const tile = 40;
  for (let y = 0; y < height; y += tile) {
    for (let x = 0; x < width; x += tile) {
      g.fillStyle(rnd.pick([0x2b3340, 0x2e3744, 0x303a48]));
      g.fillRect(x, y, tile, tile);
      g.lineStyle(1, 0x1f2631);
      g.strokeRect(x, y, tile, tile);
    }
  }

  // scorch marks and debris
  for (let i = 0; i < 18; i++) {
    g.fillStyle(0x11151c, 0.25);
    g.fillCircle(
      rnd.between(50, 750),
      rnd.between(50, 550),
      rnd.between(6, 22),
    );
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle(0x596577, 0.7);
    g.fillRect(rnd.between(30, 766), rnd.between(30, 566), 3, 3);
  }

  // center emblem
  g.lineStyle(4, 0x38bdf8, 0.35);
  g.strokeCircle(width / 2, height / 2, 100);
  g.lineStyle(2, 0x38bdf8, 0.2);
  g.strokeCircle(width / 2, height / 2, 86);
  g.lineBetween(width / 2, wall, width / 2, height - wall);

  // team spawn zones
  g.fillStyle(0x3b82f6, 0.15);
  g.fillRect(wall, 220, 70, 160);
  g.fillStyle(0xef4444, 0.15);
  g.fillRect(width - wall - 70, 220, 70, 160);

  // outer wall
  g.fillStyle(0x64748b);
  g.fillRect(0, 0, width, wall);
  g.fillRect(0, height - wall, width, wall);
  g.fillRect(0, 0, wall, height);
  g.fillRect(width - wall, 0, wall, height);

  // hazard stripes along top and bottom walls
  g.fillStyle(0xfacc15);
  for (let x = wall; x < width - wall - 16; x += 32) {
    for (const y of [8, height - 16]) {
      g.fillPoints(
        [
          new Phaser.Math.Vector2(x + 8, y),
          new Phaser.Math.Vector2(x + 20, y),
          new Phaser.Math.Vector2(x + 12, y + 8),
          new Phaser.Math.Vector2(x, y + 8),
        ],
        true,
      );
    }
  }
  g.lineStyle(3, 0x38bdf8, 0.8);
  g.strokeRect(wall, wall, width - wall * 2, height - wall * 2);

  // cover blocks with shadow and bevel
  for (const o of OBSTACLES) {
    g.fillStyle(0x000000, 0.35);
    g.fillRect(o.x + 8, o.y + 8, o.w, o.h);
    g.fillStyle(0x92643a);
    g.fillRect(o.x, o.y, o.w, o.h);
    g.fillStyle(0xb9854f);
    g.fillRect(o.x + 5, o.y + 5, o.w - 10, o.h - 10);
    g.lineStyle(3, 0x6b4526);
    g.strokeRect(o.x, o.y, o.w, o.h);
    g.lineBetween(o.x + 5, o.y + 5, o.x + o.w - 5, o.y + o.h - 5);
    g.lineBetween(o.x + o.w - 5, o.y + 5, o.x + 5, o.y + o.h - 5);
  }
}
