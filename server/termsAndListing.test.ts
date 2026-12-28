import { it, expect } from "vitest";
import { addressFields } from "../shared/listingAddress";
import { proposal } from "../shared/purchaseTerms";
import { listingSpeech } from "../shared/listingSpeech";
it("normalizes the pasted full address only once", () => {
  const address = "116 Lennox Dr Wadesboro, NC 28170";
  const result = {
    address: "116 Lennox Dr",
    city: "Wadesboro",
    state: "NC",
    zip: "28170",
  };
  expect(addressFields({ address })).toEqual(result);
  expect(addressFields({ ...result, address })).toEqual(result);
  expect(addressFields(result)).toEqual(result);
});
it("calculates the fully amortized payment in cents", () => {
  const v = proposal({
    title: "Sample",
    kind: "Wrap financing",
    price: 299997,
    down: 10000,
    bps: 725,
    months: 360,
  });
  expect(v.balance).toBe(289997);
  expect(v.paymentCents).toBe(197829);
});
it("parses multi-field dictation and excludes invalid or repeated values", () => {
  const r = listingSpeech(
    "title Sunny cottage, property type house, city Wadesboro, state North Carolina, rent fifteen hundred, deposit 800, bedrooms three, bathrooms 2.5, pet friendly yes.",
    "auto"
  );
  expect(r.values).toEqual({
    title: "Sunny cottage",
    propertyType: "house",
    city: "Wadesboro",
    state: "NC",
    monthlyRent: 1500,
    securityDeposit: 800,
    bedrooms: "3",
    bathrooms: "2.5",
    petFriendly: true,
  });
  expect(
    listingSpeech("rent 1400 rent 1600 deposit -500", "auto").values
  ).toEqual({});
});
