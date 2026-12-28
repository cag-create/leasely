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
    accounts = {
      retrieve: async () => ({
        id: "acct_RedRock",
        charges_enabled: true,
        payouts_enabled: true,
        capabilities: {
          card_payments: "active",
          us_bank_account_ach_payments: "active",
        },
      }),
    };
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
  vi.stubEnv("OWNER_EMAIL", "owner@example.org");
  vi.spyOn(db, "getUserById").mockResolvedValue({
    role: "user",
    email: "other@example.org",
  } as any);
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
it("pauses Pro sales", async () => {
  setup();
  vi.mocked(db.getUserSubscription).mockResolvedValue(undefined);
  await expect(caller.marketplace.createProCheckout()).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  expect(create).not.toHaveBeenCalled();
});
it("charges Red Rock directly without transfers or app fees and fails closed on configuration loss", async () => {
  setup();
  vi.mocked(db.getUserById).mockResolvedValue({
    role: "admin",
    email: "owner@example.org",
    emailVerified: 1,
  } as any);
  vi.mocked(db.getUserSubscription).mockResolvedValue({
    tier: "paid",
    stripeConnectStatus: "active",
    stripeConnectAccountId: "acct_RedRock",
  } as any);
  vi.stubEnv("STRIPE_CONNECT_CLIENT_ID", "ca_123")
    .stubEnv("REDROCK_STRIPE_ACCOUNT_ID", "acct_RedRock")
    .stubEnv("STRIPE_SECRET_KEY", "sk_live_fixture");
  const { token } = await caller.crm.getRentLink({ crmTenantId: 7 });
  const pay = () =>
    caller.marketplace.createCrmRentPaymentSession({
      token,
      amountDollars: 1500,
      rentPeriodId: 8,
    });
  await expect(pay()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  expect(create).not.toHaveBeenCalled();
  vi.stubEnv("STRIPE_RENT_WEBHOOK_SECRET", "whsec_fixture");
  await pay();
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({ mode: "payment" }),
    { stripeAccount: "acct_RedRock" }
  );
  expect(create.mock.calls[0][0].payment_intent_data).not.toHaveProperty(
    "application_fee_amount"
  );
  expect(create.mock.calls[0][0].payment_intent_data).not.toHaveProperty(
    "transfer_data"
  );
});

it("standalone Redrock checkout requires a restricted key, uses no platform account header, and never falls back", async () => {
  setup();
  vi.mocked(db.getUserById).mockResolvedValue({
    role: "admin",
    email: "owner@example.org",
    emailVerified: 1,
  } as any);
  vi.mocked(db.getUserSubscription).mockResolvedValue({
    tier: "paid",
    stripeConnectStatus: "active",
    stripeConnectAccountId: "acct_RedRock",
  } as any);
  vi.stubEnv("REDROCK_STANDALONE", "1")
    .stubEnv("REDROCK_STRIPE_ACCOUNT_ID", "acct_RedRock")
    .stubEnv("STRIPE_SECRET_KEY", undefined);
  const { token } = await caller.crm.getRentLink({ crmTenantId: 7 });
  const pay = () =>
    caller.marketplace.createCrmRentPaymentSession({
      token,
      amountDollars: 1500,
      rentPeriodId: 8,
    });
  await expect(pay()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  expect(create).not.toHaveBeenCalled();
  vi.stubEnv("REDROCK_WEBHOOK_SECRET", "whsec_fixture").stubEnv(
    "REDROCK_STRIPE_SECRET_KEY",
    "rk_live_fixture"
  );
  await pay();
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({ mode: "payment" }),
    { maxNetworkRetries: 1 }
  );
  expect(create.mock.calls[0][0].payment_intent_data).not.toHaveProperty(
    "application_fee_amount"
  );
  expect(create.mock.calls[0][0].payment_intent_data).not.toHaveProperty(
    "transfer_data"
  );
});
