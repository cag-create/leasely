import type Stripe from "stripe";
import { and, eq, inArray, lte, asc } from "drizzle-orm";
import { getDb } from "./db";
import {
  leaseAgreements as l,
  rentPayments as r,
  paymentRecords as p,
} from "../drizzle/schema";
import { remaining } from "./portalAccess";
import { sendEmail } from "./_core/email";
import { TRPCError } from "@trpc/server";

export function sameAddress(
  property: {
    address: string;
    city: string | null;
    state: string | null;
    zip?: string | null;
  },
  lease: string
) {
  const clean = (s: string) =>
    s.toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ").trim();
  return (
    !!clean(property.address) &&
    [
      property.address,
      [property.address, property.city, property.state]
        .filter(Boolean)
        .join(" "),
      [property.address, property.city, property.state, property.zip]
        .filter(Boolean)
        .join(" "),
    ].some(s => clean(s) === clean(lease))
  );
}
// Offer a specific ledger item only for an exact rental match without autopay.
export async function rentOptions(
  owner: number,
  email: string | null,
  property: Parameters<typeof sameAddress>[0] | undefined
) {
  if (!email || !property) return [];
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
  const rows = await db
    .select({
      id: r.id,
      period: r.periodMonth,
      amountCents: r.amountCents,
      lateFeeCents: r.lateFeeCents,
      paidAmountCents: r.paidAmountCents,
      address: l.propertyAddress,
    })
    .from(r)
    .innerJoin(l, eq(r.leaseAgreementId, l.id))
    .where(
      and(
        eq(r.landlordUserId, owner),
        eq(l.landlordUserId, owner),
        eq(l.tenantEmail, email),
        eq(r.tenantEmail, email),
        inArray(l.status, ["active", "signed", "paid"]),
        eq(l.autopayEnabled, 0),
        inArray(r.status, ["pending", "partial", "late"]),
        lte(r.dueDate, new Date().toISOString().slice(0, 10))
      )
    )
    .orderBy(asc(r.dueDate));
  return rows
    .filter(row => sameAddress(property, row.address))
    .map(row => {
      const due = remaining(row);
      return {
        id: row.id,
        period: row.period.slice(0, 7),
        amount: due.rent + due.fee,
      };
    })
    .filter(o => o.amount >= 100 && o.amount <= 5000000);
}

export async function recordCheckout(
  session: Stripe.Checkout.Session,
  status: "paid" | "failed",
  time: Date
) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const id = Number(session.metadata?.leaselyPaymentId);
  if (!id || session.currency !== "usd" || session.mode !== "payment") return;
  const intent =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;
  const receipt = await db.transaction(async tx => {
    const [payment] = await tx
      .select()
      .from(p)
      .where(
        and(
          eq(p.id, id),
          eq(p.stripeCheckoutSessionId, session.id),
          eq(p.amountCents, session.amount_total ?? -1)
        )
      )
      .for("update");
    if (!payment || payment.status !== "pending") return;
    await tx
      .update(p)
      .set({
        status,
        paidAt: status === "paid" ? time : null,
        stripePaymentIntentId: intent,
      })
      .where(eq(p.id, id));
    if (status !== "paid" || !payment.crmTenantId || !payment.crmPropertyId)
      return;
    const ledgerId = Number(session.metadata?.rentPeriodId);
    if (ledgerId) {
      const [row] = await tx
        .select()
        .from(r)
        .where(
          and(
            eq(r.id, ledgerId),
            eq(r.landlordUserId, payment.landlordUserId),
            eq(r.tenantEmail, payment.tenantEmail),
            inArray(r.status, ["pending", "late", "partial"])
          )
        )
        .for("update");
      if (row) {
        const due = remaining(row);
        if (due.rent + due.fee === payment.amountCents) {
          await tx
            .update(r)
            .set({
              status: "paid",
              paidAmountCents: (row.paidAmountCents ?? 0) + payment.amountCents,
              paidAt: time,
              paymentMethod: "Keycove",
              stripePaymentIntentId: intent,
            })
            .where(eq(r.id, row.id));
        } else
          console.warn(
            "Rent amount changed before settlement. Review receipt",
            id
          );
      } else console.warn("Rent period already closed. Review receipt", id);
    }
    return { email: payment.tenantEmail, amount: payment.amountCents };
  });
  if (
    receipt?.email &&
    session.customer_details?.email?.toLowerCase() ===
      receipt.email.toLowerCase()
  ) {
    const total = (receipt.amount / 100).toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
    });
    await sendEmail({
      to: receipt.email,
      subject: "Keycove payment confirmation",
      html: `<h2>Payment confirmed</h2><p>We recorded a payment of <strong>${total}</strong> on ${time.toISOString().slice(0, 10)}. Reference #${id}.</p><p>Keep this receipt for your records.</p>`,
    });
  }
}
