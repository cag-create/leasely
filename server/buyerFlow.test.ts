import { describe, it, expect } from "vitest";
import { buyerFields, offerFields, structures } from "../shared/buyers";
import { checkPDF } from "./dealFiles";

describe("buyer application", () => {
  const data = {
    name: "Test Buyer",
    email: "buyer@example.org",
    address: "Example home",
    phone: "",
    proposal: "10 years",
    income: "4750.25",
    down: "7000",
    monthly: "1200",
  };
  it("requires no credit score and excludes rental screening inputs", () => {
    expect(
      buyerFields.parse({
        ...data,
        creditScore: 640,
        backgroundCheckConsent: true,
      })
    ).toEqual(data);
  });
  it.each(["-1", "1.012", "1e6", "", "100000000000"])(
    "rejects invalid amount %s",
    amount => {
      for (const field of ["income", "down", "monthly"])
        expect(
          buyerFields.safeParse({ ...data, [field]: amount }).success
        ).toBe(false);
    }
  );
  it("allows zero amounts and optional terms", () => {
    expect(
      buyerFields.safeParse({ ...data, income: "0", down: "0", proposal: "" })
        .success
    ).toBe(true);
  });
  it("limits listing types to purchase options", () => {
    for (const kind of structures)
      expect(
        offerFields.safeParse({ title: "Example", kind, terms: "" }).success
      ).toBe(true);
    expect(
      offerFields.safeParse({ title: "Example", kind: "rent", terms: "" })
        .success
    ).toBe(false);
  });
});
describe("upload checks", () => {
  const encode = (s: string) => Buffer.from(s).toString("base64");
  it("rejects disguised files, truncated PDFs and active content", () => {
    for (const text of [
      "plain text",
      "%PDF-1.7",
      "%PDF-1.7 /JavaScript %%EOF",
      "%PDF-1.7 /Launch %%EOF",
    ])
      expect(() => checkPDF(encode(text))).toThrow();
  });
});

describe("purchase listing photos", () => {
  const property = { title: "Sample home", kind: structures[0], terms: "" };
  const photo = "/uploads/1798736851295-abcde1234567-property.jpg";
  it("accepts Keycove photos on every purchase type and limits galleries to ten", () => {
    for (const kind of structures) {
      expect(offerFields.parse({ ...property, kind, photos: [photo] }).photos).toEqual([photo]);
    }
    expect(offerFields.safeParse({ ...property, photos: Array(11).fill(photo) }).success).toBe(false);
  });
  it("rejects outside URLs and keeps omitted galleries unchanged", () => {
    expect(offerFields.parse(property).photos).toBeUndefined();
    expect(offerFields.parse({ ...property, photos: [] }).photos).toEqual([]);
    for (const src of ["https://example.org/p.jpg", "data:image/png;base64,aaa", "../private", photo + ".pdf"]) {
      expect(offerFields.safeParse({ ...property, photos: [src] }).success).toBe(false);
    }
  });
});
