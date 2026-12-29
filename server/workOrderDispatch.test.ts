import { expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { getDb, getWorkOrderById, upsertUserSubscription } from "./db";
import {
  users,
  userSubscriptions,
  vendors,
  workOrders,
  vendorDispatchRequests,
} from "../drizzle/schema";
import { appRouter } from "./routers";
import { ENV } from "./_core/env";
import { sendEmail } from "./_core/email";
vi.mock("./_core/email", async importOriginal => ({
  ...(await importOriginal<typeof import("./_core/email")>()),
  sendEmail: vi.fn(async () => false),
}));
vi.mock("ai", async importOriginal => ({
  ...(await importOriginal<typeof import("ai")>()),
  generateText: vi.fn(async () => ({ text: "Test summary" })),
}));

it.runIf(
  process.env.DATABASE_URL === "mysql://root@127.0.0.1:34791/keycove_test"
)(
  "checks ownership, signed links, delivery failure, bid approval and contractor stages without sending email or charges",
  async () => {
    const secret = ENV.cookieSecret;
    ENV.cookieSecret = "fixture-only-credential-unique-for-tests";
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
    const db = (await getDb())!;
    const uid = async () =>
      (
        await db
          .insert(users)
          .values({ openId: crypto.randomUUID(), emailVerified: 1 })
      )[0].insertId;
    const id = await uid(),
      other = await uid();
    const caller = (id: number) =>
      appRouter.createCaller({ user: { id, openId: "test" } } as any)
        .workOrders;
    const owner = caller(id),
      stranger = caller(other);
    const mail = vi.mocked(sendEmail);
    try {
      for (const userId of [id, other])
        await upsertUserSubscription({
          userId,
          tier: "paid",
          status: "active",
        });
      const add = async (userId: number, name: string) =>
        (
          await db
            .insert(vendors)
            .values({ userId, name, email: name + "@example.org" })
        )[0].insertId;
      const vendorId = await add(id, "Alpha"),
        second = await add(id, "Beta"),
        foreign = await add(other, "Charlie");
      const title = "Repair sink";
      await expect(
        owner.create({ vendorId: foreign, title })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      const { id: workOrderId, dispatched } = await owner.create({
        vendorId,
        title,
      });
      const status = async () =>
        (await getWorkOrderById(workOrderId, id))?.status;
      expect(dispatched).toBe(0);
      expect(await status()).toBe("open");
      await expect(
        stranger.update({ id: workOrderId, status: "resolved" })
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(
        owner.update({ id: workOrderId, status: "dispatched" } as any)
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      const search = {
        workOrderId,
        trade: "plumbing",
        city: "Memphis",
        state: "TN",
      };
      await expect(stranger.findVendor(search)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
      await owner.findVendor(search);
      expect(await status()).toBe("open");
      const [initial] = await owner.listBids({ workOrderId });
      expect(initial.status).toBe("no_response");
      await expect(
        stranger.resend({ dispatchId: initial.id })
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      mail.mockRejectedValueOnce(Error("offline"));
      expect(await owner.dispatchToAll({ workOrderId })).toMatchObject({
        dispatched: 0,
        failed: 2,
      });
      expect(await status()).toBe("open");
      mail.mockImplementation(async msg => msg.to === "Alpha@example.org");
      expect(await owner.dispatchToAll({ workOrderId })).toMatchObject({
        dispatched: 1,
        failed: 1,
      });
      expect(await status()).toBe("dispatched");
      const bids = await owner.listBids({ workOrderId });
      const sent = bids.find(b => b.status === "sent")!;
      const token = mail.mock.calls
        .find(([m]) => m.html.includes("/vendor/respond/" + sent.id + "#"))![0]
        .html.match(/#token=([\w.\-]+)/)![1];
      const ref = { dispatchId: sent.id, token };
      expect((await owner.getDispatchPublic(ref)).stage).toBe("respond");
      await expect(
        owner.getDispatchPublic({ dispatchId: sent.id } as any)
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(
        owner.getDispatchPublic({
          ...ref,
          dispatchId: bids.find(b => b.vendorId === second)!.id,
        })
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await owner.vendorRespond({ ...ref, action: "accept" });
      expect((await owner.getDispatchPublic(ref)).stage).toBe("quoted");
      await expect(
        owner.submitInspection({ ...ref, photos: [] })
      ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
      await expect(stranger.approveVendor(ref)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
      mail.mockResolvedValue(false);
      expect(await owner.approveVendor(ref)).toMatchObject({ notified: false });
      expect((await owner.getDispatchPublic(ref)).stage).toBe("inspect");
      await expect(owner.approveVendor(ref)).rejects.toMatchObject({
        code: "CONFLICT",
      });
      await owner.submitInspection({ ...ref, photos: [] });
      expect(await status()).toBe("in_progress");
      await owner.markComplete({
        ...ref,
        photos: ["https://example.org/photo.jpg"],
        invoiceUrl: "https://example.org/invoice.pdf",
        invoiceAmountCents: 4500,
      });
      await owner.approveCompletion(ref);
      await expect(
        owner.payVendor({ ...ref, amountCents: 4500 })
      ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
      expect((await owner.getDispatchPublic(ref)).dispatch.paymentStatus).toBe(
        "pending"
      );
      await owner.update({ id: workOrderId, status: "resolved" });
      await expect(owner.getDispatchPublic(ref)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
      await expect(owner.dispatchToAll({ workOrderId })).rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
      });
    } finally {
      vi.unstubAllEnvs();
      ENV.cookieSecret = secret;
      await db
        .delete(vendorDispatchRequests)
        .where(eq(vendorDispatchRequests.landlordUserId, id));
      await db.delete(workOrders).where(eq(workOrders.userId, id));
      await db.delete(vendors).where(inArray(vendors.userId, [id, other]));
      await db
        .delete(userSubscriptions)
        .where(inArray(userSubscriptions.userId, [id, other]));
      await db.delete(users).where(inArray(users.id, [id, other]));
    }
  },
  20000
);
