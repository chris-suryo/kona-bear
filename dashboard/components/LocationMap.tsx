"use client";

import { useEffect, useRef } from "react";
import type { LocationRow } from "@/lib/types";

// Leaflet + OSM tiles (borrowed, not built). Client-only: Leaflet touches
// window at import time, so the import lives inside useEffect.
export default function LocationMap({
  last,
  breadcrumbs,
}: {
  last: LocationRow;
  breadcrumbs: LocationRow[];
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !ref.current) return;
      map = L.map(ref.current, { zoomControl: false, attributionControl: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);

      const pts = breadcrumbs
        .slice()
        .sort((a, b) => a.ts.localeCompare(b.ts))
        .map((b) => [b.lat, b.lon] as [number, number]);

      if (pts.length > 1) {
        L.polyline(pts, { color: "#2a78d6", weight: 3, opacity: 0.7 }).addTo(map);
      }
      const marker = L.circleMarker([last.lat, last.lon], {
        radius: 9,
        color: "#fcfcfb",
        weight: 2,
        fillColor: "#2a78d6",
        fillOpacity: 1,
      }).addTo(map);
      marker.bindPopup(
        `last seen ${new Date(last.ts).toLocaleTimeString()} (${last.source})`,
      );

      const all = pts.length > 0 ? pts.concat([[last.lat, last.lon]]) : [[last.lat, last.lon] as [number, number]];
      map.fitBounds(L.latLngBounds(all).pad(0.3));
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [last, breadcrumbs]);

  return <div ref={ref} className="leaflet-container" />;
}
