import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";

// Proje kökü: web/ klasörünün bir üstü
const PROJECT_ROOT = path.resolve(process.cwd(), "..");
const CORE_DIR = path.join(PROJECT_ROOT, "makam_omr_core");
const HOMR_DIR = path.join(CORE_DIR, "external", "homr");
const HOMR_PYTHON = path.join(HOMR_DIR, ".venv", "Scripts", "python.exe");
const WORK_DIR = path.join(CORE_DIR, "output_homr", "web");

// Tek temel motor: homr (eleme maçı sonucu). Tip API uyumu için korunuyor.
export type Engine = "homr";

export interface OmrOptions {
  makam?: string; // örn. "muhayyer" — makam donanım mikrotonları
  beats?: number; // usûl payı, örn. 9
  beatType?: number; // usûl paydası, örn. 8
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

function run(
  cmd: string,
  args: string[],
  cwd: string,
  timeoutMs = 600_000,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    // Windows'ta Python çıktısını UTF-8'e zorla (Türkçe karakterler bozulmasın)
    const child = spawn(cmd, args, {
      cwd,
      env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" },
    });
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr });
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: String(err) });
    });
  });
}

function countStats(xml: string) {
  const measures = (xml.match(/<measure[\s>]/g) || []).length;
  const notes = (xml.match(/<pitch>/g) || []).length;
  return { measures, notes };
}

/** Yüklenen dosyayı çalışma dizinine yazar, güvenli bir dosya adı döndürür. */
async function saveUpload(buffer: Buffer, originalName: string): Promise<string> {
  await fs.mkdir(WORK_DIR, { recursive: true });
  const ext = (path.extname(originalName) || ".png").toLowerCase();
  const safe = `upload_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
  const dest = path.join(WORK_DIR, safe);
  await fs.writeFile(dest, buffer);
  return dest;
}

async function readTeaser(base: string): Promise<string | undefined> {
  const teaser = base + "_teaser.png";
  try {
    const buf = await fs.readFile(teaser);
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return undefined;
  }
}

/**
 * makam_postprocess.py'ı çalıştırır: sahte zaman/donanım işaretlerini temizler,
 * makam verildiyse donanım mikrotonlarını uygular. Başarısızsa null döner
 * (ham çıktı kullanılmaya devam eder).
 */
async function applyMakamPostprocess(
  xmlPath: string,
  opts: OmrOptions,
  imagePath: string,
): Promise<{ xml: string; meta: Metadata } | null> {
  const outPath = xmlPath.replace(/\.musicxml$/i, "_makam.musicxml");
  const args = [
    "-m", "src.makam_postprocess", xmlPath, "-o", outPath, "--image", imagePath,
  ];
  if (opts.makam) args.push("--makam", opts.makam);
  if (opts.beats && opts.beatType)
    args.push("--beats", String(opts.beats), "--beat-type", String(opts.beatType));
  const { code, stdout } = await run("python", args, CORE_DIR, 180_000);
  if (code !== 0) return null;
  try {
    const xml = await fs.readFile(outPath, "utf8");
    // stdout'taki "META_JSON:{...}" satırından metadata'yı ayrıştır
    let meta: Metadata = {};
    const m = stdout.match(/META_JSON:(\{.*\})/);
    if (m) {
      try {
        meta = JSON.parse(m[1]);
      } catch {
        /* yoksay */
      }
    }
    return { xml, meta };
  } catch {
    return null;
  }
}

async function runHomr(imagePath: string): Promise<OmrResult & { xmlPath?: string }> {
  const base = imagePath.replace(/\.[^.]+$/, "");
  const { code, stderr } = await run(
    HOMR_PYTHON,
    ["-m", "homr.main", imagePath],
    HOMR_DIR,
  );
  const xmlPath = base + ".musicxml";
  try {
    const musicXml = await fs.readFile(xmlPath, "utf8");
    const { measures, notes } = countStats(musicXml);
    const teaserBase64 = await readTeaser(base);
    return { ok: true, engine: "homr", musicXml, teaserBase64, measures, notes, xmlPath };
  } catch {
    const noStaff = /No staffs found/i.test(stderr);
    return {
      ok: false,
      engine: "homr",
      measures: 0,
      notes: 0,
      error: noStaff
        ? "Notada porte (staff) bulunamadı. El yazması/Osmanlıca notalar veya düşük çözünürlük buna sebep olabilir."
        : `OMR başarısız (kod ${code}). ${stderr.slice(-300)}`,
    };
  }
}

export async function digitize(
  buffer: Buffer,
  originalName: string,
  _engine: Engine = "homr",
  opts: OmrOptions = {},
): Promise<OmrResult> {
  const imagePath = await saveUpload(buffer, originalName);
  try {
    const result = await runHomr(imagePath);

    // OMR sonrası düzeltme + OCR metadata her zaman çalışır: başlık/makam/usûl'ü
    // görselden otomatik okur, makam düzeltmesini kendiliğinden tetikler.
    if (result.ok && result.xmlPath) {
      const post = await applyMakamPostprocess(result.xmlPath, opts, imagePath);
      if (post) {
        const { measures, notes } = countStats(post.xml);
        return {
          ...result,
          musicXml: post.xml,
          measures,
          notes,
          makamApplied: !!post.meta.makamApplied,
          metadata: post.meta,
        };
      }
    }
    return result;
  } catch (e) {
    return {
      ok: false,
      engine: "homr",
      measures: 0,
      notes: 0,
      error: `Beklenmeyen hata: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}

export const SUPPORTED = [".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp"];
export { WORK_DIR };
