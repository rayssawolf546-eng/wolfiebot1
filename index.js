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
const historicoChavesChat = new Map();
const UPLOAD_TIMEOUT = 120000;
let pediuCodigo = false;

// Servidor HTTP fictício para o Render detectar porta
const PORT = 8080;
http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Wolfie Bot online');
}).listen(PORT, '0.0.0.0', () => {
    console.log('HTTP dummy server on port ' + PORT);
});

// Garante permissão de execução do yt-dlp no Linux
const ytdlpPath = path.join(__dirname, 'yt-dlp');
if (fs.existsSync(ytdlpPath)) {
    try { fs.chmodSync(ytdlpPath, 0o755); } catch {}
}

async function iniciarWolfieBot() {
    const { state, saveCreds } = await useMultiFileAuthState(path.join(__dirname, 'cookies', 'sessao_wolfie'));
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        auth: state,
        browser: Browsers.ubuntu('Chrome'),
        printQRInTerminal: false
    });

    if (!sock.authState.creds.registered && !pediuCodigo) {
        pediuCodigo = true;
        if (!NUMERO_BOT) {
            console.log('❌ NUMERO_BOT não configurado nas variáveis de ambiente do Render');
            process.exit(1);
        }
        setTimeout(async () => {
            try {
                const codigo = await sock.requestPairingCode(NUMERO_BOT.replace(/[^0-9]/g, ''));
                console.log('\n=== CODIGO DE PAREAMENTO: ' + codigo + ' ===\n');
            } catch (err) {
                console.log('Erro ao gerar codigo:', err.message);
                pediuCodigo = false;
            }
        }, 3000);
    }

    sock.ev.on('creds.update', saveCreds);

    // 🔑 Recria os agendamentos salvos ao iniciar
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

      sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const deveReconectar = statusCode !== DisconnectReason.loggedOut;
            console.log('Conexão fechada. statusCode=' + statusCode + ' reconectar=' + deveReconectar);
            if (deveReconectar) setTimeout(() => iniciarWolfieBot(), 2000);
            else console.log('Sessão encerrada (loggedOut). Apague ./sessao_wolfie e pareie novamente.');
        } else if (connection === 'open') {
            pediuCodigo = false;
            console.log('🐺 Wolfie Bot v4 (Por Chat) Online!');
            setInterval(() => verificarAniversarios(sock), 60 * 60 * 1000);
            setTimeout(() => verificarAniversarios(sock), 10000);

            // 🔑 Verifica aluguéis expirados a cada 6 horas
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
} else if (connection === 'open') {
    pediuCodigo = false;
    console.log('🐺 Wolfie Bot v4 (Por Chat) Online!');
    setInterval(() => verificarAniversarios(sock), 60 * 60 * 1000);
    setTimeout(() => verificarAniversarios(sock), 10000);

    // 🔑 Reconecta todas as instâncias salvas
    try {
        const { reconectarTodas } = require('./instancias');
        reconectarTodas().catch(e => console.log('[instancias] erro:', e.message));
    } catch (e) {
        console.log('[instancias] módulo não encontrado:', e.message);
    }

    // 🔑 Verifica aluguéis expirados a cada 6 horas
    setInterval(() => {
        // ... código do aluguel que você já tem ...
    }, 6 * 60 * 60 * 1000);
}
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
                        const aviso = '✏️ *ANTI-EDITAR DETECTADO*\n👤 *Quem:* @' + autor.split('@')[0] + '\n⏰ *Hora:* ' + hora + '\n📜 *Original:* ' + antiga.texto + '\n📝 *Editada:* ' + novoTexto;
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
        if (type !== 'notify' && type !== 'append') return;

        for (const msg of messages) {
            if (!msg?.message) continue;
            const from = msg.key.remoteJid;
            if (!from || from === 'status@broadcast') continue;

            const body = msg.message.conversation
                || msg.message.extendedTextMessage?.text
                || msg.message.imageMessage?.caption
                || msg.message.videoMessage?.caption
                || '';

            const cfg = getChatConfig(from);

            if (msg.key.fromMe) {
                const ehComando = body.startsWith(PREFIXO);
                const ehJogadaVelha = /^[1-9]$/.test(body.trim());
                const jogoAtivo = temJogoAtivo(from);
                const akiAtivo = temAkinatorAtivo(from);
                console.log('[index] fromMe:', JSON.stringify(body), '| comando:', ehComando, '| velha:', ehJogadaVelha, '| jogo:', jogoAtivo, '| aki:', akiAtivo);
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
                const aviso = '✏️ *ANTI-EDITAR DETECTADO*\n👤 *Quem:* @' + sender.split('@')[0] + '\n⏰ *Hora:* ' + hora + '\n📜 *Original:* ' + antiga.texto + '\n📝 *Editada:* ' + novoTexto;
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
                const aviso = '🗑️ *ANTI-APAGAR DETECTADO*\n👤 *Quem:* @' + salva.autor.split('@')[0] + '\n⏰ *Hora:* ' + hora + '\n💬 *Msg:* ' + salva.texto;
                await sock.sendMessage(destino, { text: aviso, mentions: [salva.autor] });
                cacheMensagens.delete(idApagado);
            }
            return;
        }

        const body = bodyPassado !== undefined ? bodyPassado : (msg.message.conversation || msg.message.extendedTextMessage?.text || msg.message.imageMessage?.caption || msg.message.videoMessage?.caption || '');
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
