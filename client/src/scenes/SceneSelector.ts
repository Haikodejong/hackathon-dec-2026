import Phaser from "phaser";

export class SceneSelector extends Phaser.Scene {
    constructor() {
        super({ key: "selector", active: true });
    }

    preload() {
        // update menu background color
        this.cameras.main.setBackgroundColor(0x000000);

        // preload demo assets
        // this.load.image('ship_0001', 'assets/ship_0001.png');
        this.load.image('ship_0001', 'https://cdn.glitch.global/3e033dcd-d5be-4db4-99e8-086ae90969ec/ship_0001.png?v=1649945243288');
    }

    create() {
        const textStyle: Phaser.Types.GameObjects.Text.TextStyle = {
            color: "#ffffff",
            fontSize: "32px",
            fontFamily: "Arial"
        };

        this.add.text(this.scale.width / 2, this.scale.height / 2, "Join RoadRaiders", textStyle)
            .setOrigin(0.5)
            .setInteractive({ useHandCursor: true })
            .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
                this.scene.start("mainScene");
            });
    }

}