import {note,schedule} from "../shared/amortization";
import { signing } from "./buyerSigning";
import { offerSnapshot } from "../shared/buyers";
import { PDFDocument } from "pdf-lib";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  buyerRequests as r,
  dealFiles as f,
  leaseAgreements as l,
} from "../drizzle/schema";
import { database, ownedOffer, pro } from "./buyers";
import { publicProcedure, router } from "./_core/trpc";
import { getTenantByEmail, getLeaseById } from "./db";
import { sendEmail } from "./_core/email";
import { throttle } from "./portalAccess";

const id = z.number().int().positive();
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const missing = () =>
  new TRPCError({
    code: "NOT_FOUND",
    message: "File unavailable or link expired.",
  });
const fields = {
  signedAt: f.signedAt,noteSchedule:f.noteSchedule,
  id: f.id,
  label: f.label,
  lease: f.lease,
  offer: f.offer,
  category: f.category,
  recipient: f.recipient,
  expires: f.expires,
  created: f.created,
};
const privateFields = {
  requestId: null,
  otpHash: null,
  otpUntil: null,
  recipient: null,
  accessDigest: null,
  expires: null,
};
const active = (owner: number, email: string) =>
  and(
    eq(f.owner, owner),
    eq(f.recipient, email),
    isNotNull(f.lease),
    isNotNull(f.accessDigest),
    eq(l.landlordUserId, owner),
    eq(l.tenantEmail, email)
  );
