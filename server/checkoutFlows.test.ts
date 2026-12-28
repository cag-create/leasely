import { expect, it, vi, afterEach } from "vitest";
import { appRouter } from "./routers";
import * as db from "./db";
import * as settlement from "./rentSettlement";
import type { TrpcContext } from "./_core/context";

const create = vi.hoisted(() =>
  vi.fn(async (_payload: any) => ({
    id: "cs_test_fixture",
    url: "https://checkout.stripe.test/local",
  }))
);
vi.mock("stripe", () => ({
  default: class {
    checkout = { sessions: { create } };
  },
}));
const caller = appRouter.createCaller({
  user: { id: 23, email: "landlord@example.org" },
} as TrpcContext);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  create.mockClear();
});
function setup() {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_simulated");
  vi.stubEnv("JWT_SECRET", "fixture");
  vi.spyOn(db, "getUserSubscription").mockResolvedValue({
    tier: "paid",
    stripeConnectStatus: "active",
    stripeConnectAccountId: "acct_test_owner",
  } as any);
  vi.spyOn(db, "getCrmTenantById").mockResolvedValue({
    id: 7,
    userId: 23,
    crmPropertyId: 9,
    email: "alex@example.org",
    status: "active",
  } as any);
  vi.spyOn(db, "getCrmPropertyById").mockResolvedValue({
    id: 9,
    address: "14 Sample Drive",
  } as any);
  vi.spyOn(db, "createPaymentRecord").mockResolvedValue(34);
  vi.spyOn(db, "updatePaymentStatus").mockResolvedValue();
  vi.spyOn(settlement, "rentOptions").mockResolvedValue([
    { id: 8, period: "2026-12", amount: 150000 },
  ]);
}
it("connects private checkout to the right landlord, tenant and chosen period", async () => {
  setup();
  const { token } = await caller.crm.getRentLink({ crmTenantId: 7 });
  await caller.marketplace.createCrmRentPaymentSession({
    token,
    amountDollars: 1500,
    rentPeriodId: 8,
  });
  expect(create.mock.calls[0][0]).toMatchObject({
    mode: "payment",
    customer_email: "alex@example.org",
    payment_intent_data: { transfer_data: { destination: "acct_test_owner" } },
    metadata: { leaselyPaymentId: "34", rentPeriodId: "8" },
  });
  expect(db.updatePaymentStatus).toHaveBeenCalledWith(
    34,
    "pending",
    "cs_test_fixture",
    undefined
  );
});
it("blocks stale payment amounts before opening checkout", async () => {
  setup();
  const { token } = await caller.crm.getRentLink({ crmTenantId: 7 });
  await expect(
    caller.marketplace.createCrmRentPaymentSession({
      token,
      amountDollars: 1200,
      rentPeriodId: 8,
    })
  ).rejects.toMatchObject({ code: "CONFLICT" });
  expect(create).not.toHaveBeenCalled();
});
it("blocks duplicate Pro purchase", async () => {
  setup();
  await expect(caller.marketplace.createProCheckout()).rejects.toMatchObject({
    code: "CONFLICT",
  });
  expect(create).not.toHaveBeenCalled();
});
it("sends a free landlord to subscription checkout with their own ID", async () => {
  setup();
  vi.mocked(db.getUserSubscription).mockResolvedValue(undefined);
  await caller.marketplace.createProCheckout();
  expect(create.mock.calls[0][0]).toMatchObject({
    mode: "subscription",
    client_reference_id: "23",
    subscription_data: { metadata: { user_id: "23", product: "keycove_pro" } },
  });
});
