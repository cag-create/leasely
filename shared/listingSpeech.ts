export const labels = {
  title: "Listing title",
  propertyType: "Property type",
  address: "Street address",
  city: "City",
  state: "State",
  zip: "Zip code",
  neighborhood: "Neighborhood",
  monthlyRent: "Monthly rent",
  securityDeposit: "Security deposit",
  bedrooms: "Bedrooms",
  bathrooms: "Bathrooms",
  squareFeet: "Square feet",
  petFriendly: "Pet friendly",
  parkingAvailable: "Parking",
  washerDryer: "Washer and dryer",
  airConditioning: "Air conditioning",
  dishwasher: "Dishwasher",
  description: "Description",
  contactName: "Contact name",
  contactEmail: "Contact email",
  contactPhone: "Contact phone",
};
export type Key = keyof typeof labels;
const aliases: Record<string, Key> = {
  title: "title",
  address: "address",
  zip: "zip",
  rent: "monthlyRent",
  deposit: "securityDeposit",
  beds: "bedrooms",
  baths: "bathrooms",
  email: "contactEmail",
  phone: "contactPhone",
  "square footage": "squareFeet",
};
for (const k of Object.keys(labels) as Key[])
  aliases[labels[k].toLowerCase()] = k;
const nums =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " "
  );
export function numberText(text: string) {
  const s = text
    .toLowerCase()
    .replace(/[$,]/g, "")
    .replace(/\s+(dollars?|per month|a month)$/g, "")
    .replace(/ and a half$/, ".5")
    .trim();
  if (/^\d+(\.\d+)?$/.test(s)) return s;
  let group = 0,
    total = 0;
  for (const word of s.replace(/-/g, " ").split(/\s+/)) {
    const n = nums.indexOf(word),
      t = "zero ten twenty thirty forty fifty sixty seventy eighty ninety"
        .split(" ")
        .indexOf(word);
    if (n >= 0) group += n;
    else if (t >= 2) group += t * 10;
    else if (word === "hundred" && group) group *= 100;
    else if (word === "thousand" && group && !total) {
      total = group * 1000;
      group = 0;
    } else if (word === "and" && (group || total)) continue;
    else return "";
  }
  return String(group + total);
}
function parse(key: Key, raw: string): string | number | boolean | undefined {
  const v = raw
      .trim()
      .replace(/^[,:; ]+|[.,; ]+$/g, "")
      .trim(),
    s = v.toLowerCase();
  if (!v) return;
  if (key === "propertyType")
    return new Map(
      Object.entries({
        house: "house",
        apartment: "apartment",
        condo: "condo",
        studio: "studio",
        townhouse: "townhouse",
        "room rental": "room",
        room: "room",
        "co living": "co_living",
        "co-living": "co_living",
        other: "other",
      })
    ).get(s);
  if (key === "state") {
    const state =
      (
        {
          "north carolina": "NC",
          "south carolina": "SC",
          tennessee: "TN",
          georgia: "GA",
          florida: "FL",
          virginia: "VA",
        } as Record<string, string>
      )[s] || v.replace(/[. ]/g, "").toUpperCase();
    return typeof state === "string" && /^[A-Z]{2}$/.test(state)
      ? state
      : undefined;
  }
  if (key === "zip") return /^\d{5}(-\d{4})?$/.test(v) ? v : undefined;
  if (
    [
      "monthlyRent",
      "securityDeposit",
      "squareFeet",
      "bedrooms",
      "bathrooms",
    ].includes(key)
  ) {
    const n = numberText(v);
    if (!n || Number(n) > 99999999) return;
    if (key === "bedrooms")
      return /^([1-4])$/.test(n)
        ? n
        : Number(n) >= 5 && Number.isInteger(+n)
          ? "5+"
          : undefined;
    if (key === "bathrooms")
      return ["1", "1.5", "2", "2.5", "3", "3.5"].includes(n)
        ? n
        : +n >= 4
          ? "4+"
          : undefined;
    return Number.isInteger(+n) && (+n > 0 || key === "securityDeposit")
      ? Number(n)
      : undefined;
  }
  if (
    [
      "petFriendly",
      "parkingAvailable",
      "washerDryer",
      "airConditioning",
      "dishwasher",
    ].includes(key)
  )
    return /^(yes|included|true|allowed)$/.test(s)
      ? true
      : /^(no|false|not included|not allowed)$/.test(s)
        ? false
        : undefined;
  if (key === "contactEmail") {
    const email = s
      .replace(/ at /g, "@")
      .replace(/ dot /g, ".")
      .replace(/\s/g, "");
    return /^[^@]+@[^@]+\.[^@]+$/.test(email) ? email : undefined;
  }
  if (key === "contactPhone" && !/^\+?[\d() .-]{7,24}$/.test(v)) return;
  return v;
}
export function listingSpeech(text: string, mode: Key | "auto") {
  const values: Partial<Record<Key, string | number | boolean>> = {};
  const skipped = new Set<Key>();
  function put(key: Key, v: string) {
    const value = parse(key, v);
    if (value === undefined || key in values || skipped.has(key)) {
      delete values[key];
      skipped.add(key);
    } else values[key] = value;
  }
  if (mode !== "auto") put(mode, text);
  else {
    const re = new RegExp(
      "\\b(" +
        Object.keys(aliases)
          .sort((a, b) => b.length - a.length)
          .join("|") +
        ")\\b(?:\\s+is\\b)?",
      "gi"
    );
    const matches = Array.from(text.matchAll(re));
    matches.forEach((m, i) =>
      put(
        aliases[m[1].toLowerCase()],
        text.slice(m.index! + m[0].length, matches[i + 1]?.index)
      )
    );
  }
  return { values, skipped: Array.from(skipped) };
}
