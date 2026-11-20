/**
 * Reference data for seeding. Pure data (no DB access) so it can be unit-tested.
 *
 * Sources: coordinates come from OpenStreetMap (c) OpenStreetMap contributors, ODbL,
 * fetched via the Overpass API and Nominatim (see scripts/osm-lookup.py and
 * scripts/nominatim-lookup.py). Campus facts (gate numbers, which schools are on the
 * H-12 campus) come from nust.edu.pk and Wikipedia.
 *
 * `verified: true`  = coordinate taken from OSM data.
 * `verified: false` = estimate, still needs checking. Correct it here and re-run the
 *                     "DB · Deploy" workflow (the seed is idempotent).
 *
 * Sector centres are the centre of the mapped area, good for relative distances.
 */

import { NUST_EXTRA_PLACES } from "./seed-nust-places";

export type PlaceKind = "SECTOR" | "NUST_GATE" | "NUST_DEPARTMENT" | "NUST_LANDMARK";

export type PlaceSeed = {
  code: string;
  kind: PlaceKind;
  name: string;
  lat: number;
  lng: number;
  verified: boolean;
};

/**
 * Student-facing departments (for ID/email data). Only some have a place on the H-12
 * campus: CAE (Risalpur), MCS and CEME (Rawalpindi) are separate campuses.
 */
export const DEPARTMENTS: { code: string; name: string }[] = [
  { code: "SEECS", name: "School of Electrical Engineering & Computer Science" },
  { code: "SMME", name: "School of Mechanical & Manufacturing Engineering" },
  { code: "SCEE", name: "School of Civil & Environmental Engineering" },
  { code: "NICE", name: "NUST Institute of Civil Engineering" },
  { code: "IESE", name: "Institute of Environmental Sciences & Engineering" },
  { code: "NIT", name: "NUST Institute of Transportation" },
  { code: "IGIS", name: "Institute of Geographical Information Systems" },
  { code: "SCME", name: "School of Chemical & Materials Engineering" },
  { code: "SINES", name: "School of Interdisciplinary Engineering & Sciences" },
  { code: "NBS", name: "NUST Business School" },
  { code: "S3H", name: "School of Social Sciences & Humanities" },
  { code: "SADA", name: "School of Art, Design & Architecture" },
  { code: "SNS", name: "School of Natural Sciences" },
  { code: "ASAB", name: "Atta-ur-Rahman School of Applied Biosciences" },
  { code: "NLS", name: "NUST Law School" },
  { code: "NSHS", name: "NUST School of Health Sciences" },
  { code: "CEME", name: "College of Electrical & Mechanical Engineering (Rawalpindi)" },
  { code: "MCS", name: "Military College of Signals (Rawalpindi)" },
  { code: "CAE", name: "College of Aeronautical Engineering (Risalpur)" },
  { code: "OTHER", name: "Other" },
];

/** [department code, lat, lng] for buildings on the H-12 campus (OSM). */
const DEPARTMENT_BUILDINGS: [string, number, number][] = [
  ["SEECS", 33.6423, 72.99033], // SEECS UG Block
  ["SMME", 33.63618, 72.98939],
  ["SCEE", 33.6407, 72.98524], // SCEE is housed with NICE
  ["NICE", 33.6407, 72.98524],
  ["IESE", 33.6479, 72.98972],
  ["NIT", 33.64048, 72.98467],
  ["IGIS", 33.64499, 72.98827],
  ["SCME", 33.6491, 72.99303],
  ["SINES", 33.64611, 72.99787],
  ["NBS", 33.6441, 72.99134],
  ["S3H", 33.64436, 72.993],
  ["SADA", 33.64597, 72.98881],
  ["SNS", 33.63684, 72.99022], // SNS old building
  ["ASAB", 33.64636, 72.98786],
  ["NLS", 33.6437, 72.99249],
  ["NSHS", 33.64822, 72.99494],
];

const NUST_DEPARTMENTS: PlaceSeed[] = DEPARTMENT_BUILDINGS.map(([code, lat, lng]) => ({
  code: `DEPT_${code}`,
  kind: "NUST_DEPARTMENT" as const,
  name: code,
  lat,
  lng,
  verified: true,
}));

