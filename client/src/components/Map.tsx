import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
type Pin = { lat: number; lng: number; label: string; id?: number };
export function MapView({
  pins,
  className,
  onPick,
  zoom = 15,
}: {
  pins: Pin[];
  className?: string;
  onPick?: (id: number) => void;
  zoom?: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const [failed, setFailed] = useState(false);
  const source = JSON.stringify(pins);
  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, { scrollWheelZoom: false }).setView(
      [38, -96],
      4
    );
    const tiles = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }
    );
    tiles.on("tileerror", () => setFailed(true));
    tiles.on("tileload", () => setFailed(false));
    tiles.addTo(map);
    const bounds = L.latLngBounds([]);
    for (const p of JSON.parse(source) as Pin[]) {
      const pos = L.latLng(p.lat, p.lng);
      bounds.extend(pos);
      const tag = document.createElement("span");
      tag.textContent = p.label;
      tag.style.cssText =
        "display:block;width:fit-content;min-width:76px;text-align:center;white-space:nowrap;background:#1b2b5e;color:white;padding:6px 9px;border:2px solid white;border-radius:18px;font-weight:700;box-shadow:0 2px 7px #0003";
      const marker = L.marker(pos, {
        icon: L.divIcon({
          html: tag,
          className: "keycove-pin",
          iconSize: [76, 32],
          iconAnchor: [38, 16],
        }),
        title: p.label,
      }).addTo(map);
      if (p.id != null)
        marker.on("click", () => {
          pick.current?.(p.id!);
          map.panTo(pos);
        });
    }
    if (bounds.isValid())
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: zoom });
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      map.remove();
    };
  }, [source, zoom]);
  return (
    <div className={"relative isolate z-0 " + (className ?? "h-64")}>
      <div
        className="w-full h-full"
        ref={container}
        aria-label="Property map"
      />
      {failed && (
        <p className="absolute top-1 right-1 bg-white p-2 text-xs z-[1000]">
          Map tiles unavailable. Try the list view.
        </p>
      )}
    </div>
  );
}
