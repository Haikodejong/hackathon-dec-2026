import { Room, Client } from "colyseus";
import { Schema, type, MapSchema } from "@colyseus/schema";
import {
  ARENA,
  getRandomFreePosition,
  moveBulletInArena,
  movePlayerInArena,
  PLAYER_RADIUS,
} from "./arena.js";

const ROTATION_STEP = 45;
const ROTATION_INTERVAL_TICKS = 15;
const MOVEMENT_SPEED = 2;
const BULLET_SPEED = 500;
const BULLET_HIT_RADIUS = 6;
const STARTING_LIVES = 3;
const VEHICLES = ["bus", "duck", "motorcycle"];
const INVULNERABILITY_DURATION = 3000;

function distanceSquaredToSegment(
  pointX: number,
  pointY: number,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
) {
  const segmentX = endX - startX;
  const segmentY = endY - startY;
  const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;
  const projection = segmentLengthSquared === 0
    ? 0
    : Math.max(
        0,
        Math.min(
          1,
          ((pointX - startX) * segmentX + (pointY - startY) * segmentY) /
            segmentLengthSquared,
        ),
      );
  const closestX = startX + projection * segmentX;
  const closestY = startY + projection * segmentY;
  const dx = pointX - closestX;
  const dy = pointY - closestY;

  return dx * dx + dy * dy;
}

export interface InputData {
  turnLeft: boolean;
  turnRight: boolean;
  forward: boolean;
  backward: boolean;
  shoot: boolean;
  tick?: number;
}

export class Bullet extends Schema {
  @type("number") x: number;
  @type("number") y: number;
  @type("number") angle: number;
  @type("string") ownerSessionId: string;
}

export class Player extends Schema {
  @type("string") name: string;
  @type("string") vehicle: string;
  @type("number") x: number;
  @type("number") y: number;
  @type("number") angle: number;
  @type("number") lives: number;
  @type("boolean") invulnerable: boolean;
  @type("number") tick: number;
  inputQueue: InputData[] = [];
  invulnerabilityTicksRemaining = 0;
  turnTicksRemaining = 0;
}

export class MainRoomState extends Schema {
  @type("number") mapWidth: number;
  @type("number") mapHeight: number;
  @type({ map: Player }) players = new MapSchema<Player>();
  @type({ map: Bullet }) bullets = new MapSchema<Bullet>();
}

export class MainRoom extends Room {
  state = new MainRoomState();
  fixedTimeStep = 1000 / 60;
  nextBulletId = 0;
  nextPlayerNumber = 1;

  messages = {
    0: (client: Client, input: InputData) => {
      // handle player input
      const player = this.state.players.get(client.sessionId);

      // enqueue input to user input buffer.
      player.inputQueue.push(input);
    },
  };

  onCreate(options: any) {
    // set map dimensions
    this.state.mapWidth = ARENA.width;
    this.state.mapHeight = ARENA.height;

    let elapsedTime = 0;
    this.setSimulationInterval((deltaTime) => {
      elapsedTime += deltaTime;

      while (elapsedTime >= this.fixedTimeStep) {
        elapsedTime -= this.fixedTimeStep;
        this.fixedTick(this.fixedTimeStep);
      }
    });
  }

