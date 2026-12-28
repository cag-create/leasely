import { useState } from "react";
import { Button } from "@/components/ui/button";
export function ManualPoint({
  onUse,
}: {
  onUse: (lat: number, lng: number) => void;
}) {
  const [value, change] = useState("");
  const [lat, lng, ...rest] = value
    .split(",")
    .map(v => (v.trim() ? Number(v) : NaN));
  return (
    <details className="text-sm text-gray-700">
      <summary className="cursor-pointer underline">
        Enter map coordinates manually
      </summary>
      <label className="block my-2">
        Latitude, longitude
        <input
          type="text"
          className="border block rounded-lg w-full mt-2 p-2"
          value={value}
          onChange={e => change(e.target.value)}
          placeholder="Paste latitude, longitude"
        />
      </label>
      <Button
        type="button"
        variant="outline"
        disabled={
          !!rest.length ||
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          Math.abs(lat) > 90 ||
          Math.abs(lng) > 180
        }
        onClick={() => onUse(lat, lng)}
      >
        Use coordinates
      </Button>
    </details>
  );
}
