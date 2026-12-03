import { Room, Client, Messages } from "colyseus";
import { Schema, type, MapSchema } from "@colyseus/schema";
import {
  ARENA,
  getRandomFreePosition,
  movePlayerWithInputInArena,
} from "./arena";

export interface InputData {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export class Player extends Schema {
  @type("number") x: number;
  @type("number") y: number;
  @type("number") tick: number;

  inputQueue: InputData[] = [];
}

export class MyRoomState extends Schema {
  @type("number") mapWidth: number;
  @type("number") mapHeight: number;
  @type({ map: Player }) players = new MapSchema<Player>();
}

export class Part3Room extends Room {
  state = new MyRoomState();
  fixedTimeStep = 1000 / 60;

  messages = {
    0: (client: Client, input: InputData) => {
      // handle player input
      const player = this.state.players.get(client.sessionId);

      // enqueue input to user input buffer.
      player.inputQueue.push(input);
    }
  }

  onCreate (options: any) {
    // set map dimensions
    this.state.mapWidth = ARENA.width;
    this.state.mapHeight = ARENA.height;

    this.setSimulationInterval((deltaTime) => {
      this.update(deltaTime);
    });
  }

  update(deltaTime: number) {
    this.state.players.forEach(player => {
      let input: InputData;

      // dequeue player inputs
      while (input = player.inputQueue.shift()) {
        movePlayerWithInputInArena(player, input);
      }
    });
  }

  onJoin (client: Client, options: any) {
    console.log("Joined!", { roomId: this.roomId, sessionId: client.sessionId });

    const player = new Player();
    const position = getRandomFreePosition();
    player.x = position.x;
    player.y = position.y;

    this.state.players.set(client.sessionId, player);
  }

  onLeave (client: Client, code: number) {
    console.log("Left!", { roomId: this.roomId, sessionId: client.sessionId });
    this.state.players.delete(client.sessionId);
  }

  onDispose() {
    console.log("Disposing room", this.roomId, "...");
  }

}
