"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Alert, Button, Choice, Field, Input, Select } from "@/components/ui";
import { DistanceControl } from "@/components/DistanceControl";
import { LocationMap } from "@/components/LocationMap";
import { PlaceSearch } from "@/components/PlaceSearch";
import { NUST_CENTER } from "@/config/app";
import { inServiceArea, type LatLng } from "@/lib/geo";
import { putJson } from "@/lib/api-client";
import { campusCopy, homeCopy } from "@/lib/trips/location-copy";
import {
  MIN_RADIUS_M,
  locationsInputSchema,
  radiusLabel,
  type RegionMode,
} from "@/lib/trips/locations";
import {
  effectiveRadius,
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

const CAMPUS_CHIP_LIMIT = 24;

const natural = (a: PlaceOption, b: PlaceOption) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

export function LocationsForm({ tripId, role, direction, places, initial }: Props) {
  const router = useRouter();
  const [s, setS] = useState<LocationsFormState>(initial);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [geoNote, setGeoNote] = useState<string | null>(null);
  const [campusQ, setCampusQ] = useState("");
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});

  const sectors = useMemo(
    () => places.filter((p) => p.kind === "SECTOR").sort(natural),
    [places],
  );
  const byCode = useMemo(() => new Map(places.map((p) => [p.code, p])), [places]);
  const copy = homeCopy(role, direction);
  const campusText = campusCopy(role, direction);
  const patch = (p: Partial<LocationsFormState>) => setS((c) => ({ ...c, ...p }));

  // The main point: a sector's centre, or the pin.
  const sectorPoint =
    s.anchorKind === "SECTOR" && s.sectorCode ? byCode.get(s.sectorCode) : undefined;
  const pin: LatLng | null =
    s.anchorKind === "SECTOR"
      ? sectorPoint
        ? { lat: sectorPoint.lat, lng: sectorPoint.lng }
        : null
      : s.pin;

  // The distance the form currently describes, as a number when it is usable.
  const eff = effectiveRadius(s);
  const numericRadius = eff !== "ANY" && eff >= MIN_RADIUS_M ? eff : null;
  const aroundSectors = s.regions.length > 0 && s.regionMode === "RADIUS";
  const showDistance = !!pin || aroundSectors || s.regions.length === 0;

  const extraPoints = useMemo(
    () =>
      s.regions.flatMap((c) => {
        const p = byCode.get(c);
        return p ? [{ lat: p.lat, lng: p.lng }] : [];
      }),
    [s.regions, byCode],
  );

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
  /** Chips for one kind: filtered by the search box, chosen ones first, long lists cut short with a "show all". */
  const visibleCampus = (kind: string) => {
    const all = campus(kind);
    const q = campusQ.trim().toLowerCase();
    const filtered = q ? all.filter((p) => p.name.toLowerCase().includes(q)) : all;
    if (q || showAll[kind] || filtered.length <= CAMPUS_CHIP_LIMIT)
      return { list: filtered, hidden: 0 };
    const chosen = filtered.filter((p) => s.campusPlaces.includes(p.code));
    const rest = filtered.filter((p) => !s.campusPlaces.includes(p.code));
    const list = [...chosen, ...rest].slice(
      0,
      Math.max(CAMPUS_CHIP_LIMIT, chosen.length),
    );
    return { list, hidden: filtered.length - list.length };
  };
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
      router.push(`/trips/${tripId}/vehicle`);
      router.refresh();
    } else setProblems([res.error.message]);
  }

  const aroundLabel =
    eff === "ANY"
      ? "As far as needed from each"
      : copy.withRadiusLabel(radiusLabel(numericRadius ?? 2000));

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <section
        aria-labelledby="home"
        className="border-border border-t-brand bg-surface flex flex-col gap-6 rounded-md border border-t-4 p-5"
      >
        <div>
          <h2 id="home" className="text-xl font-semibold">
            {copy.title}
          </h2>
          <p className="text-muted text-sm">{copy.help}</p>
        </div>

        <div className="flex flex-col gap-4">
          <Choice<AnchorKind>
            name="anchorKind"
            legend="Your main spot"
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
              <PlaceSearch
                places={places}
                onChoose={(p) =>
                  patch({
                    pin: { lat: p.lat, lng: p.lng },
                    ...(s.anchorKind === "CUSTOM" && !s.label.trim()
                      ? { label: p.name }
                      : {}),
                  })
                }
              />
              <p className="text-muted text-sm">
                Or tap the map to drop a pin. Then drag it to the exact spot.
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
        </div>

        <LocationMap
          center={pin ?? NUST_CENTER}
          pin={pin}
          radiusM={pin ? numericRadius : null}
          extraPoints={extraPoints}
          extraRadiusM={aroundSectors ? numericRadius : null}
          onPick={s.anchorKind === "SECTOR" ? undefined : (p) => patch({ pin: p })}
          label="Map for choosing your area"
        />

        <div className="flex flex-col gap-3">
          <div>
            <label htmlFor="extra" className="text-sm font-medium">
              {copy.extraTitle} (optional)
            </label>
            <p className="text-muted text-xs">{copy.extraHelp}</p>
          </div>
          {s.regions.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Selected sectors">
              {s.regions.map((c) => (
                <li key={c}>
                  <button
                    type="button"
                    onClick={() => patch({ regions: s.regions.filter((x) => x !== c) })}
                    aria-label={`Remove ${byCode.get(c)?.name ?? c}`}
                    className="border-brand bg-tint text-brand hover:bg-tint/60 min-h-9 rounded-full border px-3 py-1 text-sm font-medium"
                  >
                    {byCode.get(c)?.name ?? c} ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Input
            id="extra"
            placeholder={copy.searchPlaceholder}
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
                    className="border-field bg-surface hover:bg-tint min-h-9 rounded-full border px-3 py-1 text-sm"
                  >
                    + {p.name}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {s.regions.length > 0 && (
            <Choice<RegionMode>
              name="regionMode"
              legend={copy.modeQuestion}
              value={s.regionMode}
              options={[
                { value: "EXACT", label: copy.onlyLabel },
                { value: "RADIUS", label: aroundLabel },
              ]}
              onChange={(regionMode) => patch({ regionMode })}
            />
          )}
        </div>

        {showDistance && (
          <DistanceControl
            side={role}
            label={copy.radiusLabel}
            hint={
              aroundSectors && !pin
                ? "This distance is applied around each sector you chose."
                : aroundSectors
                  ? `${copy.radiusHint} It is also applied around each extra sector.`
                  : copy.radiusHint
            }
            radius={s.radius}
            customText={s.customText}
            onChange={({ radius, customText }) => patch({ radius, customText })}
            measuredFromSector={s.anchorKind === "SECTOR" || aroundSectors}
          />
        )}
      </section>

      <section
        aria-labelledby="campus"
        className="border-border border-t-brand bg-surface flex flex-col gap-4 rounded-md border border-t-4 p-5"
      >
        <div>
          <h2 id="campus" className="text-xl font-semibold">
            {campusText.title}
          </h2>
          <p className="text-muted text-sm">{campusText.help}</p>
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
            <Field
              label="Find a place at NUST"
              htmlFor="campus-filter"
              hint="Type part of a name, for example a hostel, a cafe or a school."
            >
              <Input
                id="campus-filter"
                value={campusQ}
                autoComplete="off"
                onChange={(e) => setCampusQ(e.target.value)}
              />
            </Field>
            {(
              [
                ["NUST_GATE", "Gates"],
                ["NUST_DEPARTMENT", "Schools and departments"],
                ["NUST_LANDMARK", "Landmarks"],
              ] as const
            ).map(([kind, title]) => {
              const { list, hidden } = visibleCampus(kind);
              if (list.length === 0) return null;
              return (
                <fieldset key={kind}>
                  <legend className="mb-1.5 text-sm font-medium">{title}</legend>
                  <div className="flex flex-wrap gap-2">
                    {list.map((p) => {
                      const on = s.campusPlaces.includes(p.code);
                      return (
                        <label
                          key={p.code}
                          className={`has-[:focus-visible]:outline-brand cursor-pointer rounded-full border px-3 py-1.5 text-sm has-[:focus-visible]:outline-2 ${
                            on
                              ? "border-brand bg-brand text-brand-foreground"
                              : "border-field bg-surface hover:bg-tint"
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
                    {hidden > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAll((c) => ({ ...c, [kind]: true }))}
                        className="text-brand rounded-full px-3 py-1.5 text-sm underline"
                      >
                        Show all {list.length + hidden}
                      </button>
                    )}
                  </div>
                </fieldset>
              );
            })}
            {campusQ.trim() &&
              (["NUST_GATE", "NUST_DEPARTMENT", "NUST_LANDMARK"] as const).every(
                (k) => visibleCampus(k).list.length === 0,
              ) && <p className="text-muted text-sm">No place at NUST matches that.</p>}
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
          {busy ? "Saving…" : "Save and continue"}
        </Button>
      </div>
    </form>
  );
}
