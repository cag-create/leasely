import { listingSpeech, numberText } from "./listingSpeech";
import { structures } from "./buyers";
export const voiceFields = {
  buyer: {
    name: "Full name",
    address: "Mailing address",
    email: "Email",
    phone: "Phone",
    down: "Down payment",
    monthly: "Monthly budget",
    income: "Monthly income",
    proposal: "Proposal",
  },
  offer: { title: "Property address", kind: "Purchase type", terms: "Terms" },
  personal: {
    applicantName: "Full name",
    applicantEmail: "Email",
    applicantPhone: "Phone",
    leaseLength: "Lease length",
  },
  residence: {
    currentAddress: "Current address",
    currentLandlordName: "Landlord name",
    currentLandlordPhone: "Landlord phone",
    currentRent: "Current rent",
    reasonForLeaving: "Reason for leaving",
  },
  job: {
    employerName: "Employer",
    employerPhone: "Employer phone",
    occupation: "Occupation",
    monthlyIncome: "Monthly income",
  },
  other: {
    vehicleInfo: "Vehicle",
    emergencyContactName: "Emergency contact",
    emergencyContactRelation: "Relationship",
    emergencyContactPhone: "Emergency phone",
  },
  message: { body: "Message" },
};
export type Scope = keyof typeof voiceFields;
const examples: Record<Scope, string> = {
  buyer:
    "Full name Alex Lee, down payment ten thousand, monthly budget fifteen hundred, monthly income four thousand.",
  offer:
    "Property address 116 Lennox Drive, purchase type wrap financing, terms thirty years.",
  personal:
    "Full name Alex Lee, email alex at example dot com, lease length twelve months.",
  residence: "Current address 100 Main Street, current rent twelve hundred.",
  job: "Employer City Clinic, occupation nurse, monthly income five thousand.",
  other:
    "Vehicle silver sedan, emergency contact Alex Lee, relationship sibling.",
  message: "",
};
export const exampleFor = (scope: Scope) => examples[scope];
function parse(k: string, raw: string) {
  const v = raw
    .trim()
    .replace(/^[,:; ]+|[.,; ]+$/g, "")
    .trim();
  if (!v) return;
  if (k === "body") return raw.trim().length <= 2000 ? raw.trim() : undefined;
  if (k === "kind")
    return structures.find(s => s.toLowerCase() === v.toLowerCase());
  if (/email$/i.test(k))
    return listingSpeech(v, "contactEmail").values.contactEmail?.toString();
  if (/phone$/i.test(k))
    return listingSpeech(v, "contactPhone").values.contactPhone?.toString();
  if (
    ["monthly", "down", "income", "monthlyIncome", "currentRent"].includes(k)
  ) {
    const n = numberText(v);
    return /^\d{1,11}(\.\d{1,2})?$/.test(n) ? n : undefined;
  }
  const limit: Record<string, number> = {
    title: 180,
    terms: 3000,
    proposal: 2000,
    name: 160,
    address: 300,
    leaseLength: 80,
  };
  return v.length <= (limit[k] ?? 500) ? v : undefined;
}
export function applicationSpeech(
  scope: Scope,
  text: string,
  mode: string = "auto"
) {
  const fields: Record<string, string> = voiceFields[scope];
  const values: Record<string, string> = {},
    skipped = new Set<string>();
  function put(k: string, raw: string) {
    if (!Object.hasOwn(fields, k)) return;
    const v = parse(k, raw);
    if (!v || Object.hasOwn(values, k) || skipped.has(k)) {
      delete values[k];
      skipped.add(k);
    } else values[k] = v;
  }
  if (mode !== "auto") put(mode, text);
  else if (scope === "message") put("body", text);
  else {
    const aliases = new Map<string, string>();
    for (const [key, label] of Object.entries(fields))
      aliases.set(label.toLowerCase(), key);
    if (scope === "buyer" || scope === "personal") {
      aliases.set("name", scope === "buyer" ? "name" : "applicantName");
      aliases.set(
        "email address",
        scope === "buyer" ? "email" : "applicantEmail"
      );
      aliases.set(
        "phone number",
        scope === "buyer" ? "phone" : "applicantPhone"
      );
    }
    if (scope === "buyer") {
      aliases.set("address", "address");
      aliases.set("budget", "monthly");
      aliases.set("income", "income");
      aliases.set("current address", "address");
    }
    if (scope === "offer") aliases.set("address", "title");
    const pattern = new RegExp(
      "\\b(" +
        Array.from(aliases.keys())
          .sort((a, b) => b.length - a.length)
          .join("|") +
        ")\\b(?:\\s+is\\b)?",
      "gi"
    );
    const hits = Array.from(text.matchAll(pattern));
    hits.forEach((hit, i) =>
      put(
        aliases.get(hit[1].toLowerCase())!,
        text.slice(hit.index! + hit[0].length, hits[i + 1]?.index)
      )
    );
  }
  return { values, skipped: Array.from(skipped) };
}
