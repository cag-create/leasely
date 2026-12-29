import { useState } from "react";
import { trpc } from "@/lib/trpc";
import {
  leaders,
  departments,
  type Leader,
  type Turn,
  cap,
  reserve,
} from "@shared/leadership";
import { Send, Plus } from "lucide-react";
const usd = (n: number) => "$" + (n / 1e6).toFixed(6).replace(/0{1,4}$/, "");
export default function LeadershipChat() {
  const [leader, choose] = useState<Leader>("CEO");
  const [delegate, assign] = useState<Turn["delegate"]>();
  const [message, edit] = useState("");
  const [before, page] = useState<number>();
  const [thread, select] = useState<string>();
  const [pending, wait] = useState(false);
  const q = trpc.commandCenter.leadership.history.useQuery(
    { before },
    { refetchInterval: pending ? 2500 : 60000, retry: false }
  );
  const send = trpc.commandCenter.leadership.send.useMutation({ retry: false });
  const rows = q.data?.rows ?? [];
  const selected = thread === undefined ? rows[0]?.turn.thread : thread;
  const turns = rows.filter(r => r.turn.thread === selected).reverse();
  const latest = turns[turns.length - 1]?.turn;
  const busy =
    pending ||
    !!(latest && !latest.finished && Date.now() - latest.at < 150000);
  const disabled = busy || !q.data || q.data.used > cap - reserve;
  const start = () => {
    page(undefined);
    setKey("");
    select("");
    edit("");
    assign(undefined);
    send.reset();
  };
  const [key, setKey] = useState("");
  const utils = trpc.useUtils();
  async function submit() {
    if (disabled || !message.trim()) return;
    const requestId = key || crypto.randomUUID();
    setKey(requestId);
    wait(true);
    try {
      const result = await send.mutateAsync({
        message,
        requestId,
        thread: selected || undefined,
        leader,
        delegate,
      });
      page(undefined);
      select(result.thread);
      edit("");
      setKey("");
      assign(undefined);
    } catch {
      // The mutation error is shown below. Keep this request ID for retries.
    } finally {
      wait(false);
      await utils.commandCenter.leadership.history.invalidate();
    }
  }
  if (q.error?.data?.code === "FORBIDDEN")
    return <p>Owner conversations are private.</p>;
  return (
    <section className="bg-white rounded-2xl border p-3 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <h5 className="font-bold">Your conversations</h5>
        <button
          type="button"
          disabled={pending}
          className="text-teal-800 flex items-center gap-1 text-sm font-semibold"
          onClick={start}
        >
          <Plus size={16} /> New chat
        </button>
      </div>
      <div className="text-xs text-slate-600 leading-5">
        Only you can see chats under this login. Sending shares your message,
        recent context and business counts with OpenAI. No customer messages are
        sent. Leave out personal and payment details.
      </div>
      {q.data && (
        <details className="text-xs text-slate-600">
          <summary className="cursor-pointer">
            {usd(q.data.used)} used or reserved of $1 · {q.data.period} UTC
          </summary>
          <p className="mt-2">
            Shared across owner logins. Each request reserves 1¢. After success
            the room keeps only the estimated model cost against the limit.
            Failed or interrupted requests keep the reservation to prevent
            overspending. Reservations are not charges.
          </p>
        </details>
      )}
      {q.error && (
        <p role="alert">
          Could not refresh chats.{" "}
          <button onClick={() => q.refetch()} className="underline">
            Retry
          </button>
        </p>
      )}
      <div className="flex gap-2 flex-wrap">
        <select
          className="text-sm rounded-lg border p-2 min-w-0 max-w-full flex-1"
          aria-label="Conversation"
          disabled={pending}
          value={selected || ""}
          onChange={e => {
            select(e.target.value);
            setKey("");
            edit("");
            assign(undefined);
            choose(
              rows.find(r => r.turn.thread === e.target.value)?.turn.leader ??
                leader
            );
          }}
        >
          <option value="">New conversation</option>
          {rows
            .filter(
              (r, i) =>
                rows.findIndex(a => a.turn.thread === r.turn.thread) === i
            )
            .map(({ turn: t }) => (
              <option key={t.thread} value={t.thread}>
                {t.leader} · {t.message.slice(0, 52)}
              </option>
            ))}
        </select>
        {q.data?.more && (
          <button
            disabled={pending}
            className="text-sm underline"
            onClick={() => {
              page(rows.at(-1)?.id);
              select(undefined);
              setKey("");
            }}
          >
            Older
          </button>
        )}
        {before && (
          <button
            disabled={pending}
            className="text-sm underline"
            onClick={() => {
              page(undefined);
              select(undefined);
              setKey("");
            }}
          >
            Latest
          </button>
        )}
      </div>
      <div
        className="space-y-3 text-sm [overflow-wrap:anywhere]"
        aria-live="polite"
      >
        {turns.map(({ turn: t }) => (
          <article key={t.requestId} className="space-y-2">
            <div className="rounded-2xl rounded-tr-sm ml-5 bg-[#163957] text-white p-3 whitespace-pre-wrap">
              <div className="text-xs text-teal-100 mb-1">
                You → {t.leader} · {new Date(t.at).toLocaleString()}
              </div>
              {t.message}
            </div>
            {t.jobs.map((j, i) => (
              <details key={i} className="rounded-lg border bg-slate-50 p-3">
                <summary className="cursor-pointer font-medium">
                  {t.leader} → {j.department} ·{" "}
                  {j.report
                    ? "Report ready"
                    : j.error
                      ? "Failed"
                      : Date.now() - t.at > 150000
                        ? "Interrupted"
                        : "Working"}
                </summary>
                <p className="my-2">{j.assignment}</p>
                <p className="whitespace-pre-wrap">{j.report}</p>
              </details>
            ))}
            {t.answer ? (
              <div className="bg-teal-50 rounded-2xl rounded-tl-sm mr-4 p-3 whitespace-pre-wrap">
                <strong className="block text-teal-900 mb-1">{t.leader}</strong>
                {t.answer}
              </div>
            ) : (
              <p>
                {Date.now() - t.at > 150000
                  ? "Interrupted. Review saved work before trying again."
                  : "Preparing your reply…"}
              </p>
            )}
          </article>
        ))}
      </div>
      <fieldset disabled={pending} className="space-y-3 min-w-0">
        <div className="flex gap-1 flex-wrap">
          {leaders.map(l => (
            <button
              key={l}
              type="button"
              className="px-3 py-2 text-sm rounded-xl border aria-pressed:bg-teal-800 aria-pressed:text-white"
              aria-pressed={l === leader}
              onClick={() => {
                choose(l);
                setKey("");
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <select
          className="w-full text-sm border rounded-xl p-2"
          aria-label="Delegate to"
          value={delegate ?? ""}
          onChange={e => {
            assign((e.target.value || undefined) as Turn["delegate"]);
            setKey("");
          }}
        >
          <option value="">Let {leader} decide who to involve</option>
          {departments.map(n => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <div className="flex flex-wrap gap-2">
          {[
            [
              "Close a signup",
              "Draft a follow-up for a property manager who likes free listings but is unsure about Pro.",
            ],
            [
              "Retain a customer",
              "Draft a respectful response to a Pro customer who wants to cancel because of cost.",
            ],
          ].map(([label, prompt]) => (
            <button
              key={label}
              className="text-xs border rounded-full px-3 py-2"
              onClick={() => {
                assign("Sales and Retention");
                edit(prompt);
                setKey("");
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <textarea
          aria-label="Message leadership"
          maxLength={1200}
          rows={3}
          className="w-full rounded-xl border p-3 text-base"
          value={message}
          placeholder={"Ask your " + leader + " a question or assign a task…"}
          onChange={e => {
            edit(e.target.value);
            setKey("");
          }}
        />
        <div className="flex justify-between items-center gap-2">
          <span className="text-xs text-slate-500">{message.length}/1200</span>
          <button
            type="button"
            className="bg-teal-800 text-white rounded-xl py-2.5 px-4 inline-flex items-center gap-2 disabled:opacity-50"
            disabled={disabled || !message.trim()}
            onClick={submit}
          >
            <Send size={15} />
            {pending ? "Working…" : "Send to " + leader}
          </button>
        </div>
      </fieldset>
      {q.data && q.data.used > cap - reserve && (
        <p role="alert">
          Monthly room limit reached. Messaging resets next month.
        </p>
      )}
      {send.error && (
        <p role="alert">
          {send.error.data?.code === "PRECONDITION_FAILED"
            ? send.error.message
            : "Couldn't confirm your message. Check the history before retrying."}
        </p>
      )}
    </section>
  );
}
