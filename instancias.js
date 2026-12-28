// ========== instancias.js — Gerencia múltiplos números ==========
const makeWASocket = require('@noxstraa/baileys').default;
const { useMultiFileAuthState, DisconnectReason } = require('@noxstraa/baileys');
const pino = require('pino');
const path = require('path');
const fs = require('fs');

const instancias = new Map(); // numero -> sock

async function criarInstancia(numero) {
    const numLimpo = String(numero).replace(/[^0-9]/g, '');
    if (instancias.has(numLimpo)) {
        return { erro: 'Esse número já está conectado.' };
    }

    const pastaSessao = path.join(__dirname, 'cookies', 'sessao_' + numLimpo);
    if (!fs.existsSync(pastaSessao)) fs.mkdirSync(pastaSessao, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(pastaSessao);

    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        autoConnect: false // 🔑 necessário pro pairing code [citation:2]
    });

    sock.ev.on('creds.update', saveCreds);

    // 🔑 Espera o primeiro qr update pra pedir o código [citation:2][citation:5]
    let requested = false;
    const codigo = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('timeout')), 30000);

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
                console.log('[instancia] conectada:', numLimpo);
            }
        });

        await sock.connect();
    });

    return { ok: true, codigo, sock };
}

function getInstancia(numero) {
    return instancias.get(String(numero).replace(/[^0-9]/g, ''));
}

function listarInstancias() {
    return Array.from(instancias.keys());
}

module.exports = { criarInstancia, getInstancia, listarInstancias };