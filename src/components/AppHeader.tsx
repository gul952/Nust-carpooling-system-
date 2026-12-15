import { Suspense } from "react";
import { Brand } from "@/components/Brand";
import { LogoutButton } from "@/components/LogoutButton";
import { StepSidebar } from "@/components/journey/StepSidebar";
import { Tour } from "@/components/journey/Tour";
import { MotionToggle } from "@/components/stage/MotionToggle";
import { TabBar } from "@/components/TabBar";

/**
 * Signed-in frame: a slim header (logo, the Motion switch and Log out), the six journey steps in a
 * sidebar on the left on tablets and desktops, and a tab bar at the bottom on phones. It also holds
 * the guided tour, which starts by itself the first time a student reaches their dashboard.
 */
export function AppHeader() {
  return (
    <>
      <header className="site-header">
        <Brand href="/dashboard" />
        <div className="ml-auto flex items-center gap-2">
          <span data-tour="motion" className="inline-flex">
            <MotionToggle save />
          </span>
          <LogoutButton />
        </div>
      </header>
      <Suspense fallback={<nav aria-label="Main" className="stepbar" />}>
        <StepSidebar />
      </Suspense>
      <Suspense fallback={null}>
        <TabBar />
      </Suspense>
      <Suspense fallback={null}>
        <Tour />
      </Suspense>
    </>
  );
}
