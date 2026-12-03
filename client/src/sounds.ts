/// <reference types="vite/client" />
import { Howl } from "howler";

const shootingFiles = import.meta.glob(
    "../../server/src/assets/sounds/shooting/*.mp3",
    { eager: true, query: "?url", import: "default" }
) as Record<string, string>;

const shootingSounds = Object.values(shootingFiles).map(
    (url) => new Howl({ src: [url], volume: 0.5 })
);

export function playShootSound() {
    if (shootingSounds.length === 0) return;
    const index = Math.floor(Math.random() * shootingSounds.length);
    shootingSounds[index].play();
}
