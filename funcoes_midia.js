// ========== Bloco 1: Importações e correções de compatibilidade ==========
const StickEngineMod = require('@boruto_vk7/stickengine');
const StickEngine = StickEngineMod.default || StickEngineMod;
const fs = require('fs');
const path = require('path');
const yts = require('yt-search');
const { exec, execSync } = require('child_process');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const sharp = require('sharp');

// ✅ Correção: color-name-list não deve ser importado com require
// Se precisar usar color-name-list, use import dinâmico no local de uso:
// const { colornames } = await import('color-name-list');
// E garanta que Node >= 22.14.0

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

// ✅ Correção: usar exec assíncrono em vez de execSync, evitar bloqueio do Event Loop
function execAsync(cmd, options = {}) {
    return new Promise((resolve, reject) => {
        exec(cmd, { timeout: 30000, ...options }, (err, stdout, stderr) => {
            if (err) reject({ err, stdout, stderr });
            else resolve({ stdout, stderr });
        });
    });
}
// ========== Bloco 2: Resolução de links e download de vídeo ==========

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

    const url = matchLink[1]; // ✅ Correção: usar índice [1], não shift()
    const videoBaixado = path.join(__dirname, 'vid_in_' + Date.now() + '.mp4');

    // 1. rahad-all-downloader-v2
    const urlDireta = await resolverLinkComRahad(url);
    if (urlDireta) {
        try {
            const resp = await fetch(urlDireta, {
                headers: { 'User-Agent': 'Mozilla/5.0' },
                signal: AbortSignal.timeout(30000) // ✅ timeout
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
// ========== Bloco 3: play e processamento de figurinha ==========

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
        const video = busca.videos?.[0]; // ✅ Correção: não usar shift()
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

        // ✅ Correção: usar execAsync em vez de execSync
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

        let ss = 0;
        if (posicao === 'meio' && duracaoTotal > 0) {
            ss = Math.max(0, Math.floor(duracaoTotal / 2) - Math.floor(duracao / 2));
        } else if (posicao === 'fim' && duracaoTotal > 0) {
            ss = Math.max(0, Math.floor(duracaoTotal - duracao));
        }

        videoCortado = path.join(__dirname, 'corte_' + Date.now() + '.mp4');
        await execAsync(
            `${FFMPEG_BIN} -y -ss ${ss} -i "${inputPath}" -t ${duracao} -c copy "${videoCortado}"`,
            { timeout: 30000 }
        );

        if (temAudio) {
            await responder('🎬🔊 Criando figurinha com som...');
            // ✅ Correção: wa-sound-sticker 5.14+ removeu sendSoundSticker
            // Use sendSticker com opção audio
            try {
                const { sendSticker } = await import('wa-sound-sticker');
                await sendSticker(from, videoCortado, {
                    audio: true,
                    packName: 'WolfieBot',
                    publisher: 'WolfieBot'
                });
            } catch (e) {
                console.log('[sticker] sendSticker falhou:', e.message);
                // fallback: enviar como figurinha comum
                const result = await StickEngine.create(fs.readFileSync(videoCortado), { fit: 'cover' });
                await sock.sendMessage(from, { sticker: result.buffer }, { quoted: msg });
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

// ========== Exportações ==========
module.exports = {
    baixarVideoDoLink,
    executarPlay,
    processarVideoParaFigurinha
};
