"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Alert, Button, Choice, Field, Input, Select } from "@/components/ui";
import { LocationMap } from "@/components/LocationMap";
import { NUST_CENTER } from "@/config/app";
import { inServiceArea, type LatLng } from "@/lib/geo";
import { putJson } from "@/lib/api-client";
import {
  RADIUS_CHOICES,
  locationsInputSchema,
  radiusLabel,
  type Radius,
} from "@/lib/trips/locations";
import {
  stateToLocationsPayload,
  type AnchorKind,
  type LocationsFormState,
} from "@/lib/trips/locations-form";
import type { Direction } from "@/lib/trips/schedule";

export type PlaceOption = {
  code: string;
  kind: string;
  name: string;
  lat: number;
  lng: number;
};

type Props = {
  tripId: string;
  role: "OFFER" | "FIND";
  direction: Direction;
  places: PlaceOption[];
  initial: LocationsFormState;
};

const natural = (a: PlaceOption, b: PlaceOption) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

function homeCopy(role: "OFFER" | "FIND", direction: Direction) {
  const leaving = direction === "FROM_NUST";
  if (direction === "BOTH") {
    return {
      title: "Your area near home",
      help:
        role === "OFFER"
          ? "Where you pick students up in the morning and drop them off in the evening."
          : "Where you want to be picked up in the morning and dropped off in the evening.",
    };
  }
  return {
    title: leaving
      ? role === "OFFER"
        ? "Where can you drop students off?"
        : "Where do you want to be dropped off?"
      : role === "OFFER"
        ? "Where can you pick students up?"
        : "Where do you want to be picked up?",
    help: "Your exact point is never shown to others. They only see the general area.",
  };
}

