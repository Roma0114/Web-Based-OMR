# MakamConvert - İzole OMR Çekirdek Yapısı

Bu doküman, MakamConvert projesinin yalnızca bilgisayarlı görü (Computer Vision) ve nesne tespiti (Object Detection) aşamalarını içeren izole çalışma ortamını tanımlar.

## 1. Dizin Yapısı

Web veya API klasörleri yok. Sadece görüntü işleme ve model çalıştırma üzerine kurulu yalın bir Python yapısı.

\`\`\`text
makam_omr_core/
├── data/
│   ├── raw/                 # Ham, taranmış nota görselleri (TIF, JPG)
│   └── processed/           # OpenCV ile temizlenmiş siyah-beyaz görseller
├── src/
│   ├── __init__.py
│   ├── preprocessor.py      # OpenCV ile gürültü temizleme ve binarizasyon
│   ├── detector.py          # YOLO modeli ile sembol tespiti
│   └── pipeline.py          # Görseli alıp, temizleyip, modele sokan ana akış
├── models/
│   └── yolov8_base.pt       # YOLO'nun önceden eğitilmiş veya kendi eğiteceğimiz ağırlık dosyası
├── requirements.txt         # Sadece opencv-python, ultralytics ve numpy
└── run_test.py              # Sistemi tetikleyeceğimiz ana betik
\`\`\`

## 2. Adım Adım Kod Mimarisi

### Adım 2.1: Görüntü Ön İşleme (src/preprocessor.py)
Amacımız kâğıt lekelerini yok edip, sistemi sadece siyah pikseller (notalar/çizgiler) ve beyaz pikseller (arka plan) bırakacak şekilde hazırlamak.

\`\`\`python
import cv2
import numpy as np

class ImagePreprocessor:
    def __init__(self, target_dpi=300):
        self.target_dpi = target_dpi

    def load_image(self, image_path):
        # Görseli doğrudan gri tonlamalı (grayscale) okuyoruz
        img = cv2.imread(image_path, cv2.IMREAD_GRAYSCALE)
        if img is None:
            raise FileNotFoundError(f"Görsel bulunamadı: {image_path}")
        return img

    def binarize(self, img):
        # Adaptive thresholding ile bölgesel gölgeleri ve lekeleri yoksayıyoruz
        binary_img = cv2.adaptiveThreshold(
            img, 255,
            cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv2.THRESH_BINARY_INV, # Siyah arkaplan üzerine beyaz notalar (modeller daha iyi anlar)
            blockSize=31,
            C=15
        )
        return binary_img

    def process(self, image_path, output_path):
        img = self.load_image(image_path)
        clean_img = self.binarize(img)
        cv2.imwrite(output_path, clean_img)
        return clean_img
\`\`\`

### Adım 2.2: Nesne Tespiti (src/detector.py)
YOLO (Ultralytics) kullanarak temizlenmiş görsel üzerindeki sembolleri (ve ileride mikrotonal işaretleri) koordinatlarıyla tespit ediyoruz.

\`\`\`python
from ultralytics import YOLO

class NotationDetector:
    def __init__(self, model_path='models/yolov8_base.pt'):
        # Modeli belleğe yüklüyoruz
        self.model = YOLO(model_path)

    def detect_symbols(self, image_path):
        # Görseli modele sokup tahminleri (predictions) alıyoruz
        results = self.model.predict(source=image_path, conf=0.25)
        
        detected_symbols = []
        for result in results:
            boxes = result.boxes
            for box in boxes:
                x1, y1, x2, y2 = box.xyxy[0].tolist() # Bounding box koordinatları
                confidence = float(box.conf[0])       # Güven skoru
                class_id = int(box.cls[0])            # Sınıf ID'si
                class_name = self.model.names[class_id]
                
                detected_symbols.append({
                    "class": class_name,
                    "confidence": confidence,
                    "bbox": [x1, y1, x2, y2]
                })
                
        return detected_symbols
\`\`\`

### Adım 2.3: Ana Akış (src/pipeline.py)
Ön işleme ve tespiti birleştirip testleri koşturduğumuz yer.

\`\`\`python
import os
from src.preprocessor import ImagePreprocessor
from src.detector import NotationDetector

def run_omr_test(input_path, output_dir):
    os.makedirs(output_dir, exist_ok=True)
    base_name = os.path.basename(input_path)
    processed_path = os.path.join(output_dir, f"clean_{base_name}")

    print(f"1. Ön işleme başlatılıyor: {input_path}")
    preprocessor = ImagePreprocessor()
    preprocessor.process(input_path, processed_path)

    print(f"2. YOLO Tespiti başlatılıyor: {processed_path}")
    # Not: Başlangıçta genel bir YOLO ağırlığı kullanılabilir, 
    # asıl başarı kendi veri setimizi etiketleyip modeli eğittiğimizde gelecek.
    detector = NotationDetector()
    symbols = detector.detect_symbols(processed_path)

    print(f"3. Tespit Edilen Sembol Sayısı: {len(symbols)}")
    for sym in symbols[:5]: # İlk 5'ini yazdır
        print(f"- {sym['class']} (Güven: {sym['confidence']:.2f}) -> Kutu: {sym['bbox']}")
    
    return symbols
\`\`\`