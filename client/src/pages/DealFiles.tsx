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
  const get = trpc.dealFiles.receive.useMutation({ onSuccess: savePDF });
  return (
    <main className="p-5 mx-auto mt-12 max-w-lg">
      <section className={card}>
        <p className="font-bold text-indigo-600">Keycove · Private document</p>
        <h1 className="text-2xl font-bold">Purchase contract</h1>
        <p>
          Download the PDF to review the seller’s terms. This does not sign the
          contract or authorize payment. Keep this link private.
        </p>
        {get.error && (
          <p role="alert">
            This document is unavailable. Ask the seller for a new link.
          </p>
        )}
        <Button disabled={get.isPending} onClick={() => get.mutate(token)}>
          Download contract PDF
        </Button>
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
          Documents here do not change an agreement, request signatures or
          collect payment.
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
                {offers.map(o => (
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
            buyers.data?.requests.filter(r => r.offer === f.offer) ?? [];
          return (
            <section className={card} key={f.id}>
              <p className="font-semibold text-sm">
                {f.category} · {offer?.title ?? lease?.address}
              </p>
              <h2 className="text-xl font-bold">{f.label}</h2>
              <Button
                variant="outline"
                disabled={download.isPending}
                onClick={() => download.mutate(f.id)}
              >
                Download PDF
              </Button>
              {f.recipient ? (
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
                    const buyer = recipients.find(
                      r =>
                        r.id ===
                        Number(new FormData(e.currentTarget).get("buyer"))
                    );
                    const email = buyer?.email ?? lease?.email;
                    if (
                      email &&
                      confirm("Share " + f.label + " and email " + email + "?")
                    )
                      share.mutate({ id: f.id, email, buyer: buyer?.id });
                  }}
                >
                  {offer ? (
                    <label className="block">
                      Buyer for this listing
                      <select required name="buyer" className={select}>
                        <option value="">
                          {recipients.length
                            ? "Select an applicant"
                            : "Waiting for a buyer application"}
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
                    {offer
                      ? "Email 7-day private link"
                      : "Share in portal and email"}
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
