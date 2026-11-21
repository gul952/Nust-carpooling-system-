import { Suspense, type ReactNode } from "react";
import { SheetBar } from "./SheetBar";

/**
 * The white page panel that floats over the map. Its top strip names the stop on the journey and
 * has a "View map" button that hides the panel so the campus map can be seen on its own.
 */
export function Sheet({
  children,
  withTabs = false,
}: {
  children: ReactNode;
  /** Leave room for the bottom tab bar on phones. */
  withTabs?: boolean;
}) {
  return (
    <div className={withTabs ? "sheet with-tabs" : "sheet"}>
      <Suspense
        fallback={
          <div className="sheet-bar">
            <span className="sheet-tag">NUST Carpool</span>
          </div>
        }
      >
        <SheetBar />
      </Suspense>
      {children}
      <footer className="sheet-footer">
        NUST Carpool · For NUST students only · Names, emails and fares stay private until
        both of you accept.
      </footer>
    </div>
  );
}
