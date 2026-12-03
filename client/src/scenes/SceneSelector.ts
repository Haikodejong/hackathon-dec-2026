import Phaser from "phaser";

export class SceneSelector extends Phaser.Scene {
    constructor() {
        super({ key: "selector", active: true });
    }

    create() {
        this.cameras.main.setBackgroundColor(0x000000);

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