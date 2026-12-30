// ========== ponte_comunidade.js ==========
// Detecta e responde AUTOMATICAMENTE em qualquer subgrupo de Comunidade (atual ou futuro)

const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const path = require('path');
const fs = require('fs');
const comandos = require('./comandos');

const PREFIXO = '/';
const NUMERO_BOT = (process.env.NUMERO_BOT || '').replace(/[^0-9]/g, '');
const historicoChavesChat = new Map();
const cacheMensagensWweb = new Map();

if (!global.wolfiePonteIds) global.wolfiePonteIds = new Set();

// Evita que erros internos do Puppeteer/whatsapp-web.js derrubem o bot principal
process.on('unhandledRejection', (err) => {
    const msg = String(err?.message || err || '');
    if (msg.includes('requestPairingCode') || msg.includes('ExecutionContext') || msg.includes('t: t')) {
        console.log('[ponte] aviso: pareamento da ponte aguardando liberação do WhatsApp (rate-limit).');
        return;
    }
    console.log('[unhandledRejection]', msg);
});

// Localiza o navegador real instalado na imagem do Playwright
function encontrarChromium() {
    const pastasPw = ['/ms-playwright', '/root/.cache/ms-playwright'];
    for (const basePw of pastasPw) {
        try {
            if (fs.existsSync(basePw)) {
                const dirs = fs.readdirSync(basePw).filter(d => d.startsWith('chromium'));
                for (const dir of dirs) {
                    const candidatos = [
                        path.join(basePw, dir, 'chrome-linux', 'chrome'),
                        path.join(basePw, dir, 'chrome-linux64', 'chrome'),
                        path.join(basePw, dir, 'chrome-headless-shell-linux64', 'chrome-headless-shell')
                    ];
                    for (const bin of candidatos) {
                        if (fs.existsSync(bin)) return bin;
                    }
                }
            }
        } catch {}
    }

    if (fs.existsSync('/usr/bin/google-chrome')) return '/usr/bin/google-chrome';
    return undefined;
}

// Verifica se o grupo pertence a alguma Comunidade (subgrupo)
function ehSubgrupoDeComunidade(chat) {
    if (!chat || !chat.isGroup) return false;
    const meta = chat.groupMetadata || chat._data?.groupMetadata || chat._data || {};
    return Boolean(
        meta.parentGroup ||
        meta.parentGroupId ||
        chat._data?.parentGroup ||
        chat.isCommunitySubgroup
    );
}

// Adapta o cliente do whatsapp-web.js para funcionar com o comandos.js
function criarSockAdaptado(client) {
    return {
        user: {
            id: NUMERO_BOT + ':0@s.whatsapp.net',
            lid: ''
        },
        sendMessage: async (jid, content, options = {}) => {
            const chatId = jid.endsWith('@g.us') || jid.endsWith('@c.us')
                ? jid
                : jid.replace('@s.whatsapp.net', '@c.us');

            const sendOpts = {};
            if (options?.quoted?.key?.id && cacheMensagensWweb.has(options.quoted.key.id)) {
                sendOpts.quotedMessageId = options.quoted.key.id;
            }
            if (Array.isArray(content.mentions) && content.mentions.length > 0) {
                sendOpts.mentions = content.mentions.map(m =>
                    m.replace('@s.whatsapp.net', '@c.us')
                );
            }

            if (content.text) {
                return await client.sendMessage(chatId, content.text, sendOpts);
            }

            if (content.sticker) {
                const media = new MessageMedia('image/webp', Buffer.from(content.sticker).toString('base64'), 'sticker.webp');
                return await client.sendMessage(chatId, media, { ...sendOpts, sendMediaAsSticker: true });
            }

            if (content.image) {
                const buf = Buffer.isBuffer(content.image) ? content.image : fs.readFileSync(content.image.url);
                const media = new MessageMedia('image/jpeg', buf.toString('base64'), 'image.jpg');
                return await client.sendMessage(chatId, media, { ...sendOpts, caption: content.caption || '' });
            }

            if (content.video) {
                const buf = Buffer.isBuffer(content.video) ? content.video : fs.readFileSync(content.video.url);
                const media = new MessageMedia('video/mp4', buf.toString('base64'), 'video.mp4');
                return await client.sendMessage(chatId, media, {
                    ...sendOpts,
                    caption: content.caption || '',
                    sendVideoAsGif: !!content.gifPlayback
                });
            }

            if (content.audio) {
                const buf = Buffer.isBuffer(content.audio) ? content.audio : fs.readFileSync(content.audio.url);
                const media = new MessageMedia(content.mimetype || 'audio/mpeg', buf.toString('base64'), content.fileName || 'audio.mp3');
                return await client.sendMessage(chatId, media, { ...sendOpts, sendAudioAsVoice: !!content.ptt });
            }

            if (content.document) {
                const buf = Buffer.isBuffer(content.document) ? content.document : fs.readFileSync(content.document.url);
                const media = new MessageMedia(content.mimetype || 'application/octet-stream', buf.toString('base64'), content.fileName || 'arquivo');
                return await client.sendMessage(chatId, media, { ...sendOpts, caption: content.caption || '', sendMediaAsDocument: true });
            }
        },
        groupMetadata: async (jid) => {
            const chat = await client.getChatById(jid);
            return {
                id: jid,
                subject: chat.name || 'Grupo',
                participants: (chat.participants || []).map(p => ({
                    id: p.id._serialized.replace('@c.us', '@s.whatsapp.net'),
                    admin: p.isSuperAdmin ? 'superadmin' : (p.isAdmin ? 'admin' : null)
                }))
            };
        },
        groupParticipantsUpdate: async (jid, participantes, acao) => {
            const chat = await client.getChatById(jid);
            const ids = participantes.map(p => p.replace('@s.whatsapp.net', '@c.us'));
            if (acao === 'remove') return await chat.removeParticipants(ids);
            if (acao === 'add') return await chat.addParticipants(ids);
            if (acao === 'promote') return await chat.promoteParticipants(ids);
            if (acao === 'demote') return await chat.demoteParticipants(ids);
        },
        groupSettingUpdate: async (jid, setting) => {
            const chat = await client.getChatById(jid);
            return await chat.setMessagesAdminsOnly(setting === 'announcement');
        },
        chatModify: async () => {}
    };
}

