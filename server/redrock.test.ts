import { afterEach, it, expect, vi } from "vitest";
import { accountEvent, verifyMerchant } from "./redrock";
afterEach(() => vi.unstubAllEnvs());
it("limits Redrock notifications to live account events", () => {
  vi.stubEnv("REDROCK_STRIPE_ACCOUNT_ID", "acct_owner");
  expect(accountEvent(undefined, true)).toBe(true);
  expect(accountEvent("acct_other", true)).toBe(false);
  expect(accountEvent(undefined, false)).toBe(false);
});
it("checks Redrock identity and capabilities before creating a session", () => {
  const a = {
    id: "acct_owner",
    charges_enabled: true,
    payouts_enabled: true,
    capabilities: {
      card_payments: "active",
      us_bank_account_ach_payments: "active",
    },
  } as const;
  expect(() => verifyMerchant(a, "acct_other")).toThrow();
  expect(() =>
    verifyMerchant({ ...a, payouts_enabled: false }, a.id)
  ).toThrow();
  expect(() => verifyMerchant({ ...a, capabilities: {} }, a.id)).toThrow();
  expect(() => verifyMerchant(a, a.id)).not.toThrow();
});
