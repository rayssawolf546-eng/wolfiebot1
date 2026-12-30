require('dotenv').config();

const http = require('http');
const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    Browsers
} = require('@noxstraa/baileys');
const pino = require('pino');
const fs = require('fs');
const path = require('path');
const cron = require('node-cron');
const { getChatConfig } = require('./config');
const comandos = require('./comandos');
const { temJogoAtivo, temAkinatorAtivo } = require('./jogos');
const { verificarAniversarios } = require('./extras');
const extras = require('./extras');
const aluguel = require('./aluguel');

console.log('[index] comandos exporta:', Object.keys(comandos));

const PREFIXO = '/';
const NUMERO_DONA = '5517991840116@s.whatsapp.net';
const NUMERO_BOT = process.env.NUMERO_BOT || '';
const cacheMensagens = new Map();
const cacheGrupos = new Map();
const historicoChavesChat = new Map();
const UPLOAD_TIMEOUT = 120000;
let pediuCodigo = false;

// Desembrulha qualquer camada de mensagem (temporária, visualização única, enviada pelo celular, etc.)
function extrairTextoMensagem(message) {
    if (!message) return '';
    let atual = message;
    for (let i = 0; i < 5; i++) {
        if (atual?.ephemeralMessage?.message) { atual = atual.ephemeralMessage.message; continue; }
        if (atual?.viewOnceMessage?.message) { atual = atual.viewOnceMessage.message; continue; }
        if (atual?.viewOnceMessageV2?.message) { atual = atual.viewOnceMessageV2.message; continue; }
        if (atual?.viewOnceMessageV2Extension?.message) { atual = atual.viewOnceMessageV2Extension.message; continue; }
        if (atual?.deviceSentMessage?.message) { atual = atual.deviceSentMessage.message; continue; }
        if (atual?.documentWithCaptionMessage?.message) { atual = atual.documentWithCaptionMessage.message; continue; }
        break;
    }

    return atual?.conversation
        || atual?.extendedTextMessage?.text
        || atual?.imageMessage?.caption
        || atual?.videoMessage?.caption
        || '';
}

const PORT = 8080;
http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Wolfie Bot online');
}).listen(PORT, '0.0.0.0', () => {
    console.log('HTTP dummy server on port ' + PORT);
});

const ytdlpPath = path.join(__dirname, 'yt-dlp');
if (fs.existsSync(ytdlpPath)) {
    try { fs.chmodSync(ytdlpPath, 0o755); } catch {}
}

