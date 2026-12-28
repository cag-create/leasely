import { expect, it, vi, afterEach } from "vitest";
import { rankTasks, escapeText, type Task } from "./actionQueue";
import { sameAddress } from "./rentSettlement";
import { appRouter } from "./routers";
import * as db from "./db";
import type { TrpcContext } from "./_core/context";
afterEach(() => {
  vi.restoreAllMocks();
});
it("orders emergency repairs first and older tasks first within a category", () => {
  const tasks = [
    { id: 2, kind: "Repair", date: "2026-09-03" },
    { id: 3, kind: "Urgent repair", date: "2026-09-04" },
    { id: 4, kind: "Repair", date: "2026-09-01" },
  ] as Task[];
  expect(rankTasks(tasks).map(t => t.id)).toEqual([3, 4, 2]);
});
it("keeps message text separate from HTML", () =>
  expect(escapeText('<b>"Test" & 1</b>')).toBe(
    "&lt;b&gt;&quot;Test&quot; &amp; 1&lt;/b&gt;"
  ));
it("requires a matching rental unit for a ledger payment", () => {
  const home = { address: "12 Lake St. Unit 4", city: "Durham", state: "NC" };
  expect(sameAddress(home, "12 Lake St unit 4, Durham, NC")).toBe(true);
  expect(sameAddress(home, "12 Lake St Unit 5, Durham, NC")).toBe(false);
  expect(sameAddress(home, "12 Lake St")).toBe(false);
});
it("blocks anonymous task access", async () => {
  await expect(
    appRouter.createCaller({ user: null } as TrpcContext).operations.tasks()
  ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
});
it("blocks free accounts from generating paid drafts", async () => {
  vi.spyOn(db, "getUserSubscription").mockResolvedValue(undefined);
  await expect(
    appRouter
      .createCaller({ user: { id: 4 } } as TrpcContext)
      .operations.drafts()
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});
