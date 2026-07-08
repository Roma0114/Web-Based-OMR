"use client";

import { useCallback, useRef, useState } from "react";
import ScoreViewer from "./components/ScoreViewer";

type Engine = "homr" | "oemer";
type Status = "idle" | "loading" | "done" | "error";

interface Metadata {
  title?: string | null;
  makam?: string | null;
  makamApplied?: boolean;
  beats?: number | null;
  beatType?: number | null;
  usul?: string | null;
  beste?: string | null;
  gufte?: string | null;
}

interface Result {
  ok: boolean;
  engine: Engine;
  musicXml?: string;
  teaserBase64?: string;
  measures: number;
  notes: number;
  makamApplied?: boolean;
  metadata?: Metadata;
  error?: string;
}

const LOADING_MESSAGES = [
  "Porteler tespit ediliyor…",
  "Notalar ve arızalar okunuyor…",
  "Ritim ve bağlar çözümleniyor…",
  "MusicXML oluşturuluyor…",
];

// OMR sonrası düzeltme için makam seçenekleri (src/makam_postprocess.py tablosu)
const MAKAMLAR = [
  { value: "", label: "Seçme (ham çıktı)" },
  { value: "ussak", label: "Uşşak" },
  { value: "beyati", label: "Beyâtî" },
  { value: "huseyni", label: "Hüseynî" },
  { value: "muhayyer", label: "Muhâyyer" },
  { value: "rast", label: "Rast" },
];

