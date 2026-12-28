import { createHmac } from "node:crypto";
import { portalSecret } from "./portalAccess";
import { TRPCError } from "@trpc/server";
import { getListingById, getDb } from "./db";
import { rentalApplications as a } from "../drizzle/schema";
import { eq, lte, and, sql } from "drizzle-orm";
import { notifySeller } from "./buyerWork";
export const applicationKey = (id: number, owner: number) =>
  createHmac("sha256", portalSecret())
    .update("private-application:" + id + ":" + owner)
    .digest("hex");
export async function applicationListing(id: number, key?: string) {
  const l = await getListingById(id);
  if (
    !l ||
    !(
      l.status === "active" ||
      (l.status === "private" && key === applicationKey(id, l.userId))
    )
  )
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This application is unavailable.",
    });
  const {
    title,
    city,
    state,
    monthlyRent,
    securityDeposit,
    screeningTerms,
    holdingTerms,
    propertyType,
    userId,
  } = l;
  return {
    title,
    city,
    state,
    monthlyRent,
    securityDeposit,
    screeningTerms,
    holdingTerms,
    propertyType,
    userId,
  };
}
export async function rentalAlert(id: number) {
  const db = await getDb();
  if (!db) return;
  const [lock] = await db
    .update(a)
    .set({
      alertDue: new Date(Date.now() + 120000),
      alertAttempts: sql`${a.alertAttempts}+1`,
    })
    .where(and(eq(a.id, id), lte(a.alertDue, new Date())));
  if (!lock.affectedRows) return;
  const [row] = await db
    .select({
      owner: a.landlordUserId,
      listing: a.listingId,
      n: a.alertAttempts,
    })
    .from(a)
    .where(eq(a.id, id));
  const listing = await getListingById(row.listing);
  const ok = await notifySeller(
    row.owner,
    "New Keycove rental application",
    "/applications",
    listing?.title ?? "Rental application"
  );
  await db
    .update(a)
    .set({
      alertAt: ok ? new Date() : null,
      alertDue: ok || row.n >= 6 ? null : new Date(Date.now() + 60000 * row.n),
    })
    .where(eq(a.id, id));
}
export async function retryRentalAlerts() {
  const db = await getDb();
  if (!db) return;
  for (const row of await db
    .select({ id: a.id })
    .from(a)
    .where(lte(a.alertDue, new Date()))
    .limit(10))
    await rentalAlert(row.id);
}
