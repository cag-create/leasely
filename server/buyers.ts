import {invitation} from "./applicantInvite";
import { buyerWork } from "./buyerWork";
import { knownPoint } from "./census";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { and, eq, desc, inArray } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { buyerOffers as o, buyerRequests as r } from "../drizzle/schema";
import { offerSnapshot, buyerFields, offerFields } from "../shared/buyers";
import { getDb, getUserSubscription } from "./db";
import { sendEmail } from "./_core/email";
import { throttle } from "./portalAccess";
import { escapeText } from "./actionQueue";

export async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
  return db;
}
export const pro = protectedProcedure.use(async ({ ctx, next }) => {
  if ((await getUserSubscription(ctx.user.id))?.tier !== "paid")
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Pro membership required.",
    });
  return next({ ctx });
});
const code = z.string().regex(/^[a-z0-9-]{6,40}$/);
const summary = { photos:o.photos, code: o.code, title: o.title, kind: o.kind, terms: o.terms };
export async function ownedOffer(owner: number, value: string) {
  const [offer] = await (
    await database()
  )
    .select()
    .from(o)
    .where(and(eq(o.owner, owner), eq(o.code, value)));
  if (!offer) throw new TRPCError({ code: "NOT_FOUND" });
  return offer;
}
const origin = process.env.VITE_APP_URL ?? "https://keycove.net";
export const buyers = router({
  browse: publicProcedure.query(async () =>
    (await database())
      .select(summary)
      .from(o)
      .where(eq(o.visibility, "public"))
      .orderBy(desc(o.created))
  ),
  get: publicProcedure.input(code).query(async ({ input }) => {
    const [offer] = await (
      await database()
    )
      .select(summary)
      .from(o)
      .where(and(eq(o.code, input), inArray(o.visibility, ["link", "public"])));
    if (!offer) throw new TRPCError({ code: "NOT_FOUND" });
    return { ...offer, point: knownPoint({ address: offer.title }) };
  }),
  submit: publicProcedure
    .input(
      buyerFields.extend({
        offer: code,
        consent: z.literal(true),
        accepted: z.literal(true).optional(),
        snapshot: z.string().max(8000).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      throttle("buy:" + ctx.req.ip, 12);
      const db = await database();
      const id = await db.transaction(async tx => {
        const [listing] = await tx
          .select()
          .from(o)
          .where(
            and(
              eq(o.code, input.offer),
              inArray(o.visibility, ["link", "public"])
            )
          )
          .for("update");
        if (!listing) throw new TRPCError({ code: "NOT_FOUND" });
        const { consent, accepted, snapshot, ...values } = input;
        const expected = listing.terms.trim()
          ? offerSnapshot(listing)
          : undefined;
        if (snapshot !== expected || (expected && !accepted))
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "Review the current purchase terms and confirm your agreement before submitting.",
          });
        const [created] = await tx.insert(r).values({
          ...values,
          nextWork: new Date(Date.now() - 2000),
          acceptedTerms: expected ?? null,
          acceptedAt: expected ? new Date() : null,
        });
        return created.insertId;
      });
      void buyerWork(id).catch(() =>
        console.warn("Buyer work queued for retry")
      );
      return { received: true };
    }),
  mine: protectedProcedure.query(async ({ ctx }) => {
    const isPro = (await getUserSubscription(ctx.user.id))?.tier === "paid";
    const db = await database();
    const offers = await db
      .select()
      .from(o)
      .where(eq(o.owner, ctx.user.id))
      .orderBy(desc(o.created));
    const requests = offers.length
      ? await db
          .select()
          .from(r)
          .where(
            inArray(
              r.offer,
              offers.map(a => a.code)
            )
          )
          .orderBy(desc(r.created))
      : [];
    return {
      offers,
      requests: isPro ? requests : requests.map(row => ({ ...row, aiReview: null })),
      isPro,
    };
  }),
  save: protectedProcedure
    .input(offerFields.extend({ code: code.optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = await database();
      const { code, ...fields } = input;
      if (code) {
        await ownedOffer(ctx.user.id, code);
        await db
          .update(o)
          .set(fields)
          .where(and(eq(o.owner, ctx.user.id), eq(o.code, code)));
        return code;
      }
      const key = randomBytes(15).toString("hex");
      await db.insert(o).values({ ...fields, owner: ctx.user.id, code: key });
      return key;
    }),
  visibility: protectedProcedure
    .input(z.object({ code, visibility: z.enum(["link", "public", "paused"]) }))
    .mutation(async ({ ctx, input }) => {
      await ownedOffer(ctx.user.id, input.code);
      await (
        await database()
      )
        .update(o)
        .set({ visibility: input.visibility })
        .where(and(eq(o.code, input.code), eq(o.owner, ctx.user.id)));
    }),
  decide: pro
    .input(
      z.object({
        code,
        id: z.number().int().positive(),
        action: z.enum(["approve", "retry"]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const offer = await ownedOffer(ctx.user.id, input.code);
      const db = await database();
      const key = and(eq(r.offer, input.code), eq(r.id, input.id));
      const [row] = await db.select().from(r).where(key);
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      if (input.action === "retry") {
        throttle("retry-review:" + ctx.user.id, 15);
        if (!row.nextWork) {
          await db
            .update(r)
            .set({ nextWork: new Date(Date.now() - 2000), attempts: 0 })
            .where(key);
          await buyerWork(row.id);
        }
        return;
      }
      if (row.approvedAt) return;
      if (
        !row.reviewed ||
        offer.visibility === "paused" ||
        (offer.terms.trim() && row.acceptedTerms !== offerSnapshot(offer))
      )
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "Review the application and confirm current terms before approval.",
        });
      await db
        .update(r)
        .set({ approvedBy: ctx.user.id, approvedAt: new Date() })
        .where(key);
    }),
  review: protectedProcedure
    .input(z.object({ code, id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      await ownedOffer(ctx.user.id, input.code);
      await (
        await database()
      )
        .update(r)
        .set({ reviewed: 1 })
        .where(and(eq(r.offer, input.code), eq(r.id, input.id)));
    }),
  invite: pro
    .input(z.object({ code, email: buyerFields.shape.email }))
    .mutation(async ({ ctx, input }) => {
      const offer = await ownedOffer(ctx.user.id, input.code);
      if (offer.visibility === "paused")
        throw new TRPCError({ code: "PRECONDITION_FAILED" });
      throttle("buyer-invite:" + ctx.user.id, 30);
      const sent = await sendEmail({
        to: input.email,
        subject: "Keycove buyer application",
        html:
          "<h2>" +
          escapeText(offer.title) +
          "</h2><p>Share your proposed down payment, monthly budget, income and preferred purchase terms. No credit score is requested. This is an inquiry and does not commit you to a purchase.</p><a href='" +
          origin +
          "/buy/" +
          offer.code +
          "'>Open buyer application</a>"+invitation,
      });
      if (!sent)
        throw new TRPCError({
          code: "SERVICE_UNAVAILABLE",
          message: "Email unavailable. Copy the link instead.",
        });
    }),
});
