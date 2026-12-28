import { expect, it, vi } from "vitest";
import { applicantInbox } from "./applicantInbox";
import { database } from "./buyers";
import { buyerRequests, rentalApplications } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { sendEmail } from "./_core/email";
vi.mock("./_core/email", () => ({ sendEmail: vi.fn(async () => true) }));
const actor = (id: number, email: string, emailVerified = 1) =>
  applicantInbox.createCaller({ user: { id, email, emailVerified } } as any);
it("blocks unverified readers and senders before looking up applications", async () => {
  const u = actor(12, "reader@example.org", 0);
  await expect(u.mine()).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(u.read({ kind: "buyer", id: 1 })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  await expect(
    u.send({ kind: "rental", id: 1, body: "test" })
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(sendEmail).not.toHaveBeenCalled();
});
it("rejects empty messages", async () => {
  await expect(
    actor(12, "reader@example.org").send({ kind: "buyer", id: 1, body: "   " })
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
});
it.runIf(
  process.env.DATABASE_URL === "mysql://root@127.0.0.1:34791/keycove_test"
)(
  "isolates local buyer and rental conversations and keeps content out of email",
  async () => {
    const db = await database();
    const [b] = await db
      .select()
      .from(buyerRequests)
      .where(eq(buyerRequests.id, 1));
    const [r] = await db
      .select()
      .from(rentalApplications)
      .where(eq(rentalApplications.id, 1));
    const owner = actor(1, "manager@example.org"),
      other = actor(78, "unrelated@example.invalid");
    for (const kind of ["buyer", "rental"] as const) {
      const applicant = actor(
        77,
        (kind === "buyer" ? b.email : r.applicantEmail).toUpperCase()
      );
      const ref = { kind, id: 1 };
      expect(await applicant.mine()).toContainEqual(
        expect.objectContaining(ref)
      );
      await expect(other.read(ref)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
      await expect(
        other.send({ ...ref, body: "unauthorized" })
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      const body = "private " + kind + Date.now();
      expect((await owner.send({ ...ref, body })).notified).toBe(true);
      expect(JSON.stringify(vi.mocked(sendEmail).mock.calls)).not.toContain(
        body
      );
      expect((await applicant.read(ref)).at(-1)).toMatchObject({
        mine: false,
        body,
      });
      await applicant.send({ ...ref, body: "Reply " + kind });
      expect((await owner.read(ref)).at(-1)).toMatchObject({
        mine: false,
        body: "Reply " + kind,
      });
    }
  }
);
