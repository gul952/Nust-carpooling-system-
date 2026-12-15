/**
 * The guided tour shown the first time a student reaches their dashboard. Each step points at an
 * element marked with data-tour="..." (the first visible one, so the same step works with the
 * desktop sidebar and the phone tab bar). A step whose element is not on the page is skipped; a
 * step with no target is shown in the middle of the screen.
 */
export type TourStep = {
  target?: string;
  title: string;
  body: string;
};

export const TOUR_STEPS: TourStep[] = [
  {
    title: "Welcome to NUST Carpool",
    body: "This short tour shows you around in under a minute. You can skip it now and replay it any time from your profile.",
  },
  {
    target: "steps",
    title: "Your journey, step by step",
    body: "Using the site takes six steps. The one you are on is highlighted. A step with a lock opens once you have done what it asks.",
  },
  {
    target: "dashboard-settings",
    title: "Two quick settings",
    body: "Pause yourself when you are not travelling, so nobody is matched with you. Change whether you offer a ride, need one, or either.",
  },
  {
    target: "step-trips",
    title: "1. Add your trip",
    body: "Tell us the days and times you travel, where you start and where you are going. Drivers also add their car, free seats and fare.",
  },
  {
    target: "step-matches",
    title: "2. See who is going your way",
    body: "Students on similar routes at similar times are ranked by match %, using the priorities you set. Names stay hidden until both of you accept.",
  },
  {
    target: "step-requests",
    title: "3. Send and answer requests",
    body: "Send a request from a match and answer the ones you receive. Once both of you accept, you see each other’s name and contact details.",
  },
  {
    target: "motion",
    title: "Prefer a still page?",
    body: "This switch turns the campus map animation on or off. Off gives you a plain, quicker page.",
  },
  {
    target: "step-account",
    title: "You are all set",
    body: "Your profile holds your details, your matching priorities and email alerts. You can replay this tour from the sidebar or your profile.",
  },
];
