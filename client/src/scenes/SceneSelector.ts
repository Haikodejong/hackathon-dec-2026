import Phaser from "phaser";
import logoUrl from "../../../server/src/assets/logos/roadraiders-1.jpeg";
import palmTreeUrl from "../../../server/src/assets/scene/watercolor-palm-tree-transparent-background-free-png.png";
import introMusicUrl from "../../../server/src/assets/sounds/scene/atlasaudio-synthwave-625677.mp3";

export class SceneSelector extends Phaser.Scene {
  private musicEnabled = true;

  constructor() {
    super({ key: "selector", active: true });
  }

  preload() {
    this.load.image("roadraiders-logo", logoUrl);
    this.load.image("palm-tree", palmTreeUrl);
    this.load.audio("selector-intro", introMusicUrl);
    this.load.image(
      "ship_0001",
      "https://cdn.jsdelivr.net/gh/colyseus/tutorial-phaser@master/client/dist/assets/ship_0001.png",
    );
  }

  create() {
    const { width, height } = this.scale;
    const centerX = width / 2;
    const fullscreenButton = document.querySelector<HTMLButtonElement>("#fullscreen-toggle");

    if (fullscreenButton) {
      const toggleFullscreen = () => this.scale.toggleFullscreen();
      const updateFullscreenButton = () => {
        fullscreenButton.textContent = this.scale.isFullscreen
          ? "Exit fullscreen"
          : "Fullscreen";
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

    const introMusic =
      this.sound.get("selector-intro") ??
      this.sound.add("selector-intro", { loop: true, volume: 0.5 });

    const playIntroMusic = () => {
      if (this.musicEnabled && !introMusic.isPlaying) {
        introMusic.play();
      }
    };
    const unlockedEvent = Phaser.Sound.Events.UNLOCKED;

    if (this.sound.locked) {
      this.sound.once(unlockedEvent, playIntroMusic);
    }

    playIntroMusic();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.sound.off(unlockedEvent, playIntroMusic);
      introMusic.stop();
    });

    this.drawBackdrop(width, height);

    const logo = this.add.image(centerX, height * 0.39, "roadraiders-logo");
    const logoScale = Math.min(
      (width * 0.62) / logo.width,
      (height * 0.58) / logo.height,
    );
    logo.setScale(logoScale);
    logo.setBlendMode(Phaser.BlendModes.SCREEN);
    logo.setDepth(2);

    const startGame = () => this.scene.start("mainScene");
    const startPrompt = this.add
      .text(centerX, height * 0.77, "PRESS ENTER OR CLICK TO START", {
        color: "#ffffff",
        fontFamily: "Arial",
        fontSize: "18px",
        fontStyle: "bold",
        stroke: "#20091f",
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .setDepth(3);

    startPrompt.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, startGame);
    startPrompt.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => {
      startPrompt.setColor("#ffd166");
    });
    startPrompt.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
      startPrompt.setColor("#ffffff");
    });

    this.input.keyboard.once(
      Phaser.Input.Keyboard.Events.KEY_DOWN + "ENTER",
      startGame,
    );

    this.add
      .text(18, height - 24, "ROADRAIDERS // MULTIPLAYER", {
        color: "#ffffff",
        fontFamily: "Arial",
        fontSize: "11px",
      })
      .setAlpha(0.7)
      .setDepth(3);

    this.add
      .text(centerX, height - 24, "ARROWS TO DRIVE  -  SPACE TO FIRE", {
        color: "#ffffff",
        fontFamily: "Arial",
        fontSize: "11px",
      })
      .setOrigin(0.5)
      .setAlpha(0.6)
      .setDepth(3);

    const musicToggle = this.add
      .text(width - 18, height - 24, "", {
        color: "#ffd166",
        fontFamily: "Arial",
        fontSize: "11px",
        fontStyle: "bold",
        backgroundColor: "#230c20",
        padding: { left: 10, right: 10, top: 7, bottom: 7 },
      })
      .setOrigin(1)
      .setInteractive({ useHandCursor: true })
      .setDepth(3);

    const updateMusicToggle = () => {
      musicToggle
        .setText(`MUSIC: ${this.musicEnabled ? "ON" : "OFF"}`)
        .setColor(this.musicEnabled ? "#ffd166" : "#ffffff");
    };

    musicToggle.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      this.musicEnabled = !this.musicEnabled;
      if (!this.musicEnabled) {
        introMusic.stop();
      } else {
        introMusic.play();
      }
      updateMusicToggle();
    });
    updateMusicToggle();
  }

  private drawBackdrop(width: number, height: number) {
    const background = this.add.graphics().setDepth(-2);
    const bands = 256;

    for (let i = 0; i < bands; i++) {
      const progress = i / (bands - 1);
      const color =
        progress < 0.44
          ? this.mixColor(0xa8593b, 0xc13e79, progress / 0.44)
          : this.mixColor(0xc13e79, 0x100718, (progress - 0.44) / 0.56);

      background.fillStyle(color);
      background.fillRect(0, (height * i) / bands, width, height / bands);
    }

    background.fillStyle(0xf4528b, 0.12);
    background.fillEllipse(width / 2, height * 0.4, width * 0.9, height * 0.48);
    background.fillStyle(0x0b0615, 0.3);
    background.fillRect(0, height * 0.72, width, height * 0.28);

    const leftPalm = this.add
      .image(width * 0.075, height / 2, "palm-tree")
      .setTintFill(0x140812)
      .setDepth(-1)
      .setAlpha(0.65);
    const rightPalm = this.add
      .image(width * 0.925, height / 2, "palm-tree")
      .setFlipX(true)
      .setTintFill(0x140812)
      .setDepth(-1)
      .setAlpha(0.65);
    const palmScale = height / leftPalm.height;
    leftPalm.setScale(palmScale * 0.82, palmScale);
    rightPalm.setScale(palmScale * 0.82, palmScale);

    const fade = this.add.graphics().setDepth(0);
    const fadeStart = height * 0.68;
    const fadeHeight = height - fadeStart;
    const fadeBands = 128;
    for (let i = 0; i < fadeBands; i++) {
      fade.fillStyle(0x0f0717, (i + 1) / fadeBands);
      fade.fillRect(
        0,
        fadeStart + fadeHeight * (i / fadeBands),
        width,
        fadeHeight / fadeBands,
      );
    }
  }

  private mixColor(start: number, end: number, amount: number) {
    const startRed = (start >> 16) & 0xff;
    const startGreen = (start >> 8) & 0xff;
    const startBlue = start & 0xff;
    const endRed = (end >> 16) & 0xff;
    const endGreen = (end >> 8) & 0xff;
    const endBlue = end & 0xff;
    const red = Math.round(startRed + (endRed - startRed) * amount);
    const green = Math.round(startGreen + (endGreen - startGreen) * amount);
    const blue = Math.round(startBlue + (endBlue - startBlue) * amount);

    return (red << 16) | (green << 8) | blue;
  }
}
