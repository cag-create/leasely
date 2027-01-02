import {OfferPhotos,PhotoEditor} from "@/components/OfferPhotos";
import { useAuth } from "@/_core/hooks/useAuth";
import {FormMic} from "@/components/ListingMic";
import {Conversation,PortalLink} from "./ApplicantInbox";
import { MapView } from "@/components/Map";
import { PrivateTerms } from "./PurchaseTerms";
import { useState } from "react";
import { useParams } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import {
  agreementText,
  offerSnapshot,
  structures,
  buyerFields,
  offerFields,
} from "@shared/buyers";
import { toast } from "sonner";
import { CheckCircle2, House } from "lucide-react";

const box = "space-y-4 rounded-2xl border bg-card p-5 sm:p-7 shadow-sm";
const cash = (s: string) =>
  Number(s).toLocaleString("en-US", { style: "currency", currency: "USD" });
function fail(e: { message: string }) {
  toast.error(e.message);
}
export default function BuyerApplication() {
  const code = useParams<{ code: string }>().code;
  const q = trpc.buyers.get.useQuery(code, { retry: false });
  const send = trpc.buyers.submit.useMutation();
  const [error, setError] = useState("");
  const offer = q.data;
  const snapshot = offer?.terms.trim() ? offerSnapshot(offer) : undefined;
  return (
    <main className="bg-slate-50 min-h-screen text-slate-900 pb-14">
      <header className="bg-[#17274C] text-white">
        <div className="max-w-2xl mx-auto px-5 py-7 space-y-3">
          <div className="flex gap-2 items-center font-bold">
            <House className="text-teal-300" /> Keycove
          </div>
          <p className="uppercase tracking-widest text-xs text-teal-200 font-bold">
            Buyer application
          </p>
          <h1 className="text-3xl font-bold break-words">
            {offer?.title ??
              (q.isLoading ? "Loading…" : "This link is unavailable")}
          </h1>
          <p>{offer?.kind}</p>
        </div>
      </header>
      <div className="max-w-2xl mx-auto p-4 space-y-4">
        {offer && <OfferPhotos photos={offer.photos} title={offer.title}/>}
        {offer && <PortalLink/>}
        {send.isSuccess ? (
          <section className={box}>
            <CheckCircle2 className="text-teal-600" />
            <h2 className="text-xl font-bold">Application received</h2>
            <p>
              The seller will review your proposal and can contact you directly.
              No payment is due.
            </p>
          </section>
        ) : offer ? (
          <form
            className="space-y-4"
            onSubmit={e => {
              e.preventDefault();
              setError("");
              const fields = buyerFields.safeParse(
                Object.fromEntries(new FormData(e.currentTarget))
              );
              if (!fields.success) {
                setError(
                  "Check " +
                    fields.error.issues[0].path.join(" ") +
                    ". " +
                    fields.error.issues[0].message
                );
                return;
              }
              send.mutate(
                {
                  ...fields.data,
                  offer: code,
                  consent: true,
                  snapshot,
                  accepted:
                    snapshot && new FormData(e.currentTarget).has("accepted")
                      ? true
                      : undefined,
                },
                {
                  onSuccess: () => window.scrollTo(0, 0),
                  onError: err => {
                    if (err.data?.code === "CONFLICT") {
                      void q.refetch();
                      setError(err.message);
                      return;
                    }
                    setError(
                      "Unable to confirm submission. Check with the seller before retrying."
                    );
                  },
                }
              );
            }}
          >
            {offer.point && (
              <details className="bg-white rounded-xl border p-3">
                <summary className="cursor-pointer font-semibold">
                  View approximate location
                </summary>
                <MapView
                  pins={[{ ...offer.point, label: "Property" }]}
                  className="mt-3 h-52 rounded-xl overflow-hidden"
                />
              </details>
            )}
            <div className="rounded-xl p-4 bg-teal-50 text-teal-950 text-sm space-y-2">
              <strong>Purchase terms</strong>
              <p className="whitespace-pre-wrap break-words">
                {offer.terms ||
                  "Tell the seller what terms would work for you."}
              </p>
              <p>
                No credit score or credit check is requested. Please leave out
                bank details, ID numbers and Social Security numbers.
              </p>
            </div>
            <FormMic scope="buyer"/>
            <section className={box}>
              <h2 className="text-xl font-bold">Your contact information</h2>
              {(
                [
                  ["name", "Full name", "text", 160],
                  [
                    "address",
                    "Current mailing address, city, state and ZIP",
                    "text",
                    300,
                  ],
                  ["email", "Email address", "email", 320],
                  ["phone", "Phone number (optional)", "tel", 40],
                ] as const
              ).map(([key, label, type, max]) => (
                <label className="block text-sm font-semibold" key={key}>
                  {label}
                  <Input
                    className="mt-2 h-11"
                    type={type}
                    name={key}
                    required={key !== "phone"}
                    maxLength={max}
                  />
                </label>
              ))}
            </section>
            <section className={box}>
              <h2 className="font-bold text-xl">
                Your budget and financing details
              </h2>
              {(
                [
                  ["down", "How much have you set aside for a down payment?"],
                  ["monthly", "What monthly housing payment can you afford?"],
                  ["income", "What is your monthly income before taxes?"],
                ] as const
              ).map(([key, label]) => (
                <label className="block font-semibold text-sm" key={key}>
                  {label}
                  <span className="flex items-center mt-2 gap-2">
                    $
                    <Input
                      className="h-11"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="99999999999.99"
                      step="0.01"
                      placeholder="0.00"
                      name={key}
                      required
                    />
                  </span>
                </label>
              ))}
              <label className="block font-semibold text-sm">
                Questions or additional details (optional)
                <Textarea
                  name="proposal"
                  className="mt-2"
                  maxLength={2000}
                  placeholder="Target move-in date or questions"
                />
              </label>
              <p className="text-sm">
                AI helps the seller summarize reported amounts. The seller makes
                all decisions. This is a nonbinding inquiry. It does not create
                a purchase agreement, guarantee financing or authorize a
                payment.
              </p>
              {snapshot && (
                <div
                  key={snapshot}
                  className="space-y-3 border rounded-xl p-4 bg-indigo-50 text-sm"
                >
                  <strong>Confirm the seller’s purchase terms</strong>
                  <p className="whitespace-pre-wrap break-words">
                    {offer.terms}
                  </p>
                  <label className="flex gap-3 font-semibold">
                    <input
                      className="size-5 shrink-0"
                      type="checkbox"
                      required
                      name="accepted"
                    />
                    {agreementText}
                  </label>
                </div>
              )}
              <label className="flex gap-3 text-sm">
                <input type="checkbox" className="size-5 shrink-0" required />I
                agree to share these details with the seller for review and to
                be contacted about this property.
              </label>
              {error && (
                <p role="alert" className="text-red-700">
                  {error}
                </p>
              )}
              <Button className="w-full h-12" disabled={send.isPending}>
                {send.isPending ? "Sending…" : "Submit buyer application"}
              </Button>
            </section>
          </form>
        ) : (
          <p>Ask the seller for an active buyer application link.</p>
        )}
      </div>
    </main>
  );
}

