import type { PARTICIPATION_MODES } from "./validation";

export type Mode = (typeof PARTICIPATION_MODES)[number];

/** Wording from the project plan, section 8. */
export const MODE_OPTIONS: { value: Mode; title: string; description: string }[] = [
  {
    value: "OFFER",
    title: "Offer a ride",
    description: "I have a vehicle and want to provide a ride.",
  },
  {
    value: "FIND",
    title: "Find a ride",
    description: "I need someone to provide me with a ride.",
  },
  {
    value: "EITHER",
    title: "Either",
    description: "I am open to either providing or finding a ride.",
  },
];

export const MODE_LABEL: Record<Mode, string> = {
  OFFER: "Offering rides",
  FIND: "Finding a ride",
  EITHER: "Offering or finding rides",
};
