import type { R2CinematicAssetId } from "../assets/cinematic-assets.generated";

export type JourneySceneKind = "train" | "corridor" | "compartment" | "station" | "treasury";

export type JourneySceneId =
  | "train-a" | "corridor-a" | "compartment-records" | "station-1"
  | "train-b" | "compartment-ledger" | "compartment-map" | "station-2"
  | "train-c" | "compartment-balance" | "compartment-hearing" | "station-3"
  | "train-d" | "compartment-clues" | "compartment-study" | "station-4"
  | "treasury-train" | "treasury-vault";

export interface JourneyScene {
  readonly id: JourneySceneId;
  readonly kind: JourneySceneKind;
  readonly title: string;
  readonly eyebrow: string;
  readonly description: string;
  readonly asset: CinematicAssetId;
  readonly motion: "depart" | "travel" | "arrive" | "reveal";
  readonly compartment?: number;
  readonly station?: number;
}

export type CinematicAssetId = R2CinematicAssetId;

