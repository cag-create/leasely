import { endProMembership } from "./proLifecycle";
import { buyers } from "./buyers";
import { buyerWork } from "./buyerWork";
import { buyerOffers, buyerRequests } from "../drizzle/schema";
import { expect, it } from "vitest";
import { sites } from "./hoa/sites";
import { siteInput, managerSlug, liveLink, portalUrl } from "../shared/sites";
import { applicationSpeech as voice } from "../shared/applicationSpeech";
import {
  createListing,
  getDb,
  getPortalBySubdomain,
  getPortalByCustomDomain,
  updateListing,
  upsertUserSubscription,
} from "./db";
import {
  users,
  associationSites,
  marketplaceListings,
  userSubscriptions,
} from "../drizzle/schema";
import { eq } from "drizzle-orm";
const sample = {
  slug: "hoa-test-court",
  name: "Test Court",
  description: "Welcome",
  instructions: "Check your invoice.",
  email: "contact@example.org",
  phone: "",
  color: "#123456",
  paymentUrl: "",
  existing: false,
  published: false,
  authorized: false,
};
it("scopes manager names and only accepts live Stripe links", () => {
  for (const slug of [
    "admin",
    "www",
    "hoa-test",
    "test-",
    "-start",
    "user.name",
    "support",
  ])
    expect(managerSlug.safeParse(slug).success).toBe(false);
  expect(managerSlug.safeParse("river-park").success).toBe(true);
  expect(
    liveLink.safeParse("https://buy.stripe.com/AbCdEf12345678").success
  ).toBe(true);
  for (const url of [
    "https://buy.stripe.com/test_12345678",
    "https://buy.stripe.com.evil.org/12345678",
    "http://buy.stripe.com/12345678",
    "https://buy.stripe.com/a?b",
    "https://example.org/",
  ])
    expect(liveLink.safeParse(url).success).toBe(false);
  expect(siteInput.safeParse({ ...sample, published: true }).success).toBe(
    false
  );
});
it("fills tenant, lease and repair drafts with explicit typed values", () => {
  expect(
    voice(
      "tenant",
      "First name Jamie last name Lee move-in date March 1st, 2027 rent $1,600 deposit two thousand"
    ).values
  ).toEqual({
    firstName: "Jamie",
    lastName: "Lee",
    moveInDate: "2027-03-01",
    monthlyRent: "1600",
    securityDeposit: "2000",
  });
  expect(
    voice(
      "lease",
      "Tenant name Jamie Lee, lease start date January 1 2027, lease end date December 31 2027, monthly rent sixteen hundred, security deposit two thousand"
    ).values
  ).toEqual({
    tenant_name: "Jamie Lee",
    lease_start_date: "2027-01-01",
    lease_end_date: "2027-12-31",
    monthly_rent: "1600",
    security_deposit: "2000",
  });
  expect(
    voice(
      "work",
      "Title Kitchen leak category plumbing priority high description Broken drain"
    ).values
  ).toEqual({
    title: "Kitchen leak",
    category: "plumbing",
    priority: "high",
    description: "Broken drain",
  });
  expect(
    voice(
      "lease",
      "Start date February 30 2027, due day 35, deposit minus twenty"
    ).values
  ).toEqual({});
  expect(voice("work", "dispatch", "vendorId").values).toEqual({});
  expect(
    voice("site", "https://buy.stripe.com/12345678", "paymentUrl").values
  ).toEqual({});
});
const fixture =
  process.env.DATABASE_URL === "mysql://root@127.0.0.1:34791/keycove_test";
