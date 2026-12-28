import { Link } from "wouter";
import { CheckCircle2, Clock, AlertCircle } from "lucide-react";
import { trpc } from "@/lib/trpc";

export default function RentPaymentSuccess() {
  const session = new URLSearchParams(location.search).get("session_id") ?? "";
  const valid = /^cs_(test_|live_)?[A-Za-z0-9_]{15,240}$/.test(session);
  const query = trpc.marketplace.paymentResult.useQuery(
    { session },
    {
      enabled: valid,
      retry: 1,
      refetchInterval: q =>
        q.state.data?.status === "pending" && q.state.dataUpdateCount < 8
          ? 4000
          : false,
    }
  );
  const p = query.data;
  const Icon =
    p?.status === "paid"
      ? CheckCircle2
      : p?.status === "pending"
        ? Clock
        : AlertCircle;
  const labels = {
    paid: "Payment confirmed",
    pending: "Waiting for confirmation",
    failed: "Payment failed",
    refunded: "Payment refunded",
  };
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-5">
      <section className="bg-white shadow-sm rounded-3xl border max-w-md p-7 text-center space-y-5">
        <p className="text-xs tracking-widest text-slate-500 uppercase">
          Keycove · Rent
        </p>
        <Icon
          size={48}
          className={
            "mx-auto " +
            (p?.status === "paid" ? "text-emerald-600" : "text-indigo-700")
          }
        />
        <h1 className="font-bold text-2xl">
          {p
            ? labels[p.status]
            : query.isLoading
              ? "Checking payment…"
              : "Unable to verify payment"}
        </h1>
        {p && (
          <p className="text-3xl font-bold">
            {(p.amount / 100).toLocaleString("en-US", {
              style: "currency",
              currency: "USD",
            })}
          </p>
        )}
        <p className="text-slate-600">
          {p?.status === "paid"
            ? "Payment recorded " +
              (p.paidAt ? new Date(p.paidAt).toLocaleDateString() : "")
            : p?.status === "failed"
              ? "Contact your property manager before trying again."
              : p?.status === "refunded"
                ? "Contact your property manager about the refund."
                : "Bank transfers may take time. Check with your property manager before submitting another payment."}
        </p>
        {valid && (!p || p.status === "pending") && (
          <button
            className="text-indigo-700 font-semibold"
            disabled={query.isFetching}
            onClick={() => query.refetch()}
          >
            Check again
          </button>
        )}
        {p?.status === "paid" && (
          <button
            className="text-indigo-700 font-semibold print:hidden"
            onClick={() => window.print()}
          >
            Print confirmation
          </button>
        )}
        <Link
          href={
            localStorage.getItem("leasely_tenant_token")
              ? "/tenant/dashboard"
              : "/tenant/login"
          }
          className="block text-white bg-indigo-600 p-3 rounded-xl font-semibold print:hidden"
        >
          Open tenant portal
        </Link>
      </section>
    </main>
  );
}
