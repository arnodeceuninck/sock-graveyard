FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    postgresql-client \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements and install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt

# Bake the models in, so that a new container doesn't have to download them on its first upload
ENV TORCH_HOME=/opt/models/torch U2NET_HOME=/opt/models/u2net NUMBA_CACHE_DIR=/tmp/numba
RUN python -c "from torchvision.models import efficientnet_b0, EfficientNet_B0_Weights as W; efficientnet_b0(weights=W.IMAGENET1K_V1)" \
    && python -c "from rembg import new_session; new_session('u2net')" \
    && chmod -R a+rX /opt/models

# Copy application code
COPY . .

RUN useradd --system --uid 10001 --no-create-home app \
    && mkdir -p /app/uploads \
    && chmod +x /app/entrypoint.sh

# Expose port
EXPOSE 8000

# Starts as root to hand the uploads volume to "app", then runs everything as "app"
ENTRYPOINT ["/app/entrypoint.sh"]
