import { AppHeader } from "@/components/AppHeader";
import { Sheet } from "@/components/stage/Sheet";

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
      <Sheet withTabs>
        <div id="content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
          {children}
        </div>
      </Sheet>
    </>
  );
}
