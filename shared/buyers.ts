import { z } from "zod";
export const structures = [
  "Wrap financing",
  "Homestead purchase",
  "Seller financing",
  "Lease option",
  "Other creative financing",
] as const;
export const offerFields = z.object({
  photos: z.array(z.string().max(128).regex(/^\/uploads\/\d{13}-[a-f0-9]{12}-[\w-]{0,40}\.(jpg|png|webp)$/)).max(10).optional(),
  title: z.string().trim().min(3).max(180),
  kind: z.enum(structures),
  terms: z.string().trim().max(3000),
});
const money = z
  .string()
  .trim()
  .regex(
    /^\d{1,11}(\.\d{1,2})?$/,
    "Enter a dollar amount with up to two decimal places."
  );
export const buyerFields = z.object({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().min(4).max(300),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().max(40),
  down: money,
  monthly: money,
  income: money,
  proposal: z.string().trim().max(2000),
});

export const agreementText =
  "I agree in principle to the purchase terms shown above and want to continue with this property.";
export function offerSnapshot(o: {
  title: string;
  kind: string;
  terms: string;
}) {
  return JSON.stringify({
    title: o.title,
    kind: o.kind,
    terms: o.terms,
    statement: agreementText,
  });
}
export const signStatement =
  "I have reviewed this contract and agree to its terms. I consent to electronic records and intend my typed name to be my electronic signature on this contract.";
