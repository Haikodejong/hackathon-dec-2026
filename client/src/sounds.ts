/// <reference types="vite/client" />
import { Howl } from "howler";

const shootingFiles = import.meta.glob(
    "../../server/src/assets/sounds/shooting/*.mp3",
    { eager: true, query: "?url", import: "default" }
) as Record<string, string>;

const LONG_SHOT_NAME = "gun-pew-pew-two";
const LONG_SHOT_CHANCE = 1 / 20;

const longShot: Howl[] = [];
const shortShots: Howl[] = [];
for (const [path, url] of Object.entries(shootingFiles)) {
    const howl = new Howl({ src: [url], volume: 0.5 });
    (path.includes(LONG_SHOT_NAME) ? longShot : shortShots).push(howl);
}

export function playShootSound() {
    const useLong = longShot.length > 0 && (shortShots.length === 0 || Math.random() < LONG_SHOT_CHANCE);
    const pool = useLong ? longShot : shortShots;
    if (pool.length === 0) return;
    pool[Math.floor(Math.random() * pool.length)].play();
}

const crashSound = new Howl({
    src: Object.values(
        import.meta.glob("../../server/src/assets/sounds/crash/*.mp3", {
            eager: true,
            query: "?url",
            import: "default",
        }) as Record<string, string>,
    ),
    volume: 0.6,
});

export function playCrashSound() {
    crashSound.play();
}

const turnSounds = Object.values(
    import.meta.glob("../../server/src/assets/sounds/turning/*.mp3", {
        eager: true,
        query: "?url",
        import: "default",
    }) as Record<string, string>,
).map((url) => new Howl({ src: [url], volume: 0.5 }));

export function playTurnSound() {
    if (turnSounds.length === 0) return;
    turnSounds[Math.floor(Math.random() * turnSounds.length)].play();
}

const backgroundMusic = new Howl({
    src: Object.values(
        import.meta.glob("../../server/src/assets/sounds/background/*.mp3", {
            eager: true,
            query: "?url",
            import: "default",
        }) as Record<string, string>,
    ),
    loop: true,
    volume: 0.12,
});

export function startBackgroundMusic() {
    if (!backgroundMusic.playing()) {
        backgroundMusic.play();
    }
}

export function stopBackgroundMusic() {
    backgroundMusic.stop();
}

const ouchSounds = Object.values(
    import.meta.glob("../../server/src/assets/sounds/ouch/*.mp3", {
        eager: true,
        query: "?url",
        import: "default",
    }) as Record<string, string>,
).map((url) => new Howl({ src: [url], volume: 0.6 }));

export function playOuchSound() {
    if (ouchSounds.length === 0) return;
    ouchSounds[Math.floor(Math.random() * ouchSounds.length)].play();
}
