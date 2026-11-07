import { R2_CINEMATIC_ASSETS, type R2CinematicAssetId } from "./cinematic-assets.generated";

export interface WindowMask {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface CinematicAsset {
  readonly avif: string;
  readonly webp: string;
  readonly width: number;
  readonly height: number;
  readonly avifBytes: number;
  readonly webpBytes: number;
  readonly nodeId: string;
  readonly figma: string;
  readonly focalPoint: string;
  readonly windowMasks?: readonly WindowMask[];
}

const plate = (
  id: R2CinematicAssetId,
  focalPoint = "50% 50%",
  windowMasks?: readonly WindowMask[],
): CinematicAsset => ({ ...R2_CINEMATIC_ASSETS[id], focalPoint, windowMasks });

export const CINEMATIC_ASSETS = {
  "train-a-station": plate("train-a-station", "50% 49%"),
  corridor: plate("corridor", "50% 48%", [
    { top: 3, right: 17, bottom: 42, left: 71 },
    { top: 3, right: 3, bottom: 42, left: 85 },
  ]),
  "archives-doorway": plate("archives-doorway", "50% 48%", [
    { top: 3, right: 24, bottom: 42, left: 57 },
    { top: 3, right: 3, bottom: 42, left: 79 },
  ]),
  "trolley-attendant": plate("trolley-attendant"),
  "ticket-official": plate("ticket-official"),
  "writing-desk": plate("writing-desk"),
  "board-train-b": plate("board-train-b", "50% 52%"),
  "station-1": plate("station-1", "50% 49%"),
  "compartment-02": plate("compartment-02", "50% 48%", [
    { top: 2, right: 2, bottom: 37, left: 84 },
  ]),
  "compartment-03": plate("compartment-03", "50% 48%", [
    { top: 1, right: 2, bottom: 47, left: 83 },
  ]),
  "compartment-04": plate("compartment-04", "50% 48%", [
    { top: 1, right: 2, bottom: 42, left: 79 },
  ]),
  "compartment-05": plate("compartment-05", "50% 47%", [
    { top: 2, right: 31, bottom: 49, left: 51 },
    { top: 2, right: 16, bottom: 49, left: 70 },
    { top: 2, right: 2, bottom: 49, left: 85 },
  ]),
  "compartment-06": plate("compartment-06", "50% 48%", [
    { top: 1, right: 2, bottom: 47, left: 83 },
  ]),
  "compartment-07": plate("compartment-07", "50% 48%", [
    { top: 1, right: 31, bottom: 39, left: 55 },
    { top: 1, right: 2, bottom: 39, left: 72 },
  ]),
  "station-2": plate("station-2"),
  "station-3": plate("station-3"),
  "station-4": plate("station-4"),
  "treasury-train": plate("treasury-train"),
  "treasury-vault": plate("treasury-vault", "60% 50%"),
} as const satisfies Record<R2CinematicAssetId, CinematicAsset>;

export const CINEMATIC_UNIQUE_IMAGE_BYTES = Object.values(CINEMATIC_ASSETS)
  .reduce((total, asset) => total + asset.avifBytes, 0);
