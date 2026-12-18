const StickEngineMod = require('@boruto_vk7/stickengine');
const StickEngine = StickEngineMod.default || StickEngineMod;
const fs = require('fs');
const path = require('path');
const yts = require('yt-search');
const { exec, execSync } = require('child_process');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const sharp = require('sharp');
const fetch = globalThis.fetch;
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
const scrapr = require('@coflyn/scrapr');

async function resolverMidia(url) {
    // TikTok
    if (url.includes('tiktok.com') || url.includes('vt.tiktok') || url.includes('vm.tiktok')) {
        return await tentarScrapers(url, [
            scrapr.tiktok.tiktokio,
            scrapr.tiktok.snaptik,
            scrapr.tiktok.ssstik,
            scrapr.tiktok.savetik
        ]);
    }
    // Instagram
    if (url.includes('instagram.com')) {
        return await tentarScrapers(url, [
            scrapr.instagram.snapinsta,  // 🟢 High, mas ~10-15s
            scrapr.instagram.direct,
            scrapr.instagram.snapsave
        ]);
    }
    // Twitter / X
    if (url.includes('twitter.com') || url.includes('x.com')) {
        return await tentarScrapers(url, [
            scrapr.twitter.direct,       // 🟢 High, ~0.3-1s
            scrapr.twitter.tweeload,
            scrapr.twitter.tvd,
            scrapr.twitter.savetwt
        ]);
    }
    // Facebook
    if (url.includes('facebook.com') || url.includes('fb.watch')) {
        return await tentarScrapers(url, [
            scrapr.facebook.snapsave,
            scrapr.facebook.fdown
        ]);
    }
    // YouTube
    if (url.includes('youtube.com') || url.includes('youtu.be')) {
        // scrapr tem youtube.ytmp3 etc., mas yt-dlp é mais confiável para YouTube
        // Pode priorizar yt-dlp, ou tentar scrapr primeiro
        return null; // deixar para o yt-dlp
    }
    // Spotify
    if (url.includes('spotify.com')) {
        return await tentarScrapers(url, [scrapr.spotify.spotisaver]);
    }
    // SoundCloud
    if (url.includes('soundcloud.com')) {
        return await tentarScrapers(url, [scrapr.soundcloud.klickaud]);
    }
    // Apple Music
    if (url.includes('music.apple.com')) {
        return await tentarScrapers(url, [scrapr.applemusic.aplmate]);
    }
    // Bilibili
    if (url.includes('bilibili.com') || url.includes('b23.tv')) {
        return await tentarScrapers(url, [scrapr.bilibili.direct]);
    }
    // Douyin
    if (url.includes('douyin.com')) {
        return await tentarScrapers(url, [scrapr.douyin.direct]);
    }
    // TeraBox
    if (url.includes('terabox.com')) {
        return await tentarScrapers(url, [scrapr.terabox.sechno]);
    }
    // Reddit
    if (url.includes('reddit.com')) {
        return await tentarScrapers(url, [scrapr.reddit.direct]); // 需要确认方法名
    }
    // Pinterest
    if (url.includes('pinterest.com')) {
        return await tentarScrapers(url, [scrapr.pinterest.direct]); // 需要确认方法名
    }
    // Pixiv
    if (url.includes('pixiv.net')) {
        return await tentarScrapers(url, [scrapr.pixiv.ajax]);
    }
    // RedNote
    if (url.includes('xiaohongshu.com') || url.includes('rednote')) {
        return await tentarScrapers(url, [scrapr.rednote.direct]);
    }
    // Bandcamp
    if (url.includes('bandcamp.com')) {
        return await tentarScrapers(url, [scrapr.bandcamp.direct, scrapr.bandcamp.bandcampdownloader]);
    }
    // MediaFire
    if (url.includes('mediafire.com')) {
        return await tentarScrapers(url, [scrapr.resolver.mediafire]);
    }

    // 不支持的平台，返回 null，走 yt-dlp 兜底
    return null;
}

