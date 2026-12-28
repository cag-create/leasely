import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import type { Proposal } from "@shared/purchaseTerms";

const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });
function Summary({ v }: { v: Proposal }) {
  return (
    <div className="space-y-3 rounded-xl border bg-slate-50 p-4 text-slate-900">
      <strong>{v.title}</strong>
      <p>{v.kind}</p>
      <dl>
        {[
          ["Purchase price", money(v.price)],
          ["Down payment", money(v.down)],
          ["Amount financed", money(v.balance)],
          ["Fixed annual rate", (v.bps / 100).toFixed(2) + "%"],
          ["Term", v.months / 12 + " years · " + v.months + " months"],
          ["Monthly principal and interest", money(v.paymentCents / 100)],
        ].map(([label, value]) => (
          <div
            key={label}
            className="flex justify-between flex-wrap gap-2 py-2 border-b"
          >
            <dt>{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm">
        Assumes full amortization. Taxes, insurance and other costs are
        excluded. The final payment may vary with rounding.
      </p>
    </div>
  );
}
const answers = {
  agree: "Agreed in principle",
  discuss: "Requested changes",
  decline: "Declined",
};
export function PrivateTerms({
  code,
  request,
}: {
  code: string;
  request?: { id: number; email: string; reviewed: number };
}) {
  const q = trpc.purchaseTerms.status.useQuery(code);
  const reload = () => {
    void q.refetch();
  };
  const error = (e: { message: string }) => {
    toast.error(e.message);
    reload();
  };
  const send = trpc.purchaseTerms.send.useMutation({
    onSuccess: () => {
      toast.success("Terms email accepted for delivery");
      reload();
    },
    onError: error,
  });
  const withdraw = trpc.purchaseTerms.withdraw.useMutation({
    onSuccess: reload,
    onError: error,
  });
  if (!q.data) return null;
  const { quote, responses } = q.data;
  if (!request)
    return (
      <details className="my-3">
        <summary className="font-semibold cursor-pointer">
          Private financing terms · shown only after you send
        </summary>
        <Summary v={quote} />
      </details>
    );
  const row = responses.find(r => r.id === request.id);
  if (row?.answer)
    return (
      <div className="space-y-2 border-t py-3">
        <strong>
          {answers[row.answer as keyof typeof answers]} · {row.typedName}
        </strong>
        <p>{row.answeredAt && new Date(row.answeredAt).toLocaleString()}</p>
        <details>
          <summary>Terms reviewed</summary>
          <Summary v={row.snapshot} />
          <p>{row.snapshot.statement}</p>
        </details>
      </div>
    );
  if (row && new Date(row.expires) > new Date())
    return (
      <div>
        <p>Awaiting response until {new Date(row.expires).toLocaleString()}</p>
        <Button
          variant="outline"
          onClick={() => {
            if (confirm("Disable this private link?"))
              withdraw.mutate(request.id);
          }}
        >
          Withdraw link
        </Button>
      </div>
    );
  if (!request.reviewed)
    return <p>Mark reviewed to enable sending the private proposal.</p>;
  return (
    <div className="space-y-2">
      <Summary v={quote} />
      <Button
        disabled={send.isPending}
        onClick={() => {
          if (
            confirm(
              "Approve sending these proposed terms to " +
                request.email +
                "? The link expires in seven days."
            )
          )
            send.mutate({
              code,
              id: request.id,
              email: request.email,
              snapshot: JSON.stringify(quote),
            });
        }}
      >
        Approve and send terms
      </Button>
    </div>
  );
}
export default function PurchaseTerms() {
  const key = location.hash.slice(1);
  const open = trpc.purchaseTerms.open.useMutation();
  const respond = trpc.purchaseTerms.respond.useMutation();
  const [answer, setAnswer] = useState<keyof typeof answers>();
  return (
    <main className="mx-auto max-w-xl p-5 my-8 space-y-5">
      <p className="font-bold text-indigo-700">Keycove · Private proposal</p>
      <h1 className="text-2xl font-bold">Review purchase terms</h1>
      {respond.isSuccess ? (
        <p role="status">
          Response recorded. The seller can view your answer. No payment was
          taken.
        </p>
      ) : !open.data ? (
        <>
          <p>
            Open the proposed terms to review and respond. Keep this link
            private.
          </p>
          <Button disabled={open.isPending} onClick={() => open.mutate(key)}>
            View proposed terms
          </Button>
        </>
      ) : (
        <form
          className="space-y-4"
          onSubmit={e => {
            e.preventDefault();
            if (answer)
              respond.mutate({
                key,
                answer,
                name: String(new FormData(e.currentTarget).get("name")),
                confirmed: true,
              });
          }}
        >
          <Summary v={open.data} />
          <fieldset className="space-y-3">
            <legend className="font-semibold">Your response</legend>
            {(["agree", "discuss", "decline"] as const).map((a, i) => (
              <label className="flex items-center gap-3" key={a}>
                <input
                  type="radio"
                  name="decision"
                  value={a}
                  required
                  onChange={() => setAnswer(a)}
                />
                {
                  ["Agree in principle", "Discuss different terms", "Decline"][
                    i
                  ]
                }
              </label>
            ))}
          </fieldset>
          <label className="block">
            Full name
            <Input required minLength={2} maxLength={160} name="name" />
          </label>
          <label key={answer} className="flex gap-2 items-start">
            <input type="checkbox" required className="mt-1" />
            {answer === "agree"
              ? open.data.statement
              : "I confirm my selected response. No purchase contract is signed and no payment is authorized."}
          </label>
          <Button disabled={!answer || respond.isPending}>
            Record my response
          </Button>
        </form>
      )}
      {(open.error || respond.error) && (
        <p role="alert">{(open.error || respond.error)?.message}</p>
      )}
    </main>
  );
}
