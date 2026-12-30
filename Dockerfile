FROM mcr.microsoft.com/playwright:v1.52.0-noble

RUN apt-get update && apt-get install -y ffmpeg webp curl python3-pip chromium && rm -rf /var/lib/apt/lists/*

COPY --from=denoland/deno:bin /deno /usr/local/bin/deno

RUN pip3 install --break-system-packages -U "yt-dlp[default,curl-cffi]" && yt-dlp --update-to nightly@latest || true

ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

ARG CACHEBUST=1
RUN echo "Cache bust: $CACHEBUST"

WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
EXPOSE 7860
ENV PORT=7860
CMD ["node", "index.js"]
