import { PDFDocument, StandardFonts } from "pdf-lib";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { dealFiles as f, buyerRequests as r } from "../drizzle/schema";
import { publicProcedure } from "./_core/trpc";
import { database } from "./buyers";
import { codeDigest, newCode, throttle } from "./portalAccess";
import { sendEmail } from "./_core/email";
import { notifySeller } from "./buyerWork";
import { signStatement } from "../shared/buyers";
const token = z.string().regex(/^[a-f0-9]{64}$/);
const hash = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");
const invalid = () =>
  new TRPCError({
    code: "FORBIDDEN",
    message: "Check your code or request a fresh invitation from the seller.",
  });
const active = (key: string) =>
  and(
    eq(f.accessDigest, hash(key)),
    isNotNull(f.requestId),
    gt(f.expires, new Date())
  );
export async function signedCopy(content: string, info: string[]) {
  const pdf = await PDFDocument.load(Buffer.from(content, "base64"));
  const page = pdf.addPage([612, 792]),
    font = await pdf.embedFont(StandardFonts.Helvetica);
  const chars = new Set(font.getCharacterSet());
  let y = 740;
  for (const value of [
    "Keycove | Buyer electronic signature",
    ...info,
    signStatement,
  ]) {
    const clean = Array.from(value, c =>
      chars.has(c.codePointAt(0)!) ? c : encodeURIComponent(c)
    ).join("");
    for (const line of clean.match(/.{1,74}/g) ?? []) {
      page.drawText(line, { x: 40, y, size: y === 740 ? 18 : 10, font });
      y -= 16;
    }
    y -= 10;
  }
  return pdf.saveAsBase64();
}
export const signing = {
  requestCode: publicProcedure.input(token).mutation(async ({ input, ctx }) => {
    throttle("buyer-code:" + ctx.req.ip, 15);
    const db = await database();
    const [file] = await db
      .select({ id: f.id, to: f.recipient })
      .from(f)
      .where(active(input));
    if (!file?.to) throw invalid();
    throttle("buyer-otp:" + file.id, 5);
    const code = newCode();
    await db
      .update(f)
      .set({
        otpHash: codeDigest(file.id, "buyer:" + code),
        otpUntil: new Date(Date.now() + 600000),
        failures: 0,
      })
      .where(active(input));
    if (
      !(await sendEmail({
        to: file.to,
        subject: "Keycove buyer portal code",
        html:
          "<p>Your buyer portal code is <b>" +
          code +
          "</b>. It expires in 10 minutes. Never share this code. If you did not request it, ignore this email.</p>",
      }))
    )
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message: "Email unavailable. Try again later.",
      });
  }),
  open: publicProcedure
    .input(z.object({ token, code: z.string().regex(/^\d{6}$/) }))
    .mutation(async ({ input, ctx }) => {
      throttle("buyer-open:" + ctx.req.ip, 30);
      const db = await database();
      const key = and(
        active(input.token),
        gt(f.otpUntil, new Date()),
        lt(f.failures, 5)
      );
      const [file] = await db.select().from(f).where(key);
      if (!file?.requestId || !file.otpHash) throw invalid();
      const guard = and(key, eq(f.otpHash, file.otpHash));
      if (file.otpHash !== codeDigest(file.id, "buyer:" + input.code)) {
        await db
          .update(f)
          .set({ failures: sql`${f.failures}+1` })
          .where(guard);
        throw invalid();
      }
      const session = randomBytes(32).toString("hex");
      const [change] = await db
        .update(f)
        .set({
          otpHash: hash(session),
          otpUntil: new Date(Date.now() + 1800000),
        })
        .where(guard);
      if (!change.affectedRows) throw invalid();
      return {
        session,
        label: file.label,noteSchedule:file.noteSchedule,
        content: file.signedContent ?? file.content,
        signedAt: file.signedAt,
        digest: hash(Buffer.from(file.content, "base64")),
      };
    }),
  sign: publicProcedure
    .input(
      z.object({
        token,
        session: token,
        digest: token,
        name: z.string().trim().min(2).max(160),
        agree: z.literal(true),
      })
    )
    .mutation(async ({ input, ctx }) => {
      throttle("buyer-sign:" + ctx.req.ip, 15);
      const db = await database();
      const key = () =>
        and(
          active(input.token),
          eq(f.otpHash, hash(input.session)),
          gt(f.otpUntil, new Date()),
          isNull(f.signedAt)
        );
      const [file] = await db.select().from(f).where(key());
      if (
        !file?.requestId ||
        !file.recipient ||
        hash(Buffer.from(file.content, "base64")) !== input.digest
      )
        throw invalid();
      const [buyer] = await db
        .select()
        .from(r)
        .where(
          and(
            eq(r.id, file.requestId),
            eq(r.offer, file.offer!),
            eq(r.approvedBy, file.owner),
            eq(r.email, file.recipient)
          )
        );
      if (
        !buyer ||
        buyer.name.trim().toLowerCase() !== input.name.toLowerCase()
      )
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Use your full name exactly as entered on the application.",
        });
      const signedAt = new Date();
      const signature = JSON.stringify({
        buyer: buyer.id,
        name: input.name,
        email: file.recipient,
        statement: signStatement,
        document: input.digest,
        signedAt,
      });
      const content = await signedCopy(file.content, [
        file.label,
        "Document " + file.id + " / Application " + buyer.id,
        "Buyer: " + input.name,
        "Email verified by code: " + file.recipient,
        "Signed at " + signedAt.toISOString(),
        "Original PDF SHA-256",
        input.digest,
      ]);
      const [result] = await db
        .update(f)
        .set({
          signature,
          signedAt,
          signedContent: content,
          otpHash: null,
          otpUntil: null,
        })
        .where(key());
      if (!result.affectedRows) throw invalid();
      await notifySeller(
        file.owner,
        "Buyer signed your Keycove contract",
        "/agreements",
        file.label
      ).catch(() => false);
      return { content, signedAt };
    }),
};
