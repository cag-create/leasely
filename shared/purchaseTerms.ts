import { z } from "zod";
export const terms = z
  .object({
    title: z.string(),
    kind: z.string(),
    price: z.number().int().positive(),
    down: z.number().int().nonnegative(),
    bps: z.number().int().min(0).max(10000),
    months: z.number().int().min(1).max(600),
  })
  .refine(v => v.price > v.down);
export function proposal(input: z.input<typeof terms>) {
  const value = terms.parse(input);
  const balance = value.price - value.down;
  const rate = value.bps / 120000;
  const payment = rate
    ? (balance * rate) / (1 - Math.pow(1 + rate, -value.months))
    : balance / value.months;
  return {
    ...value,
    balance,
    paymentCents: Math.round(payment * 100),
    statement:
      "I agree in principle to these proposed terms and want to continue. This response does not sign a purchase contract, approve financing or authorize a payment.",
  };
}
export type Proposal = ReturnType<typeof proposal>;
