"""
OMR sonrası makam düzeltme katmanı.

testörnekhatalar.md'deki tespitlere karşılık gelen, dedektör GEREKTİRMEYEN
düzeltmeler (kullanıcının verdiği makam/usûl bağlamıyla çalışır):

1. Zaman işareti kilidi   : homr'un ölçü matematiği bozulunca uydurduğu
                            (halüsinasyon) 2/2, 3/2 gibi ara zaman
                            işaretlerini kaldırır; ilk (doğru) işaret kalır.
                            İstenirse usûl elle verilebilir (örn. 9/8 Aksak).
2. Donanım kilidi         : parça ortasındaki sahte donanım değişimlerini
                            kaldırır.
3. Makam donanım mikrotonu: makam adı verilirse donanımdaki perdelere doğru
                            koma değerlerini uygular. Örn. Muhâyyer'de
                            Si koma bemol (OMR'ın tamamen atladığı arıza)
                            tüm Si notalarına -1 koma olarak işlenir; Batı
                            diyezi olarak okunan Fa, bakiye diyeze yükseltilir.

Düzeltemedikleri (dedektör/eğitim isteyen, ileriki iş):
- ölçülerin yeniden bölünmesi (re-barring), tekrar/dolap tespiti, güfte OCR.

Kullanım:
    python -m src.makam_postprocess cikti.musicxml --makam muhayyer
    python -m src.makam_postprocess cikti.musicxml --makam ussak --beats 9 --beat-type 8
"""

import argparse
import json
import xml.etree.ElementTree as ET

from src.makam_layer import MAKAM_ACCIDENTALS

# Makam -> donanım (perde adımı, makam arızası). Batı karşılığı 'western':
# OMR'ın o adım için üretmesi beklenen alter değeri (yoksa arıza hiç algılanmamış).
# Tablo bilinçli olarak küçük; yeni makamlar geldikçe genişletilecek.
MAKAM_DONANIM = {
    "ussak":    [("B", "koma_flat")],
    "beyati":   [("B", "koma_flat")],
    "huseyni":  [("B", "koma_flat"), ("F", "bakiye_sharp")],
    "muhayyer": [("B", "koma_flat"), ("F", "bakiye_sharp")],
    "rast":     [("B", "koma_flat"), ("F", "bakiye_sharp")],
}


def lock_time_signature(root, beats=None, beat_type=None):
    """İlk <time> dışındaki zaman işaretlerini siler (halüsinasyon temizliği).
    beats/beat_type verilirse ilk işaret de bu değere sabitlenir.
    Kaldırılan işaret sayısını döndürür."""
    removed = 0
    first = True
    for attr in root.iter("attributes"):
        t = attr.find("time")
        if t is None:
            continue
        if first:
            first = False
            if beats and beat_type:
                t.find("beats").text = str(beats)
                t.find("beat-type").text = str(beat_type)
        else:
            attr.remove(t)
            removed += 1
    return removed


def lock_key_signature(root):
    """İlk <key> dışındaki donanım değişimlerini siler."""
    removed = 0
    first = True
    for attr in root.iter("attributes"):
        k = attr.find("key")
        if k is None:
            continue
        if first:
            first = False
        else:
            attr.remove(k)
            removed += 1
    return removed


def apply_makam_donanim(root, makam):
    """Makam donanımındaki mikrotonal arızaları tüm ilgili notalara uygular.

    - Notada açık bir naturel varsa dokunmaz (geçici arıza geçerli olsun).
    - Var olan Batı alter'ı (örn. F için 1) makam koma değerine yükseltilir;
      alter'ı olmayan perdeye (örn. atlanmış Si koma bemol) koma değeri eklenir.
    Değiştirilen nota sayısını döndürür.
    """
    makam = makam.lower().replace("â", "a").replace("û", "u").replace("î", "i")
    if makam not in MAKAM_DONANIM:
        raise KeyError(f"Bilinmeyen makam: {makam}. Seçenekler: {list(MAKAM_DONANIM)}")

    rules = {step: MAKAM_ACCIDENTALS[key] for step, key in MAKAM_DONANIM[makam]}
    changed = 0
    for note in root.iter("note"):
        pitch = note.find("pitch")
        if pitch is None:
            continue
        step = pitch.findtext("step")
        if step not in rules:
            continue
        acc_el = note.find("accidental")
        if acc_el is not None and acc_el.text == "natural":
            continue  # naturel açıkça yazılmış; donanımı uygulama
        acc = rules[step]
        alter = pitch.find("alter")
        if alter is None:
            alter = ET.Element("alter")
            # <alter> şemada <step>'ten sonra, <octave>'dan önce gelir
            children = list(pitch)
            idx = next((i for i, c in enumerate(children) if c.tag == "octave"), len(children))
            pitch.insert(idx, alter)
        alter.text = f"{acc.alter:.4f}"
        # SMuFL glifini yalnızca görünür arızası olan notaya yaz (donanım
        # perdeleri her notada tekrar arıza göstermez)
        if acc_el is not None:
            acc_el.text = "other"
            acc_el.set("smufl", acc.smufl)
        changed += 1
    return changed