function iniciarPonteComunidade() {
    if (!NUMERO_BOT) {
        console.log('[ponte] NUMERO_BOT não definido, ponte desativada.');
        return;
    }

    const chromeBin = encontrarChromium();
    console.log('[ponte] Chromium detectado em:', chromeBin || 'padrão');

    const pastaSessaoPonte = path.join(__dirname, 'cookies', 'sessao_ponte_wweb');
    const jaTemSessao = fs.existsSync(path.join(pastaSessaoPonte, 'session'));

    const client = new Client({
        authStrategy: new LocalAuth({
            dataPath: pastaSessaoPonte
        }),
        ...(jaTemSessao ? {} : {
            pairWithPhoneNumber: {
                phoneNumber: NUMERO_BOT,
                showNotification: true
            }
        }),
        puppeteer: {
            executablePath: chromeBin,
            headless: true,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--no-zygote',
                '--single-process',
                '--disable-extensions',
                '--js-flags=--max-old-space-size=256'
            ]
        }
    });

    const sockAdaptado = criarSockAdaptado(client);

    client.on('code', (code) => {
        console.log('\n=== CODIGO PONTE COMUNIDADE: ' + code + ' ===\n');
    });

    client.on('qr', (qr) => {
        console.log('[ponte] QR gerado (aguardando código de pareamento ou leitura).');
    });

    client.on('ready', () => {
        console.log('🌉 [ponte] Ponte Automática de Comunidades Online!');
    });

    client.on('auth_failure', (msg) => {
        console.log('[ponte] falha na autenticação:', msg);
    });

    client.on('message_create', async (wmsg) => {
        try {
            const chat = await wmsg.getChat();
            if (!chat.isGroup) return;

            if (!ehSubgrupoDeComunidade(chat)) return;

            const msgId = wmsg.id?.id || wmsg.id?._serialized;
            if (!msgId || global.wolfiePonteIds.has(msgId)) return;
            global.wolfiePonteIds.add(msgId);
            if (global.wolfiePonteIds.size > 1000) {
                global.wolfiePonteIds.delete(global.wolfiePonteIds.values().next().value);
            }

            const from = chat.id._serialized;
            const senderCru = wmsg.author || wmsg.from;
            const sender = senderCru.replace('@c.us', '@s.whatsapp.net');
            const body = wmsg.body || '';

            if (wmsg.fromMe && !body.startsWith(PREFIXO)) return;

            cacheMensagensWweb.set(wmsg.id._serialized, wmsg);
            if (cacheMensagensWweb.size > 500) {
                cacheMensagensWweb.delete(cacheMensagensWweb.keys().next().value);
            }

            if (!historicoChavesChat.has(from)) historicoChavesChat.set(from, []);
            const lista = historicoChavesChat.get(from);
            lista.push({ key: { id: wmsg.id._serialized, fromMe: wmsg.fromMe }, sender });
            if (lista.length > 300) lista.shift();

            const quotedMsg = wmsg.hasQuotedMsg ? await wmsg.getQuotedMessage().catch(() => null) : null;
            const mencoes = (wmsg.mentionedIds || []).map(m => m.replace('@c.us', '@s.whatsapp.net'));

            const msgAdaptada = {
key: {
remoteJid: from,
fromMe: wmsg.fromMe,
id: wmsg.id._serialized,
participant: sender
},
pushName: wmsg._data?.notifyName || sender.split('@')[0],
message: {
conversation: body,
extendedTextMessage: {
text: body,
contextInfo: {
mentionedJid: mencoes,
participant: quotedMsg ? (quotedMsg.author || quotedMsg.from).replace('@c.us', '@s.whatsapp.net') : undefined,
stanzaId: quotedMsg ? quotedMsg.id._serialized : undefined,
quotedMessage: quotedMsg ? { conversation: quotedMsg.body || '' } : undefined
}
}
}
};
console.log('[PONTE-COMUNIDADE]', chat.name, '|', sender, ':', JSON.stringify(body));
if (typeof comandos.processarMensagem === 'function') {
await comandos.processarMensagem(sockAdaptado, msgAdaptada, body, from, true, sender, PREFIXO, historicoChavesChat);
}
} catch (e) {
console.log('[ponte] erro ao processar msg:', e.message);
}
});
client.initialize().catch(e => console.log('[ponte] erro ao iniciar:', e.message));
}
// Aguarda 15 segundos para o bot principal iniciar antes de abrir a ponte
setTimeout(() => {
iniciarPonteComunidade();
}, 15000);
