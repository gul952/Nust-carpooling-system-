/**
 * The step-by-step guide shown on /how-it-works. Every screenshot is a real page of the site with
 * numbered markers; the numbers in `notes` match the markers in the picture. The pictures are made
 * by e2e/capture-guide.spec.ts (see e2e/README.md), so they can be re-taken whenever the pages change.
 */
export type GuideShot = {
  /** File name without extension, in public/guide. */
  image: string;
  alt: string;
  /** One line per marker in the picture, in order: marker 1 first. */
  notes: string[];
};

export type GuideStep = {
  id: string;
  title: string;
  /** What this step is for, in a sentence or two. */
  intro: string;
  shots: GuideShot[];
  /** A tip or a warning worth reading before moving on. */
  tip?: string;
};

export const GUIDE_STEPS: GuideStep[] = [
  {
    id: "account",
    title: "Create your account",
    intro:
      "Registration takes about two minutes. You scan your NUST ID so your details fill in themselves, check them, and choose a password.",
    shots: [
      {
        image: "register-scan",
        alt: "The first page of registration, asking for a photo of your NUST ID, with a button to skip.",
        notes: [
          "Choose or take a photo of the front of your NUST ID. It is read on your own phone or computer and is never uploaded or stored.",
          "No camera, or a card that will not scan? Skip this and type your details yourself.",
        ],
      },
      {
        image: "register-details",
        alt: "The details page with name, department and batch filled in.",
        notes: [
          "Check your full name. Fix it if the scan got it wrong.",
          "Choose your school or department.",
          "The year you joined NUST, for example 2024.",
        ],
      },
      {
        image: "register-account",
        alt: "The account page with gender, degree level, NUST email and password.",
        notes: [
          "Gender decides who you can be matched with: matching is same-gender only. It cannot be edited later, so choose carefully.",
          "Bachelors or Masters.",
          "Your NUST email address. This is where the verification code goes.",
          "A password of at least 10 characters with a letter and a number.",
        ],
      },
    ],
    tip: "Only current NUST students can join, so the email must be your university address.",
  },
  {
    id: "verify",
    title: "Verify your email",
    intro:
      "We email a 6-digit code to your NUST address. Enter it to prove the address is yours. The code works for 15 minutes.",
    shots: [
      {
        image: "verify",
        alt: "The verification page with a box for the 6-digit code.",
        notes: [
          "Type the 6-digit code from your inbox. Check the spam folder if it does not arrive.",
          "Did not get it? Ask for a new code. You can ask once a minute.",
        ],
      },
    ],
  },
  {
    id: "setup",
    title: "Finish setting up",
    intro: "Three quick choices, all of which you can change later in your profile.",
    shots: [
      {
        image: "setup",
        alt: "The welcome page with the map animation choice, the five things you can put in order, and the options for what you are looking for.",
        notes: [
          "Keep the animated map behind the pages, or turn it off for a plain, fast site. The choice follows you to every device.",
          "Put what matters to you in order, most important first: pickup area, timing, place at NUST, vehicle and fare. Your match percentages follow your order. Leave it alone if you are not sure.",
          "Offer a ride if you drive, Find a ride if you need one, or Either if you do both.",
        ],
      },
    ],
    tip: "Choosing only one side hides the other everywhere: its trips are kept but not matched.",
  },
  {
    id: "trip",
    title: "Add a trip",
    intro:
      "A trip says when you travel to or from NUST. Make one for your regular weekly commute, or a one-time trip for an event.",
    shots: [
      {
        image: "trip-new",
        alt: "The new trip form with the type of trip, direction, days and times.",
        notes: [
          "Choose Regular commute for every week, or One-time for a single event on one date.",
          "Going to NUST, leaving NUST, or both ways.",
          "Pick your days, the time you leave and how many minutes you can flex either way. More flexibility means more matches.",
        ],
      },
    ],
  },
  {
    id: "places",
    title: "Choose where",
    intro:
      "Say where you start from (or get dropped off) and where at NUST. Everything you pick comes from the same lists, so matching stays consistent.",
    shots: [
      {
        image: "locations",
        alt: "The places page with the main spot, other sectors and the distance you are comfortable with.",
        notes: [
          "Your main spot: choose a sector, or a custom place. For a custom place type a name, type coordinates, tap the map or use your current location, then drag the pin to the exact spot. Others only ever see the general area.",
          "Other sectors you can use. Type a few letters and pick the closest match from the list.",
          "How far you can go or be picked up from. A bigger distance finds more people.",
          "Where at NUST: anywhere, or specific places like a gate or a hostel.",
        ],
      },
    ],
  },
  {
    id: "fare",
    title: "Vehicle and fare",
    intro:
      "Drivers say which vehicle and how many seats. Riders say which they would prefer. Both give a fare range they are happy with.",
    shots: [
      {
        image: "vehicle",
        alt: "The vehicle and fare page.",
        notes: [
          "Car or motorbike. Drivers also set the seats they can offer.",
          "Your fare range. Anonymous cards never show it, and two trips are only matched when the ranges overlap or are within Rs 50 of each other. Once you both accept, you each see the other's range.",
          "Save and activate trip makes the trip live straight away (Enter does the same). Or press Save only to keep it as a draft and activate it later.",
        ],
      },
    ],
  },
  {
    id: "activate",
    title: "Activate the trip",
    intro:
      "A new trip is a draft. It is only matched once it is complete and you activate it. You can pause or edit it at any time.",
    shots: [
      {
        image: "trips",
        alt: "The My trips page with a trip card and its Activate button.",
        notes: [
          "Each trip has a number (Trip 1, Trip 2…) so you can tell similar trips apart.",
          "A checklist shows what is still missing. When everything is ticked, press Activate.",
        ],
      },
    ],
  },
  {
    id: "matches",
    title: "See your matches",
    intro:
      "Matches are anonymous cards, best first. You see a department, batch, general area and times, never a name, an email or a fare.",
    shots: [
      {
        image: "matches",
        alt: "The Matches page with a ranked list of anonymous cards.",
        notes: [
          "The percentage is how well your trips fit: area, time, place at NUST, vehicle and fare. 85 and over is strong, 70 and over good.",
          "Why this match explains the score in plain words. A card marked partial covers only some of the days you need.",
          "Request match sends a request. You can have up to 5 waiting at once, and a request nobody answers expires after 7 days.",
        ],
      },
    ],
    tip: "With several trips, use the drop-down at the top to switch between them. Press Refresh to look for new matches.",
  },
  {
    id: "agree",
    title: "Agree and connect",
    intro:
      "A name and email appear only after you both say yes. The second person to accept confirms the carpool and takes a seat.",
    shots: [
      {
        image: "requests",
        alt: "The Requests page with a request waiting for an answer.",
        notes: [
          "Accept says yes. The second person to accept confirms the carpool.",
          "Decline says no. Only the person who received a request can decline it.",
          "Withdraw takes a request back. Either of you can do this at any time.",
        ],
      },
      {
        image: "confirmed",
        alt: "A confirmed carpool showing the other student's name and email.",
        notes: [
          "Once both of you accept, the carpool is confirmed and both of you get an email.",
          "Their name and email now show. Contact each other to agree the details.",
          "Plans change? Cancel the carpool. The seat goes back to the driver and the other student is told.",
        ],
      },
    ],
  },
];

