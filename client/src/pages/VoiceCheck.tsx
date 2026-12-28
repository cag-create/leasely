import { useState } from "react";
import { FormMic } from "@/components/ListingMic";
import { voiceFields } from "@shared/applicationSpeech";

const checks: {
  name: string;
  scope: "tenant" | "lease" | "work";
  phrase: string;
  expected: Record<string, string>;
}[] = [
  {
    name: "Tenant",
    scope: "tenant",
    phrase:
      "First name Alex, last name Green, move in date March 1 2027, rent sixteen hundred, deposit two thousand.",
    expected: {
      firstName: "Alex",
      lastName: "Green",
      moveInDate: "2027-03-01",
      monthlyRent: "1600",
      securityDeposit: "2000",
    },
  },
  {
    name: "Lease",
    scope: "lease",
    phrase:
      "Tenant name Alex Green, start date January 1 2027, end date December 31 2027, rent sixteen hundred, deposit two thousand.",
    expected: {
      tenant_name: "Alex Green",
      lease_start_date: "2027-01-01",
      lease_end_date: "2027-12-31",
      monthly_rent: "1600",
      security_deposit: "2000",
    },
  },
  {
    name: "Work order",
    scope: "work",
    phrase:
      "Title Kitchen sink, category plumbing, priority high, description water under the sink.",
    expected: {
      title: "Kitchen sink",
      category: "plumbing",
      priority: "high",
      description: "water under the sink",
    },
  },
];

export default function VoiceCheck() {
  const [index, select] = useState(0);
  const [results, set] = useState<Record<number, boolean>>({});
  const [draft, fill] = useState<Record<string, string>>({});
  const check = checks[index];
  const labels: Record<string, string> = voiceFields[check.scope];
  const matches = (key: string) =>
    draft[key]?.toLowerCase() === check.expected[key]?.toLowerCase();
  function move(i: number) {
    select(i);
    fill({});
  }
  return (
    <main className="mx-auto max-w-xl p-5 space-y-4 text-slate-900">
      <a href="/pro-guide" className="text-indigo-700 underline">
        Keycove · Pro guide
      </a>
      <h1 className="font-bold text-3xl">Microphone check</h1>
      <p>
        Use only the example below. Nothing is saved or sent to a tenant. Your
        browser may process speech remotely.
      </p>
      <nav className="flex flex-wrap gap-2">
        {checks.map((c, i) => (
          <button
            key={c.scope}
            aria-pressed={index === i}
            className="border rounded-lg p-3 aria-pressed:bg-indigo-100"
            onClick={() => move(i)}
          >
            {c.name}
            {results[i] ? " ✓" : ""}
          </button>
        ))}
      </nav>
      <p>
        Tap <b>Fill by voice</b>, allow access, read this aloud, then stop and
        choose <b>Apply to draft</b>.
      </p>
      <blockquote className="text-lg font-medium border-l-4 border-teal-600 pl-3">
        {check.phrase}
      </blockquote>
      <FormMic
        key={index}
        scope={check.scope}
        prompt={check.phrase}
        expected={check.expected}
        apply={(key, value) => fill(old => ({ ...old, [key]: value }))}
        onApplied={(values, spoken) => {
          const ok =
            spoken &&
            Object.keys(values).length === Object.keys(check.expected).length &&
            Object.entries(check.expected).every(
              ([k, v]) => String(values[k]).toLowerCase() === v.toLowerCase()
            );
          set(old => ({ ...old, [index]: ok }));
        }}
      />
      {Object.keys(draft).length > 0 && (
        <section aria-live="polite" className="space-y-3">
          <h2 className="font-bold">
            {results[index]
              ? "Voice match"
              : "Check the fields or retry with the microphone without editing"}
          </h2>
          {Object.keys(check.expected).map(k => (
            <label key={k} className="block">
              {labels[k]} ·{" "}
              {matches(k) ? "Matched" : "Expected " + check.expected[k]}
              <input
                className="block border rounded p-2 w-full"
                readOnly
                value={draft[k] || ""}
              />
            </label>
          ))}
          <button
            className="underline p-2"
            onClick={() => move((index + 1) % checks.length)}
          >
            Next test
          </button>
        </section>
      )}
      <p role="status">
        {Object.values(results).filter(Boolean).length} of 3 voice matches on
        this device
      </p>
    </main>
  );
}
