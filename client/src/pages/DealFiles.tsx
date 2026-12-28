import {NoteEditor,NoteSchedule} from "@/components/NoteSchedule";
import { signStatement } from "@shared/buyers";
import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { savePDF } from "@/lib/dealPdf";
import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

const err = (e: { message: string }) => toast.error(e.message);
const card = "rounded-xl p-5 space-y-4 border bg-card break-words";
const select = "block mt-2 border rounded-lg bg-background w-full p-2";
export function ReceiveFile() {
  const token = window.location.hash.slice(1);
  const [review, setReview] = useState(false);
  const request = trpc.dealFiles.requestCode.useMutation({
    onError: err,
    onSuccess: () => {
      open.reset();
      setReview(false);
      toast.success("Check the email used on your application.");
    },
  });
  const open = trpc.dealFiles.open.useMutation({ onError: err });
  const sign = trpc.dealFiles.sign.useMutation({ onError: err });
  const old = trpc.dealFiles.receive.useMutation({
    onSuccess: savePDF,
    onError: err,
  });
  const file = open.data;
  const signed = sign.data?.signedAt ?? file?.signedAt;
  return (
    <main className="p-4 mx-auto mt-8 max-w-xl">
      <section className={card}>
        <p className="font-semibold text-indigo-600">Keycove · Buyer portal</p>
        <h1 className="text-2xl font-bold">
          {file?.label ?? "Purchase contract"}
        </h1>
        {!file ? (
          <>
            <p>
              Verify your email to review the contract. Opening this portal does
              not sign anything or authorize payment.
            </p>
            <Button
              disabled={request.isPending}
              onClick={() => request.mutate(token)}
            >
              {request.isSuccess ? "Send a new code" : "Email my access code"}
            </Button>
            {request.isSuccess && (
              <form
                className="space-y-3"
                onSubmit={e => {
                  e.preventDefault();
                  open.mutate({
                    token,
                    code: String(new FormData(e.currentTarget).get("code")),
                  });
                }}
              >
                <label>
                  Six-digit code · valid for 10 minutes
                  <Input
                    name="code"
                    autoComplete="one-time-code"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                  />
                </label>
                <Button disabled={open.isPending}>
                  Verify and open portal
                </Button>
              </form>
            )}
            {request.isError && (
              <Button variant="outline" onClick={() => old.mutate(token)}>
                Download earlier review-only PDF
              </Button>
            )}
          </>
        ) : (
          <>
            {file.noteSchedule&&<NoteSchedule loan={JSON.parse(file.noteSchedule)}/>}
            {signed && (
              <p role="status">
                Buyer signed · {new Date(signed).toLocaleString()}. Save your
                copy before the invitation expires.
              </p>
            )}
            <Button
              variant="outline"
              onClick={() => {
                savePDF(sign.data ?? file);
                setReview(true);
              }}
            >
              {signed ? "Download signed PDF" : "Download contract for review"}
            </Button>
            {!signed && (
              <>
                <p>
                  Read the complete PDF before signing. If changes are needed,
                  contact the seller. Your session lasts 30 minutes.
                </p>
                {review && (
                  <form
                    className="space-y-4"
                    onSubmit={e => {
                      e.preventDefault();
                      const name = String(
                        new FormData(e.currentTarget).get("name")
                      );
                      if (
                        confirm(
                          "Sign this purchase contract electronically as " +
                            name +
                            "?"
                        )
                      )
                        sign.mutate({
                          name,
                          token,
                          session: file.session,
                          digest: file.digest,
                          agree: true,
                        });
                    }}
                  >
                    <label>
                      Full name exactly as on your application
                      <Input required name="name" maxLength={160} />
                    </label>
                    <label className="flex gap-3">
                      <input
                        type="checkbox"
                        required
                        className="size-5 shrink-0"
                      />
                      {signStatement}
                    </label>
                    <Button disabled={sign.isPending}>
                      Sign purchase contract
                    </Button>
                  </form>
                )}
                <button
                  className="text-sm underline block"
                  onClick={() => {
                    open.reset();
                    request.reset();
                    setReview(false);
                  }}
                >
                  Start verification again
                </button>
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}
export default function DealFiles() {
  const buyers = trpc.buyers.mine.useQuery();
  const q = trpc.dealFiles.list.useQuery();
  const [target, setTarget] = useState(() =>
    new URLSearchParams(location.search).get("offer")
      ? "purchase:" + new URLSearchParams(location.search).get("offer")
      : ""
  );
  const refresh = () => {
    void q.refetch();
  };
  const upload = trpc.dealFiles.upload.useMutation({
    onSuccess: () => {
      toast.success("Private PDF saved");
      refresh();
    },
    onError: err,
  });
  const download = trpc.dealFiles.download.useMutation({
    onSuccess: savePDF,
    onError: err,
  });
  const share = trpc.dealFiles.share.useMutation({
    onSuccess: () => {
      toast.success("Email accepted for delivery");
      refresh();
    },
    onError: err,
  });
  const revoke = trpc.dealFiles.revoke.useMutation({
    onSuccess: () => {
      toast.success("Access revoked");
      refresh();
    },
    onError: err,
  });
  const offers = buyers.data?.offers ?? [],
    leases = q.data?.leases ?? [];
  const [type, key] = target.split(":");
  return (
    <DashboardLayout>
      <main className="max-w-3xl mx-auto p-4 space-y-5">
        <div className="flex gap-4 flex-wrap underline">
          <a href="/buyers">Buyer applications</a>
          <a href="/leases">Leases</a>
        </div>
        <h1 className="font-bold text-2xl">Contracts &amp; leases</h1>
        <p>
          Upload a PDF for private review. Sharing requires confirmation.
          Approve the application first, then select the buyer to request a
          signature. Rental PDFs here are for review only.
        </p>
        {q.error && <p role="alert">{q.error.message}</p>}
        <form
          className={card}
          onSubmit={e => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            const file = data.get("pdf");
            if (!(file instanceof File) || !file.size || file.size > 5242880)
              return toast.error("Choose a PDF up to 5 MB.");
            const label = String(data.get("label"));
            const reader = new FileReader();
            reader.onerror = () => toast.error("Could not read PDF.");
            reader.onload = () =>
              upload.mutate(
                {
                  label,
                  content: String(reader.result).split(",")[1],
                  target:
                    type === "purchase"
                      ? { type: "purchase", code: key }
                      : { type: "lease", id: Number(key) },
                },
                {
                  onSuccess: () => {
                    form.reset();
                    setTarget("");
                  },
                }
              );
            reader.readAsDataURL(file);
          }}
        >
          <label className="block">
            Property and agreement type
            <select
              className={select}
              value={target}
              required
              onChange={e => setTarget(e.target.value)}
            >
              <option value="">
                Select a purchase listing or rental lease
              </option>
              <optgroup label="Purchase contracts">
                {offers
                  .filter(o =>
                    buyers.data?.requests.some(
                      r => r.offer === o.code && r.approvedAt
                    )
                  )
                  .map(o => (
                    <option key={o.code} value={"purchase:" + o.code}>
                      {o.kind} · {o.title}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Rental leases">
                {leases.map(l => (
                  <option key={l.id} value={"lease:" + l.id}>
                    {l.address} · {l.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <label className="block">
            Document name
            <Input
              name="label"
              required
              maxLength={140}
              placeholder="For example, purchase terms for review"
            />
          </label>
          <label className="block">
            PDF up to 5 MB
            <Input
              name="pdf"
              required
              type="file"
              accept="application/pdf,.pdf"
            />
          </label>
          <Button disabled={upload.isPending}>Upload private PDF</Button>
          <p className="text-sm">
            For the rental e-signature workflow,{" "}
            <a className="underline" href="/leases/send/upload">
              upload a lease for signing
            </a>
            .
          </p>
        </form>
        {q.data?.files.map(f => {
          const lease = leases.find(l => l.id === f.lease);
          const offer = offers.find(o => o.code === f.offer);
          const recipients =
            buyers.data?.requests.filter(
              r => r.offer === f.offer && r.approvedAt
            ) ?? [];
          return (
            <section className={card} key={f.id}>
              <p className="font-semibold text-sm">
                {f.category} · {offer?.title ?? lease?.address}
              </p>
              <h2 className="text-xl font-bold">{f.label}</h2>
              {f.noteSchedule&&f.recipient&&<NoteSchedule loan={JSON.parse(f.noteSchedule)}/>}
              <Button
                variant="outline"
                disabled={download.isPending}
                onClick={() => download.mutate(f.id)}
              >
                {f.signedAt ? "Download signed PDF" : "Download PDF"}
              </Button>
              {f.signedAt ? (
                <p>
                  Buyer signed · {f.recipient} ·{" "}
                  {new Date(f.signedAt).toLocaleString()}
                </p>
              ) : f.recipient ? (
                <div className="space-y-3">
                  <p>
                    {f.expires && new Date(f.expires) < new Date()
                      ? "Expired"
                      : "Shared with"}{" "}
                    {f.recipient}
                    {f.expires
                      ? " · " + new Date(f.expires).toLocaleDateString()
                      : " · Tenant portal"}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (
                        confirm(
                          "Revoke access? Downloaded copies will remain with the recipient."
                        )
                      )
                        revoke.mutate(f.id);
                    }}
                  >
                    Revoke access
                  </Button>
                </div>
              ) : (
                <form
                  className="space-y-3"
                  onSubmit={e => {
                    e.preventDefault();
                    const rawLoan=new FormData(e.currentTarget).get("loan");
                    if(rawLoan==="")return toast.error("Check your note terms.");
                    const buyer = recipients.find(
                      r =>
                        r.id ===
                        Number(new FormData(e.currentTarget).get("buyer"))
                    );
                    const email = buyer?.email ?? lease?.email;
                    if (
                      email &&
                      confirm(
                        (buyer ? "Request signature on " : "Share ") +
                          f.label +
                          " and email " +
                          email +
                          "?"
                      )
                    )
                      share.mutate({ id: f.id, email, buyer: buyer?.id,loan:rawLoan?JSON.parse(String(rawLoan)):undefined });
                  }}
                >
                  {offer&&<NoteEditor terms={offer.terms}/>}
                  {offer ? (
                    <label className="block">
                      Buyer for this listing
                      <select required name="buyer" className={select}>
                        <option value="">
                          {recipients.length
                            ? "Select an applicant"
                            : "Approve a buyer first"}
                        </option>
                        {recipients.map(r => (
                          <option key={r.id} value={r.id}>
                            {r.name} · {r.email}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <p>Tenant portal · {lease?.email}</p>
                  )}
                  <Button
                    disabled={share.isPending || (!lease && !recipients.length)}
                  >
                    {offer ? "Send for signature" : "Share in portal and email"}
                  </Button>
                </form>
              )}
            </section>
          );
        })}
      </main>
    </DashboardLayout>
  );
}
