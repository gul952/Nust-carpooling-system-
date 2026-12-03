"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AMBIENT_ROUTES,
  MAP_H,
  MAP_W,
  ROUTE_PATH,
  STOPS,
  pointAt,
  stopDistance,
  stopForPath,
} from "./route";
import { setStage, useStage } from "./state";

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/**
 * The campus map behind every page. It stays mounted while students move between pages, so the
 * big map file loads once. While a page is showing the map is only a blurred backdrop; changing
 * page clears the blur, drives the car to the new stop, and then the page grows back over it.
 * "View map" on a page hides the page so the map can be seen on its own. With Motion off there is
 * no map at all: nothing is drawn and the big map file is never requested.
 */
export function MapStage() {
  const pathname = usePathname();
  const router = useRouter();
  const stage = useStage();
  const active = stopForPath(pathname);
  const motionOn = stage.motion === "on";

  // Performance: the map is decoration behind a blurred sheet, so it must never compete with the page
  // itself. It is mounted only once the browser has finished loading and is idle (or after 2 s at
  // the latest). The page's text, forms and buttons are then interactive before the 1 MB map is
  // fetched, decoded and animated. See docs/PERFORMANCE.md.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!motionOn || armed) return;
    let cancelled = false;
    let idleId: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      const run = () => !cancelled && setArmed(true);
      if ("requestIdleCallback" in window)
        idleId = window.requestIdleCallback(run, { timeout: 2000 });
      else timer = setTimeout(run, 300);
    };
    if (document.readyState === "complete") arm();
    else window.addEventListener("load", arm, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("load", arm);
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timer) clearTimeout(timer);
    };
  }, [motionOn, armed]);

  const root = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const car = useRef<SVGGElement>(null);
  const here = useRef<{ stop: number | null; d: number }>({ stop: null, d: 0 });
  const frame = useRef(0);
  const skip = useRef(false);

  // Size the world for this screen and keep a point of the map in the middle of the screen.
  useEffect(() => {
    if (!motionOn || !armed) {
      here.current.stop = null; // when the map comes back it starts from the current page
      return;
    }
    const el = root.current;
    const w = world.current;
    const c = car.current;
    if (!el || !w || !c) return;

    let zoom = 1;
    const measure = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const wanted = vw < 768 ? 1 : vw < 1280 ? 1.15 : 1.35;
      zoom = Math.max(wanted, vw / MAP_W, vh / MAP_H);
      el.style.setProperty("--z", String(zoom));
      return { vw, vh };
    };
    const camera = (x: number, y: number) => {
      const { vw, vh } = measure();
      const hx = vw / (2 * zoom);
      const hy = vh / (2 * zoom);
      const cx = Math.max(hx, Math.min(MAP_W - hx, x));
      const cy = Math.max(hy, Math.min(MAP_H - hy, y));
      w.style.transform = `translate3d(${vw / 2 - cx * zoom}px, ${vh / 2 - cy * zoom}px, 0)`;
    };
    const place = (d: number, dir: 1 | -1) => {
      const p = pointAt(d);
      c.setAttribute(
        "transform",
        `translate(${p.x} ${p.y}) rotate(${dir === 1 ? p.angle : p.angle + 180})`,
      );
      camera(p.x, p.y);
    };

    const stop = stopForPath(pathname);
    const cur = here.current;

    // Resize: keep the car where it is.
    const onResize = () => place(cur.d, 1);
    window.addEventListener("resize", onResize);

    const cleanup = () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame.current);
    };
    if (stop === null) return cleanup; // admin and error pages: nothing to move

    const target = stopDistance(stop);
    const reveal = () => {
      el.dataset.ready = "1";
    };

    if (cur.stop === null) {
      // First page of the visit: put the car at its stop. With Motion on, the camera glides in.
      cur.stop = stop;
      cur.d = target;
      place(target, 1);
      reveal();
      const p = pointAt(target);
      const t0 = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / 1600);
        const e = ease(t);
        camera(MAP_W / 2 + (p.x - MAP_W / 2) * e, MAP_H / 2 + (p.y - MAP_H / 2) * e);
        if (t < 1) frame.current = requestAnimationFrame(step);
      };
      camera(MAP_W / 2, MAP_H / 2);
      frame.current = requestAnimationFrame(step);
      return cleanup;
    }

    if (Math.abs(cur.d - target) < 1) {
      cur.stop = stop;
      place(cur.d, 1);
      return cleanup;
    }

    // Drive from where the car is to the new stop.
    const from = cur.d;
    const dir: 1 | -1 = target >= from ? 1 : -1;
    const dur = Math.min(1800, Math.max(900, 600 + Math.abs(target - from) * 0.4));
    const t0 = performance.now();
    skip.current = false;
    setStage({ travel: true });
    const step = (now: number) => {
      const t = skip.current ? 1 : Math.min(1, (now - t0) / dur);
      cur.d = from + (target - from) * ease(t);
      place(cur.d, dir);
      if (t < 1) {
        frame.current = requestAnimationFrame(step);
      } else {
        cur.stop = stop;
        cur.d = target;
        setStage({ travel: false });
      }
    };
    frame.current = requestAnimationFrame(step);
    return () => {
      cleanup();
      setStage({ travel: false });
    };
  }, [pathname, motionOn, armed]);

  // Escape brings the page back from the map-only view.
  useEffect(() => {
    if (!stage.peek) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setStage({ peek: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage.peek]);

  const goTo = (href: string) => {
    setStage({ peek: false });
    router.push(href);
  };

  if (!motionOn || !armed) return null;

  return (
    <>
      <div
        ref={root}
        className="stage"
        data-ready="0"
        aria-hidden={!stage.peek}
        inert={!stage.peek}
      >
        <div ref={world} className="stage-world">
          {/* eslint-disable-next-line @next/next/no-img-element -- an SVG map: next/image adds nothing */}
          <img
            src="/nust-map.svg"
            alt=""
            draggable={false}
            width={MAP_W}
            height={MAP_H}
            loading="lazy"
            decoding="async"
            fetchPriority="low"
          />
          <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} focusable="false">
            <path
              d={ROUTE_PATH}
              fill="none"
              stroke="#fff"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity=".8"
            />
            <path
              d={ROUTE_PATH}
              fill="none"
              stroke="#d9a93a"
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="18 16"
            />

            {AMBIENT_ROUTES.map((r) => (
              <g key={r.path}>
                <rect
                  x="-14"
                  y="-7"
                  width="28"
                  height="14"
                  rx="4"
                  fill={r.color}
                  stroke="#fff"
                  strokeWidth="2"
                />
                <rect
                  x="1"
                  y="-5"
                  width="8"
                  height="10"
                  rx="2"
                  fill="#0a2a44"
                  opacity=".6"
                />
                <animateMotion
                  dur={`${r.dur}s`}
                  begin={`-${r.begin}s`}
                  repeatCount="indefinite"
                  rotate="auto"
                  path={r.path}
                />
              </g>
            ))}

            {STOPS.map((s, i) => {
              const on = active === i;
              const w = s.label.length * 9.5 + 22;
              return (
                <g
                  key={s.key}
                  transform={`translate(${s.x} ${s.y})`}
                  className="stage-marker"
                  role="link"
                  tabIndex={stage.peek ? 0 : -1}
                  aria-label={`Go to ${s.label}`}
                  onClick={() => goTo(s.href)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      goTo(s.href);
                    }
                  }}
                >
                  {on && <circle className="stage-pulse" r="16" fill="#d9a93a" />}
                  <circle
                    className="stage-marker-dot"
                    r="17"
                    fill={on ? "#a23a2c" : "#0e3b5f"}
                    stroke="#fff"
                    strokeWidth="4"
                  />
                  <text
                    y="6"
                    textAnchor="middle"
                    fill="#fff"
                    fontSize="17"
                    fontWeight="700"
                    fontFamily="Arial, Helvetica, sans-serif"
                  >
                    {i + 1}
                  </text>
                  <rect x={-w / 2} y="25" width={w} height="23" rx="3" fill="#0a2a44" />
                  <text
                    y="42"
                    textAnchor="middle"
                    fill="#fff"
                    fontSize="15"
                    fontWeight="700"
                    fontFamily="Arial, Helvetica, sans-serif"
                  >
                    {s.label}
                  </text>
                </g>
              );
            })}

            <g ref={car}>
              <ellipse rx="17" ry="9" cy="4" fill="#000" opacity=".25" />
              <rect
                x="-15"
                y="-8"
                width="30"
                height="16"
                rx="5"
                fill="#d9a93a"
                stroke="#0a2a44"
                strokeWidth="2.5"
              />
              <rect x="1" y="-6" width="9" height="12" rx="2" fill="#0a2a44" />
              <rect x="-13" y="-6" width="3" height="3" fill="#fff" />
              <rect x="-13" y="3" width="3" height="3" fill="#fff" />
            </g>
          </svg>
        </div>
      </div>

      <button
        type="button"
        className="stage-fab stage-fab-peek"
        onClick={() => setStage({ peek: false })}
      >
        Back to the page
      </button>
      <button
        type="button"
        className="stage-fab stage-fab-skip"
        onClick={() => {
          skip.current = true;
        }}
      >
        Skip animation
      </button>
    </>
  );
}
