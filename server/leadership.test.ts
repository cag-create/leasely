import { describe, it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import {
  leadershipBudget as budgets,
  leadershipTurns as turns,
} from "../drizzle/schema";
import { leadershipRouter } from "./leadership";
import { cap, reserve } from "../shared/leadership";
const owner = (id = 1, email = "support@keycove.net", role = "admin") =>
  leadershipRouter.createCaller({ user: { id, role, email } } as any);
const task = () => ({
  leader: "COO" as const,
  message: "Help us retain managers",
  requestId: randomUUID(),
});
it("rejects other admins, signed-out and non-admin callers", async () => {
  for (const c of [
    owner(1, "other@example.org"),
    owner(1, "support@keycove.net", "user"),
    leadershipRouter.createCaller({ user: null } as any),
  ]) {
    await expect(c.history()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(c.send(task())).rejects.toMatchObject({ code: "FORBIDDEN" });
  }
});
describe.skipIf(
  process.env.DATABASE_URL !== "mysql://root@127.0.0.1:34791/keycove_test"
)("isolated leadership database", () => {
  it("uses metered delegation, owner-only threads, replay protection and a shared atomic cap", async () => {
    const db = (await getDb())!,
      period = new Date().toISOString().slice(0, 7);
    const where = eq(budgets.month, period);
    const a = owner(),
      b = owner(2, "chadglover10@gmail.com");
    const fixture = task();
    const calls: string[] = [];
    const fake = vi.fn(async (_url: string, opts: any) => {
      const x = JSON.parse(opts.body);
      calls.push(opts.body);
      const content = x.response_format
        ? JSON.stringify({
            answer: "",
            jobs: [
              {
                department: "Sales and Retention",
                assignment: "Write retention draft",
              },
            ],
          })
        : x.messages[0].content.includes("You are Sales")
          ? "Draft answer"
          : "Executive summary";
      return new Response(
        JSON.stringify({
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 1000, completion_tokens: 100 },
        })
      );
    });
    vi.stubEnv("OPENAI_API_KEY", "local-test");
    vi.stubGlobal("fetch", fake);
    try {
      await db.delete(turns);
      await db.delete(budgets).where(where);
      await a.history();
      expect(calls).toHaveLength(0);
      const t = await a.send(fixture);
      expect(t.answer).toBe("Executive summary");
      expect(t.jobs[0].report).toBe("Draft answer");
      expect(calls[1]).toContain("Respect opt-outs");
      expect(calls[1]).toContain("nonAdminSignupsLast30Days");
      expect(calls[2]).toContain("Draft answer");
      expect((await a.history()).used).toBe(630);
      expect((await b.history()).rows).toHaveLength(0);
      await expect(
        b.send({ ...task(), thread: t.thread })
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
      await a.send(fixture);
      expect(calls).toHaveLength(3);
      await a.send({
        ...task(),
        leader: "CEO",
        delegate: "Sales and Retention",
        thread: t.thread,
      });
      expect(calls[3]).toContain("Executive summary");
      await db
        .update(budgets)
        .set({ used: cap - reserve })
        .where(where);
      const results = await Promise.allSettled([
        a.send(task()),
        b.send(task()),
      ]);
      expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
      expect(calls).toHaveLength(8);
      expect((await a.history()).used).toBeLessThanOrEqual(cap);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      await db.delete(turns);
      await db.delete(budgets).where(where);
    }
  });
});
