// ========== instancias.js — Gerencia múltiplos números com reconexão ==========
const makeWASocket = require('@noxstraa/baileys').default;
const { useMultiFileAuthState, DisconnectReason } = require('@noxstraa/baileys');
const pino = require('pino');
const path = require('path');
const fs = require('fs');

const instancias = new Map(); // numero -> sock
const PASTA_COOKIES = path.join(__dirname, 'cookies');

// 🔑 Cria um socket para um número (novo ou existente)
async function criarSocket(numero) {
    const numLimpo = String(numero).replace(/[^0-9]/g, '');
    const pastaSessao = path.join(PASTA_COOKIES, 'sessao_' + numLimpo);

    if (!fs.existsSync(pastaSessao)) fs.mkdirSync(pastaSessao, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(pastaSessao);

    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        autoConnect: false // 🔑 necessário pro pairing code e reconexão automática[citation:3][citation:5]
    });

    sock.ev.on('creds.update', saveCreds);

    // 🔑 Reconexão automática por status code
    sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
        if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;

            if (statusCode === DisconnectReason.loggedOut) {
                console.log('[instancia] loggedOut:', numLimpo, '— removendo sessão');
                instancias.delete(numLimpo);
                // Apaga a pasta pra não tentar reconectar com sessão inválida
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

            // 🔑 Outros códigos: reconecta com backoff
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

    await sock.connect();
    return sock;
}

// 🔑 Cria instância NOVA (usado pelo /desbloq) — gera pairing code
async function criarInstancia(numero) {
    const numLimpo = String(numero).replace(/[^0-9]/g, '');
    if (instancias.has(numLimpo)) {
        return { erro: 'Esse número já está conectado.' };
    }

    const pastaSessao = path.join(PASTA_COOKIES, 'sessao_' + numLimpo);
    if (!fs.existsSync(pastaSessao)) fs.mkdirSync(pastaSessao, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(pastaSessao);
    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        autoConnect: false
    });

    sock.ev.on('creds.update', saveCreds);

    // 🔑 Espera o primeiro qr update pra pedir o código[citation:5][citation:10]
    let requested = false;
    const codigo = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('timeout ao gerar código')), 30000);

        sock.ev.on('connection.update', async ({ qr, connection }) => {
            if (qr && !requested && !sock.authState.creds.registered) {
                requested = true;
                try {
                    const code = await sock.requestPairingCode(numLimpo);
                    clearTimeout(timeout);
                    resolve(code);
                } catch (e) {
                    clearTimeout(timeout);
                    reject(e);
                }
            }
            if (connection === 'open') {
                clearTimeout(timeout);
                instancias.set(numLimpo, sock);
                console.log('[instancia] conectada após pareamento:', numLimpo);
            }
        });

        await sock.connect();
    });

    // 🔑 Registra os listeners de reconexão depois que pareou
    sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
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
        } else if (connection === 'open') {
            instancias.set(numLimpo, sock);
        }
    });

    return { ok: true, codigo, sock };
}

// 🔑 Reconecta TODAS as sessões salvas ao iniciar o bot
async function reconectarTodas() {
    if (!fs.existsSync(PASTA_COOKIES)) return;

    const pastas = fs.readdirSync(PASTA_COOKIES).filter(f => f.startsWith('sessao_'));
    console.log('[instancias] reconectando', pastas.length, 'sessões salvas...');

    // 🔑 Reconecta em lotes pra não sobrecarregar[citation:2]
    const LOTE = 5;
    for (let i = 0; i < pastas.length; i += LOTE) {
        const lote = pastas.slice(i, i + LOTE);
        await Promise.allSettled(lote.map(async (pasta) => {
            const numLimpo = pasta.replace('sessao_', '');
            if (instancias.has(numLimpo)) return;

            const pastaSessao = path.join(PASTA_COOKIES, pasta);
            // 🔑 Só reconecta se a sessão já foi pareada (creds.json existe)
            if (!fs.existsSync(path.join(pastaSessao, 'creds.json'))) return;

            try {
                await criarSocket(numLimpo);
                console.log('[instancias] reconectada:', numLimpo);
            } catch (e) {
                console.log('[instancias] falha ao reconectar', numLimpo, ':', e.message);
            }
        }));

        // 🔑 Delay entre lotes pra evitar reconnect storm[citation:2]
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