export const GUIDE_FAQ: { q: string; a: string }[] = [
  {
    q: "Why do I only see students of my own gender?",
    a: "Matching is same-gender only. It is a rule for who can be matched with whom, never a part of the score.",
  },
  {
    q: "Who can see my fare, my name or my exact location?",
    a: "Nobody before you both accept. Cards show a department, batch, general area and times. Your fare is shown only to a student you have both accepted, and an exact pin is shown only as a general area such as “Near G-13”.",
  },
  {
    q: "What does a partial match mean?",
    a: "The other trip fits some, but fewer than half, of the days and directions you asked for. It is listed, but never under Suggested.",
  },
  {
    q: "What does the New badge mean, and can I get an email?",
    a: "New marks a match that appeared or changed since you last looked at Matches. In your profile you can switch on an email for strong matches (85% or more). It is off unless you turn it on, at most one a day, and it never says who the match is.",
  },
  {
    q: "Can I change what counts most in my match percentage?",
    a: "Yes. In your profile, under What matters most, put pickup area, timing, place at NUST, vehicle and fare in your order. The percentage you both see uses both of your orders together.",
  },
  {
    q: "Why did a request disappear?",
    a: "A request nobody answers is removed after 7 days, so you can ask that person again. A request that was declined or withdrawn does not come back.",
  },
  {
    q: "I do not want to be matched for a while.",
    a: "Turn off availability on your dashboard or profile, or pause a single trip. Nothing is deleted.",
  },
];
