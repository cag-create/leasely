import { validRentEvent } from "./directRent";
import { expect, it, afterEach, vi } from "vitest";
import {
  eligibleDestination,
  existingAccountConfig,
  isPlatformOwner,
} from "./ownerStripe";
afterEach(() => vi.unstubAllEnvs());
it("requires the configured administrator", () => {
  vi.stubEnv("OWNER_EMAIL", "owner@example.org");
  expect(isPlatformOwner({ email: "owner@example.org", role: "admin" })).toBe(
    true
  );
  expect(isPlatformOwner({ email: "other@example.org", role: "admin" })).toBe(
    false
  );
  expect(isPlatformOwner({ email: "owner@example.org", role: "user" })).toBe(
    false
  );
});
it("rejects test credentials and the platform as recipient", () => {
  vi.stubEnv("STRIPE_RENT_WEBHOOK_SECRET", "whsec_fixture")
    .stubEnv("STRIPE_CONNECT_CLIENT_ID", "ca_123")
    .stubEnv("REDROCK_STRIPE_ACCOUNT_ID", "acct_A")
    .stubEnv("STRIPE_PLATFORM_ACCOUNT_ID", "acct_A")
    .stubEnv("STRIPE_SECRET_KEY", "sk_live_fixture");
  expect(existingAccountConfig()).toBeUndefined();
  vi.stubEnv("STRIPE_PLATFORM_ACCOUNT_ID", "acct_B");
  expect(existingAccountConfig()?.target).toBe("acct_A");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
  expect(existingAccountConfig()).toBeUndefined();
});
it("accepts only a matching active standard account", () => {
  const account = {
    id: "acct_A",
    type: "standard",
    charges_enabled: true,
    payouts_enabled: true,
    capabilities: { transfers: "active" },
  } as const;
  expect(eligibleDestination(account, "acct_A")).toBe(true);
  expect(eligibleDestination(account, "acct_B")).toBe(false);
  expect(eligibleDestination({ ...account, type: "express" }, "acct_A")).toBe(
    false
  );
  expect(
    eligibleDestination({ ...account, payouts_enabled: false }, "acct_A")
  ).toBe(false);
  expect(
    eligibleDestination(
      { ...account, capabilities: { transfers: "pending" } },
      "acct_A"
    )
  ).toBe(false);
});
it("ignores unrelated Stripe events", () => {
  vi.stubEnv("REDROCK_STRIPE_ACCOUNT_ID", "acct_RedRock");
  expect(validRentEvent("acct_RedRock", true)).toBe(true);
  expect(validRentEvent("acct_RedRock", false)).toBe(false);
  expect(validRentEvent("acct_Other", true)).toBe(false);
  expect(validRentEvent(undefined, true)).toBe(false);
});
