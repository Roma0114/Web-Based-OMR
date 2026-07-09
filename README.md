# Web-Based-OMR

Türk müziği notalarının fotoğrafını veya taramasını **dijital MusicXML**'e çeviren web tabanlı OMR (Optical Music Recognition) sistemi.

Batı-porte tanımayı hazır bir OMR motoruyla yapar; üzerine **makam katmanı** ekler — mikrotonal arızalar, künye OCR, ritim ve donanım düzeltmesi.

```
Görsel → [homr: OMR motoru] → [makam katmanı] → MusicXML
         Batı iskeleti         mikroton + künye + düzeltme
```

## Özellikler

- Web arayüzünden nota görseli yükleme
- Otomatik porte, nota ve sembol tanıma (homr)
- Künye OCR: başlık, makam, usûl, beste, güfte
- Makam mikroton düzeltmesi (Uşşak, Beyâtî, Hüseynî, Muhâyyer, Rast)
- Verovio ile tarayıcıda nota önizleme
- MusicXML indirme ve düzenleme

## Mimari

| Parça | Görev |
|-------|-------|
| `makam_omr_core/external/homr/` | OMR motoru ([liebharc/homr](https://github.com/liebharc/homr)) — görsel → MusicXML |
| `makam_omr_core/src/makam_layer.py` | Makam teorisi (koma → MusicXML mikroton) |
| `makam_omr_core/src/metadata_ocr.py` | Başlık / makam / usûl / beste OCR (rapidocr) |
| `makam_omr_core/src/makam_postprocess.py` | Sahte zaman işaretlerini temizler, makam mikrotonlarını uygular |
| `makam_omr_core/api.py` | FastAPI mikroservis (`/digitize`) |
| `web/` | Next.js arayüz + Verovio ile nota render |

## Hızlı Başlangıç (Docker)

En kolay kurulum yolu:

```bash
git clone https://github.com/Roma0114/Web-Based-OMR.git
cd Web-Based-OMR
docker compose up --build
```

- Web arayüzü: [http://localhost:3000](http://localhost:3000)
- OMR API: [http://localhost:8000](http://localhost:8000)

> **Not:** homr, ONNX model dosyalarını (~700 MB+) ilk istekte indirir. Üretim ortamında model önbelleğini kalıcı bir volume'a bağlamanız önerilir.

## Yerel Geliştirme

### 1. OMR çekirdeği

```bash
cd makam_omr_core
pip install -r requirements.txt
pip install ./external/homr
uvicorn api:app --reload --port 8000
```

### 2. Web arayüzü

```bash
cd web
npm install
npm run dev
```

Tarayıcıda [http://localhost:3000](http://localhost:3000) adresini açın.

Ortam değişkeni (isteğe bağlı):

```bash
OMR_API_URL=http://localhost:8000
```

## Kullanım

1. Nota görselini (JPG/PNG) web arayüzüne yükleyin.
2. İsteğe bağlı olarak makam ve usûl seçin.
3. Sistem porteleri ve notaları tanır, künyeyi OCR ile okur.
4. Makam mikrotonal düzeltmesi uygulanır.
5. Sonuç MusicXML olarak önizlenir ve indirilebilir.

## Doğruluk Durumu

| Alan | Tahmini doğruluk |
|------|------------------|
| Dizgi + tablodaki makam (Uşşak, Muhâyyer, Beyâtî, Hüseynî, Rast) | ~%65 |
| Künye çıkarımı (700px+ çözünürlük) | ~%95 |
| El yazması / Hamparsum | düşük–sıfır (porte-tabanlı OMR sınırı) |

Açık işler: iç ritim matematiği, tekrar/dolap tespiti, güfte-nota hizalama, makam/mikroton tablolarını genişletme.

## Teknolojiler

- **OMR:** [homr](https://github.com/liebharc/homr)
- **Backend:** FastAPI, OpenCV, RapidOCR
- **Frontend:** Next.js, Verovio
- **Dağıtım:** Docker, Docker Compose

## Lisans

homr bileşeni kendi lisansına tabidir (`makam_omr_core/external/homr/LICENSE`). Proje kodu açık kaynak olarak paylaşılmaktadır.

## Katkı

Issue ve pull request'ler memnuniyetle karşılanır. Büyük değişiklikler için önce bir issue açarak neyi değiştirmek istediğinizi tartışın.
