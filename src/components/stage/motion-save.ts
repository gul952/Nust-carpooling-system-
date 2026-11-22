/**
 * Saves the animation choice on the student's account, so it follows them to every browser and
 * phone. It is a quiet extra: the choice already works on this device, so a failure changes nothing
 * the student can see.
 */
export function saveMotion(motion: "on" | "off"): void {
  void fetch("/api/profile/motion", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ motion }),
    // So that moving on to another page straight away does not cancel the save.
    keepalive: true,
  }).catch(() => undefined);
}
