#!/usr/bin/env python3
"""Turns the raw OpenStreetMap export of the NUST campus (scripts/data/nust-osm-features.jsonl) into a
curated list of pickup and drop-off places, written as prisma/seed-nust-places.ts.

Rules, in plain words: keep hostels, messes and cafes, sports facilities, libraries, mosques, gates,
institutes, admin and academic buildings that have an English name and lie on the campus; leave out
roads, paths, car parks, lawns, utilities, private apartments and anything off campus; never repeat
a place that is already in the seed. Data (c) OpenStreetMap contributors, ODbL.

Usage: python3 scripts/curate-nust-places.py [--review]
"""
import json, math, re, sys, unicodedata

CAMPUS = (33.632, 33.653, 72.981, 73.001)  # south, north, west, east
FEATURES = "scripts/data/nust-osm-features.jsonl"
EXISTING = "scripts/data/existing-places.json"
OUT = "prisma/seed-nust-places.ts"

ROADS = {"residential", "secondary", "service", "trunk", "trunk_link", "footway", "busway", "unclassified",
         "living_street", "tertiary", "primary", "path", "steps", "track", "pedestrian", "cycleway",
         "motorway", "motorway_link", "primary_link", "secondary_link", "tertiary_link"}
ALWAYS_OK_OUTSIDE = re.compile(r"metro bus station", re.I)  # just north of the campus box, still a drop-off
SKIP_NAME = re.compile(
    r"\b(lawn|grass|greenery|footpath|foot path|sidewalk|backyard|chiller|grid station|water point|plantation|"
    r"short cut|shed|street|road|avenue|loop|drive|parking|parking area|benches|canopy|trail|"
    r"paris city|capital house|apartment|appartment|residences|tower|plaza|marquee|comforts|karyana|salon|"
    r"corn khoka|ghazali hostel area|animal house|greenhouse|iqra|isra|tufan|kk |hbl nets|nets$|play ?ground$)\b", re.I)
# Not on the campus even though they fall inside the box (private housing, the street to the south...).
OFF_CAMPUS = re.compile(r"paris city|peer mehr ali shah|g-12 west|green area masjid route|\broute\b", re.I)
# Useful places the general rules would drop (a ground named after a school, an institute, an office...).
FORCE_KEEP = {"nice ground", "iese court", "scme canteen", "sns old building", "lawn tennis court",
              "razi play ground", "iaec", "rimms", "uspcas e", "exam center", "admin office", "nust reception",
              "cips 2"}
# Same place under two names: keep the first.
SAME_AS = {"rumi hostel": "rumi hostels", "swimming pool area": "swimming pool"}
RENAME = {"IESE COURT": "IESE Court", "Admin Office": "NUST Admin Office", "Exam center": "Exam Center", "NUST volley ball": "NUST Volleyball Court",
          "RETRO": "Retro Cafe", "South Edge cafe": "South Edge Cafe", "Squash court": "Squash Court",
          "CIPS 2": "CIPS", "SMME workshop": "SMME Workshop", "SNS ground": "SNS Ground",
          "Lawn Tennis Court": "Lawn Tennis Court", "Razi Play Ground": "Razi Play Ground"}
GENERIC = {"football ground", "football grounds", "basketball court", "basket ball court", "masjid", "gate",
           "entrance", "admin office", "exam center", "reception"}
HOSTEL_WORDS = re.compile(r"\b(hostel|hostels)\b|^(attar|ghazali|razi|rumi|fatima|khadija|ayesha|zainab|zakariya|"
                          r"hajveri|liaquat|rehmat|rahmat)\b", re.I)
