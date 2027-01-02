import { useState } from "react";
import {
  ArrowRight,
  Building2,
  MapPin,
  Store,
  CheckCircle2,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { placements, stages, requestFields } from "@shared/advertising";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const descriptions = [
  "Highlight one home for rent or purchase in a local search.",
  "Introduce moving, storage or home services to people planning a move.",
  "Sponsor a local market page and introduce your business to the area.",
];
const icons = [Building2, Store, MapPin];
const control =
  "rounded-xl bg-white border border-slate-300 p-3 text-sm max-w-full";
const card = "rounded-2xl bg-white border border-slate-200 p-5 sm:p-7";
export default function Advertise() {
  const { user, loading } = useAuth();
  const dashboard = location.pathname.startsWith("/advertise/dashboard");
  const admin = user?.role === "admin";
  const [placement, choose] = useState<string>(placements[0]);
  const [filter, setFilter] = useState("");
  const [term, search] = useState("");
  const [error, warn] = useState("");
  const query = trpc.advertising.list.useQuery(undefined, {
    enabled: dashboard && !!user,
    retry: false,
  });
  const submit = trpc.advertising.request.useMutation({
    onSuccess: () => location.assign("/advertise/dashboard?sent=1"),
    onError: err => warn(err.message),
  });
  const change = trpc.advertising.update.useMutation({
    onSettled: () => {
      void query.refetch();
    },
  });
  const rows = query.data ?? [];
  const shown = rows.filter(
    r =>
      (!filter || filter === r.status) &&
      [r.business, r.market, r.contact, r.placement]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase())
  );
  const login = (
    <Button asChild>
      <a
        href={
          "/login?next=" +
          encodeURIComponent(dashboard ? "/advertise/dashboard" : "/advertise")
        }
      >
        Sign in to continue <ArrowRight />
      </a>
    </Button>
  );
  return (
    <div className="bg-[#f7f8f6] min-h-screen text-slate-900">
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 py-8 sm:py-12 space-y-7">
        <div className="flex justify-between flex-wrap gap-3 items-center">
          <span className="text-teal-800 tracking-widest uppercase font-semibold text-xs">
            Keycove partnerships
          </span>
          <a
            className="font-semibold inline-flex items-center gap-2 text-sm underline underline-offset-4"
            href={dashboard ? "/advertise" : "/advertise/dashboard"}
          >
            {dashboard ? "New inquiry" : "Advertising dashboard"}{" "}
            <ArrowRight size={16} />
          </a>
        </div>
        {!dashboard ? (
          <>
            <section className="rounded-3xl bg-[#122840] text-white grid md:grid-cols-2 overflow-hidden">
              <div className="p-7 sm:p-12 space-y-5 self-center">
                <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">
                  Advertise on Keycove
                </h1>
                <p className="leading-relaxed text-slate-200">
                  Reach people looking for a home or planning their next move.
                  Tell us which market you serve and what you’d like to promote.
                </p>
                <a
                  className="inline-flex gap-2 items-center bg-teal-200 text-slate-950 font-semibold rounded-xl px-5 py-3"
                  href="#inquiry"
                >
                  Request a proposal <ArrowRight size={18} />
                </a>
              </div>
              <img
                className="w-full h-48 md:h-full object-cover"
                alt=""
                src="/keycove-sunset-720.jpg"
              />
            </section>
            <section className="space-y-4">
              <h2 className="text-2xl font-bold">
                Choose a placement to explore
              </h2>
              <div className="grid md:grid-cols-3 gap-4">
                {placements.map((label, i) => {
                  const Icon = icons[i];
                  return (
                    <button
                      key={label}
                      aria-pressed={placement === label}
                      onClick={() => choose(label)}
                      className={
                        card +
                        " text-left space-y-3 " +
                        (placement === label
                          ? "ring-2 ring-teal-700"
                          : "hover:border-teal-600")
                      }
                    >
                      <span className="flex justify-between text-teal-700">
                        <Icon />
                        {placement === label && <CheckCircle2 />}
                      </span>
                      <strong className="block text-lg">{label}</strong>
                      <span className="block text-slate-600">
                        {descriptions[i]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
            <div
              id="inquiry"
              className="grid md:grid-cols-[2fr_3fr] gap-6 scroll-mt-24"
            >
              <section className="space-y-4 py-4">
                <h2 className="text-2xl font-bold">
                  Tell us about your business
                </h2>
                <p>
                  We’re collecting interest before launch. Our team reviews each
                  request. Submitting is free and reserves no placement.
                </p>
                <p className="text-slate-600">
                  Any future placement will be labeled Sponsored. We don’t share
                  tenant or applicant records with advertisers.
                </p>
                <p>
                  Just listing a home?{" "}
                  <a className="underline text-teal-800" href="/list-property">
                    List for free
                  </a>
                </p>
              </section>
              {!user ? (
                <div className={card}>
                  {loading ? "Checking your account…" : login}
                </div>
              ) : (
                <form
                  className={card + " space-y-4"}
                  onSubmit={e => {
                    e.preventDefault();
                    warn("");
                    const r = requestFields.safeParse({
                      ...Object.fromEntries(new FormData(e.currentTarget)),
                      placement,
                    });
                    if (!r.success)
                      return warn(
                        "Check " +
                          String(r.error.issues[0].path[0]) +
                          ". " +
                          r.error.issues[0].message
                      );
                    if (!submit.isPending) submit.mutate(r.data);
                  }}
                >
                  <label className="block">
                    Placement
                    <select
                      className={control + " block w-full"}
                      value={placement}
                      onChange={e => choose(e.target.value)}
                    >
                      {placements.map(k => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    Business name
                    <Input
                      name="business"
                      required
                      minLength={2}
                      maxLength={100}
                    />
                  </label>
                  <label className="block">
                    City and state
                    <Input
                      name="market"
                      required
                      minLength={2}
                      maxLength={100}
                      placeholder="Durham, NC"
                    />
                  </label>
                  <label className="block">
                    Business email
                    <Input
                      name="contact"
                      type="email"
                      required
                      defaultValue={user.email ?? ""}
                      maxLength={254}
                    />
                  </label>
                  <label className="block">
                    What would you like to promote? (optional)
                    <Textarea
                      name="message"
                      maxLength={600}
                      placeholder="Include your goals, timing or budget. Leave out private information."
                    />
                  </label>
                  {error && (
                    <p role="alert" className="text-red-700">
                      {error}
                    </p>
                  )}
                  <Button disabled={submit.isPending}>
                    {submit.isPending ? "Sending…" : "Submit inquiry"}
                  </Button>
                </form>
              )}
            </div>
          </>
        ) : (
          <>
            <h1 className="text-3xl font-bold">Advertising dashboard</h1>
            {loading ? (
              "Loading…"
            ) : !user ? (
              login
            ) : (
              <>
                {new URLSearchParams(location.search).has("sent") && (
                  <p role="status" className="rounded-xl bg-teal-100 p-4">
                    Inquiry received. Check back here for updates.
                  </p>
                )}
                <p>
                  {admin
                    ? "All advertiser inquiries · Admin view"
                    : "Your inquiries"}{" "}
                  · Status changes track review only. No ads are running or
                  being billed here.
                </p>
                {query.isLoading ? (
                  "Loading…"
                ) : query.error ? (
                  <Button onClick={() => query.refetch()}>
                    Retry loading requests
                  </Button>
                ) : (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {["All", "Received", "In review", "Approved"].map(k => (
                        <button
                          key={k}
                          onClick={() => setFilter(k === "All" ? "" : k)}
                          className={card + " text-left"}
                        >
                          <span className="block text-sm">{k}</span>
                          <b className="text-3xl">
                            {
                              rows.filter(r => k === "All" || r.status === k)
                                .length
                            }
                          </b>
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Input
                        className="max-w-md bg-white"
                        aria-label="Search inquiries"
                        placeholder="Search business or city"
                        value={term}
                        onChange={e => search(e.target.value)}
                      />
                      <select
                        aria-label="Filter status"
                        className={control}
                        value={filter}
                        onChange={e => setFilter(e.target.value)}
                      >
                        <option value="">All statuses</option>
                        {stages.map(k => (
                          <option key={k}>{k}</option>
                        ))}
                      </select>
                      <Button variant="outline" onClick={() => query.refetch()}>
                        Refresh
                      </Button>
                    </div>
                    {change.error && <p role="alert">{change.error.message}</p>}
                    {!shown.length && (
                      <p>
                        {rows.length
                          ? "No matching inquiries."
                          : "No inquiries yet."}
                      </p>
                    )}
                    {shown.map(r => (
                      <article
                        className={card + " space-y-3 [overflow-wrap:anywhere]"}
                        key={r.id}
                      >
                        <div className="flex flex-wrap justify-between gap-3 items-center">
                          <h2 className="font-bold text-xl">{r.business}</h2>
                          {admin ? (
                            <select
                              aria-label={"Status for " + r.business}
                              className={control}
                              value={r.status}
                              disabled={change.isPending || query.isFetching}
                              onChange={e =>
                                change.mutate({
                                  id: r.id,
                                  previous: stages.find(k => k === r.status)!,
                                  status: stages.find(
                                    k => k === e.target.value
                                  )!,
                                })
                              }
                            >
                              {stages.map(k => (
                                <option key={k}>{k}</option>
                              ))}
                            </select>
                          ) : (
                            <strong className="text-teal-800">
                              {r.status}
                            </strong>
                          )}
                        </div>
                        <p>
                          {r.placement} · {r.market} ·{" "}
                          {new Date(r.created).toLocaleDateString()}
                        </p>
                        <p className="whitespace-pre-wrap">{r.message}</p>
                        <a
                          className="underline"
                          href={
                            "mailto:" +
                            encodeURIComponent(r.contact).replace("%40", "@")
                          }
                        >
                          {r.contact}
                        </a>
                      </article>
                    ))}
                  </>
                )}
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