export async function portalFiles(owner: number, email: string) {
  return (await database())
    .select({ id: f.id, label: f.label, property: l.propertyAddress })
    .from(f)
    .innerJoin(l, eq(l.id, f.lease))
    .where(active(owner, email));
}
export async function portalFile(owner: number, email: string, key: number) {
  const [file] = await (
    await database()
  )
    .select({ content: f.content })
    .from(f)
    .innerJoin(l, eq(l.id, f.lease))
    .where(and(eq(f.id, key), active(owner, email)));
  if (!file) throw missing();
  return file;
}
export function checkPDF(content: string) {
  const raw = Buffer.from(content, "base64");
  if (
    raw.length > 5 * 1024 * 1024 ||
    raw.toString("base64") !== content ||
    !raw.subarray(0, 5).equals(Buffer.from("%PDF-")) ||
    !raw.subarray(-1024).includes("%%EOF") ||
    /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction)\b/.test(
      raw.toString("latin1")
    )
  )
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Choose a plain PDF up to 5 MB without scripts or embedded files.",
    });
}
export const dealFiles = router({
  ...signing,
  list: pro.query(async ({ ctx }) => {
    const db = await database();
    const files = await db
      .select(fields)
      .from(f)
      .where(eq(f.owner, ctx.user.id))
      .orderBy(desc(f.created));
    const leases = await db
      .select({
        id: l.id,
        address: l.propertyAddress,
        name: l.tenantName,
        email: l.tenantEmail,
      })
      .from(l)
      .where(eq(l.landlordUserId, ctx.user.id));
    return { files, leases };
  }),
  upload: pro
    .input(
      z.object({
        target: z.discriminatedUnion("type", [
          z.object({ type: z.literal("purchase"), code: z.string().max(40) }),
          z.object({ type: z.literal("lease"), id }),
        ]),
        label: z.string().trim().min(1).max(140),
        content: z.string().max(6990510),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const owner = ctx.user.id;
      throttle("pdf:" + owner, 30);
      checkPDF(input.content);
      const t = input.target;
      let category = "Rental lease";
      if (t.type === "purchase") {
        const offer = await ownedOffer(owner, t.code);
        const [approved] = await (
          await database()
        )
          .select({ id: r.id })
          .from(r)
          .where(and(eq(r.offer, t.code), eq(r.approvedBy, owner)))
          .limit(1);
        if (!approved)
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Approve the buyer application first.",
          });
        const pdf = await PDFDocument.load(
          Buffer.from(input.content, "base64")
        ).catch(() => null);
        if (!pdf?.getPageCount())
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Upload a readable, unencrypted contract.",
          });
        category = offer.kind + " contract";
      } else if ((await getLeaseById(t.id))?.landlordUserId !== owner)
        throw missing();
      await (await database()).insert(f).values({
        owner,
        category,
        label: input.label,
        content: input.content,
        ...(t.type === "lease" ? { lease: t.id } : { offer: t.code }),
      });
    }),
  download: pro.input(id).mutation(async ({ ctx, input }) => {
    const [row] = await (
      await database()
    )
      .select({ content: f.content, signedContent: f.signedContent })
      .from(f)
      .where(and(eq(f.owner, ctx.user.id), eq(f.id, input)));
    if (!row) throw missing();
    return { content: row.signedContent ?? row.content };
  }),
  revoke: pro.input(id).mutation(async ({ ctx, input }) => {
    await (
      await database()
    )
      .update(f)
      .set(privateFields)
      .where(
        and(eq(f.id, input), eq(f.owner, ctx.user.id), isNull(f.signedAt))
      );
  }),
  share: pro
    .input(z.object({ id, loan:note.optional(), buyer: id.optional(), email: z.string().email() }))
    .mutation(async ({ ctx, input }) => {
      const db = await database(),
        owner = ctx.user.id;
      throttle("share:" + owner, 25);
      const key = and(eq(f.id, input.id), eq(f.owner, owner));
      const [file] = await db.select(fields).from(f).where(key);
      if (!file) throw missing();
      const token = randomBytes(32).toString("hex"),
        accessDigest = digest(token);
      const base = process.env.VITE_APP_URL ?? "https://keycove.net";
      let href = base + "/tenant/login";
      if (file.offer && input.buyer) {
        const offer = await ownedOffer(owner, file.offer);
        if (offer.kind + " contract" !== file.category)
          throw new TRPCError({
            code: "CONFLICT",
            message: "Listing type changed. Upload a matching contract.",
          });
        const [request] = await db
          .select()
          .from(r)
          .where(and(eq(r.id, input.buyer), eq(r.offer, file.offer)));
        if (
          !request?.approvedAt ||
          request.approvedBy !== owner ||
          request.email !== input.email ||
          offer.visibility === "paused" ||
          (offer.terms.trim() && request.acceptedTerms !== offerSnapshot(offer))
        )
          throw new TRPCError({
            code: "CONFLICT",
            message: "An approved buyer with matching terms is required.",
          });
        href = base + "/buyer-document#" + token;
      } else if (file.lease && !input.buyer) {
        const lease = await getLeaseById(file.lease);
        if (
          !lease ||
          lease.landlordUserId !== owner ||
          lease.tenantEmail !== input.email
        )
          throw missing();
        if ((await getTenantByEmail(input.email))?.landlordUserId !== owner)
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Invite this tenant to your portal first.",
          });
      } else throw missing();
      if(input.loan){if(!file.offer)throw missing();schedule(input.loan)}
      const [changed] = await db
        .update(f)
        .set({
          recipient: input.email,
          requestId: input.buyer ?? null,noteSchedule:input.loan?JSON.stringify(input.loan):null,
          accessDigest,
          expires: file.offer ? new Date(Date.now() + 7 * 86400000) : null,
        })
        .where(and(key, isNull(f.recipient)));
      if (!changed.affectedRows)
        throw new TRPCError({
          code: "CONFLICT",
          message: "Revoke current access before sharing again.",
        });
      const sent = await sendEmail({
        to: input.email,
        subject: file.offer
          ? "Keycove • Purchase contract for signature"
          : "Keycove • Lease available in your portal",
        html:
          "<p>" +
          (file.offer
            ? "Your seller invited you to review and sign a purchase contract in your buyer portal. Verify your email with a one-time code. This private link expires in seven days. Do not forward it."
            : "A lease PDF is available in your tenant portal.") +
          "</p><a href='" +
          href +
          "'>" +
          (file.offer ? "Open buyer portal" : "Sign in to Keycove") +
          "</a><p>Opening the document does not sign it or authorize a payment.</p>",
      }).catch(() => false);
      if (!sent) {
        await db
          .update(f)
          .set(privateFields)
          .where(and(key, eq(f.accessDigest, accessDigest)));
        throw new TRPCError({
          code: "SERVICE_UNAVAILABLE",
          message: "Email failed. Sharing was cancelled.",
        });
      }
    }),
  receive: publicProcedure
    .input(z.string().regex(/^[a-f0-9]{64}$/))
    .mutation(async ({ ctx, input }) => {
      throttle("contract:" + ctx.req.ip, 40);
      const [row] = await (
        await database()
      )
        .select({ content: f.content })
        .from(f)
        .where(
          and(
            eq(f.accessDigest, digest(input)),
            isNotNull(f.offer),
            isNull(f.requestId),
            gt(f.expires, new Date())
          )
        );
      if (!row) throw missing();
      return row;
    }),
});
