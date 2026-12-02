import { Suspense } from "react";
import { AppHeader } from "@/components/AppHeader";
import { MotionApply } from "@/components/stage/MotionApply";
import { Sheet } from "@/components/stage/Sheet";
import { getCurrentStudent } from "@/lib/auth/session-cookie";

/** Applies the animation choice saved on the student's account (the session read is cached per request). */
async function MotionSync() {
  const student = await getCurrentStudent();
  return student ? <MotionApply saved={student.motionOn} /> : null;
}

// Signed-in area. Each page checks the session itself (behind Suspense); the header is static.
// The skip link lets keyboard and screen-reader users jump past the menu.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#content"
        className="bg-surface text-brand sr-only rounded-md px-4 py-2 font-semibold focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
      >
        Skip to content
      </a>
      <AppHeader />
      <Suspense fallback={null}>
        <MotionSync />
      </Suspense>
      <Sheet withTabs>
        <div id="content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
          {children}
        </div>
      </Sheet>
    </>
  );
}
