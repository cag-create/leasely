import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { labels, listingSpeech, type Key } from "@shared/listingSpeech";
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
  const host = window as Window & {
    SpeechRecognition?: Engine;
    webkitSpeechRecognition?: Engine;
  };
  const Engine = host.SpeechRecognition || host.webkitSpeechRecognition;
  const [mode, setMode] = useState<Key | "auto">("auto");
  const [text, setText] = useState("");
  const [live, setLive] = useState(false);
  const [error, setError] = useState("");
  const engine = useRef<Recognition | null>(null);
  useEffect(
    () => () => {
      const last = engine.current;
      engine.current = null;
      last?.abort();
    },
    []
  );
  function listen() {
    if (engine.current) {
      engine.current.stop();
      return;
    }
    if (!Engine) return;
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
        if (engine.current === r)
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
  const { values, skipped } = listingSpeech(text, mode);
  if (values.state && !US_STATES.includes(String(values.state))) {
    delete values.state;
    skipped.push("state");
  }
  const keys = Object.keys(values) as Key[];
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
        <select
          className="bg-white border rounded-lg p-2 text-sm"
          aria-label="Dictation target"
          value={mode}
          disabled={live}
          onChange={e => setMode(e.target.value as Key | "auto")}
        >
          <option value="auto">Multiple fields</option>
          {(Object.keys(labels) as Key[]).map(k => (
            <option value={k} key={k}>
              {labels[k]}
            </option>
          ))}
        </select>
      </div>
      <div className="text-sm space-y-1" aria-live="polite">
        {mode === "auto" ? (
          <p>
            Say “Title Sunny cottage, property type house, city Wadesboro, rent
            fifteen hundred, bedrooms three.”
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
        className="block w-full rounded-xl border bg-white p-2 text-base"
        placeholder={live ? "Listening…" : "Edit or paste your words here"}
        value={text}
        onChange={e => setText(e.target.value)}
      />
      {text && (
        <>
          <dl className="text-sm">
            {keys.map(k => (
              <div key={k} className="grid grid-cols-[35%_1fr] gap-2 py-1">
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
                keys.forEach(k => apply(k, values[k]!));
                setText("");
                toast.success("Updated listing draft");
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
