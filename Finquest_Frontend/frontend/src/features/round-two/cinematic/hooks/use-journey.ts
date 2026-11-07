"use client";

import { useEffect, useReducer } from "react";
import { JOURNEY_SCENES } from "../config/scenes";
import { initialJourneyState, journeyReducer } from "../state/journey-machine";

const STORAGE_KEY = "finquest:r2-cinematic:v1";

export function useJourney() {
  const [state, dispatch] = useReducer(journeyReducer, initialJourneyState);

  useEffect(() => {
    const saved = window.sessionStorage.getItem(STORAGE_KEY);
    if (saved) dispatch({ type: "restore", sceneId: saved });
  }, []);

  const scene = JOURNEY_SCENES[state.index];
  useEffect(() => { window.sessionStorage.setItem(STORAGE_KEY, scene.id); }, [scene.id]);

  return {
    scene,
    index: state.index,
    total: JOURNEY_SCENES.length,
    canPrevious: state.index > 0,
    canNext: state.index < JOURNEY_SCENES.length - 1,
    next: () => dispatch({ type: "next" }),
    previous: () => dispatch({ type: "previous" }),
    reset: () => dispatch({ type: "reset" }),
  };
}