export function LocationsForm({ tripId, role, direction, places, initial }: Props) {
  const router = useRouter();
  const [s, setS] = useState<LocationsFormState>(initial);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [geoNote, setGeoNote] = useState<string | null>(null);

  const sectors = useMemo(
    () => places.filter((p) => p.kind === "SECTOR").sort(natural),
    [places],
  );
  const byCode = useMemo(() => new Map(places.map((p) => [p.code, p])), [places]);
  const copy = homeCopy(role, direction);
  const patch = (p: Partial<LocationsFormState>) => setS((c) => ({ ...c, ...p }));

  const sectorPoint =
    s.anchorKind === "SECTOR" && s.sectorCode ? byCode.get(s.sectorCode) : undefined;
  const pin: LatLng | null =
    s.anchorKind === "SECTOR"
      ? sectorPoint
        ? { lat: sectorPoint.lat, lng: sectorPoint.lng }
        : null
      : s.pin;
  const mapRadius = pin && s.radius !== "ANY" ? s.radius : null;
  const extraPoints = s.regions.flatMap((c) => {
    const p = byCode.get(c);
    return p ? [{ lat: p.lat, lng: p.lng }] : [];
  });

  const matches = q.trim()
    ? sectors
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q.trim().toLowerCase()) &&
            !s.regions.includes(p.code) &&
            p.code !== s.sectorCode,
        )
        .slice(0, 8)
    : [];

  function useMyLocation() {
    setGeoNote(null);
    if (!navigator.geolocation)
      return setGeoNote("Your browser can't share your location. Tap the map instead.");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (!inServiceArea(p))
          return setGeoNote("That location is outside the Islamabad / Rawalpindi area.");
        patch({ pin: p });
      },
      () => setGeoNote("We couldn't get your location. Tap the map to place the pin."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  const campus = (kind: string) => places.filter((p) => p.kind === kind).sort(natural);
  const toggleCampus = (code: string) =>
    patch({
      campusPlaces: s.campusPlaces.includes(code)
        ? s.campusPlaces.filter((c) => c !== code)
        : [...s.campusPlaces, code],
    });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setProblems([]);
    const payload = stateToLocationsPayload(s);
    const check = locationsInputSchema.safeParse(payload);
    if (!check.success) {
      setProblems([...new Set(check.error.issues.map((i) => i.message))]);
      return;
    }
    setBusy(true);
    const res = await putJson(`/api/trips/${tripId}/locations`, payload);
    setBusy(false);
    if (res.ok) {
      router.push("/trips");
      router.refresh();
    } else setProblems([res.error.message]);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-10" noValidate>
      <section aria-labelledby="home" className="flex flex-col gap-4">
        <div>
          <h2 id="home" className="text-lg font-semibold">
            {copy.title}
          </h2>
          <p className="text-muted text-sm">{copy.help}</p>
        </div>

        <Choice<AnchorKind>
          name="anchorKind"
          legend="How do you want to set it?"
          columns={3}
          value={s.anchorKind}
          options={[
            { value: "SECTOR", label: "Choose a sector" },
            { value: "MAP_POINT", label: "Pin on the map" },
            { value: "CUSTOM", label: "Custom place" },
          ]}
          onChange={(anchorKind) => patch({ anchorKind })}
        />

        {s.anchorKind === "SECTOR" ? (
          <Field
            label="Sector"
            htmlFor="sector"
            hint="The centre of the sector is used for matching."
          >
            <Select
              id="sector"
              value={s.sectorCode}
              onChange={(e) => patch({ sectorCode: e.target.value })}
            >
              <option value="">Select a sector</option>
              {sectors.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <div className="flex flex-col gap-3">
            {s.anchorKind === "CUSTOM" && (
              <Field
                label="Name of the place"
                htmlFor="custom-label"
                hint="For example: Near Sitara Market, Bahria Town Phase 4"
              >
                <Input
                  id="custom-label"
                  value={s.label}
                  onChange={(e) => patch({ label: e.target.value })}
                />
              </Field>
            )}
            <p className="text-muted text-sm">
              Tap the map to drop a pin, then drag it to adjust.
              {s.pin ? " Pin placed." : ""}
            </p>
            <div>
              <Button type="button" variant="secondary" onClick={useMyLocation}>
                Use my current location
              </Button>
            </div>
            {geoNote && <Alert tone="info">{geoNote}</Alert>}
          </div>
        )}

        <LocationMap
          center={pin ?? NUST_CENTER}
          pin={pin}
          radiusM={mapRadius}
          extraPoints={extraPoints}
          onPick={s.anchorKind === "SECTOR" ? undefined : (p) => patch({ pin: p })}
          label="Map for choosing your area"
        />

        <Field
          label="How far will you travel to meet?"
          htmlFor="radius"
          hint="Students whose pickup is within this distance of your point can match with you."
        >
          <Select
            id="radius"
            value={String(s.radius)}
            onChange={(e) =>
              patch({
                radius: (e.target.value === "ANY"
                  ? "ANY"
                  : Number(e.target.value)) as Radius,
              })
            }
          >
            {RADIUS_CHOICES.map((r) => (
              <option key={String(r)} value={String(r)}>
                {radiusLabel(r)}
              </option>
            ))}
          </Select>
        </Field>

        <div className="flex flex-col gap-2">
          <label htmlFor="extra" className="text-sm font-medium">
            Also include these sectors (optional)
          </label>
          <p className="text-muted text-xs">
            Add sectors you are happy to serve or be picked up in, in addition to the
            distance above.
          </p>
          {s.regions.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Selected sectors">
              {s.regions.map((c) => (
                <li key={c}>
                  <button
                    type="button"
                    onClick={() => patch({ regions: s.regions.filter((x) => x !== c) })}
                    aria-label={`Remove ${byCode.get(c)?.name ?? c}`}
                    className="border-brand bg-brand/5 hover:bg-brand/10 rounded-full border px-3 py-1 text-sm"
                  >
                    {byCode.get(c)?.name ?? c} ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Input
            id="extra"
            placeholder="Search, e.g. G-14"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoComplete="off"
          />
          {matches.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {matches.map((p) => (
                <li key={p.code}>
                  <button
                    type="button"
                    onClick={() => {
                      if (s.regions.length < 8)
                        patch({ regions: [...s.regions, p.code] });
                      setQ("");
                    }}
                    className="border-border bg-surface hover:bg-background rounded-full border px-3 py-1 text-sm"
                  >
                    + {p.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="campus" className="flex flex-col gap-4">
        <div>
          <h2 id="campus" className="text-lg font-semibold">
            {direction === "FROM_NUST"
              ? "Where at NUST do you start?"
              : "Where at NUST are you going?"}
          </h2>
          <p className="text-muted text-sm">
            Anywhere is the most flexible. Choose specific places if it matters.
          </p>
        </div>
        <Choice<"yes" | "no">
          name="anywhere"
          legend="At NUST"
          value={s.anywhere ? "yes" : "no"}
          options={[
            { value: "yes", label: "Anywhere at NUST" },
            { value: "no", label: "Specific places" },
          ]}
          onChange={(v) => patch({ anywhere: v === "yes" })}
        />
        {!s.anywhere && (
          <div className="flex flex-col gap-4">
            {(
              [
                ["NUST_GATE", "Gates"],
                ["NUST_DEPARTMENT", "Schools and departments"],
                ["NUST_LANDMARK", "Landmarks"],
              ] as const
            ).map(([kind, title]) => (
              <fieldset key={kind}>
                <legend className="mb-1.5 text-sm font-medium">{title}</legend>
                <div className="flex flex-wrap gap-2">
                  {campus(kind).map((p) => {
                    const on = s.campusPlaces.includes(p.code);
                    return (
                      <label
                        key={p.code}
                        className={`has-[:focus-visible]:outline-brand cursor-pointer rounded-full border px-3 py-1.5 text-sm has-[:focus-visible]:outline-2 ${
                          on
                            ? "border-brand bg-brand text-brand-foreground"
                            : "border-border bg-surface hover:bg-background"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={on}
                          onChange={() => toggleCampus(p.code)}
                        />
                        {p.name}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        )}
      </section>

      {problems.length > 0 && (
        <Alert>
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Alert>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="secondary" onClick={() => router.push("/trips")}>
          Skip for now
        </Button>
        <Button type="submit" disabled={busy} className="flex-1">
          {busy ? "Saving…" : "Save locations"}
        </Button>
      </div>
    </form>
  );
}
