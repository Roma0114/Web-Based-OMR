"""
Makam mikrotonal katmanı — teori çekirdeği.

Türk makam müziği arızalarını (koma/bakiye/mücenneb) standart MusicXML'e
MİKROTONAL olarak kodlar. Böylece çıktı Avrupa yazılımlarında (MuseScore,
Verovio) açılır ama makam perdeleri Batı'ya yuvarlanmadan korunur.

Sistem: Arel-Ezgi-Uzdilek (AEU). Oktav 53 eşit komaya (Holder koması) bölünür.
    1 koma  = 1200/53 ≈ 22.6415 cent
MusicXML <alter> yarım-ton biriminde (100 cent = 1.0). Bu yüzden:
    alter(yarım-ton) = koma_sayısı * 12 / 53

Standart AEU arızaları (yükseltme = diyez yönü, alçaltma = bemol yönü):
    koma            : 1 koma
    bakiye          : 4 koma
    küçük mücenneb  : 5 koma
    büyük mücenneb  : 8 koma
    (tanini = 9 koma = tam ses; arıza değil, aralık)
"""

from dataclasses import dataclass

CENTS_PER_COMMA = 1200.0 / 53.0  # ≈ 22.6415


def comma_to_alter(commas):
    """Koma sayısını MusicXML <alter> (yarım-ton) değerine çevirir."""
    return commas * 12.0 / 53.0


@dataclass(frozen=True)
class MakamAccidental:
    key: str          # iç anahtar (örn. "koma_flat")
    tr_name: str      # Türkçe ad
    commas: int       # koma miktarı (işaretli: - alçaltma, + yükseltme)
    smufl: str        # SMuFL glif adı (MusicXML/Verovio görseli için)

    @property
    def cents(self):
        return self.commas * CENTS_PER_COMMA

    @property
    def alter(self):
        return comma_to_alter(self.commas)


# AEU arıza tablosu (bemoller: alçaltma / diyezler: yükseltme)
MAKAM_ACCIDENTALS = {
    # --- bemol yönü (alçaltma) ---
    "koma_flat":            MakamAccidental("koma_flat",            "koma bemol",            -1, "accidentalKomaFlat"),
    "bakiye_flat":          MakamAccidental("bakiye_flat",          "bakiye bemol",          -4, "accidentalBakiyeFlat"),
    "kucuk_mucenneb_flat":  MakamAccidental("kucuk_mucenneb_flat",  "küçük mücenneb bemol",  -5, "accidentalKucukMucennebFlat"),
    "buyuk_mucenneb_flat":  MakamAccidental("buyuk_mucenneb_flat",  "büyük mücenneb bemol",  -8, "accidentalBuyukMucennebFlat"),
    # --- diyez yönü (yükseltme) ---
    "koma_sharp":           MakamAccidental("koma_sharp",           "koma diyez",             1, "accidentalKomaSharp"),
    "bakiye_sharp":         MakamAccidental("bakiye_sharp",         "bakiye diyez",           4, "accidentalBakiyeSharp"),
    "kucuk_mucenneb_sharp": MakamAccidental("kucuk_mucenneb_sharp", "küçük mücenneb diyez",   5, "accidentalKucukMucennebSharp"),
    "buyuk_mucenneb_sharp": MakamAccidental("buyuk_mucenneb_sharp", "büyük mücenneb diyez",   8, "accidentalBuyukMucennebSharp"),
}


def get_accidental(key):
    if key not in MAKAM_ACCIDENTALS:
        raise KeyError(f"Bilinmeyen makam arızası: {key}. "
                       f"Seçenekler: {list(MAKAM_ACCIDENTALS)}")
    return MAKAM_ACCIDENTALS[key]


# --- Batı arızasının makam karşılığına en yakın eşleme (post-processing için) ---
# homr/oemer bir notayı düz bemol/diyez olarak verdiğinde, makam bağlamında
# genelde şu koma karşılıklarına denk gelir. (Kesin eşleme makam bilgisi ister;
# bu tablo detektör/makam katmanı geldiğinde referans olur.)
WESTERN_TO_MAKAM_DEFAULT = {
    "flat": "bakiye_flat",    # Batı bemolü ≈ bakiye (4 koma) — AEU'da en yaygın
    "sharp": "bakiye_sharp",  # Batı diyezi ≈ bakiye (4 koma)
}


def set_note_microtone(note_el, acc_key):
    """
    Bir MusicXML <note> ElementTree öğesine makam arızasını mikrotonal olarak
    uygular: <pitch><alter> değerini koma karşılığına ayarlar ve <accidental>
    öğesini SMuFL makam glifiyle işaretler. Notanın perdesi (step/octave) korunur.

    Bu, homr/oemer çıktısındaki bir notayı makam perdesine 'çevirmenin' çekirdeği.
    """
    acc = get_accidental(acc_key)
    pitch = note_el.find("pitch")
    if pitch is None:
        return note_el  # es/rest — dokunma

    # 1) <alter> ayarla (varsa güncelle, yoksa <octave>'dan önce ekle)
    alter_el = pitch.find("alter")
    if alter_el is None:
        alter_el = _insert_before(pitch, "alter", before_tag="octave")
    alter_el.text = f"{acc.alter:.4f}"

    # 2) <accidental> ayarla (SMuFL makam glifi ile)
    acc_el = note_el.find("accidental")
    if acc_el is None:
        acc_el = _append_child(note_el, "accidental")
    acc_el.text = "other"
    acc_el.set("smufl", acc.smufl)
    return note_el


def _insert_before(parent, tag, before_tag):
    """parent içine <tag> öğesini <before_tag>'den hemen önce ekler."""
    from xml.etree.ElementTree import Element
    el = Element(tag)
    children = list(parent)
    idx = next((i for i, c in enumerate(children) if c.tag == before_tag), len(children))
    parent.insert(idx, el)
    return el


def _append_child(parent, tag):
    from xml.etree.ElementTree import SubElement
    return SubElement(parent, tag)


if __name__ == "__main__":
    print(f"1 koma = {CENTS_PER_COMMA:.4f} cent\n")
    print(f"{'arıza':<24}{'koma':>5}{'cent':>10}{'alter(½-ton)':>14}   SMuFL")
    print("-" * 78)
    for acc in MAKAM_ACCIDENTALS.values():
        print(f"{acc.tr_name:<24}{acc.commas:>5}{acc.cents:>10.2f}{acc.alter:>14.4f}   {acc.smufl}")
