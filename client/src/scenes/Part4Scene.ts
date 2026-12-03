/**
 * ---------------------------
 * Phaser + Colyseus - Part 4.
 * ---------------------------
 * - Connecting with the room
 * - Sending inputs at the user's framerate
 * - Update other player's positions WITH interpolation (for other players)
 * - Client-predicted input for local (current) player
 * - Fixed tickrate on both client and server
 */

import Phaser from "phaser";

import { Room, Client, Callbacks } from "@colyseus/sdk";

import { BACKEND_URL } from "../backend";
import { createArena, movePlayerInArena } from "../../arena";

// Import server types for strong-typing Colyseus SDK
import type server from "../../../server/src/app.config";
import type { InputData, Part4Room } from "../../../server/src/rooms/Part4Room";

const ROTATION_SPEED = 3;
const MOVEMENT_SPEED = 2;

export class Part4Scene extends Phaser.Scene {
    client = new Client<typeof server>(BACKEND_URL);
    room: Room<Part4Room>;

    currentPlayer: Phaser.Types.Physics.Arcade.ImageWithDynamicBody;
    playerEntities: { [sessionId: string]: Phaser.Types.Physics.Arcade.ImageWithDynamicBody } = {};

    debugFPS: Phaser.GameObjects.Text;

    localRef: Phaser.GameObjects.Rectangle;
    remoteRef: Phaser.GameObjects.Rectangle;

    cursorKeys: Phaser.Types.Input.Keyboard.CursorKeys;
    bulletEntities: { [bulletId: string]: Phaser.GameObjects.Image } = {};
    pendingShots = 0;

    inputPayload: InputData = {
        turnLeft: false,
        turnRight: false,
        forward: false,
        backward: false,
        shoot: false,
        tick: undefined,
    };

    elapsedTime = 0;
    fixedTimeStep = 1000 / 60;

    currentTick: number = 0;

    constructor() {
        super({ key: "part4" });
    }

    async create() {
        createArena(this);
        this.cursorKeys = this.input.keyboard.createCursorKeys();
        this.debugFPS = this.add.text(4, 4, "", { color: "#ff0000", });

        if (!this.textures.exists("bullet")) {
            const bulletTexture = this.add.graphics();
            bulletTexture.fillStyle(0xffff00);
            bulletTexture.fillRect(0, 0, 4, 12);
            bulletTexture.generateTexture("bullet", 4, 12);
            bulletTexture.destroy();
        }

        // connect with the room
        await this.connect();

        const callbacks = Callbacks.get(this.room);

        callbacks.onAdd("players", (player, sessionId) => {
            const entity = this.physics.add.image(player.x, player.y, 'ship_0001');
            entity.angle = player.angle;
            entity.setData('serverX', player.x);
            entity.setData('serverY', player.y);
            entity.setData('serverAngle', player.angle);
            this.playerEntities[sessionId] = entity;

            // is current player
            if (sessionId === this.room.sessionId) {
                this.currentPlayer = entity;

                this.localRef = this.add.rectangle(0, 0, entity.width, entity.height);
                this.localRef.setStrokeStyle(1, 0x00ff00);

                this.remoteRef = this.add.rectangle(0, 0, entity.width, entity.height);
                this.remoteRef.setStrokeStyle(1, 0xff0000);

                callbacks.onChange(player, () => {
                    this.remoteRef.x = player.x;
                    this.remoteRef.y = player.y;
                });

            } else {
                // listening for server updates
                callbacks.onChange(player, () => {
                    //
                    // we're going to LERP the positions during the render loop.
                    //
                    entity.setData('serverX', player.x);
                    entity.setData('serverY', player.y);
                    entity.setData('serverAngle', player.angle);
                });

            }

        });

        // remove local reference when entity is removed from the server
        callbacks.onRemove("players", (player, sessionId) => {
            const entity = this.playerEntities[sessionId];
            if (entity) {
                entity.destroy();
                delete this.playerEntities[sessionId]
            }
        });

        callbacks.onAdd("bullets", (bullet, bulletId) => {
            const entity = this.add.image(bullet.x, bullet.y, "bullet");
            entity.setAngle(bullet.angle);
            this.bulletEntities[bulletId] = entity;

            callbacks.onChange(bullet, () => {
                entity.setPosition(bullet.x, bullet.y);
            });
        });

        callbacks.onRemove("bullets", (bullet, bulletId) => {
            const entity = this.bulletEntities[bulletId];
            if (entity) {
                entity.destroy();
                delete this.bulletEntities[bulletId];
            }
        });

        // this.cameras.main.startFollow(this.ship, true, 0.2, 0.2);
        // this.cameras.main.setZoom(1);
        this.cameras.main.setBounds(0, 0, 800, 600);
    }

