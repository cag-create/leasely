import { z } from "zod";
import { and, desc, eq, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "./_core/trpc";
import { database } from "./buyers";
import { getUserById } from "./db";
import { sendEmail } from "./_core/email";
import { throttle } from "./portalAccess";
import {
  buyerOffers as o,
  buyerRequests as b,
  marketplaceListings as l,
  rentalApplications as r,
  applicationMessages as m,
} from "../drizzle/schema";

const ref = z.object({
  kind: z.enum(["buyer", "rental"]),
  id: z.number().int().positive(),
});
const normalize = (s: string) => s.trim().toLowerCase();
import { origin, invitation } from "./applicantInvite";
const verified = protectedProcedure.use(({ ctx, next }) => {
  if (!ctx.user.emailVerified || !ctx.user.email)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Verify your email to open messages.",
    });
  return next({
    ctx: { ...ctx, user: { ...ctx.user, email: normalize(ctx.user.email) } },
  });
});
async function resolve(
  input: z.infer<typeof ref>,
  user: { id: number; email: string }
) {
  const db = await database();
  const [row] =
    input.kind === "buyer"
      ? await db
          .select({ owner: o.owner, email: b.email })
          .from(b)
          .innerJoin(o, eq(o.code, b.offer))
          .where(eq(b.id, input.id))
      : await db
          .select({ owner: r.landlordUserId, email: r.applicantEmail })
          .from(r)
          .where(eq(r.id, input.id));
  if (!row || (user.id !== row.owner && user.email !== normalize(row.email)))
    throw new TRPCError({ code: "NOT_FOUND" });
  return {
    db,
    owner: row.owner,
    participant: normalize(row.email),
    fromOwner: user.id === row.owner,
  };
}
export const applicantInbox = router({
  mine: verified.query(async ({ ctx }) => {
    const db = await database(),
      email = ctx.user.email;
    const buyers = await db
      .select({
        id: b.id,
        title: o.title,
        email: b.email,
        approved: b.approvedAt,
      })
      .from(b)
      .innerJoin(o, eq(o.code, b.offer))
      .where(eq(b.email, email))
      .orderBy(desc(b.id));
    const rentals = await db
      .select({
        id: r.id,
        title: l.title,
        email: r.applicantEmail,
        status: r.status,
      })
      .from(r)
      .leftJoin(l, and(eq(l.id, r.listingId), eq(l.userId, r.landlordUserId)))
      .where(eq(r.applicantEmail, email))
      .orderBy(desc(r.id));
    return [
      ...buyers
        .filter(a => normalize(a.email) === email)
        .map(a => ({
          kind: "buyer" as const,
          id: a.id,
          title: a.title,
          status: a.approved ? "Approved" : "Received",
        })),
      ...rentals
        .filter(a => normalize(a.email) === email)
        .map(a => ({
          kind: "rental" as const,
          id: a.id,
          title: a.title || "Rental application",
          status: a.status.replace(/_/g, " "),
        })),
    ];
  }),
  read: verified.input(ref).query(async ({ ctx, input }) => {
    const { db, owner, participant, fromOwner } = await resolve(
      input,
      ctx.user
    );
    const rows = await db
      .select({ id: m.id, body: m.body, sent: m.sent, fromOwner: m.fromOwner })
      .from(m)
      .where(
        and(
          eq(m.kind, input.kind),
          eq(m.applicationId, input.id),
          eq(m.owner, owner),
          sql`binary ${m.participant} = ${participant}`
        )
      )
      .orderBy(m.id);
    return rows.map(({ fromOwner: sender, ...row }) => ({
      ...row,
      mine: !!sender === fromOwner,
    }));
  }),
  send: verified
    .input(ref.extend({ body: z.string().trim().min(1).max(2000) }))
    .mutation(async ({ ctx, input }) => {
      const { db, owner, participant, fromOwner } = await resolve(
        input,
        ctx.user
      );
      throttle("app-message:" + ctx.user.id, 30);
      await db
        .insert(m)
        .values({
          kind: input.kind,
          applicationId: input.id,
          owner,
          participant,
          fromOwner: Number(fromOwner),
          body: input.body,
        });
      let notified = false;
      try {
        const recipient = fromOwner ? null : await getUserById(owner);
        const to = fromOwner
          ? participant
          : recipient?.emailVerified
            ? recipient.email
            : null;
        const href = fromOwner
          ? "/my-applications"
          : input.kind === "buyer"
            ? "/buyers"
            : "/applications";
        if (to)
          notified = !!(await sendEmail({
            to,
            subject: "New Keycove application message",
            html:
              "<p>You have a new " +
              input.kind +
              ' application message.</p><p><a href="' +
              origin +
              href +
              '">Open Keycove messages</a></p>' +
              (fromOwner
                ? invitation
                : "<p>Open application #" + input.id + " to reply.</p>"),
          }));
      } catch {
        /* Preserve the stored message if email is unavailable. */
      }
      return { notified };
    }),
});