async function tentarScrapers(url, scrapers) {
    for (const fn of scrapers) {
        try {
            const res = await fn(url);
            if (res.status && res.result?.downloads?.length) {
                return res.result;
            }
        } catch (e) { /* 继续尝试下一个 */ }
    }
    throw new Error('Todos os scrapers falharam para esta plataforma');
}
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
        const video = busca.videos.shift();
        if (!video) {
            if (!finalizou) { finalizou = true; clearTimeout(timerLimite); return responder('❌ Música não encontrada.'); }
            return;
        }

        const cookiesArg = fs.existsSync(COOKIES_PATH) ? `--cookies "${COOKIES_PATH}"` : '';
        const cmd = `${YTDLP_BIN} ${cookiesArg} --ffmpeg-location /usr/bin/ffmpeg --no-playlist --socket-timeout 30 -x --audio-format mp3 --audio-quality 5 -o "${baseArq}.%(ext)s" "${video.url}"`;

        exec(cmd, { timeout: 170000 }, async (err, stdout, stderr) => {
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

async function processarVideoParaFigurinha(sock, from, msg, inputPath, responder, posicao = null, duracao = 10) {
    let videoCortado = null;
    try {
        // 0. Se for GIF, não corta com -c copy; deixa o StickEngine lidar direto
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

        // 1. Detectar se o vídeo tem áudio
        let temAudio = false;
        try {
            const saida = execSync(
                `${FFPROBE_BIN} -v error -select_streams a -show_entries stream=codec_type -of csv=p=0 "${inputPath}"`,
                { timeout: 15000 }
            ).toString().trim();
            temAudio = saida.includes('audio');
            console.log('[sticker] temAudio =', temAudio, '| saida =', JSON.stringify(saida));
        } catch (e) {
            console.log('[sticker] ffprobe falhou:', e.message);
            temAudio = false;
        }

        // 2. Pegar a duração total do vídeo (pra calcular o -ss do meio/fim)
        let duracaoTotal = 0;
        try {
            const saidaDur = execSync(
                `${FFPROBE_BIN} -v error -show_entries format=duration -of csv=p=0 "${inputPath}"`,
                { timeout: 15000 }
            ).toString().trim();
            duracaoTotal = parseFloat(saidaDur) || 0;
            console.log('[sticker] duracaoTotal =', duracaoTotal);
        } catch (e) {
            console.log('[sticker] ffprobe duração falhou:', e.message);
            duracaoTotal = 0;
        }

        // 3. Calcular o -ss (posição inicial) baseado em posicao
        let ss = 0;
        if (posicao === 'meio' && duracaoTotal > 0) {
            ss = Math.max(0, Math.floor(duracaoTotal / 2) - Math.floor(duracao / 2));
        } else if (posicao === 'fim' && duracaoTotal > 0) {
            ss = Math.max(0, Math.floor(duracaoTotal - duracao));
        }

        // 4. Cortar o vídeo com -ss (posição) e -t (duração) dinâmicos
        videoCortado = path.join(__dirname, 'corte_' + Date.now() + '.mp4');
        const cmdCorte = `${FFMPEG_BIN} -y -ss ${ss} -i "${inputPath}" -t ${duracao} -c copy "${videoCortado}"`;
        console.log('[sticker] cmdCorte =', cmdCorte);
        execSync(cmdCorte, { timeout: 30000 });

        if (temAudio) {
            await responder('🎬🔊 Criando figurinha com som...');
            const { sendSoundSticker } = await import('wa-sound-sticker');
            await sendSoundSticker(sock, from, {
                filePath: videoCortado,
                useVideoAudio: true,
                fit: 'natural',
                packName: 'WolfieBot',
                publisher: 'WolfieBot',
                emojis: ['🔊'],
                duration: duracao
            });
        } else {
            await responder('🎬 Criando figurinha...');
            try {
                const videoBuffer = fs.readFileSync(videoCortado);
                const result = await StickEngine.create(videoBuffer, { fit: 'cover', cropBorders: false });
                await sock.sendMessage(from, { sticker: result.buffer }, { quoted: msg });
            } catch (e) {
                console.log('[sticker] erro stickengine vídeo:', e.message);
                await responder('❌ Falha ao criar figurinha.');
            }
        }
    } catch (err) {
        console.error('ERRO FIGURINHA:', err);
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

    // 🔑 Parse do texto: "meio:30" | "inicio:15" | "fim:20" | "inicio:60" | ""
    let posicao = null;
    let duracao = 10;
    if (texto && texto.includes(':')) {
        const [p, d] = texto.split(':');
        if (['meio', 'inicio', 'fim'].includes(p)) posicao = p;
        const n = parseInt(d);
        if (n > 0 && n <= 300) duracao = n;
    }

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
            await processarVideoParaFigurinha(sock, from, msg, videoBaixado, responder, posicao, duracao);
        });
        return;
    }

    if (!isImage && !isVideo) return responder('❌ Envie ou responda uma foto/vídeo, ou mande */s [link]*!');

    await responder('⏳ Criando figurinha...');
    try {
        const buffer = await downloadMediaMessage(targetMsg, 'buffer', {});
        if (isImage) {
            try {
                const result = await StickEngine.create(buffer, { fit: 'cover', cropBorders: false });
                await sock.sendMessage(from, { sticker: result.buffer }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            } catch (e) {
                console.log('[sticker] erro stickengine:', e.message);
                await responder('❌ Erro ao criar figurinha da foto.');
            }
        } else if (isVideo) {
            const inpVid = path.join(__dirname, 'vid_' + Date.now() + '.mp4');
            fs.writeFileSync(inpVid, buffer);
            await processarVideoParaFigurinha(sock, from, msg, inpVid, responder, posicao, duracao);
        }
    } catch { await responder('❌ Erro ao baixar a mídia do WhatsApp.'); }
}
// 🔑 Resolve link curto do TikTok e tenta múltiplos scrapers em cadeia
async function resolverTikTok(url) {
    let urlFinal = url;

    // 1. Seguir redirecionamento de link curto (vt.tiktok.com / vm.tiktok.com)
    if (url.includes('vt.tiktok.com') || url.includes('vm.tiktok.com')) {
        try {
            const resp = await fetch(url, { redirect: 'follow' });
            urlFinal = resp.url;
            console.log('[tiktok] link curto resolvido:', urlFinal);
        } catch (e) {
            console.log('[tiktok] falha ao seguir redirecionamento:', e.message);
        }
    }

    // 2. Cadeia de fallback — tiktokio e snaptik primeiro (mais confiáveis)
    const scrapers = [
        { nome: 'tiktokio', fn: tiktok.tiktokio },
        { nome: 'snaptik',  fn: tiktok.snaptik  },
        { nome: 'ssstik',   fn: tiktok.ssstik   },
        { nome: 'savetik',  fn: tiktok.savetik  }
    ];

    for (const s of scrapers) {
        try {
            console.log('[tiktok] tentando:', s.nome);
            const res = await s.fn(urlFinal);
            if (res.status && res.result?.downloads?.length) {
                console.log('[tiktok] OK via', s.nome);
                return res.result;
            }
            console.log('[tiktok] vazio:', s.nome);
        } catch (e) {
            console.log('[tiktok] falhou:', s.nome, e.message);
        }
    }
    throw new Error('Todos os scrapers do TikTok falharam');
}
// 🔑 Baixa um vídeo de link usando o MESMO fluxo do /s (YTDLP_BIN + cookies + scraper TikTok)
async function baixarVideoDoLink(texto, responder) {
    const matchLink = texto.match(/(https?:\/\/[^\s]+)/);
    if (!matchLink) return { erro: '❌ Nenhum link encontrado.' };

    let url = matchLink.shift();
    const videoBaixado = path.join(__dirname, 'vid_in_' + Date.now() + '.mp4');
    const cookiesArg = fs.existsSync(COOKIES_PATH) ? `--cookies "${COOKIES_PATH}"` : '';

    if (url.includes('tiktok.com')) {
    try {
        const result = await resolverTikTok(url);

// 🔑 Resolve link curto do TikTok e tenta múltiplos scrapers em cadeia
async function resolverTikTok(url) {
    let urlFinal = url;

    // 1. Seguir redirecionamento de link curto (vt.tiktok.com / vm.tiktok.com)
    if (url.includes('vt.tiktok.com') || url.includes('vm.tiktok.com')) {
        try {
            const resp = await fetch(url, { redirect: 'follow' });
            urlFinal = resp.url;
            console.log('[tiktok] link curto resolvido:', urlFinal);
        } catch (e) {
            console.log('[tiktok] falha ao seguir redirecionamento:', e.message);
        }
    }

    // 2. Cadeia de fallback — tiktokio e snaptik primeiro (mais confiáveis)
    const { tiktok } = require('@coflyn/scrapr');
    const scrapers = [
        { nome: 'tiktokio', fn: tiktok.tiktokio },
        { nome: 'snaptik',  fn: tiktok.snaptik  },
        { nome: 'ssstik',   fn: tiktok.ssstik   },
        { nome: 'savetik',  fn: tiktok.savetik  }
    ];

    for (const s of scrapers) {
        try {
            console.log('[tiktok] tentando:', s.nome);
            const res = await s.fn(urlFinal);
            if (res.status && res.result?.downloads?.length) {
                console.log('[tiktok] OK via', s.nome);
                return res.result;
            }
            console.log('[tiktok] vazio:', s.nome);
        } catch (e) {
            console.log('[tiktok] falhou:', s.nome, e.message);
        }
    }

    throw new Error('Todos os scrapers do TikTok falharam');
}

// 🔑 Baixa um vídeo de link usando o MESMO fluxo do /s (YTDLP_BIN + cookies + scraper TikTok)
async function baixarVideoDoLink(texto, responder) {
    const matchLink = texto.match(/(https?:\/\/[^\s]+)/);
    if (!matchLink) return { erro: '❌ Nenhum link encontrado.' };

    let url = matchLink.shift();
    const videoBaixado = path.join(__dirname, 'vid_in_' + Date.now() + '.mp4');
    const cookiesArg = fs.existsSync(COOKIES_PATH) ? `--cookies "${COOKIES_PATH}"` : '';

    if (url.includes('tiktok.com')) {
        try {
            const result = await resolverTikTok(url);

// 🔑 Baixa um vídeo de link usando o MESMO fluxo do /s (YTDLP_BIN + cookies + scraper TikTok)
async function baixarVideoDoLink(texto, responder) {
    const matchLink = texto.match(/(https?:\/\/[^\s]+)/);
    if (!matchLink) return { erro: '❌ Nenhum link encontrado.' };

    let url = matchLink.shift();
    const videoBaixado = path.join(__dirname, 'vid_in_' + Date.now() + '.mp4');
    const cookiesArg = fs.existsSync(COOKIES_PATH) ? `--cookies "${COOKIES_PATH}"` : '';

    // 🔑 TikTok: resolve com scrapr (link curto + fallback) e pega vídeo de maior qualidade
    if (url.includes('tiktok.com')) {
        try {
            const result = await resolverTikTok(url);
            const videoDownload = result.downloads
                .filter(d => d.type === 'video')
                .sort((a, b) => (parseInt(b.quality) || 0) - (parseInt(a.quality) || 0))[0];

            if (!videoDownload) return { erro: '❌ Nenhum link de vídeo disponível nesse TikTok.' };
            url = videoDownload.url;
            console.log('[vid] TikTok resolvido:', url);
        } catch (e) {
            console.log('[vid] erro resolverTikTok:', e.message);
            return { erro: '❌ Não consegui resolver esse link do TikTok.' };
        }
    }

    url = url.replace(/\/photo\//, '/video/');

    // 🔑 Cookies por domínio (igual ao /s)
    let cookiesParaUsar = cookiesArg;
    if (!cookiesParaUsar) {
        const cookieMap = {
            'instagram.com': 'INSTAGRAM_COOKIES',
            'tiktok.com': 'TIKTOK_COOKIES',
            'x.com': 'X_COOKIES',
            'twitter.com': 'X_COOKIES',
            'youtube.com': 'YT_COOKIES',
            'youtu.be': 'YT_COOKIES'
        };
        for (const [dom, env] of Object.entries(cookieMap)) {
            if (url.includes(dom)) {
                const val = process.env[env] || '';
                if (val) {
                    const p = path.join(__dirname, 'cookies_' + env + '.txt');
                    try { fs.writeFileSync(p, val); cookiesParaUsar = `--cookies "${p}"`; } catch {}
                }
                break;
            }
        }
    }

    if (!cookiesParaUsar) {
        const cookiesPath = path.join(__dirname, 'cookies', 'cookies.txt');
        if (fs.existsSync(cookiesPath)) cookiesParaUsar = `--cookies "${cookiesPath}"`;
    }

    // 🔑 Comando IGUAL ao do /s (mesmo --ffmpeg-location, sem --no-playlist, sem --socket-timeout)
    const cmdDownload = `${YTDLP_BIN} ${cookiesParaUsar} --ffmpeg-location "${__dirname}" -f "mp4/best" --max-filesize 25M -o "${videoBaixado}" "${url}"`;
    console.log('[vid] cmdDownload =', cmdDownload);

    await new Promise((resolve, reject) => exec(cmdDownload, { timeout: 50000 }, (err, stdout, stderr) => {
        if (err) { console.log('[vid] erro yt-dlp:', stderr || err?.message); reject(err); }
        else resolve();
    }));

    if (!fs.existsSync(videoBaixado)) return { erro: '❌ Não consegui baixar esse link.' };
    return { ok: true, path: videoBaixado };
}

// 🔑 Mapa manual de nomes PT/EN (prioridade máxima — nomes mais comuns)
const CORES_MANUAIS = {
    // português
    'branco': '#FFFFFF', 'preto': '#000000', 'vermelho': '#FF0000', 'verde': '#00FF00',
    'azul': '#0000FF', 'amarelo': '#FFFF00', 'roxo': '#800080', 'laranja': '#FFA500',
    'rosa': '#FFC0CB', 'cinza': '#808080', 'marrom': '#A52A2A', 'bege': '#F5F5DC',
    'dourado': '#FFD700', 'prata': '#C0C0C0', 'turquesa': '#40E0D0', 'lilás': '#C8A2C8',
    'lilas': '#C8A2C8', 'magenta': '#FF00FF', 'ciano': '#00FFFF', 'vinho': '#722F37',
    'salmão': '#FA8072', 'salmao': '#FA8072', 'oliva': '#808000', 'coral': '#FF7F50',
    // inglês
    'white': '#FFFFFF', 'black': '#000000', 'red': '#FF0000', 'green': '#00FF00',
    'blue': '#0000FF', 'yellow': '#FFFF00', 'purple': '#800080', 'orange': '#FFA500',
    'pink': '#FFC0CB', 'gray': '#808080', 'grey': '#808080', 'brown': '#A52A2A',
    'gold': '#FFD700', 'silver': '#C0C0C0', 'turquoise': '#40E0D0', 'violet': '#EE82EE',
    'cyan': '#00FFFF', 'magenta': '#FF00FF', 'wine': '#722F37', 'olive': '#808000',
    'coral': '#FF7F50', 'indigo': '#4B0082', 'teal': '#008080', 'lime': '#00FF00',
    'navy': '#000080', 'maroon': '#800000', 'aqua': '#00FFFF', 'fuchsia': '#FF00FF'
};

// 🔑 Lista completa de nomes de cor (via color-name-list, ~30.000 nomes)
let CORES_LISTA = {};
try {
    const colorNameList = require('color-name-list');
    CORES_LISTA = colorNameList.reduce((o, { name, hex }) => {
        o[name.toLowerCase()] = hex.toUpperCase();
        return o;
    }, {});
} catch (e) {
    console.log('[ttp] color-name-list não instalado. Use: npm install color-name-list');
}

// 🔑 Resolve QUALQUER cor: #hex (3/4/6/8), nome PT/EN (manual) ou nome completo (color-name-list)
// Retorna { cor: '#RRGGBB' } ou { erro: '...' }
function resolverCor(cor) {
    const c = String(cor || '').trim();
    if (!c) return { erro: 'Cor vazia.' };

    const cLower = c.toLowerCase();

    // 1. #hex (com #): 3, 4, 6 ou 8 dígitos
    if (/^#[0-9a-f]{3,8}$/i.test(c)) {
        const h = c.slice(1);
        // 3 dígitos → expande (ex: #f00 → #FF0000)
        if (h.length === 3) {
            const exp = h.split('').map(x => x + x).join('');
            return { cor: '#' + exp.toUpperCase() };
        }
        // 4 dígitos (RGBA) → descarta o alpha e expande (ex: #f00f → #FF0000)
        if (h.length === 4) {
            const exp = h.slice(0, 3).split('').map(x => x + x).join('');
            return { cor: '#' + exp.toUpperCase() };
        }
        // 6 dígitos → direto
        if (h.length === 6) return { cor: '#' + h.toUpperCase() };
        // 8 dígitos (RRGGBBAA) → descarta o alpha
        if (h.length === 8) return { cor: '#' + h.slice(0, 6).toUpperCase() };
        return { erro: 'Formato de #hex inválido: "' + c + '". Use #RGB, #RGBA, #RRGGBB ou #RRGGBBAA.' };
    }

    // 2. hex sem # (ex: "ff0000", "f00")
    if (/^[0-9a-f]{3}$/i.test(c)) {
        const exp = c.split('').map(x => x + x).join('');
        return { cor: '#' + exp.toUpperCase() };
    }
    if (/^[0-9a-f]{6}$/i.test(c)) {
        return { cor: '#' + c.toUpperCase() };
    }

    // 3. Nome manual (PT/EN) — prioridade
    if (CORES_MANUAIS[cLower]) return { cor: CORES_MANUAIS[cLower] };

    // 4. Nome na lista completa (color-name-list)
    if (CORES_LISTA[cLower]) return { cor: CORES_LISTA[cLower] };

    // 5. Tenta normalizar: troca espaço/hífen por nada (ex: "azul marinho" → "azulmarinho")
    const cSemSep = cLower.replace(/[-\s_]+/g, '');
    if (CORES_MANUAIS[cSemSep]) return { cor: CORES_MANUAIS[cSemSep] };
    if (CORES_LISTA[cSemSep]) return { cor: CORES_LISTA[cSemSep] };

    // 6. Tenta com hífen (ex: "azulmarinho" → "azul-marinho")
    const cComHifen = cLower.replace(/\s+/g, '-');
    if (CORES_LISTA[cComHifen]) return { cor: CORES_LISTA[cComHifen] };

    // 7. Não reconheceu
    return { erro: '❌ Cor não reconhecida: "' + cor + '". Use #hex (ex: #ff0000) ou um nome de cor (ex: verde, azul-marinho, dark blue).' };
}

// 🔑 Converte texto para double-struck Unicode
function converterDoubleStruck(texto) {
    const mapa = {
        'a':'𝕒','b':'𝕓','c':'𝕔','d':'𝕕','e':'𝕖','f':'𝕗','g':'𝕘','h':'𝕙','i':'𝕚','j':'𝕛','k':'𝕜','l':'𝕝','m':'𝕞',
        'n':'𝕟','o':'𝕠','p':'𝕡','q':'𝕢','r':'𝕣','s':'𝕤','t':'𝕥','u':'𝕦','v':'𝕧','w':'𝕨','x':'𝕩','y':'𝕪','z':'𝕫',
        'A':'𝔸','B':'𝔹','C':'ℂ','D':'𝔻','E':'𝔼','F':'𝔽','G':'𝔾','H':'ℍ','I':'𝕀','J':'𝕁','K':'𝕂','L':'𝕃','M':'𝕄',
        'N':'ℕ','O':'𝕆','P':'ℙ','Q':'ℚ','R':'ℝ','S':'𝕊','T':'𝕋','U':'𝕌','V':'𝕍','W':'𝕎','X':'𝕏','Y':'𝕐','Z':'ℤ',
        '0':'𝟘','1':'𝟙','2':'𝟚','3':'𝟛','4':'𝟜','5':'𝟝','6':'𝟞','7':'𝟟','8':'𝟠','9':'𝟡'
    };
    return texto.split('').map(c => mapa[c] || c).join('');
}

// 🔑 Calcula cor da letra (preto ou branco) baseado na luminância do fundo
function calcularCorLetra(hex) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const r = parseInt(h.substr(0, 2), 16) / 255;
    const g = parseInt(h.substr(2, 2), 16) / 255;
    const b = parseInt(h.substr(4, 2), 16) / 255;

    const linear = (c) => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

    return lum > 0.5 ? '#000000' : '#FFFFFF';
}

// 🔑 Monta o SVG com o texto centralizado
function montarSvgTexto(texto, corFundo, corLetra, fonte) {
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const palavras = texto.split(/\s+/);
    const linhas = [];
    let linhaAtual = '';
    for (const p of palavras) {
        if ((linhaAtual + ' ' + p).trim().length > 20 && linhaAtual) {
            linhas.push(linhaAtual.trim());
            linhaAtual = p;
        } else {
            linhaAtual = (linhaAtual + ' ' + p).trim();
        }
    }
    if (linhaAtual) linhas.push(linhaAtual.trim());

    const fontSize = linhas.length <= 2 ? 48 : linhas.length <= 4 ? 36 : 28;
    const lineHeight = fontSize * 1.2;
    const totalHeight = linhas.length * lineHeight;
    const startY = (512 - totalHeight) / 2 + fontSize;

    const tspans = linhas.map((l, i) =>
        `<tspan x="256" y="${startY + i * lineHeight}">${esc(l)}</tspan>`
    ).join('');

    return `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
        <rect width="512" height="512" fill="${corFundo}"/>
        <text font-family="${fonte}, Arial, sans-serif" font-size="${fontSize}" fill="${corLetra}" text-anchor="middle" font-weight="bold">${tspans}</text>
    </svg>`;
}

// 🔑 Cria sticker de texto com cor de fundo, cor de letra automática e fonte custom
async function criarStickerTexto(texto) {
    try {
        // Parse com separador '!': texto!cor!fonte
        const partes = texto.split('!');
        let textoLimpo = (partes[0] || '').trim();
        let corFundo = '#FFFFFF';
        let fonte = 'Arial';

              if (partes[1]) {
            const corResolvida = resolverCor(partes[1].trim());
            if (corResolvida.erro) return { erro: corResolvida.erro };
            corFundo = corResolvida.cor;
        }

        if (partes[2]) {
            const fonteRaw = partes[2].trim();
            const fonteLower = fonteRaw.toLowerCase();
            if (['double struck', 'double-struck', 'blackboard bold'].includes(fonteLower)) {
                textoLimpo = converterDoubleStruck(textoLimpo);
                fonte = 'Arial';
            } else {
                fonte = fonteRaw;
            }
        }

        if (!textoLimpo.trim()) return { erro: 'Texto vazio.' };

        const corLetra = calcularCorLetra(corFundo);
        const svg = montarSvgTexto(textoLimpo, corFundo, corLetra, fonte);

        const buffer = await sharp(Buffer.from(svg))
            .resize(512, 512, { fit: 'contain', background: corFundo })
            .webp({ quality: 90 })
            .toBuffer();

        return { ok: true, buffer };
    } catch (e) {
        console.log('[ttp] erro criarStickerTexto:', e.message);
        return { erro: 'Falha ao criar figurinha de texto: ' + e.message };
    }
}

module.exports = { executarPlay, executarSticker, baixarVideoDoLink, criarStickerTexto };
