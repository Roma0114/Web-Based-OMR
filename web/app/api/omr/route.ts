import { NextResponse } from "next/server";
import { digitize, type Engine, type OmrOptions } from "@/lib/omr";

// homr/oemer alt-süreçleri Node runtime ister; işlem uzun sürebilir.
export const runtime = "nodejs";
export const maxDuration = 600;

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    const engine = (form.get("engine") as Engine) || "homr";

    if (!file || typeof file === "string") {
      return NextResponse.json(
        { ok: false, error: "Dosya bulunamadı." },
        { status: 400 },
      );
    }

    // İsteğe bağlı makam/usûl bağlamı (OMR sonrası düzeltme için)
    const opts: OmrOptions = {};
    const makam = form.get("makam");
    if (typeof makam === "string" && makam.trim()) opts.makam = makam.trim();
    const beats = Number(form.get("beats"));
    const beatType = Number(form.get("beatType"));
    if (beats > 0 && beatType > 0) {
      opts.beats = beats;
      opts.beatType = beatType;
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await digitize(buffer, file.name, engine, opts);
    return NextResponse.json(result, { status: result.ok ? 200 : 422 });
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        error: `Sunucu hatası: ${e instanceof Error ? e.message : String(e)}`,
      },
      { status: 500 },
    );
  }
}
