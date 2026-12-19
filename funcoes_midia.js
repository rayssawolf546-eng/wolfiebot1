// ========== funcoes_midia.js (COMPLETO E CORRIGIDO) ==========

const StickEngineMod = require('@boruto_vk7/stickengine');
const StickEngine = StickEngineMod.default || StickEngineMod;
const fs = require('fs');
const path = require('path');
const yts = require('yt-search');
const { exec } = require('child_process');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const sharp = require('sharp');

const FFMPEG_BIN = fs.existsSync(path.join(__dirname, 'ffmpeg.exe'))
    ? `"${path.join(__dirname, 'ffmpeg.exe')}"`
    : 'ffmpeg';

const FFPROBE_BIN = fs.existsSync(path.join(__dirname, 'ffprobe.exe'))
    ? `"${path.join(__dirname, 'ffprobe.exe')}"`
    : 'ffprobe';

const YTDLP_BIN = fs.existsSync(path.join(__dirname, 'yt-dlp'))
    ? `"${path.join(__dirname, 'yt-dlp')}"`
    : (fs.existsSync(path.join(__dirname, 'yt-dlp.exe'))
        ? `"${path.join(__dirname, 'yt-dlp.exe')}"`
        : 'yt-dlp');

const COOKIES_PATH = path.join(__dirname, 'cookies.txt');
const YT_COOKIES = process.env.YT_COOKIES || '';
if (YT_COOKIES) {
    try { fs.writeFileSync(COOKIES_PATH, YT_COOKIES); } catch {}
}

const UPLOAD_TIMEOUT = 120000;

// ✅ exec assíncrono (evita bloquear o Event Loop)
function execAsync(cmd, options = {}) {
    return new Promise((resolve, reject) => {
        exec(cmd, { timeout: 30000, ...options }, (err, stdout, stderr) => {
            if (err) reject({ err, stdout, stderr });
            else resolve({ stdout, stderr });
        });
    });
}

// ========== Resolução de links e download de vídeo ==========

async function resolverLinkComRahad(url) {
    try {
        const { alldl } = require('rahad-all-downloader-v2');
        console.log('[rahad] resolvendo:', url);
        const result = await alldl(url);
        const videoUrl = result?.data?.videoUrl || result?.url;
        if (!videoUrl) {
            console.log('[rahad] sem vídeo:', JSON.stringify(result).slice(0, 300));
            return null;
        }
        console.log('[rahad] OK:', videoUrl);
        return videoUrl;
    } catch (e) {
        console.log('[rahad] erro:', e.message);
        return null;
    }
}

async function baixarVideoDoLink(texto, responder) {
    const matchLink = texto.match(/(https?:\/\/[^\s]+)/);
    if (!matchLink) return { erro: '❌ Nenhum link encontrado.' };

    const url = matchLink[1];
    const videoBaixado = path.join(__dirname, 'vid_in_' + Date.now() + '.mp4');

    // 1. rahad-all-downloader-v2
    const urlDireta = await resolverLinkComRahad(url);
    if (urlDireta) {
        try {
            const resp = await fetch(urlDireta, {
                headers: { 'User-Agent': 'Mozilla/5.0' },
                signal: AbortSignal.timeout(30000)
            });
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            const buffer = Buffer.from(await resp.arrayBuffer());
            if (buffer.length < 1024) throw new Error('arquivo muito pequeno');
            fs.writeFileSync(videoBaixado, buffer);
            console.log('[vid] baixado via rahad:', buffer.length, 'bytes');
            return { ok: true, path: videoBaixado };
        } catch (e) {
            console.log('[vid] download direto falhou:', e.message);
        }
    }

    // 2. Fallback yt-dlp
    console.log('[vid] fallback yt-dlp para:', url);
    const cookiesArg = fs.existsSync(COOKIES_PATH) ? `--cookies "${COOKIES_PATH}"` : '';
    const cmdDownload = `${YTDLP_BIN} ${cookiesArg} --ffmpeg-location "${__dirname}" -f "mp4/best" --max-filesize 25M -o "${videoBaixado}" "${url}"`;

    try {
        await execAsync(cmdDownload, { timeout: 50000 });
    } catch (e) {
        console.log('[vid] erro yt-dlp:', e.stderr || e.err?.message);
        return { erro: '❌ Não consegui baixar esse link.' };
    }

    if (!fs.existsSync(videoBaixado) || fs.statSync(videoBaixado).size < 1024) {
        if (fs.existsSync(videoBaixado)) fs.unlinkSync(videoBaixado);
        return { erro: '❌ Não consegui baixar esse link.' };
    }
    return { ok: true, path: videoBaixado };
}

