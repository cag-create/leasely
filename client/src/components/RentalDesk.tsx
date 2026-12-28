import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import {
  Copy,
  ArrowUpRight,
  Sparkles,
  Users,
  Landmark,
  Mail,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";

export function RentalDesk({
  userId,
  ready,
  checking,
  invite,
}: {
  userId: number;
  ready: boolean;
  checking: boolean;
  invite: () => void;
}) {
  const utils = trpc.useUtils();
  const summary = trpc.operations.summary.useQuery(undefined, {
    staleTime: 60000,
  });
  const email = trpc.operations.emailReady.useQuery(undefined, {
    staleTime: 300000,
  });
  const roster = trpc.crm.listTenants.useQuery({}, { staleTime: 60000 });
  const tenants = roster.data?.filter(t => t.status === "active") ?? [];
  const [selected, setSelected] = useState("");
  const [draft, setDraft] = useState("");
  const [fallback, setFallback] = useState("");
  const tenant = tenants.find(t => String(t.id) === selected);
  const ai = trpc.operations.brief.useMutation({
    onSuccess: r => setDraft(r.draft),
    onError: () =>
      toast.error("AI is unavailable. Your work queue is still available."),
  });
  const profile = trpc.auth.me.useQuery();
  const [verifying, setVerifying] = useState(false);
  const preference = "keycove:autoBrief:" + userId;
  const [automatic, setAutomatic] = useState(
    () =>
      (localStorage.getItem(preference) ??
        (profile.data?.role === "admin" ? "yes" : "no")) === "yes"
  );
  const started = useRef(false);
  const generate = ai.mutate;
  useEffect(() => {
    if (automatic && summary.data && !started.current) {
      started.current = true;
      generate();
    }
  }, [automatic, summary.data, generate]);
  const send = trpc.crm.emailRentInvite.useMutation({
    onSuccess: r => toast.success("Rent link submitted for " + r.email),
    onError: e => toast.error(e.message),
  });
  async function copyLink() {
    if (!tenant) return;
    try {
      const result = await utils.crm.getRentLink.fetch(
        { crmTenantId: tenant.id },
        { staleTime: 0 }
      );
      if (!result.bankReady) return toast.error("Finish payout setup first.");
      try {
        await navigator.clipboard.writeText(result.url);
        toast.success("Private link copied for " + tenant.firstName);
      } catch {
        setFallback(result.url);
      }
    } catch {
      toast.error("Could not create this payment link.");
    }
  }
  const s = summary.data;
  return (
    <section className="mb-8 rounded-3xl border border-slate-200 shadow-sm overflow-hidden bg-white">
      <div className="bg-[#162851] text-white p-5 md:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">Today’s work</h2>
            <p className="text-sm text-indigo-100 mt-1">
              Review your portfolio.{" "}
              <Link
                href="/actions"
                className="underline underline-offset-4 text-white"
              >
                Open action center →
              </Link>
            </p>
          </div>
          <Button
            className="bg-white text-indigo-950 hover:bg-indigo-50"
            disabled={!s || ai.isPending}
            onClick={() => ai.mutate()}
          >
            <Sparkles size={16} />
            {ai.isPending ? "Preparing…" : "Draft my plan with AI"}
          </Button>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm text-indigo-100">
          <input
            type="checkbox"
            checked={automatic}
            onChange={e => {
              setAutomatic(e.target.checked);
              localStorage.setItem(preference, e.target.checked ? "yes" : "no");
            }}
          />{" "}
          Prepare my AI plan when I open this dashboard
        </label>
        {summary.isError ? (
          <button className="mt-4 underline" onClick={() => summary.refetch()}>
            Retry portfolio summary
          </button>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
            {(
              [
                ["Emergency repairs", s?.emergencies, "/work-orders"],
                ["Open repairs", s?.repairs, "/work-orders"],
                ["Past-due periods", s?.overduePeriods, "/leases"],
                ["Leases ending in 30 days", s?.expiringLeases, "/leases"],
              ] as const
            ).map(([label, n, href]) => (
              <Link
                key={label}
                href={href}
                className="p-3 rounded-xl bg-white/10 hover:bg-white/20"
              >
                <ArrowUpRight size={16} className="float-right" />
                <strong className="block text-2xl">{n ?? "…"}</strong>
                <span className="text-sm text-indigo-100">{label}</span>
              </Link>
            ))}
          </div>
        )}
        {!!s?.emergencies && (
          <Link
            href="/work-orders"
            className="block mt-3 font-semibold text-amber-200 underline"
          >
            Review emergency requests now
          </Link>
        )}
        {ai.data && (
          <div className="mt-5 space-y-3">
            <p>{ai.data.plan}</p>
            <label className="block text-sm">
              Suggested message · review before sharing
              <textarea
                className="mt-1 w-full rounded-xl bg-white text-slate-900 p-3"
                rows={3}
                value={draft}
                onChange={e => setDraft(e.target.value)}
              />
            </label>
            <Button
              variant="secondary"
              onClick={() =>
                navigator.clipboard
                  .writeText(draft)
                  .then(() => toast.success("Draft copied"))
                  .catch(() =>
                    toast.error("Select the draft to copy it manually.")
                  )
              }
            >
              Copy draft
            </Button>
          </div>
        )}
      </div>
      <div className="p-5 md:p-7 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0 space-y-3">
          <h3 className="font-bold text-lg">Collect rent privately</h3>
          <p className="text-sm text-slate-600">
            Use an occupied unit without publishing a listing. Each link is
            specific to one tenant.
          </p>
          {checking ? (
            <p>Checking payouts…</p>
          ) : !ready ? (
            <Link
              href="/payouts"
              className="inline-flex gap-2 items-center bg-indigo-600 text-white rounded-lg font-semibold px-4 py-3"
            >
              <Landmark size={16} /> Set up rent payouts
            </Link>
          ) : null}
          {roster.isError ? (
            <button onClick={() => roster.refetch()}>
              Retry loading tenants
            </button>
          ) : (
            tenants.length > 0 &&
            ready && (
              <>
                <select
                  className="w-full border rounded-lg p-3 bg-white"
                  aria-label="Rent recipient"
                  value={selected}
                  onChange={e => {
                    setSelected(e.target.value);
                    setFallback("");
                  }}
                >
                  <option value="">Select an active tenant</option>
                  {tenants.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.firstName} {t.lastName} · {t.email || "No email"}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={!tenant} onClick={copyLink}>
                    <Copy size={15} /> Copy private link
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!tenant?.email || !email.data || send.isPending}
                    onClick={() => {
                      if (
                        tenant &&
                        confirm(
                          "Email a private rent link to " + tenant.email + "?"
                        )
                      )
                        send.mutate({ crmTenantId: tenant.id });
                    }}
                  >
                    <Mail size={15} /> Email link
                  </Button>
                </div>
                {fallback && (
                  <input
                    aria-label="Private payment link"
                    className="border w-full p-2 rounded"
                    readOnly
                    value={fallback}
                    onFocus={e => e.target.select()}
                  />
                )}
              </>
            )
          )}
          <Link
            href="/crm"
            className="block font-semibold text-indigo-700 text-sm"
          >
            {tenants.length
              ? "Manage properties and tenants"
              : "Add a property and tenant"}{" "}
            →
          </Link>
        </div>
        <div className="space-y-3">
          <h3 className="font-bold text-lg">Tenant access</h3>
          <p className="text-sm text-slate-600">
            Invite tenants to see rental details and request repairs.
          </p>
          <Button variant="outline" onClick={invite}>
            <Users size={16} /> Manage invitations
          </Button>
          {profile.data?.emailVerified === 0 && (
            <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              Your Keycove email is still unverified.
              <button
                className="block underline mt-1"
                disabled={verifying}
                onClick={async () => {
                  setVerifying(true);
                  try {
                    const response = await fetch(
                      "/api/auth/resend-verification",
                      {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ email: profile.data?.email }),
                      }
                    );
                    if (!response.ok) throw new Error();
                    toast.success(
                      "Check your inbox for the verification link."
                    );
                  } catch {
                    toast.error(
                      "Could not request verification. Please try again."
                    );
                  } finally {
                    setVerifying(false);
                  }
                }}
              >
                Request verification email
              </button>
            </div>
          )}
          {!email.isLoading && !email.data && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              Email sender unverified or unreachable. Invitations and login
              codes may fail.{" "}
              <button className="underline" onClick={() => email.refetch()}>
                Recheck
              </button>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
