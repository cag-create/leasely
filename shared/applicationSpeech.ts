import { listingSpeech, numberText } from "./listingSpeech";
import { structures } from "./buyers";
const partyFields = {
  landlord_name: "Landlord name",
  tenant_name: "Tenant name",
  tenant_email: "Tenant email",
  property_address: "Street address",
  property_city: "City",
  property_zip: "Zip code",
  lease_start_date: "Start date",
  lease_end_date: "End date",
  monthly_rent: "Monthly rent",
  security_deposit: "Security deposit",
  rent_due_day: "Due day",
  late_fee: "Late fee",
};
const issueFields = {
  title: "Title",
  description: "Description",
  priority: "Priority",
  category: "Category",
};
export const voiceFields = {
  tenant: {
    firstName: "First name",
    lastName: "Last name",
    email: "Email",
    phone: "Phone",
    moveInDate: "Move in date",
    monthlyRent: "Monthly rent",
    securityDeposit: "Security deposit",
    notes: "Notes",
  },
  property: {
    address: "Street address",
    city: "City",
    state: "State",
    zip: "Zip code",
    purchasePrice: "Purchase price",
    currentValue: "Current value",
    notes: "Notes",
  },
  leaseRecord: {
    leaseType: "Lease type",
    startDate: "Start date",
    endDate: "End date",
    monthlyRent: "Monthly rent",
    securityDeposit: "Security deposit",
  },
  lease: {
    ...partyFields,
    early_termination_fee: "Early termination fee",
    early_termination_notice_days: "Notice required",
    pets_allowed: "Pets allowed",
    landlord_address: "Landlord address",
    landlord_phone: "Landlord phone",
    utilities: "Utilities",
    parking: "Parking",
    occupants: "Occupants",
  },
  upload: { ...partyFields, state: "State" },
  work: {
    ...issueFields,
    propertyAddress: "Property address",
    tenantName: "Tenant name",
    tenantEmail: "Tenant email",
    tenantPhone: "Tenant phone",
  },
  repair: issueFields,
  hoa: {
    hoaName: "Association name",
    managementCompany: "Management company",
    contactName: "Contact name",
    contactEmail: "Contact email",
    contactPhone: "Contact phone",
    dues: "Dues",
    nextDueDate: "Due date",
    notes: "Notes",
    rulesText: "Rules",
  },
  site: {
    name: "Association name",
    description: "Welcome message",
    email: "Contact email",
    phone: "Contact phone",
    instructions: "Dues instructions",
  },
  accounting: { amount: "Amount", date: "Date", description: "Description" },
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
  tenant:
    "First name Jordan, last name Reed, email jordan at example dot com, monthly rent sixteen hundred.",
  property:
    "Street address 100 Main Street, city Memphis, state Tennessee, zip code 38111.",
  leaseRecord:
    "Start date January 1 2027, end date December 31 2027, rent sixteen hundred, deposit two thousand.",
  lease:
    "Tenant name Jordan Reed, start date January 1 2027, rent sixteen hundred, deposit two thousand.",
  upload:
    "Tenant name Jordan Reed, tenant email jordan at example dot com, rent sixteen hundred.",
  work: "Title Kitchen leak, category plumbing, priority high, description water under the sink.",
  repair: "Title Broken heater, category HVAC, priority high.",
  hoa: "Association name Oak Park, dues two hundred, due date January 15 2027.",
  site: "Association name Oak Park, welcome message Welcome to our community.",
  accounting:
    "Amount eighty, date January 4 2027, description gutter cleaning.",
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
  if (/date$/i.test(k)) {
    const date = v
      .toLowerCase()
      .replace(/(\d)(st|nd|rd|th)\b/g, "$1")
      .replace(/,/g, "");
    const m = date.match(/^(\w+)\s+(\d{1,2})\s+(\d{4})$/),
      iso = date.match(/^(\d{4})-(\d{2})-(\d{2})$/),
      us = date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m && !iso && !us) return;
    const year = Number(iso?.[1] ?? m?.[3] ?? us?.[3]),
      month = m
        ? "january february march april may june july august september october november december"
            .split(" ")
            .indexOf(m[1]) + 1
        : Number(iso?.[2] ?? us?.[1]),
      day = Number(iso?.[3] ?? m?.[2] ?? us?.[2]);
    const d = new Date(Date.UTC(year, month - 1, day));
    if (
      year < 1900 ||
      year > 2200 ||
      d.getUTCMonth() !== month - 1 ||
      d.getUTCDate() !== day
    )
      return;
    return d.toISOString().slice(0, 10);
  }
  if (k === "priority")
    return ["low", "medium", "high", "emergency"].find(
      x => x === v.toLowerCase()
    );
  if (k === "category")
    return [
      "plumbing",
      "electrical",
      "hvac",
      "appliance",
      "structural",
      "pest_control",
      "cleaning",
      "landscaping",
      "other",
    ].find(x => x === v.toLowerCase().replace(" ", "_"));
  if (k === "leaseType")
    return ["fixed_term", "month_to_month", "week_to_week"].find(
      option => option === v.toLowerCase().replace(/[ -]+/g, "_")
    );
  if (k === "early_termination_notice_days") {
    const n = numberText(v.replace(/\s+days?$/i, ""));
    return /^\d{1,3}$/.test(n) ? n : undefined;
  }
  if (k === "rent_due_day") {
    const ordinal = v
      .toLowerCase()
      .replace(/^the /, "")
      .replace(/(\d)(st|nd|rd|th)$/, "$1");
    const day = [
      "first",
      "second",
      "third",
      "fourth",
      "fifth",
      "sixth",
      "seventh",
      "eighth",
      "ninth",
      "tenth",
    ].indexOf(ordinal);
    if (day >= 0) return String(day + 1);
    const n = numberText(ordinal);
    return /^([1-9]|1\d|2[0-8])$/.test(n) ? n : undefined;
  }
  if (k === "zip" || k === "property_zip") {
    const n = v.replace(/\s/g, "");
    return /^\d{5}$/.test(n) ? n : undefined;
  }
  if (k === "state") return listingSpeech(v, "state").values.state?.toString();
  if (k === "body") return raw.trim().length <= 2000 ? raw.trim() : undefined;
  if (k === "kind")
    return structures.find(s => s.toLowerCase() === v.toLowerCase());
  if (/email$/i.test(k))
    return listingSpeech(v, "contactEmail").values.contactEmail?.toString();
  if (/phone$/i.test(k))
    return listingSpeech(v, "contactPhone").values.contactPhone?.toString();
  if (
    [
      "monthly",
      "down",
      "income",
      "monthlyIncome",
      "currentRent",
      "monthlyRent",
      "securityDeposit",
      "monthly_rent",
      "security_deposit",
      "late_fee",
      "early_termination_fee",
      "purchasePrice",
      "currentValue",
      "amount",
      "dues",
    ].includes(k)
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
    if (scope === "tenant" || scope === "leaseRecord") {
      aliases.set("rent", "monthlyRent");
      aliases.set("deposit", "securityDeposit");
    }
    if (scope === "tenant") {
      aliases.set("moving date", "moveInDate");
      aliases.set("moving in date", "moveInDate");
      aliases.set("move in day", "moveInDate");
      aliases.set("move-in date", "moveInDate");
      aliases.set("move and date", "moveInDate");
      aliases.set("move date", "moveInDate");
      aliases.set("email address", "email");
      aliases.set("phone number", "phone");
    }
    if (scope === "leaseRecord") {
      aliases.set("lease start date", "startDate");
      aliases.set("lease end date", "endDate");
      aliases.set("lease begins", "startDate");
      aliases.set("lease ends", "endDate");
    }
    if (scope === "lease") {
      aliases.set("authorized occupants", "occupants");
      aliases.set("landlord mailing address", "landlord_address");
      aliases.set("manager phone", "landlord_phone");
      aliases.set("landlord manager phone", "landlord_phone");
      aliases.set("early termination notice", "early_termination_notice_days");
    }
    if (scope === "lease" || scope === "upload") {
      aliases.set("zip", "property_zip");
      aliases.set("rent due day of month", "rent_due_day");
      aliases.set("rent due day of the month", "rent_due_day");
      aliases.set("tenant email address", "tenant_email");
      aliases.set("rent", "monthly_rent");
      aliases.set("deposit", "security_deposit");
      aliases.set("property address", "property_address");
      aliases.set("tenant full name", "tenant_name");
      aliases.set("lease start date", "lease_start_date");
      aliases.set("lease end date", "lease_end_date");
      aliases.set("lease begins", "lease_start_date");
      aliases.set("lease ends", "lease_end_date");
      aliases.set("rent due day", "rent_due_day");
    }
    if (scope === "work") {
      aliases.set("tenant full name", "tenantName");
      aliases.set("tenant email address", "tenantEmail");
      aliases.set("tenant phone number", "tenantPhone");
    }
    if (scope === "work" || scope === "repair") {
      aliases.set("issue title", "title");
      aliases.set("work order title", "title");
      aliases.set("issue description", "description");
      aliases.set("issue", "description");
    }
    if (scope === "hoa") aliases.set("hoa name", "hoaName");
    const pattern = new RegExp(
      "\\b(" +
        Array.from(aliases.keys())
          .sort((a, b) => b.length - a.length)
          .join("|") +
        ")\\b(?:\\s+is\\b)?",
      "gi"
    );
    // Speech services sometimes return "and date" for "end date".
    // Limit the correction to a date range following a spoken start date.
    if (["lease", "upload", "leaseRecord"].includes(scope)) {
      text = text.replace(
        /\b(start date|lease begins)(.{1,42}?\d{4})[,.]?\s+and date\s+(?=[a-z]+\s+\d|\d)/gi,
        "$1$2 end date "
      );
    }
    if (scope === "tenant") {
      text = text
        .replace(/\bmove[‐‑–—]in date\b/gi, "move in date")
        .replace(/\s+/g, " ");
    }
    text = text.replace(/\s+/g, " ");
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