FOOD_WORDS = re.compile(r"\b(mess|canteen|cafe|café|coffee|shawarma|juice|retro|lounge)\b|^c[34]$", re.I)
SPORT_WORDS = re.compile(r"\b(ground|court|gym|pool|squash|rink|saddle|stadium|volley)\b", re.I)
# Names already covered by a seeded department or landmark, in OSM's spelling.
ALREADY = {"nust business school", "nust law school", "nust auditorium", "nust main office", "nust central library",
           "nust medical center", "nust science and technology park", "nust gate no 2 h 12 islamabad",
           "school of chemical and materials engineering", "school of mechanical and manufacturing engineering",
           "nust school of health sciences", "nust metro bus station", "nust metro bus area", "seccs",
           "central library cafe", "concordia 2 c2", "concordia 2 cafe", "concordia 1", "c3 cafe", "c4", "sports complex",
           "nstp cafe", "nust gate", "nust gate 4", "gate 1", "gate 10", "iese institute of environmental sciences and en",
           "sada", "asab", "nice", "nit", "igis", "s3h", "sines", "snsc"}


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def metres(a, b):
    dy = (a[0] - b[0]) * 111_320
    dx = (a[1] - b[1]) * 111_320 * math.cos(math.radians(a[0]))
    return math.hypot(dx, dy)


def slug(name):
    return re.sub(r"[^A-Z0-9]+", "_", unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().upper()).strip("_")


def tidy(name, tags):
    n = re.sub(r"\s+", " ", name).strip()
    n = re.sub(r"\bNust\b", "NUST", n)
    n = re.sub(r"\bhostsel\b", "Hostel", n, flags=re.I)
    if n.islower():
        n = n.title()
    if HOSTEL_WORDS.search(n) and not re.search(r"hostel", n, re.I):
        n = f"{n} (Hostel)"
    n = re.sub(r"\bHostels? Area\b", "Hostels", n)
    n = n.replace("Rumi hostels", "Rumi Hostels").replace("Basket Ball", "Basketball")
    return n


def classify(name, tags):
    t = tags
    if re.search(r"\bgate\b", name, re.I) and re.search(r"\d", name):
        return "NUST_GATE"
    return "NUST_LANDMARK"


existing = json.load(open(EXISTING))
ex_norm = {norm(p["name"]) for p in existing} | ALREADY
ex_pts = [(p["lat"], p["lng"], norm(p["name"])) for p in existing]
rows = [json.loads(l) for l in open(FEATURES) if l.strip()]

keep, dropped = [], []
seen_names = set()
for r in sorted(rows, key=lambda r: (r["name"].lower(), r["lat"])):
    name, tags = r["name"].strip(), r["tags"]
    lat, lon = r["lat"], r["lon"]
    why = None
    if not name:
        why = "no name"
    elif re.search(r"[^\x00-\u024f]", name):
        why = "non-Latin name"
    elif not (CAMPUS[0] <= lat <= CAMPUS[1] and CAMPUS[2] <= lon <= CAMPUS[3]) and not ALWAYS_OK_OUTSIDE.search(name):
        why = "outside campus"
    elif tags.get("highway") in ROADS or tags.get("amenity") == "parking":
        why = "road or parking"
    elif re.fullmatch(r"[\d\W]+", name):
        why = "number only"
    elif OFF_CAMPUS.search(name):
        why = "off campus"
    elif norm(name) in FORCE_KEEP:
        why = None
    elif SKIP_NAME.search(name) and not re.search(r"\bblock\b|hostel", name, re.I):
        why = "excluded type"
    elif norm(name) in GENERIC and norm(name) not in FORCE_KEEP:
        why = "too generic"
    elif tags.get("building") in ("house", "residential", "apartments") and not HOSTEL_WORDS.search(name):
        why = "private building"
    elif norm(name) in ex_norm and norm(name) not in FORCE_KEEP:
        why = "already seeded"
    if not why:
        n = RENAME.get(name, tidy(name, tags))
        is_known = norm(name) in FORCE_KEEP or (HOSTEL_WORDS.search(name) or FOOD_WORDS.search(name) or SPORT_WORDS.search(name)
                    or tags.get("amenity") in {"university", "school", "college", "library", "mosque", "place_of_worship",
                                              "hospital", "clinic", "bank", "cafe", "fast_food", "restaurant", "marketplace"}
                    or tags.get("tourism") in {"hostel", "hotel", "guest_house"}
                    or tags.get("leisure") in {"pitch", "fitness_centre", "sports_centre", "swimming_pool", "horse_riding"}
                    or tags.get("public_transport") or tags.get("office")
                    or re.search(r"\b(block|building|bus|institute|centre|center|office|library|masjid|mosque)\b", name, re.I))
        if not is_known:
            why = "not a destination type"
        elif tags.get("place_of_worship") or tags.get("amenity") in {"mosque", "place_of_worship"}:
            if norm(name) in GENERIC:
                why = "too generic"
        for plat, plon, pn in ex_pts:  # a near-duplicate of something already seeded
            if why:
                break
            if norm(name) in FORCE_KEEP:
                break
            if metres((lat, lon), (plat, plon)) < 120 and (pn in norm(n) or norm(n) in pn) and "block" not in n.lower():
                why = "near duplicate of an existing place"
        if not why and (norm(n) in seen_names or norm(n) in SAME_AS and SAME_AS[norm(n)] in seen_names):
            why = "duplicate name"
    if why:
        dropped.append((why, name, tags.get("amenity") or tags.get("highway") or tags.get("leisure") or tags.get("building") or ""))
        continue
    seen_names.add(norm(n))
    keep.append({"name": n, "kind": classify(n, tags), "lat": lat, "lng": lon, "osm": r["id"]})