// Yaygın usûller → zaman işareti kilidi
const USULLER = [
  { value: "", label: "Otomatik" },
  { value: "9/8", label: "9/8 — Aksak" },
  { value: "10/8", label: "10/8 — Curcuna" },
  { value: "8/8", label: "8/8 — Düyek" },
  { value: "4/4", label: "4/4 — Sofyan" },
  { value: "2/4", label: "2/4 — Nim Sofyan" },
  { value: "3/4", label: "3/4 — Semai" },
  { value: "6/8", label: "6/8 — Yürük Semai" },
  { value: "5/8", label: "5/8 — Türk Aksağı" },
  { value: "7/8", label: "7/8 — Devr-i Hindî" },
];

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [makam, setMakam] = useState<string>("");
  const [usul, setUsul] = useState<string>("");
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<Result | null>(null);
  const [dragging, setDragging] = useState(false);
  const [msgIdx, setMsgIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const pickFile = useCallback((f: File | null) => {
    if (!f) return;
    setFile(f);
    setResult(null);
    setStatus("idle");
    setPreview(URL.createObjectURL(f));
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      pickFile(e.dataTransfer.files?.[0] ?? null);
    },
    [pickFile],
  );

  const digitize = useCallback(async () => {
    if (!file) return;
    setStatus("loading");
    setResult(null);
    setMsgIdx(0);
    timerRef.current = setInterval(
      () => setMsgIdx((i) => (i + 1) % LOADING_MESSAGES.length),
      2500,
    );
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("engine", "homr"); // tek temel motor (eleme maçı sonucu)
      if (makam) fd.append("makam", makam);
      if (usul) {
        const [b, bt] = usul.split("/");
        fd.append("beats", b);
        fd.append("beatType", bt);
      }
      const res = await fetch("/api/omr", { method: "POST", body: fd });
      const data: Result = await res.json();
      setResult(data);
      setStatus(data.ok ? "done" : "error");
    } catch (e) {
      setResult({
        ok: false,
        engine: "homr",
        measures: 0,
        notes: 0,
        error: e instanceof Error ? e.message : String(e),
      });
      setStatus("error");
    } finally {
      if (timerRef.current) clearInterval(timerRef.current);
    }
  }, [file, makam, usul]);

  const downloadXml = useCallback(() => {
    if (!result?.musicXml) return;
    const blob = new Blob([result.musicXml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = (file?.name.replace(/\.[^.]+$/, "") || "nota") + ".musicxml";
    a.click();
    URL.revokeObjectURL(url);
  }, [result, file]);

  return (
    <div className="flex flex-1 flex-col">
      {/* Header */}
      <header className="border-b border-border/70">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent ring-1 ring-accent/30">
              <MusicIcon />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">
                Makam<span className="text-accent">Convert</span>
              </h1>
              <p className="text-xs text-muted">Nota → Dijital (OMR)</p>
            </div>
          </div>
          <span className="hidden text-xs text-muted sm:block">
            Türk müziği notalarını dijitalleştir
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        {/* Hero */}
        <div className="mb-10 max-w-2xl">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            Nota fotoğrafını yükle,{" "}
            <span className="text-accent-soft">dijitale</span> çevir.
          </h2>
          <p className="mt-3 text-muted">
            Taranmış veya fotoğraflanmış bir nota görselini yükle; sistem
            porteleri, notaları ve ritmi tanıyıp düzenlenebilir MusicXML çıktısı
            üretsin.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Sol: yükleme */}
          <section className="rounded-2xl border border-border bg-surface p-5">
            <h3 className="mb-4 text-sm font-medium text-muted">1 · Görsel yükle</h3>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => inputRef.current?.click()}
              className={`group relative flex min-h-64 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed p-6 text-center transition ${
                dragging
                  ? "border-accent bg-accent/5"
                  : "border-border hover:border-accent/60 hover:bg-surface-2"
              }`}
            >
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview}
                  alt="önizleme"
                  className="max-h-72 w-auto rounded-lg object-contain shadow-lg"
                />
              ) : (
                <>
                  <UploadIcon />
                  <p className="mt-3 text-sm">
                    Görseli buraya sürükle ya da{" "}
                    <span className="text-accent">seç</span>
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    PNG · JPG · TIFF — nota görseli
                  </p>
                </>
              )}
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              />
            </div>

            {file && (
              <p className="mt-3 truncate text-xs text-muted">
                Seçilen: <span className="text-foreground">{file.name}</span>
              </p>
            )}

            {/* Makam & Usûl (isteğe bağlı düzeltme bağlamı) */}
            <div className="mt-5">
              <p className="mb-2 text-sm font-medium text-muted">
                2 · Makam &amp; Usûl{" "}
                <span className="font-normal text-muted/70">(isteğe bağlı)</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[11px] text-muted">Makam</span>
                  <select
                    value={makam}
                    onChange={(e) => setMakam(e.target.value)}
                    className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-sm outline-none transition focus:border-accent/60"
                  >
                    {MAKAMLAR.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-muted">Usûl</span>
                  <select
                    value={usul}
                    onChange={(e) => setUsul(e.target.value)}
                    className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-sm outline-none transition focus:border-accent/60"
                  >
                    {USULLER.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted/70">
                Boş bırakabilirsin — makam ve usûl, notanın başlık bandından
                otomatik okunur (OCR). Elle seçersen okunanı geçersiz kılar;
                makamla mikrotonal arızalar, usûlle sahte zaman işaretleri
                düzeltilir.
              </p>
            </div>

            <button
              onClick={digitize}
              disabled={!file || status === "loading"}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 font-medium text-black transition hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-40"
            >
              {status === "loading" ? (
                <>
                  <span className="spin inline-block h-4 w-4 rounded-full border-2 border-black/40 border-t-black" />
                  Dijitalleştiriliyor…
                </>
              ) : (
                <>
                  <SparkIcon /> Dijitalleştir
                </>
              )}
            </button>
          </section>

          {/* Sağ: sonuç */}
          <section className="rounded-2xl border border-border bg-surface p-5">
            <h3 className="mb-4 text-sm font-medium text-muted">3 · Sonuç</h3>

            {status === "idle" && !result && (
              <div className="flex min-h-72 flex-col items-center justify-center text-center text-muted">
                <ScoreIcon />
                <p className="mt-3 text-sm">
                  Dijitalleştirilmiş nota burada görünecek.
                </p>
              </div>
            )}

            {status === "loading" && (
              <div className="flex min-h-72 flex-col items-center justify-center gap-4">
                <span className="spin inline-block h-8 w-8 rounded-full border-[3px] border-accent border-t-transparent" />
                <p className="text-sm text-muted">{LOADING_MESSAGES[msgIdx]}</p>
                <div className="h-2 w-56 overflow-hidden rounded-full bg-surface-2">
                  <div className="shimmer h-full w-full" />
                </div>
                <p className="text-xs text-muted/70">
                  İlk çalıştırma modeli indirebilir; biraz sürebilir.
                </p>
              </div>
            )}

            {status === "error" && result && (
              <div className="flex min-h-72 flex-col items-center justify-center gap-3 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-400 ring-1 ring-red-500/30">
                  <WarnIcon />
                </div>
                <p className="max-w-sm text-sm text-muted">{result.error}</p>
              </div>
            )}

            {status === "done" && result?.ok && result.musicXml && (
              <div className="space-y-4">
                {/* OCR ile okunan künye */}
                {result.metadata &&
                  (result.metadata.title ||
                    result.metadata.makam ||
                    result.metadata.beste) && (
                    <div className="rounded-xl border border-border bg-surface-2 p-4">
                      {result.metadata.title && (
                        <p className="text-base font-semibold text-accent-soft">
                          {result.metadata.title}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                        {result.metadata.makam && (
                          <span>
                            Makam:{" "}
                            <span className="text-foreground capitalize">
                              {result.metadata.makam}
                            </span>
                            {result.metadata.makamApplied && (
                              <span className="text-accent"> ✓ mikroton</span>
                            )}
                          </span>
                        )}
                        {result.metadata.usul && (
                          <span>
                            Usûl:{" "}
                            <span className="text-foreground">
                              {result.metadata.usul}
                            </span>
                          </span>
                        )}
                        {result.metadata.beste && (
                          <span>
                            Beste:{" "}
                            <span className="text-foreground">
                              {result.metadata.beste}
                            </span>
                          </span>
                        )}
                        {result.metadata.gufte && (
                          <span>
                            Güfte:{" "}
                            <span className="text-foreground">
                              {result.metadata.gufte}
                            </span>
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-[10px] text-muted/60">
                        Künye başlık bandından otomatik okundu (OCR).
                      </p>
                    </div>
                  )}

                <div className="flex flex-wrap items-center gap-2">
                  <Badge label="Motor" value={result.engine} />
                  <Badge label="Ölçü" value={String(result.measures)} />
                  <Badge label="Nota" value={String(result.notes)} />
                  {result.makamApplied && (
                    <Badge
                      label="Makam ✓"
                      value={
                        MAKAMLAR.find(
                          (m) => m.value === (result.metadata?.makam || makam),
                        )?.label ||
                        result.metadata?.makam ||
                        "✓"
                      }
                    />
                  )}
                  <button
                    onClick={downloadXml}
                    className="ml-auto flex items-center gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent-soft transition hover:bg-accent/20"
                  >
                    <DownloadIcon /> MusicXML indir
                  </button>
                </div>
                <ScoreViewer musicXml={result.musicXml} />
              </div>
            )}
          </section>
        </div>

        <p className="mt-8 text-center text-xs text-muted/60">
          Basılı makam notalarında en iyi sonucu verir. Mikrotonal (koma/bakiye)
          katmanı geliştirme aşamasında.
        </p>
      </main>
    </div>
  );
}

/* --- küçük bileşenler --- */
function Badge({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-xs">
      <span className="text-muted">{label}</span>
      <span className="font-medium">{value}</span>
    </span>
  );
}

/* --- ikonlar (inline SVG) --- */
function MusicIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="7" cy="18" r="3" /><circle cx="18" cy="16" r="3" /><path d="M10 18V5l11-2v11" />
    </svg>
  );
}
function UploadIcon() {
  return (
    <svg className="text-accent" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5" /><path d="M12 3v12" />
    </svg>
  );
}
function SparkIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.9 5.1L19 9l-5.1 1.9L12 16l-1.9-5.1L5 9l5.1-1.9z" /></svg>
  );
}
function ScoreIcon() {
  return (
    <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="text-border" strokeLinecap="round">
      <path d="M3 6h18M3 10h18M3 14h18M3 18h18" /><circle cx="8" cy="14" r="1.6" fill="currentColor" /><circle cx="16" cy="10" r="1.6" fill="currentColor" />
    </svg>
  );
}
function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" />
    </svg>
  );
}
function WarnIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><path d="M12 9v4" /><path d="M12 17h.01" />
    </svg>
  );
}
