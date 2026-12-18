FROM mcr.microsoft.com/playwright:v1.52.0-noble

# A imagem já tem Chromium, ffmpeg, Python 3.12 e xvfb pré-instalados [citation:8][citation:13]
# Só precisa instalar o que falta: webp, curl, pip e Deno pro yt-dlp
RUN apt-get update && apt-get install -y --no-install-recommends \
    webp curl python3-pip \
    && rm -rf /var/lib/apt/lists/*

COPY --from=denoland/deno:bin /deno /usr/local/bin/deno

# yt-dlp com extra [default] já puxa o yt-dlp-ejs (desafios do YouTube) [citation:1][citation:11]
RUN pip3 install --break-system-packages -U "yt-dlp[default,curl-cffi]" \
    && yt-dlp --update-to nightly@latest || true

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

EXPOSE 7860
ENV PORT=7860

CMD ["node", "index.js"]