def remove_chords(root):
    """Makam müziği tek sesli olduğu için (monophonic), OMR tarafından yanlışlıkla 
    üretilmiş akor notalarını (<chord/> içeren <note> elemanları) tamamen siler.
    Özellikle es (rest) sonrasında gelen akorlar nota görüntüleyiciyi (Verovio) çökertir.
    Kaldırılan hatalı nota sayısını döndürür."""
    removed = 0
    for measure in root.iter("measure"):
        notes_to_remove = []
        for note in measure.findall("note"):
            if note.find("chord") is not None:
                notes_to_remove.append(note)
        for note in notes_to_remove:
            measure.remove(note)
            removed += 1
    return removed


def process_file(path, makam=None, beats=None, beat_type=None, out_path=None,
                 image=None):
    tree = ET.parse(path)
    root = tree.getroot()

    # 1) Görsel verildiyse: başlık bandını OCR'la; metadata yaz, eksik makam/usûl'ü
    #    otomatik doldur (kullanıcı elle vermediyse).
    meta = {}
    if image:
        try:
            from src.metadata_ocr import extract, apply_metadata_to_musicxml
            meta = extract(image)
            apply_metadata_to_musicxml(root, meta)
            if not makam and meta.get("makam"):
                makam = meta["makam"]
            if not (beats and beat_type) and meta.get("beats"):
                beats, beat_type = meta["beats"], meta["beat_type"]
        except Exception as e:  # OCR başarısızsa sessizce ham akışa devam
            meta = {"ocr_error": str(e)}

    # makam bilinmiyorsa (tabloda yoksa) mikroton atla ama hata verme
    makam_applicable = makam in {
        m.lower() for m in ("ussak", "beyati", "huseyni", "muhayyer", "rast")
    } if makam else False

    report = {
        "chords_removed": remove_chords(root),
        "time_removed": lock_time_signature(root, beats, beat_type),
        "key_removed": lock_key_signature(root),
        "notes_microtoned": apply_makam_donanim(root, makam) if makam_applicable else 0,
        "makam": makam,
        "makam_applied": makam_applicable,
        "beats": beats,
        "beat_type": beat_type,
        "meta": meta,
    }
    out_path = out_path or path.replace(".musicxml", "_makam.musicxml")
    tree.write(out_path, encoding="utf-8", xml_declaration=True)
    report["out"] = out_path
    return report


def main():
    p = argparse.ArgumentParser(description="OMR sonrası makam düzeltmesi")
    p.add_argument("input", help="OMR'dan çıkan .musicxml")
    p.add_argument("--makam", help=f"makam adı ({', '.join(MAKAM_DONANIM)})")
    p.add_argument("--beats", type=int, help="usûl payı (örn. 9)")
    p.add_argument("--beat-type", type=int, help="usûl paydası (örn. 8)")
    p.add_argument("--image", help="başlık OCR'ı için orijinal nota görseli")
    p.add_argument("-o", "--output", help="çıktı yolu")
    args = p.parse_args()
    rep = process_file(args.input, makam=args.makam, beats=args.beats,
                       beat_type=args.beat_type, out_path=args.output,
                       image=args.image)
    print(f"Kaldırılan sahte zaman işareti : {rep['time_removed']}")
    print(f"Kaldırılan sahte donanım       : {rep['key_removed']}")
    print(f"Kaldırılan hatalı akor (chord) : {rep.get('chords_removed', 0)}")
    print(f"Mikroton uygulanan nota        : {rep['notes_microtoned']}")
    print(f"Makam (uygulanan)              : {rep['makam']} ({rep['makam_applied']})")
    if rep["meta"]:
        print(f"OCR metadata                   : {rep['meta']}")
    print(f"Çıktı: {rep['out']}")
    # Makine tarafından ayrıştırılabilir özet (web bunu okur)
    summary = {
        "title": rep["meta"].get("title"),
        "makam": rep["makam"],
        "makamApplied": rep["makam_applied"],
        "beats": rep["beats"],
        "beatType": rep["beat_type"],
        "usul": rep["meta"].get("usul"),
        "beste": rep["meta"].get("beste"),
        "gufte": rep["meta"].get("gufte"),
    }
    print("META_JSON:" + json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()
