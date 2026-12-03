import { Room, Client } from "colyseus";
import { Schema, type, MapSchema } from "@colyseus/schema";
import { ARENA, getRandomFreePosition, movePlayerInArena } from "./arena";

const ROTATION_SPEED = 3;
const MOVEMENT_SPEED = 2;
const BULLET_SPEED = 500;
const BULLET_MUZZLE_OFFSET = 20;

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
}

export class Player extends Schema {
  @type("number") x: number;
  @type("number") y: number;
  @type("number") angle: number;
  @type("number") tick: number;
  inputQueue: InputData[] = [];
}

export class MyRoomState extends Schema {
  @type("number") mapWidth: number;
  @type("number") mapHeight: number;
  @type({ map: Player }) players = new MapSchema<Player>();
  @type({ map: Bullet }) bullets = new MapSchema<Bullet>();
}

export class Part4Room extends Room {
  state = new MyRoomState();
  fixedTimeStep = 1000 / 60;
  nextBulletId = 0;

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
    this.state.players.forEach((player) => {
      let input: InputData;

      // dequeue player inputs
      while ((input = player.inputQueue.shift())) {
        if (input.turnLeft) {
          player.angle = (player.angle - ROTATION_SPEED + 360) % 360;
        } else if (input.turnRight) {
          player.angle = (player.angle + ROTATION_SPEED) % 360;
        }

        const direction = input.forward ? 1 : input.backward ? -1 : 0;
        if (direction !== 0) {
          const angle = ((player.angle - 90) * Math.PI) / 180;
          player.x += Math.cos(angle) * MOVEMENT_SPEED * direction;
          player.y += Math.sin(angle) * MOVEMENT_SPEED * direction;
        }

        if (input.shoot) {
          this.spawnBullet(player);
        }
        movePlayerInArena(player, input);

        player.tick = input.tick;
      }
    });

    const deltaSeconds = timeStep / 1000;
    this.state.bullets.forEach((bullet, bulletId) => {
      const angle = ((bullet.angle - 90) * Math.PI) / 180;
      bullet.x += Math.cos(angle) * BULLET_SPEED * deltaSeconds;
      bullet.y += Math.sin(angle) * BULLET_SPEED * deltaSeconds;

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

  spawnBullet(player: Player) {
    const angle = ((player.angle - 90) * Math.PI) / 180;
    const bullet = new Bullet();
    bullet.x = player.x + Math.cos(angle) * BULLET_MUZZLE_OFFSET;
    bullet.y = player.y + Math.sin(angle) * BULLET_MUZZLE_OFFSET;
    bullet.angle = player.angle;

    this.state.bullets.set(String(this.nextBulletId++), bullet);
  }

  onJoin(client: Client, options: any) {
    console.log("Joined!", {
      roomId: this.roomId,
      sessionId: client.sessionId,
    });

    const player = new Player();
    player.x = Math.random() * this.state.mapWidth;
    player.y = Math.random() * this.state.mapHeight;
    player.angle = 0;
    // const position = getRandomFreePosition();
    // player.x = position.x;
    // player.y = position.y;

    this.state.players.set(client.sessionId, player);
  }

  onLeave(client: Client, code: number) {
    console.log("Left!", { roomId: this.roomId, sessionId: client.sessionId });
    this.state.players.delete(client.sessionId);
  }

  onDispose() {
    console.log("Disposing room", this.roomId, "...");
  }
}
