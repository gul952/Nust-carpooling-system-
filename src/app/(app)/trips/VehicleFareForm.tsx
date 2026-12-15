"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Choice, Field, Input } from "@/components/ui";
import { postJson, putJson } from "@/lib/api-client";
import {
  FARE_PRIVACY_NOTE,
  fareUnitNote,
  MAX_CAR_SEATS,
  formatFareRange,
  makeVehicleFareSchema,
  vehicleFareCopy,
  type VehiclePreference,
  type VehicleType,
} from "@/lib/trips/vehicle-fare";

export type VehicleFareInitial = {
  vehicleType: VehicleType | "";
  seats: number;
  vehiclePreference: VehiclePreference | "";
  fareMin: string;
  fareMax: string;
};

type Props = {
  tripId: string;
  role: "OFFER" | "FIND";
  initial: VehicleFareInitial;
  /** Schedule and locations are done, so saving can also activate the trip. */
  canActivate: boolean;
  /** The trip is already live (active or paused). */
  live: boolean;
};

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 6);
const toNumber = (v: string) => (v === "" ? null : Number(v));

export function VehicleFareForm({ tripId, role, initial, canActivate, live }: Props) {
  const router = useRouter();
  const copy = vehicleFareCopy(role);
  const [vehicleType, setVehicleType] = useState(initial.vehicleType);
  const [seats, setSeats] = useState(initial.seats);
  const [pref, setPref] = useState(initial.vehiclePreference);
  const [fareMin, setFareMin] = useState(initial.fareMin);
  const [fareMax, setFareMax] = useState(initial.fareMax);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  const min = toNumber(fareMin);
  const max = toNumber(fareMax);
  const preview =
    min !== null && max !== null && max >= min ? formatFareRange(min, max) : null;
  const bike = vehicleType === "MOTORBIKE";

  async function save(activate: boolean) {
    setProblems([]);
    const early: string[] = [];
    if (min === null)
      early.push(
        `Enter the ${role === "OFFER" ? "lowest fare you'd accept" : "lowest fare you'd pay"}.`,
      );
    if (max === null)
      early.push(
        `Enter the ${role === "OFFER" ? "highest fare you'd like" : "most you'd pay"}.`,
      );
    const payload =
      role === "OFFER"
        ? {
            vehicleType: vehicleType || null,
            seats: bike ? 1 : seats,
            fareMin: min ?? NaN,
            fareMax: max ?? NaN,
          }
        : { vehiclePreference: pref || null, fareMin: min ?? NaN, fareMax: max ?? NaN };
    const check = makeVehicleFareSchema(role).safeParse(payload);
    if (early.length > 0 || !check.success) {
      const fromSchema = check.success
        ? []
        : check.error.issues
            .map((i) => i.message)
            .filter((m) => !m.startsWith("Invalid input"));
      setProblems([...new Set([...early, ...fromSchema])]);
      return;
    }
    setBusy(true);
    const saved = await putJson(`/api/trips/${tripId}/vehicle`, payload);
    if (!saved.ok) {
      setBusy(false);
      setProblems([saved.error.message]);
      return;
    }
    if (activate) {
      const res = await postJson(`/api/trips/${tripId}/status`, { status: "ACTIVE" });
      if (!res.ok) {
        setBusy(false);
        setProblems([res.error.message]);
        return;
      }
    }
    setBusy(false);
    router.push("/trips");
    router.refresh();
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // Enter does what the main (rightmost) button does.
        void save(canActivate && !live);
      }}
      className="flex flex-col gap-6"
      noValidate
    >
      <section
        aria-labelledby="vehicle"
        className="border-border border-t-brand bg-surface flex flex-col gap-4 rounded-md border border-t-4 p-5"
      >
        <h2 id="vehicle" className="text-xl font-semibold">
          {copy.vehicleTitle}
        </h2>

        {role === "OFFER" ? (
          <>
            <Choice<VehicleType>
              name="vehicleType"
              legend="Vehicle"
              value={vehicleType}
              options={[
                { value: "CAR", label: "Car" },
                { value: "MOTORBIKE", label: "Motorbike" },
              ]}
              onChange={(v) => {
                setVehicleType(v);
                if (v === "MOTORBIKE") setSeats(1);
                else if (seats > MAX_CAR_SEATS || seats < 1) setSeats(2);
              }}
            />
            {vehicleType && (
              <div className="flex flex-col gap-1.5">
                <span id="seats-label" className="text-sm font-medium">
                  {copy.seatsLabel}
                </span>
                {bike ? (
                  <p className="text-sm">
                    1 passenger seat (a motorbike carries one passenger).
                  </p>
                ) : (
                  <div
                    className="flex items-center gap-3"
                    role="group"
                    aria-labelledby="seats-label"
                  >
                    <Button
                      type="button"
                      variant="secondary"
                      aria-label="Fewer seats"
                      disabled={seats <= 1}
                      onClick={() => setSeats((n) => Math.max(1, n - 1))}
                    >
                      −
                    </Button>
                    <output
                      className="text-brand min-w-10 text-center font-serif text-3xl font-bold"
                      aria-live="polite"
                    >
                      {seats}
                    </output>
                    <Button
                      type="button"
                      variant="secondary"
                      aria-label="More seats"
                      disabled={seats >= MAX_CAR_SEATS}
                      onClick={() => setSeats((n) => Math.min(MAX_CAR_SEATS, n + 1))}
                    >
                      +
                    </Button>
                  </div>
                )}
                <p className="text-muted text-xs">{copy.seatsHint}</p>
              </div>
            )}
          </>
        ) : (
          <>
            <Choice<VehiclePreference>
              name="vehiclePreference"
              legend="Vehicle"
              columns={3}
              value={pref}
              options={[
                { value: "CAR", label: "Car" },
                { value: "MOTORBIKE", label: "Motorbike" },
                { value: "EITHER", label: "Either" },
              ]}
              onChange={setPref}
            />
            <p className="text-muted text-xs">{copy.seatsHint}</p>
          </>
        )}
      </section>

      <section
        aria-labelledby="fare"
        className="border-border border-t-brand bg-surface flex flex-col gap-4 rounded-md border border-t-4 p-5"
      >
        <div>
          <h2 id="fare" className="text-xl font-semibold">
            {copy.fareTitle}
          </h2>
          <p className="text-muted text-sm">{copy.fareHelp}</p>
          <p className="text-muted text-xs">{fareUnitNote(role)}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={copy.minLabel} htmlFor="fare-min">
            <div className="flex items-center gap-2">
              <span aria-hidden className="text-muted text-sm">
                Rs.
              </span>
              <Input
                id="fare-min"
                inputMode="numeric"
                autoComplete="off"
                placeholder="400"
                value={fareMin}
                onChange={(e) => setFareMin(digits(e.target.value))}
              />
            </div>
          </Field>
          <Field label={copy.maxLabel} htmlFor="fare-max">
            <div className="flex items-center gap-2">
              <span aria-hidden className="text-muted text-sm">
                Rs.
              </span>
              <Input
                id="fare-max"
                inputMode="numeric"
                autoComplete="off"
                placeholder="500"
                value={fareMax}
                onChange={(e) => setFareMax(digits(e.target.value))}
              />
            </div>
          </Field>
        </div>
        <p aria-live="polite" className="text-sm">
          {preview ? (
            <>
              Your range: <strong>{preview}</strong>
            </>
          ) : (
            <span className="text-muted">Enter both amounts to see your range.</span>
          )}
        </p>
        <p className="border-border bg-tint text-brand rounded-md border px-3 py-2 text-xs">
          {FARE_PRIVACY_NOTE}
        </p>
      </section>

      {problems.length > 0 && (
        <Alert>
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => router.push("/trips")}>
          Skip for now
        </Button>
        {canActivate && !live ? (
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => void save(false)}
            >
              Save only
            </Button>
            <Button type="submit" disabled={busy} className="flex-1">
              {busy ? "Saving…" : "Save and activate trip"}
            </Button>
          </>
        ) : (
          <Button type="submit" disabled={busy} className="flex-1">
            {busy ? "Saving…" : live ? "Save changes" : "Save"}
          </Button>
        )}
      </div>
      {!canActivate && !live && (
        <p className="text-muted text-xs">
          Finish the schedule and locations steps too, then you can activate this trip
          from My trips.
        </p>
      )}
    </form>
  );
}
