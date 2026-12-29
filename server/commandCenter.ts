import {leadershipRouter} from "./leadership";
import { officeView } from "./office";
import { healthReport } from "./productionChecks";
import { verify } from "node:crypto";
import { z } from "zod";
import { count, desc, eq, inArray, and, or, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { adminProcedure, publicProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import {
  users,
  marketplaceListings,
  buyerOffers,
  teamReports,
} from "../drizzle/schema";

const key = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAGjtYb9waoRdT8wftnl4W99dwiB9AT3DPWdeWRwHG2vQ=
-----END PUBLIC KEY-----`;
const total = z.number().int().min(0).max(10000000);
const stamp = z.number().int().positive().nullable();
const campaign = z
  .array(
    z
      .object({
        code: z.string().regex(/^KC-00[1-7]$/),
        name: z.string().min(1).max(90),
        email: z.string().email().nullable(),
        sentAt: stamp,
        replyAt: stamp,
        followedAt: stamp,
        status: z.enum([
          "held",
          "contact needed",
          "sent",
          "interested",
          "replied",
          "declined",
          "opted out",
          "bounced",
          "closed",
          "followed up",
        ]),
        confirmed: z
          .array(z.string().regex(/^\/(listing\/\d+|buy\/[a-zA-Z0-9_-]+)$/))
          .max(20),
      })
      .strict()
  )
  .length(7)
  .refine(rows => new Set(rows.map(r => r.code)).size === 7);
const snapshot = z
  .object({
    company: z.literal("Keycove"),
    time: z.number().int(),
    campaign: campaign.optional(),
    prospects: total,
    drafts: total,
    contacted: total,
    quotes: total,
    note: z.string().max(600),
    agents: z
      .array(
        z
          .object({
            role: z.string().max(60),
            boss: z.string().max(60),
            id: z.string().uuid(),
            state: z.enum([
              "completed",
              "inProgress",
              "blocked",
              "waiting",
              "failed",
              "interrupted",
            ]),
            at: z.number().int().nullable(),
            brief: z.string().max(400),
          })
          .strict()
      )
      .length(8),
  })
  .strict();
export const commandCenter = router({
  office: officeView,
  leadership: leadershipRouter,
  // This endpoint can append only a fresh, signed snapshot. It cannot read data.
  report: publicProcedure
    .input(
      z.object({ body: z.string().max(10000), signature: z.string().max(128) })
    )
    .mutation(async ({ input }) => {
      if (
        !verify(
          null,
          Buffer.from(input.body),
          key,
          Buffer.from(input.signature, "base64")
        )
      )
        throw new TRPCError({ code: "FORBIDDEN" });
      const data = snapshot.parse(JSON.parse(input.body));
      if (Math.abs(Date.now() - data.time) > 300000)
        throw new TRPCError({ code: "BAD_REQUEST" });
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.insert(teamReports).values({ report: input.body });
      return { accepted: true };
    }),
  view: adminProcedure.query(async () => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    return { monitor: healthReport(), ...(await readMarketplace(db)) };
  }),
});
export async function readMarketplace(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>
) {
  const [rentals, offers, history] = await Promise.all([
    db
      .select({ n: count() })
      .from(marketplaceListings)
      .where(eq(marketplaceListings.status, "active")),
    db
      .select({ n: count() })
      .from(buyerOffers)
      .where(eq(buyerOffers.visibility, "public")),
    db.select().from(teamReports).orderBy(desc(teamReports.id)).limit(30),
  ]);
  const reports = history
    .map(r => snapshot.parse(JSON.parse(r.report)))
    .sort((a, b) => b.time - a.time);
  // Preserve the last outreach register if another department sends a general update.
  const register = reports.find(x => x.campaign)?.campaign ?? [];
  const sent = register.filter(
    r => r.sentAt !== null && r.status !== "bounced"
  );
  const emails = sent.flatMap(r => (r.email ? [r.email] : []));
  const paths = sent.flatMap(r => r.confirmed);
  const leads = emails.length
    ? await db
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(and(eq(users.emailVerified, 1), inArray(users.email, emails)))
    : [];
  const ids = leads.map(l => l.id);
  const rentalIds = paths
    .filter(p => p.startsWith("/listing/"))
    .map(p => Number(p.split("/")[2]));
  const offerIds = paths
    .filter(p => p.startsWith("/buy/"))
    .map(p => p.split("/")[2]);
  const m = marketplaceListings,
    o = buyerOffers;
  const homes =
    ids.length || rentalIds.length
      ? await db
          .select({
            id: m.id,
            owner: m.userId,
            created: sql<number>`UNIX_TIMESTAMP(${m.createdAt}) * 1000`,
          })
          .from(m)
          .where(
            and(
              eq(m.status, "active"),
              or(inArray(m.userId, ids), inArray(m.id, rentalIds))
            )
          )
      : [];
  const sales =
    ids.length || offerIds.length
      ? await db
          .select({
            id: o.code,
            owner: o.owner,
            created: sql<number>`UNIX_TIMESTAMP(${o.created}) * 1000`,
          })
          .from(o)
          .where(
            and(
              eq(o.visibility, "public"),
              or(inArray(o.owner, ids), inArray(o.code, offerIds))
            )
          )
      : [];
  const listings = [
    ...homes.map(h => ({ ...h, path: "/listing/" + h.id })),
    ...sales.map(h => ({ ...h, path: "/buy/" + h.id })),
  ];
  const taken = new Set<string>();
  const outreach = register.map(row => {
    const owner = leads.find(
      u => u.email?.toLowerCase() === row.email?.toLowerCase()
    )?.id;
    const links = listings
      .filter(l => {
        if (
          !row.sentAt ||
          row.status === "bounced" ||
          Number(l.created) < row.sentAt ||
          taken.has(l.path)
        )
          return false;
        if (owner !== l.owner && !row.confirmed.includes(l.path)) return false;
        taken.add(l.path);
        return true;
      })
      .map(l => l.path);
    const { email, confirmed, ...info } = row;
    return { ...info, links };
  });
  return {
    outreach,
    rentals: rentals[0].n,
    offers: offers[0].n,
    latest: reports[0] ? { ...reports[0], campaign: undefined } : null,
    history: reports
      .filter((r, i) => i > 0 && reports[i - 1].time !== r.time)
      .slice(0, 6)
      .map(({ time, note }) => ({ time, note })),
  };
}
