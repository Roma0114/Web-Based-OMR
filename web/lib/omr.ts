export type Engine = "homr";

export interface OmrOptions {
  makam?: string;
  beats?: number;
  beatType?: number;
}

export interface Metadata {
  title?: string | null;
  makam?: string | null;
  makamApplied?: boolean;
  beats?: number | null;
  beatType?: number | null;
  usul?: string | null;
  beste?: string | null;
  gufte?: string | null;
}

export interface OmrResult {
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

export async function digitize(
  buffer: Buffer,
  originalName: string,
  engine: Engine = "homr",
  opts: OmrOptions = {},
): Promise<OmrResult> {
  try {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(buffer)]);
    formData.append("file", blob, originalName);
    formData.append("engine", engine);
    if (opts.makam) formData.append("makam", opts.makam);
    if (opts.beats) formData.append("beats", String(opts.beats));
    if (opts.beatType) formData.append("beatType", String(opts.beatType));

    // Docker compose üzerinde servis adı "omr-core", port 8000
    const res = await fetch("http://omr-core:8000/digitize", {
      method: "POST",
      body: formData,
      // Bazı Next.js versiyonları node-fetch kullanırken timeout'u artırmak için cache disable edilir
      cache: "no-store",
    });

    const data = await res.json();
    return data as OmrResult;
  } catch (e) {
    return {
      ok: false,
      engine: engine,
      measures: 0,
      notes: 0,
      error: `API Bağlantı Hatası: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}

export const SUPPORTED = [".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp"];
export const WORK_DIR = "NOT_USED_ANYMORE";
