// ========== instancias.js — Gerencia múltiplos números com eventos ==========
const makeWASocket = require('@noxstraa/baileys').default;
const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } = require('@noxstraa/baileys');
const pino = require('pino');
const path = require('path');
const fs = require('fs');
const { getChatConfig } = require('./config');
const comandos = require('./comandos');
const { temJogoAtivo, temAkinatorAtivo } = require('./jogos');

const instancias = new Map();
const PASTA_COOKIES = path.join(__dirname, 'cookies');
const PREFIXO = '/';
const UPLOAD_TIMEOUT = 120000;

function extrairTextoMensagem(message) {
    if (!message) return '';
    const realMsg = message.ephemeralMessage?.message
        || message.viewOnceMessage?.message
        || message.viewOnceMessageV2?.message
        || message.deviceSentMessage?.message
        || message;

    return realMsg?.conversation
        || realMsg?.extendedTextMessage?.text
        || realMsg?.imageMessage?.caption
        || realMsg?.videoMessage?.caption
        || '';
}

function registrarEventosInstancia(sock, numCliente) {
    const cacheMensagens = new Map();
    const historicoChavesChat = new Map();
    const clienteJid = numCliente + '@s.whatsapp.net';

    // Boas-vindas, saída e blacklist nos grupos da sessão do cliente
    sock.ev.on('group-participants.update', async (evento) => {
        try {
            const cfg = getChatConfig(evento.id);
            if (!cfg.bot) return;
            const metadata = await sock.groupMetadata(evento.id);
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
                            } catch {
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
                        } catch {
                            await sock.sendMessage(evento.id, { text: texto, mentions: [participante] });
                        }
                    } else {
                        await sock.sendMessage(evento.id, { text: texto, mentions: [participante] });
                    }
                }
            }
        } catch (e) {
            console.log('[instancia ' + numCliente + '] erro group-participants:', e.message);
        }
    });

    // Anti-editar na sessão do cliente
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
                        const destino = isGroup ? from : clienteJid;
                        const aviso = '✏️ *ANTI-EDITAR DETECTADO*\n👤 *Quem:* @' + autor.split('@')[0] + '\n⏰ *Hora:* ' + hora + '\n📜 *Original:* ' + antiga.texto + '\n📝 *Editada:* ' + novoTexto;
                        await sock.sendMessage(destino, { text: aviso, mentions: [autor] });
                        cacheMensagens.set(chave, { ...antiga, texto: novoTexto });
                    }
                }
            } catch {}
        }
    });

    // Processamento de comandos nos grupos e PV da sessão do cliente
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify' && type !== 'append') return;

        for (const msg of messages) {
            if (!msg?.message) continue;
            const from = msg.key.remoteJid;
            if (!from || from === 'status@broadcast') continue;

            const isGroup = from.endsWith('@g.us');
            const sender = isGroup ? (msg.key.participant || msg.key.remoteJid) : from;
            const cfg = getChatConfig(from);
            const body = extrairTextoMensagem(msg.message);

            if (msg.key.fromMe) {
                const ehComando = body.startsWith(PREFIXO);
                const ehJogadaVelha = /^[1-9]$/.test(body.trim());
                const jogoAtivo = temJogoAtivo(from);
                const akiAtivo = temAkinatorAtivo(from);
                if (!ehComando && !ehJogadaVelha && !jogoAtivo && !akiAtivo) continue;
            }

            if (!historicoChavesChat.has(from)) historicoChavesChat.set(from, []);
            const listaChaves = historicoChavesChat.get(from);
            listaChaves.push({ key: msg.key, sender });
            if (listaChaves.length > 300) listaChaves.shift();

            // Anti-apagar
            if (msg.message.protocolMessage?.type === 0) {
                if (!cfg.bot || !cfg.antiapagar) continue;
                const idApagado = msg.message.protocolMessage.key.id;
                const salva = cacheMensagens.get(idApagado);
                if (salva) {
                    const hora = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' });
                    const destino = isGroup ? from : clienteJid;
                    const aviso = '🗑️ *ANTI-APAGAR DETECTADO*\n👤 *Quem:* @' + salva.autor.split('@')[0] + '\n⏰ *Hora:* ' + hora + '\n💬 *Msg:* ' + salva.texto;
                    await sock.sendMessage(destino, { text: aviso, mentions: [salva.autor] });
                    cacheMensagens.delete(idApagado);
                }
                continue;
            }

            if (body) {
                cacheMensagens.set(msg.key.id, { texto: body, autor: sender });
                if (cacheMensagens.size > 1000) {
                    cacheMensagens.delete(cacheMensagens.keys().next().value);
                }
            }

            try {
                if (typeof comandos.processarMensagem === 'function') {
                    await comandos.processarMensagem(sock, msg, body, from, isGroup, sender, PREFIXO, historicoChavesChat);
                }
            } catch (e) {
                console.log('[instancia ' + numCliente + '] erro comando:', e.message);
            }
        }
    });
}

