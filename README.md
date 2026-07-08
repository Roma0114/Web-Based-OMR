# MakamConvert

Türk müziği notalarının fotoğrafını/taramasını **dijital MusicXML**'e çeviren OMR (Optical Music Recognition) sistemi. Batı-porte tanımayı hazır bir motorla yapar, üstüne **makam katmanı** (mikrotonal arızalar, künye OCR, ritim/donanım düzeltmesi) ekler.

```
Görsel → [homr: OMR motoru] → [makam katmanı] → MusicXML
         Batı iskeleti         mikroton + künye + düzeltme
```

## Mimari

| Parça | Görev |
|-------|-------|
| `external/homr/` | OMR motoru (liebharc/homr) — görsel→MusicXML. **Repoda yok**, ayrı kurulur. |
| `makam_omr_core/src/makam_layer.py` | Makam teorisi (koma → MusicXML mikroton) |
| `makam_omr_core/src/metadata_ocr.py` | Başlık/makam/usûl/beste OCR'ı (rapidocr) |
| `makam_omr_core/src/makam_postprocess.py` | Sahte zaman işaretlerini temizler, makam mikrotonlarını uygular |
| `web/` | Next.js arayüz + verovio ile nota render |

## Kurulum

### 1. OMR motoru (homr) — izole ortam
```bash
git clone https://github.com/liebharc/homr.git makam_omr_core/external/homr
cd makam_omr_core/external/homr
pip install uv
uv venv --python 3.11
uv pip install --python .venv -e .
```

### 2. Makam katmanı bağımlılıkları
```bash
cd makam_omr_core
pip install -r requirements.txt   # opencv-python, rapidocr
```

### 3. Web arayüzü
```bash
cd web
npm install
npm run dev        # http://localhost:3000
```

## Kullanım
Web arayüzünden nota görseli yükle → sistem porteleri/notaları tanır, künyeyi OCR ile okur, makamı otomatik tespit edip mikrotonal düzeltmeyi uygular → düzenlenebilir MusicXML üretir.

## Durum (dürüst)
- **Dizgi + tablodaki makam** (Uşşak/Muhâyyer/Beyati/Hüseyni/Rast): ~%65 doğruluk
- **Künye çıkarımı** (~700px+ çözünürlükte): ~%95
- **El yazması / Hamparsum**: düşük–sıfır (porte-tabanlı OMR sınırı)
- Açık işler: iç ritim matematiği, tekrar/dolap tespiti, güfte-nota hizalama, makam/mikroton tablolarını genişletme

## Notlar
`makam.md` — özgün OMR çekirdek tasarımı. `testörnekhatalar.md` — örnek hata analizi.
