import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  MapPin,
  Search,
  Mic,
  FileSpreadsheet,
  MessagesSquare,
  House,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import { isNativeApp } from "@/native/platform";

export function PortfolioIntro({ pro }: { pro: boolean }) {
  const destination = pro
    ? "/move-to-keycove"
    : isNativeApp()
      ? "/support"
      : "mailto:support@keycove.net?subject=Keycove%20Pro%20portfolio%20migration&body=I%20manage%20___%20properties.%20I%20currently%20use%20___.%20Please%20contact%20me%20about%20Pro%20access.";
  return (
    <section
      id="portfolio"
      className="rounded-3xl bg-[#102447] text-white p-6 sm:p-10 grid gap-8 md:grid-cols-2 items-center"
    >
      <div>
        <p className="text-teal-200 text-xs uppercase font-bold tracking-widest">
          For property managers and investors
        </p>
        <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mt-3">
          Bring your portfolio with you.
        </h2>
        <p className="mt-4 text-slate-200 leading-7">
          Move an entire rent roll with Keycove Pro. Import tenants and leases,
          review AI application summaries and manage repairs from your dashboard.
        </p>
        <a
          className="mt-6 inline-flex gap-2 items-center bg-teal-200 text-slate-950 px-5 py-3 rounded-xl font-semibold"
          href={destination}
        >
          {pro ? "Import portfolio" : "Request Pro access"}{" "}
          <ArrowUpRight size={17} />
        </a>
        {!pro && (
          <p className="mt-3 text-sm text-slate-300">
            Pro is invitation only. Already a member?{" "}
            <a href="/login?next=/move-to-keycove" className="underline">
              Sign in to import
            </a>
          </p>
        )}
      </div>
      <ol className="space-y-5">
        {[
          [
            FileSpreadsheet,
            "Bring your records",
            "Paste addresses or spreadsheet rows, or upload a CSV or Excel export from your current software.",
          ],
          [
            Mic,
            "Review the details",
            "Check column matches and fix flagged rows. Add individual tenants and draft leases by voice.",
          ],
          [
            MessagesSquare,
            "Decide what goes live",
            "Publish when ready, review AI application summaries and message applicants privately.",
          ],
        ].map(([Icon, title, body]) => (
          <li key={String(title)} className="flex gap-4">
            <span className="p-3 h-fit bg-white/10 text-teal-200 rounded-xl">
              <Icon size={21} />
            </span>
            <div>
              <h3 className="font-semibold">{String(title)}</h3>
              <p className="text-slate-300 text-sm mt-1 leading-6">
                {String(body)}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
export default function MarketWelcome({ pro }: { pro: boolean }) {
  const [buy, setBuy] = useState(false);
  return (
    <div className="bg-[#fbfaf6] min-h-screen text-[#102447]">
      <Navbar />
      <main className="max-w-7xl mx-auto px-5 sm:px-10">
        <section className="grid lg:grid-cols-[1.08fr_1fr] gap-8 lg:gap-14 py-8 lg:py-14 items-center">
          <div>
            <p className="uppercase text-xs tracking-widest font-bold text-teal-800">
              AI-powered real estate marketplace
            </p>
            <h1 className="mt-4 text-[clamp(2.55rem,5vw,4.7rem)] leading-[1.04] font-bold tracking-[-0.045em]">
              Find a home.
              <br />
              <span className="text-teal-800">Grow a portfolio.</span>
            </h1>
            <p className="mt-5 text-lg leading-7 text-slate-700 max-w-lg">
              Browse homes for free. Search rentals by location, compare purchase options or explore seller financing and lease options.
            </p>
            <div role="group" aria-label="Choose your search" className="mt-6 flex items-center gap-2 flex-wrap text-sm font-semibold">
              {["Rent", "Buy or finance"].map((label, i) => (
                <button key={label} type="button" aria-pressed={buy === Boolean(i)}
                  onClick={() => setBuy(Boolean(i))}
                  className="rounded-full px-4 py-2.5 text-teal-900 aria-pressed:bg-teal-800 aria-pressed:text-white hover:underline">
                  {label}
                </button>
              ))}
              <a href="/marketplace/map" className="ml-auto text-teal-800 hover:underline py-2">Rental map</a>
            </div>
            <form
              action={buy ? "/marketplace/buy" : "/marketplace"}
              className="mt-2 flex flex-wrap gap-2 rounded-2xl border bg-white p-2 shadow-sm items-center"
            >
              <label className="flex gap-2 items-center flex-1 pl-2 min-w-36">
                <MapPin size={19} className="shrink-0 text-teal-800" />
                <input
                  className="w-full min-w-0 py-3"
                  maxLength={100}
                  name="city"
                  aria-label={buy ? "Search homes for purchase" : "Search rentals"}
                  placeholder={buy ? "City or property name" : "City, ZIP, address or neighborhood"}
                />
              </label>
              <button className="bg-[#102447] text-white rounded-xl px-4 py-3 flex gap-2 items-center justify-center font-semibold max-[420px]:w-full">
                <Search size={18} />
                {buy ? "Find homes" : "Find rentals"}
              </button>
            </form>
            <div className="flex flex-wrap gap-x-6 gap-y-3 mt-5 text-teal-800 font-semibold">
              <a
                href={buy ? "/marketplace/buy" : "/marketplace"}
                className="inline-flex gap-1 items-center"
              >
                {buy ? "Browse all homes for sale" : "Browse all rentals"} <ArrowRight size={16} />
              </a>
              <a
                href={buy ? "/buyers" : "/list-property"}
                className="inline-flex gap-1 items-center"
              >
                {buy ? "List a home for sale free" : "List a rental free"} <ArrowRight size={16} />
              </a>
              <a
                href={pro ? "/move-to-keycove" : "#portfolio"}
                className="inline-flex gap-1 items-center"
              >
                Move a portfolio <ArrowRight size={16} />
              </a>
            </div>
          </div>
          <img
            className="w-full aspect-[4/3] sm:aspect-[3/2] lg:aspect-[4/3] object-cover rounded-[2rem]"
            width="1440"
            height="960"
            alt="Gray house with a three-car garage and warm windows under a pink sky"
            src="/keycove-sunset-1440.jpg"
            srcSet="/keycove-sunset-720.jpg 720w, /keycove-sunset-1440.jpg 1440w"
            sizes="(min-width: 1280px) 550px, (min-width: 1024px) 44vw, 100vw"
            fetchPriority="high"
          />
        </section>
        <nav
          aria-label="Keycove shortcuts"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-9"
        >
          {[
            ["/tenant/login", "Tenant portal", "Rent and repairs"],
            ["/my-applications", "My applications", "Status and messages"],
            ["/how-to-use", "Free listing guide", "Publish unlimited rentals"],
            ["/pro", "Pro Portal", "Manage your portfolio"],
          ].map(([url, title, detail]) => (
            <a
              key={url}
              href={url}
              className="rounded-2xl border bg-white p-4 sm:p-5 hover:border-teal-600"
            >
              <span className="flex justify-between gap-1 items-center font-bold">
                {title}
                <ArrowUpRight size={17} className="shrink-0 text-teal-700" />
              </span>
              <span className="block mt-1 text-sm text-slate-600">
                {detail}
              </span>
            </a>
          ))}
        </nav>
        <section className="mb-8 border-t border-slate-200 pt-7 flex flex-wrap justify-between items-center gap-5">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold">Already marketing a home elsewhere?</h2>
            <p className="mt-2 text-slate-700">Publish unlimited rentals and purchase offers free. Import up to 200 rentals at a time from an authorized CSV export.</p>
          </div>
          <a className="inline-flex items-center gap-2 font-semibold text-teal-800 underline underline-offset-4" href="/import-listings">Import rentals free <ArrowRight size={16} /></a>
        </section>
        <PortfolioIntro pro={pro} />
        <section className="py-12 grid md:grid-cols-2 gap-8">
          {[
            [
              "Investors",
              "Explore more ways to buy",
              "Compare seller financing, wrap financing and lease options. Review proposed terms before applying and keep questions in one place.",
              "Browse purchase options",
              "/marketplace/buy",
            ],
            [
              "Property managers",
              "Give every listing a home",
              "Share your own Keycove address, collect applications, review leases and track repairs. Explore the tools before you move.",
              "See the Pro guide",
              "/pro-guide",
            ],
          ].map(([role, title, body, label, url]) => (
            <div key={url} className="space-y-3">
              <p className="text-teal-800 font-semibold flex gap-2 items-center">
                <House size={17} />
                {role}
              </p>
              <h2 className="text-2xl font-bold">{title}</h2>
              <p className="text-slate-700 leading-7">{body}</p>
              <a
                href={url}
                className="inline-flex gap-2 items-center underline font-semibold"
              >
                {label}
                <ArrowRight size={15} />
              </a>
            </div>
          ))}
        </section>
        <footer className="border-t flex flex-wrap gap-x-6 gap-y-3 py-7 text-sm">
          <b className="mr-auto">Keycove</b>
          <a href="/advertise">Advertise on Keycove</a>
          <a href="/support">Support</a>
          <a href="/legal/fair-housing">Fair housing</a>
          <a href="/legal/privacy">Privacy</a>
          <a href="/legal/terms">Terms</a>
        </footer>
      </main>
    </div>
  );
}
