FROM mcr.microsoft.com/playwright:v1.52.0-noble

RUN apt-get update && apt-get install -y --no-install-recommends \
    webp curl python3-pip \
    && rm -rf /var/lib/apt/lists/*

COPY --from=denoland/deno:bin /deno /usr/local/bin/deno

RUN pip3 install --break-system-packages -U "yt-dlp[default,curl-cffi]" \
    && yt-dlp --update-to nightly@latest || true

WORKDIR /app
COPY package*.json ./

# 🔑 Instala tudo + força imgsearch-api com verificação
RUN npm install --no-audit --no-fund \
    && npm install imgsearch-api --no-audit --no-fund \
    && node -e "require('imgsearch-api'); console.log('✅ imgsearch-api OK')"

# 🔑 Força stickengine com verificação
RUN npm install @boruto_vk7/stickengine@4.2.4 --no-audit --no-fund \
    && node -e "require('@boruto_vk7/stickengine'); console.log('✅ stickengine OK')"

COPY . .

EXPOSE 7860
ENV PORT=7860

CMD ["node", "index.js"]
