import { useRef, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, X } from "lucide-react";
import { prepareImageForUpload } from "@/lib/imageUpload";

export function PhotoEditor({
  photos,
  setPhotos,
  busy,
  setBusy,
}: {
  photos: string[];
  setPhotos: (v: string[]) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
}) {
  const [error, setError] = useState("");
  async function upload(files: File[]) {
    if (!files.length || busy) return;
    const next = [...photos],
      warnings: string[] = [];
    if (files.length > 10 - next.length)
      warnings.push("Up to 10 photos fit on a listing.");
    setBusy(true);
    setError("");
    try {
      for (const file of files.slice(0, 10 - next.length)) {
        try {
          const dataUrl = await prepareImageForUpload(file);
          const res = await fetch("/api/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ filename: "property", dataUrl }),
            signal: AbortSignal.timeout(45000),
          });
          const result = await res.json();
          if (!res.ok || !result.url) throw Error();
          next.push(result.url);
          setPhotos([...next]);
        } catch {
          warnings.push(
            "Could not add " + file.name + ". Try a JPG, PNG or WebP."
          );
        }
      }
    } finally {
      setBusy(false);
      setError(warnings.join(" "));
    }
  }
  return (
    <fieldset disabled={busy} className="space-y-3 min-w-0">
      <legend className="font-semibold">
        Property photos · {photos.length}/10
      </legend>
      <p className="text-sm text-slate-600">
        The first photo is the cover. Only upload property photos you can share.
        Anyone with an image URL can view it.
      </p>
      <label className="relative flex justify-center gap-2 rounded-xl border border-dashed border-teal-600 bg-teal-50 py-4 text-teal-900 font-semibold focus-within:ring-2">
        <Camera size={20} />
        <span aria-live="polite">
          {busy
            ? "Adding photos…"
            : photos.length === 10
              ? "Gallery full"
              : "Add photos"}
        </span>
        <input
          className="absolute inset-0 w-full opacity-0 cursor-pointer"
          type="file"
          aria-label="Add property photos"
          multiple
          accept="image/*,.heic,.heif"
          disabled={photos.length === 10}
          onChange={e => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            void upload(files);
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-red-700 break-words">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {photos.map((src, i) => (
          <div key={src} className="relative rounded-xl border overflow-hidden">
            <img
              src={src}
              alt={"Property photo " + (i + 1)}
              className="w-full aspect-[4/3] object-cover"
            />
            <button
              type="button"
              aria-label={"Remove photo " + (i + 1)}
              className="absolute right-1 top-1 rounded-full p-2 text-white bg-black/75"
              onClick={() => setPhotos(photos.filter(p => p !== src))}
            >
              <X size={18} />
            </button>
            <button
              type="button"
              className="text-sm font-semibold text-teal-800 w-full py-2"
              disabled={!i}
              onClick={() => setPhotos([src, ...photos.filter(p => p !== src)])}
            >
              {i ? "Make cover" : "Cover"}
            </button>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

export function OfferPhotos({
  photos,
  title,
}: {
  photos?: string[] | null;
  title: string;
}) {
  const [index, select] = useState(0),
    start = useRef<number | null>(null);
  if (!photos?.length) return null;
  const pos = index % photos.length;
  const move = (by: number) =>
    select((pos + by + photos.length) % photos.length);
  return (
    <section
      aria-label="Property gallery"
      className="space-y-2"
      onKeyDown={e => {
        if (e.key === "ArrowRight") move(1);
        if (e.key === "ArrowLeft") move(-1);
      }}
    >
      <div
        className="relative rounded-2xl overflow-hidden bg-slate-950 touch-pan-y"
        onTouchStart={e => (start.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={e => {
          if (start.current !== null) {
            const dx = e.changedTouches[0].clientX - start.current;
            if (Math.abs(dx) > 50) move(dx < 0 ? 1 : -1);
          }
          start.current = null;
        }}
      >
        <img
          src={photos[pos]}
          className="w-full aspect-[4/3] sm:aspect-[16/10] object-contain"
          alt={title + " · photo " + (pos + 1)}
        />
        {photos.length > 1 && (
          <>
            {[-1, 1].map(by => (
              <button
                key={by}
                type="button"
                className={
                  "absolute top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2.5 text-white " +
                  (by === 1 ? "right-2" : "left-2")
                }
                aria-label={by === 1 ? "Next photo" : "Previous photo"}
                onClick={() => move(by)}
              >
                {by === 1 ? <ChevronRight /> : <ChevronLeft />}
              </button>
            ))}
            <span
              aria-live="polite"
              className="absolute bottom-3 right-3 text-xs rounded-full px-3 py-1 bg-black/70 text-white"
            >
              {pos + 1} / {photos.length}
            </span>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {photos.map((url, i) => (
            <button
              type="button"
              key={url}
              aria-label={"View photo " + (i + 1)}
              aria-pressed={i === pos}
              onClick={() => select(i)}
              className={
                "shrink-0 border-2 rounded-lg overflow-hidden " +
                (i === pos ? "border-teal-600" : "border-transparent")
              }
            >
              <img
                src={url}
                loading="lazy"
                className="w-16 h-12 object-cover"
                alt=""
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