async function criarSocket(numero) {
    const numLimpo = String(numero).replace(/[^0-9]/g, '');
    const pastaSessao = path.join(PASTA_COOKIES, 'sessao_' + numLimpo);

    if (!fs.existsSync(pastaSessao)) fs.mkdirSync(pastaSessao, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(pastaSessao);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        auth: state,
        browser: Browsers.ubuntu('Chrome'),
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false
    });

    sock.ev.on('creds.update', saveCreds);
    registrarEventosInstancia(sock, numLimpo);

    sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
        if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;

            if (statusCode === DisconnectReason.loggedOut) {
                console.log('[instancia] loggedOut:', numLimpo, '— removendo sessão');
                instancias.delete(numLimpo);
                try { fs.rmSync(pastaSessao, { recursive: true, force: true }); } catch {}
                return;
            }

            if (statusCode === DisconnectReason.connectionReplaced) {
console.log('[instancia] connectionReplaced:', numLimpo, '— outra instância assumiu');
instancias.delete(numLimpo);
return;
}
if (statusCode === DisconnectReason.forbidden || statusCode === DisconnectReason.multideviceMismatch) {
console.log('[instancia] sessão recusada:', numLimpo, statusCode);
instancias.delete(numLimpo);
return;
}
console.log('[instancia] reconectando:', numLimpo, 'status:', statusCode);
setTimeout(() => {
if (!instancias.has(numLimpo)) {
criarSocket(numLimpo).catch(e => console.log('[instancia] erro reconexão:', e.message));
}
}, 3000);
} else if (connection === 'open') {
instancias.set(numLimpo, sock);
console.log('[instancia] conectada:', numLimpo);
}
});
return sock;
}
async function criarInstancia(numero) {
const numLimpo = String(numero).replace(/[^0-9]/g, '');
if (instancias.has(numLimpo)) {
return { erro: 'Esse número já está conectado.' };
}
const pastaSessao = path.join(PASTA_COOKIES, 'sessao_' + numLimpo);
if (!fs.existsSync(pastaSessao)) fs.mkdirSync(pastaSessao, { recursive: true });
const { state, saveCreds } = await useMultiFileAuthState(pastaSessao);
const { version } = await fetchLatestBaileysVersion();
const sock = makeWASocket({
version,
auth: state,
browser: Browsers.ubuntu('Chrome'),
logger: pino({ level: 'silent' }),
printQRInTerminal: false
});
sock.ev.on('creds.update', saveCreds);
registrarEventosInstancia(sock, numLimpo);
let requested = false;
const codigo = await new Promise((resolve, reject) => {
const timeout = setTimeout(() => reject(new Error('timeout ao gerar código')), 30000);
sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
if (!sock.authState.creds.registered && !requested) {
requested = true;
setTimeout(async () => {
try {
const code = await sock.requestPairingCode(numLimpo);
clearTimeout(timeout);
resolve(code);
} catch (e) {
clearTimeout(timeout);
reject(e);
}
}, 2500);
}
if (connection === 'open') {
clearTimeout(timeout);
instancias.set(numLimpo, sock);
console.log('[instancia] conectada após pareamento:', numLimpo);
}
if (connection === 'close') {
const statusCode = lastDisconnect?.error?.output?.statusCode;
if (statusCode === DisconnectReason.loggedOut) {
instancias.delete(numLimpo);
try { fs.rmSync(pastaSessao, { recursive: true, force: true }); } catch {}
return;
}
if (statusCode === DisconnectReason.connectionReplaced) {
instancias.delete(numLimpo);
return;
}
setTimeout(() => {
if (!instancias.has(numLimpo)) {
criarSocket(numLimpo).catch(e => console.log('[instancia] erro reconexão:', e.message));
}
}, 3000);
}
});
});
return { ok: true, codigo, sock };
}
async function reconectarTodas() {
if (!fs.existsSync(PASTA_COOKIES)) return;
const pastas = fs.readdirSync(PASTA_COOKIES).filter(f => f.startsWith('sessao_'));
const sessoesClientes = pastas.filter(f => f !== 'sessao_wolfie');
console.log('[instancias] reconectando', sessoesClientes.length, 'sessões salvas...');
const LOTE = 5;
for (let i = 0; i < sessoesClientes.length; i += LOTE) {
const lote = sessoesClientes.slice(i, i + LOTE);
await Promise.allSettled(lote.map(async (pasta) => {
const numLimpo = pasta.replace('sessao_', '');
if (instancias.has(numLimpo)) return;
const pastaSessao = path.join(PASTA_COOKIES, pasta);
if (!fs.existsSync(path.join(pastaSessao, 'creds.json'))) return;
try {
await criarSocket(numLimpo);
console.log('[instancias] reconectada:', numLimpo);
} catch (e) {
console.log('[instancia] falha ao reconectar', numLimpo, ':', e.message);
}
}));
if (i + LOTE < pastas.length) {
await new Promise(r => setTimeout(r, 2000));
}
}
}
function getInstancia(numero) {
return instancias.get(String(numero).replace(/[^0-9]/g, ''));
}
function listarInstancias() {
return Array.from(instancias.keys());
}
module.exports = { criarInstancia, criarSocket, reconectarTodas, getInstancia, listarInstancias };
