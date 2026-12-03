export const ARENA = { width: 800, height: 600, wall: 24 };
export const PLAYER_RADIUS = 14;

export const OBSTACLES = [
  { x: 160, y: 130, w: 64, h: 64 },
  { x: 576, y: 130, w: 64, h: 64 },
  { x: 160, y: 406, w: 64, h: 64 },
  { x: 576, y: 406, w: 64, h: 64 },
  { x: 336, y: 288, w: 128, h: 24 },
];

export interface ArenaInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export function isFree(x: number, y: number) {
  const min = ARENA.wall + PLAYER_RADIUS;
  if (x < min || x > ARENA.width - min || y < min || y > ARENA.height - min) {
    return false;
  }

  return !isObstacleCollision(x, y, PLAYER_RADIUS);
}

export function isObstacleCollision(x: number, y: number, radius: number) {
  return OBSTACLES.some(
    (obstacle) =>
      x > obstacle.x - radius &&
      x < obstacle.x + obstacle.w + radius &&
      y > obstacle.y - radius &&
      y < obstacle.y + obstacle.h + radius,
  );
}

export function moveBulletInArena(
  bullet: { x: number; y: number },
  dx: number,
  dy: number,
  radius: number,
) {
  const nextX = bullet.x + dx;
  const nextY = bullet.y + dy;

  if (
    isObstacleCollision(bullet.x, bullet.y, radius) ||
    isObstacleCollision(nextX, nextY, radius)
  ) {
    return false;
  }

  bullet.x = nextX;
  bullet.y = nextY;
  return true;
}

export function getRandomFreePosition() {
  let x: number;
  let y: number;

  do {
    x = Math.random() * ARENA.width;
    y = Math.random() * ARENA.height;
  } while (!isFree(x, y));

  return { x, y };
}

export function movePlayerInArena(
  player: { x: number; y: number },
  dx: number,
  dy: number,
) {
  if (isFree(player.x + dx, player.y)) {
    player.x += dx;
  }

  if (isFree(player.x, player.y + dy)) {
    player.y += dy;
  }
}

export function movePlayerWithInputInArena(
  player: { x: number; y: number },
  input: ArenaInput,
) {
  const velocity = 2;
  const dx = input.left ? -velocity : input.right ? velocity : 0;
  const dy = input.up ? -velocity : input.down ? velocity : 0;

  movePlayerInArena(player, dx, dy);
}
