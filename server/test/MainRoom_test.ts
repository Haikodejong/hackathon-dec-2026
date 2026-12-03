import assert from "assert";
import { ColyseusTestServer, boot } from "@colyseus/testing";

import appConfig from "../src/app.config";
import { MainRoomState } from "../src/rooms/MainRoom";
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
  });

  it("blocks player movement into an obstacle", () => {
    const player = { x: 145, y: 160 };

    movePlayerInArena(player, 2, 0);

    assert.strictEqual(player.x, 145);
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
