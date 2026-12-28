import { z } from "zod";
export const note = z.object({
  principal: z.number().int().positive().max(1e11),
  bps: z.number().int().min(0).max(10000),
  months: z.number().int().min(1).max(600),
});
export type Note = z.infer<typeof note>;
export function schedule(input: Note) {
  const { principal, bps, months } = note.parse(input);
  const rate = bps / 120000;
  const amount = Math.round(
    rate
      ? (principal * rate) / (1 - Math.pow(1 + rate, -months))
      : principal / months
  );
  let balance = principal;
  const rows = [];
  for (let month = 1; month <= months && balance > 0; month++) {
    const interest = Math.round((balance * bps) / 120000);
    const paid =
      month === months ? balance : Math.min(balance, amount - interest);
    if (paid <= 0) throw Error("Payment too small to reduce principal");
    balance -= paid;
    rows.push({
      month,
      payment: paid + interest,
      principal: paid,
      interest,
      balance,
    });
  }
  return rows;
}
