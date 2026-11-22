import { Suspense, type ReactNode } from "react";
import { SheetBar } from "./SheetBar";

/**
 * The white page window that sits over the map. It covers nearly the whole screen, so the page is
 * what you see and the map is only a blurred backdrop around it. Its top strip names the stop on
 * the journey and has a "View map" button that hides the window so the map can be seen on its own.
 * With animations off the map is not drawn at all and this is just the page.
 */
export function Sheet({
  children,
  withTabs = false,
  compact = false,
}: {
  children: ReactNode;
  /** Leave room for the bottom tab bar on phones. */
  withTabs?: boolean;
  /** A small centred window for forms, without the journey strip. */
  compact?: boolean;
}) {
  const className = ["sheet", withTabs && "with-tabs", compact && "sheet-compact"]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={className}>
      {!compact && (
        <Suspense
          fallback={
            <section className="sheet-bar" aria-label="Map">
              <span className="sheet-tag">NUST Carpool</span>
            </section>
          }
        >
          <SheetBar />
        </Suspense>
      )}
      {children}
    </div>
  );
}
