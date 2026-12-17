const fs = require('fs');
const path = require('path');
const yts = require('yt-search');
const { exec, execSync } = require('child_process');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');

const FFMPEG_BIN = fs.existsSync(path.join(__dirname, 'ffmpeg.exe')) ? `"${path.join(__dirname, 'ffmpeg.exe')}"` : 'ffmpeg';
const FFPROBE_BIN = fs.existsSync(path.join(__dirname, 'ffprobe.exe')) ? `"${path.join(__dirname, 'ffprobe.exe')}"` : 'ffprobe';

// 🔑 Prioriza o binário Linux (yt-dlp sem extensão). Só usa o .exe se o Linux não existir.
const YTDLP_BIN = fs.existsSync(path.join(__dirname, 'yt-dlp'))
    ? `"${path.join(__dirname, 'yt-dlp')}"`
    : (fs.existsSync(path.join(__dirname, 'yt-dlp.exe')) ? `"${path.join(__dirname, 'yt-dlp.exe')}"` : 'yt-dlp');

// 🔑 Cookies do YouTube (via variável de ambiente YT_COOKIES)
const COOKIES_PATH = path.join(__dirname, 'cookies.txt');
const YT_COOKIES = process.env.YT_COOKIES || '';
if (YT_COOKIES) {
    try { fs.writeFileSync(COOKIES_PATH, YT_COOKIES); } catch {}
}

