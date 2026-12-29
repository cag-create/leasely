import { randomUUID } from "node:crypto";
import { and, eq, lt, desc, count, sql } from "drizzle-orm";
import { getDb } from "./db";
import {
  officeRuns as runs,
  workOrders,
  supportTickets,
  marketplaceListings as homes,
} from "../drizzle/schema";
import { desks, destination, type OfficeRun } from "../shared/office";
import { healthReport } from "./productionChecks";
import { adminProcedure } from "./_core/trpc";
import { z } from "zod";
export const interval = 3600000;
type Db = NonNullable<Awaited<ReturnType<typeof getDb>>>;
export const officeView = adminProcedure
  .input(z.object({ before: z.number().int().optional() }).optional())
  .query(async ({ input }) => {
    const db = await getDb();
    if (!db) throw Error("Office unavailable");
    const rows = await db
      .select({
        slot: runs.slot,
        touched: sql<number>`UNIX_TIMESTAMP(${runs.touched}) * 1000`,
        body: runs.body,
      })
      .from(runs)
      .where(input?.before ? lt(runs.slot, input.before) : undefined)
      .orderBy(desc(runs.slot))
      .limit(9);
    return {
      interval,
      next: (Math.floor(Date.now() / interval) + 1) * interval,
      more: rows.length > 8,
      history: rows.slice(0, 8).map(r => ({
        slot: r.slot,
        touched: Number(r.touched),
        run: JSON.parse(r.body) as OfficeRun,
      })),
    };
  });
