/// <reference types="vite/client" />

const imageUrls = import.meta.glob("../../server/src/assets/{id-bus,eend,motorfiets}/*.png", {
    eager: true,
    query: "?url",
    import: "default",
}) as Record<string, string>;

interface DirectionFrame {
    slice: number;
    flipX?: boolean;
}

interface VehicleDefinition {
    folder: string;
    scale: number;
    // Index = direction in 45° steps clockwise, starting at up (0°, 45°, 90°, ...).
    directions: DirectionFrame[];
}

export const VEHICLES: Record<string, VehicleDefinition> = {
    bus: {
        folder: "id-bus",
        scale: 0.2,
        directions: [5, 7, 4, 6, 1, 2, 8, 3].map((slice) => ({ slice })),
    },
    duck: {
        folder: "eend",
        scale: 0.6,
        directions: [
            { slice: 5 },
            { slice: 4, flipX: true },
            { slice: 3 },
            { slice: 2, flipX: true },
            { slice: 1 },
            { slice: 2 },
            { slice: 3, flipX: true },
            { slice: 4 },
        ],
    },
    motorcycle: {
        folder: "motorfiets",
        scale: 0.6,
        directions: [
            { slice: 6 },
            { slice: 4, flipX: true },
            { slice: 2 },
            { slice: 1, flipX: true },
            { slice: 3 },
            { slice: 1 },
            { slice: 2, flipX: true },
            { slice: 4 },
        ],
    },
};

export const DEFAULT_VEHICLE = "bus";

function textureKey(vehicle: string, slice: number) {
    return `${vehicle}-slice${slice}`;
}

export const VEHICLE_TEXTURES = Object.entries(imageUrls).flatMap(([path, url]) => {
    const match = path.match(/\/(id-bus|eend|motorfiets)\/slice(\d+)/);
    const vehicle = Object.keys(VEHICLES).find((id) => VEHICLES[id].folder === match?.[1]);
    return vehicle ? [{ key: textureKey(vehicle, Number(match[2])), url }] : [];
});

export function getVehicleFrame(vehicle: string, angle: number) {
    const definition = VEHICLES[vehicle] ?? VEHICLES[DEFAULT_VEHICLE];
    const id = VEHICLES[vehicle] ? vehicle : DEFAULT_VEHICLE;
    const direction = Math.round((((angle % 360) + 360) % 360) / 45) % 8;
    const frame = definition.directions[direction];
    return {
        key: textureKey(id, frame.slice),
        flipX: frame.flipX === true,
        scale: definition.scale,
    };
}
