import Phaser from "phaser";
import { Client, Room } from "@colyseus/sdk";

import { createArena } from "./arena";

// custom scene class
export class GameScene extends Phaser.Scene {
  client = new Client("http://localhost:2567");
  room: Room;
  playerEntities: { [sessionId: string]: any } = {};
  cursorKeys: Phaser.Types.Input.Keyboard.CursorKeys;
  inputPayload = { left: false, right: false, up: false, down: false };

  preload() {
    // preload scene
    this.load.image(
      "ship_0001",
      "https://cdn.jsdelivr.net/gh/colyseus/tutorial-phaser@master/client/dist/assets/ship_0001.png",
    );
  }

  async create() {
    createArena(this);
    // create scene
    console.log("Joining room...");

    try {
      this.room = await this.client.joinOrCreate("my_room");
      console.log("Joined successfully!");
    } catch (e) {
      console.error(e);
    }
  }

  update(time: number, delta: number): void {
    // game loop
  }
}

// game config
const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 800,
  height: 600,
  backgroundColor: "#11151c",
  parent: "phaser-example",
  physics: { default: "arcade" },
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [GameScene],
};

// instantiate the game
const game = new Phaser.Game(config);