    async connect() {
        // add connection status text
        const connectionStatusText = this.add
            .text(0, 0, "Trying to connect with the server...")
            .setStyle({ color: "#ff0000" })
            .setPadding(4)

        try {
            this.room = await this.client.joinOrCreate("part4_room", {});

            // connection successful!
            connectionStatusText.destroy();

        } catch (e) {
            // couldn't connect
            connectionStatusText.text =  "Could not connect with the server.";
        }

    }

    update(time: number, delta: number): void {
        // skip loop if not connected yet.
        if (!this.currentPlayer) { return; }

        if (Phaser.Input.Keyboard.JustDown(this.cursorKeys.space)) {
            this.pendingShots++;
        }

        this.elapsedTime += delta;
        while (this.elapsedTime >= this.fixedTimeStep) {
            this.elapsedTime -= this.fixedTimeStep;
            this.fixedTick(time, this.fixedTimeStep);
        }

        this.debugFPS.text = `Frame rate: ${this.game.loop.actualFps}`;
    }

    fixedTick(time, delta) {
        this.currentTick++;

        // const currentPlayerRemote = this.room.state.players.get(this.room.sessionId);
        // const ticksBehind = this.currentTick - currentPlayerRemote.tick;
        // console.log({ ticksBehind });

        this.inputPayload.turnLeft = this.cursorKeys.left.isDown;
        this.inputPayload.turnRight = this.cursorKeys.right.isDown;
        this.inputPayload.forward = this.cursorKeys.up.isDown;
        this.inputPayload.backward = this.cursorKeys.down.isDown;
        this.inputPayload.shoot = this.pendingShots > 0;
        this.inputPayload.tick = this.currentTick;
        this.room.send(0, this.inputPayload);
        if (this.inputPayload.shoot) {
            this.pendingShots--;
        }

        if (this.inputPayload.turnLeft) {
            this.currentPlayer.angle = (this.currentPlayer.angle - ROTATION_SPEED + 360) % 360;
        } else if (this.inputPayload.turnRight) {
            this.currentPlayer.angle = (this.currentPlayer.angle + ROTATION_SPEED) % 360;
        }

        const direction = this.inputPayload.forward ? 1 : this.inputPayload.backward ? -1 : 0;
        if (direction !== 0) {
            const angle = Phaser.Math.DegToRad(this.currentPlayer.angle - 90);
            const dx = Math.cos(angle) * MOVEMENT_SPEED * direction;
            const dy = Math.sin(angle) * MOVEMENT_SPEED * direction;
            movePlayerInArena(this.currentPlayer, dx, dy);
        }

        this.localRef.x = this.currentPlayer.x;
        this.localRef.y = this.currentPlayer.y;

        for (let sessionId in this.playerEntities) {
            // interpolate all player entities
            // (except the current player)
            if (sessionId === this.room.sessionId) {
                continue;
            }

            const entity = this.playerEntities[sessionId];
            const { serverX, serverY } = entity.data.values;

            entity.x = Phaser.Math.Linear(entity.x, serverX, 0.2);
            entity.y = Phaser.Math.Linear(entity.y, serverY, 0.2);
            const serverAngle = Phaser.Math.DegToRad(entity.data.values.serverAngle);
            entity.rotation += Phaser.Math.Angle.Wrap(serverAngle - entity.rotation) * 0.2;
        }

    }

}