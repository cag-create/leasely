import Stripe from "stripe";
import { TRPCError } from "@trpc/server";
export const standalone = () => process.env.REDROCK_STANDALONE === "1";
export const eventPath = "/api/stripe/redrock-events";
export const blocked = () =>
  new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "Redrock payment setup needs verification. No payment was taken.",
  });
export function directConfig() {
  const key = process.env.REDROCK_STRIPE_SECRET_KEY;
  const target = process.env.REDROCK_STRIPE_ACCOUNT_ID;
  if (
    !key?.startsWith("rk_live_") ||
    !target?.match(/^acct_[A-Za-z0-9]+$/) ||
    !process.env.REDROCK_WEBHOOK_SECRET?.startsWith("whsec_")
  )
    throw blocked();
  return { key, target };
}
export function verifyMerchant(
  account: Pick<
    Stripe.Account,
    "id" | "payouts_enabled" | "charges_enabled" | "capabilities"
  >,
  target: string
) {
  if (
    account.id !== target ||
    !account.charges_enabled ||
    !account.payouts_enabled ||
    account.capabilities?.card_payments !== "active" ||
    account.capabilities?.us_bank_account_ach_payments !== "active"
  )
    throw blocked();
}
export async function redrockClient() {
  const { key, target } = directConfig();
  const stripe = new Stripe(key);
  const account = await stripe.accounts.retrieve();
  verifyMerchant(account, target);
  return { stripe, account };
}
export function accountEvent(account: string | undefined, live: boolean) {
  return !account && live && !!process.env.REDROCK_STRIPE_ACCOUNT_ID;
}
