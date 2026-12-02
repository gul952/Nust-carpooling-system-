/**
 * The campus map (public/nust-map.svg, 2520 x 1920) and the car's route across it.
 *
 * The six stops of the journey are the six main areas of the site. The route follows the real
 * roads drawn on the map: the east road, the central cross road, then the west road north to the
 * top cross road. Coordinates are in map pixels.
 */
export const MAP_W = 2520;
export const MAP_H = 1920;

export type Stop = {
  key: string;
  label: string;
  /** Where clicking the stop on the map takes you. */
  href: string;
  x: number;
  y: number;
};

type Waypoint = { x: number; y: number; stop?: number };

export const STOPS: Stop[] = [
  { key: "welcome", label: "Welcome", href: "/", x: 2148, y: 905 },
  { key: "account", label: "Account", href: "/profile", x: 1750, y: 1297 },
  { key: "dashboard", label: "Dashboard", href: "/dashboard", x: 1173, y: 1297 },
  { key: "trips", label: "My trips", href: "/trips", x: 708, y: 1060 },
  { key: "matches", label: "Matches", href: "/matches", x: 708, y: 700 },
  { key: "requests", label: "Requests", href: "/requests", x: 1000, y: 505 },
];

// Corners of the route between the stops, in order.
const WAYPOINTS: Waypoint[] = [
  { x: 2148, y: 905, stop: 0 },
  { x: 2148, y: 1297 },
  { x: 1750, y: 1297, stop: 1 },
  { x: 1173, y: 1297, stop: 2 },
  { x: 708, y: 1297 },
  { x: 708, y: 1060, stop: 3 },
  { x: 708, y: 700, stop: 4 },
  { x: 708, y: 505 },
  { x: 1000, y: 505, stop: 5 },
];

const cumulative: number[] = [0];
for (let i = 1; i < WAYPOINTS.length; i++) {
  const a = WAYPOINTS[i - 1];
  const b = WAYPOINTS[i];
  cumulative.push(cumulative[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
}

export const ROUTE_LENGTH = cumulative[cumulative.length - 1];
export const ROUTE_PATH = WAYPOINTS.map(
  (p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`,
).join(" ");

/** How far along the route a stop is. */
export function stopDistance(stop: number): number {
  const i = WAYPOINTS.findIndex((w) => w.stop === stop);
  return cumulative[i];
}

/** The position and heading (degrees, 0 = east) of the point `d` along the route. */
export function pointAt(d: number): { x: number; y: number; angle: number } {
  const clamped = Math.max(0, Math.min(ROUTE_LENGTH, d));
  let i = 1;
  while (i < cumulative.length - 1 && cumulative[i] < clamped) i++;
  const a = WAYPOINTS[i - 1];
  const b = WAYPOINTS[i];
  const span = cumulative[i] - cumulative[i - 1] || 1;
  const f = (clamped - cumulative[i - 1]) / span;
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
  };
}

/** Which stop a page belongs to, or null for pages that have no map (admin, error pages). */
export function stopForPath(pathname: string | null): number | null {
  if (!pathname) return null;
  if (pathname === "/") return 0;
  const first = "/" + pathname.split("/")[1];
  switch (first) {
    case "/login":
    case "/register":
    case "/verify":
    case "/forgot-password":
    case "/reset-password":
    case "/profile":
      return 1;
    case "/dashboard":
      return 2;
    case "/trips":
      return 3;
    case "/matches":
      return 4;
    case "/requests":
      return 5;
    default:
      return null;
  }
}

/** Roads the ambient traffic loops around (the ring road and the two main cross roads). */
export const AMBIENT_ROUTES = [
  { path: "M90 240H2430V1830H90Z", dur: 80, begin: 0, color: "#2c6c93" },
  { path: "M90 1297H2430H90", dur: 46, begin: 14, color: "#a23a2c" },
  { path: "M1644 240V1830V240", dur: 58, begin: 30, color: "#2e6b4b" },
] as const;
