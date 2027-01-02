import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { structures } from "@shared/buyers";
import Navbar from "@/components/Navbar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function MarketTabs({ buy = false }: { buy?: boolean }) {
  return (
    <nav
      aria-label="Listing types"
      className="max-w-7xl mx-auto flex gap-2 p-4 flex-wrap"
    >
      <Button variant={buy ? "outline" : "default"} asChild>
        <a href="/marketplace">Rentals</a>
      </Button>
      <Button variant={buy ? "default" : "outline"} asChild>
        <a href="/marketplace/buy">Buy &amp; creative financing</a>
      </Button>
    </nav>
  );
}
export default function BuyMarketplace() {
  const q = trpc.buyers.browse.useQuery();
  const [term, search] = useState(() => new URLSearchParams(window.location.search).get("city") ?? "");
  const [kind, select] = useState("");
  const rows = q.data?.filter(
    o =>
      (!kind || o.kind === kind) &&
      o.title.toLowerCase().includes(term.trim().toLowerCase())
  );
  return (
    <div className="bg-slate-50 min-h-screen text-slate-900">
      <Navbar />
      <MarketTabs buy />
      <main className="max-w-7xl mx-auto px-4 pb-12 space-y-6">
        <div className="flex gap-4 flex-wrap justify-between">
          <h1 className="text-3xl font-bold">Homes for purchase</h1>
          <Button asChild>
            <a href="/buyers">List a purchase option</a>
          </Button>
        </div>
        <div className="flex gap-3 flex-wrap">
          <Input
            placeholder="City or property name"
            aria-label="City or property name"
            className="sm:max-w-sm"
            value={term}
            onChange={e => search(e.target.value)}
          />
          <select
            aria-label="Purchase type"
            value={kind}
            onChange={e => select(e.target.value)}
            className="rounded-lg border bg-white p-2"
          >
            <option value="">All purchase options</option>
            {structures.map(k => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        {q.isLoading ? (
          "Loading…"
        ) : q.error ? (
          "Listings are unavailable. Please retry."
        ) : !rows?.length ? (
          "No public listings match this search. If a seller shared a private link, open it directly."
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {rows.map(o => (
              <article
                key={o.code}
                className="bg-white border rounded-2xl p-5 space-y-4 break-words"
              >
                {!!o.photos?.length&&<a className="block relative" href={"/buy/"+o.code}>
                  <img src={o.photos[0]} alt={o.title} loading="lazy" className="w-full aspect-[4/3] object-cover rounded-xl"/>
                  <span className="absolute bottom-2 right-2 bg-black/70 text-white rounded-full text-xs px-3 py-1">{o.photos.length} {o.photos.length===1?"photo":"photos"}</span>
                </a>}
                <p className="font-semibold text-indigo-700 text-sm">
                  {o.kind}
                </p>
                <h2 className="text-xl font-bold">{o.title}</h2>
                <p className="whitespace-pre-wrap line-clamp-5">
                  {o.terms || "Propose your purchase terms."}
                </p>
                <Button asChild>
                  <a href={"/buy/" + o.code}>View terms and apply</a>
                </Button>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
