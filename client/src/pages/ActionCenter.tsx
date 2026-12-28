import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Sparkles, ArrowUpRight, CheckCircle2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
export default function ActionCenter() {
  const tasks = trpc.operations.tasks.useQuery(undefined, {
    refetchInterval: 90000,
    retry: 1,
  });
  const { data: me } = trpc.auth.me.useQuery();
  const key = "keycove:autoBrief:" + me?.id;
  const [filter, setFilter] = useState("All");
  const [picked, setPicked] = useState("");
  const [message, setMessage] = useState("");
  const [handled, setHandled] = useState<string[]>([]);
  const tried = useRef(false);
  const ai = trpc.operations.drafts.useMutation({
    onError: () =>
      toast.error("AI is unavailable. You can still write a follow-up."),
  });
  const send = trpc.operations.sendFollowup.useMutation({
    onSuccess: () => {
      setHandled(prev => [...prev, picked]);
      setPicked("");
      toast.success("Email accepted for delivery.");
    },
    onError: e => toast.error(e.message),
  });
  const rows = tasks.data ?? [];
  const canDraft = rows.some(t => t.email);
  const draft = ai.mutate;
  useEffect(() => {
    if (
      me &&
      canDraft &&
      !tried.current &&
      (localStorage.getItem(key) ?? (me.role === "admin" ? "yes" : "no")) ===
        "yes"
    ) {
      tried.current = true;
      draft();
    }
  }, [me, canDraft, draft, key]);
  const kinds = ["All", ...Array.from(new Set(rows.map(t => t.kind)))];
  const chosen = kinds.includes(filter) ? filter : "All";
  const visible = rows.filter(t => chosen === "All" || chosen === t.kind);
  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl space-y-5 py-4">
        <div className="rounded-3xl bg-[#14274b] p-6 text-white sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-indigo-200">
                Portfolio ·{" "}
                {new Date().toLocaleDateString(undefined, {
                  month: "long",
                  day: "numeric",
                })}
              </p>
              <h1 className="my-2 text-3xl font-bold">Action center</h1>
            </div>
            <Button
              variant="secondary"
              disabled={!canDraft || ai.isPending || !!ai.data}
              onClick={() => ai.mutate()}
            >
              <Sparkles size={16} />
              {ai.isPending
                ? "Preparing drafts…"
                : ai.data
                  ? "Drafts ready"
                  : "Prepare AI drafts"}
            </Button>
          </div>
          <p className="text-sm leading-relaxed text-slate-200 max-w-xl">
            Urgent repairs appear first. Review lease signatures, reconcile
            rent, and invite new tenants. Each message needs your approval.
          </p>
          <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold">
            <Link href="/crm">Add tenant ↗</Link>
            <Link href="/leases/send">Start lease ↗</Link>
            <Link href="/work-orders">Manage repairs ↗</Link>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {kinds.map(k => (
            <button
              key={k}
              aria-pressed={chosen === k}
              className={
                "rounded-full px-3 py-2 text-sm font-semibold " +
                (chosen === k
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-slate-700 border")
              }
              onClick={() => setFilter(k)}
            >
              {k} ·{" "}
              {k === "All"
                ? rows.length
                : rows.filter(t => t.kind === k).length}
            </button>
          ))}
          <Button
            variant="ghost"
            onClick={() => tasks.refetch()}
            aria-label="Refresh tasks"
          >
            <RefreshCw size={16} />
          </Button>
        </div>
        {me?.emailVerified === 0 && me.role !== "admin" && (
          <Link
            href="/dashboard"
            className="block rounded-xl bg-amber-50 text-amber-950 p-4"
          >
            Verify your email to receive replies directly →
          </Link>
        )}
        {tasks.isLoading ? (
          <p>Loading your portfolio…</p>
        ) : tasks.error ? (
          <Button onClick={() => tasks.refetch()}>
            Couldn’t load tasks. Retry
          </Button>
        ) : !visible.length ? (
          <div className="rounded-2xl bg-white border p-8 text-center">
            <CheckCircle2 className="mx-auto mb-3 text-emerald-600" />
            <h2 className="font-bold">No open follow-ups</h2>
            <p className="text-sm mt-2">
              Add occupied units in Properties &amp; tenants or import your
              existing portfolio.
            </p>
            <Link
              className="mt-4 inline-block text-indigo-700 font-semibold"
              href="/move-to-keycove"
            >
              Import portfolio →
            </Link>
          </div>
        ) : (
          <div className="divide-y bg-white border rounded-2xl">
            {visible.map(t => {
              const id = t.kind + t.id;
              const template =
                t.kind === "Renewal"
                  ? "renewal"
                  : t.kind === "Signature"
                    ? "signature"
                    : t.kind === "Urgent repair"
                      ? "urgent"
                      : "repair";
              return (
                <article key={id} className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 break-words">
                      <p
                        className={
                          "text-xs uppercase tracking-wider font-bold " +
                          (t.kind === "Urgent repair"
                            ? "text-red-700"
                            : "text-indigo-700")
                        }
                      >
                        {t.kind}
                      </p>
                      <h2 className="font-bold text-lg mt-1">{t.title}</h2>
                      <p className="text-sm text-slate-600">{t.detail}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 items-center">
                      <Link
                        className="text-sm font-semibold flex items-center gap-1 px-2 py-2"
                        href={t.path}
                      >
                        {t.action}
                        <ArrowUpRight size={14} />
                      </Link>
                      {t.email && (
                        <Button
                          variant="outline"
                          disabled={send.isPending || handled.includes(id)}
                          onClick={() => {
                            setPicked(id);
                            setMessage(ai.data?.[template] ?? "");
                          }}
                        >
                          {handled.includes(id)
                            ? "Submitted"
                            : ai.data
                              ? "Review draft"
                              : "Write message"}
                        </Button>
                      )}
                    </div>
                  </div>
                  {picked === id && t.email && (
                    <div className="mt-4 rounded-xl bg-slate-50 p-4 space-y-3">
                      <label className="block text-sm font-medium break-all">
                        To {t.email}
                        <textarea
                          className="mt-2 p-3 bg-white rounded-lg border w-full"
                          rows={5}
                          value={message}
                          maxLength={1500}
                          onChange={e => setMessage(e.target.value)}
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          disabled={send.isPending || message.trim().length < 5}
                          onClick={() => {
                            if (confirm("Send this email to " + t.email + "?"))
                              send.mutate({
                                kind: t.kind,
                                id: t.id,
                                email: t.email!,
                                message,
                              });
                          }}
                        >
                          Send email
                        </Button>
                        {ai.data && (
                          <Button
                            variant="outline"
                            onClick={() => setMessage(ai.data![template])}
                          >
                            Use AI draft
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          disabled={send.isPending}
                          onClick={() => setPicked("")}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
