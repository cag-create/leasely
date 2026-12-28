import { describe, it, expect, vi, afterEach } from "vitest";
import { remaining, codeDigest, publicTenant, throttle } from "./portalAccess";
import { rentResult } from "./stripeWebhook";
import { appRouter } from "./routers";
import * as db from "./db";
import * as email from "./_core/email";
import type { TrpcContext } from "./_core/context";
const caller = appRouter.createCaller({
  req: { ip: "test" },
  user: { id: 7 },
} as TrpcContext);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
describe("tenant portal", () => {
  it("sends a one-use code to the invited address and rejects replay", async () => {
    vi.stubEnv("JWT_SECRET", "unit-test-only");
    const address = "test@example.org";
    vi.spyOn(db, "getTenantByEmail").mockResolvedValue({
      id: 9,
      email: address,
    } as any);
    const update = vi.spyOn(db, "updateTenantToken").mockResolvedValue();
    const send = vi.spyOn(email, "sendEmail").mockResolvedValue(true);
    await caller.tenant.sendLoginLink({ email: address });
    const message = send.mock.calls[0][0];
    expect(message.to).toBe(address);
    const code = message.html.match(/[0-9]{6}/)![0];
    expect(update.mock.calls[0][1]).toBe(codeDigest(9, code));
    expect(codeDigest(8, code)).not.toBe(codeDigest(9, code));
    vi.spyOn(db, "consumePortalCode")
      .mockResolvedValueOnce(true)
      .mockResolvedValue(false);
    const args = { email: address, token: code };
    const session = await caller.tenant.verifyToken(args);
    await expect(caller.tenant.verifyToken(args)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    vi.spyOn(db, "getTenantById").mockResolvedValue(undefined);
    await expect(
      caller.tenant.getPortalData({ sessionToken: session.token })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("does not expose codes in account details", () =>
    expect(
      publicTenant({
        accessToken: "hidden",
        tokenExpiresAt: new Date(),
        name: "A",
      })
    ).toEqual({ name: "A" }));
  it("limits repeated verification attempts", () => {
    throttle("limit", 1);
    expect(() => throttle("limit", 1)).toThrow();
  });
  it("checks listing ownership before inviting", async () => {
    vi.spyOn(db, "getUserSubscription").mockResolvedValue({
      tier: "paid",
    } as any);
    vi.spyOn(db, "getListingById").mockResolvedValue({ userId: 12 } as any);
    await expect(
      caller.tenant.inviteTenant({
        name: "Test",
        email: "test@example.org",
        listingId: 3,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("deducts partial payments without negative fees", () => {
    const record = {
      amountCents: 10000,
      lateFeeCents: 500,
      paidAmountCents: 4000,
    };
    expect(remaining(record)).toEqual({ rent: 6000, fee: 500 });
    expect(remaining({ ...record, paidAmountCents: 10200 })).toEqual({
      rent: 0,
      fee: 300,
    });
    expect(remaining({ ...record, paidAmountCents: 12000 })).toEqual({
      rent: 0,
      fee: 0,
    });
  });
  it("does not report unsettled bank payments as paid", () => {
    expect(rentResult("unpaid", "checkout.session.completed")).toBeNull();
    expect(rentResult("paid", "checkout.session.async_payment_succeeded")).toBe(
      "paid"
    );
    expect(rentResult("unpaid", "checkout.session.async_payment_failed")).toBe(
      "failed"
    );
  });
});
