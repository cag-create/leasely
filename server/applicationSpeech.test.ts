import { expect, it } from "vitest";
import {
  applicationSpeech as parse,
  exampleFor,
  voiceFields,
  type Scope,
} from "../shared/applicationSpeech";
it("maps buyer details, money, and contact info", () => {
  expect(
    parse(
      "buyer",
      "My name is Alex Lee, email alex at example dot com, phone 704-555-1234, down payment $10,000, monthly budget fifteen hundred, monthly income $4,500.25."
    ).values
  ).toEqual({
    name: "Alex Lee",
    email: "alex@example.com",
    phone: "704-555-1234",
    down: "10000",
    monthly: "1500",
    income: "4500.25",
  });
});
it("skips conflicting values and malformed amounts", () => {
  expect(
    parse("buyer", "budget 1500, budget 2500, income none").skipped
  ).toEqual(["monthly", "income"]);
  expect(
    parse("buyer", "budget 1500, budget 2500, income none").values
  ).toEqual({});
});
it("keeps approval, terms acceptance and signatures manual", () => {
  for (const key of [
    "accepted",
    "signatureDataUrl",
    "consent",
    "approved",
    "submit",
    "__proto__",
  ])
    expect(parse("buyer", "yes", key).values).toEqual({});
  expect(parse("personal", "sign and accept this application").values).toEqual(
    {}
  );
});
it("keeps message text intact", () => {
  expect(
    parse("message", "Can we discuss the monthly budget?", "body").values
  ).toEqual({ body: "Can we discuss the monthly budget?" });
});
it("recognizes all field examples and offer types", () => {
  for (const scope of Object.keys(voiceFields) as Scope[]) {
    if (scope === "message") continue;
    const result = parse(scope, exampleFor(scope));
    expect(result.skipped).toEqual([]);
    expect(Object.keys(result.values).length).toBeGreaterThanOrEqual(2);
  }
  expect(parse("offer", exampleFor("offer")).values.kind).toEqual(
    "Wrap financing"
  );
  expect(parse("job", exampleFor("job")).values.monthlyIncome).toEqual("5000");
});
