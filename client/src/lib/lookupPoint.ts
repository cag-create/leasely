import { loadMapScript } from "@/components/Map";
import type { LocationFields } from "@shared/listingAddress";
export async function lookupPoint(fields: LocationFields) {
  await loadMapScript();
  const geo = new google.maps.Geocoder();
  const { results } = await geo.geocode({
    address: [fields.address, fields.city, fields.state, fields.zip, "USA"]
      .filter(Boolean)
      .join(", "),
  });
  const r = results[0];
  if (
    !r ||
    r.partial_match ||
    !r.address_components.some(c => c.types.includes("street_number"))
  )
    return null;
  const zip = r.address_components.find(c =>
    c.types.includes("postal_code")
  )?.short_name;
  if (fields.zip && zip && fields.zip.slice(0, 5) !== zip) return null;
  return {
    lat: r.geometry.location.lat(),
    lng: r.geometry.location.lng(),
    display: r.formatted_address,
    zip,
  };
}
