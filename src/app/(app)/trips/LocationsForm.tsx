"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Alert, Button, Choice, Field, Select } from "@/components/ui";
import { DistanceControl } from "@/components/DistanceControl";
import { LocationMap } from "@/components/LocationMap";
import { PlacePicker } from "@/components/PlacePicker";
import { PlaceSearch } from "@/components/PlaceSearch";
import { NUST_CENTER } from "@/config/app";
import { inServiceArea, type LatLng } from "@/lib/geo";
import { postJson, putJson } from "@/lib/api-client";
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
  /** A draft whose other steps are done: saving this step can also make it live. */
  canActivate?: boolean;
};

const natural = (a: PlaceOption, b: PlaceOption) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

export function LocationsForm({
  tripId,
  role,
  direction,
  places,
  initial,
  canActivate = false,
}: Props) {
  const router = useRouter();
  const [s, setS] = useState<LocationsFormState>(initial);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [geoNote, setGeoNote] = useState<string | null>(null);
  const [campusQ, setCampusQ] = useState("");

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

  const extraItems = useMemo(
    () => sectors.filter((p) => p.code !== s.sectorCode),
    [sectors, s.sectorCode],
  );
  const campusGroups = useMemo(
    () =>
      (
        [
          ["NUST_GATE", "Gates"],
          ["NUST_DEPARTMENT", "Schools and departments"],
          ["NUST_LANDMARK", "Landmarks"],
        ] as const
      )
        .map(([kind, title]) => ({
          title,
          items: places.filter((p) => p.kind === kind).sort(natural),
        }))
        .filter((g) => g.items.length > 0),
    [places],
  );
  const campusItems = useMemo(() => campusGroups.flatMap((g) => g.items), [campusGroups]);

  function useMyLocation() {
    setGeoNote(null);
    if (!navigator.geolocation)
      return setGeoNote("Your browser can't share your location. Tap the map instead.");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (!inServiceArea(p))
          return setGeoNote("That location is outside the Islamabad / Rawalpindi area.");
        patch({ pin: p, label: "" });
      },
      () => setGeoNote("We couldn't get your location. Tap the map to place the pin."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function submit(e: React.FormEvent, activate = canActivate) {
    e.preventDefault();
    setProblems([]);
    const loose: string[] = [];
    if (q.trim())
      loose.push(
        `“${q.trim()}” has not been added. Choose one of the suggested sectors.`,
      );
    if (!s.anywhere && campusQ.trim())
      loose.push(
        `“${campusQ.trim()}” has not been added. Choose one of the suggested places.`,
      );
    if (loose.length) {
      setProblems(loose);
      return;
    }
    const payload = stateToLocationsPayload(s);
    const check = locationsInputSchema.safeParse(payload);
    if (!check.success) {
      setProblems([...new Set(check.error.issues.map((i) => i.message))]);
      return;
    }
    setBusy(true);
    const res = await putJson(`/api/trips/${tripId}/locations`, payload);
    if (!res.ok) {
      setBusy(false);
      setProblems([res.error.message]);
      return;
    }
    if (activate) {
      // This was the last step missing: make the trip live straight away.
      const live = await postJson(`/api/trips/${tripId}/status`, { status: "ACTIVE" });
      setBusy(false);
      if (!live.ok) {
        setProblems([live.error.message]);
        return;
      }
      router.push("/trips");
    } else {
      setBusy(false);
      router.push(`/trips/${tripId}/vehicle`);
    }
    router.refresh();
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
          <Choice<"SECTOR" | "CUSTOM">
            name="anchorKind"
            legend="Your main spot"
            columns={2}
            value={s.anchorKind === "SECTOR" ? "SECTOR" : "CUSTOM"}
            options={[
              { value: "SECTOR", label: "Choose a sector" },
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
              <p className="text-muted text-sm">
                Search for a place, type coordinates, tap the map, or use your current
                location. Then drag the pin to the exact spot.
              </p>
              <PlaceSearch
                places={places}
                onChoose={(p) =>
                  patch({
                    pin: { lat: p.lat, lng: p.lng },
                    label: p.source === "COORDS" ? "" : p.name,
                  })
                }
              />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="secondary" onClick={useMyLocation}>
                  Use my current location
                </Button>
                <p className="text-muted text-sm" aria-live="polite">
                  {s.pin
                    ? s.label.trim()
                      ? `Pin placed at ${s.label.trim()}.`
                      : "Pin placed."
                    : "No pin yet."}
                </p>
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
          <PlacePicker
            id="extra"
            label={`${copy.extraTitle} (optional)`}
            help={copy.extraHelp}
            placeholder={copy.searchPlaceholder}
            items={extraItems}
            selected={s.regions}
            onChange={(regions) => patch({ regions })}
            text={q}
            onText={setQ}
            max={8}
            browseLabel="Browse all sectors"
          />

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
          <PlacePicker
            id="campus-filter"
            label="Find a place at NUST"
            help="Type part of a name, for example a hostel, a cafe or a school. Choose up to 6."
            items={campusItems}
            groups={campusGroups}
            selected={s.campusPlaces}
            onChange={(campusPlaces) => patch({ campusPlaces })}
            text={campusQ}
            onText={setCampusQ}
            max={6}
            browseLabel="Browse all places at NUST"
          />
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
        {canActivate && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={(e) => void submit(e, false)}
          >
            Save only
          </Button>
        )}
        <Button type="submit" disabled={busy} className="flex-1">
          {busy
            ? "Saving…"
            : canActivate
              ? "Save and activate trip"
              : "Save and continue"}
        </Button>
      </div>
    </form>
  );
}
