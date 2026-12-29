import { generateObject } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { z } from "zod";
import { and, eq, lte, sql } from "drizzle-orm";
import { buyerRequests as r, buyerOffers as o } from "../drizzle/schema";
import { getDb, getUserById, getUserSubscription } from "./db";
import { sendEmail } from "./_core/email";
import { escapeText } from "./actionQueue";
type Request = typeof r.$inferSelect;
export function reviewFacts(
  row: Pick<
    Request,
    "monthly" | "income" | "down" | "proposal" | "acceptedAt" | "acceptedTerms"
  >
) {
  const terms: string = row.acceptedTerms
    ? JSON.parse(row.acceptedTerms).terms
    : "";
  const amount = (pattern: RegExp) => {
    const n = terms.match(pattern)?.[1];
    return n ? Number(n.replaceAll(",", "")) : null;
  };
  return {
    reportedMonthlyIncome: row.income,
    monthlyBudget: row.monthly,
    proposedDown: row.down,
    hasAdditionalNotes: Boolean(row.proposal),
    agreedInPrinciple: !!row.acceptedAt,
    statedDown: amount(/^\s*\$?([\d,]+(?:\.\d+)?)\s+down\b/im),
    principalInterest: amount(
      /^\s*\$?([\d,]+(?:\.\d+)?)\s+principal and interest/im
    ),
  };
}
export async function summarize(row: Request) {
  if (!process.env.OPENAI_API_KEY) throw Error("AI unavailable");
  const { object } = await generateObject({
    model: createOpenAI({ apiKey: process.env.OPENAI_API_KEY })("gpt-4.1-mini"),
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(20000),
    schema: z.object({
      summary: z.string().max(800),
      followUp: z.string().max(400),
    }),
    system:
      "The buyer reported these amounts, never the seller. Summarize buyer-reported amounts in USD for the owner in two sentences. Compare down payment and budget to stated amounts only when present. Principal and interest excludes other costs. Suggest one neutral clarification. No eligibility, credit, risk or fraud conclusions, verification claims, advice or decisions. Never infer missing terms.",
    prompt: JSON.stringify(reviewFacts(row)),
  });
  return object.summary + " " + object.followUp;
}
export async function notifySeller(
  owner: number,
  subject: string,
  path: string,
  title: string
) {
  const user = await getUserById(owner);
  if (!user?.email || !user.emailVerified) return false;
  const base = process.env.VITE_APP_URL || "https://keycove.net";
  return sendEmail({
    to: user.email,
    subject,
    html:
      "<p>" +
      escapeText(subject) +
      "</p><p>" +
      escapeText(title) +
      "</p><a href='" +
      base +
      path +
      "'>Open Keycove</a>",
  });
}
export async function buyerWork(id: number) {
  const db = await getDb();
  if (!db) return;
  const [lock] = await db
    .update(r)
    .set({
      nextWork: new Date(Date.now() + 120000),
      attempts: sql`${r.attempts}+1`,
    })
    .where(and(eq(r.id, id), lte(r.nextWork, new Date())));
  if (!lock.affectedRows) return;
  const [data] = await db
    .select({ row: r, offer: o })
    .from(r)
    .innerJoin(o, eq(o.code, r.offer))
    .where(eq(r.id, id));
  if (!data) return;
  const { row, offer } = data;
  const save = (patch: Partial<Request>) =>
    db.update(r).set(patch).where(eq(r.id, id));
  if (
    !row.alertAt &&
    (await notifySeller(
      offer.owner,
      "New Keycove buyer application",
      "/buyers",
      offer.title
    ))
  ) {
    row.alertAt = new Date();
    await save({ alertAt: row.alertAt });
  }
  const pro = (await getUserSubscription(offer.owner))?.tier === "paid";
  if (pro && !row.aiReview) {
    row.aiReview = await summarize(row).catch(() => null);
    if (row.aiReview) await save({ aiReview: row.aiReview });
  }
  await save({
    nextWork:
      (row.alertAt && (!pro || row.aiReview)) || row.attempts >= 6
        ? null
        : new Date(Date.now() + 60000 * row.attempts),
  });
}
export function startBuyerWork() {
  const run = async () => {
    void import("./rentalAccess")
      .then(m => m.retryRentalAlerts())
      .catch(() => console.warn("Rental alert retry pending"));
    const db = await getDb();
    if (!db) return;
    for (const { id } of await db
      .select({ id: r.id })
      .from(r)
      .where(lte(r.nextWork, new Date()))
      .limit(10))
      await buyerWork(id);
  };
  setInterval(
    () => void run().catch(() => console.warn("Buyer queue retry pending")),
    60000
  ).unref();
}
