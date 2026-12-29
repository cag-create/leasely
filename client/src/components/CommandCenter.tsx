import { AgentOffice } from "./AgentOffice";
import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { ArrowUpRight, RefreshCw } from "lucide-react";

export default function CommandCenter() {
  const q = trpc.commandCenter.view.useQuery(undefined, {
    refetchInterval: 60000,
  });
  const [filter, setFilter] = useState("All");
  if (!q.data)
    return (
      <p role="status">
        {q.error
          ? "Unable to load the team report. Please reload."
          : "Loading Keycove…"}
      </p>
    );
  const { latest: r, history, rentals, offers, outreach } = q.data;
  const live = [
    ["Public rentals", rentals],
    ["Purchase offers", offers],
  ];
  const pipeline = r
    ? [
        ["Prospects", r.prospects],
        ["Drafts", r.drafts],
        ["Contacted", r.contacted],
        ["Quotes received", r.quotes],
      ]
    : [];
  const counts = (pairs: (string | number)[][]) => (
    <div className="grid grid-cols-2 lg:flex gap-3 flex-wrap">
      {pairs.map(([name, n]) => (
        <div
          key={name}
          className="flex-1 py-3 px-4 border rounded-2xl bg-card min-w-0"
        >
          <div className="text-sm text-muted-foreground">{name}</div>
          <strong className="text-2xl tabular-nums">{n}</strong>
        </div>
      ))}
    </div>
  );
  const states = {
    completed: "Report ready",
    inProgress: "In progress",
    blocked: "Blocked",
    waiting: "Waiting",
    failed: "Failed",
    interrupted: "Interrupted",
  };
  return (
    <section className="space-y-5">
      <header className="rounded-3xl bg-[#102447] text-white p-5 sm:p-7 flex flex-wrap justify-between items-center gap-3">
        <div>
          <p className="uppercase tracking-widest font-semibold text-xs text-teal-200">
            Keycove · Owner workspace
          </p>
          <h2 className="text-2xl font-bold mt-2">Command center</h2>
          <p className="text-slate-200 mt-1 text-sm">
            Department leads report to the Chief of Staff. The CEO briefs Chad.
          </p>
        </div>
        <button
          type="button"
          className="flex gap-2 items-center border border-white/40 rounded-xl px-4 py-2 text-sm"
          onClick={() => q.refetch()}
        >
          <RefreshCw size={16} className={q.isFetching ? "animate-spin" : ""} />
          Refresh
        </button>
      </header>
      <AgentOffice />
      <h3 className="font-semibold">Live marketplace</h3>
      {counts(live)}
      <section className="border bg-card rounded-2xl p-4 space-y-2">
        <h3 className="font-semibold">Production checks</h3>
        {q.data.monitor ? (
          <>
            <p className="text-sm text-muted-foreground">
              Hourly · Last run {new Date(q.data.monitor.time).toLocaleString()}
            </p>
            {!!q.data.monitor.recovered?.length && (
              <p>Recovered on retry · {q.data.monitor.recovered.join(", ")}</p>
            )}
            {Date.now() - q.data.monitor.time > 70 * 60000 && (
              <p role="alert">Check overdue. Last results may be stale.</p>
            )}
            <div className="flex flex-wrap gap-2">
              {q.data.monitor.checks.map(c => (
                <span
                  key={c.name}
                  className={
                    "text-xs font-medium px-3 py-2 rounded-lg " +
                    (c.ok
                      ? "bg-teal-50 text-teal-900"
                      : "bg-red-50 text-red-900")
                  }
                >
                  {c.name} · {c.ok ? "Passed" : "Failed"}
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="text-sm">Awaiting a production check.</p>
        )}
      </section>
      {q.error && (
        <p role="alert">Refresh failed. Showing the last saved results.</p>
      )}
      {!r ? (
        <p>Waiting for the first signed Keycove report.</p>
      ) : (
        <>
          <div>
            <h3 className="font-semibold">
              Last outreach snapshot · {new Date(r.time).toLocaleString()}
            </h3>
            <p className="text-sm text-muted-foreground">
              Mailbox tracking is manual. Check support@keycove.net in Gmail.
            </p>
          </div>
          {counts(pipeline)}
          {outreach.length > 0 && (
            <section className="rounded-2xl border bg-card p-4 space-y-4">
              <h3 className="font-bold text-lg">First seven invitations</h3>
              {counts([
                ["Sent", outreach.filter(r => r.sentAt).length],
                ["Replied", outreach.filter(r => r.replyAt).length],
                ["Followed up", outreach.filter(r => r.followedAt).length],
                [
                  "Public listings",
                  outreach.reduce((n, r) => n + r.links.length, 0),
                ],
              ])}
              <p className="text-sm text-muted-foreground">
                Replies reflect the last saved outreach report. Listing counts
                refresh every minute and include public rentals and offers
                created since outreach by matching verified accounts or
                confirmed listing links. Each link counts once.
              </p>
              <ul className="divide-y">
                {outreach.map(r => (
                  <li
                    key={r.code}
                    className="flex flex-wrap gap-2 justify-between items-center py-3"
                  >
                    <div className="min-w-0">
                      <strong className="text-sm">{r.name}</strong>
                      <div className="text-xs text-muted-foreground">
                        {r.code} ·{" "}
                        {r.sentAt
                          ? "Sent " + new Date(r.sentAt).toLocaleDateString()
                          : "Unsent"}
                        {r.followedAt
                          ? " · Followed up " +
                            new Date(r.followedAt).toLocaleDateString()
                          : ""}
                        {r.replyAt
                          ? " · Replied " +
                            new Date(r.replyAt).toLocaleDateString()
                          : ""}
                      </div>
                    </div>
                    <span className="text-sm rounded-md bg-muted px-2 py-1 capitalize">
                      {r.status}
                    </span>
                    <div className="flex flex-wrap gap-2 text-sm">
                      {r.links.length === 0
                        ? "0 listings"
                        : r.links.map((url, i) => (
                            <a key={url} className="underline" href={url}>
                              Listing {i + 1}
                            </a>
                          ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="rounded-2xl border-l-4 border-teal-600 bg-teal-50 p-5 text-slate-900">
            <h3 className="font-bold mb-1">Archived owner briefing</h3>
            <p>{r.note}</p>
          </div>
          <details>
            <summary className="font-semibold cursor-pointer">
              Archived desktop reports
            </summary>{" "}
            <div className="flex flex-wrap gap-2">
              {["All", "Leadership", "Departments", "Needs attention"].map(
                f => (
                  <button
                    key={f}
                    className="rounded-full border py-2 px-4 text-sm aria-pressed:bg-teal-800 aria-pressed:text-white"
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                  >
                    {f}
                  </button>
                )
              )}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {r.agents
                .filter(
                  a =>
                    filter === "All" ||
                    (filter === "Leadership"
                      ? a.boss !== "Chief of Staff"
                      : filter === "Departments"
                        ? a.boss === "Chief of Staff"
                        : ["blocked", "failed", "interrupted"].includes(
                            a.state
                          ))
                )
                .map(a => (
                  <article
                    className="p-5 border rounded-2xl bg-card flex flex-col gap-3 min-w-0"
                    key={a.id}
                  >
                    <div className="flex flex-wrap items-start gap-2 justify-between">
                      <div>
                        <h4 className="font-bold text-lg">{a.role}</h4>
                        <p className="text-sm text-muted-foreground">
                          Reports to {a.boss}
                        </p>
                      </div>
                      <span
                        className={
                          "text-xs rounded-full px-3 py-1 " +
                          (a.state === "completed"
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-amber-100 text-amber-900")
                        }
                      >
                        {states[a.state]}
                      </span>
                    </div>
                    <p className="text-sm leading-6 break-words">{a.brief}</p>
                    <div className="mt-auto flex flex-wrap gap-2 justify-between items-center">
                      <span className="text-xs text-muted-foreground">
                        {a.at
                          ? new Date(a.at * 1000).toLocaleString()
                          : "Pending"}
                      </span>
                      <a
                        className="text-sm font-semibold underline inline-flex items-center gap-1"
                        href={"codex://threads/" + a.id}
                      >
                        Open chat <ArrowUpRight size={15} />
                      </a>
                    </div>
                  </article>
                ))}
              {filter === "Needs attention" &&
                !r.agents.some(a =>
                  ["blocked", "failed", "interrupted"].includes(a.state)
                ) && <p>No blocked, failed or interrupted runs reported.</p>}
            </div>
          </details>{" "}
          {history.length > 0 && (
            <details>
              <summary className="cursor-pointer font-semibold">
                Earlier briefings
              </summary>
              {history.map(h => (
                <p className="py-3 border-b" key={h.time}>
                  {new Date(h.time).toLocaleString()} · {h.note}
                </p>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  );
}
