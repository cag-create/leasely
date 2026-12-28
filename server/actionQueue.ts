import {
  and,
  asc,
  eq,
  inArray,
  lt,
  lte,
  gte,
  notExists,
  sql,
} from "drizzle-orm";
import { getDb } from "./db";
import {
  workOrders as w,
  leaseAgreements as l,
  rentPayments as r,
  crmTenants as c,
  tenantPortalAccounts as p,
  rentalApplications as a,
} from "../drizzle/schema";
import { createOpenAI } from "@ai-sdk/openai";
import { generateObject } from "ai";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { remaining, throttle } from "./portalAccess";

export const types = [
  "Urgent repair",
  "Repair",
  "Signature",
  "Rent review",
  "Renewal",
  "Invitation",
  "Application",
] as const;
export type Kind = (typeof types)[number];
export interface Task {
  kind: Kind;
  id: number;
  title: string;
  detail: string;
  path: string;
  action: string;
  email?: string | null;
  date: string;
}
const day = (d: Date) => d.toISOString().slice(0, 10);
export function rankTasks(tasks: Task[]) {
  return tasks.sort(
    (x, y) =>
      types.indexOf(x.kind) - types.indexOf(y.kind) ||
      x.date.localeCompare(y.date) ||
      x.id - y.id
  );
}
export async function loadTasks(owner: number) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
  const today = day(new Date()),
    end = day(new Date(Date.now() + 30 * 86400000));
  const [repairs, leases, rents, contacts, applications] = await Promise.all([
    db
      .select({
        id: w.id,
        title: w.title,
        status: w.status,
        priority: w.priority,
        email: w.tenantEmail,
        address: w.propertyAddress,
        date: w.createdAt,
      })
      .from(w)
      .where(
        and(
          eq(w.userId, owner),
          inArray(w.status, [
            "open",
            "dispatched",
            "vendor_confirmed",
            "in_progress",
          ])
        )
      ),
    db
      .select({
        id: l.id,
        status: l.status,
        name: l.tenantName,
        email: l.tenantEmail,
        end: l.leaseEndDate,
        address: l.propertyAddress,
      })
      .from(l)
      .where(
        and(
          eq(l.landlordUserId, owner),
          inArray(l.status, [
            "sent",
            "tenant_signed",
            "active",
            "signed",
            "paid",
          ]),
          sql`(${l.status} in ('sent','tenant_signed') or ${l.leaseEndDate} between ${today} and ${end})`
        )
      ),
    db
      .select({
        id: r.id,
        lease: r.leaseAgreementId,
        date: r.dueDate,
        amountCents: r.amountCents,
        paidAmountCents: r.paidAmountCents,
        lateFeeCents: r.lateFeeCents,
        address: l.propertyAddress,
        name: l.tenantName,
      })
      .from(r)
      .innerJoin(
        l,
        and(eq(l.id, r.leaseAgreementId), eq(l.landlordUserId, owner))
      )
      .where(
        and(
          eq(r.landlordUserId, owner),
          inArray(r.status, ["pending", "partial", "late"]),
          lt(r.dueDate, today),
          inArray(l.status, ["signed", "active", "paid", "awaiting_payment"])
        )
      ),
    db
      .select({
        id: c.id,
        first: c.firstName,
        last: c.lastName,
        email: c.email,
      })
      .from(c)
      .where(
        and(
          eq(c.userId, owner),
          eq(c.status, "active"),
          notExists(
            db
              .select({ id: p.id })
              .from(p)
              .where(
                and(
                  eq(p.email, c.email),
                  eq(p.landlordUserId, owner),
                  eq(p.status, "active")
                )
              )
          )
        )
      ),
    db
      .select({ id: a.id, date: a.createdAt })
      .from(a)
      .where(and(eq(a.landlordUserId, owner), eq(a.status, "submitted")))
      .orderBy(asc(a.createdAt)),
  ]);
  const tasks: Task[] = [];
  for (const v of repairs)
    tasks.push({
      kind: v.priority === "emergency" ? "Urgent repair" : "Repair",
      id: v.id,
      date: day(v.date),
      title: v.title,
      detail: [v.address, v.priority, v.status?.replaceAll("_", " ")]
        .filter(Boolean)
        .join(" · "),
      email: v.email,
      action: "Review repair",
      path: "/work-orders?focus=" + v.id,
    });
  for (const v of leases) {
    const signature = v.status === "sent" || v.status === "tenant_signed";
    tasks.push({
      kind: signature ? "Signature" : "Renewal",
      id: v.id,
      date: signature ? "" : (v.end ?? ""),
      title: v.name,
      detail:
        v.address +
        " · " +
        (signature
          ? v.status === "sent"
            ? "Awaiting tenant signature"
            : "Ready for countersignature"
          : "Ends " + v.end),
      email: v.status === "tenant_signed" ? null : v.email,
      action: "Review lease",
      path: "/leases?focus=" + v.id,
    });
  }
  for (const v of rents) {
    const { rent, fee } = remaining(v);
    if (rent + fee <= 0) continue;
    tasks.push({
      kind: "Rent review",
      id: v.id,
      date: v.date,
      title: v.name,
      detail:
        v.address +
        " · Due " +
        v.date +
        " · Check " +
        ((rent + fee) / 100).toLocaleString("en-US", {
          style: "currency",
          currency: "USD",
        }) +
        " against receipts",
      action: "Check ledger",
      path: "/leases?focus=" + v.lease,
    });
  }
  for (const v of contacts)
    tasks.push({
      kind: "Invitation",
      id: v.id,
      date: "",
      title: v.first + " " + v.last,
      detail: v.email || "Add an email in Properties & tenants",
      action: "Open contacts",
      path: "/crm?tenant=" + v.id,
    });
  if (applications.length)
    tasks.push({
      kind: "Application",
      id: applications[0].id,
      date: day(applications[0].date),
      title: "Review new applications",
      detail: applications.length + " awaiting review",
      path: "/applications",
      action: "View applications",
    });
  return rankTasks(tasks);
}
const templates = z.object({
  repair: z.string(),
  renewal: z.string(),
  signature: z.string(),
  urgent: z.string(),
});
const draftCache = new Map<
  number,
  { until: number; result: Promise<z.infer<typeof templates>> }
>();
export async function drafts(owner: number) {
  throttle("draft:" + owner, 20);
  const cached = draftCache.get(owner);
  if (cached && cached.until > Date.now()) return cached.result;
  if (!process.env.OPENAI_API_KEY)
    throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
  const result = generateObject({
    model: createOpenAI({ apiKey: process.env.OPENAI_API_KEY })("gpt-4.1-mini"),
    schema: templates,
    prompt:
      "Draft four short, distinct landlord-to-tenant email bodies. Repair: request availability and an issue update, without assuming access. Urgent: ask for a callback and the current status, no safety advice. Renewal: ask to schedule a conversation about the upcoming lease end, without offering terms. Signature: ask if the tenant has questions about the lease sent for review. Write at most two sentences each. No greeting, signature, names, placeholders, links, dates, amounts, deadlines, legal advice, promises, threats, or claims of completed work.",
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(15000),
  }).then(v => v.object);
  draftCache.set(owner, { until: Date.now() + 6 * 3600000, result });
  try {
    return await result;
  } catch {
    draftCache.delete(owner);
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Drafting unavailable. You can still write a message.",
    });
  }
}
export function escapeText(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
