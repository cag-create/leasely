import { TRPCError } from "@trpc/server";
import { getUserById, getUserSubscription } from "./db";
import { isPlatformOwner, existingAccountConfig } from "./ownerStripe";

export async function rentAccount(userId: number, accountId: string) {
  if (!process.env.OWNER_EMAIL)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Rent setup is incomplete.",
    });
  const user = await getUserById(userId);
  if (!user) throw new TRPCError({ code: "NOT_FOUND" });
  if (
    !isPlatformOwner(user) &&
    user.email?.toLowerCase() !== process.env.OWNER_EMAIL.toLowerCase() &&
    accountId !== process.env.REDROCK_STRIPE_ACCOUNT_ID
  )
    return undefined;
  if (
    !isPlatformOwner(user) ||
    !user.emailVerified ||
    accountId !== existingAccountConfig()?.target
  )
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Rent collection is paused until the owner verifies Stripe.",
    });
  return { stripeAccount: accountId };
}

export async function cancellationAccount(userId: number) {
  const user = await getUserById(userId);
  if (!user) throw new Error("Missing landlord");
  if (!isPlatformOwner(user)) return undefined;
  const sub = await getUserSubscription(userId);
  if (
    !sub?.stripeConnectAccountId ||
    sub.stripeConnectAccountId !== process.env.REDROCK_STRIPE_ACCOUNT_ID
  )
    throw new Error("Verify rent account before cancelling");
  return { stripeAccount: sub.stripeConnectAccountId };
}

export function validRentEvent(account: string | undefined, live: boolean) {
  return !!account && live && account === process.env.REDROCK_STRIPE_ACCOUNT_ID;
}
