import { createHmac, randomInt } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { sendEmail } from "./_core/email";

export function portalSecret() {
  if (!process.env.JWT_SECRET)
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Portal authentication is unavailable.",
    });
  return process.env.JWT_SECRET;
}
export function codeDigest(id: number, code: string) {
  return createHmac("sha256", portalSecret())
    .update("portal:" + id + ":" + code)
    .digest("hex");
}
export const newCode = () => String(randomInt(100000, 1000000));
const limits = new Map<string, { end: number; count: number }>();
export function throttle(key: string, max: number, ms = 900000) {
  const now = Date.now();
  if (limits.size > 5000)
    for (const [k, v] of Array.from(limits)) if (v.end <= now) limits.delete(k);
  let slot = limits.get(key);
  if (!slot || slot.end <= now)
    limits.set(key, (slot = { end: now + ms, count: 0 }));
  if (++slot.count > max)
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many attempts. Please try again later.",
    });
}
export function portalInvite(email: string) {
  const url = new URL(
    "/tenant/login",
    process.env.APP_URL || "https://keycove.net"
  );
  return sendEmail({
    to: email,
    subject: "Your invitation to Keycove",
    html: `<div style="font:16px/1.6 sans-serif;color:#182b51;max-width:520px;margin:auto"><h2>Your tenant portal is ready</h2><p>Your landlord invited you to Keycove to review rental details and request repairs.</p><p><a href="${url.href}">Open your tenant portal</a></p><p>Enter this email address, then type the six-digit code we send you. Never share the code. If you weren't expecting this invitation, contact your landlord directly.</p></div>`,
  });
}
export function publicTenant<
  T extends { accessToken: unknown; tokenExpiresAt: unknown },
>({ accessToken, tokenExpiresAt, ...safe }: T) {
  return safe;
}
export function remaining(r: {
  amountCents: number;
  lateFeeCents: number | null;
  paidAmountCents: number | null;
}) {
  const paid = Math.max(0, r.paidAmountCents ?? 0);
  return {
    rent: Math.max(0, r.amountCents - paid),
    fee: Math.max(0, (r.lateFeeCents ?? 0) - Math.max(0, paid - r.amountCents)),
  };
}
