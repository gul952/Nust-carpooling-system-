/**
 * Reference data for seeding. Pure data (no DB access) so it can be unit-tested.
 *
 * ⚠️ All coordinates are APPROXIMATE estimates, good enough for distance
 * scoring between sectors. NUST gates and department positions especially
 * need verification on a map. Correct them here and re-run the seed: it upserts.
 */

export type PlaceSeed = {
  code: string;
  kind: "SECTOR" | "NUST_GATE" | "NUST_DEPARTMENT";
  name: string;
  lat: number;
  lng: number;
};

export const DEPARTMENTS: { code: string; name: string }[] = [
  { code: "SEECS", name: "School of Electrical Engineering & Computer Science" },
  { code: "SMME", name: "School of Mechanical & Manufacturing Engineering" },
  { code: "SCEE", name: "School of Civil & Environmental Engineering" },
  { code: "NICE", name: "NUST Institute of Civil Engineering" },
  { code: "NBS", name: "NUST Business School" },
  { code: "S3H", name: "School of Social Sciences & Humanities" },
  { code: "SADA", name: "School of Art, Design & Architecture" },
  { code: "SNS", name: "School of Natural Sciences" },
  { code: "ASAB", name: "Atta-ur-Rahman School of Applied Biosciences" },
  { code: "IGIS", name: "Institute of Geographical Information Systems" },
  { code: "CAE", name: "College of Aeronautical Engineering" },
  { code: "MCS", name: "Military College of Signals" },
  { code: "OTHER", name: "Other" },
];

const NUST_DEPT_POSITIONS: Record<string, [number, number]> = {
  SEECS: [33.6427, 72.9917],
  SMME: [33.6412, 72.9945],
  SCEE: [33.6438, 72.9952],
  NICE: [33.6441, 72.9958],
  NBS: [33.6405, 72.9921],
  S3H: [33.6419, 72.9903],
  SADA: [33.6446, 72.9928],
  SNS: [33.6432, 72.9936],
  ASAB: [33.6408, 72.9962],
  IGIS: [33.6422, 72.9969],
  CAE: [33.6452, 72.9944],
  MCS: [33.6397, 72.9938],
};

const NUST_DEPARTMENTS: PlaceSeed[] = DEPARTMENTS.filter(
  (d) => d.code in NUST_DEPT_POSITIONS,
).map((d) => ({
  code: `DEPT_${d.code}`,
  kind: "NUST_DEPARTMENT" as const,
  name: d.code,
  lat: NUST_DEPT_POSITIONS[d.code][0],
  lng: NUST_DEPT_POSITIONS[d.code][1],
}));

/** Gate names and positions are placeholders. VERIFY against the real campus. */
const NUST_GATES: PlaceSeed[] = [
  { code: "GATE_MAIN", kind: "NUST_GATE", name: "Main Gate", lat: 33.6468, lng: 72.9899 },
  { code: "GATE_2", kind: "NUST_GATE", name: "Gate 2", lat: 33.6389, lng: 72.9904 },
  { code: "GATE_3", kind: "NUST_GATE", name: "Gate 3", lat: 33.6401, lng: 72.9976 },
];

/** [code, lat, lng] sector centres. */
const SECTOR_CENTRES: [string, number, number][] = [
  ["D-12", 33.7125, 72.9655],
  ["E-11", 33.7055, 72.9855],
  ["F-10", 33.6935, 73.0155],
  ["F-11", 33.6865, 72.9955],
  ["G-9", 33.6855, 73.0335],
  ["G-10", 33.6785, 73.0145],
  ["G-11", 33.6685, 72.9995],
  ["G-12", 33.6565, 72.9815],
  ["H-8", 33.6785, 73.0545],
  ["H-9", 33.6725, 73.0405],
  ["H-10", 33.6625, 73.0255],
  ["H-11", 33.6525, 73.0085],
  ["H-12", 33.6425, 72.993],
  ["H-13", 33.6345, 72.9695],
  ["I-8", 33.6655, 73.0745],
  ["I-9", 33.6545, 73.0595],
  ["I-10", 33.6455, 73.0445],
  ["I-11", 33.6365, 73.0295],
  ["I-12", 33.6275, 73.0145],
  ["I-14", 33.6125, 72.9895],
];

/** Sectors that are subdivided into four sub-sectors: base centre. */
const SUBDIVIDED: [string, number, number][] = [
  ["G-13", 33.6495, 72.969],
  ["G-14", 33.6505, 72.9435],
];
const SUB_OFFSETS: [number, number][] = [
  [0.004, -0.004], // /1 north-west
  [0.004, 0.004], // /2 north-east
  [-0.004, -0.004], // /3 south-west
  [-0.004, 0.004], // /4 south-east
];

const r5 = (n: number) => Math.round(n * 1e5) / 1e5;

const SECTORS: PlaceSeed[] = [
  ...SECTOR_CENTRES.map(([name, lat, lng]) => ({
    code: `SECTOR_${name}`,
    kind: "SECTOR" as const,
    name,
    lat,
    lng,
  })),
  ...SUBDIVIDED.flatMap(([base, lat, lng]) =>
    SUB_OFFSETS.map(([dLat, dLng], i) => ({
      code: `SECTOR_${base}/${i + 1}`,
      kind: "SECTOR" as const,
      name: `${base}/${i + 1}`,
      lat: r5(lat + dLat),
      lng: r5(lng + dLng),
    })),
  ),
];

export const PLACES: PlaceSeed[] = [...SECTORS, ...NUST_GATES, ...NUST_DEPARTMENTS];

/** Rough bounding box around Islamabad/Rawalpindi, used for sanity checks. */
export const REGION_BOUNDS = {
  minLat: 33.5,
  maxLat: 33.8,
  minLng: 72.85,
  maxLng: 73.2,
} as const;