it.runIf(fixture)(
  "keeps free listings available and Pro sites disabled when membership ends",
  async () => {
    const db = (await getDb())!;
    const [row] = await db
      .insert(users)
      .values({ openId: "fixture" + Date.now(), emailVerified: 1 });
    const id = row.insertId;
    const as = (userId: number) =>
      sites.createCaller({ user: { id: userId, emailVerified: 1 } } as any);
    const listing = {
      userId: id,
      title: "Sample",
      address: "100 Main",
      city: "Charlotte",
      state: "NC",
      bedrooms: "1",
      bathrooms: "1",
      monthlyRent: 800,
    };
    const slug = sample.slug;
    try {
      await expect(as(id).save(sample)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      const results = await Promise.allSettled([
        createListing(listing),
        createListing(listing),
      ]);
      expect(results.filter(r => r.status === "fulfilled")).toHaveLength(2);
      const p = await createListing({ ...listing, status: "private" });
      await updateListing(p, id, { status: "active" });
      await upsertUserSubscription({
        userId: id,
        tier: "paid",
        status: "active",
      });
      await updateListing(p, id, { status: "active" });
      const latest = await createListing(listing);
      await as(id).save(sample);
      await expect(as(1).public(slug)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
      const publish = {
        ...sample,
        existing: true,
        authorized: true,
        published: true,
      };
      await expect(as(1).save(publish)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
      await expect(as(1).save(sample)).rejects.toMatchObject({
        code: "CONFLICT",
      });
      await as(id).save(publish);
      const page = await as(1).public(slug);
      expect(page.name).toBe(sample.name);
      expect(page).not.toHaveProperty("owner");
      await as(id).save({ ...publish, published: false });
      await as(id).save(publish);
      const sub = "sub_test_" + id;
      await upsertUserSubscription({
        userId: id,
        tier: "paid",
        status: "active",
        stripeSubscriptionId: sub,
      });
      const owner = buyers.createCaller({ user: { id } } as any);
      const stranger = buyers.createCaller({ user: { id: id + 1 } } as any);
      const guest = buyers.createCaller({ user: null } as any);
      const offer = { title: "Test home", kind: "Wrap financing" as const, terms: "sample" };
      const code = await owner.save(offer);
      const link = await owner.save(offer);
      const paused = await owner.save(offer);
      await owner.visibility({ code: paused, visibility: "paused" });
      await owner.visibility({ code, visibility: "public" });
      const [request] = await db.insert(buyerRequests).values({
        offer: code, name: "Example Buyer", email: "sample-" + id + "@example.org", phone: "",
        address: "Sample Road", down: "100", monthly: "100", income: "200",
        proposal: "", aiReview: "private summary",
      });
      const ref = { code, id: request.insertId };
      expect((await owner.mine()).requests[0].aiReview).toBe("private summary");
      const inactive = await createListing({ ...listing, status: "inactive" });
      const manager = "portfolio-" + id;
      await db
        .update(userSubscriptions)
        .set({
          portalSubdomain: manager,
          customDomain: manager + ".example.org",
        })
        .where(eq(userSubscriptions.userId, id));
      expect(await getPortalBySubdomain(manager)).toBeTruthy();
      expect(
        await getPortalByCustomDomain(manager + ".example.org")
      ).toBeTruthy();
      const hidden = await createListing({ ...listing, status: "private" });
      expect(await endProMembership(sub + "_old")).toBe(false);
      expect(await endProMembership(sub)).toBe(true);
      const inventory = () =>
        db
          .select()
          .from(marketplaceListings)
          .where(eq(marketplaceListings.userId, id));
      const after = await inventory();
      expect(after.find(l => l.id === hidden)?.status).toBe("private");
      expect(after.filter(l => l.status === "active")).toHaveLength(4);
      expect(after.find(l => l.id === inactive)?.status).toBe("inactive");
      const free = await owner.mine();
      expect(free.isPro).toBe(false);
      expect(free.requests[0]).toMatchObject({ aiReview: null, name: "Example Buyer" });
      expect(free.offers.find(o => o.code === code)?.visibility).toBe("public");
      expect(free.offers.find(o => o.code === link)?.visibility).toBe("link");
      expect(free.offers.find(o => o.code === paused)?.visibility).toBe("paused");
      expect((await guest.browse()).some(o => o.code === code)).toBe(true);
      expect((await guest.browse()).some(o => o.code === link || o.code === paused)).toBe(false);
      await expect(guest.save(offer)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(stranger.visibility({ code, visibility: "paused" })).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect((await stranger.mine()).requests.some(r => r.id === ref.id)).toBe(false);
      await expect(owner.invite({ code, email: "sample@example.org" })).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(owner.decide({ ...ref, action: "approve" })).rejects.toMatchObject({ code: "FORBIDDEN" });
      // An alerted application on a free account should settle without an AI job.
      await db.update(buyerRequests).set({
        aiReview: null, alertAt: new Date(), nextWork: new Date(Date.now() - 2000),
      }).where(eq(buyerRequests.id, ref.id));
      await buyerWork(ref.id);
      const [worked] = await db.select().from(buyerRequests).where(eq(buyerRequests.id, ref.id));
      expect(worked).toMatchObject({ aiReview: null, nextWork: null, attempts: 1 });
      await owner.review(ref);
      const extra = await owner.save(offer);
      await owner.save({ ...offer, code: extra, title: "Updated home" });
      await owner.visibility({ code: extra, visibility: "public" });
      expect((await guest.get(extra)).title).toBe("Updated home");
      expect(await getPortalBySubdomain(manager)).toBeNull();
      expect(
        await getPortalByCustomDomain(manager + ".example.org")
      ).toBeNull();
      await updateListing(p, id, { status: "inactive" });
      await updateListing(latest, id, { status: "inactive" });
      await updateListing(p, id, { status: "active" });
      expect(await endProMembership(sub)).toBe(false);
      expect(
        (await inventory()).filter(l => l.status === "active")
      ).toHaveLength(3);
      await expect(as(id).public(slug)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    } finally {
      await db.delete(buyerRequests).where(eq(buyerRequests.email, "sample-" + id + "@example.org"));
      await db.delete(buyerOffers).where(eq(buyerOffers.owner, id));
      await db.delete(associationSites).where(eq(associationSites.owner, id));
      await db
        .delete(marketplaceListings)
        .where(eq(marketplaceListings.userId, id));
      await db
        .delete(userSubscriptions)
        .where(eq(userSubscriptions.userId, id));
      await db.delete(users).where(eq(users.id, id));
    }
  },
  20000
);

it("shares main-site links until HTTPS is ready and limits hosted links to valid names", () => {
  expect(portalUrl("pine")).toBe("https://keycove.net/portal/pine");
  expect(portalUrl("pine", true)).toBe("https://pine.keycove.net");
  expect(portalUrl("hoa-pine", true)).toBe("https://hoa-pine.keycove.net");
  for (const slug of ["admin", "example.net", "bad/name", "user@evil.test"]) {
    expect(new URL(portalUrl(slug, true)).hostname).toBe("keycove.net");
  }
});

it("handles speech-recognizer date boundaries without guessing free text", () => {
  expect(
    voice(
      "tenant",
      "first name Alex last name green move and date March 1st 2027 rent 1600 deposit 2000"
    ).values
  ).toEqual({
    firstName: "Alex",
    lastName: "green",
    moveInDate: "2027-03-01",
    monthlyRent: "1600",
    securityDeposit: "2000",
  });
  expect(
    voice(
      "lease",
      "tenant name Alex green start date January 1st 2027 and date December 31st 2027 rent 1600 deposit 2000"
    ).values
  ).toEqual({
    tenant_name: "Alex green",
    lease_start_date: "2027-01-01",
    lease_end_date: "2027-12-31",
    monthly_rent: "1600",
    security_deposit: "2000",
  });
  expect(
    voice("lease", "utilities water and date December 31st 2027").values
      .lease_end_date
  ).toBeUndefined();
  expect(
    voice("work", "title kitchen League category plumbing priority high").values
      .title
  ).toBe("kitchen League");
});

it("separates the date from Green even when the month is misheard", () => {
  const transcript =
    "first name addicts last name green moving date Mark 1st 2027 rent 1600 deposit 2000";
  const result = voice("tenant", transcript);
  expect(result.values).toEqual({
    firstName: "addicts",
    lastName: "green",
    monthlyRent: "1600",
    securityDeposit: "2000",
  });
  expect(result.skipped).toEqual(["moveInDate"]);
  for (const label of [
    "moving date",
    "move in date",
    "moving in date",
    "move-in date",
    "move‑in date",
    "move in day",
  ]) {
    const parsed = voice(
      "tenant",
      "first name Mark last name Green " + label + " March 1st, 2027"
    );
    expect(parsed.values).toEqual({
      firstName: "Mark",
      lastName: "Green",
      moveInDate: "2027-03-01",
    });
  }
  expect(
    voice("tenant", "last name Green moving date February 30 2027").values
  ).toEqual({ lastName: "Green" });
});

it("maps the spoken form labels to the actual tenant, lease and repair fields", () => {
  expect(
    voice(
      "tenant",
      "first name Alex last name Green moving date March 1st 2027 email alex at example dot com phone 2025550143 rent 1600 deposit 2000 notes call ahead"
    ).values
  ).toEqual({
    firstName: "Alex",
    lastName: "Green",
    moveInDate: "2027-03-01",
    email: "alex@example.com",
    phone: "2025550143",
    monthlyRent: "1600",
    securityDeposit: "2000",
    notes: "call ahead",
  });
  const lease =
    "tenant full name Alex Green tenant email address alex at example dot com street address 100 Main Street city Memphis zip 38111 lease start date March 1st 2027 lease end date February 29 2028 monthly rent 1600 security deposit 2000 rent due day of month first late fee 50";
  const common = {
    tenant_name: "Alex Green",
    tenant_email: "alex@example.com",
    property_address: "100 Main Street",
    property_city: "Memphis",
    property_zip: "38111",
    lease_start_date: "2027-03-01",
    lease_end_date: "2028-02-29",
    monthly_rent: "1600",
    security_deposit: "2000",
    rent_due_day: "1",
    late_fee: "50",
  };
  expect(voice("upload", lease + " state Tennessee").values).toEqual({
    ...common,
    state: "TN",
  });
  expect(
    voice(
      "lease",
      lease +
        " early termination fee 3200 notice required thirty days pets allowed No authorized occupants Alex Green"
    ).values
  ).toEqual({
    ...common,
    early_termination_fee: "3200",
    early_termination_notice_days: "30",
    pets_allowed: "No",
    occupants: "Alex Green",
  });
  expect(
    voice(
      "leaseRecord",
      "lease start date March 1 2027 lease end date February 29 2028 rent 1600 deposit 2000 lease type month to month"
    ).values
  ).toEqual({
    startDate: "2027-03-01",
    endDate: "2028-02-29",
    monthlyRent: "1600",
    securityDeposit: "2000",
    leaseType: "month_to_month",
  });
  expect(
    voice(
      "work",
      "issue title Kitchen sink issue description Water under sink category plumbing priority high property address 100 Main Street tenant full name Alex Green tenant email address alex at example dot com tenant phone number 2025550143"
    ).values
  ).toEqual({
    title: "Kitchen sink",
    description: "Water under sink",
    category: "plumbing",
    priority: "high",
    propertyAddress: "100 Main Street",
    tenantName: "Alex Green",
    tenantEmail: "alex@example.com",
    tenantPhone: "2025550143",
  });
});

import { moveInRouter } from "./moveIn/router";
import { crmProperties, crmLeases, crmTenants } from "../drizzle/schema";
it.runIf(fixture)(
  "imports two cities, reruns without duplicates and keeps rent setup off",
  async () => {
    const db = (await getDb())!;
    const [owner] = await db
      .insert(users)
      .values({ openId: "portfolio" + Date.now(), emailVerified: 1 });
    const uid = owner.insertId;
    const api = moveInRouter.createCaller({ user: { id: uid } } as any);
    const input = {
      source: "Spreadsheet",
      rows: [
        {
          address: "200 Main St",
          city: "Durham",
          state: "NC",
          unit: "1",
          tenantFirstName: "Alex",
          tenantLastName: "Green",
          tenantEmail: "alex@example.com",
          monthlyRentCents: 160000,
          leaseStart: "2027-03-01",
        },
        { address: "200 Main St", city: "Memphis", state: "TN", unit: "1" },
      ],
    };
    try {
      await upsertUserSubscription({
        userId: uid,
        tier: "paid",
        status: "active",
      });
      const first = await api.importRows(input);
      expect(first.errors).toEqual([]);
      expect(first).toMatchObject({
        propertiesCreated: 2,
        tenantsCreated: 1,
        leasesCreated: 1,
        rentCollectionSetUp: 0,
      });
      expect(await api.importRows(input)).toMatchObject({
        propertiesCreated: 0,
        tenantsCreated: 0,
        leasesCreated: 0,
        leasesExisting: 1,
        errors: [],
      });
      expect(
        await db
          .select()
          .from(marketplaceListings)
          .where(eq(marketplaceListings.userId, uid))
      ).toHaveLength(0);
    } finally {
      await db.delete(crmLeases).where(eq(crmLeases.userId, uid));
      await db.delete(crmTenants).where(eq(crmTenants.userId, uid));
      await db.delete(crmProperties).where(eq(crmProperties.userId, uid));
      await db
        .delete(userSubscriptions)
        .where(eq(userSubscriptions.userId, uid));
      await db.delete(users).where(eq(users.id, uid));
    }
  },
  20000
);
