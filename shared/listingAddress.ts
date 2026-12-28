export type LocationFields = {
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
};
export function addressFields(input: LocationFields) {
  let address = input.address?.trim() || "",
    city = input.city?.trim() || "",
    state = input.state?.trim().toUpperCase() || "",
    zip = input.zip?.trim() || "";
  const full = address.match(
    /^(.+?)(?:,\s*|\s+)([a-z]{2})\s+(\d{5}(?:-\d{4})?)(?:,?\s+USA)?$/i
  );
  if (full) {
    const streetCity = full[1].trim();
    const parts = streetCity.match(
      /^(.+?(?:,|\b(?:dr(?:ive)?|street|st|avenue|ave|rd|road|ln|lane|ct|court|blvd|boulevard|circle|cir|trail|trl|way|pl|place|ter|terrace|pkwy|parkway|highway|hwy|loop)\.?[,]?))\s+(.+)$/i
    );
    if (parts) {
      address = parts[1].replace(/,$/, "");
      city = parts[2].trim();
      state = full[2].toUpperCase();
      zip = full[3];
    } else if (
      city &&
      streetCity.toLowerCase().endsWith(" " + city.toLowerCase())
    ) {
      address = streetCity.slice(0, -city.length).replace(/[, ]+$/, "");
      state = full[2].toUpperCase();
      zip = full[3];
    }
  }
  return { address, city, state, zip };
}
export const addressKey = (input: LocationFields) =>
  JSON.stringify(addressFields(input)).toLowerCase();
