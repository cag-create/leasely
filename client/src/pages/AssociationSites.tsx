import { usePortalUrl } from "@/usePortalUrl";
import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { FormMic } from "@/components/ListingMic";
import { Site, siteInput, liveLink } from "@shared/sites";
import { toast } from "sonner";
import { Landmark, ExternalLink } from "lucide-react";
const blank: Site = {
  name: "",
  slug: "hoa-",
  email: "",
  phone: "",
  instructions: "",
  description: "",
  published: false,
  paymentUrl: "",
  color: "#153b55",
};
const field =
  "mt-1 block w-full rounded-lg border bg-white p-3 text-base font-normal text-slate-900";
const box =
  "space-y-4 rounded-2xl border bg-white p-5 text-slate-900 shadow-sm";
function Preview({
  site,
  draft = false,
}: {
  site: Omit<Site, "slug" | "published">;
  draft?: boolean;
}) {
  return (
    <article className="overflow-hidden rounded-3xl border bg-white text-slate-900 shadow-sm [overflow-wrap:anywhere]">
      <div
        className="p-6 sm:p-9 bg-slate-950 text-white"
        style={{ borderTop: "10px solid " + site.color }}
      >
        <p className="flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-teal-200">
          <Landmark size={18} />
          Homeowners association
        </p>
        <h1 className="my-4 text-3xl font-bold">
          {site.name || "Your association"}
        </h1>
        <p className="whitespace-pre-wrap">{site.description}</p>
      </div>
      <div className="p-6 space-y-4">
        <h2 className="text-xl font-bold">Member dues</h2>
        <p className="whitespace-pre-wrap">{site.instructions}</p>
        {liveLink.safeParse(site.paymentUrl).success ? (
          <>
            <p className="text-sm text-slate-600">
              Check the association name and amount on Stripe before paying.
              Your association confirms the payment and maintains your balance.
            </p>
            <Button asChild>
              <a
                href={site.paymentUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {draft ? "Check Stripe link" : "Pay dues on Stripe"}{" "}
                <ExternalLink size={16} />
              </a>
            </Button>
          </>
        ) : (
          <p>Contact the association for payment instructions.</p>
        )}
        <div className="border-t pt-4">
          <h2 className="font-bold">Contact the association</h2>
          <a
            className="block underline text-indigo-700"
            href={"mailto:" + site.email}
          >
            {site.email}
          </a>
          <p>{site.phone}</p>
        </div>
      </div>
    </article>
  );
}
export function AssociationPublic({ slug }: { slug: string }) {
  const q = trpc.sites.public.useQuery(slug, { retry: false });
  return (
    <main className="min-h-screen bg-slate-50 p-4 pt-12">
      <div className="mx-auto max-w-2xl space-y-6">
        {q.isLoading ? (
          <p>Loading association…</p>
        ) : q.data ? (
          <Preview site={q.data} />
        ) : (
          <p>This association site is unavailable.</p>
        )}
        <a
          className="block text-center text-sm text-slate-600"
          href="https://keycove.net/"
        >
          Powered by Keycove
        </a>
      </div>
    </main>
  );
}
export function SiteDesk() {
  const portalUrl = usePortalUrl();
  const q = trpc.sites.mine.useQuery(undefined, { retry: false });
  const [site, set] = useState<Site | null>(null),
    [existing, setExisting] = useState(false),
    [authorized, confirm] = useState(false);
  function edit(value: Site, existing: boolean) {
    set(value);
    setExisting(existing);
    confirm(false);
  }
  const save = trpc.sites.save.useMutation({
    onSuccess: () => {
      toast.success("Association site saved");
      set(null);
      void q.refetch();
    },
    onError: e => toast.error(e.message),
  });
  function submit(published: boolean) {
    const r = siteInput.safeParse({ ...site, existing, authorized, published });
    if (!r.success)
      return toast.error(
        r.error.issues[0].path.join(" ") + " " + r.error.issues[0].message
      );
    save.mutate(r.data);
  }
  if (q.isLoading) return <p>Loading sites…</p>;
  if (q.error) return <p role="alert">{q.error.message}</p>;
  return (
    <div className="space-y-5">
      <div className={box}>
        <h2 className="text-xl font-bold">Collect dues for an association</h2>
        <p>
          Only use this workspace for an association you represent. Each site
          has its own public address and links to that association’s Stripe
          checkout. Check receipts in the association’s Stripe dashboard.
          Payments do not update the owner expense ledger.
        </p>
        {!site && (
          <Button onClick={() => edit(blank, false)}>Create HOA site</Button>
        )}
      </div>
      {!site &&
        q.data?.map(({ owner, ...s }) => (
          <div key={s.slug} className={box}>
            <h3 className="font-bold">
              {s.name} · {s.published ? "Published" : "Draft"}
            </h3>
            {s.published === 1 && (
              <a href={portalUrl(s.slug)} className="block break-all underline">
                {portalUrl(s.slug)}
              </a>
            )}
            <Button
              variant="outline"
              onClick={() => edit({ ...s, published: !!s.published }, true)}
            >
              Edit site
            </Button>
          </div>
        ))}
      {site && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <fieldset disabled={save.isPending} className={box + " min-w-0"}>
            <legend className="sr-only">Association details</legend>
            <FormMic
              scope="site"
              apply={(k, v) => set(old => old && { ...old, [k]: v })}
            />
            <label className="block font-medium">
              Site address{" "}
              <input
                className={field}
                disabled={existing}
                placeholder="oak-park"
                value={site.slug.slice(4)}
                onChange={e =>
                  set({
                    ...site,
                    slug:
                      "hoa-" +
                      e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                  })
                }
              />
            </label>
            <p className="break-all text-xs">
              {portalUrl(site.slug)} · Permanent after saving
            </p>
            {(
              [
                ["name", "Association name"],
                ["description", "Welcome message"],
                ["email", "Public contact email"],
                ["phone", "Public phone"],
                ["instructions", "Dues instructions"],
                [
                  "paymentUrl",
                  "Association’s live Stripe payment link (optional)",
                ],
                ["color", "Accent color"],
              ] as const
            ).map(([key, label]) => {
              const attrs = {
                value: site[key],
                className: field,
                onChange: (e: { target: { value: string } }) => {
                  set({ ...site, [key]: e.target.value });
                  confirm(false);
                },
              };
              return (
                <label key={key} className="block font-medium">
                  {label}
                  {["description", "instructions"].includes(key) ? (
                    <textarea rows={3} {...attrs} />
                  ) : (
                    <input
                      {...attrs}
                      type={
                        key === "color"
                          ? "color"
                          : key === "email"
                            ? "email"
                            : "text"
                      }
                      style={key === "color" ? { height: 54 } : undefined}
                    />
                  )}
                </label>
              );
            })}
            <p className="text-sm">
              Use a buy.stripe.com link from the HOA’s own account. Leave out
              member names, unit balances and private information.
            </p>
            <label className="flex items-start gap-2 text-sm">
              <input
                className="mt-1"
                type="checkbox"
                checked={authorized}
                onChange={e => confirm(e.target.checked)}
              />
              I represent this HOA and have verified the public details and
              payment destination.
            </label>
            <div className="flex flex-wrap gap-2">
              <Button disabled={!authorized} onClick={() => submit(true)}>
                Publish site
              </Button>
              <Button variant="outline" onClick={() => submit(false)}>
                {site.published ? "Unpublish and save" : "Save draft"}
              </Button>
              <Button variant="ghost" onClick={() => set(null)}>
                Cancel
              </Button>
            </div>
          </fieldset>
          <div className="min-w-0 space-y-2">
            <p className="font-medium">Preview</p>
            <Preview site={site} draft />
          </div>
        </div>
      )}
    </div>
  );
}
