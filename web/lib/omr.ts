import axios from "axios";

// OMR (FastAPI) servisinin adresi. Dokploy/compose ağına göre ortam
// değişkeniyle ayarlanabilir; varsayılan compose servis adı.
const OMR_API_URL = process.env.OMR_API_URL || "http://omr-core:8000";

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

    // Axios kullanarak süreyi uzatıyoruz (Undici 5 dakika sınırı var)
    const res = await axios.post(`${OMR_API_URL}/digitize`, formData, {
      timeout: 0, // Sınırsız bekleme
    });

    return res.data as OmrResult;
  } catch (e: any) {
    const errString = e.response?.data?.error || e.message || String(e);
    return {
      ok: false,
      engine: engine,
      measures: 0,
      notes: 0,
      error: `API Bağlantı Hatası: ${errString}`,
    };
  }
}

export const SUPPORTED = [".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp"];
export const WORK_DIR = "NOT_USED_ANYMORE";
