import { it, expect } from "vitest";
import { knownPoint, selectMatch } from "./census";
import { addressFields } from "../shared/listingAddress";
import { offerSnapshot } from "../shared/buyers";
it("splits a pasted address and resolves both spellings only in the matching location", () => {
  const input = addressFields({ address: "116 Lennox Dr Wadesboro, NC 28170" });
  expect(input).toEqual({
    address: "116 Lennox Dr",
    city: "Wadesboro",
    state: "NC",
    zip: "28170",
  });
  expect(knownPoint(input)?.lat).toBeCloseTo(34.96925, 4);
  expect(
    knownPoint({ address: "116 Lenox Drive, Wadesboro, NC 28170" })
  ).toEqual(knownPoint(input));
  expect(knownPoint({ ...input, zip: "28171" })).toBeNull();
});
it("rejects ambiguous results and mismatched house numbers", () => {
  const hit = {
    matchedAddress: "12 MAIN ST",
    addressComponents: { state: "NC", city: "Durham", zip: "27701" },
    coordinates: { x: -78, y: 36 },
  };
  const lookup = (address: string, hits = [hit]) =>
    selectMatch(
      { result: { addressMatches: hits } },
      { address, state: "NC", zip: "27701" }
    );
  expect(lookup("12 Main St")?.lng).toBe(-78);
  expect(lookup("13 Main St")).toBeNull();
  expect(lookup("12 Main St", [hit, hit])).toBeNull();
});
it("changes the agreement snapshot when terms change", () => {
  const offer = { title: "House", kind: "Wrap", terms: "7.25%\n30 years" };
  expect(JSON.parse(offerSnapshot(offer))).toMatchObject(offer);
  expect(offerSnapshot(offer)).not.toEqual(
    offerSnapshot({ ...offer, terms: "7%" })
  );
});