/**
 * Campus gates mapped in OSM. NUST numbers its gates; only 1, 2, 4 and 10 are mapped
 * clearly. (NUST's own instructions use Gates 1, 2 and 4 for visitors and students.)
 */
const NUST_GATES: PlaceSeed[] = [
  { code: "GATE_1", name: "Gate 1", lat: 33.64898, lng: 72.99904 },
  { code: "GATE_2", name: "Gate 2", lat: 33.6461, lng: 72.98058 },
  { code: "GATE_4", name: "Gate 4", lat: 33.64107, lng: 72.98367 },
  { code: "GATE_10", name: "Gate 10", lat: 33.64643, lng: 73.00155 },
].map((g) => ({ ...g, kind: "NUST_GATE" as const, verified: true }));

const NUST_LANDMARKS: PlaceSeed[] = [
  { code: "LM_CENTRAL_LIBRARY", name: "Central Library", lat: 33.64204, lng: 72.99251 },
  {
    code: "LM_HQ",
    name: "NUST Headquarters (Main Office)",
    lat: 33.64255,
    lng: 72.99307,
  },
  { code: "LM_AUDITORIUM", name: "NUST Auditorium", lat: 33.64328, lng: 72.99324 },
  { code: "LM_SPORTS_COMPLEX", name: "Sports Complex", lat: 33.64126, lng: 72.9956 },
  { code: "LM_C1", name: "Concordia 1 (C-1)", lat: 33.6465, lng: 72.99024 },
  { code: "LM_C2", name: "Concordia 2 (C-2)", lat: 33.643, lng: 72.98812 },
  { code: "LM_C3", name: "C-3 Cafe", lat: 33.64186, lng: 72.99386 },
  { code: "LM_C4", name: "C-4 Cafe", lat: 33.63572, lng: 72.98906 },
  {
    code: "LM_NSTP",
    name: "NUST Science & Technology Park (NSTP)",
    lat: 33.64622,
    lng: 72.99644,
  },
  {
    code: "LM_MEDICAL_CENTER",
    name: "NUST Medical Center",
    lat: 33.64412,
    lng: 72.99787,
  },
  { code: "LM_METRO", name: "NUST Metro Station", lat: 33.65535, lng: 72.99298 },
].map((l) => ({ ...l, kind: "NUST_LANDMARK" as const, verified: true }));

/** Whole-sector centres (OSM / Nominatim). */
const SECTOR_CENTRES: [string, number, number][] = [
  ["D-12", 33.70181, 72.94862],
  ["E-11", 33.69512, 72.97242],
  ["F-6", 33.72862, 73.07352],
  ["F-7", 33.72043, 73.05612],
  ["F-8", 33.7115, 73.0396],
  ["F-10", 33.69182, 73.00668],
  ["F-11", 33.68439, 72.98954],
  ["G-6", 33.71543, 73.08564],
  ["G-7", 33.7066, 73.06902],
  ["G-8", 33.69668, 73.0509],
  ["G-9", 33.69144, 73.03072],
  ["G-10", 33.67772, 73.0187],
  ["G-11", 33.66872, 72.99874],
  ["G-12", 33.65954, 72.98098],
  ["G-13", 33.65145, 72.96207],
  ["G-14", 33.64185, 72.94751],
  ["G-15", 33.63263, 72.92302],
  ["H-8", 33.68031, 73.06205],
  ["H-9", 33.67276, 73.04437],
  ["H-10", 33.66253, 73.02549],
  ["H-11", 33.65439, 73.00915],
  ["H-12", 33.64373, 72.99198],
  ["H-13", 33.63668, 72.97545],
  ["I-8", 33.66886, 73.07296],
  ["I-9", 33.65755, 73.05556],
  ["I-10", 33.64821, 73.03692],
  ["I-11", 33.64067, 73.02069],
  ["I-12", 33.6277, 73.00176],
  ["I-14", 33.61161, 72.96745],
  ["I-15", 33.60152, 72.95206],
  ["I-16", 33.59358, 72.93294],
];

