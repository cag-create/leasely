import { loadTasks, drafts, types, escapeText } from "./actionQueue";
import { sendEmail } from "./_core/email";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, count, lte, gte, lt } from "drizzle-orm";
import { getDb, getUserSubscription } from "./db";
import {
  workOrders as w,
  rentPayments as r,
  leaseAgreements as l,
} from "../drizzle/schema";
import { protectedProcedure, router } from "./_core/trpc";
import { generateObject } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { z } from "zod";
import { throttle } from "./portalAccess";

export async function checkMailer() {
  if (!process.env.BREVO_API_KEY) return false;
  try {
    const response = await fetch("https://api.brevo.com/v3/senders", {
      headers: { "api-key": process.env.BREVO_API_KEY },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return false;
    const sender = (process.env.FROM_EMAIL || "noreply@keycove.net")
      .replace(/^.*<|>$/g, "")
      .trim()
      .toLowerCase();
    return (await response.json()).senders.some(
      (s: { email: string; active: boolean }) =>
        s.active && s.email.toLowerCase() === sender
    );
  } catch {
    return false;
  }
}
const pro = protectedProcedure.use(async ({ ctx, next }) => {
  if ((await getUserSubscription(ctx.user.id))?.tier !== "paid")
    throw new TRPCError({ code: "FORBIDDEN" });
  return next({ ctx });
});
async function counts(id: number) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
  const today = new Date().toISOString().slice(0, 10);
  const horizon = new Date(Date.now() + 30 * 86400000)
    .toISOString()
    .slice(0, 10);
  const [orders, [due], [renewals]] = await Promise.all([
    db
      .select({ n: count(), priority: w.priority })
      .from(w)
      .where(
        and(
          eq(w.userId, id),
          inArray(w.status, [
            "open",
            "dispatched",
            "vendor_confirmed",
            "in_progress",
          ])
        )
      )
      .groupBy(w.priority),
    db
      .select({ n: count() })
      .from(r)
      .where(
        and(
          eq(r.landlordUserId, id),
          lt(r.dueDate, today),
          inArray(r.status, ["pending", "late", "partial"])
        )
      ),
    db
      .select({ n: count() })
      .from(l)
      .where(
        and(
          eq(l.landlordUserId, id),
          inArray(l.status, ["active", "signed", "paid"]),
          gte(l.leaseEndDate, today),
          lte(l.leaseEndDate, horizon)
        )
      ),
  ]);
  return {
    repairs: orders.reduce((n, o) => n + o.n, 0),
    emergencies: orders.find(o => o.priority === "emergency")?.n ?? 0,
    overduePeriods: due.n,
    expiringLeases: renewals.n,
  };
}
const cache = new Map<
  number,
  {
    key: string;
    until: number;
    value: Promise<{ plan: string; draft: string }>;
  }
>();
export const operations = router({
  tasks: pro.query(({ ctx }) => loadTasks(ctx.user.id)),
  drafts: pro.mutation(({ ctx }) => drafts(ctx.user.id)),
  sendFollowup: pro
    .input(
      z.object({
        kind: z.enum(types),
        id: z.number().int().positive(),
        email: z.string().email(),
        message: z.string().trim().min(5).max(1500),
      })
    )
    .mutation(async ({ ctx, input }) => {
      throttle("followup:" + ctx.user.id, 40);
      const task = (await loadTasks(ctx.user.id)).find(
        t => t.id === input.id && t.kind === input.kind
      );
      if (!task?.email || task.email !== input.email)
        throw new TRPCError({
          code: "CONFLICT",
          message: "The task or recipient changed. Refresh and review again.",
        });
      const owner =
        ctx.user.role === "admin" && ctx.user.email === process.env.OWNER_EMAIL;
      const sent = await sendEmail({
        to: task.email,
        subject:
          task.kind.includes("repair") || task.kind === "Repair"
            ? "Following up on your maintenance request"
            : "Following up on your lease",
        html:
          "<div style='font:16px/1.6 sans-serif'>" +
          escapeText(input.message).replaceAll("\n", "<br>") +
          "</div>",
        replyTo:
          owner || ctx.user.emailVerified
            ? (ctx.user.email ?? undefined)
            : undefined,
      });
      if (!sent)
        throw new TRPCError({
          code: "SERVICE_UNAVAILABLE",
          message: "Email was not accepted. Check your email settings.",
        });
      return { sent };
    }),
  summary: pro.query(({ ctx }) => counts(ctx.user.id)),
  emailReady: pro.query(() => checkMailer()),
  brief: pro.mutation(async ({ ctx }) => {
    const id = ctx.user.id;
    throttle("brief:" + id, 15);
    const stats = await counts(id);
    const key = JSON.stringify(stats);
    const old = cache.get(id);
    if (old && old.until > Date.now() && old.key === key) return old.value;
    if (!process.env.OPENAI_API_KEY)
      throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
    // Send only aggregate counts. No contact details, notes, addresses or financial records.
    const value = generateObject({
      model: createOpenAI({ apiKey: process.env.OPENAI_API_KEY })(
        "gpt-4.1-mini"
      ),
      schema: z.object({ plan: z.string(), draft: z.string() }),
      system:
        "You assist a landlord. Write a practical two-sentence plan based only on the provided counts. Prioritize emergencies, repairs, reconciling overdue periods, then upcoming renewals within 30 days. Draft one short neutral tenant message for the highest priority task, or a portal welcome if all counts are zero. Do not include counts, links, names, dates or placeholders in the draft. No notices, demands, promises, safety advice, claims that money is owed or that actions have been taken.",
      prompt: key,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(16000),
    }).then(r => r.object);
    cache.set(id, { key, until: Date.now() + 3600000, value });
    try {
      return await value;
    } catch {
      cache.delete(id);
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message: "AI unavailable. Review your work queue below.",
      });
    }
  }),
});
