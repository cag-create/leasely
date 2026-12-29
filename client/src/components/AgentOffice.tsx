import LeadershipChat from "./LeadershipChat";
import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { desks, destination } from "@shared/office";
import { Cloud, History, Play, Square } from "lucide-react";

const names = [
  "Partnerships",
  "Marketing",
  "Finance",
  "Engineering",
  "Support",
  "Operations",
  "Chief of Staff",
  "CEO",
  "COO",
];
const colors = [
  "#68dec1",
  "#fb9c86",
  "#f9cd70",
  "#86b8ff",
  "#e8a4ef",
  "#99df80",
  "#b3a1ff",
  "#65d6ef",
  "#ffa666",
];
function Station({ id, active }: { id: number; active: boolean }) {
  const c = colors[id];
  return (
    <svg
      viewBox="0 0 144 92"
      aria-hidden="true"
      className="w-full max-w-40 mx-auto"
    >
      <ellipse cx="72" cy="79" rx="57" ry="9" fill="#07111e" opacity=".4" />
      <path d="M18 66h108v14H18z" fill="#855859" />
      <rect x="45" y="22" width="53" height="45" rx="15" fill="#415473" />
      <path d="M47 59Q48 35 71 35T96 59" fill={c} />
      <g className={active ? "motion-safe:animate-bounce" : ""}>
        <path d="M72 19V9" stroke={c} strokeWidth="3" />
        <circle cx="72" cy="8" r="4" fill={c} />
        <rect x="51" y="16" width="42" height="30" rx="12" fill={c} />
        <rect x="55" y="21" width="34" height="18" rx="8" fill="#122339" />
        {[65, 79].map(x => (
          <rect
            key={x}
            x={x - 2}
            y="26"
            rx="2"
            width="4"
            height="7"
            fill="#fff"
          />
        ))}
      </g>
      <path d="M23 52h98l12 17H11z" fill="#e8b989" />
      <path d="M11 69h122v5H11z" fill="#bf8167" />
      <path d="M47 46h50l-4 18H51z" fill="#dce7f5" />
      <rect x="48" y="64" width="48" height="3" rx="1" fill="#8e9daf" />
      <path d="M67 56l5-5 5 5v4H67z" fill="#35516c" />
      {id % 2 === 0 ? (
        <g>
          <path
            fill="#57bd8a"
            d="M30 55Q13 52 18 37Q30 40 30 55Q30 34 41 35Q46 48 30 55"
          />
          <path d="M21 51h18l-3 12H24z" fill="#f48567" />
        </g>
      ) : (
        <g>
          <circle
            cx="120"
            cy="56"
            r="5"
            fill="none"
            stroke={c}
            strokeWidth="3"
          />
          <rect x="106" y="50" width="14" height="13" rx="3" fill={c} />
        </g>
      )}
    </svg>
  );
}
export function AgentOffice() {
  const [before, page] = useState<number>();
  const [selected, select] = useState<number>();
  const [id, pick] = useState(7);
  const [replay, setReplay] = useState<number>();
  const q = trpc.commandCenter.office.useQuery(
    { before },
    { refetchInterval: before ? false : 60000 }
  );
  const rows = q.data?.history ?? [];
  const row = rows.find(r => r.slot === selected) ?? rows[0];
  const run = row?.run;
  const active = replay === undefined ? id : (run?.events[replay]?.desk ?? id);
  const d = run?.desks[active];
  const stamp = (n: number) => new Date(n).toLocaleString();
  const go = (n?: number) => {
    page(n);
    select(undefined);
    setReplay(undefined);
  };
  return (
    <section className="rounded-3xl overflow-hidden border bg-card">
      <div className="text-white bg-[#112840] p-4 sm:p-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-teal-200 font-semibold tracking-widest uppercase">
              <Cloud size={16} /> Keycove · Cloud office
            </div>
            <h3 className="text-2xl font-bold mt-1">Agent Office</h3>
            <a className="text-teal-200 text-sm underline" href="#leadership">
              Message leadership
            </a>
          </div>
          <span className="text-xs rounded-full bg-teal-200 text-teal-950 font-semibold px-3 py-1.5">
            Hourly reports · No AI charges
          </span>
        </div>
        <p className="text-sm text-slate-300 mt-2">
          Hourly automated checks · Select a desk to read its report.
        </p>
        {q.error && (
          <p role="alert">Office refresh failed. Results may be out of date.</p>
        )}
        {!row && (
          <p role="status">
            {q.isLoading
              ? "Loading office…"
              : "Waiting for the first cloud report."}
          </p>
        )}
        {row && (
          <div className="flex flex-wrap gap-2 items-center text-xs mt-4">
            <History size={16} />
            <select
              aria-label="Office report"
              className="rounded-lg bg-slate-700 py-2 px-2 max-w-full"
              value={row.slot}
              onChange={e => {
                select(Number(e.target.value));
                setReplay(undefined);
              }}
            >
              {rows.map((r, i) => (
                <option key={r.slot} value={r.slot}>
                  {!before && !i ? "Latest · " : ""}
                  {stamp(r.run.started)}
                </option>
              ))}
            </select>
            {q.data?.more && (
              <button
                className="underline p-2"
                onClick={() => go(rows[rows.length - 1].slot)}
              >
                Older
              </button>
            )}
            {(before || selected) && (
              <button className="underline p-2" onClick={() => go()}>
                Latest
              </button>
            )}
            <span className="text-teal-100">
              {run?.desks.filter(d => d.state === "ready").length} of{" "}
              {run?.desks.length} reports ready
            </span>
          </div>
        )}
        {row &&
          !before &&
          !selected &&
          Date.now() - row.touched > (run?.finished ? 3900000 : 180000) && (
            <p role="alert">Office update overdue. Showing saved results.</p>
          )}
        <div
          className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 my-4 rounded-xl"
          style={{
            backgroundImage: "radial-gradient(#42617a 1px, transparent 1px)",
            backgroundSize: "12px 12px",
          }}
        >
          {[7, 8, 6, 0, 1, 2, 3, 4, 5]
            .filter(i => !run || run.desks[i])
            .map(i => {
              const state = run?.desks[i].state ?? "queued";
              const focused = i === active;
              return (
                <button
                  type="button"
                  aria-pressed={focused}
                  key={i}
                  onClick={() => {
                    pick(i);
                    setReplay(undefined);
                  }}
                  className="rounded-xl bg-[#213d58] hover:bg-[#2b4d6c] border-2 border-transparent aria-pressed:border-teal-300 aria-pressed:bg-[#235060] p-2 min-w-0"
                >
                  <Station
                    id={i}
                    active={
                      replay === undefined ? state === "working" : focused
                    }
                  />
                  <span className="block text-sm font-semibold">
                    {names[i]}
                  </span>
                  <span
                    className={
                      state === "failed"
                        ? "text-xs text-red-200"
                        : "text-xs text-teal-100"
                    }
                  >
                    {replay !== undefined && focused
                      ? "Replay"
                      : {
                          ready: "Report ready",
                          working: "Working",
                          queued: "Waiting",
                          failed: "Failed",
                        }[state]}
                  </span>
                </button>
              );
            })}
        </div>
        {run && (
          <div className="flex items-center gap-3 text-xs flex-wrap">
            <button
              className="inline-flex items-center gap-1.5 border border-white/40 px-3 py-2 rounded-lg"
              disabled={!run.events.length}
              onClick={() => setReplay(replay === undefined ? 0 : undefined)}
            >
              {replay === undefined ? (
                <>
                  <Play size={14} />
                  Replay round
                </>
              ) : (
                <>
                  <Square size={14} />
                  Exit replay
                </>
              )}
            </button>
            {replay !== undefined && run.events[replay] ? (
              <>
                <span>
                  {names[active]} · {run.events[replay].message}
                </span>
                <button
                  className="underline p-2"
                  onClick={() => setReplay((replay + 1) % run.events.length)}
                >
                  Next event
                </button>
              </>
            ) : (
              <span className="text-slate-300">
                Next check around {stamp(q.data!.next)}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="p-4 sm:p-6 space-y-3">
        <p className="text-xs text-muted-foreground">
          {desks[active][0]} → {destination(active)}
        </p>
        <h4 className="font-bold">{desks[active][1]}</h4>
        <p className="leading-relaxed text-sm break-words" aria-live="polite">
          {replay !== undefined &&
          run?.events[replay]?.message === "Started assignment"
            ? "Assignment started."
            : (d?.text ?? "Waiting for report.")}
        </p>
        {d?.end && (
          <p className="text-xs text-muted-foreground">
            {stamp(d.end)} · Rule-based report
          </p>
        )}
        {run && (
          <details>
            <summary className="cursor-pointer font-semibold text-sm py-2">
              Activity log · {run.events.length} events
            </summary>
            <ol className="text-sm divide-y">
              {run.events.map((e, i) => (
                <li key={i}>
                  <button
                    className="text-left py-2 w-full hover:underline"
                    onClick={() => {
                      setReplay(undefined);
                      pick(e.desk);
                    }}
                  >
                    {new Date(e.at).toLocaleTimeString()} · {names[e.desk]} ·{" "}
                    {e.message}
                  </button>
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
      <div className="border-t bg-slate-50 text-slate-900 p-4 sm:p-6 space-y-3">
        <h4 id="leadership" className="font-bold text-lg">
          Leadership room
        </h4>
        <LeadershipChat />
        <h5 className="font-semibold">Automated issue threads</h5>
        <p className="text-sm text-slate-600">
          CEO · COO · Chief of Staff. Visible to Keycove admins. Rules open
          threads when checks flag issues and close them when they clear.
        </p>
        {!run?.leadership?.length && (
          <p className="text-sm">No leadership threads in this round.</p>
        )}
        {run?.leadership?.map(room => (
          <details
            className="bg-white rounded-xl border px-4 py-3"
            key={room.topic}
          >
            <summary className="font-semibold cursor-pointer">
              {room.topic} · {room.resolved ? "Closed" : "Open"}
            </summary>
            <p className="text-xs text-slate-500 mt-2">
              Opened {stamp(room.opened)}
            </p>
            {room.messages.map((m, i) => (
              <div
                key={i}
                className="my-3 rounded-xl p-3 bg-slate-100 text-sm break-words"
              >
                <strong>{m.by}</strong>{" "}
                <span className="text-xs text-slate-600">{stamp(m.at)}</span>
                <p className="mt-1">{m.text}</p>
              </div>
            ))}
          </details>
        ))}
      </div>
    </section>
  );
}
