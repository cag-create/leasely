// Read-only public checks. Never submit a form or create a test record.
const origin = "https://keycove.net";
async function request(path: string) {
  const r = await fetch(origin + path, {
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });
  if (!r.ok) throw Error("HTTP " + r.status);
  return r;
}
export async function probe() {
  const tests: Record<string, () => Promise<boolean>> = {
    Service: async () =>
      (await (await request("/api/health")).json()).status === "ok",
    "Homepage and app bundle": async () => {
      const html = await (await request("/")).text();
      const url = html.match(/src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
      if (!url) return false;
      const js = await request(url);
      return (
        !!js.headers.get("content-type")?.includes("javascript") &&
        (await js.text()).length > 1000
      );
    },
    "Rental search": async () =>
      Array.isArray(
        (
          await (
            await request(
              "/api/trpc/marketplace.getListings?input=" +
                encodeURIComponent(JSON.stringify({ json: { limit: 1 } }))
            )
          ).json()
        ).result?.data?.json
      ),
    "Purchase search": async () =>
      Array.isArray(
        (await (await request("/api/trpc/buyers.browse")).json()).result?.data
          ?.json
      ),
    "Admin sign-in required": async () =>
      (
        await fetch(origin + "/api/trpc/commandCenter.view", {
          redirect: "error",
          signal: AbortSignal.timeout(12000),
        })
      ).status === 403,
  };
  return Promise.all(
    Object.entries(tests).map(async ([name, test]) => {
      try {
        return { name, ok: await test() };
      } catch {
        return { name, ok: false };
      }
    })
  );
}
let latest: {
  recovered: string[];
  time: number;
  checks: Awaited<ReturnType<typeof probe>>;
} | null = null;
export const healthReport = () => latest;
export function startMonitor(alert: (names: string[]) => Promise<boolean>) {
  let last = "",
    running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      let checks = await probe();
      const failed = checks.filter(c => !c.ok).map(c => c.name);
      if (failed.length) {
        await new Promise(resolve => setTimeout(resolve, 15000));
        checks = await probe();
      }
      latest = {
        time: Date.now(),
        checks,
        recovered: checks
          .filter(c => c.ok && failed.includes(c.name))
          .map(c => c.name),
      };
      const failures = checks.filter(c => !c.ok).map(c => c.name);
      if (!failures.length) last = "";
      else if (last !== failures.join(",") && (await alert(failures)))
        last = failures.join(",");
    } catch {
      console.warn("Keycove monitor could not complete");
    } finally {
      running = false;
    }
  };
  setTimeout(run, 45000).unref();
  setInterval(run, 60 * 60 * 1000).unref();
}
