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
  onaudiostart: () => void;
  onspeechstart: () => void;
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
  expected?: Record<string, string>;
  onApplied?: (
    values: Record<string, string | number | boolean | undefined>,
    spoken: boolean
  ) => void;
};
export function FormMic({
  prompt,
  expected,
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
        expected={expected}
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
  expected,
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
  const [corrections, correct] = useState<Record<string, string>>({});
  function updateText(next: React.SetStateAction<string>) {
    correct({});
    setText(next);
  }
  const [activity, setActivity] = useState("");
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
    const end = () => {
      try {
        engine.current?.stop();
      } catch {
        engine.current?.abort();
      }
    };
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
      let heard = false;
      setActivity("Starting microphone…");
      r.onaudiostart = () => {
        if (engine.current === r) setActivity("Microphone active. Speak now.");
      };
      r.onspeechstart = () => {
        if (engine.current === r) setActivity("Speech detected.");
      };
      r.onresult = e => {
        if (engine.current !== r) return;
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const entry = e.results[i];
          if (entry.isFinal) {
            const phrase = entry[0].transcript;
            if (phrase.trim()) heard = true;
            updateText(old => [old, phrase].join(" ").trim());
          }
        }
      };
      r.onend = () => {
        if (engine.current === r) {
          if (!heard)
            setError(
              "No words recognized. Check your microphone, then try again."
            );
          engine.current = null;
          setLive(false);
        }
      };
      r.onerror = e => {
        if (engine.current !== r) return;
        engine.current = null;
        setLive(false);
        const messages: Record<string, string> = {
          "not-allowed":
            "Allow microphone access for this site and browser in device settings.",
          "service-not-allowed":
            "Your browser blocked its speech service. Check speech recognition permissions.",
          network:
            "The browser couldn’t reach its speech service. Check your connection.",
          "no-speech":
            "No speech detected. Check your microphone and speak closer to it.",
          "audio-capture":
            "The browser couldn’t open the microphone. Check the input device and other apps.",
          aborted: "Listening was interrupted.",
          "language-not-supported":
            "English (US) speech recognition is unavailable on this device.",
        };
        setError(
          (messages[e.error] || "Speech recognition stopped.") +
            " Retry or use keyboard dictation below."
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
  Object.assign(values, corrections);
  const keys = Object.keys(values);
  const unresolved = skipped.filter(k => !Object.hasOwn(corrections, k));
  const dateFields =
    scope && ["tenant", "lease", "upload", "leaseRecord"].includes(scope)
      ? Object.keys(labels).filter(
          k => /date$/i.test(k) && (mode === "auto" || mode === k)
        )
      : [];
  const preview = dateFields.length
    ? Object.keys(labels).filter(
        k => dateFields.includes(k) || keys.includes(k)
      )
    : keys;
  const suggestions =
    scope && dateFields.some(k => unresolved.includes(k))
      ? applicationSpeech(
          scope,
          text.replace(
            /\bmark(?=\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}\b)/gi,
            "March"
          ),
          mode
        ).values
      : {};
  function fix(k: string, value: string) {
    edited.current = true;
    correct(old => ({ ...old, [k]: value }));
  }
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
              updateText("");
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
        {live && <p className="font-semibold">{activity}</p>}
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
          updateText(e.target.value);
        }}
      />
      {text && (
        <>
          <dl className="text-sm">
            {preview.map(k => (
              <div
                key={k}
                className="grid grid-cols-[35%_minmax(0,1fr)] gap-2 py-1"
              >
                <dt>{labels[k]}</dt>
                <dd className="font-semibold break-words">
                  {scope && dateFields.includes(k) && !values[k] ? (
                    <div className="space-y-1">
                      <p className="text-amber-900">
                        {unresolved.includes(k)
                          ? "Date unclear. Confirm before applying."
                          : "No date heard"}
                      </p>
                      {unresolved.includes(k) && suggestions[k] && (
                        <button
                          type="button"
                          disabled={live}
                          className="text-indigo-800 underline py-2"
                          onClick={() => fix(k, suggestions[k])}
                        >
                          Use March {Number(suggestions[k].slice(-2))},{" "}
                          {suggestions[k].slice(0, 4)}
                        </button>
                      )}
                      <input
                        type="date"
                        aria-label={
                          k === "moveInDate" ? "Move-in date" : labels[k]
                        }
                        className="w-full min-w-0 rounded border bg-white p-2 text-base"
                        disabled={live}
                        onChange={e => {
                          const date = e.target.value;
                          if (
                            date &&
                            applicationSpeech(scope, date, k).values[k]
                          )
                            fix(k, date);
                        }}
                      />
                    </div>
                  ) : values[k] === true ? (
                    "Yes"
                  ) : values[k] === false ? (
                    "No"
                  ) : (
                    String(values[k])
                  )}
                  {expected?.[k] &&
                    values[k] &&
                    String(values[k]).toLowerCase() !==
                      expected[k].toLowerCase() && (
                      <button
                        className="block py-2 text-indigo-800 underline"
                        type="button"
                        disabled={live}
                        onClick={() => fix(k, expected[k])}
                      >
                        Use sample value “{expected[k]}”
                      </button>
                    )}
                </dd>
              </div>
            ))}
          </dl>
          {(!keys.length || unresolved.length > 0) && (
            <p className="text-sm text-amber-900">
              {unresolved.length
                ? "Check skipped fields — " +
                  unresolved.map(k => labels[k]).join(", ")
                : "Say field names first or choose a single field."}
            </p>
          )}
          {Object.keys(corrections).length > 0 && (
            <p className="text-sm">
              Corrections applied to this preview. Editing the transcript resets
              them.
              {expected
                ? " A corrected draft won’t count as a voice match."
                : ""}{" "}
              <button
                type="button"
                className="underline"
                onClick={() => correct({})}
              >
                Undo corrections
              </button>
            </p>
          )}
          <p className="text-xs">
            Only the fields shown above will be replaced. Review amounts before
            applying.
          </p>
          <div className="flex gap-3 flex-wrap">
            <Button
              type="button"
              disabled={
                live ||
                !keys.length ||
                dateFields.some(k => unresolved.includes(k))
              }
              onClick={() => {
                onApplied?.(values, !edited.current && !unresolved.length);
                keys.forEach(k => apply(k, values[k]!));
                updateText("");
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
              onClick={() => updateText("")}
            >
              Clear
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
