"use client";

import { useSyncExternalStore } from "react";

/**
 * Tiny shared store for the map backdrop: whether motion is on, whether the map is being viewed
 * on its own ("peek"), and whether the car is currently driving ("travel"). The values are mirrored
 * onto <html> as data attributes so plain CSS can react to them, and motion is saved in this browser.
 */
export type StageState = {
  motion: "on" | "off";
  peek: boolean;
  travel: boolean;
};

const SERVER_STATE: StageState = { motion: "on", peek: false, travel: false };
const MOTION_KEY = "nc-motion";

let state: StageState = SERVER_STATE;
let started = false;
const listeners = new Set<() => void>();

function start() {
  if (started || typeof document === "undefined") return;
  started = true;
  // The inline script in the root layout has already decided this before the first paint.
  const motion = document.documentElement.dataset.motion === "off" ? "off" : "on";
  state = { ...state, motion };
}

export function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getStage(): StageState {
  start();
  return state;
}

export function setStage(patch: Partial<StageState>) {
  start();
  // With motion off there is no map to look at or drive on, so those states end at once.
  state = {
    ...state,
    ...patch,
    ...(patch.motion === "off" ? { peek: false, travel: false } : {}),
  };
  const html = document.documentElement;
  if (patch.motion) {
    html.dataset.motion = patch.motion;
    try {
      localStorage.setItem(MOTION_KEY, patch.motion);
    } catch {
      // Private mode: the choice just lasts for this visit.
    }
  }
  if (state.peek) html.dataset.peek = "1";
  else delete html.dataset.peek;
  if (state.travel) html.dataset.travel = "1";
  else delete html.dataset.travel;
  listeners.forEach((l) => l());
}

export function useStage(): StageState {
  return useSyncExternalStore(subscribe, getStage, () => SERVER_STATE);
}
