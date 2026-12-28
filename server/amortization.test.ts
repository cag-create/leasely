import { it, expect } from "vitest";
import { schedule } from "../shared/amortization";
it("balances the Wadesboro note to the cent", () => {
  const rows = schedule({ principal: 28999700, bps: 725, months: 360 });
  expect(rows).toHaveLength(360);
  expect(rows[0].payment).toBe(197829);
  expect(rows.reduce((sum, row) => sum + row.principal, 0)).toBe(28999700);
  expect(rows[359].balance).toBe(0);
});
it("adjusts rounding on an interest-free note", () => {
  expect(
    schedule({ principal: 10000, bps: 0, months: 3 }).map(r => r.payment)
  ).toEqual([3333, 3333, 3334]);
});
