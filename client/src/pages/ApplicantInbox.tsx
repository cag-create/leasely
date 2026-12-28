import {FormMic} from "@/components/ListingMic";
import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";

export function PortalLink() {
  return (
    <div className="my-4 rounded-xl bg-teal-50 text-teal-950 p-4 text-sm text-left">
      <strong>Free applicant portal</strong>
      <p className="my-1">
        Use your application email to ask questions after submitting, read
        replies and browse homes.
      </p>
      <a
        className="font-semibold underline"
        href="/my-applications"
        target="_blank"
        rel="noopener noreferrer"
      >
        Create a free account or sign in
      </a>
    </div>
  );
}
type Ref = { kind: "buyer" | "rental"; id: number };
export function Conversation({
  kind,
  id,
  applicant = false,
}: Ref & { applicant?: boolean }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const messages = trpc.applicantInbox.read.useQuery(
    { kind, id },
    { enabled: open, refetchInterval: open ? 15000 : false, retry: false }
  );
  const send = trpc.applicantInbox.send.useMutation({
    onSuccess: r => {
      setBody("");
      setNotice(
        r.notified
          ? "Message saved and email notification accepted."
          : "Message saved. Email notification unavailable."
      );
      void messages.refetch();
    },
  });
  return (
    <section
      onClick={e => e.stopPropagation()}
      className="rounded-xl border bg-white text-slate-950 p-3 text-sm space-y-3 text-left cursor-auto"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <MessageSquare className="w-4 h-4 mr-2" />
          {open
            ? "Hide messages"
            : applicant
              ? kind === "buyer"
                ? "Message seller"
                : "Message landlord"
              : "Message applicant"}
        </Button>
        <span className="text-xs text-slate-500">Application #{id}</span>
      </div>
      {open && (
        <>
          {messages.isLoading ? (
            <p>Loading messages…</p>
          ) : messages.error ? (
            <p role="alert">{messages.error.message}</p>
          ) : (
            <>
              <div className="space-y-3" aria-live="polite">
                {!messages.data?.length && (
                  <p>Start a private conversation about this application.</p>
                )}
                {messages.data?.map(m => (
                  <div
                    key={m.id}
                    className={
                      "w-fit max-w-[90%] p-3 rounded-xl " +
                      (m.mine ? "ml-auto bg-indigo-50" : "bg-slate-100")
                    }
                  >
                    <div className="text-xs text-slate-600 mb-1">
                      {m.mine
                        ? "You"
                        : applicant
                          ? "Property manager"
                          : "Applicant"}{" "}
                      · {new Date(m.sent).toLocaleString()}
                    </div>
                    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {m.body}
                    </p>
                  </div>
                ))}
              </div>
              {!send.isPending&&<FormMic scope="message" apply={(_,value)=>{setBody(value);setNotice("")}}/>}
              <textarea
                aria-label="Application message"
                className="w-full rounded-lg border p-3 text-base"
                rows={3}
                maxLength={2000}
                disabled={send.isPending}
                value={body}
                onChange={e => {
                  setBody(e.target.value);
                  setNotice("");
                }}
                placeholder="Write a message…"
              />
              <p className="text-xs text-slate-600">
                We’ll email a link to this conversation. Keep bank details and
                identity documents out of messages.
              </p>
              <Button
                type="button"
                disabled={!body.trim() || send.isPending}
                onClick={() => send.mutate({ kind, id, body })}
              >
                {send.isPending ? "Sending…" : "Send message"}
              </Button>
              <p role="status">{send.error?.message || notice}</p>
            </>
          )}
        </>
      )}
    </section>
  );
}
export default function ApplicantInbox() {
  const { user, loading } = useAuth();
  const [notice, setNotice] = useState("");
  const list = trpc.applicantInbox.mine.useQuery(undefined, {
    enabled: !!user?.emailVerified,
    retry: false,
  });
  return (
    <main className="max-w-2xl mx-auto px-4 py-10 space-y-5 text-slate-950">
      <a href="/" className="font-bold text-teal-700">
        Keycove
      </a>
      <h1 className="text-3xl font-bold">My applications</h1>
      <nav className="flex flex-wrap gap-4 text-sm font-semibold text-indigo-700">
        <a href="/marketplace">Browse rentals</a>
        <a href="/marketplace/buy">Browse homes for sale</a>
        {user && <a href="/saved">Saved listings</a>}
      </nav>
      {loading ? (
        <p>Loading…</p>
      ) : !user ? (
        <section className="bg-white border rounded-2xl p-5 space-y-4">
          <h2 className="text-xl font-bold">Your free applicant portal</h2>
          <p>
            Sign in with the email you put on your application. Verify it to
            view your applications and message the seller or landlord.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <a href="/signup?next=/my-applications">Create free account</a>
            </Button>
            <Button variant="outline" asChild>
              <a href="/login?next=/my-applications">Sign in</a>
            </Button>
          </div>
        </section>
      ) : !user.emailVerified ? (
        <div className="space-y-3">
          <p>
            Check {user.email} for a verification link, then refresh this page.
          </p>
          <Button
            onClick={async () => {
              try {
                const r = await fetch("/api/auth/resend-verification", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ email: user.email }),
                });
                setNotice(
                  r.ok ? "Check your inbox." : "Please try again later."
                );
              } catch {
                setNotice("Please try again later.");
              }
            }}
          >
            Resend verification
          </Button>
          <p role="status">{notice}</p>
        </div>
      ) : list.isLoading ? (
        <p>Loading applications…</p>
      ) : list.error ? (
        <p role="alert">Could not load applications. Refresh to try again.</p>
      ) : !list.data?.length ? (
        <p>
          No applications found for {user.email}. Submit an application or sign
          in with the email you used.
        </p>
      ) : (
        list.data.map(a => (
          <article
            key={a.kind + a.id}
            className="p-4 border rounded-2xl space-y-3 bg-white"
          >
            <p className="capitalize text-sm text-teal-800">
              {a.kind} · {a.status}
            </p>
            <h2 className="font-bold text-lg break-words">{a.title}</h2>
            <Conversation kind={a.kind} id={a.id} applicant />
          </article>
        ))
      )}
    </main>
  );
}