export function BuyerDesk() {
  const { user, loading } = useAuth();
  const q = trpc.buyers.mine.useQuery(undefined, { enabled: !!user });
  const isPro = !!q.data?.isPro;
  const reload = () => {
    void q.refetch();
  };
  const [edit, setEdit] = useState<string | null>(null);
  const [photos,setPhotos]=useState<string[]>([]);
  const [uploading,setUploading]=useState(false);
  const selected = q.data?.offers.find(x => x.code === edit);
  const save = trpc.buyers.save.useMutation({
    onSuccess: () => {
      setEdit(null);
      reload();
    },
    onError: fail,
  });
  const change = trpc.buyers.visibility.useMutation({
    onSuccess: reload,
    onError: fail,
  });
  const decide = trpc.buyers.decide.useMutation({
    onSuccess: reload,
    onError: fail,
  });
  const review = trpc.buyers.review.useMutation({
    onSuccess: reload,
    onError: fail,
  });
  const invite = trpc.buyers.invite.useMutation({
    onSuccess: () => toast.success("Invitation accepted for delivery"),
    onError: fail,
  });
  if (loading) return <p className="p-6">Loading…</p>;
  if (!user) return (
    <main className="max-w-lg mx-auto px-6 py-16 space-y-5">
      <h1 className="text-3xl font-bold">List a home for sale</h1>
      <p>Publish unlimited purchase and financing offers for free. Sign in to create your first listing or manage existing offers.</p>
      <Button asChild><a href="/login?next=/buyers">Sign in to list a home</a></Button>
    </main>
  );
  return (
    <DashboardLayout>
      <main className="mx-auto max-w-3xl p-4 space-y-5">
        {isPro && <>
        <a className="underline" href="/applications">
          Rental applications
        </a>
        <a className="underline ml-4" href="/agreements">
          Contracts &amp; leases
        </a>
        </>}
        <h1 className="text-2xl font-bold">Purchase listings and applications</h1>
        {q.data && !isPro && <p className="rounded-xl bg-teal-50 p-4 text-teal-950">
          Publish unlimited offers and contact applicants for free. <a className="underline" href="/pro">Explore Pro</a> for email invitations, AI summaries, approvals and contracts.
        </p>}
        <p>
          Create a private link first. Publish only when you’re ready for
          marketplace inquiries.
        </p>
        <Button disabled={uploading||save.isPending} onClick={() => {setPhotos([]);setEdit("")}}>New purchase listing</Button>
        {q.error && <p>{q.error.message}</p>}
        {edit !== null && (
          <form
            key={edit}
            className={box}
            onSubmit={e => {
              e.preventDefault();
              const v = offerFields.safeParse(
                Object.fromEntries(new FormData(e.currentTarget))
              );
              if (!v.success) return toast.error(v.error.issues[0].message);
              if(uploading||save.isPending)return;
              save.mutate({ ...v.data, photos, code: edit || undefined });
            }}
          >
            <FormMic scope="offer"/>
            <label className="block">
              Property name or address
              <Input
                required
                name="title"
                defaultValue={selected?.title}
                maxLength={180}
              />
            </label>
            <label className="block">
              Purchase type
              <select
                className="block w-full bg-background border rounded p-2"
                name="kind"
                defaultValue={selected?.kind}
              >
                {structures.map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="block">
              Seller terms shown to buyers (acceptance required when filled)
              <Textarea
                name="terms"
                maxLength={3000}
                defaultValue={selected?.terms}
                placeholder="Price, down payment, monthly amount, length and other terms"
              />
            </label>
            <PhotoEditor photos={photos} setPhotos={setPhotos} busy={uploading} setBusy={setUploading}/>
            <Button disabled={uploading||save.isPending}>Save listing</Button>{" "}
            <Button
              type="button"
              variant="outline"
              disabled={uploading||save.isPending} onClick={() => setEdit(null)}
            >
              Cancel
            </Button>
          </form>
        )}
        {q.data?.offers.map(o => {
          const url = location.origin + "/buy/" + o.code;
          const requests = q.data.requests.filter(r => r.offer === o.code);
          return (
            <section className={box + " break-words"} key={o.code}>
              <OfferPhotos key={o.photos?.join()} photos={o.photos} title={o.title}/>
              <h2 className="font-bold text-xl">{o.title}</h2>
              <p>{o.kind}</p>
              {!o.terms.trim() && <PrivateTerms code={o.code} />}
              <p className="whitespace-pre-wrap">{o.terms}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={uploading||save.isPending}
                  onClick={() => {
                    setPhotos(o.photos??[]);setEdit(o.code);
                    window.scrollTo(0, 0);
                  }}
                >
                  Edit public details
                </Button>
                <select
                  aria-label="Listing visibility"
                  className="border rounded p-2 bg-background"
                  value={o.visibility}
                  disabled={change.isPending}
                  onChange={e => {
                    const visibility = e.target.value as
                      | "public"
                      | "link"
                      | "paused";
                    if (
                      visibility !== "public" ||
                      confirm(
                        "Publish this listing and its terms on the public marketplace?"
                      )
                    )
                      change.mutate({ code: o.code, visibility });
                  }}
                >
                  <option value="link">Link only</option>
                  <option value="public">Public marketplace</option>
                  <option value="paused">Paused</option>
                </select>
              </div>
              {o.visibility !== "paused" && (
                <>
                  <a
                    className="text-primary underline break-all"
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {url}
                  </a>
                  <Button
                    className="block"
                    variant="outline"
                    onClick={async () => {
                      await navigator.clipboard.writeText(url);
                      toast.success("Link copied");
                    }}
                  >
                    Copy buyer link
                  </Button>
                  {isPro && <form
                    className="flex gap-2 flex-wrap"
                    onSubmit={e => {
                      e.preventDefault();
                      const email = String(
                        new FormData(e.currentTarget).get("email")
                      );
                      if (confirm("Send buyer application to " + email + "?"))
                        invite.mutate({ code: o.code, email });
                    }}
                  >
                    <Input
                      className="sm:w-auto"
                      type="email"
                      required
                      placeholder="Buyer email"
                      name="email"
                    />
                    <Button disabled={invite.isPending}>
                      Email application
                    </Button>
                  </form>}
                </>
              )}
              <h3 className="font-semibold">
                Applications ({requests.length})
              </h3>
              {requests.map(r => (
                <details key={r.id} className="rounded-xl border p-4 space-y-2">
                  <summary className="cursor-pointer font-semibold">
                    {r.name} ·{" "}
                    {r.approvedAt
                      ? "Approved"
                      : r.reviewed
                        ? "Reviewed"
                        : "New"}
                  </summary>
                  <Conversation kind="buyer" id={r.id}/><p>{r.address}</p>
                  <p>
                    {r.email} {r.phone}
                  </p>
                  <p>Down payment {cash(r.down)}</p>
                  <p>Monthly budget {cash(r.monthly)}</p>
                  <p>Monthly income {cash(r.income)}</p>
                  <p className="whitespace-pre-wrap">{r.proposal}</p>
                  {r.acceptedTerms && r.acceptedAt ? (
                    <details className="rounded-lg p-3 bg-teal-50 text-teal-950">
                      <summary className="font-semibold cursor-pointer">
                        Agreed in principle ·{" "}
                        {new Date(r.acceptedAt).toLocaleString()}
                      </summary>
                      <p>
                        {JSON.parse(r.acceptedTerms).title} ·{" "}
                        {JSON.parse(r.acceptedTerms).kind}
                      </p>
                      <p className="whitespace-pre-wrap my-2">
                        {JSON.parse(r.acceptedTerms).terms}
                      </p>
                      <p>{JSON.parse(r.acceptedTerms).statement}</p>
                    </details>
                  ) : (
                    <>
                      <p>Application terms not accepted on file</p>
                      {isPro && <PrivateTerms code={o.code} request={r} />}
                    </>
                  )}
                  {isPro && <>
                  <div className="p-4 bg-slate-50 text-slate-900 space-y-2 rounded-lg">
                    <strong>AI application summary</strong>
                    <p>
                      {r.aiReview ??
                        (r.nextWork
                          ? "Review queued. Refresh for updates."
                          : "No AI summary available.")}
                    </p>
                    <p className="text-sm">
                      Self-reported figures. Identity, funds and documents have
                      not been verified.
                    </p>
                    <p className="text-sm">
                      {r.alertAt
                        ? "Seller email accepted for delivery"
                        : r.nextWork
                          ? "Email pending"
                          : "Email delivery unconfirmed"}
                    </p>
                    {!r.nextWork && (!r.aiReview || !r.alertAt) && (
                      <Button
                        variant="outline"
                        disabled={decide.isPending}
                        onClick={() =>
                          decide.mutate({
                            action: "retry",
                            id: r.id,
                            code: o.code,
                          })
                        }
                      >
                        Retry missing review or email
                      </Button>
                    )}
                  </div>
                  {r.approvedAt ? (
                    <div className="space-y-2">
                      <p>
                        Approved · {new Date(r.approvedAt).toLocaleString()}
                      </p>
                      <Button asChild>
                        <a href={"/agreements?offer=" + o.code}>
                          Upload purchase contract
                        </a>
                      </Button>
                    </div>
                  ) : (
                    r.reviewed && (
                      <Button
                        disabled={decide.isPending}
                        onClick={() => {
                          if (
                            confirm(
                              "Approve " +
                                r.name +
                                " for contract preparation? No contract will be sent yet."
                            )
                          )
                            decide.mutate({
                              action: "approve",
                              id: r.id,
                              code: o.code,
                            });
                        }}
                      >
                        Approve buyer
                      </Button>
                    )
                  )}
                  </>}
                  {!r.reviewed && (
                    <Button
                      onClick={() => review.mutate({ id: r.id, code: o.code })}
                    >
                      Mark reviewed
                    </Button>
                  )}
                </details>
              ))}
            </section>
          );
        })}
      </main>
    </DashboardLayout>
  );
}
