# Shelf in one image: the app for the phones, the server, and the command line.
# It takes from both halves of the repository, so build it from the top:
#   docker build -f backend/Dockerfile .

FROM node:24-slim AS app
WORKDIR /shelf/app
COPY app/package.json app/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY app ./
RUN npx vite build

FROM python:3.13-slim AS server
RUN pip install --no-cache-dir --root-user-action=ignore uv==0.11.32
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /shelf/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --no-install-project
COPY backend ./
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev \
    && python -m compileall -q src migrations

FROM python:3.13-slim AS shelf
RUN useradd --uid 1000 --create-home shelf && install -d -o shelf -g shelf /pictures
WORKDIR /shelf/backend
COPY --from=server /shelf/backend ./
COPY --from=app /shelf/app/dist ../app/dist
ENV PATH="/shelf/backend/.venv/bin:$PATH" PYTHONUNBUFFERED=1 SHELF_STORAGE_DIR=/pictures
USER shelf
EXPOSE 8000
HEALTHCHECK --interval=60s --timeout=5s --start-period=5m --start-interval=2s \
    CMD ["python", "-c", "import urllib.request as web; web.urlopen('http://127.0.0.1:8000/health', timeout=4)"]
# COLUMNS gives the lines in the log some room.
CMD ["sh", "-c", "alembic upgrade head && COLUMNS=160 exec uvicorn --factory shelf.api.app:create_app --host 0.0.0.0 --port 8000"]

# For whoever wants the librarians' own voices as well (docs/SERVER.md): exactly this model, inside
# the image, so that the container needs no network. It is only fetched when this part is built.
FROM python:3.13-slim AS voice-model
ADD --checksum=sha256:f4da7c7bd465f7b91e89191487fe90504396a51d6f0bcf94d0787633e2657293 \
    https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-pocket-tts-int8-2026-01-26.tar.bz2 /tmp/model.tar.bz2
RUN python -m tarfile --filter data -e /tmp/model.tar.bz2 /tmp \
    && mv /tmp/sherpa-onnx-pocket-tts-int8-2026-01-26 /voice-model && rm -r /voice-model/test_wavs

FROM shelf AS voice
COPY --from=voice-model /voice-model /voice-model
ENV SHELF_VOICE_MODEL_DIR=/voice-model SHELF_VOICE_CLIPS_DIR=/voices
CMD ["shelf", "voices", "--host", "0.0.0.0", "--port", "8000"]

# The app, which is what you get without --target.
FROM shelf
