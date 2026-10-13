import type { Direction } from "./schedule";

export type Side = "OFFER" | "FIND";

/** Verb phrases, personalised to the side the student is on and the direction of the trip. */
const VERB: Record<Side, Record<Direction, string>> = {
  OFFER: {
    TO_NUST: "pick students up",
    FROM_NUST: "drop students off",
    BOTH: "pick up and drop off students",
  },
  FIND: {
    TO_NUST: "be picked up",
    FROM_NUST: "be dropped off",
    BOTH: "be picked up and dropped off",
  },
};

export type HomeCopy = {
  title: string;
  help: string;
  radiusLabel: string;
  radiusHint: string;
  extraTitle: string;
  extraHelp: string;
  modeQuestion: string;
  onlyLabel: string;
  /** e.g. "Within 2 km of each" */
  withRadiusLabel: (distance: string) => string;
  searchPlaceholder: string;
};

/** Wording for the home side. Providers and seekers never see each other's phrasing. */
export function homeCopy(role: Side, direction: Direction): HomeCopy {
  const verb = VERB[role][direction];
  if (role === "OFFER") {
    return {
      title: `Where can you ${verb}?`,
      help: "Choose the main spot you would start from. Your exact point is never shown to others, only the general area.",
      radiusLabel:
        direction === "FROM_NUST"
          ? "How far will you drive to drop someone off?"
          : direction === "BOTH"
            ? "How far will you drive to pick up or drop off?"
            : "How far will you drive to pick someone up?",
      radiusHint:
        "Students whose spot is within this distance of your point can match with you.",
      extraTitle: `Other sectors you can ${verb} in`,
      extraHelp:
        "Add sectors on your route or nearby. Students in these sectors can match with you.",
      modeQuestion:
        "For these sectors, do you serve only the sectors themselves, or the area around them?",
      onlyLabel: "Only these sectors",
      withRadiusLabel: (d) => `Within ${d} of each`,
      searchPlaceholder: "Search a sector, e.g. G-14",
    };
  }
  return {
    title: `Where do you want to ${verb}?`,
    help: "Choose the spot closest to home. Your exact point is never shown to others, only the general area.",
    radiusLabel: "How far will you travel to meet your ride?",
    radiusHint:
      "Rides that can reach you within this distance of your point can match with you.",
    extraTitle: `Other sectors you could ${verb} in`,
    extraHelp:
      "Add other sectors you could easily get to. Rides serving these sectors can match with you.",
    modeQuestion:
      "For these sectors, do you want only the sectors themselves, or the area around them?",
    onlyLabel: "Only these sectors",
    withRadiusLabel: (d) => `Within ${d} of each`,
    searchPlaceholder: "Search a sector, e.g. G-14",
  };
}

export function campusCopy(
  role: Side,
  direction: Direction,
): { title: string; help: string } {
  const help = "Anywhere is the most flexible. Choose specific places if it matters.";
  if (direction === "BOTH") return { title: "Where at NUST do you go?", help };
  if (role === "OFFER") {
    return {
      title:
        direction === "FROM_NUST"
          ? "Where at NUST can you pick students up?"
          : "Where at NUST can you drop students off?",
      help,
    };
  }
  return {
    title:
      direction === "FROM_NUST"
        ? "Where at NUST do you start?"
        : "Where at NUST are you going?",
    help,
  };
}
