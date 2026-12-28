import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

const STORAGE_KEY = "leasely_cookie_consent";

export default function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) setVisible(true);
    } catch {
      // localStorage unavailable (e.g. private mode) — show banner anyway
      setVisible(true);
    }
  }, []);

  function recordChoice(choice: "all" | "necessary") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ choice, ts: Date.now() }));
    } catch {
      // ignore
    }
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie consent"
      className="relative mx-3 my-2 z-50 bg-[#0A1628] border border-white/15 rounded-xl shadow-sm p-3 md:flex md:items-center md:gap-6"
    >
      <div className="flex items-start justify-between gap-3 mb-1 shrink-0">
        <h3 className="text-white font-semibold text-sm">Cookies & your privacy</h3>
        <button
          onClick={() => recordChoice("necessary")}
          className="text-white/40 hover:text-white p-0.5"
          aria-label="Close — only strictly necessary cookies"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="text-white/85 text-xs leading-relaxed mb-2 md:mb-0">
        Essential cookies keep you signed in. Optional cookies support preferences and analytics. Read our{" "}
        <Link href="/legal/cookies"><span className="text-indigo-200 underline cursor-pointer">Cookie Policy</span></Link> and{" "}
        <Link href="/legal/privacy"><span className="text-indigo-200 underline cursor-pointer">Privacy Policy</span></Link>.
      </p>
      <div className="flex gap-2 shrink-0">
        <Button
          size="sm"
          onClick={() => recordChoice("all")}
          className="bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold flex-1"
        >
          Accept all
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => recordChoice("necessary")}
          className="bg-transparent border-white/40 text-white hover:bg-white/8 flex-1"
        >
          Only necessary
        </Button>
      </div>
    </div>
  );
}
