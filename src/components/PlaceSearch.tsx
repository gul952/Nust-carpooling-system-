"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Input } from "@/components/ui";
import { QUICK_PLACES } from "@/lib/quick-places";
import { parseCoordinates } from "@/lib/place-match";
import {
  MIN_QUERY_LENGTH,
  cleanQuery,
  quickAsListed,
  searchListed,
  searchOnline,
  type FoundPlace,
  type ListedPlace,
} from "@/lib/place-search";

const COOLDOWN_MS = 1200; // OpenStreetMap's public search allows about one search a second

/**
 * One box for placing the pin: a place name OR coordinates. Our own sectors and NUST places show up
 * instantly as you type; pressing Search also asks OpenStreetMap, which knows streets, markets and
 * neighbourhoods all over Islamabad and Rawalpindi. Typing coordinates ("33.6425, 72.9930") offers
 * to drop the pin exactly there. Choosing a result drops the pin; the student can then drag it to
 * the exact spot.
 */
export function PlaceSearch({
  places,
  onChoose,
  label = "Search for a place, or enter coordinates",
  hint = "A place name (Saddar, Bahria Town Phase 4, a school, a mosque) or latitude and longitude, like 33.6425, 72.9930.",
}: {
  places: readonly ListedPlace[];
  onChoose: (p: FoundPlace) => void;
  label?: string;
  hint?: string;
}) {
  const [query, setQuery] = useState("");
  const [online, setOnline] = useState<FoundPlace[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [coolingDown, setCoolingDown] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sectors, NUST places and the popular places are searched together, instantly.
  const everything = useMemo(() => [...places, ...quickAsListed(QUICK_PLACES)], [places]);
  const local = useMemo(() => searchListed(everything, query), [everything, query]);
  const coords = useMemo(() => parseCoordinates(query), [query]);
  const tooShort = cleanQuery(query) === null || coords !== null;

  useEffect(
    () => () => {
      abort.current?.abort();
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function placeAtCoordinates() {
    if (!coords?.point) return;
    const { lat, lng } = coords.point;
    choose({
      id: `coords:${lat},${lng}`,
      name: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      detail: "Coordinates",
      lat,
      lng,
      source: "COORDS",
    });
  }

  async function search() {
    if (tooShort || busy || coolingDown) return;
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setBusy(true);
    setError(null);
    const { results, error: err } = await searchOnline(query, ctl.signal);
    if (ctl.signal.aborted) return;
    setBusy(false);
    setOnline(results);
    setError(err);
    setCoolingDown(true);
    timer.current = setTimeout(() => setCoolingDown(false), COOLDOWN_MS);
  }

  function choose(p: FoundPlace) {
    onChoose(p);
    setQuery("");
    setOnline(null);
    setError(null);
  }

  const localIds = new Set(
    local.map((p) => `${p.name}|${p.lat.toFixed(3)}|${p.lng.toFixed(3)}`),
  );
  const onlineShown = (online ?? []).filter(
    (p) => !localIds.has(`${p.name}|${p.lat.toFixed(3)}|${p.lng.toFixed(3)}`),
  );

  const row =
    "border-border bg-surface hover:bg-background flex w-full flex-col rounded-md border px-3 py-2 text-left text-sm";

  return (
    <div className="flex flex-col gap-2" role="search">
      <label htmlFor="place-search" className="text-sm font-medium">
        {label}
      </label>
      <p className="text-muted text-xs" id="place-search-hint">
        {hint}
      </p>
      <div className="flex gap-2">
        <Input
          id="place-search"
          value={query}
          autoComplete="off"
          aria-describedby="place-search-hint"
          onChange={(e) => {
            setQuery(e.target.value);
            setOnline(null);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (coords?.point) placeAtCoordinates();
              else void search();
            }
          }}
        />
        <Button
          type="button"
          variant="secondary"
          onClick={() => (coords?.point ? placeAtCoordinates() : void search())}
          disabled={coords?.point ? false : tooShort || busy || coolingDown}
        >
          {busy ? "Searching…" : coords?.point ? "Place pin" : "Search"}
        </Button>
      </div>

      <div aria-live="polite" className="flex flex-col gap-2">
        {local.length > 0 && (
          <ul className="flex flex-col gap-1.5" aria-label="Places at NUST and sectors">
            {local.map((p) => (
              <li key={p.id}>
                <button type="button" className={row} onClick={() => choose(p)}>
                  <span className="font-medium">{p.name}</span>
                  <span className="text-muted text-xs">{p.detail}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {onlineShown.length > 0 && (
          <ul className="flex flex-col gap-1.5" aria-label="Places from OpenStreetMap">
            {onlineShown.map((p) => (
              <li key={p.id}>
                <button type="button" className={row} onClick={() => choose(p)}>
                  <span className="font-medium">{p.name}</span>
                  <span className="text-muted text-xs">
                    {p.detail || "OpenStreetMap"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="text-danger text-sm">{error}</p>}
        {online && !error && onlineShown.length === 0 && local.length === 0 && (
          <p className="text-muted text-sm">
            Nothing found. Try a shorter name, or tap the map to place the pin yourself.
          </p>
        )}
        {coords?.outside && (
          <p className="text-danger text-sm">
            Those coordinates are outside the Islamabad / Rawalpindi area.
          </p>
        )}
        {coords?.point && (
          <p className="text-muted text-xs">
            Press Place pin to put the pin at {coords.point.lat.toFixed(5)},{" "}
            {coords.point.lng.toFixed(5)}.
          </p>
        )}
        {!tooShort && online === null && !busy && (
          <p className="text-muted text-xs">
            Press Search to look further, across Islamabad and Rawalpindi. Your search
            words are sent to OpenStreetMap.
          </p>
        )}
        {query.length > 0 && tooShort && !coords && (
          <p className="text-muted text-xs">Type at least {MIN_QUERY_LENGTH} letters.</p>
        )}
      </div>
    </div>
  );
}
