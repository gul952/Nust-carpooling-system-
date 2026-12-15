"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DAYS } from "@/config/app";
import { Alert, Button, Choice, Field, Input, Select } from "@/components/ui";
import { postJson, putJson } from "@/lib/api-client";
import {
  emptyFormState,
  stateToPayload,
  type DayState,
  type TripFormState,
} from "@/lib/trips/form";
import {
  DAY_LABEL,
  FLEX_CHOICES,
  flexLabel,
  todayInPakistan,
  tripInputSchema,
  type Day,
  type Direction,
  type Flex,
} from "@/lib/trips/schedule";

type Props = {
  canChooseRole: boolean;
  defaultRole: "OFFER" | "FIND";
  tripId?: string;
  initial?: TripFormState;
  /** Editing a draft whose other steps are done: saving can also make it live. */
  canActivate?: boolean;
};

const parseFlex = (v: string): Flex => (v === "ANY" ? "ANY" : Number(v));

function TimeFlex({
  idPrefix,
  label,
  time,
  flex,
  onTime,
  onFlex,
}: {
  idPrefix: string;
  label: string;
  time: string;
  flex: Flex;
  onTime: (v: string) => void;
  onFlex: (v: Flex) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${idPrefix}-t`} className="text-muted text-xs font-medium">
        {label}
      </label>
      <Input
        id={`${idPrefix}-t`}
        type="time"
        value={time}
        onChange={(e) => onTime(e.target.value)}
      />
      <Select
        aria-label={`${label} flexibility`}
        value={String(flex)}
        onChange={(e) => onFlex(parseFlex(e.target.value))}
      >
        {FLEX_CHOICES.map((f) => (
          <option key={String(f)} value={String(f)}>
            {flexLabel(f)}
          </option>
        ))}
      </Select>
    </div>
  );
}

export function TripForm({
  canChooseRole,
  defaultRole,
  tripId,
  initial,
  canActivate = false,
}: Props) {
  const router = useRouter();
  const [s, setS] = useState<TripFormState>(initial ?? emptyFormState(defaultRole));
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  const showGoing = s.direction !== "FROM_NUST";
  const showLeaving = s.direction !== "TO_NUST";

  const setDay = (d: Day, patch: Partial<DayState>) =>
    setS((cur) => ({ ...cur, days: { ...cur.days, [d]: { ...cur.days[d], ...patch } } }));
  const setEvent = (patch: Partial<TripFormState["event"]>) =>
    setS((cur) => ({ ...cur, event: { ...cur.event, ...patch } }));

  function copyMondayToWeekdays() {
    setS((cur) => {
      const mon = cur.days.MON;
      const days = { ...cur.days };
      for (const d of ["TUE", "WED", "THU", "FRI"] as Day[]) days[d] = { ...mon };
      return { ...cur, days };
    });
  }

  async function submit(e: React.FormEvent, activate = canActivate) {
    e.preventDefault();
    setProblems([]);
    const payload = stateToPayload(s);
    const check = tripInputSchema.safeParse(payload);
    if (!check.success) {
      setProblems([...new Set(check.error.issues.map((i) => i.message))]);
      return;
    }
    setBusy(true);
    const res = tripId
      ? await putJson(`/api/trips/${tripId}`, payload)
      : await postJson("/api/trips", payload);
    if (res.ok && activate && tripId) {
      const live = await postJson(`/api/trips/${tripId}/status`, { status: "ACTIVE" });
      if (!live.ok) {
        setBusy(false);
        setProblems([live.error.message]);
        return;
      }
    }
    setBusy(false);
    if (!res.ok) {
      setProblems([res.error.message]);
      return;
    }
    // A new trip carries straight on to step 2 (Locations), as "Save and continue" says.
    const newId = !tripId ? (res.data as { id?: string }).id : undefined;
    router.push(newId ? `/trips/${newId}/locations` : "/trips");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-8" noValidate>
      {canChooseRole ? (
        <Choice
          name="role"
          legend="What is this trip for?"
          value={s.role}
          options={[
            { value: "OFFER", label: "I'm offering a ride" },
            { value: "FIND", label: "I need a ride" },
          ]}
          onChange={(role) => setS((c) => ({ ...c, role }))}
        />
      ) : (
        <p className="text-muted text-sm">
          {s.role === "OFFER"
            ? "You are offering a ride on this trip."
            : "You are looking for a ride on this trip."}
        </p>
      )}

      <Choice
        name="tripType"
        legend="How often?"
        value={s.tripType}
        options={[
          { value: "REGULAR", label: "Regular commute" },
          { value: "ONE_TIME", label: "One-time / event" },
        ]}
        onChange={(tripType) => setS((c) => ({ ...c, tripType }))}
      />

      <Choice
        name="direction"
        legend="Direction"
        columns={3}
        value={s.direction}
        options={[
          { value: "TO_NUST" as Direction, label: "Going to NUST" },
          { value: "FROM_NUST" as Direction, label: "Leaving NUST" },
          { value: "BOTH" as Direction, label: "Both ways" },
        ]}
        onChange={(direction) => setS((c) => ({ ...c, direction }))}
      />

      {s.tripType === "REGULAR" ? (
        <section aria-labelledby="week" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="week" className="text-xl font-semibold">
                Your week
              </h2>
              <p className="text-muted text-sm">
                Tick the days you travel. Each day has its own times. Leave a day unticked
                to skip it.
              </p>
            </div>
            {s.days.MON.on && (
              <Button type="button" variant="secondary" onClick={copyMondayToWeekdays}>
                Copy Monday to Tue–Fri
              </Button>
            )}
          </div>
          {DAYS.map((d) => {
            const day = s.days[d];
            return (
              <div
                key={d}
                className={`rounded-md border p-4 transition-colors ${day.on ? "border-brand bg-tint/40" : "border-border bg-surface"}`}
              >
                <label className="flex min-h-9 cursor-pointer items-center gap-3 font-medium">
                  <input
                    type="checkbox"
                    checked={day.on}
                    onChange={(e) => setDay(d, { on: e.target.checked })}
                    className="size-5 accent-[var(--brand)]"
                  />
                  {DAY_LABEL[d]}
                </label>
                {day.on && (
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    {showGoing && (
                      <TimeFlex
                        idPrefix={`${d}-going`}
                        label="Going to NUST"
                        time={day.going}
                        flex={day.goingFlex}
                        onTime={(going) => setDay(d, { going })}
                        onFlex={(goingFlex) => setDay(d, { goingFlex })}
                      />
                    )}
                    {showLeaving && (
                      <TimeFlex
                        idPrefix={`${d}-leaving`}
                        label="Leaving NUST"
                        time={day.leaving}
                        flex={day.leavingFlex}
                        onTime={(leaving) => setDay(d, { leaving })}
                        onFlex={(leavingFlex) => setDay(d, { leavingFlex })}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ) : (
        <section aria-labelledby="event" className="flex flex-col gap-4">
          <h2 id="event" className="text-xl font-semibold">
            The event
          </h2>
          <Field
            label="Event or purpose"
            htmlFor="event-name"
            hint="For example: NUST Concert, Robotics competition"
          >
            <Input
              id="event-name"
              value={s.event.name}
              onChange={(e) => setEvent({ name: e.target.value })}
            />
          </Field>
          <Field label="Date" htmlFor="event-date">
            <Input
              id="event-date"
              type="date"
              min={todayInPakistan(new Date())}
              value={s.event.date}
              onChange={(e) => setEvent({ date: e.target.value })}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            {showGoing && (
              <TimeFlex
                idPrefix="event-going"
                label="Going to NUST"
                time={s.event.going}
                flex={s.event.goingFlex}
                onTime={(going) => setEvent({ going })}
                onFlex={(goingFlex) => setEvent({ goingFlex })}
              />
            )}
            {showLeaving && (
              <TimeFlex
                idPrefix="event-leaving"
                label="Leaving NUST"
                time={s.event.leaving}
                flex={s.event.leavingFlex}
                onTime={(leaving) => setEvent({ leaving })}
                onFlex={(leavingFlex) => setEvent({ leavingFlex })}
              />
            )}
          </div>
        </section>
      )}

      {problems.length > 0 && (
        <Alert>
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Alert>
      )}
      <div className="border-border flex gap-2 border-t pt-5">
        <Button type="button" variant="secondary" onClick={() => router.push("/trips")}>
          Cancel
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