/** Sub-sector (/1 to /4) centres that are mapped in OSM. */
const SUB_SECTORS: Record<string, [number, number][]> = {
  "D-12": [
    [33.69633, 72.94733],
    [33.70306, 72.94112],
    [33.70559, 72.95188],
    [33.70184, 72.95519],
  ],
  "E-11": [
    [33.69523, 72.97098],
    [33.70096, 72.9728],
    [33.70259, 72.97768],
    [33.6982, 72.98453],
  ],
  "F-10": [
    [33.68574, 73.00269],
    [33.69155, 73.00054],
    [33.6963, 73.00522],
    [33.68986, 73.01194],
  ],
  "F-11": [
    [33.67508, 72.98618],
    [33.68321, 72.98112],
    [33.69002, 72.99037],
    [33.68315, 72.99505],
  ],
  "G-10": [
    [33.67204, 73.0127],
    [33.67925, 73.01035],
    [33.6849, 73.01854],
    [33.67872, 73.02258],
  ],
  "G-11": [
    [33.66299, 72.99678],
    [33.67021, 72.99134],
    [33.67381, 72.99989],
    [33.66795, 73.00533],
  ],
  "G-13": [
    [33.64532, 72.9611],
    [33.65136, 72.95695],
    [33.65554, 72.96509],
    [33.64916, 72.9699],
  ],
  "I-14": [
    [33.60469, 72.96565],
    [33.61247, 72.95993],
    [33.6167, 72.97007],
    [33.60798, 72.97229],
  ],
  "I-15": [
    [33.59568, 72.94921],
    [33.60404, 72.94447],
    [33.60808, 72.9533],
    [33.60124, 72.9586],
  ],
  "I-16": [
    [33.58649, 72.93046],
    [33.59495, 72.92656],
    [33.59906, 72.9342],
    [33.59057, 72.93906],
  ],
};

/**
 * G-14: only /4 is mapped in OSM. /1 to /3 are ESTIMATES around the sector centre
 * (verified = false) and need checking.
 */
const G14_SUBS: { n: number; lat: number; lng: number; verified: boolean }[] = [
  { n: 1, lat: 33.6455, lng: 72.9425, verified: false },
  { n: 2, lat: 33.6455, lng: 72.95, verified: false },
  { n: 3, lat: 33.6385, lng: 72.943, verified: false },
  { n: 4, lat: 33.64094, lng: 72.9528, verified: true },
];

const SECTORS: PlaceSeed[] = [
  ...SECTOR_CENTRES.map(([name, lat, lng]) => ({
    code: `SECTOR_${name}`,
    kind: "SECTOR" as const,
    name,
    lat,
    lng,
    verified: true,
  })),
  ...Object.entries(SUB_SECTORS).flatMap(([base, pts]) =>
    pts.map(([lat, lng], i) => ({
      code: `SECTOR_${base}/${i + 1}`,
      kind: "SECTOR" as const,
      name: `${base}/${i + 1}`,
      lat,
      lng,
      verified: true,
    })),
  ),
  ...G14_SUBS.map((s) => ({
    code: `SECTOR_G-14/${s.n}`,
    kind: "SECTOR" as const,
    name: `G-14/${s.n}`,
    lat: s.lat,
    lng: s.lng,
    verified: s.verified,
  })),
];

export const PLACES: PlaceSeed[] = [
  ...SECTORS,
  ...NUST_GATES,
  ...NUST_DEPARTMENTS,
  ...NUST_LANDMARKS,
  ...NUST_EXTRA_PLACES,
];

/**
 * Place codes that earlier seeds created and that were wrong (invented gate names,
 * CAE/MCS wrongly placed on the H-12 campus). The seed deletes them if unused.
 */
export const RETIRED_PLACE_CODES = [
  "GATE_MAIN",
  "GATE_3",
  "DEPT_CAE",
  "DEPT_MCS",
] as const;

/** Rough bounding box around Islamabad/Rawalpindi, used for sanity checks. */
export const REGION_BOUNDS = {
  minLat: 33.5,
  maxLat: 33.8,
  minLng: 72.85,
  maxLng: 73.2,
} as const;

/** Approximate centre of the H-12 campus (midpoint of the mapped gates). */
export const NUST_CAMPUS_CENTER = { lat: 33.6445, lng: 72.9925 } as const;
