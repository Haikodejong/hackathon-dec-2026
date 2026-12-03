/**
 * ---------------------------
 * RoadRaiders multiplayer scene.
 * ---------------------------
 * - Fixed-tick player movement and rotation
 * - Server-synchronized bullets, lives, and collisions
 */

import Phaser from "phaser";

import { Room, Client, Callbacks } from "@colyseus/sdk";

import { BACKEND_URL } from "../backend";
import { playCrashSound, playShootSound, playTurnSound, playOuchSound, startBackgroundMusic } from "../sounds";
import { createArena, movePlayerInArena } from "../../arena";
import busSlice01 from "../../../server/src/assets/id-bus/slice01_.png";
import busSlice02 from "../../../server/src/assets/id-bus/slice02_.png";
import busSlice03 from "../../../server/src/assets/id-bus/slice03_.png";
import busSlice04 from "../../../server/src/assets/id-bus/slice04_.png";
import busSlice05 from "../../../server/src/assets/id-bus/slice05_.png";
import busSlice06 from "../../../server/src/assets/id-bus/slice06_.png";
import busSlice07 from "../../../server/src/assets/id-bus/slice07_.png";
import busSlice08 from "../../../server/src/assets/id-bus/slice08_.png";

// Import server types for strong-typing Colyseus SDK
import type server from "../../../server/src/app.config";
import type { InputData, MainRoom } from "../../../server/src/rooms/MainRoom";

const ROTATION_STEP = 45;
const ROTATION_INTERVAL_TICKS = 15;
const SHARP_TURN_DEGREES = 85;
const MOVEMENT_SPEED = 2;
const PLAYER_COLLISION_DISTANCE = 38;
const BUS_SLICES = [
    { key: "id-bus-slice01", url: busSlice01 },
    { key: "id-bus-slice02", url: busSlice02 },
    { key: "id-bus-slice03", url: busSlice03 },
    { key: "id-bus-slice04", url: busSlice04 },
    { key: "id-bus-slice05", url: busSlice05 },
    { key: "id-bus-slice06", url: busSlice06 },
    { key: "id-bus-slice07", url: busSlice07 },
    { key: "id-bus-slice08", url: busSlice08 },
];
const BUS_TEXTURE_BY_DIRECTION = [
    "id-bus-slice05",
    "id-bus-slice07",
    "id-bus-slice04",
    "id-bus-slice06",
    "id-bus-slice01",
    "id-bus-slice02",
    "id-bus-slice08",
    "id-bus-slice03",
];

export class MainScene extends Phaser.Scene {
    client = new Client<typeof server>(BACKEND_URL);
    room: Room<MainRoom>;

    currentPlayer: Phaser.Types.Physics.Arcade.ImageWithDynamicBody;
    playerEntities: { [sessionId: string]: Phaser.Types.Physics.Arcade.ImageWithDynamicBody } = {};

    wastedText: Phaser.GameObjects.Text;

    cursorKeys: Phaser.Types.Input.Keyboard.CursorKeys;
    bulletEntities: { [bulletId: string]: Phaser.GameObjects.Image } = {};
    pendingShots = 0;
    wasBlocked = false;
    turnAccumulated = 0;
    turnSign = 0;
    collidingWith = new Set<string>();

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
    turnTicksRemaining = 0;

    currentTick: number = 0;

    constructor() {
        super({ key: "mainScene" });
    }

    preload() {
        BUS_SLICES.forEach(({ key, url }) => this.load.image(key, url));
    }

