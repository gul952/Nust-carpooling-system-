"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Alert, Button, Choice, Field, Input, Select } from "@/components/ui";
import { postJson } from "@/lib/api-client";
import { compareEmailWithDetails, suggestionsFromEmail } from "@/lib/nust-email";

type Initial = {
  name: string;
  departmentCode: string;
  batch: string;
  degreeLevel: "BACHELORS" | "MASTERS";
};

export function DetailsForm({
  departments,
  email,
  initial,
}: {
  departments: { code: string; name: string }[];
  email: string;
  initial: Initial;
}) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [departmentCode, setDepartmentCode] = useState(initial.departmentCode);
  const [batch, setBatch] = useState(initial.batch);
  const [degreeLevel, setDegreeLevel] = useState(initial.degreeLevel);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  const dirty =
    name !== initial.name ||
    departmentCode !== initial.departmentCode ||
    batch !== initial.batch ||
    degreeLevel !== initial.degreeLevel;

  const warnings = useMemo(
    () =>
      compareEmailWithDetails(email, {
        departmentCode,
        batch: batch ? Number(batch) : null,
        degreeLevel,
      }),
    [email, departmentCode, batch, degreeLevel],
  );

  function useEmailValues() {
    const sug = suggestionsFromEmail(
      email,
      departments.map((d) => d.code),
    );
    if (!sug) return;
    if (sug.departmentCode) setDepartmentCode(sug.departmentCode);
    if (sug.batch) setBatch(String(sug.batch));
    if (sug.degreeLevel) setDegreeLevel(sug.degreeLevel);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    setSaved(false);
    const res = await postJson("/api/profile", {
      name,
      departmentCode,
      batch: Number(batch),
      degreeLevel,
    });
    setBusy(false);
    if (res.ok) {
      setSaved(true);
      router.refresh();
    } else {
      setError(res.error.message);
      if (res.error.fields) setFieldErrors(res.error.fields);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4" noValidate>
      <Field label="Full name" htmlFor="p-name" error={fieldErrors.name}>
        <Input
          id="p-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
        />
      </Field>
      <Field label="Department" htmlFor="p-dept" error={fieldErrors.departmentCode}>
        <Select
          id="p-dept"
          value={departmentCode}
          onChange={(e) => setDepartmentCode(e.target.value)}
        >
          {departments.map((d) => (
            <option key={d.code} value={d.code}>
              {d.code === "OTHER" ? "Other" : `${d.code} · ${d.name}`}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Batch (year you joined)" htmlFor="p-batch" error={fieldErrors.batch}>
        <Input
          id="p-batch"
          inputMode="numeric"
          maxLength={4}
          value={batch}
          onChange={(e) => setBatch(e.target.value.replace(/\D/g, ""))}
        />
      </Field>
      <Choice
        name="p-degree"
        legend="Degree level"
        value={degreeLevel}
        options={[
          { value: "BACHELORS", label: "Bachelor's" },
          { value: "MASTERS", label: "Master's" },
        ]}
        onChange={setDegreeLevel}
      />
      {warnings.length > 0 && (
        <Alert tone="warning">
          {warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
          <button
            type="button"
            className="mt-2 font-medium underline"
            onClick={useEmailValues}
          >
            Use the values from my email
          </button>
        </Alert>
      )}
      {error && <Alert>{error}</Alert>}
      {saved && <Alert tone="info">Your details were saved.</Alert>}
      <div>
        <Button type="submit" disabled={busy || !dirty}>
          {busy ? "Saving…" : "Save details"}
        </Button>
      </div>
    </form>
  );
}
