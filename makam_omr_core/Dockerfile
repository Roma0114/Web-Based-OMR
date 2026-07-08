FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y \
    libgl1 \
    libglib2.0-0 \
    git \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# homr OMR motoru artık repoda (external/homr kaynağı vendored). Yerelden kurulur.
# .git olmadığından poetry-dynamic-versioning'i BYPASS ile atlıyoruz (git aramaz).
# Yerelde yoksa (yedek) GitHub'dan klonlanır.
RUN if [ -d "external/homr" ]; then \
        POETRY_DYNAMIC_VERSIONING_BYPASS=0.0.0 pip install --no-cache-dir ./external/homr; \
    else \
        git clone --depth 1 https://github.com/liebharc/homr.git /tmp/homr && \
        pip install --no-cache-dir /tmp/homr && \
        rm -rf /tmp/homr; \
    fi

# Not: homr, ONNX model dosyalarını (~700MB+) ilk istekte indirir. Kalıcı
# olması için /root/.cache veya paket checkpoints dizinini volume'a bağlayın.

CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000"]
