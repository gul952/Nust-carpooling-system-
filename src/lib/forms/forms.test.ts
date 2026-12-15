import { describe, expect, it } from "vitest";
import { checkForgot, checkLogin, checkReset, checkVerify } from "./checks";
import { createSubmitLock } from "./submit-lock";

describe("form checks (bug 2: grey button that could still be clicked)", () => {
  it("login: empty fields get a message instead of a disabled-looking button", () => {
    expect(checkLogin({ email: "", password: "" })).toEqual({
      email: "Enter your NUST email.",
      password: "Enter your password.",
    });
    expect(checkLogin({ email: "abc", password: "x" }).email).toMatch(/full email/);
    expect(checkLogin({ email: "a@seecs.edu.pk", password: "x" })).toEqual({});
  });

  it("verify, forgot and reset check the code, email and repeated password", () => {
    expect(checkVerify({ email: "a@b.pk", code: "12345" }).code).toBeDefined();
    expect(checkVerify({ email: "a@b.pk", code: "123456" })).toEqual({});
    expect(checkForgot({ email: " " }).email).toBeDefined();
    expect(
      checkReset({ email: "a@b.pk", code: "123456", password: "x", confirm: "y" })
        .confirm,
    ).toMatch(/do not match/);
    expect(
      checkReset({ email: "a@b.pk", code: "123456", password: "x", confirm: "x" }),
    ).toEqual({});
  });
});

describe("submit lock (no double submits)", () => {
  it("ignores a second submit while the first is still running", async () => {
    const lock = createSubmitLock();
    let calls = 0;
    let release!: () => void;
    const slow = () =>
      new Promise<void>((r) => {
        calls++;
        release = r;
      });
    const first = lock.run(slow);
    const second = await lock.run(slow);
    expect(second).toBe(false);
    expect(calls).toBe(1);
    release();
    expect(await first).toBe(true);
    expect(lock.locked).toBe(false);
  });

  it("unlocks after a failure so the student can try again", async () => {
    const lock = createSubmitLock();
    await expect(
      lock.run(async () => {
        throw new Error("network");
      }),
    ).rejects.toThrow();
    expect(lock.locked).toBe(false);
    expect(await lock.run(async () => {})).toBe(true);
  });
});
