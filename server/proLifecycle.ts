import { and, eq } from "drizzle-orm";
import {
  users,
  userSubscriptions as plans,
  marketplaceListings as listings,
  buyerOffers,
  associationSites,
} from "../drizzle/schema";
import { getDb } from "./db";

// Only a terminal event for the current manager subscription may retire its inventory.
// A scheduled cancellation retains access through the paid period.
export async function endProMembership(subscriptionId: string) {
  if (!subscriptionId) return false;
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  return db.transaction(async tx => {
    const [plan] = await tx
      .select({ owner: plans.userId })
      .from(plans)
      .where(eq(plans.stripeSubscriptionId, subscriptionId))
      .limit(1);
    if (!plan) return false;
    const owner = plan.owner;
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, owner))
      .for("update");
    const [result] = await tx
      .update(plans)
      .set({ tier: "free", status: "cancelled", stripeSubscriptionId: null })
      .where(
        and(
          eq(plans.userId, owner),
          eq(plans.stripeSubscriptionId, subscriptionId)
        )
      );
    if (result.affectedRows !== 1) return false;
    await tx
      .update(listings)
      .set({ status: "inactive" })
      .where(and(eq(listings.userId, owner), eq(listings.status, "active")));
    await tx
      .update(buyerOffers)
      .set({ visibility: "paused" })
      .where(
        and(eq(buyerOffers.owner, owner), eq(buyerOffers.visibility, "public"))
      );
    await tx
      .update(associationSites)
      .set({ published: 0 })
      .where(eq(associationSites.owner, owner));
    return true;
  });
}
