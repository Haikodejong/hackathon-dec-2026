import assert from "assert";
import { ColyseusTestServer, boot } from "@colyseus/testing";

import appConfig from "../src/app.config";
import { MainRoom, MainRoomState, Player } from "../src/rooms/MainRoom";
import { moveBulletInArena, movePlayerInArena } from "../src/rooms/arena";

describe("testing your Colyseus app", () => {
  let colyseus: ColyseusTestServer;

  before(async () => colyseus = await boot(appConfig));
  after(async () => colyseus.shutdown());

  beforeEach(async () => await colyseus.cleanup());

  it("joins the main room with three lives", async () => {
    const room = await colyseus.createRoom<MainRoomState>("mainRoom", {});

    const client1 = await colyseus.connectTo(room);

    assert.strictEqual(client1.sessionId, room.clients[0].sessionId);

    await room.waitForNextPatch();

    assert.strictEqual(client1.state.players.size, 1);
    assert.strictEqual(client1.state.players.get(client1.sessionId).lives, 3);
    assert.strictEqual(client1.state.players.get(client1.sessionId).name, "Player 1");

    const client2 = await colyseus.connectTo(room);
    await room.waitForNextPatch();

    assert.strictEqual(client2.state.players.get(client2.sessionId).name, "Player 2");
  });

  it("rotates players in 45-degree increments", async () => {
    const room = await colyseus.createRoom<MainRoomState>("mainRoom", {});
    const client = await colyseus.connectTo(room);

    await room.waitForNextPatch();
    client.send(0, {
      turnLeft: false,
      turnRight: true,
      forward: false,
      backward: false,
      shoot: false,
    });
    await room.waitForNextPatch();

    assert.strictEqual(client.state.players.get(client.sessionId).angle, 45);
  });

  it("spawns bullets at the player's position", () => {
    const room = new MainRoom();
    const player = new Player();
    player.x = 123;
    player.y = 456;
    player.angle = 90;

    room.spawnBullet(player, "owner");

    const bullet = room.state.bullets.get("0");
    assert.strictEqual(bullet.x, player.x);
    assert.strictEqual(bullet.y, player.y);
    assert.strictEqual(bullet.angle, player.angle);
  });

  it("keeps a shot at the player's origin before advancing and checks collision from there", () => {
    const room = new MainRoom();
    room.state.mapWidth = 800;
    room.state.mapHeight = 600;

    const shooter = new Player();
    shooter.x = 100;
    shooter.y = 100;
    shooter.angle = 90;
    shooter.lives = 3;
    shooter.inputQueue.push({
      turnLeft: false,
      turnRight: false,
      forward: false,
      backward: false,
      shoot: true,
      tick: 1,
    });

    const target = new Player();
    target.x = 115;
    target.y = 100;
    target.angle = 0;
    target.lives = 3;

    room.state.players.set("shooter", shooter);
    room.state.players.set("target", target);

    room.fixedTick(1000 / 60);
    const bullet = room.state.bullets.get("0");
    assert.strictEqual(bullet.x, shooter.x);
    assert.strictEqual(bullet.y, shooter.y);
    assert.strictEqual(target.lives, 3);

    room.fixedTick(1000 / 60);
    assert.strictEqual(room.state.bullets.size, 0);
    assert.strictEqual(target.lives, 2);
  });

  it("blocks player movement into an obstacle", () => {
    const player = { x: 141, y: 160 };

    movePlayerInArena(player, 2, 0);

    assert.strictEqual(player.x, 141);
    assert.strictEqual(player.y, 160);
  });

  it("stops bullets that hit an obstacle", () => {
    const bullet = { x: 150, y: 160 };

    const moved = moveBulletInArena(bullet, 8, 0, 6);

    assert.strictEqual(moved, false);
    assert.strictEqual(bullet.x, 150);
    assert.strictEqual(bullet.y, 160);
  });
});