    async create() {
        createArena(this);
        startBackgroundMusic();
        this.cursorKeys = this.input.keyboard.createCursorKeys();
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
            const entity = this.physics.add.image(player.x, player.y, BUS_TEXTURE_BY_DIRECTION[0]);
            entity.setScale(0.2);
            entity.setData("serverX", player.x);
            entity.setData("serverY", player.y);
            entity.setData("serverAngle", player.angle);
            this.updatePlayerDirection(entity, player.angle);
            this.updatePlayerStatus(entity, player.lives, player.invulnerable);
            this.playerEntities[sessionId] = entity;

            // is current player
            if (sessionId === this.room.sessionId) {
                this.currentPlayer = entity;
                const playerNameElement = document.querySelector<HTMLElement>("#player-name");
                if (playerNameElement) {
                    playerNameElement.textContent = player.name;
                }
                const playerLivesElement = document.querySelector<HTMLElement>("#player-lives");
                if (playerLivesElement) {
                    playerLivesElement.textContent = `Lives: ${player.lives}`;
                }
                this.wastedText.setVisible(player.lives <= 0);

                callbacks.onChange(player, () => {
                    if (playerLivesElement) {
                        playerLivesElement.textContent = `Lives: ${player.lives}`;
                    }
                    this.wastedText.setVisible(player.lives <= 0);
                    this.updatePlayerStatus(entity, player.lives, player.invulnerable);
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
                    this.updatePlayerStatus(entity, player.lives, player.invulnerable);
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
            playShootSound();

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
            this.room = await this.client.joinOrCreate("mainRoom", {});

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
    }

    fixedTick(time, delta) {
        if (this.currentPlayer.getData("lives") > 0) {
            this.currentTick++;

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

            let directionAngle = this.currentPlayer.getData("directionAngle");
            if (!this.inputPayload.turnLeft && !this.inputPayload.turnRight) {
                this.turnTicksRemaining = 0;
                this.turnAccumulated = 0;
                this.turnSign = 0;
            } else if (this.turnTicksRemaining === 0) {
                if (this.inputPayload.turnLeft) {
                    directionAngle = (directionAngle - ROTATION_STEP + 360) % 360;
                } else {
                    directionAngle = (directionAngle + ROTATION_STEP) % 360;
                }
                this.turnTicksRemaining = ROTATION_INTERVAL_TICKS;

                const sign = this.inputPayload.turnLeft ? -1 : 1;
                if (sign !== this.turnSign) {
                    this.turnSign = sign;
                    this.turnAccumulated = 0;
                }
                this.turnAccumulated += ROTATION_STEP;
                if (this.turnAccumulated > SHARP_TURN_DEGREES) {
                    playTurnSound();
                    this.turnAccumulated = 0;
                }
            }

            if (this.turnTicksRemaining > 0) {
                this.turnTicksRemaining--;
            }
            this.updatePlayerDirection(this.currentPlayer, directionAngle);

            const direction = this.inputPayload.forward ? 1 : this.inputPayload.backward ? -1 : 0;
            if (direction !== 0) {
                const angle = Phaser.Math.DegToRad(directionAngle - 90);
                const blocked = movePlayerInArena(
                    this.currentPlayer,
                    Math.cos(angle) * MOVEMENT_SPEED * direction,
                    Math.sin(angle) * MOVEMENT_SPEED * direction,
                    Object.entries(this.playerEntities)
                        .filter(([id, entity]) => id !== this.room.sessionId && entity.getData("lives") > 0)
                        .map(([, entity]) => entity),
                );
                // only play on the moment of impact, not while pushing against the wall
                if (blocked && !this.wasBlocked && this.collidingWith.size === 0) {
                    playCrashSound();
                }
                this.wasBlocked = blocked;
            } else {
                this.wasBlocked = false;
            }

        }

        this.checkPlayerCollisions();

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
            const displayedAngle = Phaser.Math.DegToRad(entity.getData("directionAngle"));
            const serverAngle = Phaser.Math.DegToRad(entity.data.values.serverAngle);
            const nextAngle = displayedAngle + Phaser.Math.Angle.Wrap(serverAngle - displayedAngle) * 0.2;
            this.updatePlayerDirection(entity, Phaser.Math.RadToDeg(nextAngle));
        }

    }

    private checkPlayerCollisions() {
        if (this.currentPlayer.getData("lives") <= 0) {
            this.collidingWith.clear();
            return;
        }

        for (const sessionId in this.playerEntities) {
            if (sessionId === this.room.sessionId) { continue; }

            const other = this.playerEntities[sessionId];
            const touching =
                other.getData("lives") > 0 &&
                Phaser.Math.Distance.Between(this.currentPlayer.x, this.currentPlayer.y, other.x, other.y) < PLAYER_COLLISION_DISTANCE;

            if (!touching) {
                this.collidingWith.delete(sessionId);
            } else if (!this.collidingWith.has(sessionId)) {
                this.collidingWith.add(sessionId);
                playOuchSound();
            }
        }
    }

    private updatePlayerDirection(
        entity: Phaser.Types.Physics.Arcade.ImageWithDynamicBody,
        angle: number,
    ): void {
        const normalizedAngle = (angle % 360 + 360) % 360;
        const directionIndex = Math.round(normalizedAngle / 45) % BUS_TEXTURE_BY_DIRECTION.length;
        const textureKey = BUS_TEXTURE_BY_DIRECTION[directionIndex];

        if (entity.texture.key !== textureKey) {
            entity.setTexture(textureKey);
        }

        entity.setAngle(0);
        entity.setData("directionAngle", normalizedAngle);
    }

    private updatePlayerStatus(
        entity: Phaser.Types.Physics.Arcade.ImageWithDynamicBody,
        lives: number,
        invulnerable: boolean,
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
    }

}