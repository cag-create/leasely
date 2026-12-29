import { verify } from "node:crypto";
import { z } from "zod";
import { count, desc, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { adminProcedure, publicProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import {
  marketplaceListings,
  buyerOffers,
  teamReports,
} from "../drizzle/schema";

const key = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAGjtYb9waoRdT8wftnl4W99dwiB9AT3DPWdeWRwHG2vQ=
-----END PUBLIC KEY-----`;
const total = z.number().int().min(0).max(10000000);
const snapshot = z
  .object({
    company: z.literal("Keycove"),
    time: z.number().int(),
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
    return {
      rentals: rentals[0].n,
      offers: offers[0].n,
      latest: reports[0] ?? null,
      history: reports
        .filter((r, i) => i > 0 && reports[i - 1].time !== r.time)
        .slice(0, 6)
        .map(({ time, note }) => ({ time, note })),
    };
  }),
});
