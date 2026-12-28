import { z } from "zod";
const reserved = new Set(
  "www app api portal admin mail staging dev leasely keycove support login signup billing pay payments stripe help security legal accounts dashboard pro auth test cdn ftp smtp imap pop status dns webmail ns1 ns2 assets static hoa".split(
    " "
  )
);
export const managerSlug = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(50)
  .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/)
  .refine(
    s => !reserved.has(s) && !s.startsWith("hoa-") && !s.startsWith("xn--"),
    "Choose another web address."
  );
export const hoaSlug = z
  .string()
  .regex(/^hoa-[a-z0-9][a-z0-9-]{0,44}[a-z0-9]$/);
export const liveLink = z
  .string()
  .trim()
  .max(255)
  .regex(
    /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]{8,128}$/,
    "Use the live https://buy.stripe.com/ payment link from the association’s Stripe dashboard, without tracking parameters."
  );
export const siteFields = z.object({
  slug: hoaSlug,
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(1200),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(32),
  instructions: z.string().trim().max(1200),
  paymentUrl: z.union([z.literal(""), liveLink]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  published: z.boolean(),
});
export type Site = z.infer<typeof siteFields>;
export const siteInput = siteFields
  .extend({ existing: z.boolean(), authorized: z.boolean() })
  .refine(
    s => !s.published || s.authorized,
    "Confirm your authority and check the payment destination before publishing."
  );
export const portalUrl = (slug: string, ready = false) =>
  ready && (managerSlug.safeParse(slug).success || hoaSlug.safeParse(slug).success)
    ? "https://" + slug.trim().toLowerCase() + ".keycove.net"
    : "https://keycove.net/portal/" + encodeURIComponent(slug);