async function iniciarWolfieBot() {
    const pastaSessao = path.join(__dirname, 'cookies', 'sessao_wolfie');
    const { state, saveCreds } = await useMultiFileAuthState(pastaSessao);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        logger: pino({ level: 'error' }),
        auth: state,
        browser: Browsers.ubuntu('Chrome'),
        printQRInTerminal: false,
        syncFullHistory: true,
        markOnlineOnConnect: true,
        generateHighQualityLinkPreview: false,
        cachedGroupMetadata: async (jid) => cacheGrupos.get(jid),
        getMessage: async (key) => {
            const salva = cacheMensagens.get(key.id);
            return salva ? { conversation: salva.texto } : { conversation: '' };
        }
    });

    sock.ev.on('creds.update', saveCreds);

    try {
        const agendamentos = extras.getTodosAgendamentos ? extras.getTodosAgendamentos() : {};
        for (const [tipo, chats] of Object.entries(agendamentos)) {
            for (const [chatId, info] of Object.entries(chats)) {
                const [hh, mm] = info.horario.split(':');
                if (tipo === 'agendar') {
                    cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                        await sock.sendMessage(chatId, { text: '⏰ MENSAGEM PROGRAMADA:\n\n' + info.mensagem });
                    }, { timezone: 'America/Sao_Paulo' });
                } else if (tipo === 'autofechar') {
                    cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                        await sock.groupSettingUpdate(chatId, 'announcement');
                        await sock.sendMessage(chatId, { text: '🔒 Fechamento automático diário!' });
                    }, { timezone: 'America/Sao_Paulo' });
                } else if (tipo === 'autoabrir') {
                    cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                        await sock.groupSettingUpdate(chatId, 'not_announcement');
                        await sock.sendMessage(chatId, { text: '🔓 Abertura automática diária!' });
                    }, { timezone: 'America/Sao_Paulo' });
                }
                console.log('[agendamentos] recriado:', tipo, chatId, info.horario);
            }
        }
    } catch (e) {
        console.log('[agendamentos] erro ao recriar:', e.message);
    }

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr && !sock.authState.creds.registered && !pediuCodigo) {
            pediuCodigo = true;
            if (!NUMERO_BOT) {
                console.log('❌ NUMERO_BOT não configurado nas variáveis de ambiente');
                process.exit(1);
            }
            try {
                const codigo = await sock.requestPairingCode(NUMERO_BOT.replace(/[^0-9]/g, ''));
                console.log('\n=== CODIGO DE PAREAMENTO: ' + codigo + ' ===\n');
            } catch (err) {
                console.log('Erro ao gerar codigo:', err.message);
                pediuCodigo = false;
            }
        }

        if (connection === 'close') {
            pediuCodigo = false;
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            if (statusCode === DisconnectReason.loggedOut) {
                console.log('Sessão encerrada (loggedOut). Limpando cookies e reiniciando...');
                try { fs.rmSync(pastaSessao, { recursive: true, force: true }); } catch {}
                setTimeout(() => iniciarWolfieBot(), 2000);
                return;
            }
            console.log('Conexão fechada. statusCode=' + statusCode + ' reconectar=true');
            setTimeout(() => iniciarWolfieBot(), 3000);
        } else if (connection === 'open') {
            pediuCodigo = false;
            console.log('🐺 Wolfie Bot v4 (Por Chat) Online!');

            const sincronizarGrupos = () => {
                sock.groupFetchAllParticipating()
                    .then((grupos) => {
                        for (const [id, meta] of Object.entries(grupos)) {
                            cacheGrupos.set(id, meta);
                        }
                        console.log('[grupos] sincronizados e cacheados:', Object.keys(grupos).length);
                    })
                    .catch((e) => console.log('[grupos] erro sync:', e.message));
            };
            sincronizarGrupos();
            setInterval(sincronizarGrupos, 5 * 60 * 1000);

            setInterval(() => verificarAniversarios(sock), 60 * 60 * 1000);
            setTimeout(() => verificarAniversarios(sock), 10000);

            try {
                const { reconectarTodas } = require('./instancias');
                reconectarTodas().catch(e => console.log('[instancias] erro:', e.message));
            } catch (e) {
                console.log('[instancias] módulo não encontrado:', e.message);
            }

            setInterval(() => {
                try {
                    const expirados = aluguel.verificarExpirados();
                    if (expirados.length > 0) {
                        console.log('[aluguel] expirados:', expirados.join(', '));
                        try {
                            sock.sendMessage(aluguel.DONO + '@s.whatsapp.net', {
                                text: '⚠️ *ALUGUÉIS EXPIRADOS:*\n' + expirados.map(n => '• ' + n).join('\n')
                            });
                        } catch {}
                    }
                } catch (e) {
                    console.log('[aluguel] erro na verificação:', e.message);
                }
            }, 6 * 60 * 60 * 1000);
        }
    });

    sock.ev.on('groups.upsert', async (novosGrupos) => {
        for (const g of novosGrupos) {
            console.log('[grupos] entrou em novo grupo:', g.subject || g.id);
            cacheGrupos.set(g.id, g);
            try {
                const meta = await sock.groupMetadata(g.id);
                cacheGrupos.set(g.id, meta);
            } catch {}
        }
    });

    sock.ev.on('groups.update', (updates) => {
        for (const u of updates) {
            if (u.id && cacheGrupos.has(u.id)) {
                cacheGrupos.set(u.id, { ...cacheGrupos.get(u.id), ...u });
            }
        }
    });

    sock.ev.on('group-participants.update', async (evento) => {
        try {
            const cfg = getChatConfig(evento.id);
            if (!cfg.bot) return;
            const metadata = await sock.groupMetadata(evento.id);
            cacheGrupos.set(evento.id, metadata);
            const fotoEntrada = path.join(__dirname, 'midia', 'bemvindo.jpg');
            const fotoSaida = path.join(__dirname, 'midia', 'saiu.jpg');

            for (const p of evento.participants) {
                const participante = typeof p === 'string' ? p : (p.id || p.phoneNumber || '');
                if (!participante) continue;
                const numLimpo = participante.split('@')[0].split(':')[0];
                const userTag = '@' + numLimpo;

                if (evento.action === 'add') {
                    if (cfg.blacklist.includes(numLimpo) || cfg.blacklist.includes(participante)) {
                        await sock.sendMessage(evento.id, { text: '⛔ *BLACKLIST:* ' + userTag + ' está na lista negra e foi removido(a) automaticamente!', mentions: [participante] });
                        await sock.groupParticipantsUpdate(evento.id, [participante], 'remove');
continue;
}
if (cfg.boasvindas) {
const texto = cfg.msgBoasVindas.replace(/{user}/gi, userTag).replace(/{grupo}/gi, metadata.subject);
if (fs.existsSync(fotoEntrada)) {
try {
await sock.sendMessage(evento.id, { image: fs.readFileSync(fotoEntrada), caption: texto, mentions: [participante] }, { mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
} catch (e) {
console.log('[boasvindas] upload falhou, enviando texto:', e.message);
await sock.sendMessage(evento.id, { text: texto, mentions: [participante] });
}
} else {
await sock.sendMessage(evento.id, { text: texto, mentions: [participante] });
}
}
} else if (evento.action === 'remove' && cfg.saida) {
const texto = cfg.msgSaida.replace(/{user}/gi, userTag).replace(/{grupo}/gi, metadata.subject);
const imgUsar = fs.existsSync(fotoSaida) ? fotoSaida : (fs.existsSync(fotoEntrada) ? fotoEntrada : null);
if (imgUsar) {
try {
await sock.sendMessage(evento.id, { image: fs.readFileSync(imgUsar), caption: texto, mentions: [participante] }, { mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
} catch (e) {
console.log('[saida] upload falhou, enviando texto:', e.message);
await sock.sendMessage(evento.id, { text: texto, mentions: [participante] });
}
} else {
await sock.sendMessage(evento.id, { text: texto, mentions: [participante] });
}
}
}
} catch (e) {
console.log('Erro group-participants:', e.message);
}
});
sock.ev.on('messages.update', async (updates) => {
for (const update of updates) {
try {
const from = update.key.remoteJid;
if (!from) continue;
const cfg = getChatConfig(from);
if (!cfg.bot || !cfg.antieditar) continue;
const msgEditada = update.update?.message?.editedMessage?.message;
if (msgEditada) {
const chave = update.key.id;
const antiga = cacheMensagens.get(chave);
const novoTexto = msgEditada.conversation || msgEditada.extendedTextMessage?.text || '[Mídia]';
if (antiga && antiga.texto !== novoTexto) {
const isGroup = from.endsWith('@g.us');
const autor = update.key.participant || from;
const hora = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' });
const destino = isGroup ? from : NUMERO_DONA;
const aviso = '✏️ ANTI-EDITAR DETECTADO\n👤 Quem: @' + autor.split('@')[0] + '\n⏰ Hora: ' + hora + '\n📜 Original: ' + antiga.texto + '\n📝 Editada: ' + novoTexto;
await sock.sendMessage(destino, { text: aviso, mentions: [autor] });
cacheMensagens.set(chave, { ...antiga, texto: novoTexto });
}
}
} catch (e) {
console.log('Erro messages.update:', e.message);
}
}
});
sock.ev.on('messages.upsert', async ({ messages, type }) => {
for (const msg of messages) {
if (!msg?.message) continue;
const from = msg.key.remoteJid;
if (!from || from === 'status@broadcast') continue;
const body = extrairTextoMensagem(msg.message);
if (from.endsWith('@g.us')) {
console.log('[RAW-GRUPO]', from, 'type=' + type, 'fromMe=' + msg.key.fromMe, 'body=' + JSON.stringify(body));
}
if (msg.key.fromMe) {
const ehComando = body.startsWith(PREFIXO);
const ehJogadaVelha = /^[1-9]$/.test(body.trim());
const jogoAtivo = temJogoAtivo(from);
const akiAtivo = temAkinatorAtivo(from);
if (!ehComando && !ehJogadaVelha && !jogoAtivo && !akiAtivo) continue;
}
try {
await tratarMensagem(msg, from, body);
} catch (e) {
console.log('Erro no handler de mensagem:', e);
}
}
});
async function tratarMensagem(msg, from, bodyPassado) {
const isGroup = from.endsWith('@g.us');
const sender = isGroup ? (msg.key.participant || msg.key.remoteJid) : from;
const cfg = getChatConfig(from);
if (!historicoChavesChat.has(from)) historicoChavesChat.set(from, []);
const listaChaves = historicoChavesChat.get(from);
listaChaves.push({ key: msg.key, sender });
if (listaChaves.length > 300) listaChaves.shift();
const editadaUpsert = msg.message.editedMessage?.message;
if (editadaUpsert) {
if (!cfg.bot || !cfg.antieditar) return;
const idOriginal = msg.message.editedMessage?.key?.id || msg.message.protocolMessage?.key?.id;
const antiga = cacheMensagens.get(idOriginal);
const novoTexto = editadaUpsert.conversation || editadaUpsert.extendedTextMessage?.text || '[Mídia]';
if (antiga && antiga.texto !== novoTexto) {
const hora = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' });
const destino = isGroup ? from : NUMERO_DONA;
const aviso = '✏️ ANTI-EDITAR DETECTADO\n👤 Quem: @' + sender.split('@')[0] + '\n⏰ Hora: ' + hora + '\n📜 Original: ' + antiga.texto + '\n📝 Editada: ' + novoTexto;
await sock.sendMessage(destino, { text: aviso, mentions: [sender] });
cacheMensagens.set(idOriginal, { ...antiga, texto: novoTexto });
}
return;
}
if (msg.message.protocolMessage?.type === 0) {
if (!cfg.bot || !cfg.antiapagar) return;
const idApagado = msg.message.protocolMessage.key.id;
const salva = cacheMensagens.get(idApagado);
if (salva) {
const hora = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' });
const destino = isGroup ? from : NUMERO_DONA;
const aviso = '🗑️ ANTI-APAGAR DETECTADO\n👤 Quem: @' + salva.autor.split('@')[0] + '\n⏰ Hora: ' + hora + '\n💬 Msg: ' + salva.texto;
await sock.sendMessage(destino, { text: aviso, mentions: [salva.autor] });
cacheMensagens.delete(idApagado);
}
return;
}
const body = bodyPassado !== undefined ? bodyPassado : extrairTextoMensagem(msg.message);
if (body) {
cacheMensagens.set(msg.key.id, { texto: body, autor: sender });
if (cacheMensagens.size > 1000) {
cacheMensagens.delete(cacheMensagens.keys().next().value);
}
}
console.log('[MSG]', from, 'grupo=' + isGroup, 'fromMe=' + msg.key.fromMe, 'bot=' + cfg.bot, JSON.stringify(body));
if (typeof comandos.processarMensagem !== 'function') {
console.log('[index] comandos ainda não pronto, ignorando');
return;
}
await comandos.processarMensagem(sock, msg, body, from, isGroup, sender, PREFIXO, historicoChavesChat);
}
}
iniciarWolfieBot();
require('./ponte_comunidade');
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

    const client = new Client({
        authStrategy: new LocalAuth({
            dataPath: path.join(__dirname, 'cookies', 'sessao_ponte_wweb')
        }),
        pairWithPhoneNumber: {
            phoneNumber: NUMERO_BOT,
            showNotification: true
        },
        puppeteer: {
            executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium',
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

            // Atua AUTOMATICAMENTE em qualquer subgrupo de Comunidade (atual ou novo)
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

iniciarPonteComunidade();
