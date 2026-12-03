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
const BULLET_MUZZLE_OFFSET = 20;

export class Part4Scene extends Phaser.Scene {
    client = new Client<typeof server>(BACKEND_URL);
    room: Room<Part4Room>;

    currentPlayer: Phaser.Types.Physics.Arcade.ImageWithDynamicBody;
    playerEntities: { [sessionId: string]: Phaser.Types.Physics.Arcade.ImageWithDynamicBody } = {};
    playerChevrons: { [sessionId: string]: Phaser.GameObjects.Graphics } = {};

    debugFPS: Phaser.GameObjects.Text;
    livesText: Phaser.GameObjects.Text;
    wastedText: Phaser.GameObjects.Text;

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
        this.wastedText = this.add.text(
            this.scale.width / 2,
            this.scale.height / 2,
            "Wasted",
            {
                color: "#ff0000",
                fontFamily: "Arial",
                fontSize: "64px",
                fontStyle: "bold",
                stroke: "#000000",
                strokeThickness: 8,
            },
        )
            .setOrigin(0.5)
            .setScrollFactor(0)
            .setDepth(100)
            .setAlpha(0.2)
            .setVisible(false);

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
            const chevron = this.add.graphics();
            chevron.lineStyle(3, 0xffdd00, 1);
            chevron.beginPath();
            chevron.moveTo(-7, -BULLET_MUZZLE_OFFSET + 7);
            chevron.lineTo(0, -BULLET_MUZZLE_OFFSET);
            chevron.lineTo(7, -BULLET_MUZZLE_OFFSET + 7);
            chevron.strokePath();
            chevron.setPosition(entity.x, entity.y);
            chevron.setRotation(entity.rotation);
            chevron.setDepth(1);
            this.playerChevrons[sessionId] = chevron;
            this.updatePlayerStatus(entity, player.lives, player.invulnerable, chevron);
            this.playerEntities[sessionId] = entity;

            // is current player
            if (sessionId === this.room.sessionId) {
                this.currentPlayer = entity;
                this.livesText = this.add.text(4, 24, `Lives: ${player.lives}`, { color: "#000000" });
                this.wastedText.setVisible(player.lives <= 0);

                this.localRef = this.add.rectangle(0, 0, entity.width, entity.height);
                this.localRef.setStrokeStyle(1, 0x00ff00);

                this.remoteRef = this.add.rectangle(0, 0, entity.width, entity.height);
                this.remoteRef.setStrokeStyle(1, 0xff0000);

                callbacks.onChange(player, () => {
                    this.remoteRef.x = player.x;
                    this.remoteRef.y = player.y;
                    this.livesText.setText(`Lives: ${player.lives}`);
                    this.wastedText.setVisible(player.lives <= 0);
                    this.localRef.setVisible(player.lives > 0);
                    this.remoteRef.setVisible(player.lives > 0);
                    this.updatePlayerStatus(entity, player.lives, player.invulnerable, chevron);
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
                    this.updatePlayerStatus(entity, player.lives, player.invulnerable, chevron);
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
            const chevron = this.playerChevrons[sessionId];
            if (chevron) {
                chevron.destroy();
                delete this.playerChevrons[sessionId];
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

        if (
            this.currentPlayer.getData("lives") > 0 &&
            Phaser.Input.Keyboard.JustDown(this.cursorKeys.space)
        ) {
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
        if (this.currentPlayer.getData("lives") > 0) {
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
                this.currentPlayer.x += Math.cos(angle) * MOVEMENT_SPEED * direction;
                this.currentPlayer.y += Math.sin(angle) * MOVEMENT_SPEED * direction;
            }

            this.localRef.x = this.currentPlayer.x;
            this.localRef.y = this.currentPlayer.y;
        }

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

        for (const sessionId in this.playerChevrons) {
            const player = this.playerEntities[sessionId];
            const chevron = this.playerChevrons[sessionId];
            chevron.setPosition(player.x, player.y);
            chevron.setRotation(player.rotation);
            chevron.setVisible(player.visible);
        }

    }

    private updatePlayerStatus(
        entity: Phaser.Types.Physics.Arcade.ImageWithDynamicBody,
        lives: number,
        invulnerable: boolean,
        chevron: Phaser.GameObjects.Graphics,
    ): void {
        const blinking = entity.getData("blinking") === true;

        if (invulnerable && !blinking) {
            entity.setData("blinking", true);
            this.tweens.add({
                targets: entity,
                alpha: 0.2,
                duration: 100,
                yoyo: true,
                repeat: -1,
            });
        } else if (!invulnerable && blinking) {
            this.tweens.killTweensOf(entity);
            entity.setData("blinking", false);
            entity.setAlpha(1);
        }

        entity.setData("lives", lives);
        entity.setVisible(lives > 0 || invulnerable);
        chevron.setVisible(lives > 0 || invulnerable);
    }

}