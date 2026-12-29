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
export async function facts(db: Db) {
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
    priority + " Check unresolved items again next hour.",
  ];
  return reports[i];
}
// Private room messages are generated only after the departmental reports.
// Only the admin office endpoint reads the room. Never include it in signed outreach snapshots.
export function leadership(
  run: OfficeRun,
  previous: OfficeRun["leadership"] = [],
  now = Date.now()
) {
  type Room = NonNullable<OfficeRun["leadership"]>[number];
  const rooms: Room[] = [];
  const f = run.facts;
  const items: [
    string,
    string,
    Room["messages"][number]["by"],
    string,
    string,
  ][] = [];
  if (f.checks === "Unavailable" || String(f.checks).includes("failed"))
    items.push([
      "Service reliability",
      String(f.checks),
      "CEO",
      "Review site health before promoting the marketplace.",
      "Check for recovery at the next probe. Escalate persistent failures to Chad.",
    ]);
  const missing = run.desks.filter(d => d.state === "failed").length;
  if (missing)
    items.push([
      "Missing reports",
      missing + " incomplete reports",
      "Chief of Staff",
      "Check missing handoffs before using this briefing.",
      "Review failed desks next round.",
    ]);
  if (f.openRepairs)
    items.push([
      "Repairs",
      f.openRepairs + " open repair orders",
      "COO",
      "Review unresolved maintenance requests.",
      "Check urgency and contractor assignment.",
    ]);
  if (f.openSupport)
    items.push([
      "Support queue",
      f.openSupport + " open tickets",
      "COO",
      "Review unresolved support requests.",
      "Check the oldest open request first.",
    ]);
  if (f.rentalsWithoutPhotos)
    items.push([
      "Listing quality",
      f.rentalsWithoutPhotos + " public rentals without photos",
      "Chief of Staff",
      "Review listing completeness.",
      "Confirm photo availability with the listing owner before promotion.",
    ]);
  for (const [topic, signal, by, focus, action] of items) {
    const prior = previous.find(r => r.topic === topic && !r.resolved);
    if (prior?.signal === signal) {
      rooms.push(prior);
      continue;
    }
    const messages: Room["messages"] = [
      ...(prior?.messages ?? []),
      { by, text: signal + ". " + focus, at: now },
    ];
    if (by !== "COO") messages.push({ by: "COO", text: action, at: now });
    if (by !== "Chief of Staff")
      messages.push({
        by: "Chief of Staff",
        text:
          by === "COO"
            ? action
            : "Include this issue in the next operating review.",
        at: now,
      });
    if (by !== "CEO")
      messages.push({
        by: "CEO",
        text: "Keep this open until the hourly check clears it. Flag any increase for Chad.",
        at: now,
      });
    rooms.push({
      topic,
      signal,
      opened: prior?.opened ?? now,
      messages: messages.slice(-15),
    });
  }
  for (const prior of previous)
    if (!prior.resolved && !rooms.some(r => r.topic === prior.topic))
      rooms.push({
        ...prior,
        resolved: now,
        messages: [
          ...prior.messages,
          {
            by: "COO",
            text: "The latest check no longer shows this issue. Closing this thread.",
            at: now,
          },
        ],
      });
  return rooms;
}
async function previousRooms(db: Db, slot: number) {
  const [prior] = await db
    .select({ body: runs.body })
    .from(runs)
    .where(and(lt(runs.slot, slot), eq(runs.done, 1)))
    .orderBy(desc(runs.slot))
    .limit(1);
  return prior ? (JSON.parse(prior.body) as OfficeRun).leadership : undefined;
}
export async function cycle(db: Db, collect = facts, think = write) {
  const slot = Math.floor(Date.now() / interval),
    token = randomUUID();
  const [current] = await db
    .select({ done: runs.done, body: runs.body, token: runs.token })
    .from(runs)
    .where(eq(runs.slot, slot));
  if (current?.done) {
    const old = JSON.parse(current.body) as OfficeRun;
    if (old.desks.length === 8) {
      const at = Date.now();
      old.desks.push({
        state: "ready",
        start: at,
        end: at,
        text: await write(8, old),
      });
      old.events.push(
        { desk: 8, at, message: "Started assignment" },
        { desk: 8, at, message: "Report to CEO" }
      );
      old.leadership = leadership(old, await previousRooms(db, slot));
      old.finished = Date.now();
      await db
        .update(runs)
        .set({
          body: JSON.stringify(old),
          token,
          touched: sql`CURRENT_TIMESTAMP`,
        })
        .where(and(eq(runs.slot, slot), eq(runs.token, current.token)));
      console.info(
        "[Keycove Office] leadership room ready",
        slot,
        "reports",
        old.desks.length
      );
    }
    return;
  }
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
  if (run.desks.length === 8) run.desks.push({ state: "queued" });
  for (const i of [0, 1, 2, 3, 4, 5, 8, 6, 7]) {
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
  run.leadership = leadership(run, await previousRooms(db, slot));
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
