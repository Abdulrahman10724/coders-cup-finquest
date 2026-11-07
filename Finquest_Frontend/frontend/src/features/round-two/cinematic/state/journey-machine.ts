import { JOURNEY_SCENES } from "../config/scenes";
import type { JourneySceneId } from "../types/journey";

export interface JourneyState { readonly index: number; readonly furthest: number; }
export type JourneyAction = { type: "next" } | { type: "previous" } | { type: "reset" } | { type: "restore"; sceneId: string };

export const initialJourneyState: JourneyState = { index: 0, furthest: 0 };

export function journeyReducer(state: JourneyState, action: JourneyAction): JourneyState {
  if (action.type === "reset") return initialJourneyState;
  if (action.type === "previous") return { ...state, index: Math.max(0, state.index - 1) };
  if (action.type === "next") {
    const index = Math.min(JOURNEY_SCENES.length - 1, state.index + 1);
    return { index, furthest: Math.max(state.furthest, index) };
  }
  const index = JOURNEY_SCENES.findIndex((scene) => scene.id === action.sceneId);
  return index < 0 ? state : { index, furthest: Math.max(state.furthest, index) };
}

export function isJourneySceneId(value: string): value is JourneySceneId {
  return JOURNEY_SCENES.some((scene) => scene.id === value);
}
