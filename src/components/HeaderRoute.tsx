"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { STOPS, stopForPath } from "@/components/stage/route";

/**
 * The signed-in menu: the six stops of the journey as a progress route, the same stops the car
 * visits on the map. The stop you are on is highlighted and the ones before it are marked as done.
 */
export function HeaderRoute() {
  const current = stopForPath(usePathname());
  return (
    <nav aria-label="Main" className="route">
      {STOPS.map((s, i) => {
        const visited = current !== null && i <= current;
        return (
          <Fragment key={s.key}>
            {i > 0 && (
              <div
                className="route-line"
                aria-hidden
                data-visited={current !== null && i <= current ? "1" : undefined}
              />
            )}
            <Link
              href={s.href}
              className="route-stop"
              data-visited={visited ? "1" : undefined}
              aria-current={current === i ? "page" : undefined}
            >
              <i aria-hidden>{i + 1}</i>
              <span>{s.label}</span>
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}
