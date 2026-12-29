FROM mcr.microsoft.com/playwright:v1.52.0-noble

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg webp curl python3-pip \
    && rm -rf /var/lib/apt/lists/*

COPY --from=denoland/deno:bin /deno /usr/local/bin/deno

RUN pip3 install --break-system-packages -U "yt-dlp[default,curl-cffi]" \
    && yt-dlp --update-to nightly@latest || true

WORKDIR /app
COPY package*.json ./

# 🔑 Instala tudo do package.json ignorando conflitos de peer dependencies
RUN npm install --legacy-peer-deps --no-audit --no-fund

# 🔑 Força @coflyn/scrapr com verificação
RUN npm install @coflyn/scrapr --legacy-peer-deps --no-audit --no-fund \
    && node -e "require('@coflyn/scrapr'); console.log('✅ @coflyn/scrapr OK')"

# 🔑 Força silent-akinator-pro com verificação
RUN npm install silent-akinator-pro@4.0.3 --legacy-peer-deps --no-audit --no-fund \
    && node -e "require('silent-akinator-pro'); console.log('✅ silent-akinator-pro OK')"

# 🔑 Força imgsearch-api com verificação
RUN npm install imgsearch-api --legacy-peer-deps --no-audit --no-fund \
    && node -e "require('imgsearch-api'); console.log('✅ imgsearch-api OK')"

# 🔑 Força stickengine com verificação
RUN npm install @boruto_vk7/stickengine@4.2.4 --legacy-peer-deps --no-audit --no-fund \
    && node -e "require('@boruto_vk7/stickengine'); console.log('✅ stickengine OK')"

# 🔑 Força akinator-client com verificação
RUN npm install akinator-client --legacy-peer-deps --no-audit --no-fund \
    && node -e "require('akinator-client'); console.log('✅ akinator-client OK')"

# 🔑 Instala color-name-list e verifica a API oficial (importação nomeada)
RUN npm install color-name-list@14.86.0 --legacy-peer-deps --no-audit --no-fund \
    && node -e "const colornames = require('color-name-list'); console.log('✅ color-name-list OK:', colornames.length, 'cores')"

COPY . .

EXPOSE 7860
ENV PORT=7860

CMD ["node", "index.js"]
