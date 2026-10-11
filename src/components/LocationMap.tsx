"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import type { LatLng } from "@/lib/geo";

type Props = {
  center: LatLng;
  /** The student's chosen point (a pin or a sector centre). */
  pin: LatLng | null;
  /** Draws a circle of this radius around the pin. Omit for "as far as needed" or "exact". */
  radiusM?: number | null;
  /** Small dots for extra selected sectors. */
  extraPoints?: LatLng[];
  /** When set, tapping the map or dragging the marker picks a point. */
  onPick?: (p: LatLng) => void;
  label: string;
  className?: string;
};

const BRAND = "#1e3a8a";

/**
 * Leaflet map on OpenStreetMap tiles (free, no API key). Leaflet touches `window`, so it is
 * loaded on the client only. The attribution control (OpenStreetMap contributors) is required by
 * the OSM licence and must stay visible.
 */
export function LocationMap({
  center,
  pin,
  radiusM,
  extraPoints = [],
  onPick,
  label,
  className = "",
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const state = useRef<{
    L: typeof Leaflet;
    map: Leaflet.Map;
    marker: Leaflet.Marker | null;
    circle: Leaflet.Circle | null;
    extras: Leaflet.LayerGroup;
  } | null>(null);
  const pick = useRef(onPick);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const mod = await import("leaflet");
      if (cancelled || !box.current) return;
      const L = ((mod as unknown as { default?: typeof Leaflet }).default ??
        mod) as typeof Leaflet;
      const map = L.map(box.current, { zoomControl: true }).setView(
        [center.lat, center.lng],
        13,
      );
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      map.on("click", (e: Leaflet.LeafletMouseEvent) => {
        pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
      state.current = {
        L,
        map,
        marker: null,
        circle: null,
        extras: L.layerGroup().addTo(map),
      };
      setReady(true);
    })();
    return () => {
      cancelled = true;
      state.current?.map.remove();
      state.current = null;
      setReady(false);
    };
    // The map is created once; later changes are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Marker and circle follow the chosen point.
  useEffect(() => {
    const s = state.current;
    if (!ready || !s) return;
    const { L, map } = s;
    s.marker?.remove();
    s.circle?.remove();
    s.marker = null;
    s.circle = null;
    if (!pin) return;

    const icon = L.divIcon({
      className: "",
      html: `<span style="display:block;width:20px;height:20px;border-radius:50%;background:${BRAND};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5)"></span>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });
    const marker = L.marker([pin.lat, pin.lng], {
      icon,
      draggable: !!onPick,
      keyboard: false,
    }).addTo(map);
    marker.on("dragend", () => {
      const p = marker.getLatLng();
      pick.current?.({ lat: p.lat, lng: p.lng });
    });
    s.marker = marker;
    if (radiusM && radiusM > 0) {
      s.circle = L.circle([pin.lat, pin.lng], {
        radius: radiusM,
        color: BRAND,
        weight: 2,
        fillColor: BRAND,
        fillOpacity: 0.12,
      }).addTo(map);
      map.fitBounds(s.circle.getBounds(), { padding: [24, 24], maxZoom: 15 });
    } else {
      map.setView([pin.lat, pin.lng], Math.max(map.getZoom(), 14));
    }
  }, [ready, pin, radiusM, onPick]);

  // Extra selected sectors as small dots.
  useEffect(() => {
    const s = state.current;
    if (!ready || !s) return;
    s.extras.clearLayers();
    for (const p of extraPoints) {
      s.L.circleMarker([p.lat, p.lng], {
        radius: 7,
        color: BRAND,
        weight: 2,
        fillColor: "#f59e0b",
        fillOpacity: 0.9,
      }).addTo(s.extras);
    }
  }, [ready, extraPoints]);

  return (
    <div
      ref={box}
      role="application"
      aria-label={label}
      className={`border-border bg-border/40 z-0 h-72 w-full overflow-hidden rounded-md border ${className}`}
    />
  );
}