  fixedTick(timeStep: number) {
    const bulletsAtStartOfTick = new Set(this.state.bullets.keys());

    this.state.players.forEach((player, sessionId) => {
      if (player.invulnerabilityTicksRemaining > 0) {
        player.invulnerabilityTicksRemaining--;
        if (player.invulnerabilityTicksRemaining === 0) {
          player.invulnerable = false;
        }
      }

      if (player.lives <= 0) {
        player.inputQueue.length = 0;
        return;
      }

      if (player.turnTicksRemaining > 0) {
        player.turnTicksRemaining--;
      }

      let input: InputData;

      // dequeue player inputs
      while ((input = player.inputQueue.shift())) {
        if (input.turnLeft) {
          if (player.turnTicksRemaining === 0) {
            player.angle = (player.angle - ROTATION_STEP + 360) % 360;
            player.turnTicksRemaining = ROTATION_INTERVAL_TICKS;
          }
        } else if (input.turnRight) {
          if (player.turnTicksRemaining === 0) {
            player.angle = (player.angle + ROTATION_STEP) % 360;
            player.turnTicksRemaining = ROTATION_INTERVAL_TICKS;
          }
        } else {
          player.turnTicksRemaining = 0;
        }

        const direction = input.forward ? 1 : input.backward ? -1 : 0;
        if (direction !== 0) {
          const angle = ((player.angle - 90) * Math.PI) / 180;
          const dx = Math.cos(angle) * MOVEMENT_SPEED * direction;
          const dy = Math.sin(angle) * MOVEMENT_SPEED * direction;
          const others: Player[] = [];
          this.state.players.forEach((other, otherId) => {
            if (otherId !== sessionId && other.lives > 0) {
              others.push(other);
            }
          });
          movePlayerInArena(player, dx, dy, others);
        }

        if (input.shoot) {
          this.spawnBullet(player, sessionId);
        }

        player.tick = input.tick;
      }
    });

    const deltaSeconds = timeStep / 1000;
    this.state.bullets.forEach((bullet, bulletId) => {
      if (!bulletsAtStartOfTick.has(bulletId)) {
        return;
      }

      const startX = bullet.x;
      const startY = bullet.y;
      const angle = ((bullet.angle - 90) * Math.PI) / 180;
      const bulletMoved = moveBulletInArena(
        bullet,
        Math.cos(angle) * BULLET_SPEED * deltaSeconds,
        Math.sin(angle) * BULLET_SPEED * deltaSeconds,
        BULLET_HIT_RADIUS,
      );
      if (!bulletMoved) {
        this.state.bullets.delete(bulletId);
        return;
      }

      let hitPlayer = false;
      this.state.players.forEach((player, sessionId) => {
        if (
          hitPlayer ||
          player.lives <= 0 ||
          sessionId === bullet.ownerSessionId
        ) {
          return;
        }

        const collisionRadius = PLAYER_RADIUS + BULLET_HIT_RADIUS;
        if (
          distanceSquaredToSegment(
            player.x,
            player.y,
            startX,
            startY,
            bullet.x,
            bullet.y,
          ) > collisionRadius * collisionRadius
        ) {
          return;
        }

        if (!player.invulnerable) {
          player.lives--;
          player.invulnerable = true;
          player.invulnerabilityTicksRemaining = Math.ceil(
            INVULNERABILITY_DURATION / this.fixedTimeStep,
          );
        }

        this.state.bullets.delete(bulletId);
        hitPlayer = true;
      });

      if (hitPlayer) {
        return;
      }

      if (
        bullet.x < 0 ||
        bullet.x > this.state.mapWidth ||
        bullet.y < 0 ||
        bullet.y > this.state.mapHeight
      ) {
        this.state.bullets.delete(bulletId);
      }
    });
  }

  spawnBullet(player: Player, ownerSessionId: string) {
    const bullet = new Bullet();
    bullet.x = player.x;
    bullet.y = player.y;
    bullet.angle = player.angle;
    bullet.ownerSessionId = ownerSessionId;

    this.state.bullets.set(String(this.nextBulletId++), bullet);
  }

  onJoin(client: Client, options: any) {
    const player = new Player();
    player.name = `Player ${this.nextPlayerNumber++}`;
    player.x = Math.random() * this.state.mapWidth;
    player.y = Math.random() * this.state.mapHeight;
    player.angle = 0;
    const taken = new Set<string>();
    this.state.players.forEach((other) => taken.add(other.vehicle));
    const available = VEHICLES.filter((vehicle) => !taken.has(vehicle));
    // when every vehicle is in use, duplicates are allowed
    const choices = available.length > 0 ? available : VEHICLES;
    player.vehicle = choices[Math.floor(Math.random() * choices.length)];
    player.lives = STARTING_LIVES;
    player.invulnerable = false;

    const position = getRandomFreePosition();
    player.x = position.x;
    player.y = position.y;

    this.state.players.set(client.sessionId, player);
  }

  onLeave(client: Client, code: number) {
    this.state.players.delete(client.sessionId);
  }
}