const UPLOAD_TIMEOUT = 120000;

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
            responder('❌ Não encontrei a música ou a busca passou de 1 minuto.');
        }
    }, 60000);

    try {
        const busca = await yts(texto);
        const video = busca.videos.shift();
        if (!video) {
            if (!finalizou) { finalizou = true; clearTimeout(timerLimite); return responder('❌ Música não encontrada.'); }
            return;
        }

        const cookiesArg = fs.existsSync(COOKIES_PATH) ? `--cookies "${COOKIES_PATH}"` : '';
        const cmd = `${YTDLP_BIN} ${cookiesArg} --no-playlist --ffmpeg-location "${__dirname}" -x --audio-format mp3 --audio-quality 5 -o "${baseArq}.%(ext)s" "${video.url}"`;

        exec(cmd, { timeout: 55000 }, async (err, stdout, stderr) => {
            if (finalizou) { if (fs.existsSync(arqFinal)) fs.unlinkSync(arqFinal); return; }
            finalizou = true; clearTimeout(timerLimite);

            if (err || !fs.existsSync(arqFinal)) {
                console.log('Erro yt-dlp:', stderr || err?.message);
                return responder('❌ Não foi possível baixar essa música agora. Tente outro nome ou link.');
            }

            try {
                await sock.sendMessage(from, { audio: fs.readFileSync(arqFinal), mimetype: 'audio/mpeg', ptt: false }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            } catch (e) {
                console.log('[play] upload como áudio falhou:', e.message);
                try {
                    await sock.sendMessage(from, { document: fs.readFileSync(arqFinal), mimetype: 'audio/mpeg', fileName: path.basename(arqFinal) }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
                } catch (e2) {
                    console.log('[play] fallback documento falhou:', e2.message);
                    await responder('❌ Falha ao enviar o áudio. Tente novamente.');
                }
            } finally { if (fs.existsSync(arqFinal)) fs.unlinkSync(arqFinal); }
        });
    } catch {
        if (!finalizou) { finalizou = true; clearTimeout(timerLimite); await responder('❌ Erro ao procurar música.'); }
    }
}

async function processarVideoParaFigurinha(sock, from, msg, inputPath, responder) {
    let videoCortado = null;
    try {
        try {
            const temAudio = execSync(`${FFPROBE_BIN} -v error -select_streams a -show_entries stream=codec_type -of csv=p=0 "${inputPath}"`, { timeout: 15000 }).toString().trim();
            if (!temAudio.includes('audio')) return responder('❌ Esse vídeo não tem áudio. Envie um vídeo COM som.');
        } catch (e) {
            return responder('❌ Não consegui analisar o vídeo.');
        }

        await responder('🎬🔊 Criando figurinha com som...');

        videoCortado = path.join(__dirname, 'corte_' + Date.now() + '.mp4');
        execSync(`${FFMPEG_BIN} -y -i "${inputPath}" -t 6 -c copy "${videoCortado}"`, { timeout: 30000 });

        const { sendSoundSticker } = await import('wa-sound-sticker');
        await sendSoundSticker(sock, from, {
            filePath: videoCortado,
            useVideoAudio: true,
            fit: 'cover',
            packName: 'WolfieBot',
            publisher: 'WolfieBot',
            emojis: ['🔊']
        });

    } catch (err) {
        console.error('ERRO FIGURINHA SOM:', err);
        await responder('❌ Falha: ' + (err.message || err));
    } finally {
        if (videoCortado && fs.existsSync(videoCortado)) { try { fs.unlinkSync(videoCortado); } catch {} }
        if (inputPath && fs.existsSync(inputPath)) { try { fs.unlinkSync(inputPath); } catch {} }
    }
}

async function executarSticker(sock, from, msg, texto, responder) {
    const quoted = msg.message.extendedTextMessage?.contextInfo?.quotedMessage;
    const targetMsg = quoted ? { message: quoted } : msg;
    const isImage = targetMsg.message?.imageMessage;
    const isVideo = targetMsg.message?.videoMessage;

    const matchLink = texto.match(/(https?:\/\/[^\s]+)/);
    if (matchLink && !isImage && !isVideo) {
        const url = matchLink.shift();
        await responder('⏳ Baixando mídia do link...');
        const videoBaixado = path.join(__dirname, 'link_' + Date.now() + '.mp4');
        const cookiesArg = fs.existsSync(COOKIES_PATH) ? `--cookies "${COOKIES_PATH}"` : '';
        const cmdDownload = `${YTDLP_BIN} ${cookiesArg} --ffmpeg-location "${__dirname}" -f "mp4/best" --max-filesize 25M -o "${videoBaixado}" "${url}"`;
        exec(cmdDownload, { timeout: 50000 }, async (err, stdout, stderr) => {
            if (err || !fs.existsSync(videoBaixado)) {
                console.log('Erro download link:', stderr || err?.message);
                return responder('❌ Não consegui baixar desse link.');
            }
            await processarVideoParaFigurinha(sock, from, msg, videoBaixado, responder);
        });
        return;
    }

    if (!isImage && !isVideo) return responder('❌ Envie ou responda uma foto/vídeo, ou mande */s [link]*!');

    await responder('⏳ Criando figurinha...');
    try {
        const buffer = await downloadMediaMessage(targetMsg, 'buffer', {});
        if (isImage) {
            const inp = path.join(__dirname, 'img_' + Date.now() + '.jpg');
            const out = path.join(__dirname, 'stk_' + Date.now() + '.webp');
            fs.writeFileSync(inp, buffer);
            const cmdImg = `${FFMPEG_BIN} -y -i "${inp}" -vf "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000" "${out}"`;
            exec(cmdImg, async (err) => {
                if (fs.existsSync(inp)) fs.unlinkSync(inp);
                if (err || !fs.existsSync(out)) return responder('❌ Erro ao criar figurinha da foto.');
                try {
                    await sock.sendMessage(from, { sticker: fs.readFileSync(out) }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
                } catch (e) {
                    console.log('[sticker] upload falhou:', e.message);
                    await responder('❌ Falha ao enviar a figurinha.');
                } finally { if (fs.existsSync(out)) fs.unlinkSync(out); }
            });
        } else if (isVideo) {
            const inpVid = path.join(__dirname, 'vid_' + Date.now() + '.mp4');
            fs.writeFileSync(inpVid, buffer);
            await processarVideoParaFigurinha(sock, from, msg, inpVid, responder);
        }
    } catch { await responder('❌ Erro ao baixar a mídia do WhatsApp.'); }
}

module.exports = { executarPlay, executarSticker };