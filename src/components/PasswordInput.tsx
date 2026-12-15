"use client";

import { type ComponentProps, useState } from "react";
import { Button, Input } from "@/components/ui";

/**
 * A password box with its own Show / Hide button.
 *
 * Every password field uses this, so the button is always there: before typing, after a
 * validation error and after the field loses focus. (Edge's built-in eye icon disappears once the
 * field has lost focus, which is why it seemed to come and go; globals.css hides it so there is
 * only one control.)
 */
export function PasswordInput({
  id,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { id: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex gap-2">
      <Input id={id} type={shown ? "text" : "password"} {...props} />
      <Button
        type="button"
        variant="secondary"
        className="w-20 shrink-0"
        aria-pressed={shown}
        aria-controls={id}
        onClick={() => setShown((s) => !s)}
      >
        {shown ? "Hide" : "Show"}
      </Button>
    </div>
  );
}