# Codes: LM_<NAME> or GATE_<n>; unique.
used = {p["code"] for p in existing}
for p in keep:
    if p["kind"] == "NUST_GATE":
        m = re.search(r"(\d+)", p["name"])
        p["name"] = f"Gate {m.group(1)}"
        base = f"GATE_{m.group(1)}"
    else:
        base = f"LM_{slug(p['name'])}"
    code, i = base, 2
    while code in used:
        code, i = f"{base}_{i}", i + 1
    used.add(code)
    p["code"] = code
names_kept = {norm(p["name"]) for p in keep}
keep = [p for p in keep if not (norm(p["name"]) in SAME_AS and SAME_AS[norm(p["name"])] in names_kept)]
keep.sort(key=lambda p: (p["kind"], p["name"].lower()))

if "--review" in sys.argv:
    print(f"KEEP {len(keep)}")
    for p in keep:
        print(f"  {p['kind'].replace('NUST_',''):9} {p['code']:34} {p['name']:44} {p['lat']:.5f},{p['lng']:.5f}")
    print(f"\nDROPPED {len(dropped)} (reasons: " + ", ".join(f"{w}={sum(1 for d in dropped if d[0]==w)}" for w in sorted({d[0] for d in dropped})) + ")")
    for d in dropped:
        if d[0] in ("not a destination type", "near duplicate of an existing place", "excluded type", "too generic"):
            print("  -", d[0], "|", d[1], "|", d[2])
    sys.exit(0)

lines = ["/**", " * Extra NUST campus places (hostels, messes and cafes, sports facilities, institutes, mosques,",
         " * gates...), curated from OpenStreetMap by scripts/curate-nust-places.py. Do not edit by hand:",
         " * change the rules in the script and run it again. Data (c) OpenStreetMap contributors, ODbL.", " */",
         'import type { PlaceSeed } from "./seed-data";', "", "export const NUST_EXTRA_PLACES: PlaceSeed[] = ["]
for p in keep:
    lines.append(f'  {{ code: {json.dumps(p["code"])}, kind: "{p["kind"]}", name: {json.dumps(p["name"], ensure_ascii=False)}, '
                 f'lat: {p["lat"]}, lng: {p["lng"]}, verified: true }},')
lines.append("];")
open(OUT, "w", encoding="utf-8").write("\n".join(lines) + "\n")
print(f"wrote {len(keep)} places to {OUT}")
