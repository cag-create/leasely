import { useState } from "react";
import { schedule, note, type Note } from "@shared/amortization";
const usd = (n: number) =>
  (n / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export function NoteSchedule({ loan }: { loan: Note }) {
  const rows = schedule(loan);
  const csv = rows
    .map(r =>
      [
        r.month,
        ...[r.payment, r.principal, r.interest, r.balance].map(v =>
          (v / 100).toFixed(2)
        ),
      ].join(",")
    )
    .join("\r\n");
  return (
    <details className="rounded-lg border p-3 text-sm space-y-3 min-w-0">
      <summary className="cursor-pointer font-semibold">
        Amortization schedule · {usd(rows[0].payment)} per month
      </summary>
      <p>
        {usd(loan.principal)} financed · {(loan.bps / 100).toFixed(2)}% fixed ·{" "}
        {loan.months} months
      </p>
      <p>
        Estimated principal and interest only. Assumes regular monthly payments.
        Taxes, insurance and fees are excluded. The final payment adjusts for
        rounding. The signed note controls.
      </p>
      <a
        className="underline text-indigo-700"
        download="Keycove-amortization.csv"
        href={
          "data:text/csv;charset=utf-8," +
          encodeURIComponent(
            "Month,Payment,Principal,Interest,Balance\r\n" + csv
          )
        }
      >
        Download schedule (CSV)
      </a>
      <div className="max-h-72 overflow-auto">
        <table className="min-w-full text-right text-xs tabular-nums">
          <thead className="sticky top-0 bg-slate-100 text-slate-900">
            <tr>
              {["Month", "Payment", "Principal", "Interest", "Balance"].map(
                v => (
                  <th key={v} className="p-2">
                    {v}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr className="border-b" key={r.month}>
                <td>{r.month}</td>
                {[r.payment, r.principal, r.interest, r.balance].map((v, i) => (
                  <td className="p-2" key={i}>
                    {usd(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
export function NoteEditor({ terms }: { terms: string }) {
  const read = (re: RegExp) =>
    Number(terms.match(re)?.[1]?.replaceAll(",", "")) || 0;
  const principal =
    read(/^\s*\$?([\d,]+) purchase price/im) -
    read(/^\s*\$?([\d,]+) down payment/im);
  const [values, set] = useState(
    [
      principal,
      read(/^\s*([\d.]+)% interest/im),
      12 * read(/^\s*(\d+) year note/im),
    ].map(v => (v > 0 ? String(v) : ""))
  );
  const [enabled, enable] = useState(false);
  const parsed = note.safeParse({
    principal: Math.round(Number(values[0]) * 100),
    bps: Math.round(Number(values[1]) * 100),
    months: Number(values[2]),
  });
  let loan: Note | undefined;
  if (parsed.success && values.every(v => v !== ""))
    try {
      schedule(parsed.data);
      loan = parsed.data;
    } catch {}
  return (
    <div className="space-y-3">
      <label>
        <input
          type="checkbox"
          checked={enabled}
          onChange={e => enable(e.target.checked)}
        />{" "}
        Include fixed-rate amortization schedule
      </label>
      {enabled && (
        <>
          <p>
            Confirm these figures against the note before sending. For fully
            amortizing monthly payments only.
          </p>
          {["Financed principal ($)", "Annual rate (%)", "Months"].map(
            (label, i) => (
              <label className="block" key={label}>
                {label}
                <input
                  className="block border p-2 rounded-lg w-full"
                  required
                  type="number"
                  step={i === 2 ? 1 : 0.01}
                  value={values[i]}
                  onChange={e =>
                    set(values.map((v, j) => (i === j ? e.target.value : v)))
                  }
                />
              </label>
            )
          )}
          <input
            type="hidden"
            name="loan"
            value={loan ? JSON.stringify(loan) : ""}
          />
          {loan ? <NoteSchedule loan={loan} /> : <p>Enter valid note terms.</p>}
        </>
      )}
    </div>
  );
}
