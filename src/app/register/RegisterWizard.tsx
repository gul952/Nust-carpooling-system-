"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Alert, Button, Choice, Field, Input, Select, Steps } from "@/components/ui";
import { postJson } from "@/lib/api-client";
import {
  compareEmailWithDetails,
  parseNustEmail,
  suggestionsFromEmail,
} from "@/lib/nust-email";
import { scanIdCard } from "@/lib/ocr-client";

type Dept = { code: string; name: string };
type Step = "scan" | "confirm" | "account";
const STEP_LABELS = ["Scan ID", "Your details", "Account", "Verify email"];

export function RegisterWizard({ departments }: { departments: Dept[] }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("scan");

  // Step 1: scan
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [scanNote, setScanNote] = useState<string | null>(null);

  // Step 2: details
  const [name, setName] = useState("");
  const [departmentCode, setDepartmentCode] = useState("");
  const [batch, setBatch] = useState("");

  // Step 3: account
  const [gender, setGender] = useState<"MALE" | "FEMALE" | "">("");
  const [degreeLevel, setDegreeLevel] = useState<"BACHELORS" | "MASTERS" | "">("");
  const [degreeTouched, setDegreeTouched] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const warnings = useMemo(
    () =>
      compareEmailWithDetails(email, {
        departmentCode,
        batch: batch ? Number(batch) : null,
        degreeLevel: degreeLevel || null,
      }),
    [email, departmentCode, batch, degreeLevel],
  );

  async function runScan() {
    if (!file) return;
    setScanning(true);
    setProgress(0);
    setScanNote(null);
    try {
      const found = await scanIdCard(file, setProgress);
      if (found.name) setName(found.name);
      if (
        found.departmentCode &&
        departments.some((d) => d.code === found.departmentCode)
      )
        setDepartmentCode(found.departmentCode);
      if (found.batch) setBatch(String(found.batch));
      if (found.degreeLevel) setDegreeLevel(found.degreeLevel);
      const got = [found.name, found.departmentCode, found.batch].filter(Boolean).length;
      setScanNote(
        got === 3
          ? "We read your ID. Please check each detail below."
          : got > 0
            ? "We read part of your ID. Please fill in anything missing."
            : "We couldn't read your ID clearly. Please enter your details.",
      );
    } catch {
      setScanNote("We couldn't read your ID. Please enter your details.");
    } finally {
      setScanning(false);
      setFile(null);
      setStep("confirm");
    }
  }

  function onEmailChange(value: string) {
    setEmail(value);
    const parsed = parseNustEmail(value);
    if (parsed?.degreeLevel && !degreeTouched) setDegreeLevel(parsed.degreeLevel);
  }

  /** One click fixes a mismatch: the email address is the verified source of truth. */
  function useEmailValues() {
    const sug = suggestionsFromEmail(
      email,
      departments.map((d) => d.code),
    );
    if (!sug) return;
    if (sug.departmentCode) setDepartmentCode(sug.departmentCode);
    if (sug.batch) setBatch(String(sug.batch));
    if (sug.degreeLevel) {
      setDegreeLevel(sug.degreeLevel);
      setDegreeTouched(true);
    }
  }

  function confirmDetails() {
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = "Enter your full name";
    if (!departmentCode) errs.departmentCode = "Choose your department";
    const b = Number(batch);
    if (!Number.isInteger(b) || b < 2000 || b > 2100)
      errs.batch = "Enter your batch year, e.g. 2024";
    setFieldErrors(errs);
    if (Object.keys(errs).length === 0) setStep("account");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    if (!gender || !degreeLevel) {
      setError("Please choose your gender and degree level.");
      return;
    }
    setSubmitting(true);
    const res = await postJson("/api/auth/register", {
      name,
      departmentCode,
      batch: Number(batch),
      gender,
      degreeLevel,
      email,
      password,
    });
    setSubmitting(false);
    if (res.ok) {
      router.push(`/verify?email=${encodeURIComponent(email.trim().toLowerCase())}`);
      return;
    }
    setError(res.error.message);
    if (res.error.fields) setFieldErrors(res.error.fields);
  }

  if (step === "scan") {
    return (
      <div className="flex flex-col gap-4">
        <Steps labels={STEP_LABELS} current={1} />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="border-field bg-background/50 hover:border-brand hover:bg-tint focus-visible:outline-brand flex min-h-40 flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed px-4 py-6 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <span className="font-semibold">
            {file ? file.name : "Choose a photo of your NUST ID"}
          </span>
          <span className="text-muted text-sm">
            {file
              ? "Tap to choose a different photo"
              : "Take a clear, well-lit photo of the front of the card"}
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          aria-label="NUST ID photo"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <p className="text-muted text-xs">
          Your photo is read on your device and is never uploaded or stored.
        </p>
        {scanning && (
          <div role="status" className="text-sm">
            Reading your ID… {Math.round(progress * 100)}%
            <div className="bg-border mt-1.5 h-1.5 overflow-hidden rounded">
              <div
                className="bg-brand h-full transition-all"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
          </div>
        )}
        <Button onClick={runScan} disabled={!file || scanning}>
          {scanning ? "Reading…" : "Read my ID"}
        </Button>
        <Button variant="ghost" onClick={() => setStep("confirm")} disabled={scanning}>
          Skip and enter my details manually
        </Button>
        <p className="text-muted text-center text-sm">
          Already registered?{" "}
          <Link href="/login" className="text-brand font-medium underline">
            Log in
          </Link>
        </p>
      </div>
    );
  }

  if (step === "confirm") {
    return (
      <div className="flex flex-col gap-4">
        <Steps labels={STEP_LABELS} current={2} />
        {scanNote && <Alert tone="info">{scanNote}</Alert>}
        <Field label="Full name" htmlFor="name" error={fieldErrors.name}>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
          />
        </Field>
        <Field label="Department" htmlFor="dept" error={fieldErrors.departmentCode}>
          <Select
            id="dept"
            value={departmentCode}
            onChange={(e) => setDepartmentCode(e.target.value)}
          >
            <option value="">Select your department</option>
            {departments.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code === "OTHER" ? "Other" : `${d.code} · ${d.name}`}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Batch (year you joined)" htmlFor="batch" error={fieldErrors.batch}>
          <Input
            id="batch"
            inputMode="numeric"
            maxLength={4}
            placeholder="2024"
            value={batch}
            onChange={(e) => setBatch(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setStep("scan")}>
            Back
          </Button>
          <Button onClick={confirmDetails} className="flex-1">
            These are correct
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Steps labels={STEP_LABELS} current={3} />
      <Choice
        name="gender"
        legend="Gender"
        value={gender}
        options={[
          { value: "MALE", label: "Male" },
          { value: "FEMALE", label: "Female" },
        ]}
        onChange={setGender}
      />
      <p className="text-muted -mt-2 text-xs">
        Used only so you are matched with students of the same gender.
      </p>
      <Choice
        name="degree"
        legend="Degree level"
        value={degreeLevel}
        options={[
          { value: "BACHELORS", label: "Bachelor's" },
          { value: "MASTERS", label: "Master's" },
        ]}
        onChange={(v) => {
          setDegreeTouched(true);
          setDegreeLevel(v);
        }}
      />
      <Field
        label="NUST university email"
        htmlFor="email"
        error={fieldErrors.email}
        hint="For example name.bsds24seecs@seecs.edu.pk. We'll send a verification code here."
      >
        <Input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
        />
      </Field>
      {warnings.length > 0 && (
        <Alert tone="warning">
          {warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            <button
              type="button"
              className="font-medium underline"
              onClick={useEmailValues}
            >
              Use the values from my email
            </button>
            <button
              type="button"
              className="font-medium underline"
              onClick={() => setStep("confirm")}
            >
              Review my details
            </button>
          </div>
        </Alert>
      )}
      <Field
        label="Password"
        htmlFor="password"
        error={fieldErrors.password}
        hint="At least 10 characters, with a letter and a number."
      >
        <div className="flex gap-2">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button
            type="button"
            variant="secondary"
            onClick={() => setShowPassword((s) => !s)}
          >
            {showPassword ? "Hide" : "Show"}
          </Button>
        </div>
      </Field>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <Button type="button" variant="secondary" onClick={() => setStep("confirm")}>
          Back
        </Button>
        <Button type="submit" disabled={submitting} className="flex-1">
          {submitting ? "Creating account…" : "Create account"}
        </Button>
      </div>
    </form>
  );
}