async function facts(db: Db) {
  const { readMarketplace } = await import("./commandCenter");
  const [open, help, photos, markets, campaign] = await Promise.all([
    db
      .select({ n: count() })
      .from(workOrders)
      .where(eq(workOrders.status, "open")),
    db
      .select({ n: count() })
      .from(supportTickets)
      .where(eq(supportTickets.status, "open")),
    db
      .select({ n: count() })
      .from(homes)
      .where(
        and(
          eq(homes.status, "active"),
          sql`COALESCE(${homes.photos},'') IN ('','[]','null')`
        )
      ),
    db
      .select({
        n: count(),
        memphis: sql<number>`count(if(lower(trim(city))='memphis' and upper(state)='TN',1,null))`,
        charlotte: sql<number>`count(if(lower(trim(city))='charlotte' and upper(state)='NC',1,null))`,
        wadesboro: sql<number>`count(if(lower(trim(city))='wadesboro' and upper(state)='NC',1,null))`,
      })
      .from(homes)
      .where(eq(homes.status, "active")),
    readMarketplace(db),
  ]);
  const h = healthReport();
  return {
    openRepairs: open[0].n,
    openSupport: help[0].n,
    rentalsWithoutPhotos: photos[0].n,
    publicRentals: markets[0].n,
    Memphis: markets[0].memphis,
    Charlotte: markets[0].charlotte,
    Wadesboro: markets[0].wadesboro,
    publicPurchaseOffers: campaign.offers,
    invitations: campaign.outreach.filter(t => t.sentAt).length,
    recordedReplies: campaign.outreach.filter(t => t.replyAt).length,
    matchedListings: campaign.outreach.reduce((n, t) => n + t.links.length, 0),
    checks:
      h && Date.now() - h.time < 4200000
        ? h.checks
            .map(c => c.name + " " + (c.ok ? "passed" : "failed"))
            .join(", ")
        : "Unavailable",
    mailbox: "No direct mailbox access",
  };
}
export async function write(i: number, run: OfficeRun) {
  const f = run.facts;
  const cities = ["Memphis", "Charlotte", "Wadesboro"].sort(
    (a, b) => Number(f[a]) - Number(f[b])
  );
  const city = cities[0];
  const failures = run.desks
    .slice(0, 6)
    .filter(d => d.state === "failed").length;
  const risk =
    f.checks === "Unavailable" || String(f.checks).includes("failed");
  const priority = risk
    ? "Check service health before promoting listings."
    : f.openRepairs
      ? "Review " + f.openRepairs + " open repair orders."
      : f.openSupport
        ? "Review " + f.openSupport + " open support tickets."
        : f.rentalsWithoutPhotos
          ? "Check " +
            f.rentalsWithoutPhotos +
            " rental listings for missing photos."
          : "Prioritize rental supply in " + city + ".";
  const reports = [
    cities.map(c => c + " · " + f[c] + " rentals").join(" / ") +
      ". Focus next on " +
      city +
      " based on current rental counts.",
    "Draft only — Have a vacancy in " +
      city +
      "? List your rentals for free on Keycove.net and give renters a direct way to find your properties. No Pro subscription required.",
    f.invitations +
      " invitations on file, " +
      f.matchedListings +
      " matching public listings. " +
      (f.invitations
        ? (Number(f.matchedListings) / Number(f.invitations)).toFixed(2) +
          " active listings per invitation. "
        : "") +
      "Office AI requests this round · 0.",
    String(f.checks) + (risk ? ". Inspect the production checks below." : "."),
    f.openSupport +
      " open support tickets. " +
      (f.openSupport
        ? "Review the queue before new outreach."
        : "No open tickets at last check.") +
      " " +
      f.recordedReplies +
      " replies recorded in the last outreach register. Check Gmail separately.",
    f.openRepairs +
      " open repair orders. " +
      f.rentalsWithoutPhotos +
      " active rentals without photos on file. Review these before advertising.",
    run.desks.slice(0, 6).filter(d => d.state === "ready").length +
      " of 6 department reports received. " +
      (failures ? failures + " missing. " : "") +
      priority,
    f.publicRentals +
      " public rentals and " +
      f.publicPurchaseOffers +
      " purchase offers. " +
      (run.desks[6].state === "ready"
        ? run.desks[6].text
        : "Chief of Staff report missing."),
  ];
  return reports[i];
}
export async function cycle(db: Db, collect = facts, think = write) {
  const slot = Math.floor(Date.now() / interval),
    token = randomUUID();
  const [current] = await db
    .select({ done: runs.done })
    .from(runs)
    .where(eq(runs.slot, slot));
  if (current?.done) return;
  let run: OfficeRun = {
    started: Date.now(),
    facts: {},
    desks: desks.map(() => ({ state: "queued" })),
    events: [],
  };
  await db
    .insert(runs)
    .values({ slot, token, body: JSON.stringify(run) })
    .onDuplicateKeyUpdate({ set: { slot } });
  const [row] = await db.select().from(runs).where(eq(runs.slot, slot));
  if (row.done) return;
  if (row.token !== token) {
    const [got] = await db
      .update(runs)
      .set({ token, touched: sql`CURRENT_TIMESTAMP` })
      .where(
        and(
          eq(runs.slot, slot),
          eq(runs.token, row.token),
          eq(runs.done, 0),
          sql`${runs.touched} < CURRENT_TIMESTAMP - INTERVAL 2 MINUTE`
        )
      );
    if (!got.affectedRows) return;
    const [latest] = await db.select().from(runs).where(eq(runs.slot, slot));
    run = JSON.parse(latest.body);
  }
  const save = async () => {
    const [result] = await db
      .update(runs)
      .set({
        body: JSON.stringify(run),
        touched: sql`CURRENT_TIMESTAMP`,
        done: run.finished ? 1 : 0,
      })
      .where(and(eq(runs.slot, slot), eq(runs.token, token)));
    if (!result.affectedRows) throw Error("expired");
  };
  if (!Object.keys(run.facts).length) {
    run.facts = await collect(db);
    await save();
  }
  for (let i = 0; i < desks.length; i++) {
    const d = run.desks[i];
    if (d.end) continue;
    const event = (message: string) =>
      run.events.push({ at: Date.now(), desk: i, message });
    if (d.start) {
      event("Recovered interrupted assignment");
    }
    d.start = Date.now();
    d.state = "working";
    event("Started assignment");
    await save();
    try {
      d.text = await think(i, run);
      d.state = "ready";
      event("Report to " + destination(i));
    } catch {
      d.state = "failed";
      d.text = "Report unavailable. Next cycle will retry.";
      event("Report failed");
    }
    d.end = Date.now();
    await save();
  }
  run.finished = Date.now();
  await save();
  console.info(
    "[Keycove Office] cycle complete",
    slot,
    "reports",
    run.desks.filter(d => d.state === "ready").length
  );
}
export function startOffice() {
  let busy = false,
    completed = -1;
  const tick = async () => {
    const slot = Math.floor(Date.now() / interval);
    if (busy || completed === slot) return;
    busy = true;
    try {
      const db = await getDb();
      if (db) {
        await cycle(db);
        const [row] = await db
          .select({ done: runs.done })
          .from(runs)
          .where(eq(runs.slot, slot));
        if (row?.done) completed = slot;
      }
    } catch {
      console.warn("[Keycove Office] cycle unavailable. Will retry.");
    } finally {
      busy = false;
    }
  };
  setTimeout(tick, 75000).unref();
  setInterval(tick, 90000).unref();
}
