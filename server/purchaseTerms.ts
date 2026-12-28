import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { and, eq, isNull, gt, lte, or } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import {
  purchaseQuotes as q,
  purchaseResponses as a,
  buyerRequests as r,
  buyerOffers as o,
} from "../drizzle/schema";
import { proposal, type Proposal } from "../shared/purchaseTerms";
import { pro, database, ownedOffer } from "./buyers";
import { publicProcedure, router } from "./_core/trpc";
import { sendEmail } from "./_core/email";
import { getUserById } from "./db";
import { throttle } from "./portalAccess";
const token = z.string().regex(/^[a-f0-9]{64}$/);
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const origin = process.env.VITE_APP_URL ?? "https://keycove.net";
const unavailable = () =>
  new TRPCError({
    code: "NOT_FOUND",
    message: "This link is expired, withdrawn or already answered.",
  });
const valid = (value: string) =>
  and(eq(a.digest, hash(value)), isNull(a.answer), gt(a.expires, new Date()));
const id = z.number().int().positive();
async function current(code: string, owner: number) {
  const db = await database();
  const [row] = await db
    .select({
      title: o.title,
      kind: o.kind,
      price: q.price,
      down: q.down,
      bps: q.bps,
      months: q.months,
    })
    .from(q)
    .innerJoin(o, eq(o.code, q.offer))
    .where(and(eq(o.owner, owner), eq(q.offer, code)));
  return row ? proposal(row) : null;
}
export const purchaseTerms = router({
  status: pro.input(z.string().max(40)).query(async ({ ctx, input }) => {
    const owner = ctx.user.id;
    await ownedOffer(owner, input);
    const quote = await current(input, owner);
    if (!quote) return null;
    const responses = await (
      await database()
    )
      .select({
        id: a.requestId,
        sentAt: a.sentAt,
        expires: a.expires,
        answeredAt: a.answeredAt,
        answer: a.answer,
        typedName: a.typedName,
        snapshot: a.snapshot,
      })
      .from(a)
      .where(and(eq(a.owner, owner), eq(a.offer, input)));
    return {
      quote,
      responses: responses.map(x => ({
        ...x,
        snapshot: JSON.parse(x.snapshot) as Proposal,
      })),
    };
  }),
  send: pro
    .input(
      z.object({
        code: z.string().max(40),
        id,
        email: z.string().email(),
        snapshot: z.string().max(3000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const owner = ctx.user.id;
      throttle("quote:" + owner, 25);
      const db = await database();
      const offer = await ownedOffer(owner, input.code);
      const quote = await current(input.code, owner);
      const [request] = await db
        .select()
        .from(r)
        .where(and(eq(r.id, input.id), eq(r.offer, input.code)));
      if (
        !quote ||
        offer.visibility === "paused" ||
        request?.reviewed !== 1 ||
        request.email !== input.email ||
        JSON.stringify(quote) !== input.snapshot
      )
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "Review the application and verify the current terms before sending.",
        });
      const key = randomBytes(32).toString("hex");
      const guard = and(
        eq(a.requestId, input.id),
        eq(a.owner, owner),
        isNull(a.answer)
      );
      await db.delete(a).where(and(guard, lte(a.expires, new Date())));
      try {
        await db
          .insert(a)
          .values({
            owner,
            requestId: input.id,
            recipient: request.email,
            offer: input.code,
            snapshot: JSON.stringify(quote),
            digest: hash(key),
            expires: new Date(Date.now() + 7 * 86400000),
          });
      } catch {
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "Could not create a new link. Refresh to check for a prior response or pending request.",
        });
      }
      const sent = await sendEmail({
        to: request.email,
        subject: "Keycove • Review your proposed purchase terms",
        html:
          "<p>The seller has shared proposed purchase terms for your review. Use this private link within seven days. Please do not forward it.</p><a href='" +
          origin +
          "/review-purchase#" +
          key +
          "'>Review terms and respond</a><p>No signature or payment is required.</p>",
      }).catch(() => false);
      if (!sent) {
        await db.delete(a).where(and(guard, eq(a.digest, hash(key))));
        throw new TRPCError({
          code: "SERVICE_UNAVAILABLE",
          message: "Email failed. Please retry.",
        });
      }
    }),
  withdraw: pro.input(id).mutation(async ({ ctx, input }) => {
    await (await database())
      .delete(a)
      .where(
        and(eq(a.owner, ctx.user.id), eq(a.requestId, input), isNull(a.answer))
      );
  }),
  open: publicProcedure.input(token).mutation(async ({ ctx, input }) => {
    throttle("terms:" + ctx.req.ip, 60);
    const [record] = await (await database())
      .select({ snapshot: a.snapshot })
      .from(a)
      .where(valid(input));
    if (!record) throw unavailable();
    return JSON.parse(record.snapshot) as Proposal;
  }),
  respond: publicProcedure
    .input(
      z.object({
        key: token,
        name: z.string().trim().min(2).max(160),
        answer: z.enum(["agree", "discuss", "decline"]),
        confirmed: z.literal(true),
      })
    )
    .mutation(async ({ ctx, input }) => {
      throttle("response:" + ctx.req.ip, 30);
      const db = await database();
      const [record] = await db
        .select({ owner: a.owner })
        .from(a)
        .where(valid(input.key));
      if (!record) throw unavailable();
      const [result] = await db
        .update(a)
        .set({
          typedName: input.name,
          answer: input.answer,
          answeredAt: new Date(),
          digest: null,
        })
        .where(valid(input.key));
      if (result.affectedRows !== 1) throw unavailable();
      try {
        const owner = await getUserById(record.owner);
        if (owner?.email)
          await sendEmail({
            to: owner.email,
            subject: "Keycove • Buyer responded to purchase terms",
            html:
              "<p>A buyer responded to your proposal.</p><a href='" +
              origin +
              "/buyers'>View the recorded response</a>",
          });
      } catch {
        console.warn("Could not notify owner of buyer response");
      }
      return { saved: true };
    }),
});
