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
import { playCrashSound, playShootSound, playTurnSound, playOuchSound, startBackgroundMusic, stopBackgroundMusic } from "../sounds";
import { createArena, movePlayerInArena } from "../../arena";
import { DEFAULT_VEHICLE, VEHICLE_TEXTURES, getVehicleFrame } from "../vehicles";

// Import server types for strong-typing Colyseus SDK
import type server from "../../../server/src/app.config";
import type { InputData, MainRoom } from "../../../server/src/rooms/MainRoom";

const ROTATION_STEP = 45;
const ROTATION_INTERVAL_TICKS = 15;
const SHARP_TURN_DEGREES = 85;
const MOVEMENT_SPEED = 2;
const PLAYER_COLLISION_DISTANCE = 38;

export class MainScene extends Phaser.Scene {
    client = new Client<typeof server>(BACKEND_URL);
    room?: Room<MainRoom>;

    currentPlayer: Phaser.Types.Physics.Arcade.ImageWithDynamicBody;
    playerEntities: { [sessionId: string]: Phaser.Types.Physics.Arcade.ImageWithDynamicBody } = {};

    wastedText: Phaser.GameObjects.Text;
    playerIndicator: Phaser.GameObjects.Text | null = null;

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
        VEHICLE_TEXTURES.forEach(({ key, url }) => this.load.image(key, url));
    }

    async create() {
        this.room = undefined;
        const nameDisplay = document.querySelector<HTMLElement>("#player-name");
        if (nameDisplay) {
            nameDisplay.hidden = false;
        }
        const livesDisplay = document.querySelector<HTMLElement>("#player-lives");
        if (livesDisplay) {
            livesDisplay.hidden = false;
        }
        this.currentPlayer = undefined;
        this.playerEntities = {};
        this.bulletEntities = {};
        this.playerIndicator = null;
        this.pendingShots = 0;
        this.wasBlocked = false;
        this.turnAccumulated = 0;
        this.turnSign = 0;
        this.collidingWith.clear();
        this.elapsedTime = 0;
        this.turnTicksRemaining = 0;
        this.currentTick = 0;
        createArena(this);
        startBackgroundMusic();
        this.cursorKeys = this.input.keyboard.createCursorKeys();
        const fullscreenButton = document.querySelector<HTMLButtonElement>("#fullscreen-toggle");
        if (fullscreenButton) {
            const toggleFullscreen = () => this.scale.toggleFullscreen();
            const updateFullscreenButton = () => {
                fullscreenButton.textContent = this.scale.isFullscreen ? "Exit fullscreen" : "Fullscreen";
            };

            fullscreenButton.hidden = !this.scale.fullscreen.available;
            fullscreenButton.addEventListener("click", toggleFullscreen);
            this.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, updateFullscreenButton);
            this.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, updateFullscreenButton);
            this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
                fullscreenButton.removeEventListener("click", toggleFullscreen);
                this.scale.off(Phaser.Scale.Events.ENTER_FULLSCREEN, updateFullscreenButton);
                this.scale.off(Phaser.Scale.Events.LEAVE_FULLSCREEN, updateFullscreenButton);
            });
        }

        const backToMenuButton = document.querySelector<HTMLButtonElement>("#back-to-menu");
        const backToMenu = () => this.scene.start("selector");
        let sceneHasShutdown = false;
        let hasLeftRoom = false;
        const leaveRoom = () => {
            if (!this.room || hasLeftRoom) {
                return;
            }

            hasLeftRoom = true;
            void this.room.leave().catch((error) => {
                console.error("Failed to leave the main room:", error);
            });
        };

        if (backToMenuButton) {
            backToMenuButton.hidden = false;
            backToMenuButton.addEventListener("click", backToMenu);
        }

        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            sceneHasShutdown = true;
            if (backToMenuButton) {
                backToMenuButton.hidden = true;
                backToMenuButton.removeEventListener("click", backToMenu);
            }

            const playerNameElement = document.querySelector<HTMLElement>("#player-name");
            const playerLivesElement = document.querySelector<HTMLElement>("#player-lives");
            if (playerNameElement) {
                playerNameElement.textContent = "";
                playerNameElement.hidden = true;
            }
            if (playerLivesElement) {
                playerLivesElement.textContent = "";
                playerLivesElement.hidden = true;
            }

            stopBackgroundMusic();
            leaveRoom();
        });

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
        if (sceneHasShutdown) {
            leaveRoom();
            return;
        }
        if (!this.room) {
            return;
        }

        const callbacks = Callbacks.get(this.room);

        callbacks.onAdd("players", (player, sessionId) => {
            const vehicle = player.vehicle || DEFAULT_VEHICLE;
            const entity = this.physics.add.image(player.x, player.y, getVehicleFrame(vehicle, 0).key);
            entity.setData("vehicle", vehicle);
            entity.setData("serverX", player.x);
            entity.setData("serverY", player.y);
            entity.setData("serverAngle", player.angle);
            this.updatePlayerDirection(entity, player.angle);
            this.updatePlayerStatus(entity, player.lives, player.invulnerable);
            this.playerEntities[sessionId] = entity;

            // is current player
            if (sessionId === this.room.sessionId) {
                this.currentPlayer = entity;
                this.playerIndicator = this.add.text(
                    entity.x,
                    entity.y - 24,
                    player.name.replace(/^Player\s+/i, "p"),
                    {
                        color: "#ffffff",
                        fontFamily: "Arial",
                        fontSize: "16px",
                        fontStyle: "bold",
                        stroke: "#000000",
                        strokeThickness: 3,
                    },
                )
                    .setOrigin(0.5)
                    .setDepth(10)
                    .setVisible(entity.visible);
                const playerNameElement = document.querySelector<HTMLElement>("#player-name");
                if (playerNameElement) {
                    playerNameElement.textContent = player.name;
                    playerNameElement.hidden = false;
                }
                const playerLivesElement = document.querySelector<HTMLElement>("#player-lives");
                if (playerLivesElement) {
                    playerLivesElement.textContent = `Lives: ${player.lives}`;
                    playerLivesElement.hidden = false;
                }
                this.wastedText.setVisible(player.lives <= 0);

                let previousLives = player.lives;
                callbacks.onChange(player, () => {
                    entity.setData("serverX", player.x);
                    entity.setData("serverY", player.y);
                    entity.setData("serverAngle", player.angle);
                    if (
                        this.wasBlocked ||
                        this.collidingWith.size > 0 ||
                        this.isCollidingWithAnotherPlayer(player.x, player.y)
                    ) {
                        entity.setPosition(player.x, player.y);
                    }
                    if (player.lives < previousLives) {
                        playOuchSound();
                    }
                    previousLives = player.lives;
                    if (playerLivesElement) {
                        playerLivesElement.textContent = `Lives: ${player.lives}`;
                    }
                    this.wastedText.setVisible(player.lives <= 0);
                    this.updatePlayerStatus(entity, player.lives, player.invulnerable);
                    this.playerIndicator?.setVisible(entity.visible);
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
                if (sessionId === this.room.sessionId) {
                    this.playerIndicator?.destroy();
                    this.playerIndicator = null;
                }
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

        this.playerIndicator?.setPosition(this.currentPlayer.x, this.currentPlayer.y - 24);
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
                        .map(([, entity]) => ({
                            x: entity.getData("serverX"),
                            y: entity.getData("serverY"),
                        })),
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
                Phaser.Math.Distance.Between(
                    this.currentPlayer.x,
                    this.currentPlayer.y,
                    other.getData("serverX"),
                    other.getData("serverY"),
                ) < PLAYER_COLLISION_DISTANCE;

            if (!touching) {
                this.collidingWith.delete(sessionId);
            } else if (!this.collidingWith.has(sessionId)) {
                this.collidingWith.add(sessionId);
                playOuchSound();
            }
        }
    }

    private isCollidingWithAnotherPlayer(x: number, y: number): boolean {
        return Object.entries(this.playerEntities).some(
            ([sessionId, entity]) =>
                sessionId !== this.room.sessionId &&
                entity.getData("lives") > 0 &&
                Phaser.Math.Distance.Between(
                    x,
                    y,
                    entity.getData("serverX"),
                    entity.getData("serverY"),
                ) < PLAYER_COLLISION_DISTANCE,
        );
    }

    private updatePlayerDirection(
        entity: Phaser.Types.Physics.Arcade.ImageWithDynamicBody,
        angle: number,
    ): void {
        const normalizedAngle = (angle % 360 + 360) % 360;
        const { key, flipX, scale } = getVehicleFrame(entity.getData("vehicle"), normalizedAngle);

        if (entity.texture.key !== key) {
            entity.setTexture(key);
        }
        entity.setFlipX(flipX);
        entity.setScale(scale);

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