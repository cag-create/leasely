import { usePortalUrl } from "@/usePortalUrl";
import {isNativeApp} from "@/native/platform";
import { useState } from "react";
import {
  ArrowUpRight,
  Building2,
  KeyRound,
  House,
  Landmark,
  FileSignature,
  Wrench,
  Users,
  MapPin,
  ClipboardList,
  Wallet,
  Mic,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { managerSlug } from "@shared/sites";
import { toast } from "sonner";
const cards = [
  [
    "/list-property",
    "List a property",
    "Publish rentals with photos, a map and voice entry.",
    House,
  ],
  [
    "/buyers",
    "Creative financing",
    "List a wrap, seller financing or lease option. Review buyer proposals.",
    KeyRound,
  ],
  [
    "/applications",
    "Rental applications",
    "Invite applicants, review details and reply privately.",
    ClipboardList,
  ],
  [
    "/crm",
    "Properties and tenants",
    "Add contacts and keep rent and lease details together.",
    Users,
  ],
  [
    "/leases",
    "Leases",
    "Draft a lease by voice, upload your own and track signatures.",
    FileSignature,
  ],
  [
    "/agreements",
    "Contracts",
    "Share purchase contracts and manage signed files.",
    Building2,
  ],
  [
    "/work-orders",
    "Work orders",
    "Describe a repair and coordinate service providers.",
    Wrench,
  ],
  [
    "/accounting",
    "Accounting",
    "Record income and expenses for your portfolio.",
    Wallet,
  ],
  [
    "/hoa",
    "Dues I owe",
    "Track property dues, statements and due dates.",
    Landmark,
  ],
  [
    "/hoa?view=sites",
    "Association websites",
    "Publish HOA sites with each association’s Stripe link.",
    Landmark,
  ],
  [
    "/actions",
    "Action center",
    "Follow up on applications, payments, leases and repairs.",
    ClipboardList,
  ],
  [
    "/my-listings",
    "My listings",
    "Review and update your marketplace inventory.",
    MapPin,
  ],
] as const;
function Branding({ initial, name }: { initial: string; name: string }) {
  const portalUrl = usePortalUrl();
  const [slug, setSlug] = useState(initial),
    [brand, setBrand] = useState(name);
  const utils = trpc.useUtils();
  const save = trpc.marketplace.updatePortalBranding.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      toast.success("Your site is published");
    },
    onError: e => toast.error(e.message),
  });
  return (
    <section className="rounded-3xl border bg-white p-6 sm:p-8 space-y-4">
      <h2 className="text-2xl font-bold">Your property website</h2>
      <p className="text-slate-600">
        Your active public listings appear here automatically. Your brand and
        contact email will be public. Your Keycove address is included with Pro.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          Business name
          <input
            className="mt-2 block w-full p-3 border rounded-xl"
            value={brand}
            maxLength={140}
            onChange={e => setBrand(e.target.value)}
          />
        </label>
        <label>
          Site name
          <input
            placeholder="oak-park-homes"
            className="mt-2 block w-full p-3 border rounded-xl"
            value={slug}
            disabled={!!initial}
            onChange={e =>
              setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
            }
          />
        </label>
      </div>
      <p className="break-all font-medium text-teal-800">
        {portalUrl(slug || "your-name")}
      </p>
      <div className="flex gap-3 flex-wrap">
        <Button
          disabled={
            save.isPending ||
            !brand.trim() ||
            !managerSlug.safeParse(slug).success
          }
          onClick={() =>
            save.mutate({ brandName: brand.trim(), portalSubdomain: slug })
          }
        >
          {initial ? "Update name" : "Publish my site"}
        </Button>
        {initial && (
          <Button variant="outline" asChild>
            <a href={portalUrl(initial)}>Visit site</a>
          </Button>
        )}
        <Button variant="ghost" asChild>
          <a href="/dashboard">Dashboard</a>
        </Button>
      </div>
    </section>
  );
}
export function MarketplaceStart() {
  return <Page home />;
}
export default function ProHub() {
  return <Page />;
}
function Page({ home = false }: { home?: boolean }) {
  const { user, loading } = useAuth();
  const pro = user?.tier === "paid";
  return (
    <div className="min-h-screen bg-[#f5f8fa] text-slate-950">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-7 sm:py-12 space-y-8">
        <section className="rounded-[2rem] bg-[#102447] p-6 sm:p-12 text-white grid lg:grid-cols-[1.55fr_1fr] gap-8 items-center">
          <div>
            <p className="text-teal-200 font-semibold tracking-widest uppercase text-xs">
              {home
                ? "Keycove • AI-powered real estate marketplace"
                : "Keycove Pro Portal"}
            </p>
            <h1 className="mt-4 text-4xl sm:text-5xl font-bold leading-tight tracking-tight">
              {home
                ? "Find, rent, buy and manage property in one place."
                : "One portfolio. Unlimited listings."}
            </h1>
            <p className="mt-4 text-slate-200 leading-7">
              {home
                ? "Explore rentals, homes for sale and creative financing opportunities. List your own property or manage the entire process with Keycove Pro."
                : "Manage applications, leases, maintenance and association websites. Add properties without a per-listing charge."}
            </p>
            <div className="flex flex-wrap gap-3 mt-6">
              <a
                className="bg-teal-200 text-slate-950 font-semibold rounded-xl px-5 py-3"
                href={
                  home ? "/marketplace" : pro ? "/dashboard" : "/list-property"
                }
              >
                {home
                  ? "Browse rentals"
                  : pro
                    ? "Open dashboard"
                    : "List one for free"}
              </a>
              <a
                className="border border-white/40 rounded-xl px-5 py-3 font-medium"
                href={
                  home
                    ? "/marketplace/buy"
                    : pro
                      ? "/list-property"
                      : "/login?next=/pro"
                }
              >
                {home
                  ? "Find a home to buy"
                  : pro
                    ? "List property"
                    : "Pro sign in"}
              </a>
            </div>
          </div>
          <div className="rounded-2xl bg-white text-slate-950 p-5">
            <h2 className="font-bold mb-2">
              {home ? "Quick links" : "Start a task"}
            </h2>
            {(home
              ? [
                  ["/list-property", "List a property"],
                  ["/how-to-use", "Free listing guide"],
                  ["/my-applications", "My applications"],
                  ["/tenant/login", "Tenant login and rent"],
                  ["/pro", "Pro Portal"],
                ]
              : [
                  ["/pro-guide", "Pro how-to guide"],
                  ["/crm", "Add a tenant"],
                  ["/leases/send/wizard", "Prepare a lease"],
                  ["/work-orders", "Create a work order"],
                  ["/hoa?view=sites", "Manage HOA sites"],
                ]
            ).map(([href, label]) => (
              <a
                key={label}
                className="flex items-center justify-between py-3 border-t gap-2 hover:text-indigo-700"
                href={href}
              >
                {label}
                <ArrowUpRight size={17} />
              </a>
            ))}
          </div>
        </section>
        {!home && pro && (
          <Branding
            initial={user.portalSubdomain || ""}
            name={user.brandName || user.name || ""}
          />
        )}
        {(home || !pro) && (
          <section className="grid gap-5 sm:grid-cols-2">
            <div className="bg-white rounded-3xl border p-6 space-y-3">
              <House className="text-teal-700" />
              <h2 className="text-2xl font-bold">List it yourself</h2>
              <p>
                One active public rental listing is free. Add photos, describe
                your home by voice and share the listing. No subscription
                required.
              </p>
              <a
                className="inline-block underline font-semibold text-indigo-700"
                href="/list-property"
              >
                Create a listing
              </a>
            </div>
            <div className="bg-white rounded-3xl border p-6 space-y-3">
              <Building2 className="text-indigo-700" />
              <h2 className="text-2xl font-bold">Keycove Pro</h2>
              <p>
                Unlimited listings, branded websites, applicant messaging, AI
                summaries, contracts and management tools.
              </p>
              {home ? (
                <a
                  className="inline-block underline font-semibold text-indigo-700"
                  href="/pro"
                >
                  Explore Pro Portal
                </a>
              ) : (
                !loading && !isNativeApp() && (
                  <p className="text-sm text-slate-600">
                    Access is currently by invitation. New paid subscriptions
                    are paused.{" "}
                    <a
                      href="mailto:support@keycove.net?subject=Keycove%20Pro%20access"
                      className="underline"
                    >
                      Request access
                    </a>
                  </p>
                )
              )}
            </div>
          </section>
        )}
        {!home && (
          <section className="space-y-4">
            <h2 className="text-2xl font-bold">
              {pro ? "Your tools" : "Included with Pro"}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {cards.map(([href, title, detail, Icon]) => (
                <a
                  key={href}
                  href={href}
                  className="rounded-2xl border bg-white p-5 hover:border-indigo-400"
                >
                  <Icon className="text-teal-700 mb-4" />
                  <h3 className="font-semibold text-lg">{title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{detail}</p>
                </a>
              ))}
            </div>
          </section>
        )}
        <p className="flex gap-3 text-sm text-slate-600">
          <Mic className="shrink-0" size={18} />
          Use Fill by voice on supported forms. Review the draft before you
          save, publish or send.
        </p>
      </main>
    </div>
  );
}
