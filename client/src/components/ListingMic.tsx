import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  applicationSpeech,
  exampleFor,
  voiceFields,
  type Scope,
} from "@shared/applicationSpeech";
import {
  labels as listingLabels,
  listingSpeech,
  type Key,
} from "@shared/listingSpeech";
import { US_STATES } from "@/lib/marketplace";
import { toast } from "sonner";
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: (e: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
};
type Engine = new () => Recognition;
export default function ListingMic({
  apply,
}: {
  apply: (key: Key, value: string | number | boolean) => void;
}) {
  return <SpeechPanel apply={(k, v) => apply(k as Key, v)} />;
}
type CheckProps = {
  prompt?: string;
  onApplied?: (
    values: Record<string, string | number | boolean | undefined>,
    spoken: boolean
  ) => void;
};
export function FormMic({
  prompt,
  onApplied,
  scope,
  apply,
}: CheckProps & {
  scope: Scope;
  apply?: (key: string, value: string) => void;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  return (
    <div ref={wrapper}>
      <SpeechPanel
        scope={scope}
        prompt={prompt}
        onApplied={onApplied}
        apply={(key, v) => {
          if (apply) return apply(key, String(v));
          const field = wrapper.current
            ?.closest("form")
            ?.elements.namedItem(key);
          if (
            field instanceof HTMLInputElement ||
            field instanceof HTMLTextAreaElement ||
            field instanceof HTMLSelectElement
          ) {
            field.value = String(v);
            field.dispatchEvent(new Event("change", { bubbles: true }));
          }
        }}
      />
    </div>
  );
}
function SpeechPanel({
  prompt,
  onApplied,
  scope,
  apply,
}: CheckProps & {
  scope?: Scope;
  apply: (key: string, value: string | number | boolean) => void;
}) {
  const labels: Record<string, string> = scope
    ? voiceFields[scope]
    : listingLabels;
  const host = window as Window & {
    SpeechRecognition?: Engine;
    webkitSpeechRecognition?: Engine;
  };
  const Engine = host.SpeechRecognition || host.webkitSpeechRecognition;
  const [mode, setMode] = useState<string>(
    scope === "message" ? "body" : "auto"
  );
  const [text, setText] = useState("");
  const [live, setLive] = useState(false);
  const [error, setError] = useState("");
  const edited = useRef(false);
  const engine = useRef<Recognition | null>(null);
  useEffect(
    () => () => {
      const last = engine.current;
      engine.current = null;
      last?.abort();
    },
    []
  );
  useEffect(() => {
    if (!live) return;
    const end = () => engine.current?.stop();
    const hide = () => {
      if (document.hidden) end();
    };
    const timer = window.setTimeout(end, 60000);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [live]);
  function listen() {
    if (engine.current) {
      try {
        engine.current.stop();
      } catch {
        engine.current = null;
        setLive(false);
      }
      return;
    }
    if (!Engine) return;
    if (!text) edited.current = false;
    setError("");
    try {
      const r = new Engine();
      engine.current = r;
      r.lang = "en-US";
      r.interimResults = false;
      r.continuous = true;
      r.onresult = e => {
        if (engine.current !== r) return;
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const entry = e.results[i];
          if (entry.isFinal) {
            const phrase = entry[0].transcript;
            setText(old => [old, phrase].join(" ").trim());
          }
        }
      };
      r.onend = () => {
        if (engine.current === r) {
          engine.current = null;
          setLive(false);
        }
      };
      r.onerror = e => {
        if (engine.current !== r) return;
        engine.current = null;
        setLive(false);
        setError(
          e.error === "not-allowed"
            ? "Enable microphone access in your browser or use keyboard dictation."
            : "Speech recognition stopped. Try again or dictate with your keyboard."
        );
      };
      r.start();
      setLive(true);
    } catch {
      engine.current = null;
      setLive(false);
      setError("Speech unavailable. Use keyboard dictation below.");
    }
  }
  const {
    values,
    skipped,
  }: {
    values: Record<string, string | number | boolean | undefined>;
    skipped: string[];
  } = scope
    ? applicationSpeech(scope, text, mode)
    : listingSpeech(text, mode as Key | "auto");
  if (values.state && !US_STATES.includes(String(values.state))) {
    delete values.state;
    skipped.push("state");
  }
  const keys = Object.keys(values);
  return (
    <section className="mb-5 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 text-slate-900 space-y-3">
      <div className="flex flex-wrap gap-3 items-center">
        <Button
          type="button"
          disabled={!Engine}
          onClick={listen}
          className={
            live ? "bg-rose-700 text-white" : "bg-[#1B2B5E] text-white"
          }
        >
          {live ? (
            <>
              <Square className="size-4" /> Stop listening
            </>
          ) : (
            <>
              <Mic className="size-4" /> Fill by voice
            </>
          )}
        </Button>
        {scope !== "message" && (
          <select
            className="max-w-full bg-white border rounded-lg p-2 text-sm"
            aria-label="Dictation target"
            value={mode}
            disabled={live}
            onChange={e => {
              setMode(e.target.value);
              setText("");
            }}
          >
            <option value="auto">Multiple fields</option>
            {Object.keys(labels).map(k => (
              <option value={k} key={k}>
                {labels[k]}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="text-sm space-y-1" aria-live="polite">
        {mode === "auto" ? (
          <p>
            Say “
            {scope
              ? (prompt ?? exampleFor(scope))
              : "Title Sunny cottage, property type house, city Wadesboro, rent fifteen hundred, bedrooms three."}
            ”
          </p>
        ) : (
          <p>Say just the value for {labels[mode].toLowerCase()}.</p>
        )}
        <p className="text-xs">
          {Engine
            ? "Your browser may send audio to its speech service. Keycove doesn’t store audio."
            : "Use your keyboard’s microphone to dictate in the box below."}
        </p>
        {error && <p className="text-rose-800">{error}</p>}
      </div>
      <textarea
        rows={2}
        aria-label="Voice transcript"
        className="block w-full rounded-xl border bg-white p-2 text-base"
        placeholder={live ? "Listening…" : "Edit or paste your words here"}
        value={text}
        onChange={e => {
          edited.current = true;
          setText(e.target.value);
        }}
      />
      {text && (
        <>
          <dl className="text-sm">
            {keys.map(k => (
              <div
                key={k}
                className="grid grid-cols-[35%_minmax(0,1fr)] gap-2 py-1"
              >
                <dt>{labels[k]}</dt>
                <dd className="font-semibold break-words">
                  {values[k] === true
                    ? "Yes"
                    : values[k] === false
                      ? "No"
                      : String(values[k])}
                </dd>
              </div>
            ))}
          </dl>
          {(!keys.length || skipped.length > 0) && (
            <p className="text-sm text-amber-900">
              {skipped.length
                ? "Check skipped fields — " +
                  skipped.map(k => labels[k]).join(", ")
                : "Say field names first or choose a single field."}
            </p>
          )}
          <p className="text-xs">
            Only the fields shown above will be replaced. Review amounts before
            applying.
          </p>
          <div className="flex gap-3 flex-wrap">
            <Button
              type="button"
              disabled={live || !keys.length}
              onClick={() => {
                onApplied?.(values, !edited.current && !skipped.length);
                keys.forEach(k => apply(k, values[k]!));
                setText("");
                toast.success(
                  scope ? "Updated draft" : "Updated listing draft"
                );
              }}
            >
              Apply to draft
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={live}
              onClick={() => setText("")}
            >
              Clear
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
