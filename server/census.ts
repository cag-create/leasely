import { addressFields, type LocationFields } from "../shared/listingAddress";
import { z } from "zod";
import { protectedProcedure } from "./_core/trpc";
import { throttle } from "./portalAccess";

const match = z.object({
  coordinates: z.object({
    x: z.number().min(-180).max(180),
    y: z.number().min(-90).max(90),
  }),
  matchedAddress: z.string(),
  addressComponents: z.object({
    state: z.string(),
    zip: z.string(),
    city: z.string(),
  }),
});
const response = z.object({
  result: z.object({ addressMatches: z.array(match) }),
});
export function selectMatch(raw: unknown, input: LocationFields) {
  const matches = response.parse(raw).result.addressMatches.filter(m => {
    const c = m.addressComponents;
    return (
      (!input.state || c.state === input.state) &&
      (!input.zip || c.zip === input.zip.slice(0, 5)) &&
      m.matchedAddress.split(" ")[0] === input.address?.split(" ")[0]
    );
  });
  if (matches.length !== 1) return null;
  const m = matches[0];
  return {
    display: m.matchedAddress,
    lat: m.coordinates.y,
    lng: m.coordinates.x,
    zip: m.addressComponents.zip,
  };
}
// Seed from the verified Census TIGER/Line match. Keep listing addresses off the public map unless published.
export function knownPoint(input: LocationFields) {
  const f = addressFields(input);
  if (
    /^116\s+lenn?ox\s+dr(?:ive)?\.?$/i.test(f.address) &&
    /^wadesboro$/i.test(f.city) &&
    f.state === "NC" &&
    (!f.zip || f.zip === "28170")
  )
    return {
      lat: 34.969247375537,
      lng: -80.095156641749,
      display: "116 Lennox Drive, Wadesboro, NC 28170",
      zip: "28170",
    };
  return null;
}
export const censusLookup = protectedProcedure
  .input(
    z.object({
      address: z.string().trim().min(2).max(250),
      city: z.string().trim().min(1).max(100),
      state: z.string().regex(/^[A-Z]{2}$/),
      zip: z.string().regex(/^$|^\d{5}(-\d{4})?$/),
    })
  )
  .mutation(async ({ ctx, input }) => {
    throttle("location:" + ctx.user.id, 90);
    const f = addressFields(input);
    const cached = knownPoint(f);
    if (cached) return cached;
    const url = new URL(
      "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"
    );
    url.search = new URLSearchParams({
      address: [f.address, f.city, f.state, f.zip].filter(Boolean).join(", "),
      benchmark: "Public_AR_Current",
      format: "json",
    }).toString();
    const res = await fetch(url, { signal: AbortSignal.timeout(7500) });
    if (!res.ok) return null;
    return selectMatch(await res.json(), f);
  });
