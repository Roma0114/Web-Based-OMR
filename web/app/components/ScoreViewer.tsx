"use client";

import { useEffect, useRef, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    verovio?: any;
  }
}

let verovioPromise: Promise<any> | null = null;

function loadVerovio(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject("no window");
  if (verovioPromise) return verovioPromise;
  verovioPromise = new Promise((resolve, reject) => {
    if (window.verovio?.module?.calledRun) return resolve(window.verovio);
    const s = document.createElement("script");
    s.src = "https://www.verovio.org/javascript/latest/verovio-toolkit-wasm.js";
    s.async = true;
    s.onload = () => {
      const v = window.verovio;
      if (!v) return reject(new Error("verovio yüklenemedi"));
      if (v.module?.calledRun) resolve(v);
      else v.module.onRuntimeInitialized = () => resolve(v);
    };
    s.onerror = () => reject(new Error("verovio betiği yüklenemedi (internet?)"));
    document.body.appendChild(s);
  });
  return verovioPromise;
}

export default function ScoreViewer({ musicXml }: { musicXml: string }) {
  const [svg, setSvg] = useState<string>("");
  const [err, setErr] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErr("");
    loadVerovio()
      .then((v) => {
        if (cancelled) return;
        const tk = new v.toolkit();
        tk.setOptions({
          scale: 42,
          adjustPageHeight: true,
          pageWidth: 2100,
          pageMarginTop: 40,
          pageMarginBottom: 40,
          pageMarginLeft: 40,
          pageMarginRight: 40,
          footer: "none",
          header: "none",
          breaks: "auto",
        });
        const ok = tk.loadData(musicXml);
        if (!ok) throw new Error("MusicXML çözümlenemedi");
        const pages = tk.getPageCount();
        let out = "";
        for (let p = 1; p <= pages; p++) out += tk.renderToSVG(p);
        if (!cancelled) {
          setSvg(out);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : String(e));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [musicXml]);

  if (err) {
    return (
      <div className="rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm text-muted">
        Nota görüntüleyici yüklenemedi: {err}
      </div>
    );
  }

  return (
    <div className="relative">
      {loading && (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm text-muted">
          <span className="spin inline-block h-4 w-4 rounded-full border-2 border-accent border-t-transparent" />
          Nota çiziliyor…
        </div>
      )}
      {!loading && (
        <div
          ref={hostRef}
          className="score-sheet overflow-x-auto rounded-2xl bg-[#fbf7ef] p-4 shadow-inner ring-1 ring-black/10"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}
    </div>
  );
}