// ========== Play (música) ==========

async function executarPlay(sock, from, msg, texto, responder) {
    if (!texto) return responder('❌ Digite o nome da música! Ex: */play Linkin Park Numb*');
    await responder('🔎 Procurando...');

    let finalizou = false;
    const baseArq = path.join(__dirname, 'play_' + Date.now());
    const arqFinal = baseArq + '.mp3';

    const timerLimite = setTimeout(() => {
        if (!finalizou) {
            finalizou = true;
            if (fs.existsSync(arqFinal)) fs.unlinkSync(arqFinal);
            responder('❌ Não encontrei a música ou a busca passou de 3 minutos.');
        }
    }, 180000);

    try {
        const busca = await yts(texto);
        const video = busca.videos?.[0];
        if (!video) {
            if (!finalizou) { finalizou = true; clearTimeout(timerLimite); return responder('❌ Música não encontrada.'); }
            return;
        }

        const cookiesArg = fs.existsSync(COOKIES_PATH) ? `--cookies "${COOKIES_PATH}"` : '';
        const cmd = `${YTDLP_BIN} ${cookiesArg} --ffmpeg-location /usr/bin/ffmpeg --no-playlist --socket-timeout 30 -x --audio-format mp3 --audio-quality 5 -o "${baseArq}.%(ext)s" "${video.url}"`;

        exec(cmd, { timeout: 170000 }, async (err, stdout, stderr) => {
            if (finalizou) { if (fs.existsSync(arqFinal)) fs.unlinkSync(arqFinal); return; }
            finalizou = true; clearTimeout(timerLimite);

            if (err || !fs.existsSync(arqFinal) || fs.statSync(arqFinal).size < 1024) {
                console.log('Erro yt-dlp:', stderr || err?.message);
                if (fs.existsSync(arqFinal)) fs.unlinkSync(arqFinal);
                return responder('❌ Não foi possível baixar essa música agora. Tente outro nome ou link.');
            }

            try {
                await sock.sendMessage(from, {
                    audio: fs.readFileSync(arqFinal),
                    mimetype: 'audio/mpeg',
                    ptt: false
                }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            } catch (e) {
                console.log('[play] upload como áudio falhou:', e.message);
                try {
                    await sock.sendMessage(from, {
                        document: fs.readFileSync(arqFinal),
                        mimetype: 'audio/mpeg',
                        fileName: path.basename(arqFinal)
                    }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
                } catch (e2) {
                    console.log('[play] fallback documento falhou:', e2.message);
                    await responder('❌ Falha ao enviar o áudio. Tente novamente.');
                }
            } finally {
                if (fs.existsSync(arqFinal)) fs.unlinkSync(arqFinal);
            }
        });
    } catch (e) {
        if (!finalizou) {
            finalizou = true;
            clearTimeout(timerLimite);
            await responder('❌ Erro ao procurar música.');
        }
    }
}

// ========== Figurinha de vídeo (COM SOM) ==========

async function processarVideoParaFigurinha(sock, from, msg, inputPath, responder, posicao = null, duracao = 10) {
    let videoCortado = null;
    try {
        const isGif = inputPath.toLowerCase().endsWith('.gif');
        if (isGif) {
            await responder('🎬 Criando figurinha...');
            try {
                const gifBuffer = fs.readFileSync(inputPath);
                const result = await StickEngine.create(gifBuffer, { fit: 'cover', cropBorders: false });
                await sock.sendMessage(from, { sticker: result.buffer }, { quoted: msg });
            } catch (e) {
                console.log('[sticker] erro stickengine gif:', e.message);
                await responder('❌ Falha ao criar figurinha.');
            }
            return;
        }

        // Verifica se tem áudio
        let temAudio = false;
        try {
            const { stdout } = await execAsync(
                `${FFPROBE_BIN} -v error -select_streams a -show_entries stream=codec_type -of csv=p=0 "${inputPath}"`,
                { timeout: 15000 }
            );
            temAudio = stdout.toString().trim().includes('audio');
        } catch (e) {
            console.log('[sticker] ffprobe falhou:', e.message);
            temAudio = false;
        }

        // Duração total
        let duracaoTotal = 0;
        try {
            const { stdout } = await execAsync(
                `${FFPROBE_BIN} -v error -show_entries format=duration -of csv=p=0 "${inputPath}"`,
                { timeout: 15000 }
            );
            duracaoTotal = parseFloat(stdout.toString().trim()) || 0;
        } catch (e) {
            console.log('[sticker] ffprobe duração falhou:', e.message);
            duracaoTotal = 0;
        }

        // Posição do corte
        let ss = 0;
        if (posicao === 'meio' && duracaoTotal > 0) {
            ss = Math.max(0, Math.floor(duracaoTotal / 2) - Math.floor(duracao / 2));
        } else if (posicao === 'fim' && duracaoTotal > 0) {
            ss = Math.max(0, Math.floor(duracaoTotal - duracao));
        }

        // Corta o vídeo
        videoCortado = path.join(__dirname, 'corte_' + Date.now() + '.mp4');
        await execAsync(
            `${FFMPEG_BIN} -y -ss ${ss} -i "${inputPath}" -t ${duracao} -c copy "${videoCortado}"`,
            { timeout: 30000 }
        );

        if (temAudio) {
            await responder('🎬🔊 Criando figurinha com som...');
            // ✅ wa-sound-sticker@1.0.1 usa sendSoundSticker (COM SOM)
            try {
                const { sendSoundSticker } = await import('wa-sound-sticker');
                await sendSoundSticker(sock, from, {
                    filePath: videoCortado,
                    useVideoAudio: true,
                    fit: 'cover',
                    packName: 'WolfieBot',
                    publisher: 'WolfieBot',
                });
            } catch (e) {
                console.log('[sticker] sendSoundSticker falhou:', e.message);
                // Fallback: figurinha comum
                try {
                    const result = await StickEngine.create(fs.readFileSync(videoCortado), { fit: 'cover' });
                    await sock.sendMessage(from, { sticker: result.buffer }, { quoted: msg });
                } catch (e2) {
                    console.log('[sticker] fallback figurinha comum falhou:', e2.message);
                    await responder('❌ Falha ao criar figurinha com som.');
                }
            }
        } else {
            await responder('🎬 Criando figurinha...');
            const result = await StickEngine.create(fs.readFileSync(videoCortado), { fit: 'cover' });
            await sock.sendMessage(from, { sticker: result.buffer }, { quoted: msg });
        }
    } catch (e) {
        console.log('[sticker] erro geral:', e.message);
        await responder('❌ Falha ao processar o vídeo.');
    } finally {
        if (videoCortado && fs.existsSync(videoCortado)) {
            try { fs.unlinkSync(videoCortado); } catch {}
        }
    }
}

// ========== Executar Sticker (com posição e duração) ==========

async function executarSticker(sock, from, msg, inputPath, responder, posicao = 'inicio', duracao = 15) {
    // Duração padrão: 15 segundos
    // Duração máxima: 300 segundos (5 minutos)
    const duracaoFinal = Math.min(Math.max(1, parseInt(duracao) || 15), 300);

    console.log('[sticker] posicao:', posicao, '| duracao:', duracaoFinal, 's');

    try {
        // Verifica se é GIF
        const isGif = inputPath.toLowerCase().endsWith('.gif');
        if (isGif) {
            await responder('🎬 Criando figurinha...');
            const gifBuffer = fs.readFileSync(inputPath);
            const result = await StickEngine.create(gifBuffer, {
                fit: 'cover',
                cropBorders: false,
                maxDuration: duracaoFinal
            });
            await sock.sendMessage(from, { sticker: result.buffer }, { quoted: msg });
            return;
        }

        // Para vídeos, calcula startTime baseado na posição
        let startTime = 0;

        if (posicao === 'meio' || posicao === 'fim') {
            try {
                const { stdout } = await execAsync(
                    `${FFPROBE_BIN} -v error -show_entries format=duration -of csv=p=0 "${inputPath}"`,
                    { timeout: 15000 }
                );
                const duracaoTotal = parseFloat(stdout.toString().trim()) || 0;

                if (posicao === 'meio' && duracaoTotal > 0) {
                    startTime = Math.max(0, Math.floor(duracaoTotal / 2) - Math.floor(duracaoFinal / 2));
                } else if (posicao === 'fim' && duracaoTotal > 0) {
                    startTime = Math.max(0, Math.floor(duracaoTotal - duracaoFinal));
                }
            } catch (e) {
                console.log('[sticker] ffprobe falhou, usando inicio:', e.message);
                startTime = 0;
            }
        }

        await responder(`🎬 Criando figurinha (${posicao}, ${duracaoFinal}s)...`);

        // Usa StickEngine com startTime e maxDuration
        const videoBuffer = fs.readFileSync(inputPath);
        const result = await StickEngine.create(videoBuffer, {
            fit: 'cover',
            cropBorders: false,
            startTime: startTime,
            maxDuration: duracaoFinal,
            fps: 15
        });

        await sock.sendMessage(from, { sticker: result.buffer }, { quoted: msg });

    } catch (e) {
        console.log('[sticker] erro geral:', e.message);
        await responder('❌ Falha ao processar o vídeo.');
    }
}

// ========== Figurinha de texto (suporta nomes de cores e hex) ==========

const CORES_NOMEADAS = {
    'preto': '#000000', 'branco': '#ffffff', 'vermelho': '#ff0000',
    'verde': '#00ff00', 'azul': '#0000ff', 'amarelo': '#ffff00',
    'laranja': '#ffa500', 'roxo': '#800080', 'rosa': '#ffc0cb',
    'cinza': '#808080', 'marrom': '#a52a2a', 'ciano': '#00ffff',
    'magenta': '#ff00ff', 'lima': '#00ff00', 'indigo': '#4b0082',
    'violeta': '#ee82ee', 'dourado': '#ffd700', 'prata': '#c0c0c0',
    'bege': '#f5f5dc', 'salmão': '#fa8072', 'coral': '#ff7f50',
    'turquesa': '#40e0d0', 'azul-marinho': '#000080', 'verde-oliva': '#808000',
    'púrpura': '#800080', 'escarlate': '#ff2400', 'lilás': '#c8a2c8',
    'marfim': '#fffff0', 'chocolate': '#d2691e', 'tomate': '#ff6347',
    'mostarda': '#ffdb58', 'menta': '#98ff98', 'lavanda': '#e6e6fa',
    'creme': '#fffdd0', 'areia': '#c2b280', 'carvão': '#36454f',
    'azul-céu': '#87ceeb', 'verde-limão': '#32cd32', 'rosa-choque': '#ff69b4'
};

function resolverCor(corTexto) {
    if (!corTexto) return '#000000';
    const cor = corTexto.trim().toLowerCase();
    // Se for hex (#rrggbb ou #rgb)
    if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(cor)) {
        return cor;
    }
    // Se for nome de cor
    if (CORES_NOMEADAS[cor]) {
        return CORES_NOMEADAS[cor];
    }
    // Tenta usar color-name-list se disponível (fallback)
    try {
        const colornames = require('color-name-list');
        const encontrada = colornames.find(c => 
            c.name.toLowerCase() === cor || 
            c.name.toLowerCase().includes(cor)
        );
        if (encontrada) return encontrada.hex;
    } catch (e) {
        // color-name-list não disponível, ignora
    }
    return '#000000'; // fallback
}

async function criarStickerTexto(textoOriginal) {
    try {
        // Parse: texto!cor!fonte
        const partes = textoOriginal.split('!');
        const texto = partes[0]?.trim();
        const corTexto = partes[1]?.trim() || 'preto';
        const fonte = partes[2]?.trim() || 'sans bold';

        if (!texto) {
            return { erro: 'Texto vazio.' };
        }

        const corHex = resolverCor(corTexto);
        console.log('[ttp] texto:', texto, '| cor:', corHex, '| fonte:', fonte);

        // Gera imagem SVG com o texto
        const svgWidth = 512;
        const svgHeight = 512;
        const fontSize = 48;
        const linhas = texto.split('\n');
        const lineHeight = fontSize * 1.2;
        const startY = (svgHeight - (linhas.length * lineHeight)) / 2 + fontSize;

        // Escapa caracteres especiais do SVG
        const escapar = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

        const linhasSvg = linhas.map((linha, i) => 
            `<text x="50%" y="${startY + i * lineHeight}" text-anchor="middle" 
                   font-family="${escapar(fonte)}" font-size="${fontSize}" 
                   fill="${corHex}" font-weight="bold">${escapar(linha)}</text>`
        ).join('');

        const svg = `<svg width="${svgWidth}" height="${svgHeight}" xmlns="http://www.w3.org/2000/svg">
            <rect width="100%" height="100%" fill="transparent"/>
            ${linhasSvg}
        </svg>`;

        // Converte SVG para WebP usando sharp
        const buffer = await sharp(Buffer.from(svg))
            .webp({ quality: 90 })
            .toBuffer();

        return { buffer };
    } catch (e) {
        console.log('[ttp] erro ao criar sticker:', e.message);
        return { erro: 'Falha ao criar figurinha de texto.' };
    }
}

// ========== Exportações ==========

module.exports = {
    baixarVideoDoLink,
    executarPlay,
    processarVideoParaFigurinha,
    criarStickerTexto,
    executarSticker
};
