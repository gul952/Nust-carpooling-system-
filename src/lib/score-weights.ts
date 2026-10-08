import { SCORE_WEIGHTS } from "@/config/app";

export function totalWeight(weights: Record<string, number> = SCORE_WEIGHTS): number {
  return Object.values(weights).reduce((sum, w) => sum + w, 0);
}
