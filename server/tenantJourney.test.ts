import { it, expect, vi } from "vitest";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "./db";
import { appRouter } from "./routers";
import { ENV } from "./_core/env";
import { sendEmail } from "./_core/email";
import {
  users,
  tenantPortalAccounts,
  workOrders,
  vendors,
  notifications,
  userSubscriptions,
  leaseAgreements,
  leaseAuditLogs,
  vendorDispatchRequests,
} from "../drizzle/schema";
vi.mock("./_core/email", async original => ({
  ...(await original<typeof import("./_core/email")>()),
  sendEmail: vi.fn(async () => true),
}));
it.runIf(
  process.env.DATABASE_URL === "mysql://root@127.0.0.1:34791/keycove_test"
)(
  "tests tenant login, repair uploads and dispatch, owner approval and private lockbox release",
  async () => {
    const db = (await getDb())!,
      mail = vi.mocked(sendEmail);
    const key = randomUUID(),
      email = key + "@example.org",
      owner = "owner" + email;
    const prior = ENV.cookieSecret;
    ENV.cookieSecret = key;
    vi.stubEnv("JWT_SECRET", key);
    const id = (await db.insert(users).values({ email: owner, openId: key }))[0]
      .insertId;
    const api = appRouter.createCaller({
      user: { id },
      req: { ip: key },
    } as any);
    try {
      await db
        .insert(userSubscriptions)
        .values({ userId: id, tier: "paid", status: "active" });
      await db
        .insert(tenantPortalAccounts)
        .values({ landlordUserId: id, email, name: "Test Tenant" });
      await api.tenant.sendLoginLink({ email });
      const token = mail.mock.calls[0][0].html.match(/<strong>(\d{6})/)![1];
      const sessionToken = (await api.tenant.verifyToken({ email, token }))
        .token;
      const portal = () => api.tenant.getPortalData({ sessionToken });
      const repair = {
        tenantToken: sessionToken,
        title: "Dripping sink",
        category: "plumbing" as const,
        priority: "medium" as const,
        photos: ["/uploads/123-abcdef-photo.jpg"],
      };
      await expect(
        api.workOrders.submitTenant({
          ...repair,
          photos: ["/uploads/../x.jpg"],
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      const first = await api.workOrders.submitTenant(repair);
      expect(first.vendorsNotified).toBe(0);
      expect(mail.mock.calls.some(([m]) => m.to === owner)).toBe(true);
      await db
        .insert(vendors)
        .values({
          userId: id,
          name: "Test contractor",
          email: "vendor@example.org",
        });
      const second = await api.workOrders.submitTenant(repair);
      expect(second.vendorsNotified).toBe(1);
      expect(
        mail.mock.calls.find(([m]) => m.to === "vendor@example.org")?.[0].html
      ).toContain("https://keycove.net/uploads/123-abcdef-photo.jpg");
      expect(
        (await api.workOrders.list()).find(w => w.id === first.workOrderId)
          ?.status
      ).toBe("open");
      expect(
        (
          await db
            .select()
            .from(notifications)
            .where(eq(notifications.userId, id))
        ).length
      ).toBeGreaterThan(0);
      const leaseId = (
        await db
          .insert(leaseAgreements)
          .values({
            landlordUserId: id,
            tenantName: "Test",
            tenantEmail: email,
            propertyAddress: "Example",
            monthlyRent: 10000,
            leaseStartDate: "2026-01-01",
            state: "TN",
            firstMonthPaid: 1,
            securityDeposit: 10000,
            depositPaid: 0,
            status: "paid",
            paidAt: new Date(),
            tenantSignedAt: new Date(),
            landlordSignedAt: new Date(),
          })
      )[0].insertId;
      const release = () =>
        api.leases.releaseKeys({
          leaseId,
          method: "lockbox",
          code: "0391",
          confirm: true,
          instructions: "Front gate on left",
        });
      await expect(release()).rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
      });
      await db
        .update(leaseAgreements)
        .set({ depositPaid: 1 })
        .where(eq(leaseAgreements.id, leaseId));
      expect((await portal()).moveIns).toHaveLength(0);
      mail.mockResolvedValueOnce(false);
      await expect(release()).rejects.toMatchObject({
        code: "SERVICE_UNAVAILABLE",
      });
      expect((await portal()).moveIns).toHaveLength(0);
      await release();
      expect(mail.mock.calls.at(-1)![0].html).not.toMatch(/0391|Front gate/);
      expect((await portal()).moveIns[0]).toMatchObject({
        lockboxCode: "0391",
        instructions: "Front gate on left",
      });
      await expect(release()).rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
      });
      await db
        .update(tenantPortalAccounts)
        .set({ status: "inactive" })
        .where(eq(tenantPortalAccounts.landlordUserId, id));
      await expect(portal()).rejects.toMatchObject({ code: "NOT_FOUND" });
    } finally {
      ENV.cookieSecret = prior;
      vi.unstubAllEnvs();
      await db.delete(leaseAuditLogs).where(eq(leaseAuditLogs.actorUserId, id));
      await db
        .delete(leaseAgreements)
        .where(eq(leaseAgreements.landlordUserId, id));
      await db
        .delete(vendorDispatchRequests)
        .where(eq(vendorDispatchRequests.landlordUserId, id));
      await db
        .delete(tenantPortalAccounts)
        .where(eq(tenantPortalAccounts.landlordUserId, id));
      for (const t of [workOrders, notifications, vendors, userSubscriptions])
        await db.delete(t).where(eq(t.userId, id));
      await db.delete(users).where(eq(users.id, id));
    }
  }
);
