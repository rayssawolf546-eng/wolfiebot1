FROM mcr.microsoft.com/playwright:v1.52.0-noble

RUN apt-get update && apt-get install -y ffmpeg webp curl python3-pip && rm -rf /var/lib/apt/lists/*

COPY --from=denoland/deno:bin /deno /usr/local/bin/deno

RUN pip3 install --break-system-packages -U "yt-dlp[default,curl-cffi]" && yt-dlp --update-to nightly@latest || true

ARG CACHEBUST=1
RUN echo "Cache bust: $CACHEBUST"

WORKDIR /app
COPY package*.json ./
RUN npm install
RUN npm install @boruto_vk7/stickengine@4.2.4
COPY . .
EXPOSE 7860
ENV PORT=7860
CMD ["node", "index.js"]
