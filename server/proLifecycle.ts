import { and, eq, ne, desc } from "drizzle-orm";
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
    // Retain the most recently created active rental. Never publish a private
    // home or reactivate a paused one to fill the free allowance.
    const active = and(
      eq(listings.userId, owner),
      eq(listings.status, "active")
    );
    const [keep] = await tx
      .select({ id: listings.id })
      .from(listings)
      .where(active)
      .orderBy(desc(listings.createdAt), desc(listings.id))
      .limit(1)
      .for("update");
    if (keep) {
      await tx
        .update(listings)
        .set({ status: "inactive" })
        .where(and(active, ne(listings.id, keep.id)));
    }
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
