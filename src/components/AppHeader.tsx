import { Suspense } from "react";
import { Brand } from "@/components/Brand";
import { HeaderRoute } from "@/components/HeaderRoute";
import { LogoutButton } from "@/components/LogoutButton";
import { MotionToggle } from "@/components/stage/MotionToggle";
import { TabBar } from "@/components/TabBar";

/**
 * Signed-in header: logo, the six-stop route (on larger screens), the Motion switch and Log out.
 * On phones the route is replaced by a tab bar at the bottom of the screen.
 */
export function AppHeader() {
  return (
    <>
      <header className="site-header">
        <Brand href="/dashboard" />
        <div className="hidden min-w-0 flex-1 md:block">
          <Suspense fallback={<div className="route" />}>
            <HeaderRoute />
          </Suspense>
        </div>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <MotionToggle save />
          <LogoutButton />
        </div>
      </header>
      <Suspense fallback={null}>
        <TabBar />
      </Suspense>
    </>
  );
}
