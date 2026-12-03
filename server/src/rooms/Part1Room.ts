import { Room, Client } from "colyseus";
import { Schema, type, MapSchema } from "@colyseus/schema";
import {
  ARENA,
  getRandomFreePosition,
  movePlayerWithInputInArena,
} from "./arena";

export class Player extends Schema {
  @type("number") x: number;
  @type("number") y: number;
}

export class MyRoomState extends Schema {
  @type("number") mapWidth: number;
  @type("number") mapHeight: number;
  @type({ map: Player }) players = new MapSchema<Player>();
}

export class Part1Room extends Room {
  state = new MyRoomState();

  messages = {
    // handle player input
    0: (
      client: Client,
      input: { left: boolean; right: boolean; up: boolean; down: boolean },
    ) => {
      const player = this.state.players.get(client.sessionId);
      movePlayerWithInputInArena(player, input);
    },
  };

  onCreate(options: any) {
    // set map dimensions
    this.state.mapWidth = ARENA.width;
    this.state.mapHeight = ARENA.height;
  }

  onJoin(client: Client, options: any) {
    console.log("Joined!", {
      roomId: this.roomId,
      sessionId: client.sessionId,
    });

    // create player at a random free position
    const player = new Player();
    const position = getRandomFreePosition();
    player.x = position.x;
    player.y = position.y;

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
