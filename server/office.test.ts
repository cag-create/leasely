import { it, expect, describe } from "vitest";
import { cycle, interval } from "./office";
import { commandCenter } from "./commandCenter";
import { officeRuns } from "../drizzle/schema";
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db";

const caller = (role?: string) =>
  commandCenter.createCaller({ user: role ? { id: 1, role } : null } as any);
it("keeps reports private", async () => {
  for (const role of [undefined, "user"])
    await expect(caller(role).office()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
});
describe.skipIf(
  process.env.DATABASE_URL !== "mysql://root@127.0.0.1:34791/keycove_test"
)("isolated office database", () => {
  it("deduplicates, recovers and archives eight reports", async () => {
    const db = (await getDb())!;
    const slot = Math.floor(Date.now() / interval);
    const where = eq(officeRuns.slot, slot);
    await db.delete(officeRuns).where(where);
    let calls = 0;
    await Promise.all(
      Array.from({ length: 4 }, () =>
        cycle(db, undefined, async i => {
          calls++;
          return "report " + i;
        })
      )
    );
    expect(calls).toBe(8);
    const first = await caller("admin").office();
    expect(first.history[0].run.events.length).toBe(16);
    const run = first.history[0].run;
    run.desks[7] = { state: "working", start: Date.now() - 180000 };
    run.events.pop();
    delete run.finished;
    await db
      .update(officeRuns)
      .set({
        body: JSON.stringify(run),
        done: 0,
        touched: sql`CURRENT_TIMESTAMP - INTERVAL 3 MINUTE`,
      })
      .where(where);
    await cycle(db);
    const recovered = (await caller("admin").office()).history[0].run;
    expect(recovered.finished).toBeTruthy();
    expect(recovered.desks[7].state).toBe("ready");
    await db.delete(officeRuns).where(where);
    await cycle(db);
    const saved = await caller("admin").office();
    expect(saved.history[0].run.desks.every(d => d.state === "ready")).toBe(
      true
    );
    expect(saved.history[0].run.desks[7].text).toContain("6 of 6");
    expect(
      (await caller("admin").office({ before: slot })).history.some(
        r => r.slot >= slot
      )
    ).toBe(false);
  });
});
