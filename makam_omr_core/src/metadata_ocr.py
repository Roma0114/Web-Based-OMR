"""
Nota başlık bandı OCR'ı — başlık, makam, usûl, beste, güfte çıkarımı.

testörnekhatalar.md'deki "metinler ve güfte: sıfır doğruluk" hatasını hedefler.
Sayfanın üst bandını rapidocr ile okur; makam adını, usûlü (→ zaman işareti),
eser başlığını ve bestekâr/güftekâr bilgisini ayrıştırır.

Bonus: OCR'dan bulunan makam adı, makam düzeltmesini otomatik tetiklemek için
kullanılabilir (kullanıcı elle seçmese bile).
"""

import re
import xml.etree.ElementTree as ET

# Bilinen makamlar (normalize edilmiş). Genişletilebilir.
MAKAMLAR = [
    "ussak", "beyati", "bayati", "huseyni", "muhayyer", "rast", "hicaz",
    "hicazkar", "kurdilihicazkar", "nihavend", "huzzam", "segah", "saba",
    "karcigar", "suzinak", "mahur", "acemasiran", "evcara", "nikriz",
    "buselik", "kurdi", "ferahnak", "sultaniyegah", "neveser", "sedaraban",
    "tahir", "muhayyerkurdi", "gulizar", "isfahan", "bestenigar", "dugah",
]

# Usûl adı -> (pay, payda). Yaygın usûller.
USULLER = {
    "nim sofyan": (2, 4), "nimsofyan": (2, 4),
    "sofyan": (4, 4),
    "turk aksagi": (5, 8), "turkaksagi": (5, 8),
    "yuruk semai": (6, 8), "yuruksemai": (6, 8),
    "sengin semai": (6, 4),
    "devri hindi": (7, 8), "devr-i hindi": (7, 8), "devrihindi": (7, 8),
    "duyek": (8, 8),
    "aksak": (9, 8),
    "evfer": (9, 4),
    "aksak semai": (10, 8), "aksaksemai": (10, 8),
    "curcuna": (10, 8),
    "semai": (3, 4),
    "cifte duyek": (16, 8), "ciftesofyan": (8, 4),
}


def normalize_tr(s):
    s = s.lower()
    for a, b in [("ş", "s"), ("ç", "c"), ("ğ", "g"), ("ı", "i"), ("ö", "o"),
                 ("ü", "u"), ("â", "a"), ("î", "i"), ("û", "u"), ("İ", "i")]:
        s = s.replace(a, b)
    return s


def run_ocr_top(image_path, frac=0.22):
    """Görselin üst 'frac' oranındaki bandı OCR'lar, satır listesi döndürür."""
    import cv2
    from rapidocr import RapidOCR
    img = cv2.imread(image_path)
    if img is None:
        return []
    h = img.shape[0]
    band = img[0:max(1, int(h * frac))]
    engine = RapidOCR()
    res = engine(band)
    txts = getattr(res, "txts", None)
    return [t for t in (txts or []) if t and t.strip()]


def parse_metadata(lines):
    """OCR satırlarından metadata sözlüğü çıkarır."""
    meta = {
        "title": None, "makam": None, "usul": None,
        "beats": None, "beat_type": None, "beste": None, "gufte": None,
    }
    remaining = []
    for raw in lines:
        line = raw.strip()
        norm = normalize_tr(line)

        # Beste / Güfte
        m = re.search(r"beste\s*[:\-]\s*(.+)", norm)
        if m:
            meta["beste"] = line.split(":", 1)[-1].strip() if ":" in line else line
            continue
        m = re.search(r"gufte\s*[:\-]\s*(.+)", norm)
        if m:
            meta["gufte"] = line.split(":", 1)[-1].strip() if ":" in line else line
            continue

        # Usûl
        m = re.search(r"usul\s*[:\-]\s*([a-z\s\-]+)", norm)
        if m:
            uname = m.group(1).strip()
            meta["usul"] = line.split(":", 1)[-1].strip() if ":" in line else uname
            for key, (b, bt) in USULLER.items():
                if key in uname:
                    meta["beats"], meta["beat_type"] = b, bt
                    break
            continue

        # Makam (satırda geçen bilinen makam adı)
        if meta["makam"] is None:
            for mk in MAKAMLAR:
                if re.search(rf"\b{mk}\b", norm):
                    meta["makam"] = mk
                    break

        remaining.append(line)

    # Başlık: makam/form satırı dışında, en uzun/anlamlı satır
    # (genelde "X ŞARKI" bandının hemen altındaki satır)
    cand = [r for r in remaining
            if len(r) > 3 and not re.search(r"sarki|pesrev|semai|ilahi|turku",
                                            normalize_tr(r))]
    if cand:
        meta["title"] = max(cand, key=len)
    return meta


def apply_metadata_to_musicxml(root, meta):
    """MusicXML köküne başlık/bestekâr/güftekâr yazar."""
    if meta.get("title"):
        work = root.find("work")
        if work is None:
            work = ET.Element("work")
            root.insert(0, work)
        wt = work.find("work-title")
        if wt is None:
            wt = ET.SubElement(work, "work-title")
        wt.text = meta["title"]

    creators = []
    if meta.get("beste"):
        creators.append(("composer", meta["beste"]))
    if meta.get("gufte"):
        creators.append(("lyricist", meta["gufte"]))
    if creators:
        ident = root.find("identification")
        if ident is None:
            ident = ET.Element("identification")
            # work'ten sonra, part-list'ten önce
            idx = 1 if root.find("work") is not None else 0
            root.insert(idx, ident)
        # var olan creator'ları temizle, yenilerini yaz
        for c in ident.findall("creator"):
            ident.remove(c)
        for typ, name in creators:
            c = ET.SubElement(ident, "creator")
            c.set("type", typ)
            c.text = name
    return root


def extract(image_path, frac=0.22):
    """Görselden metadata çıkarır (üst düzey API)."""
    return parse_metadata(run_ocr_top(image_path, frac))


if __name__ == "__main__":
    import sys, json
    print(json.dumps(extract(sys.argv[1]), ensure_ascii=False, indent=2))
