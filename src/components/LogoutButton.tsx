"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { postJson } from "@/lib/api-client";

/** Log out, styled to sit on the dark header. */
export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="onDark"
      className="min-h-9 px-3 text-xs"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await postJson("/api/auth/logout");
        router.push("/");
        router.refresh();
      }}
    >
      Log out
    </Button>
  );
}
