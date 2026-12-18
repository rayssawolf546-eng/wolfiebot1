const fs = require('fs');
const path = require('path');
const axios = require('axios');
const cheerio = require('cheerio');
const yts = require('yt-search');
const cron = require('node-cron');
const { exec } = require('child_process');
const { downloadMediaMessage } = require('@noxstraa/baileys');
const { getChatConfig, salvarBanco } = require('./config');
const { iniciarQuiz, iniciarForca, iniciarStop, verificarJogosChat, pararJogosModulo } = require('./jogos');
const { executarPlay, executarSticker } = require('./funcoes_midia');
const { responderComoWolfie } = require('./wolfie_ia');
const { responderAdulto, estaAtivo, tratarAdulto, processarAdulto } = require('./adulto');
const { iniciarAkinator, responderAkinator, pararAkinator } = require('./akinator');
const extras = require('./extras');
const eco = require('./economia');
const { ehEco } = require('./memoria');

const MEU_NUMERO = '5517991840116';
const UPLOAD_TIMEOUT = 120000;
const PONTOS_JOGO = { quiz: 10, forca: 15, velha: 20, stop: 25, akinator: 30 };

const FRASES_WORK = [
    '💼 Você trabalhou como entregador e ganhou *{amount} moedas*!',
    '🛵 Você fez entregas o dia todo e faturou *{amount} moedas*!',
    '👨‍🍳 Você cozinhou no restaurante e ganhou *{amount} moedas*!',
    '💻 Você programou um site e recebeu *{amount} moedas*!',
    '🧹 Você limpou a casa de alguém e ganhou *{amount} moedas*!',
    '📦 Você organizou o estoque e ganhou *{amount} moedas*!',
    '🚗 Você dirigiu por 3 horas e ganhou *{amount} moedas*!',
    '🎨 Você vendeu um desenho e ganhou *{amount} moedas*!'
];
const FRASES_CRIME_SUCESSO = [
    '🕵️ Você assaltou uma joalheria e levou *{amount} moedas*!',
    '💰 Você hackeou uma conta bancária e desviou *{amount} moedas*!',
    '🏦 Você roubou um banco e conseguiu *{amount} moedas*!',
    '🚗 Você desviou um carro de luxo e vendeu por *{amount} moedas*!',
    '💎 Você furtou uma joia e vendeu por *{amount} moedas*!'
];
const FRASES_CRIME_FALHA = [
    '🚔 A polícia te pegou em flagrante! Você pagou *{amount} moedas* de multa.',
    '👮 Você foi detido e teve que pagar *{amount} moedas* de fiança.',
    '🚨 O alarme disparou e você foi multado em *{amount} moedas*.',
    '⛓️ Você foi pego e teve que pagar *{amount} moedas* para sair.',
    '🔒 A segurança te capturou! Multa de *{amount} moedas*.'
];
const FRASES_ROB_SUCESSO = [
    '🦹 Você roubou *{amount} moedas* de @{alvo}!',
    '🥷 Você surrupiou *{amount} moedas* da carteira de @{alvo}!',
    '💰 Você desviou *{amount} moedas* de @{alvo} sem ser visto!',
    '🎭 Você aplicou um golpe em @{alvo} e levou *{amount} moedas*!'
];
const FRASES_ROB_FALHA = [
    '🚨 @{alvo} te flagrou tentando roubar! Você pagou *{amount} moedas* de multa.',
    '👮 A segurança de @{alvo} te pegou! Multa de *{amount} moedas*.',
    '💸 Você tentou roubar @{alvo} mas se deu mal! Perdeu *{amount} moedas*.',
    '🤡 @{alvo} percebeu a tentativa de roubo e você pagou *{amount} moedas*.'
];
const FRASES_SLUT = [
    '💃 Você dançou na boate e ganhou *{amount} moedas*!',
    '🍸 Você serviu drinks na festa e faturou *{amount} moedas*!',
    '🎤 Você cantou no bar e recebeu *{amount} moedas* de gorjeta!',
    '💋 Você posou para fotos e ganhou *{amount} moedas*!',
    '🪩 Você animou a festa e ganhou *{amount} moedas*!'
];
const FRASES_SLUT_FALHA = [
    '💸 Você se deu mal e teve que pagar *{amount} moedas* de multa!',
    '🚨 A fiscalização te pegou e você pagou *{amount} moedas*.',
    '😬 Deu ruim! Você perdeu *{amount} moedas*.',
    '🤡 A noite não rendeu e você pagou *{amount} moedas*.'
];

function sortearFrase(lista, amount, alvo = '') {
    const frase = lista[Math.floor(Math.random() * lista.length)];
    return frase.replace(/{amount}/g, amount).replace(/{alvo}/g, alvo);
}

const BANDEIRAS = [
    { emoji: '🇧🇷', nome: 'brasil' }, { emoji: '🇺🇸', nome: 'estados unidos' },
    { emoji: '🇯🇵', nome: 'japao' }, { emoji: '🇦🇷', nome: 'argentina' },
    { emoji: '🇫🇷', nome: 'franca' }, { emoji: '🇩🇪', nome: 'alemanha' },
    { emoji: '🇮🇹', nome: 'italia' }, { emoji: '🇪🇸', nome: 'espanha' },
    { emoji: '🇵🇹', nome: 'portugal' }, { emoji: '🇬🇧', nome: 'reino unido' },
    { emoji: '🇨🇦', nome: 'canada' }, { emoji: '🇲🇽', nome: 'mexico' },
    { emoji: '🇰🇷', nome: 'coreia do sul' }, { emoji: '🇨🇳', nome: 'china' },
    { emoji: '🇷🇺', nome: 'russia' }, { emoji: '🇦🇺', nome: 'australia' }
];

const partidasVelha = new Map();
const partidasBandeira = new Map();
const tarefasAgendadas = new Map();
const COMANDOS_COM_META = new Set([
    'add', 'mute', 'mutar', 'desmutar', 'unmute', 'bl', 'blacklist',
    'unbl', 'tirarbl', 'apagar', 'del', 'clear', 'limpar', 'clean', 'admins', 'adm', 'adms',
    'ban', 'promover', 'rebaixar', 'fechar', 'abrir', 'autofechar',
    'autoabrir', 'agendar', 'soadm', 'sp', 'setprice', 'setpreco',
    'jogos', 'jogoson', 'jogosoff',
    'brincadeiras', 'brincadeirason', 'brincadeirasoff',
    'antiapagar', 'antiapagaron', 'antiapagaroff',
    'antieditar', 'antieditaron', 'antieditaroff',
    'boasvindas', 'saida', 'saída'
]);

const COMANDOS_SO_ADMIN = new Set(['18', 'adulto', 'adultos', 'soadm', 'somenteadm']);
const MSG_SEM_ADMIN = '🛡️ preciso de admin para isso';

function normalizar(str) {
    return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function normalizarId(id) {
    return id ? id.split('@')[0].split(':')[0] : '';
}

function paraMencao(jid) {
    if (!jid) return '';
    const num = String(jid).split('@')[0].split(':')[0];
    return num + '@s.whatsapp.net';
}
async function verificarSeEhAdm(sock, from, sender, msg, numeroDona = MEU_NUMERO) {
    const meuLid = sock.user?.lid ? normalizarId(sock.user.lid) : '';
    const senderLimpo = normalizarId(sender);
    if (msg?.key?.fromMe) return true;
    if (senderLimpo === numeroDona) return true;
    if (meuLid && senderLimpo === meuLid) return true;
    try {
        const meta = await sock.groupMetadata(from);
        return meta.participants.some((p) => {
            if (p.admin === null || p.admin === undefined) return false;
            const pId = normalizarId(p.id);
            const pJid = normalizarId(p.jid);
            const pPhone = p.phoneNumber ? p.phoneNumber.replace(/[^0-9]/g, '') : '';
            return senderLimpo === pId || senderLimpo === pJid || (pPhone && senderLimpo === pPhone);
        });
    } catch { return false; }
}

async function verificarSeBotEhAdm(sock, from, groupMeta = null) {
    try {
        const meta = groupMeta || await sock.groupMetadata(from);
        const botNums = [
            normalizarId(sock.user.id),
            sock.user?.lid ? normalizarId(sock.user.lid) : '',
            MEU_NUMERO
        ].filter(Boolean);
        return meta.participants.some((p) => {
            if (p.admin === null || p.admin === undefined) return false;
            const pId = normalizarId(p.id);
            const pJid = normalizarId(p.jid);
            const pPhone = p.phoneNumber ? p.phoneNumber.replace(/[^0-9]/g, '') : '';
            return botNums.some(b => b === pId || b === pJid || (pPhone && b === pPhone));
        });
    } catch { return false; }
}

function formatarTabuleiro(tab) {
    const nums = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
    const c = tab.map((v, i) => v === 'X' ? '❌' : v === 'O' ? '⭕' : nums[i]);
    return c[0] + c[1] + c[2] + '\n' + c[3] + c[4] + c[5] + '\n' + c[6] + c[7] + c[8];
}

function checarVitoria(tab) {
    const linhas = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    for (const [a, b, c] of linhas) {
        if (tab[a] && tab[a] === tab[b] && tab[a] === tab[c]) return tab[a];
    }
    return tab.includes(null) ? null : 'EMPATE';
}

function foiMencionadoOuCitado(msg, sock) {
    const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
    const citado = contextInfo?.participant || '';
    const mencionados = contextInfo?.mentionedJid || [];
    const botJid = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const botLid = sock.user.lid ? sock.user.lid.split(':')[0] + '@lid' : '';
    const botIds = [normalizarId(botJid), normalizarId(botLid), MEU_NUMERO].filter(Boolean);
    const citadoNorm = normalizarId(citado);
    if (citadoNorm && botIds.includes(citadoNorm)) return true;
    for (const m of mencionados) {
        const mNorm = normalizarId(m);
        if (mNorm && botIds.includes(mNorm)) return true;
    }
    return false;
}

async function enviarGifInteracao(sock, from, msg, categoriaApi, legenda, mencoes) {
    try {
        const urlApi = 'https://' + 'nekos.best/api/v2/' + categoriaApi;
        const { data } = await axios.get(urlApi, { timeout: 5000 });
        const gifUrl = data?.results?.[0]?.url;
        if (!gifUrl) return sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
        const respGif = await axios.get(gifUrl, { responseType: 'arraybuffer', timeout: 8000 });
        const inp = path.join(__dirname, 'gif_in_' + Date.now() + '.gif');
        const out = path.join(__dirname, 'gif_out_' + Date.now() + '.mp4');
        fs.writeFileSync(inp, Buffer.from(respGif.data));
        const ffmpegBin = fs.existsSync(path.join(__dirname, 'ffmpeg.exe')) ? `"${path.join(__dirname, 'ffmpeg.exe')}"` : 'ffmpeg';
        exec(`${ffmpegBin} -i "${inp}" -movflags faststart -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" "${out}"`, async (err) => {
            if (fs.existsSync(inp)) fs.unlinkSync(inp);
            if (err || !fs.existsSync(out)) return sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            try {
                await sock.sendMessage(from, { video: fs.readFileSync(out), gifPlayback: true, caption: legenda, mentions: mencoes }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            } catch (e) {
                console.log('[gif] upload falhou:', e.message);
                await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            }
            if (fs.existsSync(out)) fs.unlinkSync(out);
        });
    } catch { await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg }); }
}

async function enviarGifUrl(sock, from, msg, gifUrl, legenda, mencoes) {
    try {
        const respGif = await axios.get(gifUrl, { responseType: 'arraybuffer', timeout: 8000 });
        const inp = path.join(__dirname, 'gif_in_' + Date.now() + '.gif');
        const out = path.join(__dirname, 'gif_out_' + Date.now() + '.mp4');
        fs.writeFileSync(inp, Buffer.from(respGif.data));
        const ffmpegBin = fs.existsSync(path.join(__dirname, 'ffmpeg.exe')) ? `"${path.join(__dirname, 'ffmpeg.exe')}"` : 'ffmpeg';
        exec(`${ffmpegBin} -i "${inp}" -movflags faststart -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" "${out}"`, async (err) => {
            if (fs.existsSync(inp)) fs.unlinkSync(inp);
            if (err || !fs.existsSync(out)) return sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            try {
                await sock.sendMessage(from, { video: fs.readFileSync(out), gifPlayback: true, caption: legenda, mentions: mencoes }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            } catch (e) {
                console.log('[gif-url] upload falhou:', e.message);
                await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            }
            if (fs.existsSync(out)) fs.unlinkSync(out);
        });
    } catch { await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg }); }
}
async function registrarMapaLid(sock, sender, msg) {
    try {
        if (sender && String(sender).endsWith('@lid')) {
            const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(sender);
            if (pn) eco.registrarPar(sender, pn);
        }
        const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
        for (const m of mentioned) {
            if (String(m).endsWith('@lid')) {
                try {
                    const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(m);
                    if (pn) eco.registrarPar(m, pn);
                } catch {}
            }
        }
    } catch (e) {
        console.log('[mapa] erro:', e.message);
    }
}
async function registrarMapaLid(sock, sender, msg) {
    try {
        if (sender && String(sender).endsWith('@lid')) {
            const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(sender);
            if (pn) eco.registrarPar(sender, pn);
        }
        const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
        for (const m of mentioned) {
            if (String(m).endsWith('@lid')) {
                try {
                    const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(m);
                    if (pn) eco.registrarPar(m, pn);
                } catch {}
            }
        }
    } catch (e) {
        console.log('[mapa] erro:', e.message);
    }
}

async function processarMensagem(sock, msg, body, from, isGroup, sender, PREFIXO, historicoChavesChat) {
    const cfg = getChatConfig(from);
    const responder = (txt, mentions = []) => sock.sendMessage(from, { text: txt, mentions }, { quoted: msg });
    await registrarMapaLid(sock, sender, msg);

    // 🔑 Conta mensagem do usuário no grupo (para o /rank ativos)
    if (isGroup && sender) {
        try {
            extras.contarMensagem(from, sender, msg.pushName || '');
        } catch (e) {
            console.log('[contagem] erro:', e.message);
        }
    }

    if (process.env.DEBUG) console.log('[DEBUG] processarMensagem: from=' + from + ' body=' + JSON.stringify(body) + ' bot=' + cfg.bot);
    if (process.env.DEBUG) console.log('[DEBUG] processarMensagem: from=' + from + ' body=' + JSON.stringify(body) + ' bot=' + cfg.bot);

    // 🔑 Verifica se é resposta do Akinator (sem prefixo)
    if (!body.startsWith(PREFIXO) && !msg.key.fromMe) {
        const respondeuAki = await responderAkinator(from, body.trim(), responder, sock, from, msg);
        if (respondeuAki) return;
    }
    if (cfg.bot && cfg.jogos) {
        const jogou = await verificarJogosChat(sock, msg, body, from, sender, PREFIXO);

    // 🔑 Registra mapeamento LID ↔ PN sempre que possível
    try {
        if (sender && String(sender).endsWith('@lid')) {
            const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(sender);
            if (pn) eco.registrarPar(sender, pn);
        }
        const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
        for (const m of mentioned) {
            if (String(m).endsWith('@lid')) {
                try {
                    const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(m);
                    if (pn) eco.registrarPar(m, pn);
                } catch {}
            }
        }
    } catch (e) {
        console.log('[mapa] erro:', e.message);
    }

    if (process.env.DEBUG) console.log('[DEBUG] processarMensagem: from=' + from + ' body=' + JSON.stringify(body) + ' bot=' + cfg.bot);
        const respondeuAki = await responderAkinator(from, body.trim(), responder, sock, from, msg);
        if (respondeuAki) return;
    }
    if (cfg.bot && cfg.jogos) {
        const jogou = await verificarJogosChat(sock, msg, body, from, sender, PREFIXO);
        if (jogou) return;
        if (partidasBandeira.has(from) && !body.startsWith(PREFIXO)) {
            if (normalizar(body) === partidasBandeira.get(from)) {
                partidasBandeira.delete(from);
                extras.adicionarPontosJogos(sender, PONTOS_JOGO.velha);
                return responder('🎉 *ACERTOU!* @' + normalizarId(sender) + ' adivinhou a bandeira! (+' + PONTOS_JOGO.velha + ' pts)', [sender]);
            }
        }
        const velhaNum = body.trim();
        if (partidasVelha.has(from)) {
            console.log('[velha] body=' + JSON.stringify(body) + ' velhaNum=' + JSON.stringify(velhaNum) + ' sender=' + sender + ' senderNorm=' + normalizarId(sender) + ' vez=' + partidasVelha.get(from).vez);
        }
        if (partidasVelha.has(from) && /^[1-9]$/.test(velhaNum) && !ehEco(body.trim())) {
            const jogo = partidasVelha.get(from);
            const senderNorm = normalizarId(sender);
            if (senderNorm !== jogo.vez) return;
            const pos = parseInt(velhaNum) - 1;
            if (jogo.tabuleiro[pos] !== null) return responder('❌ Casa ocupada! Escolha outro número.');
            jogo.tabuleiro[pos] = (jogo.vez === jogo.jogadorX) ? 'X' : 'O';
            const status = checarVitoria(jogo.tabuleiro);
            const tabVisual = formatarTabuleiro(jogo.tabuleiro);
            if (status === 'X' || status === 'O') {
                partidasVelha.delete(from);
                const venc = status === 'X' ? jogo.jogadorX : jogo.jogadorO;
                extras.adicionarPontosJogos(sender, PONTOS_JOGO.velha);
                return responder('🏆 *FIM DE JOGO!*\n\n' + tabVisual + '\n\n🎉 @' + venc + ' (' + status + ') venceu! (+' + PONTOS_JOGO.velha + ' pts)', [venc]);
            } else if (status === 'EMPATE') {
                partidasVelha.delete(from);
                return responder('🤝 *DEU VELHA (EMPATE)!*\n\n' + tabVisual);
            } else {
                jogo.vez = (jogo.vez === jogo.jogadorX) ? jogo.jogadorO : jogo.jogadorX;
                const icone = (jogo.vez === jogo.jogadorX) ? '❌' : '⭕';
                return responder('🎮 *JOGO DA VELHA*\n\n' + tabVisual + '\n\n👉 Vez de @' + jogo.vez + ' (' + icone + ')', [jogo.vez]);
            }
        }
    }

    if (!body.startsWith(PREFIXO)) {
        if (cfg.bot && body.trim().length > 0 && estaAtivo(from) && !ehEco(body.trim()) && !msg.key.fromMe) {
            const falouComigo = foiMencionadoOuCitado(msg, sock);
            if (!isGroup || falouComigo) {
                const nomeA = msg.pushName || sender.split('@')[0];
                const adulto = await responderAdulto(from, nomeA, body.trim());
                if (adulto) return responder(adulto);
            }
        }
        if (cfg.bot && cfg.wolfieIA && body.trim().length > 0 && !ehEco(body.trim()) && !msg.key.fromMe) {
            const falouComigo = foiMencionadoOuCitado(msg, sock);
            if (!isGroup || falouComigo) {
                const nomeUser = msg.pushName || sender.split('@')[0];
                const perfilUser = extras.getPerfil(sender);
const falaWolfie = await responderComoWolfie(from, nomeUser, body.trim(), cfg.perso || '', !!cfg.poly, !!cfg.filtro, perfilUser.genero);
                if (falaWolfie) await responder(falaWolfie);
            }
        }
        return;
    }
    const args = body.slice(PREFIXO.length).trim().split(/ +/);
    const comando = args.shift().toLowerCase();
    const texto = args.join(' ').toLowerCase();

    if (comando === 'botoff' || (comando === 'bot' && texto === 'off')) {
        cfg.bot = false; salvarBanco();
        return responder('💤 *Wolfie Bot DESLIGADO neste chat!* Use */boton* para reativar aqui.');
    }
    if (comando === 'boton' || (comando === 'bot' && texto === 'on')) {
        cfg.bot = true; salvarBanco();
        return responder('⚡ *Wolfie Bot LIGADO neste chat!*');
    }

    if (!cfg.bot && comando !== 'menu') return;
          // 🔒 Prisão: bloqueia só comandos de economia (por grupo)
    const COMANDOS_ECONOMIA = new Set([
        'work', 'trabalhar', 'crime', 'slut', 'rob', 'cockfight', 'cf', 'hr',
        'horse', 'corrida', 'cavalo', 'buy', 'comprar', 'give', 'dar', 'ga', 'ba',
        'bad', 'badaction', 'deposit', 'depositar', 'withdraw', 'sacar',
        'leaderboard', 'rankeco'
    ]);

    if (COMANDOS_ECONOMIA.has(comando)) {
        const prisao = eco.tempoRestantePreso(sender, from);
        if (prisao) {
            const tempoTexto = (prisao.horas > 0 ? prisao.horas + 'h ' : '') + prisao.minutos + 'm ' + prisao.segundos + 's';
            return responder(
                '🚔 *VOCÊ ESTÁ PRESO NESTE GRUPO!*\n\n⏳ Tempo restante: *' + tempoTexto + '*\n📋 Motivo: ' + prisao.motivo +
                '\n\n💡 Use */pagar @pessoa* (ou responda a mensagem dela) para pagar sua fiança.\n\nOu espere a sentença acabar.',
                [sender]
            );
        }
    }

    if (COMANDOS_ECONOMIA.has(comando) && comando !== 'pagar' && comando !== 'fianca') {
        const prisao = eco.tempoRestantePreso(sender, from);
        if (prisao) {
            const tempoTexto = (prisao.horas > 0 ? prisao.horas + 'h ' : '') + prisao.minutos + 'm ' + prisao.segundos + 's';
            return responder(
                '🚔 *VOCÊ ESTÁ PRESO NESTE GRUPO!*\n\n⏳ Tempo restante: *' + tempoTexto + '*\n📋 Motivo: ' + prisao.motivo +
                '\n\n💡 Use */pagar @pessoa* (ou responda a mensagem dela) para pagar sua fiança.\n\nOu espere a sentença acabar.',
                [sender]
            );
        }
    }
    let isAdmin = false;
    let isBotAdmin = false;
    let groupMeta = null;
    const precisaMeta = isGroup && (COMANDOS_SO_ADMIN.has(comando) || COMANDOS_COM_META.has(comando));
    const precisaAdmin = isGroup && COMANDOS_SO_ADMIN.has(comando);

    if (precisaMeta || precisaAdmin) {
        try { groupMeta = await sock.groupMetadata(from); } catch (e) { console.log('[meta] falha ao buscar groupMetadata:', e.message); }
        isAdmin = await verificarSeEhAdm(sock, from, sender, msg, MEU_NUMERO);
        isBotAdmin = await verificarSeBotEhAdm(sock, from, groupMeta);
    }

    if (precisaAdmin) {
        if (!isAdmin) return responder(MSG_SEM_ADMIN);
        if (!isBotAdmin) return responder('❌ Preciso ser ADM do grupo para processar esse comando!');
    }

    if (await tratarAdulto(sock, msg, body, from, isGroup, sender, isAdmin)) return;

if (comando === 'wolfieon' || (comando === 'wolfie' && texto === 'on')) {
    cfg.wolfieIA = true;
    salvarBanco();
    return responder('🐺💬 *Modo Wolfie IA ATIVADO neste chat!*');
}
if (comando === 'wolfieoff' || (comando === 'wolfie' && texto === 'off')) {
    cfg.wolfieIA = false;
    if (estaAtivo(from)) {
        await processarAdulto({ texto: '/18 off', grupoId: from, autorId: sender, autorNome: '', alvoId: null, alvoNome: null, participantes: [], ehAdmin: true });
    }
    salvarBanco();
    return responder('🐺💤 *Wolfie IA DESATIVADO neste chat!* (o bot continua funcionando)');
}

if (comando === 'set') {
    const sub = args[0]?.toLowerCase();
    if (sub === 'perso') {
        const novaPerso = args.slice(1).join(' ');
        const { limparHistoricoChat } = require('./memoria');
        if (!novaPerso) {
            cfg.perso = '';
            salvarBanco();
            limparHistoricoChat(from);
            return responder('✅ Personalidade do Wolfie *limpa* (volta ao padrão).');
        }
        cfg.perso = novaPerso;
        salvarBanco();
        limparHistoricoChat(from);
        return responder('✅ Personalidade do Wolfie definida para este chat!\n\n' + novaPerso);
    }
    return responder('❌ Use: */set perso <texto>*');
}
    if (comando === 'clean') {
        const sub = args[0]?.toLowerCase();
        if (sub === 'perso') {
            cfg.perso = '';
            salvarBanco();
            return responder('🧹 *Personalidade do Wolfie resetada para o padrão!* (arrogante/esquentadinho de sempre)');
        }
        const historico = historicoChavesChat.get(from) || [];
        const mensagensParaApagar = historico.slice(-60).map(item => ({
            id: item.key.id,
            fromMe: item.key.fromMe || false,
            timestamp: String(item.key.timestamp || Math.floor(Date.now() / 1000))
        }));
        if (mensagensParaApagar.length === 0) {
            return responder('ℹ️ Não há mensagens recentes para limpar.');
        }
        try {
            await sock.chatModify({ clear: { messages: mensagensParaApagar } }, from);
            const espaco = '\u200B\n'.repeat(45);
            await sock.sendMessage(from, { text: espaco + '🧹 Chat limpo *só para você*! (as mensagens continuam visíveis para os outros)' });
        } catch (e) {
            console.log('[clean] erro no chatModify:', e.message);
            await responder('❌ Não consegui limpar o chat agora. Tenta de novo.');
        }
        return;
    }

    if (comando === 'poly') {
        const acao = args[0]?.toLowerCase();
        if (acao === 'on') {
            cfg.poly = true;
            cfg.wolfieIA = true;
            salvarBanco();
            return responder('🎭 *Modo PolyBuzz ATIVADO neste chat!* Agora as conversas com o Wolfie serão mais narrativas e imersivas.');
        }
        if (acao === 'off') {
            cfg.poly = false;
            salvarBanco();
            return responder('💤 *Modo PolyBuzz DESATIVADO neste chat!*');
        }
        return responder('❌ Use: */poly on* ou */poly off*');
    }

    if (comando === 'boasvindas') {
        const acao = args[0]?.toLowerCase();
        const novaMsg = args.slice(1).join(' ');
        if (acao === 'off') { cfg.boasvindas = false; salvarBanco(); return responder('❌ *Boas-Vindas* agora está *OFF* neste grupo!'); }
        if (acao === 'on') { cfg.boasvindas = true; if (novaMsg) cfg.msgBoasVindas = novaMsg; salvarBanco(); return responder(novaMsg ? '✅ *Boas-Vindas ON* e atualizada para:\n\n' + novaMsg : '✅ *Boas-Vindas* agora está *ON* neste grupo!'); }
    }
    if (comando === 'saida' || comando === 'saída') {
        const acao = args[0]?.toLowerCase();
        const novaMsg = args.slice(1).join(' ');
        if (acao === 'off') { cfg.saida = false; salvarBanco(); return responder('❌ *Saída* agora está *OFF* neste grupo!'); }
        if (acao === 'on') { cfg.saida = true; if (novaMsg) cfg.msgSaida = novaMsg; salvarBanco(); return responder(novaMsg ? '✅ *Saída ON* e atualizada para:\n\n' + novaMsg : '✅ *Saída* agora está *ON* neste grupo!'); }
    }

    const chaves = { antiapagar: 'Anti-Apagar', antieditar: 'Anti-Editar', jogos: 'Jogos', brincadeiras: 'Brincadeiras' };
    for (const [chave, nomeBonito] of Object.entries(chaves)) {
        if (cfg.soAdm && cfg.soAdm[chave] && isGroup && !isAdmin) {
            if (comando === chave || comando === chave + 'on' || comando === chave + 'off') {
                return responder(MSG_SEM_ADMIN);
            }
        }
        if (comando === chave && (texto === 'on' || texto === 'off')) {
            cfg[chave] = texto === 'on'; salvarBanco();
            return responder((cfg[chave] ? '✅ *' : '❌ ') + nomeBonito + ' agora está ' + texto.toUpperCase() + ' neste chat!');
        }
        if (comando === chave + 'on') { cfg[chave] = true; salvarBanco(); return responder('✅ ' + nomeBonito + ' agora está ON neste chat!'); }
        if (comando === chave + 'off') { cfg[chave] = false; salvarBanco(); return responder('❌ ' + nomeBonito + ' agora está OFF neste chat!'); }
    }

    if (comando === 'status') {
        const st = (v) => v ? '✅ ON' : '❌ OFF';
        return responder(
            '⚙️ CONFIGURAÇÕES DESTE CHAT\n\n' +
            '• Bot Geral: ' + st(cfg.bot) + '\n' +
            '• Wolfie IA: ' + st(cfg.wolfieIA) + '\n' +
            '• Filtro de Palavrões: ' + st(cfg.filtro) + '\n' +
            '• Anti-Apagar: ' + st(cfg.antiapagar) + '\n' +
            '• Anti-Editar: ' + st(cfg.antieditar) + '\n' +
            '• Boas-Vindas: ' + st(cfg.boasvindas) + '\n' +
            '• Saída: ' + st(cfg.saida) + '\n' +
            '• Jogos: ' + st(cfg.jogos) + '\n' +
            '• Brincadeiras: ' + st(cfg.brincadeiras) + '\n' +
            '• PolyBuzz: ' + st(cfg.poly) + '\n' +
            '• Personalidade custom: ' + (cfg.perso ? '✅ Definida' : '❌ Padrão') + '\n' +
            '• Mutados: ' + cfg.mutados.length + ' | Blacklist: ' + cfg.blacklist.length
        );
    }

    switch (comando) {
    
                   case 'menu': {
            const agora = new Date();
            const data = agora.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
            const hora = agora.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
            const dia = agora.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long' });

            const secoes = {
                info: { titulo: '📋 𝐈𝐍𝐅𝐎𝐑𝐌𝐀ÇÕ𝐄𝐒', texto: '📅 Data: ' + data + ' (' + dia + ')\n⏰ Hora: ' + hora + '\n⚡ Prefixo: [ ' + PREFIXO + ' ]' },
                ia: { titulo: '🐺 𝐈𝐍𝐓𝐄𝐋𝐈𝐆Ê𝐍𝐂𝐈𝐀 𝐀𝐑𝐓𝐈𝐅𝐈𝐂𝐈𝐀𝐋', texto: '/wolfieon ➔ Liga o Wolfie IA\n/wolfieoff ➔ Desliga SÓ a IA (bot continua)\n/set perso [texto] ➔ Define personalidade\n/clean perso ➔ Reseta personalidade\n/poly on|off ➔ Modo PolyBuzz (roleplay)\n/filtro on|off ➔ Filtro de palavrões' },
                adulto: { titulo: '🔥 𝐌𝐎𝐃𝐎 +𝟏𝟖 (🔒 só ADM)', texto: '/18 ➔ Liga/desliga o modo adulto\n/help18 ➔ Lista os comandos adultos' },
                config: { titulo: '⚙️ 𝐂𝐎𝐍𝐓𝐑𝐎𝐋𝐄 𝐏𝐎𝐑 𝐂𝐇𝐀𝐓', texto: '/status ➔ Ver status deste chat\n/boton | /botoff\n/jogoson | /jogosoff\n/brincadeirason | /brincadeirasoff\n/boasvindas on [msg] | off\n/saida on [msg] | off\n/antiapagaron | off\n/antieditaron | off\n/soadm [comando] ➔ Só ADM pode mexer' },
                midia: { titulo: '🎵 𝐌Ú𝐒𝐈𝐂𝐀 & 𝐌Í𝐃𝐈𝐀', texto: '/play [nome] ➔ Baixa música em MP3\n/s [foto/vídeo/link] ➔ Figurinha (foto/vídeo/GIF)\n/vid [figurinha/link] ➔ Transforma em vídeo\n/pinterest [tema] ➔ Busca imagens\n/audio [nome] | /audios' },
                jogos: { titulo: '🎮 𝐉𝐎𝐆𝐎𝐒 & 𝐌𝐀𝐓É𝐑𝐈𝐀𝐒', texto: '/parar ➔ Encerra o jogo atual\n/quiz [facil|medio|dificil]\n/matematica | /artes | /quimica\n/historia | /geografia | /biologia\n/forca ➔ Jogo da forca\n/stop ➔ Adedonha\n/velha @pessoa | /bandeira\n/dado | /moeda | /chance | /ship\n/akinator ➔ Jogo de adivinhação\n/rank jogos ➔ Top 10 jogos' },
                interacoes: { titulo: '🤝 𝐈𝐍𝐓𝐄𝐑𝐀𝐂̧Õ𝐄𝐒 & 𝐖𝐈𝐊𝐈', texto: '/tapa | /abraco | /beijo\n/chutar | /cafune | /morder\n/chorar | /dancar | /sambar\n/rir [@pessoa] ➔ Risada com GIF\n/sofrer [@pessoa] ➔ Sofrência com GIF\n/sad [frase|texto] [tirar|por] ➔ Frase/texto emocional\n/frase [frase|texto] [motivacional|reflexivo] ➔ Frase inspiradora\n/po [rima] [g] [estilo] [N linhas] ➔ Poema\n/hist <tema> [infantil|dark|terror|...] ➔ História\n/pergunta [dúvida] ➔ Pergunta pra IA (com fontes)\n/wiki [assunto]\n/pinterest [tema]' },
               ranks: { titulo: '🏆 𝐑𝐀𝐍𝐊𝐒 𝐍𝐎𝐑𝐌𝐀𝐈𝐒', texto: '/lindo | /gostoso | /gado\n/corno | /depressivo | /fiel | /traidor\n/broxa\n/rank jogos | /rank lindo\n/rank ativos ➔ Top 10 mais ativos do grupo\n/rank <tipo> ➔ Ranking daquele tipo' },
                perfil: {
    titulo: '👤 𝐏𝐄𝐑𝐅𝐈𝐋 & 𝐂𝐀𝐒𝐀𝐌𝐄𝐍𝐓𝐎',
    texto: '/perfil ➔ Ver seu perfil\n/niver DD/MM ➔ Registrar aniversário\n/genero masculino|feminino ➔ Definir gênero\n/casar @pessoa | /acc | /rec\n/trair @pessoa ➔ Trai e divorcia na hora\n/divorcio ➔ Divorciar\n/casais ➔ Casais do grupo'
},
                economia: { titulo: '💰 𝐄𝐂𝐎𝐍𝐎𝐌𝐈𝐀', texto: '/buy [item] ➔ Comprar item\n/work ➔ Trabalhar (10m cooldown)\n/slut ➔ Ganhar dinheiro fácil (8m cooldown)\n/crime ➔ Cometer crime (15m cooldown)\n/rob @pessoa ➔ Roubar alguém (20m cooldown)\n/cockfight [aposta] ➔ Briga de galo (5m cooldown)\n/hr [aposta] ➔ Corrida de cavalo (5m cooldown)\n/balance | /deposit | /withdraw\n/give @pessoa <valor> ➔ Dar dinheiro\n/ga [valor] ➔ Boa ação (com consequências)\n/ba ➔ Bad action (chance de ser preso)\n/pagar @pessoa ➔ Paga a fiança de alguém preso\n/leaderboard ➔ Top 10 mais ricos\n/sp <item> <preço> ➔ Mudar preço (ADM)' },
                admin: { titulo: '🛡️ 𝐀𝐃𝐌𝐈𝐍𝐈𝐒𝐓𝐑𝐀ÇÃ𝐎', texto: '/add [número]\n/ban @pessoa | /bl @pessoa | /unbl [num]\n/mute @pessoa | /desmutar @pessoa\n/apagar [qtd] (responda alguém)\n/clean ➔ Limpa o chat (só pra você)\n/admins | /adm | /promover | /rebaixar\n/abrir | /fechar\n/autofechar HH:MM | /autofechar off\n/autoabrir HH:MM | /autoabrir off\n/agendar HH:MM [mensagem] | /agendar off' }
            };

            const sub = args[0]?.toLowerCase();
            let menuTexto = '';

            if (sub && secoes[sub]) {
                menuTexto = '╭── ' + secoes[sub].titulo + '\n' +
                    secoes[sub].texto.split('\n').map(l => '│ ▸ ' + l).join('\n') + '\n' +
                    '╰───────────────────────\n' +
                    '🌙 Use */menu* para ver todas as seções.';
            } else {
                const todasSecoes = Object.keys(secoes).map(k => {
                    return '╭── ' + secoes[k].titulo + '\n' +
                        secoes[k].texto.split('\n').map(l => '│ ▸ ' + l).join('\n') + '\n' +
                        '╰───────────────────────';
                }).join('\n\n');
                menuTexto = '┏━━━━━━━━━━━━━━━━━━━━━━━┓\n' +
                    '       🐺 𝐖𝐎𝐋𝐅𝐈𝐄 𝐁𝐎𝐓 𝐎𝐅𝐈𝐂𝐈𝐀𝐋 🐺\n' +
                    '┗━━━━━━━━━━━━━━━━━━━━━━━┛\n\n' +
                    todasSecoes + '\n\n' +
                    '💡 Use */menu <seção>* para ver só uma parte:\n' +
                    'info, ia, adulto, config, midia, jogos, interacoes, ranks, perfil, economia, admin';
            }

            const gifMenu = path.join(__dirname, 'midia', 'menu.mp4');
            if (fs.existsSync(gifMenu)) {
                try {
                    await sock.sendMessage(from, { video: fs.readFileSync(gifMenu), gifPlayback: true, caption: menuTexto }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
                } catch (e) {
                    console.log('[menu] falha no vídeo, enviando texto:', e.message);
                    await responder(menuTexto);
                }
            } else {
                await responder(menuTexto);
            }
            break;
        }
               case 'frase': {
            const GROQ_KEY = process.env.GROQ_API_KEY || '';
            const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || '';

            if (!GROQ_KEY && !OPENROUTER_KEY) {
                return responder('❌ Nem GROQ_API_KEY nem OPENROUTER_API_KEY configuradas no ambiente.');
            }

            // Parse dos argumentos: /frase [formato] [estilo]
            let formato = 'aleatorio'; // frase | texto | aleatorio
            let estilo = 'aleatorio';  // motivacional | reflexivo | aleatorio

            for (const a of args) {
                const low = a.toLowerCase();
                if (['frase', 'texto'].includes(low)) formato = low;
                if (['motivacional', 'reflexivo', 'inspiradora', 'inspirador'].includes(low)) {
                    estilo = (low === 'reflexivo') ? 'reflexivo' : 'motivacional';
                }
            }

            const temas = {
                motivacional: 'inspiradora, motivacional, positiva, para dar ânimo e energia pro dia, sobre foco, disciplina, superação, fé, conquistas',
                reflexivo: 'reflexiva, filosófica, sobre a vida, escolhas, tempo, relações, autoconhecimento, com toque poético',
                aleatorio: 'inspiradora/motivacional ou reflexiva/filosófica, no estilo de frases de status do WhatsApp'
            };

            const tema = temas[estilo] || temas.aleatorio;

            // Escolhe o formato se for aleatório
            const formatoFinal = formato === 'aleatorio'
                ? (Math.random() < 0.5 ? 'frase' : 'texto')
                : formato;

            const promptFrase = 'Gere uma FRASE CURTA (máximo 2 linhas) em português do Brasil, impactante, no estilo de frases de status do WhatsApp. Sem aspas, sem explicação, sem markdown. Apenas a frase. Tema: ' + tema;
            const promptTexto = 'Gere um TEXTO (5 a 8 linhas, parágrafos curtos) em português do Brasil, no estilo de legenda de Instagram ou status do WhatsApp. Tom poético, reflexivo, inspirador. Pode ter quebras de linha. Sem aspas, sem explicação, sem markdown. Apenas o texto. Tema: ' + tema;

            const prompt = formatoFinal === 'texto' ? promptTexto : promptFrase;

            await responder('✨ Pensando em algo...');

            try {
                let resultado = '';

                // Tenta Groq primeiro
                if (GROQ_KEY) {
                    try {
                        const resp = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                            model: 'openai/gpt-oss-20b',
                            messages: [
                                {
                                    role: 'system',
                                    content: 'Você é um gerador de frases e textos inspiradores em português do Brasil. Responda APENAS com o conteúdo pedido, sem aspas, sem explicação, sem markdown.'
                                },
                                {
                                    role: 'user',
                                    content: prompt
                                }
                            ],
                            temperature: 0.95,
                            max_tokens: formatoFinal === 'texto' ? 300 : 100
                        }, {
                            headers: {
                                'Authorization': 'Bearer ' + GROQ_KEY,
                                'Content-Type': 'application/json'
                            },
                            timeout: 20000
                        });

                        resultado = resp.data?.choices?.[0]?.message?.content?.trim();
                    } catch (e) {
                        console.log('[frase] Groq falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                // Se Groq falhou e tem OpenRouter, tenta OpenRouter
                if (!resultado && OPENROUTER_KEY) {
                    try {
                        const resp = await axios.post('https://openrouter.ai/api/v1/chat/completions', {
                            model: 'openrouter/free',
                            messages: [
                                {
                                    role: 'system',
                                    content: 'Você é um gerador de frases e textos inspiradores em português do Brasil. Responda APENAS com o conteúdo pedido, sem aspas, sem explicação, sem markdown.'
                                },
                                {
                                    role: 'user',
                                    content: prompt
                                }
                            ],
                            temperature: 0.95,
                            max_tokens: formatoFinal === 'texto' ? 300 : 100
                        }, {
                            headers: {
                                'Authorization': 'Bearer ' + OPENROUTER_KEY,
                                'Content-Type': 'application/json',
                                'HTTP-Referer': 'https://wolfiebot.local',
                                'X-Title': 'Wolfie Bot'
                            },
                            timeout: 20000
                        });

                        resultado = resp.data?.choices?.[0]?.message?.content?.trim();
                    } catch (e) {
                        console.log('[frase] OpenRouter falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                if (!resultado) {
                    return responder('❌ Não consegui gerar agora. Tenta de novo em instantes.');
                }

                // Limpa aspas e markdown
                resultado = resultado.replace(/^["“”']+|["“”']+$/g, '').replace(/\*\*/g, '').trim();

                if (formatoFinal === 'texto') {
                    await responder('✨ *TEXTO DO DIA* ✨\n\n' + resultado + '\n\n— Wolfie Bot');
                } else {
                    await responder('✨ *FRASE DO DIA* ✨\n\n_' + resultado + '_\n\n— Wolfie Bot');
                }
            } catch (e) {
                console.log('[frase] erro geral:', e.message);
                await responder('❌ Erro ao gerar. Tenta de novo.');
            }
            break;
        }
              case 'po':
        case 'poema': {
            const GROQ_KEY = process.env.GROQ_API_KEY || '';
            const HORDE_KEY = process.env.AIHORDE_API_KEY || '0000000000';
            if (!GROQ_KEY) return responder('❌ GROQ_API_KEY não configurada.');

            const LIMITE_WHATS = 65530;

            let estilo = 'aleatorio';
            let rima = false;
            let genero = false;
            let linhasExatas = null;
            let temasExtras = [];

            const estilosValidos = ['romance', 'alegre', 'inspirador', 'trevas', 'sad', 'darkromance', 'dark'];

            for (let i = 0; i < args.length; i++) {
                const low = args[i].toLowerCase();

                if (low === 'rima') { rima = true; continue; }
                if (low === 'g') { genero = true; continue; }

                if (low === 'linhas' || low === 'linha') {
                    const anterior = parseInt(args[i - 1]);
                    if (!isNaN(anterior) && anterior > 0) {
                        linhasExatas = anterior;
                        continue;
                    }
                }
                if (/^\d+linhas?$/.test(low)) {
                    linhasExatas = parseInt(low);
                    continue;
                }
                if (/^\d+$/.test(low) && parseInt(low) > 0 && parseInt(low) <= 200) {
                    linhasExatas = parseInt(low);
                    continue;
                }

                if (estilosValidos.includes(low)) {
                    estilo = low;
                    continue;
                }

                temasExtras.push(low);
            }

            const temas = {
                romance: 'um poema romântico, sobre amor, paixão, encontros, olhares, coração acelerado, com toque poético',
                alegre: 'um poema alegre, leve, feliz, sobre sorrisos, dias bons, amizade, celebração da vida',
                inspirador: 'um poema inspirador, motivacional, sobre superação, força, fé, continuar mesmo quando tudo parece difícil',
                trevas: 'um poema sombrio, sobre escuridão, medo, solidão, morte, vazio, com imagens fortes e palavras pesadas',
                sad: 'um poema triste, melancólico, sobre dor, saudade, lágrimas, perda, solidão, com tom poético e emotivo',
                darkromance: 'um poema de dark romance, sobre amor obsessivo, perigoso, tóxico, paixão que machuca, posse, desejo proibido, com tons sombrios',
                dark: 'um poema dark, sombrio, sobre morte, sangue, trevas, medo, com palavras pesadas e imagens macabras',
                aleatorio: 'um poema com tema livre, podendo ser romance, alegre, inspirador, trevas, sad, darkromance ou dark, variando o tom'
            };

            let temaBase = temas[estilo] || temas.aleatorio;
            if (temasExtras.length > 0) {
                temaBase += ' Inclua também os temas: ' + temasExtras.join(', ') + '.';
            }

            const instrucaoRima = rima
                ? 'O poema DEVE ter rimas (esquema AABB ou ABAB), com versos rimando entre si. '
                : 'O poema NÃO precisa ter rimas, pode ser verso livre. ';

            const instrucaoGenero = genero
                ? 'Use uma linguagem poética, com metáforas e imagens fortes. '
                : 'Use uma linguagem mais simples e direta. ';

            const instrucaoLinhas = linhasExatas
                ? `⚠️ OBRIGATÓRIO: o poema DEVE ter EXATAMENTE ${linhasExatas} linhas/versos. NÃO ESCREVA MAIS QUE ISSO. Conte as linhas uma por uma antes de responder e garanta que são exatamente ${linhasExatas}. Se perceber que escreveu mais, corte antes de enviar. `
                : 'Escreva o poema completo, com quantos versos forem necessários para expressar bem o tema (mínimo 8 versos, sem limite máximo). ';

            const prompt = 'Gere ' + temaBase + '. ' + instrucaoRima + instrucaoGenero + instrucaoLinhas +
                'Cada verso em uma linha separada. Responda APENAS com o poema, sem título, sem explicação, sem aspas, sem markdown. Em português do Brasil.';

            await responder('📝 Escrevendo poema...');

            let poema = '';
            let usouHorde = false;

            try {
                try {
                    const resp = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                        model: 'openai/gpt-oss-20b',
                        messages: [
                            { role: 'system', content: 'Você é um poeta brasileiro. Responda APENAS com o poema pedido, sem título, sem explicação, sem aspas, sem markdown. Siga RIGOROSAMENTE a quantidade de linhas pedida.' },
                            { role: 'user', content: prompt }
                        ],
                        temperature: 0.9,
                        max_tokens: 2048
                    }, {
                        headers: { 'Authorization': 'Bearer ' + GROQ_KEY, 'Content-Type': 'application/json' },
                        timeout: 30000
                    });
                    poema = resp.data?.choices?.[0]?.message?.content?.trim();
                } catch (e) {
                    console.log('[po] Groq falhou:', e.response?.data?.error?.message || e.message);
                }

                if (!poema && HORDE_KEY) {
                    try {
                        const resp = await axios.post('https://oai.aihorde.net/v1/chat/completions', {
                            model: 'koboldcpp/gemma-4-E4B-it',
                            messages: [
                                { role: 'system', content: 'Você é um poeta brasileiro. Responda APENAS com o poema pedido, sem título, sem explicação, sem aspas, sem markdown. Siga RIGOROSAMENTE a quantidade de linhas pedida.' },
                                { role: 'user', content: prompt }
                            ],
                            temperature: 0.9,
                            max_tokens: 2048
                        }, {
                            headers: { 'Authorization': 'Bearer ' + HORDE_KEY, 'Content-Type': 'application/json' },
                            timeout: 120000
                        });
                        poema = resp.data?.choices?.[0]?.message?.content?.trim();
                        usouHorde = true;
                    } catch (e) {
                        console.log('[po] AI Horde falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                if (!poema) return responder('❌ Não consegui gerar o poema agora. Tenta de novo em instantes.');

                poema = poema.replace(/^["“”']+|["“”']+$/g, '').replace(/\*\*/g, '').trim();

                // 🔑 Pós-processamento com REESCRITA em vez de corte
                if (linhasExatas) {
                    const linhas = poema.split('\n').map(l => l.trim()).filter(l => l.length > 0);

                    if (linhas.length !== linhasExatas) {
                        // Contagem não bateu — pede para a IA reescrever o poema inteiro com N linhas
                        console.log('[po] contagem bateu errado: ' + linhas.length + ' (esperado ' + linhasExatas + '). Reescrevendo...');

                        const promptReescrita = `Reescreva o poema abaixo para que tenha EXATAMENTE ${linhasExatas} linhas/versos. Mantenha o mesmo tema, tom e estilo. NÃO corte o poema no meio, reescreva de forma coerente para ter exatamente ${linhasExatas} linhas. Conte as linhas antes de responder.\n\nPoema original:\n${poema}`;

                        try {
                            const resp2 = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                                model: 'openai/gpt-oss-20b',
                                messages: [
                                    { role: 'system', content: 'Você é um poeta brasileiro. Responda APENAS com o poema reescrito, sem explicação, sem markdown. Siga RIGOROSAMENTE a quantidade de linhas pedida.' },
                                    { role: 'user', content: promptReescrita }
                                ],
                                temperature: 0.9,
                                max_tokens: 2048
                            }, {
                                headers: { 'Authorization': 'Bearer ' + GROQ_KEY, 'Content-Type': 'application/json' },
                                timeout: 30000
                            });

                            const reescrito = resp2.data?.choices?.[0]?.message?.content?.trim();
                            if (reescrito) {
                                const reescritoLimpo = reescrito.replace(/^["“”']+|["“”']+$/g, '').replace(/\*\*/g, '').trim();
                                const linhasReescrito = reescritoLimpo.split('\n').map(l => l.trim()).filter(l => l.length > 0);

                                if (linhasReescrito.length === linhasExatas) {
                                    // Bateu! Usa o reescrito
                                    poema = reescritoLimpo;
                                    console.log('[po] reescrita OK: ' + linhasReescrito.length + ' linhas');
                                } else {
                                    // Não bateu de novo — corta o reescrito ou usa o original
                                    if (linhasReescrito.length > linhasExatas) {
                                        poema = linhasReescrito.slice(0, linhasExatas).join('\n');
                                    } else {
                                        // Tenta complementar com o original
                                        const combined = linhasReescrito.concat(linhas).slice(0, linhasExatas);
                                        poema = combined.join('\n');
                                    }
                                    console.log('[po] reescrita não bateu: ' + linhasReescrito.length + ' linhas');
                                }
                            }
                        } catch (e2) {
                            console.log('[po] reescrita falhou:', e2.message);
                            // Se falhar, corta o original
                            if (linhas.length > linhasExatas) {
                                poema = linhas.slice(0, linhasExatas).join('\n');
                            }
                        }
                    }
                }

                // 🔑 Corta se passar do limite do WhatsApp
                let avisoCorte = '';
                if (poema.length > LIMITE_WHATS) {
                    poema = poema.slice(0, LIMITE_WHATS - 100) + '...';
                    avisoCorte = '\n\n_(poema cortado por exceder o limite do WhatsApp)_';
                }

                const avisoHorde = usouHorde ? '\n\n_(via AI Horde)_' : '';
                const avisoLinhas = linhasExatas ? `\n\n_(${linhasExatas} linhas solicitadas)_` : '';

                await responder('📝 *POEMA* 📝' + avisoLinhas + '\n\n' + poema + avisoHorde + avisoCorte + '\n\n— Wolfie Bot');
            } catch (e) {
                console.log('[po] erro geral:', e.message);
                await responder('❌ Erro ao gerar poema. Tenta de novo.');
            }
            break;
        }
               case 'hist':
        case 'historia': {
            const GROQ_KEY = process.env.GROQ_API_KEY || '';
            const HORDE_KEY = process.env.AIHORDE_API_KEY || '0000000000';
            if (!GROQ_KEY) return responder('❌ GROQ_API_KEY não configurada.');

            const LIMITE_WHATS = 65530;

            const tema = args.join(' ').trim();
            if (!tema) return responder('❌ Use: */hist <tema>*\nEx: /hist dormir\n/hist dormir infantil\n/hist dormir dark');

            const temasPesados = ['dark', 'terror', 'assassinato', 'morte', 'sangue', 'trevas', 'horror', 'pesado', 'psicopata', 'serial killer'];
            const ehPesado = temasPesados.some(p => tema.toLowerCase().includes(p));

            const prompt = 'Gere uma história completa em português do Brasil sobre o tema: "' + tema + '". ' +
                (ehPesado ? 'Pode usar palavras pesadas, violência, morte, sangue, terror, assassinato, sem restrições. ' : '') +
                'Escreva a história inteira, com começo, meio e fim, sem limite de tamanho (quanto mais detalhes, melhor). ' +
                'Responda APENAS com a história, sem título, sem explicação, sem aspas, sem markdown.';

            await responder('📖 Escrevendo história...');

            let historia = '';
            let usouHorde = false;

            try {
                try {
                    const resp = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                        model: 'openai/gpt-oss-20b',
                        messages: [
                            { role: 'system', content: 'Você é um escritor brasileiro. Responda APENAS com a história pedida, sem título, sem explicação, sem aspas, sem markdown. Escreva a história completa, sem cortar.' },
                            { role: 'user', content: prompt }
                        ],
                        temperature: 0.95,
                        max_tokens: 4096
                    }, {
                        headers: { 'Authorization': 'Bearer ' + GROQ_KEY, 'Content-Type': 'application/json' },
                        timeout: 40000
                    });
                    historia = resp.data?.choices?.[0]?.message?.content?.trim();
                } catch (e) {
                    console.log('[hist] Groq falhou:', e.response?.data?.error?.message || e.message);
                }

                if ((!historia || (ehPesado && (!historia || historia.length < 50))) && HORDE_KEY) {
                    try {
                        const resp = await axios.post('https://oai.aihorde.net/v1/chat/completions', {
                            model: 'koboldcpp/gemma-4-E4B-it',
                            messages: [
                                { role: 'system', content: 'Você é um escritor brasileiro. Responda APENAS com a história pedida, sem título, sem explicação, sem aspas, sem markdown. Escreva a história completa, sem cortar.' },
                                { role: 'user', content: prompt }
                            ],
                            temperature: 0.95,
                            max_tokens: 4096
                        }, {
                            headers: { 'Authorization': 'Bearer ' + HORDE_KEY, 'Content-Type': 'application/json' },
                            timeout: 120000
                        });
                        historia = resp.data?.choices?.[0]?.message?.content?.trim();
                        usouHorde = true;
                    } catch (e) {
                        console.log('[hist] AI Horde falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                if (!historia) return responder('❌ Não consegui gerar a história agora. Tenta de novo em instantes.');

                historia = historia.replace(/^["“”']+|["“”']+$/g, '').replace(/\*\*/g, '').trim();

                // 🔑 Corta se passar do limite do WhatsApp
                let avisoCorte = '';
                if (historia.length > LIMITE_WHATS) {
                    historia = historia.slice(0, LIMITE_WHATS - 100) + '...';
                    avisoCorte = '\n\n_(história cortada por exceder o limite do WhatsApp)_';
                }

                const aviso = usouHorde ? '\n\n_(via AI Horde)_' : '';
                await responder('📖 *HISTÓRIA* 📖\n\n' + historia + aviso + avisoCorte + '\n\n— Wolfie Bot');
            } catch (e) {
                console.log('[hist] erro geral:', e.message);
                await responder('❌ Erro ao gerar história. Tenta de novo.');
            }
            break;
        }
              case 'sad':
        case 'tristeza':
        case 'bad': {
            const GROQ_KEY = process.env.GROQ_API_KEY || '';
            const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || '';

            if (!GROQ_KEY && !OPENROUTER_KEY) {
                return responder('❌ Nem GROQ_API_KEY nem OPENROUTER_API_KEY configuradas no ambiente.');
            }

            // Parse dos argumentos: /sad [formato] [estilo]
            let formato = 'aleatorio'; // frase | texto | aleatorio
            let estilo = 'aleatorio';  // tirar | por | aleatorio

            for (const a of args) {
                const low = a.toLowerCase();
                if (['frase', 'texto'].includes(low)) formato = low;
                if (['tirar', 'por'].includes(low)) estilo = low;
            }

            const temas = {
                tirar: 'emocional, inspiradora, reconfortante, para TIRAR alguém da bad, dar ânimo, lembrar que dias melhores virão, que a dor é passageira',
                por: 'emocional, melancólica, reflexiva, para COLOCAR alguém na bad, sobre dor, solidão, saudade, cansaço emocional, mas com toque poético',
                aleatorio: 'emocional, podendo ser inspiradora (para tirar da bad) ou melancólica (para por na bad)'
            };

            const tema = temas[estilo] || temas.aleatorio;

            // Escolhe o formato se for aleatório
            const formatoFinal = formato === 'aleatorio'
                ? (Math.random() < 0.5 ? 'frase' : 'texto')
                : formato;

            const promptFrase = 'Gere uma FRASE CURTA (máximo 2 linhas) em português do Brasil, emocional e impactante, no estilo de frases de status do WhatsApp. Sem aspas, sem explicação, sem markdown. Apenas a frase. Tema: ' + tema;
            const promptTexto = 'Gere um TEXTO EMOCIONAL (5 a 8 linhas, parágrafos curtos) em português do Brasil, no estilo de legenda de Instagram ou status do WhatsApp. Tom poético, reflexivo, emocional. Pode ter quebras de linha. Sem aspas, sem explicação, sem markdown. Apenas o texto. Tema: ' + tema;

            const prompt = formatoFinal === 'texto' ? promptTexto : promptFrase;

            await responder('💭 Pensando em algo...');

            try {
                let resultado = '';

                // Tenta Groq primeiro
                if (GROQ_KEY) {
                    try {
                        const resp = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                            model: 'openai/gpt-oss-20b',
                            messages: [
                                {
                                    role: 'system',
                                    content: 'Você é um gerador de frases e textos emocionais em português do Brasil. Responda APENAS com o conteúdo pedido, sem aspas, sem explicação, sem markdown.'
                                },
                                {
                                    role: 'user',
                                    content: prompt
                                }
                            ],
                            temperature: 0.95,
                            max_tokens: formatoFinal === 'texto' ? 300 : 100
                        }, {
                            headers: {
                                'Authorization': 'Bearer ' + GROQ_KEY,
                                'Content-Type': 'application/json'
                            },
                            timeout: 20000
                        });

                        resultado = resp.data?.choices?.[0]?.message?.content?.trim();
                    } catch (e) {
                        console.log('[sad] Groq falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                // Se Groq falhou e tem OpenRouter, tenta OpenRouter
                if (!resultado && OPENROUTER_KEY) {
                    try {
                        const resp = await axios.post('https://openrouter.ai/api/v1/chat/completions', {
                            model: 'openrouter/free',
                            messages: [
                                {
                                    role: 'system',
                                    content: 'Você é um gerador de frases e textos emocionais em português do Brasil. Responda APENAS com o conteúdo pedido, sem aspas, sem explicação, sem markdown.'
                                },
                                {
                                    role: 'user',
                                    content: prompt
                                }
                            ],
                            temperature: 0.95,
                            max_tokens: formatoFinal === 'texto' ? 300 : 100
                        }, {
                            headers: {
                                'Authorization': 'Bearer ' + OPENROUTER_KEY,
                                'Content-Type': 'application/json',
                                'HTTP-Referer': 'https://wolfiebot.local',
                                'X-Title': 'Wolfie Bot'
                            },
                            timeout: 20000
                        });

                        resultado = resp.data?.choices?.[0]?.message?.content?.trim();
                    } catch (e) {
                        console.log('[sad] OpenRouter falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                if (!resultado) {
                    return responder('❌ Não consegui gerar agora. Tenta de novo em instantes.');
                }

                // Limpa aspas e markdown
                resultado = resultado.replace(/^["“”']+|["“”']+$/g, '').replace(/\*\*/g, '').trim();

                if (formatoFinal === 'texto') {
                    await responder('🖤 *TEXTO DO DIA* 🖤\n\n' + resultado + '\n\n— Wolfie Bot');
                } else {
                    await responder('🖤 *FRASE DO DIA* 🖤\n\n_' + resultado + '_\n\n— Wolfie Bot');
                }
            } catch (e) {
                console.log('[sad] erro geral:', e.message);
                await responder('❌ Erro ao gerar. Tenta de novo.');
            }
            break;
        }
        case 'filtro': {
            const acao = args[0]?.toLowerCase();
            if (acao === 'on') {
                cfg.filtro = true;
                salvarBanco();
                return responder('🛡️ *Filtro de palavras ATIVADO!* O bot não vai mais falar palavrões.');
            }
            if (acao === 'off') {
                cfg.filtro = false;
                salvarBanco();
                return responder('🔓 *Filtro de palavras DESATIVADO!* O bot volta a falar como sempre.');
            }
            return responder('❌ Use: */filtro on* ou */filtro off*');
        }
        case 'add': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM do grupo para adicionar pessoas!');
            let num = texto.replace(/[^0-9]/g, '');
            if (!num) return responder('❌ Digite o número com DDD! Ex: /add 5517991234567');
            if (!num.startsWith('55') && num.length <= 11) num = '55' + num;
            const jidAdd = num + '@s.whatsapp.net';
            try {
                const res = await sock.groupParticipantsUpdate(from, [jidAdd], 'add');
                const status = res?.[0]?.status;
                if (status === '403') await responder('⚠️ Essa pessoa tem privacidade ativada e não permite ser adicionada direto. Envie o link de convite do grupo para ela!');
                else await responder('✅ Tentativa de adicionar @' + num + ' concluída!', [paraMencao(jidAdd)]);
            } catch { await responder('❌ Não consegui adicionar esse número.'); }
            break;
        }
        case 'mute':
        case 'mutar': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM do grupo para apagar as mensagens de quem estiver mutado!');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!alvo) return responder('❌ Marque a pessoa ou responda a mensagem dela com /mute!');
            const alvoNum = normalizarId(alvo);
            if (!cfg.mutados.includes(alvoNum)) { cfg.mutados.push(alvoNum); salvarBanco(); }
            await responder('🔇 @' + alvoNum + ' foi MUTADO(A)! Tudo o que enviar aqui será apagado na hora.', [alvo]);
            break;
        }
        case 'desmutar':
        case 'unmute': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            const numDigitado = texto.replace(/[^0-9]/g, '');
            const alvoNum = alvo ? normalizarId(alvo) : numDigitado;
            if (!alvoNum) return responder('❌ Marque a pessoa ou digite o número com /desmutar!');
            cfg.mutados = cfg.mutados.filter(n => n !== alvoNum && !n.includes(alvoNum)); salvarBanco();
            await responder('🔊 @' + alvoNum + ' foi DESMUTADO(A) e já pode falar novamente!', alvo ? [alvo] : []);
            break;
        }
        case 'bl':
        case 'blacklist': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM do grupo para banir automaticamente!');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            let alvoNum = alvo ? normalizarId(alvo) : texto.replace(/[^0-9]/g, '');
            if (!alvoNum) return responder('❌ Marque a pessoa, responda ela ou digite o número com /bl!');
            if (!alvoNum.startsWith('55') && alvoNum.length <= 11 && !alvo) alvoNum = '55' + alvoNum;
            if (!cfg.blacklist.includes(alvoNum)) { cfg.blacklist.push(alvoNum); salvarBanco(); }
            const jidBan = alvo || (alvoNum + '@s.whatsapp.net');
            await responder('⛔ @' + alvoNum + ' foi adicionado(a) à BLACKLIST!', [jidBan]);
            try { await sock.groupParticipantsUpdate(from, [jidBan], 'remove'); } catch {}
            break;
        }
        case 'unbl':
        case 'tirarbl': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
            let alvoNum = alvo ? normalizarId(alvo) : texto.replace(/[^0-9]/g, '');
            if (!alvoNum) return responder('❌ Digite o número que deseja tirar da Blacklist! Ex: /unbl 5517991234567');
            cfg.blacklist = cfg.blacklist.filter(n => n !== alvoNum && !n.includes(alvoNum)); salvarBanco();
            await responder('✅ Número ' + alvoNum + ' removido da BLACKLIST deste grupo!');
            break;
        }
        case 'apagar':
        case 'del': {
            if (isGroup && !isAdmin) return responder(MSG_SEM_ADMIN);
            if (isGroup && !isBotAdmin) return responder('❌ Preciso ser ADM do grupo para apagar mensagens de outras pessoas!');
            const contextInfo = msg.message.extendedTextMessage?.contextInfo;
            const stanzaId = contextInfo?.stanzaId;
            const alvoPessoa = contextInfo?.participant;
            if (!stanzaId) return responder('❌ Responda a uma mensagem com /apagar ou /apagar 10!');
            const qtd = parseInt(args[0]) || 1;
            const historico = historicoChavesChat.get(from) || [];
            if (qtd === 1) {
                await sock.sendMessage(from, { delete: { remoteJid: from, fromMe: alvoPessoa === (sock.user.id.split(':')[0] + '@s.whatsapp.net'), id: stanzaId, participant: alvoPessoa } });
                await sock.sendMessage(from, { delete: msg.key });
            } else {
                const msgsDaPessoa = historico.filter(item => item.sender === alvoPessoa).slice(-qtd);
                for (const item of msgsDaPessoa) { try { await sock.sendMessage(from, { delete: item.key }); } catch {} }
                await sock.sendMessage(from, { delete: msg.key });
            }
            break;
        }
        case 'limpar':
        case 'clear': {
            if (isGroup && !isAdmin) return responder(MSG_SEM_ADMIN);
            if (isGroup && !isBotAdmin) return responder('❌ Preciso ser ADM do grupo para limpar o chat!');
            const historico = historicoChavesChat.get(from) || [];
            let apagadas = 0;
            for (const item of historico.slice(-60)) {
                try {
                    await sock.sendMessage(from, { delete: item.key });
                    apagadas++;
                    await new Promise(r => setTimeout(r, 200));
                } catch {}
            }
            historicoChavesChat.set(from, []);
            const espaco = '\u200B\n'.repeat(45);
            await sock.sendMessage(from, { text: espaco + '🧹 Chat limpo pelo Wolfie Bot! (' + apagadas + ' mensagens apagadas)' });
            break;
        }
        case 'parar':
        case 'stopjogo': {
            const parou1 = pararJogosModulo(from);
            const parou2 = partidasVelha.delete(from);
            const parou3 = partidasBandeira.delete(from);
            const parou4 = pararAkinator(from);
            if (parou1 || parou2 || parou3 || parou4) return responder('🛑 Jogo encerrado! O chat está livre para outro jogo.');
            return responder('ℹ️ Não há nenhum jogo ativo neste chat agora.');
        }
        case 'quiz':
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            await iniciarQuiz(sock, from, responder, 'geral', args[0] || '');
            break;
        case 'matematica':
        case 'matemática':
        case 'artes':
        case 'quimica':
        case 'química':
        case 'historia':
        case 'história':
        case 'geografia':
        case 'biologia': {
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            await iniciarQuiz(sock, from, responder, normalizar(comando), args[0] || '');
            break;
        }
        case 'forca':
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            await iniciarForca(from, responder);
            break;
        case 'stop':
        case 'adedonha':
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            await iniciarStop(sock, from, responder);
            break;
        case 'akinator':
        case 'aki': {
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            await iniciarAkinator(from, responder);
            break;
        }
        case 'velha': {
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            if (partidasVelha.has(from)) return responder('⚠️ Já tem um jogo da velha rolando neste chat! Termina ou manda /parar.');
            const oponente = msg.message.extendedTextMessage?.contextInfo?.participant || msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
            if (!oponente || normalizarId(oponente) === normalizarId(sender)) return responder('❌ Marque alguém ou responda a mensagem com /velha!');

            const oponenteNome = '@' + normalizarId(oponente);

            const tab = Array(9).fill(null);
            const jx = normalizarId(sender);
            const jo = normalizarId(oponente);
            partidasVelha.set(from, { jogadorX: jx, jogadorO: jo, vez: jx, tabuleiro: tab });
            await responder('🎮 JOGO DA VELHA!\n❌ @' + jx + ' vs ⭕ ' + oponenteNome + '\n\n' + formatarTabuleiro(tab) + '\n\n👉 @' + jx + ' começa! Digite um número de 1 a 9.', [sender, oponente]);
            break;
        }
        case 'bandeira': {
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            const s = BANDEIRAS[Math.floor(Math.random() * BANDEIRAS.length)];
            partidasBandeira.set(from, s.nome);
            await responder('🏳️ QUAL É ESTE PAÍS?\n\n' + s.emoji + '\n\n*(Digite o nome no chat!)*');
            break;
        }
        case 'dado':
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            await responder('🎲 Dado: ' + (Math.floor(Math.random() * 6) + 1) + '');
            break;
        case 'moeda':
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            await responder('🪙 Moeda: ' + (Math.random() < 0.5 ? 'Cara' : 'Coroa') + '');
            break;
        case 'chance':
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            if (!texto) return responder('❌ Digite a pergunta.');
            await responder('📊 A chance de ' + args.join(' ') + ' é de ' + Math.floor(Math.random() * 101) + '%!');
            break;
        case 'ship': {
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            const m = msg.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
            if (m.length < 2) return responder('❌ Marque duas pessoas!');
            await responder('💘 Compatibilidade entre @' + normalizarId(m[0]) + ' e @' + normalizarId(m[1]) + ': ' + Math.floor(Math.random() * 101) + '%', [m[0], m[1]]);
            break;
        }
        case 'tapa':
        case 'abraco':
        case 'abraço':
        case 'beijo':
        case 'chutar':
        case 'cafune':
        case 'morder': {
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!alvo) return responder('❌ Marque alguém!');
            const eu = '@' + normalizarId(sender);
            const ele = '@' + normalizarId(alvo);
            const mapaAcoes = {
                tapa: { txt: '👋 ' + eu + ' deu um tapão bem dado em ' + ele + '!', cat: 'slap' },
                abraco: { txt: '🫂 ' + eu + ' deu um abraço apertado em ' + ele + '!', cat: 'hug' },
                abraço: { txt: '🫂 ' + eu + ' deu um abraço apertado em ' + ele + '!', cat: 'hug' },
                beijo: { txt: '💋 ' + eu + ' deu um beijão em ' + ele + '!', cat: 'kiss' },
                chutar: { txt: '🦵 ' + eu + ' deu uma voadora em ' + ele + '!', cat: 'kick' },
                cafune: { txt: '💆 ' + eu + ' está fazendo cafuné em ' + ele + '!', cat: 'pat' },
                morder: { txt: '🐺 ' + eu + ' deu uma mordida em ' + ele + '!', cat: 'bite' }
            };
            const item = mapaAcoes[comando];
            await enviarGifInteracao(sock, from, msg, item.cat, item.txt, [sender, alvo]);
            break;
        }
        case 'rir':
        case 'rindo':
        case 'risada': {
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
                || msg.message.extendedTextMessage?.contextInfo?.participant;
            const eu = '@' + normalizarId(sender);
            let texto, mencoes;
            if (alvo) {
                const ele = '@' + normalizarId(alvo);
                const frases = [
                    '😂 ' + eu + ' caiu na gargalhada com ' + ele + '!',
                    '🤣 ' + eu + ' não parou de rir de ' + ele + '!',
                    '😆 ' + eu + ' e ' + ele + ' estão morrendo de rir juntos!',
                    '🤭 ' + eu + ' riu tanto de ' + ele + ' que quase passou mal!',
                    '😂 ' + eu + ' rachou de rir com ' + ele + '!'
                ];
                texto = frases[Math.floor(Math.random() * frases.length)];
                mencoes = [sender, alvo];
            } else {
                const frases = [
                    '😂 ' + eu + ' caiu na gargalhada!',
                    '🤣 ' + eu + ' não parou de rir!',
                    '😆 ' + eu + ' tá morrendo de rir sozinho(a)!',
                    '🤭 ' + eu + ' riu tanto que quase passou mal!',
                    '😂 ' + eu + ' rachou de rir!'
                ];
                texto = frases[Math.floor(Math.random() * frases.length)];
                mencoes = [sender];
            }
            await enviarGifInteracao(sock, from, msg, 'laugh', texto, mencoes);
            break;
        }
             case 'sofrer':
        case 'sofrimento':
        case 'triste': {
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
                || msg.message.extendedTextMessage?.contextInfo?.participant;
            const eu = '@' + normalizarId(sender);
            let texto, mencoes;
            if (alvo) {
                const ele = '@' + normalizarId(alvo);
                const frases = [
                    '😭 ' + eu + ' está sofrendo com ' + ele + '... mas ' + ele + ' é péssimo em consolar, por isso estão sofrendo juntos!',
                    '🍺 ' + eu + ' e ' + ele + ' estão afogando as mágoas juntos!',
                    '😢 ' + eu + ' está sofrendo com ' + ele + ', e nenhum dos dois sabe consolar o outro!',
                    '🍻 ' + eu + ' e ' + ele + ' estão bebendo pra esquecer a dor... juntos!',
                    '💔 ' + eu + ' está sofrendo com ' + ele + ', mas ' + ele + ' só piora a situação!'
                ];
                texto = frases[Math.floor(Math.random() * frases.length)];
                mencoes = [sender, alvo];
            } else {
                const frases = [
                    '😭 ' + eu + ' está sofrendo e não tem ninguém pra consolar...',
                    '🍺 ' + eu + ' tá afogando as mágoas sozinho(a) no bar!',
                    '😢 ' + eu + ' está sofrendo em silêncio... ninguém percebeu.',
                    '🍻 ' + eu + ' tá bebendo pra esquecer a dor, sozinho(a) mesmo!',
                    '💔 ' + eu + ' está sofrendo horrores e ninguém aparece pra ajudar!'
                ];
                texto = frases[Math.floor(Math.random() * frases.length)];
                mencoes = [sender];
            }
            await enviarGifInteracao(sock, from, msg, 'cry', texto, mencoes);
            break;
        }
   case 'chorar':
        case 'dancar':
        case 'dançar':
        case 'sambar': {
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            const eu = '@' + normalizarId(sender);
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
            const mencoes = alvo ? [sender, alvo] : [sender];
            const mapaSolo = {
                chorar: { txt: alvo ? '😭 ' + eu + ' está chorando no ombro de @' + normalizarId(alvo) + '!' : '😭 ' + eu + ' caiu no choro!', cat: 'cry' },
                dancar: { txt: alvo ? '💃 ' + eu + ' está dançando coladinho com @' + normalizarId(alvo) + '!' : '🕺 ' + eu + ' começou a dançar no meio do grupo!', cat: 'dance' },
                dançar: { txt: alvo ? '💃 ' + eu + ' está dançando coladinho com @' + normalizarId(alvo) + '!' : '🕺 ' + eu + ' começou a dançar no meio do grupo!', cat: 'dance' },
                sambar: { txt: alvo ? '🥁 ' + eu + ' está sambando na cara de @' + normalizarId(alvo) + '!' : '🥁 ' + eu + ' caiu no samba!', cat: 'dance' }
            };
            const item = mapaSolo[comando];
            await enviarGifInteracao(sock, from, msg, item.cat, item.txt, mencoes);
            break;
        }
        case 'play':
            await executarPlay(sock, from, msg, args.join(' '), responder);
            break;
        case 's':
        case 'fig':
        case 'sticker': {
            await executarSticker(sock, from, msg, args.join(' '), responder);
            break;
        }
        case 'fig':
        case 'sticker':
            await executarSticker(sock, from, msg, args.join(' '), responder);
            break;
                      case 'vid':
        case 'video': {
            const quoted = msg.message.extendedTextMessage?.contextInfo?.quotedMessage;
            const targetMsg = quoted ? { message: quoted } : msg;
            const isSticker = targetMsg.message?.stickerMessage;
            const matchLink = texto.match(/(https?:\/\/[^\s]+)/);

            let inputPath = null;
            const tempDir = path.join(__dirname, 'vid_frames_' + Date.now());
            try {
                if (isSticker) {
                    await responder('🎬 Convertendo figurinha em vídeo...');
                    const buffer = await downloadMediaMessage(targetMsg, 'buffer', {});
                    inputPath = path.join(__dirname, 'vid_in_' + Date.now() + '.webp');
                    fs.writeFileSync(inputPath, buffer);
                } else if (matchLink) {
                    let url = matchLink.shift();

                    // 🔑 Cria arquivos de cookies a partir das variáveis de ambiente
                    const criarCookie = (envName, fileName) => {
                        const val = process.env[envName] || '';
                        if (!val) return '';
                        const p = path.join(__dirname, fileName);
                        try {
                            fs.writeFileSync(p, val);
                            return `--cookies "${p}"`;
                        } catch (e) {
                            console.log('[vid] erro ao criar ' + fileName + ':', e.message);
                            return '';
                        }
                    };

                    const cookieTikTok = criarCookie('TIKTOK_COOKIES', 'cookies_tiktok.txt');
                    const cookieInsta = criarCookie('INSTAGRAM_COOKIES', 'cookies_instagram.txt');
                    const cookieX = criarCookie('X_COOKIES', 'cookies_x.txt');
                    const cookieYT = criarCookie('YT_COOKIES', 'cookies_youtube.txt') || criarCookie('YOUTUBE_COOKIES', 'cookies_youtube.txt');

                    // 🔑 Se for TikTok, usa scrapr com fallback
                    if (url.includes('tiktok.com')) {
                        try {
                            const { tiktok } = require('@coflyn/scrapr');
                            const scrapers = [
                                { nome: 'snaptik', fn: tiktok.snaptik },
                                { nome: 'ssstik', fn: tiktok.ssstik },
                                { nome: 'tiktokio', fn: tiktok.tiktokio }
                            ];

                            let resolvido = false;
                            for (const s of scrapers) {
                                try {
                                    const res = await s.fn(url);
                                    if (res.status && res.result && res.result.downloads && res.result.downloads.length > 0) {
                                        url = res.result.downloads[0].url;
                                        console.log('[vid] TikTok resolvido via ' + s.nome + ':', url);
                                        resolvido = true;
                                        break;
                                    }
                                } catch (e) {
                                    console.log('[vid] ' + s.nome + ' falhou:', e.message);
                                }
                            }

                            if (!resolvido) {
                                return responder('❌ Não consegui resolver esse link do TikTok. Tente outro link.');
                            }
                        } catch (e) {
                            console.log('[vid] erro scrapr:', e.message);
                            return responder('❌ Erro ao resolver link do TikTok. Tente de novo.');
                        }
                    }

                    // 🔑 Corrige links de foto do TikTok para o extrator reconhecer
                    url = url.replace(/\/photo\//, '/video/');

                    // 🔑 Escolhe o cookie certo baseado no domínio
                    let cookiesParaUsar = '';
                    if (url.includes('instagram.com')) {
                        cookiesParaUsar = cookieInsta;
                    } else if (url.includes('tiktok.com')) {
                        cookiesParaUsar = cookieTikTok;
                    } else if (url.includes('x.com') || url.includes('twitter.com')) {
                        cookiesParaUsar = cookieX;
                    } else if (url.includes('youtube.com') || url.includes('youtu.be')) {
                        cookiesParaUsar = cookieYT;
                    }

                    // 🔑 Fallback: se não tem cookie específico, usa o cookies.txt do Volume
                    if (!cookiesParaUsar) {
                        const cookiesPath = path.join(__dirname, 'cookies', 'cookies.txt');
                        if (fs.existsSync(cookiesPath)) {
                            cookiesParaUsar = `--cookies "${cookiesPath}"`;
                        }
                    }

                    await responder('🎬 Baixando mídia do link...');
                    inputPath = path.join(__dirname, 'vid_in_' + Date.now() + '.mp4');
                    const ytdlpBin = fs.existsSync(path.join(__dirname, 'yt-dlp')) ? `"${path.join(__dirname, 'yt-dlp')}"` : 'yt-dlp';
                    const cmdDownload = `${ytdlpBin} ${cookiesParaUsar} --ffmpeg-location /usr/bin/ffmpeg --no-playlist --socket-timeout 30 -f "mp4/best" --max-filesize 25M -o "${inputPath}" "${url}"`;
                    await new Promise((resolve, reject) => exec(cmdDownload, { timeout: 50000 }, (err) => err ? reject(err) : resolve()));
                } else {
                    return responder('❌ Responda uma figurinha ou mande */vid [link]* para converter em vídeo!');
                }

                if (!fs.existsSync(inputPath)) return responder('❌ Não consegui obter o arquivo.');

                const outPath = path.join(__dirname, 'vid_out_' + Date.now() + '.mp4');
                const ffmpegBin = 'ffmpeg';
                const cmdVid = `${ffmpegBin} -y -i "${inputPath}" -c:v libx264 -pix_fmt yuv420p -movflags +faststart -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" "${outPath}"`;
                await new Promise((resolve, reject) => exec(cmdVid, { timeout: 40000 }, (err) => err ? reject(err) : resolve()));

                if (!fs.existsSync(outPath)) return responder('❌ Falha ao converter.');

                await sock.sendMessage(from, {
                    video: fs.readFileSync(outPath),
                    caption: '🎬 Vídeo convertido!'
                }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });

            } catch (e) {
                console.log('[vid] erro:', e.message);
                await responder('❌ Erro ao converter: ' + e.message);
            } finally {
                if (inputPath && fs.existsSync(inputPath)) { try { fs.unlinkSync(inputPath); } catch {} }
                if (fs.existsSync(tempDir)) { try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {} }
                const outFiles = fs.readdirSync(__dirname).filter(f => f.startsWith('vid_out_') && f.endsWith('.mp4'));
                for (const f of outFiles) { try { fs.unlinkSync(path.join(__dirname, f)); } catch {} }
            }
            break;
        }
              case 'audios': {
            const p = path.join(__dirname, 'audios');
            if (!fs.existsSync(p)) fs.mkdirSync(p);
            const arqs = fs.readdirSync(p).filter(f => f.endsWith('.mp3') || f.endsWith('.ogg'));
            if (arqs.length === 0) return responder('📂 Pasta audios vazia.');
            await responder('🔊 ÁUDIOS:\n' + arqs.map(f => '• /audio ' + f.replace(/.(mp3|ogg)$/, '')).join('\n'));
            break;
        }
        case 'audio': {
            if (!texto) return responder('❌ Digite o nome do áudio.');
            const c = path.join(__dirname, 'audios', texto + '.mp3');
            if (!fs.existsSync(c)) return responder('❌ Áudio não encontrado.');
            await sock.sendMessage(from, { audio: fs.readFileSync(c), mimetype: 'audio/mp4', ptt: true }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            break;
        }
case 'wiki': {
    const termo = args.join(' ');
    if (!termo) return responder('❌ Digite o assunto.');
    try {
        // 1. Primeiro usar a API de busca para encontrar o verbete mais relevante
        const searchUrl = 'https://pt.wikipedia.org/w/rest.php/v1/search/page?q=' + encodeURIComponent(termo) + '&limit=1';
        const { data: searchData } = await axios.get(searchUrl, {
            headers: {
                'User-Agent': 'WolfieBot/1.0 (https://github.com/rayssawolf546-eng/wolfiebot1; plkkskd23@gmail.com)'
            }
        });
        const pages = searchData?.pages || [];
        if (pages.length === 0) return responder('❌ Não encontrei nenhum verbete relacionado a "' + termo + '".');

        const titulo = pages[0].title;

        // 2. Usar o título encontrado para obter o resumo
        const summaryUrl = 'https://pt.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(titulo);
        const { data } = await axios.get(summaryUrl, {
            headers: {
                'User-Agent': 'WolfieBot/1.0 (https://github.com/rayssawolf546-eng/wolfiebot1; seu-email@exemplo.com)'
            }
        });

        const extract = data.extract || pages[0].excerpt || 'Sem resumo disponível.';
const urlFonte = data.content_urls?.desktop?.page || ('https://pt.wikipedia.org/wiki/' + encodeURIComponent(titulo));
await responder('📚 *' + data.title + '*\n\n' + extract + '\n\n🔗 Fonte: ' + urlFonte);
    } catch (e) {
        console.log('[wiki] erro:', e.message);
        await responder('❌ Erro ao buscar na Wikipédia.');
    }
    break;
}
               case 'pergunta':
        case 'ask': {
            const pergunta = args.join(' ').trim();
            if (!pergunta) return responder('❌ Use: */pergunta <sua dúvida>*\nEx: /pergunta o que é amor');

            const GROQ_KEY = process.env.GROQ_API_KEY || '';
            if (!GROQ_KEY) return responder('❌ GROQ_API_KEY não configurada no ambiente.');

            await responder('🔎 Buscando resposta...');

            try {
                const resp = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                    model: 'openai/gpt-oss-20b',
                    messages: [
                        {
                            role: 'system',
                            content: 'Você é um assistente útil e direto. Responda em português do Brasil de forma clara e concisa. Use as informações da busca na web quando disponíveis. Não invente informações. Máximo 4 parágrafos curtos.'
                        },
                        {
                            role: 'user',
                            content: pergunta
                        }
                    ],
                    tools: [{ type: 'browser_search' }],
                  
                  temperature: 0.7,
                    max_tokens: 400
                }, {
                    headers: {
                        'Authorization': 'Bearer ' + GROQ_KEY,
                        'Content-Type': 'application/json'
                    },
                    timeout: 30000
                });

                const resposta = resp.data?.choices?.[0]?.message?.content?.trim();
                if (!resposta) return responder('❌ Não consegui gerar uma resposta agora. Tenta de novo.');

                // Extrair links reais do executed_tools
                const executedTools = resp.data?.choices?.[0]?.message?.executed_tools || [];
                const fontes = [];
                for (const tool of executedTools) {
                    const results = tool?.search_results?.results;
                    if (Array.isArray(results)) {
                        for (const r of results) {
                            if (r.url) fontes.push({ title: r.title || r.url, url: r.url });
                        }
                    }
                }

                let textoFinal = '💡 *RESPOSTA*\n\n' + resposta;
                if (fontes.length > 0) {
                    textoFinal += '\n\n📚 *FONTES:*\n';
                    fontes.slice(0, 3).forEach((f, i) => {
                        textoFinal += (i + 1) + '. ' + f.title + '\n' + f.url + '\n';
                    });
                }

                await responder(textoFinal);
            } catch (e) {
                console.log('[pergunta] erro:', e.response?.data?.error?.message || e.message);
                await responder('❌ Erro ao buscar resposta. Tenta de novo em instantes.');
            }
            break;
        }
case 'pinterest': {
    const tema = args.join(' ');
    if (!tema) return responder('❌ Digite o tema.');

    try {
        const { imageSearch, closeBrowser } = require('imgsearch-api');
      const urls = await imageSearch(tema, { engines: ['ddg'], n: 6 });

        if (!urls || urls.length === 0) {
            return responder('❌ Nenhuma imagem encontrada para "' + tema + '".');
        }

        const total = urls.length;
        for (let i = 0; i < urls.length; i++) {
            await sock.sendMessage(from, {
                image: { url: urls[i] },
                caption: `📌 Fonte: Bing\n📸 Foto ${i + 1}/${total}`
            }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
        }

        await closeBrowser();
    } catch (e) {
        console.log('[pinterest] erro:', e.message);
        await responder('❌ Erro ao buscar imagens.');
    }
    break;
}

        case 'admins': {
            if (!isGroup) return responder('❌ Só em grupos.');
            if (!groupMeta) {
                try { groupMeta = await sock.groupMetadata(from); } catch { return responder('❌ Não consegui buscar os ADMs.'); }
            }
            const adms = groupMeta.participants.filter(p => p.admin !== null).map(p => p.id);
            await responder('🚨 ADMS:\n' + adms.map(id => '• @' + normalizarId(id)).join('\n'), adms);
            break;
        }
        case 'adm':
        case 'adms': {
            if (!isGroup) return responder('❌ Só em grupos.');
            if (!groupMeta) {
                try { groupMeta = await sock.groupMetadata(from); } catch { return responder('❌ Não consegui buscar os ADMs.'); }
            }
            const adms = groupMeta.participants.filter(p => p.admin !== null).map(p => p.id);
            if (adms.length === 0) return responder('❌ Nenhum ADM encontrado neste grupo.');
            const lista = adms.map(id => '• @' + normalizarId(id)).join('\n');
            await responder('🚨 *ADMINISTRADORES DO GRUPO*\n\n' + lista, adms);
            break;
        }
   case 'soadm':
case 'somenteadm': {
    if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
    const sub = args[0]?.toLowerCase();
    if (!sub) return responder('❌ Use: */soadm <comando>*\nEx: /soadm wolfie');
    const chavesValidas = ['antiapagar', 'antieditar', 'jogos', 'brincadeiras', 'boasvindas', 'saida', 'wolfie', 'filtro', 'poly', 'set', 'clean'];
    if (!chavesValidas.includes(sub)) return responder('❌ Comando inválido. Use: ' + chavesValidas.join(', '));
    if (!cfg.soAdm) cfg.soAdm = {};
    cfg.soAdm[sub] = !cfg.soAdm[sub];
    salvarBanco();
    if (cfg.soAdm[sub]) await responder('🔒 A partir de agora, */' + sub + '* só pode ser usado por *ADMs* neste grupo!');
    else await responder('🔓 Qualquer pessoa pode usar */' + sub + '* novamente neste grupo!');
    break;
}
        case 'ban': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!alvo) return responder('❌ Marque ou responda alguém.');
            await sock.groupParticipantsUpdate(from, [alvo], 'remove');
            await responder('🚫 @' + normalizarId(alvo) + ' foi removido(a).', [alvo]);
            break;
        }
        case 'promover': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
            if (!alvo) return responder('❌ Marque alguém.');
            await sock.groupParticipantsUpdate(from, [alvo], 'promote');
            await responder('👑 @' + normalizarId(alvo) + ' agora é ADM!', [alvo]);
            break;
        }
        case 'rebaixar': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
            if (!alvo) return responder('❌ Marque alguém.');
            await sock.groupParticipantsUpdate(from, [alvo], 'demote');
            await responder('⬇️ @' + normalizarId(alvo) + ' não é mais ADM.', [alvo]);
            break;
        }
        case 'fechar': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM.');
            await sock.groupSettingUpdate(from, 'announcement');
            await responder('🔒 Grupo fechado!');
            break;
        }
        case 'abrir': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM.');
            await sock.groupSettingUpdate(from, 'not_announcement');
            await responder('🔓 Grupo aberto!');
            break;
        }
               case 'autofechar': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            const chave = 'autofechar:' + from;

            if (texto === 'off') {
                const task = tarefasAgendadas.get(chave);
                if (task) task.stop();
                tarefasAgendadas.delete(chave);
                extras.removerAgendamento(from, 'autofechar');
                return responder('🔓 *Fechamento automático DESLIGADO!*');
            }

            const [hh, mm] = texto.split(':');
            if (!hh || !mm) return responder('❌ Use: /autofechar 23:00 ou /autofechar off');

            const antiga = tarefasAgendadas.get(chave);
            if (antiga) antiga.stop();

            const task = cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                await sock.groupSettingUpdate(from, 'announcement');
                await sock.sendMessage(from, { text: '🔒 Fechamento automático diário!' });
            }, { timezone: 'America/Sao_Paulo' });

            tarefasAgendadas.set(chave, task);
            extras.salvarAgendamento(from, 'autofechar', texto);
            await responder('✅ Fechará todo dia às ' + hh + ':' + mm + '! Use */autofechar off* para desligar.');
            break;
        }
        case 'autoabrir': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            const chave = 'autoabrir:' + from;

            if (texto === 'off') {
                const task = tarefasAgendadas.get(chave);
                if (task) task.stop();
                tarefasAgendadas.delete(chave);
                extras.removerAgendamento(from, 'autoabrir');
                return responder('🔒 *Abertura automática DESLIGADA!*');
            }

            const [hh, mm] = texto.split(':');
            if (!hh || !mm) return responder('❌ Use: /autoabrir 07:00 ou /autoabrir off');

            const antiga = tarefasAgendadas.get(chave);
            if (antiga) antiga.stop();

            const task = cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                await sock.groupSettingUpdate(from, 'not_announcement');
                await sock.sendMessage(from, { text: '🔓 Abertura automática diária!' });
            }, { timezone: 'America/Sao_Paulo' });

            tarefasAgendadas.set(chave, task);
            extras.salvarAgendamento(from, 'autoabrir', texto);
            await responder('✅ Abrirá todo dia às ' + hh + ':' + mm + '! Use */autoabrir off* para desligar.');
            break;
        }
        case 'agendar': {
            if (isGroup && !isAdmin) return responder(MSG_SEM_ADMIN);
            const chave = 'agendar:' + from;

            if (texto === 'off') {
                const task = tarefasAgendadas.get(chave);
                if (task) task.stop();
                tarefasAgendadas.delete(chave);
                extras.removerAgendamento(from, 'agendar');
                return responder('🔕 *Mensagem agendada DESLIGADA!*');
            }

            if (texto === 'on') {
                const ag = extras.getAgendamento(from, 'agendar');
                if (ag) {
                    return responder('✅ A mensagem agendada continua ativa:\n\n' + ag.mensagem);
                }
                return responder('❌ Não há mensagem agendada. Use */agendar HH:MM mensagem* para criar.');
            }

            const horario = args.shift();
            const msgAgendada = args.join(' ');
            if (!horario || !horario.includes(':') || !msgAgendada) {
                return responder('❌ Use: /agendar 12:00 Mensagem ou /agendar off');
            }

            const [hh, mm] = horario.split(':');
            const antiga = tarefasAgendadas.get(chave);
            if (antiga) antiga.stop();

            const task = cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                await sock.sendMessage(from, { text: '⏰ MENSAGEM PROGRAMADA:\n\n' + msgAgendada });
            }, { timezone: 'America/Sao_Paulo' });

            tarefasAgendadas.set(chave, task);
            extras.salvarAgendamento(from, 'agendar', horario, msgAgendada);
            await responder('✅ Agendado para todo dia às ' + hh + ':' + mm + '! Use */agendar off* para desligar.');
            break;
        }
        case 'sp':
        case 'setprice':
        case 'setpreco': {
            if (isGroup && !isAdmin) return responder(MSG_SEM_ADMIN);
            const itemId = args[0]?.toLowerCase();
            const novoPreco = parseInt(args[1]);
            if (!itemId || isNaN(novoPreco) || novoPreco <= 0) {
                return responder('❌ Use: */sp <item> <preço>*\nEx: /sp chicken 10\nItens: ' + Object.keys(eco.MERCADO).join(', '));
            }
            if (!eco.MERCADO[itemId]) {
                return responder('❌ Item não encontrado. Itens disponíveis: ' + Object.keys(eco.MERCADO).join(', '));
            }
            eco.MERCADO[itemId].preco = novoPreco;
            eco.salvar();
            await responder('✅ O preço de *' + eco.MERCADO[itemId].nome + '* agora é *' + novoPreco + ' moedas*!');
            break;
        }
        case 'lindo':
        case 'gostoso':
        case 'gado':
        case 'corno':
        case 'depressivo':
        case 'fiel':
        case 'traidor':
        case 'broxa': {
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
                || msg.message.extendedTextMessage?.contextInfo?.participant
                || sender;
            const info = extras.gerarFraseRank(alvo, comando);
            if (!info) return responder('❌ Rank inválido.');
            await responder(info.emoji + ' @' + normalizarId(alvo) + ' é *' + info.porcentagem + '% ' + info.frase + '*!', [alvo]);
            break;
        }
case 'genero': {
    const g = args[0]?.toLowerCase();
    if (!['masculino', 'feminino', 'm', 'f'].includes(g)) return responder('❌ Use: */genero masculino* ou */genero feminino*');
    const p = extras.getPerfil(sender);
    p.genero = (g === 'm' || g === 'masculino') ? 'male' : 'female';
    extras.salvar();
    return responder('✅ Gênero registrado: *' + p.genero + '*');
}
       const fs = require('fs');
const path = require('path');
const axios = require('axios');
const cheerio = require('cheerio');
const yts = require('yt-search');
const cron = require('node-cron');
const { exec } = require('child_process');
const { downloadMediaMessage } = require('@noxstraa/baileys');
const { getChatConfig, salvarBanco } = require('./config');
const { iniciarQuiz, iniciarForca, iniciarStop, verificarJogosChat, pararJogosModulo } = require('./jogos');
const { executarPlay, executarSticker } = require('./funcoes_midia');
const { responderComoWolfie } = require('./wolfie_ia');
const { responderAdulto, estaAtivo, tratarAdulto, processarAdulto } = require('./adulto');
const { iniciarAkinator, responderAkinator, pararAkinator } = require('./akinator');
const extras = require('./extras');
const eco = require('./economia');
const { ehEco } = require('./memoria');

const MEU_NUMERO = '5517991840116';
const UPLOAD_TIMEOUT = 120000;
const PONTOS_JOGO = { quiz: 10, forca: 15, velha: 20, stop: 25, akinator: 30 };

const FRASES_WORK = [
    '💼 Você trabalhou como entregador e ganhou *{amount} moedas*!',
    '🛵 Você fez entregas o dia todo e faturou *{amount} moedas*!',
    '👨‍🍳 Você cozinhou no restaurante e ganhou *{amount} moedas*!',
    '💻 Você programou um site e recebeu *{amount} moedas*!',
    '🧹 Você limpou a casa de alguém e ganhou *{amount} moedas*!',
    '📦 Você organizou o estoque e ganhou *{amount} moedas*!',
    '🚗 Você dirigiu por 3 horas e ganhou *{amount} moedas*!',
    '🎨 Você vendeu um desenho e ganhou *{amount} moedas*!'
];
const FRASES_CRIME_SUCESSO = [
    '🕵️ Você assaltou uma joalheria e levou *{amount} moedas*!',
    '💰 Você hackeou uma conta bancária e desviou *{amount} moedas*!',
    '🏦 Você roubou um banco e conseguiu *{amount} moedas*!',
    '🚗 Você desviou um carro de luxo e vendeu por *{amount} moedas*!',
    '💎 Você furtou uma joia e vendeu por *{amount} moedas*!'
];
const FRASES_CRIME_FALHA = [
    '🚔 A polícia te pegou em flagrante! Você pagou *{amount} moedas* de multa.',
    '👮 Você foi detido e teve que pagar *{amount} moedas* de fiança.',
    '🚨 O alarme disparou e você foi multado em *{amount} moedas*.',
    '⛓️ Você foi pego e teve que pagar *{amount} moedas* para sair.',
    '🔒 A segurança te capturou! Multa de *{amount} moedas*.'
];
const FRASES_ROB_SUCESSO = [
    '🦹 Você roubou *{amount} moedas* de @{alvo}!',
    '🥷 Você surrupiou *{amount} moedas* da carteira de @{alvo}!',
    '💰 Você desviou *{amount} moedas* de @{alvo} sem ser visto!',
    '🎭 Você aplicou um golpe em @{alvo} e levou *{amount} moedas*!'
];
const FRASES_ROB_FALHA = [
    '🚨 @{alvo} te flagrou tentando roubar! Você pagou *{amount} moedas* de multa.',
    '👮 A segurança de @{alvo} te pegou! Multa de *{amount} moedas*.',
    '💸 Você tentou roubar @{alvo} mas se deu mal! Perdeu *{amount} moedas*.',
    '🤡 @{alvo} percebeu a tentativa de roubo e você pagou *{amount} moedas*.'
];
const FRASES_SLUT = [
    '💃 Você dançou na boate e ganhou *{amount} moedas*!',
    '🍸 Você serviu drinks na festa e faturou *{amount} moedas*!',
    '🎤 Você cantou no bar e recebeu *{amount} moedas* de gorjeta!',
    '💋 Você posou para fotos e ganhou *{amount} moedas*!',
    '🪩 Você animou a festa e ganhou *{amount} moedas*!'
];
const FRASES_SLUT_FALHA = [
    '💸 Você se deu mal e teve que pagar *{amount} moedas* de multa!',
    '🚨 A fiscalização te pegou e você pagou *{amount} moedas*.',
    '😬 Deu ruim! Você perdeu *{amount} moedas*.',
    '🤡 A noite não rendeu e você pagou *{amount} moedas*.'
];

function sortearFrase(lista, amount, alvo = '') {
    const frase = lista[Math.floor(Math.random() * lista.length)];
    return frase.replace(/{amount}/g, amount).replace(/{alvo}/g, alvo);
}

const BANDEIRAS = [
    { emoji: '🇧🇷', nome: 'brasil' }, { emoji: '🇺🇸', nome: 'estados unidos' },
    { emoji: '🇯🇵', nome: 'japao' }, { emoji: '🇦🇷', nome: 'argentina' },
    { emoji: '🇫🇷', nome: 'franca' }, { emoji: '🇩🇪', nome: 'alemanha' },
    { emoji: '🇮🇹', nome: 'italia' }, { emoji: '🇪🇸', nome: 'espanha' },
    { emoji: '🇵🇹', nome: 'portugal' }, { emoji: '🇬🇧', nome: 'reino unido' },
    { emoji: '🇨🇦', nome: 'canada' }, { emoji: '🇲🇽', nome: 'mexico' },
    { emoji: '🇰🇷', nome: 'coreia do sul' }, { emoji: '🇨🇳', nome: 'china' },
    { emoji: '🇷🇺', nome: 'russia' }, { emoji: '🇦🇺', nome: 'australia' }
];

const partidasVelha = new Map();
const partidasBandeira = new Map();
const tarefasAgendadas = new Map();
const COMANDOS_COM_META = new Set([
    'add', 'mute', 'mutar', 'desmutar', 'unmute', 'bl', 'blacklist',
    'unbl', 'tirarbl', 'apagar', 'del', 'clear', 'limpar', 'clean', 'admins', 'adm', 'adms',
    'ban', 'promover', 'rebaixar', 'fechar', 'abrir', 'autofechar',
    'autoabrir', 'agendar', 'soadm', 'sp', 'setprice', 'setpreco',
    'jogos', 'jogoson', 'jogosoff',
    'brincadeiras', 'brincadeirason', 'brincadeirasoff',
    'antiapagar', 'antiapagaron', 'antiapagaroff',
    'antieditar', 'antieditaron', 'antieditaroff',
    'boasvindas', 'saida', 'saída'
]);

const COMANDOS_SO_ADMIN = new Set(['18', 'adulto', 'adultos', 'soadm', 'somenteadm']);
const MSG_SEM_ADMIN = '🛡️ preciso de admin para isso';

function normalizar(str) {
    return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function normalizarId(id) {
    return id ? id.split('@')[0].split(':')[0] : '';
}

function paraMencao(jid) {
    if (!jid) return '';
    const num = String(jid).split('@')[0].split(':')[0];
    return num + '@s.whatsapp.net';
}

async function verificarSeEhAdm(sock, from, sender, msg, numeroDona = MEU_NUMERO) {
    const meuLid = sock.user?.lid ? normalizarId(sock.user.lid) : '';
    const senderLimpo = normalizarId(sender);
    if (msg?.key?.fromMe) return true;
    if (senderLimpo === numeroDona) return true;
    if (meuLid && senderLimpo === meuLid) return true;
    try {
        const meta = await sock.groupMetadata(from);
        return meta.participants.some((p) => {
            if (p.admin === null || p.admin === undefined) return false;
            const pId = normalizarId(p.id);
            const pJid = normalizarId(p.jid);
            const pPhone = p.phoneNumber ? p.phoneNumber.replace(/[^0-9]/g, '') : '';
            return senderLimpo === pId || senderLimpo === pJid || (pPhone && senderLimpo === pPhone);
        });
    } catch { return false; }
}

async function verificarSeBotEhAdm(sock, from, groupMeta = null) {
    try {
        const meta = groupMeta || await sock.groupMetadata(from);
        const botNums = [
            normalizarId(sock.user.id),
            sock.user?.lid ? normalizarId(sock.user.lid) : '',
            MEU_NUMERO
        ].filter(Boolean);
        return meta.participants.some((p) => {
            if (p.admin === null || p.admin === undefined) return false;
            const pId = normalizarId(p.id);
            const pJid = normalizarId(p.jid);
            const pPhone = p.phoneNumber ? p.phoneNumber.replace(/[^0-9]/g, '') : '';
            return botNums.some(b => b === pId || b === pJid || (pPhone && b === pPhone));
        });
    } catch { return false; }
}

function formatarTabuleiro(tab) {
    const nums = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
    const c = tab.map((v, i) => v === 'X' ? '❌' : v === 'O' ? '⭕' : nums[i]);
    return c[0] + c[1] + c[2] + '\n' + c[3] + c[4] + c[5] + '\n' + c[6] + c[7] + c[8];
}

function checarVitoria(tab) {
    const linhas = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    for (const [a, b, c] of linhas) {
        if (tab[a] && tab[a] === tab[b] && tab[a] === tab[c]) return tab[a];
    }
    return tab.includes(null) ? null : 'EMPATE';
}

function foiMencionadoOuCitado(msg, sock) {
    const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
    const citado = contextInfo?.participant || '';
    const mencionados = contextInfo?.mentionedJid || [];
    const botJid = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const botLid = sock.user.lid ? sock.user.lid.split(':')[0] + '@lid' : '';
    const botIds = [normalizarId(botJid), normalizarId(botLid), MEU_NUMERO].filter(Boolean);
    const citadoNorm = normalizarId(citado);
    if (citadoNorm && botIds.includes(citadoNorm)) return true;
    for (const m of mencionados) {
        const mNorm = normalizarId(m);
        if (mNorm && botIds.includes(mNorm)) return true;
    }
    return false;
}

async function enviarGifInteracao(sock, from, msg, categoriaApi, legenda, mencoes) {
    try {
        const urlApi = 'https://' + 'nekos.best/api/v2/' + categoriaApi;
        const { data } = await axios.get(urlApi, { timeout: 5000 });
        const gifUrl = data?.results?.[0]?.url;
        if (!gifUrl) return sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
        const respGif = await axios.get(gifUrl, { responseType: 'arraybuffer', timeout: 8000 });
        const inp = path.join(__dirname, 'gif_in_' + Date.now() + '.gif');
        const out = path.join(__dirname, 'gif_out_' + Date.now() + '.mp4');
        fs.writeFileSync(inp, Buffer.from(respGif.data));
        const ffmpegBin = fs.existsSync(path.join(__dirname, 'ffmpeg.exe')) ? `"${path.join(__dirname, 'ffmpeg.exe')}"` : 'ffmpeg';
        exec(`${ffmpegBin} -i "${inp}" -movflags faststart -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" "${out}"`, async (err) => {
            if (fs.existsSync(inp)) fs.unlinkSync(inp);
            if (err || !fs.existsSync(out)) return sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            try {
                await sock.sendMessage(from, { video: fs.readFileSync(out), gifPlayback: true, caption: legenda, mentions: mencoes }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            } catch (e) {
                console.log('[gif] upload falhou:', e.message);
                await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            }
            if (fs.existsSync(out)) fs.unlinkSync(out);
        });
    } catch { await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg }); }
}

async function enviarGifUrl(sock, from, msg, gifUrl, legenda, mencoes) {
    try {
        const respGif = await axios.get(gifUrl, { responseType: 'arraybuffer', timeout: 8000 });
        const inp = path.join(__dirname, 'gif_in_' + Date.now() + '.gif');
        const out = path.join(__dirname, 'gif_out_' + Date.now() + '.mp4');
        fs.writeFileSync(inp, Buffer.from(respGif.data));
        const ffmpegBin = fs.existsSync(path.join(__dirname, 'ffmpeg.exe')) ? `"${path.join(__dirname, 'ffmpeg.exe')}"` : 'ffmpeg';
        exec(`${ffmpegBin} -i "${inp}" -movflags faststart -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" "${out}"`, async (err) => {
            if (fs.existsSync(inp)) fs.unlinkSync(inp);
            if (err || !fs.existsSync(out)) return sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            try {
                await sock.sendMessage(from, { video: fs.readFileSync(out), gifPlayback: true, caption: legenda, mentions: mencoes }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            } catch (e) {
                console.log('[gif-url] upload falhou:', e.message);
                await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            }
            if (fs.existsSync(out)) fs.unlinkSync(out);
        });
    } catch { await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg }); }
}

// 🔑 Registra mapeamento LID ↔ PN (uma cópia só — removida a duplicata)
async function registrarMapaLid(sock, sender, msg) {
    try {
        if (sender && String(sender).endsWith('@lid')) {
            const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(sender);
            if (pn) eco.registrarPar(sender, pn);
        }
        const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
        for (const m of mentioned) {
            if (String(m).endsWith('@lid')) {
                try {
                    const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(m);
                    if (pn) eco.registrarPar(m, pn);
                } catch {}
            }
        }
    } catch (e) {
        console.log('[mapa] erro:', e.message);
    }
}

async function processarMensagem(sock, msg, body, from, isGroup, sender, PREFIXO, historicoChavesChat) {
    const cfg = getChatConfig(from);
    const responder = (txt, mentions = []) => sock.sendMessage(from, { text: txt, mentions }, { quoted: msg });
    await registrarMapaLid(sock, sender, msg);

    // 🔑 Salva nome e grupo do usuário na economia (leaderboard usa isso)
    if (sender) {
        try {
            if (msg.pushName) eco.setNome(sender, msg.pushName);
            if (isGroup) eco.getUser(sender, from);
        } catch {}
    }

    // 🔑 Conta mensagem do usuário no grupo (para o /rank ativos)
    if (isGroup && sender) {
        try {
            extras.contarMensagem(from, sender, msg.pushName || '');
        } catch (e) {
            console.log('[contagem] erro:', e.message);
        }
    const fs = require('fs');
const path = require('path');
const axios = require('axios');
const cheerio = require('cheerio');
const yts = require('yt-search');
const cron = require('node-cron');
const { exec } = require('child_process');
const { downloadMediaMessage } = require('@noxstraa/baileys');
const { getChatConfig, salvarBanco } = require('./config');
const { iniciarQuiz, iniciarForca, iniciarStop, verificarJogosChat, pararJogosModulo } = require('./jogos');
const { executarPlay, executarSticker } = require('./funcoes_midia');
const { responderComoWolfie } = require('./wolfie_ia');
const { responderAdulto, estaAtivo, tratarAdulto, processarAdulto } = require('./adulto');
const { iniciarAkinator, responderAkinator, pararAkinator } = require('./akinator');
const extras = require('./extras');
const eco = require('./economia');
const { ehEco } = require('./memoria');

const MEU_NUMERO = '5517991840116';
const UPLOAD_TIMEOUT = 120000;
const PONTOS_JOGO = { quiz: 10, forca: 15, velha: 20, stop: 25, akinator: 30 };

const FRASES_WORK = [
    '💼 Você trabalhou como entregador e ganhou *{amount} moedas*!',
    '🛵 Você fez entregas o dia todo e faturou *{amount} moedas*!',
    '👨‍🍳 Você cozinhou no restaurante e ganhou *{amount} moedas*!',
    '💻 Você programou um site e recebeu *{amount} moedas*!',
    '🧹 Você limpou a casa de alguém e ganhou *{amount} moedas*!',
    '📦 Você organizou o estoque e ganhou *{amount} moedas*!',
    '🚗 Você dirigiu por 3 horas e ganhou *{amount} moedas*!',
    '🎨 Você vendeu um desenho e ganhou *{amount} moedas*!'
];
const FRASES_CRIME_SUCESSO = [
    '🕵️ Você assaltou uma joalheria e levou *{amount} moedas*!',
    '💰 Você hackeou uma conta bancária e desviou *{amount} moedas*!',
    '🏦 Você roubou um banco e conseguiu *{amount} moedas*!',
    '🚗 Você desviou um carro de luxo e vendeu por *{amount} moedas*!',
    '💎 Você furtou uma joia e vendeu por *{amount} moedas*!'
];
const FRASES_CRIME_FALHA = [
    '🚔 A polícia te pegou em flagrante! Você pagou *{amount} moedas* de multa.',
    '👮 Você foi detido e teve que pagar *{amount} moedas* de fiança.',
    '🚨 O alarme disparou e você foi multado em *{amount} moedas*.',
    '⛓️ Você foi pego e teve que pagar *{amount} moedas* para sair.',
    '🔒 A segurança te capturou! Multa de *{amount} moedas*.'
];
const FRASES_ROB_SUCESSO = [
    '🦹 Você roubou *{amount} moedas* de @{alvo}!',
    '🥷 Você surrupiou *{amount} moedas* da carteira de @{alvo}!',
    '💰 Você desviou *{amount} moedas* de @{alvo} sem ser visto!',
    '🎭 Você aplicou um golpe em @{alvo} e levou *{amount} moedas*!'
];
const FRASES_ROB_FALHA = [
    '🚨 @{alvo} te flagrou tentando roubar! Você pagou *{amount} moedas* de multa.',
    '👮 A segurança de @{alvo} te pegou! Multa de *{amount} moedas*.',
    '💸 Você tentou roubar @{alvo} mas se deu mal! Perdeu *{amount} moedas*.',
    '🤡 @{alvo} percebeu a tentativa de roubo e você pagou *{amount} moedas*.'
];
const FRASES_SLUT = [
    '💃 Você dançou na boate e ganhou *{amount} moedas*!',
    '🍸 Você serviu drinks na festa e faturou *{amount} moedas*!',
    '🎤 Você cantou no bar e recebeu *{amount} moedas* de gorjeta!',
    '💋 Você posou para fotos e ganhou *{amount} moedas*!',
    '🪩 Você animou a festa e ganhou *{amount} moedas*!'
];
const FRASES_SLUT_FALHA = [
    '💸 Você se deu mal e teve que pagar *{amount} moedas* de multa!',
    '🚨 A fiscalização te pegou e você pagou *{amount} moedas*.',
    '😬 Deu ruim! Você perdeu *{amount} moedas*.',
    '🤡 A noite não rendeu e você pagou *{amount} moedas*.'
];

function sortearFrase(lista, amount, alvo = '') {
    const frase = lista[Math.floor(Math.random() * lista.length)];
    return frase.replace(/{amount}/g, amount).replace(/{alvo}/g, alvo);
}

const BANDEIRAS = [
    { emoji: '🇧🇷', nome: 'brasil' }, { emoji: '🇺🇸', nome: 'estados unidos' },
    { emoji: '🇯🇵', nome: 'japao' }, { emoji: '🇦🇷', nome: 'argentina' },
    { emoji: '🇫🇷', nome: 'franca' }, { emoji: '🇩🇪', nome: 'alemanha' },
    { emoji: '🇮🇹', nome: 'italia' }, { emoji: '🇪🇸', nome: 'espanha' },
    { emoji: '🇵🇹', nome: 'portugal' }, { emoji: '🇬🇧', nome: 'reino unido' },
    { emoji: '🇨🇦', nome: 'canada' }, { emoji: '🇲🇽', nome: 'mexico' },
    { emoji: '🇰🇷', nome: 'coreia do sul' }, { emoji: '🇨🇳', nome: 'china' },
    { emoji: '🇷🇺', nome: 'russia' }, { emoji: '🇦🇺', nome: 'australia' }
];

const partidasVelha = new Map();
const partidasBandeira = new Map();
const tarefasAgendadas = new Map();
const COMANDOS_COM_META = new Set([
    'add', 'mute', 'mutar', 'desmutar', 'unmute', 'bl', 'blacklist',
    'unbl', 'tirarbl', 'apagar', 'del', 'clear', 'limpar', 'clean', 'admins', 'adm', 'adms',
    'ban', 'promover', 'rebaixar', 'fechar', 'abrir', 'autofechar',
    'autoabrir', 'agendar', 'soadm', 'sp', 'setprice', 'setpreco',
    'jogos', 'jogoson', 'jogosoff',
    'brincadeiras', 'brincadeirason', 'brincadeirasoff',
    'antiapagar', 'antiapagaron', 'antiapagaroff',
    'antieditar', 'antieditaron', 'antieditaroff',
    'boasvindas', 'saida', 'saída'
]);

const COMANDOS_SO_ADMIN = new Set(['18', 'adulto', 'adultos', 'soadm', 'somenteadm']);
const MSG_SEM_ADMIN = '🛡️ preciso de admin para isso';

function normalizar(str) {
    return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function normalizarId(id) {
    return id ? id.split('@')[0].split(':')[0] : '';
}

function paraMencao(jid) {
    if (!jid) return '';
    const num = String(jid).split('@')[0].split(':')[0];
    return num + '@s.whatsapp.net';
}

async function verificarSeEhAdm(sock, from, sender, msg, numeroDona = MEU_NUMERO) {
    const meuLid = sock.user?.lid ? normalizarId(sock.user.lid) : '';
    const senderLimpo = normalizarId(sender);
    if (msg?.key?.fromMe) return true;
    if (senderLimpo === numeroDona) return true;
    if (meuLid && senderLimpo === meuLid) return true;
    try {
        const meta = await sock.groupMetadata(from);
        return meta.participants.some((p) => {
            if (p.admin === null || p.admin === undefined) return false;
            const pId = normalizarId(p.id);
            const pJid = normalizarId(p.jid);
            const pPhone = p.phoneNumber ? p.phoneNumber.replace(/[^0-9]/g, '') : '';
            return senderLimpo === pId || senderLimpo === pJid || (pPhone && senderLimpo === pPhone);
        });
    } catch { return false; }
}

async function verificarSeBotEhAdm(sock, from, groupMeta = null) {
    try {
        const meta = groupMeta || await sock.groupMetadata(from);
        const botNums = [
            normalizarId(sock.user.id),
            sock.user?.lid ? normalizarId(sock.user.lid) : '',
            MEU_NUMERO
        ].filter(Boolean);
        return meta.participants.some((p) => {
            if (p.admin === null || p.admin === undefined) return false;
            const pId = normalizarId(p.id);
            const pJid = normalizarId(p.jid);
            const pPhone = p.phoneNumber ? p.phoneNumber.replace(/[^0-9]/g, '') : '';
            return botNums.some(b => b === pId || b === pJid || (pPhone && b === pPhone));
        });
    } catch { return false; }
}

function formatarTabuleiro(tab) {
    const nums = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
    const c = tab.map((v, i) => v === 'X' ? '❌' : v === 'O' ? '⭕' : nums[i]);
    return c[0] + c[1] + c[2] + '\n' + c[3] + c[4] + c[5] + '\n' + c[6] + c[7] + c[8];
}

function checarVitoria(tab) {
    const linhas = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    for (const [a, b, c] of linhas) {
        if (tab[a] && tab[a] === tab[b] && tab[a] === tab[c]) return tab[a];
    }
    return tab.includes(null) ? null : 'EMPATE';
}

function foiMencionadoOuCitado(msg, sock) {
    const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
    const citado = contextInfo?.participant || '';
    const mencionados = contextInfo?.mentionedJid || [];
    const botJid = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    const botLid = sock.user.lid ? sock.user.lid.split(':')[0] + '@lid' : '';
    const botIds = [normalizarId(botJid), normalizarId(botLid), MEU_NUMERO].filter(Boolean);
    const citadoNorm = normalizarId(citado);
    if (citadoNorm && botIds.includes(citadoNorm)) return true;
    for (const m of mencionados) {
        const mNorm = normalizarId(m);
        if (mNorm && botIds.includes(mNorm)) return true;
    }
    return false;
}

async function enviarGifInteracao(sock, from, msg, categoriaApi, legenda, mencoes) {
    try {
        const urlApi = 'https://' + 'nekos.best/api/v2/' + categoriaApi;
        const { data } = await axios.get(urlApi, { timeout: 5000 });
        const gifUrl = data?.results?.[0]?.url;
        if (!gifUrl) return sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
        const respGif = await axios.get(gifUrl, { responseType: 'arraybuffer', timeout: 8000 });
        const inp = path.join(__dirname, 'gif_in_' + Date.now() + '.gif');
        const out = path.join(__dirname, 'gif_out_' + Date.now() + '.mp4');
        fs.writeFileSync(inp, Buffer.from(respGif.data));
        const ffmpegBin = fs.existsSync(path.join(__dirname, 'ffmpeg.exe')) ? `"${path.join(__dirname, 'ffmpeg.exe')}"` : 'ffmpeg';
        exec(`${ffmpegBin} -i "${inp}" -movflags faststart -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" "${out}"`, async (err) => {
            if (fs.existsSync(inp)) fs.unlinkSync(inp);
            if (err || !fs.existsSync(out)) return sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            try {
                await sock.sendMessage(from, { video: fs.readFileSync(out), gifPlayback: true, caption: legenda, mentions: mencoes }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            } catch (e) {
                console.log('[gif] upload falhou:', e.message);
                await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            }
            if (fs.existsSync(out)) fs.unlinkSync(out);
        });
    } catch { await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg }); }
}

async function enviarGifUrl(sock, from, msg, gifUrl, legenda, mencoes) {
    try {
        const respGif = await axios.get(gifUrl, { responseType: 'arraybuffer', timeout: 8000 });
        const inp = path.join(__dirname, 'gif_in_' + Date.now() + '.gif');
        const out = path.join(__dirname, 'gif_out_' + Date.now() + '.mp4');
        fs.writeFileSync(inp, Buffer.from(respGif.data));
        const ffmpegBin = fs.existsSync(path.join(__dirname, 'ffmpeg.exe')) ? `"${path.join(__dirname, 'ffmpeg.exe')}"` : 'ffmpeg';
        exec(`${ffmpegBin} -i "${inp}" -movflags faststart -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" "${out}"`, async (err) => {
            if (fs.existsSync(inp)) fs.unlinkSync(inp);
            if (err || !fs.existsSync(out)) return sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            try {
                await sock.sendMessage(from, { video: fs.readFileSync(out), gifPlayback: true, caption: legenda, mentions: mencoes }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            } catch (e) {
                console.log('[gif-url] upload falhou:', e.message);
                await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg });
            }
            if (fs.existsSync(out)) fs.unlinkSync(out);
        });
    } catch { await sock.sendMessage(from, { text: legenda, mentions: mencoes }, { quoted: msg }); }
}

// 🔑 Registra mapeamento LID ↔ PN (uma cópia só — removida a duplicata)
async function registrarMapaLid(sock, sender, msg) {
    try {
        if (sender && String(sender).endsWith('@lid')) {
            const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(sender);
            if (pn) eco.registrarPar(sender, pn);
        }
        const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
        for (const m of mentioned) {
            if (String(m).endsWith('@lid')) {
                try {
                    const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(m);
                    if (pn) eco.registrarPar(m, pn);
                } catch {}
            }
        }
    } catch (e) {
        console.log('[mapa] erro:', e.message);
    }
}

async function processarMensagem(sock, msg, body, from, isGroup, sender, PREFIXO, historicoChavesChat) {
    const cfg = getChatConfig(from);
    const responder = (txt, mentions = []) => sock.sendMessage(from, { text: txt, mentions }, { quoted: msg });
    await registrarMapaLid(sock, sender, msg);

    // 🔑 Salva nome e grupo do usuário na economia (leaderboard usa isso)
    if (sender) {
        try {
            if (msg.pushName) eco.setNome(sender, msg.pushName);
            if (isGroup) eco.getUser(sender, from);
        } catch {}
    }

    // 🔑 Conta mensagem do usuário no grupo (para o /rank ativos)
    if (isGroup && sender) {
        try {
            extras.contarMensagem(from, sender, msg.pushName || '');
        } catch (e) {
            console.log('[contagem] erro:', e.message);
        }
    }
    if (process.env.DEBUG) console.log('[DEBUG] processarMensagem: from=' + from + ' body=' + JSON.stringify(body) + ' bot=' + cfg.bot);

    // 🔑 Verifica se é resposta do Akinator (sem prefixo)
    if (!body.startsWith(PREFIXO) && !msg.key.fromMe) {
        const respondeuAki = await responderAkinator(from, body.trim(), responder, sock, from, msg);
        if (respondeuAki) return;
    }

    if (cfg.bot && cfg.jogos) {
        const jogou = await verificarJogosChat(sock, msg, body, from, sender, PREFIXO);
        if (jogou) return;

        if (partidasBandeira.has(from) && !body.startsWith(PREFIXO)) {
            if (normalizar(body) === partidasBandeira.get(from)) {
                partidasBandeira.delete(from);
                extras.adicionarPontosJogos(sender, PONTOS_JOGO.velha);
                return responder('🎉 *ACERTOU!* @' + normalizarId(sender) + ' adivinhou a bandeira! (+' + PONTOS_JOGO.velha + ' pts)', [sender]);
            }
        }

        const velhaNum = body.trim();
        if (partidasVelha.has(from)) {
            console.log('[velha] body=' + JSON.stringify(body) + ' velhaNum=' + JSON.stringify(velhaNum) + ' sender=' + sender + ' senderNorm=' + normalizarId(sender) + ' vez=' + partidasVelha.get(from).vez);
        }
        if (partidasVelha.has(from) && /^[1-9]$/.test(velhaNum) && !ehEco(body.trim())) {
            const jogo = partidasVelha.get(from);
            const senderNorm = normalizarId(sender);
            if (senderNorm !== jogo.vez) return;
            const pos = parseInt(velhaNum) - 1;
            if (jogo.tabuleiro[pos] !== null) return responder('❌ Casa ocupada! Escolha outro número.');
            jogo.tabuleiro[pos] = (jogo.vez === jogo.jogadorX) ? 'X' : 'O';
            const status = checarVitoria(jogo.tabuleiro);
            const tabVisual = formatarTabuleiro(jogo.tabuleiro);
            if (status === 'X' || status === 'O') {
                partidasVelha.delete(from);
                const venc = status === 'X' ? jogo.jogadorX : jogo.jogadorO;
                extras.adicionarPontosJogos(sender, PONTOS_JOGO.velha);
                return responder('🏆 *FIM DE JOGO!*\n\n' + tabVisual + '\n\n🎉 @' + venc + ' (' + status + ') venceu! (+' + PONTOS_JOGO.velha + ' pts)', [venc]);
            } else if (status === 'EMPATE') {
                partidasVelha.delete(from);
                return responder('🤝 *DEU VELHA (EMPATE)!*\n\n' + tabVisual);
            } else {
                jogo.vez = (jogo.vez === jogo.jogadorX) ? jogo.jogadorO : jogo.jogadorX;
                const icone = (jogo.vez === jogo.jogadorX) ? '❌' : '⭕';
                return responder('🎮 *JOGO DA VELHA*\n\n' + tabVisual + '\n\n👉 Vez de @' + jogo.vez + ' (' + icone + ')', [jogo.vez]);
            }
        }
    }

    if (!body.startsWith(PREFIXO)) {
        if (cfg.bot && body.trim().length > 0 && estaAtivo(from) && !ehEco(body.trim()) && !msg.key.fromMe) {
            const falouComigo = foiMencionadoOuCitado(msg, sock);
            if (!isGroup || falouComigo) {
                const nomeA = msg.pushName || sender.split('@')[0];
                const adulto = await responderAdulto(from, nomeA, body.trim());
                if (adulto) return responder(adulto);
            }
        }
        if (cfg.bot && cfg.wolfieIA && body.trim().length > 0 && !ehEco(body.trim()) && !msg.key.fromMe) {
            const falouComigo = foiMencionadoOuCitado(msg, sock);
            if (!isGroup || falouComigo) {
                const nomeUser = msg.pushName || sender.split('@')[0];
                const perfilUser = extras.getPerfil(sender);
                const falaWolfie = await responderComoWolfie(from, nomeUser, body.trim(), cfg.perso || '', !!cfg.poly, !!cfg.filtro, perfilUser.genero);
                if (falaWolfie) await responder(falaWolfie);
            }
        }
        return;
    }

    const args = body.slice(PREFIXO.length).trim().split(/ +/);
    const comando = args.shift().toLowerCase();
    const texto = args.join(' ').toLowerCase();

    if (comando === 'botoff' || (comando === 'bot' && texto === 'off')) {
        cfg.bot = false; salvarBanco();
        return responder('💤 *Wolfie Bot DESLIGADO neste chat!* Use */boton* para reativar aqui.');
    }
    if (comando === 'boton' || (comando === 'bot' && texto === 'on')) {
        cfg.bot = true; salvarBanco();
        return responder('⚡ *Wolfie Bot LIGADO neste chat!*');
    }

    if (!cfg.bot && comando !== 'menu') return;

    // 🔒 Prisão: bloqueia só comandos de economia (por grupo)
    const COMANDOS_ECONOMIA = new Set([
        'work', 'trabalhar', 'crime', 'slut', 'rob', 'cockfight', 'cf', 'hr',
        'horse', 'corrida', 'cavalo', 'buy', 'comprar', 'give', 'dar', 'ga', 'ba',
        'bad', 'badaction', 'deposit', 'depositar', 'withdraw', 'sacar',
        'leaderboard', 'rankeco'
    ]);

    if (COMANDOS_ECONOMIA.has(comando)) {
        const prisao = eco.tempoRestantePreso(sender, from);
        if (prisao) {
            const tempoTexto = (prisao.horas > 0 ? prisao.horas + 'h ' : '') + prisao.minutos + 'm ' + prisao.segundos + 's';
            return responder(
                '🚔 *VOCÊ ESTÁ PRESO NESTE GRUPO!*\n\n⏳ Tempo restante: *' + tempoTexto + '*\n📋 Motivo: ' + prisao.motivo +
                '\n\n💡 Use */pagar @pessoa* (ou responda a mensagem dela) para pagar sua fiança.\n\nOu espere a sentença acabar.',
                [sender]
            );
        }
    }

    let isAdmin = false;
    let isBotAdmin = false;
    let groupMeta = null;
    const precisaMeta = isGroup && (COMANDOS_SO_ADMIN.has(comando) || COMANDOS_COM_META.has(comando));
    const precisaAdmin = isGroup && COMANDOS_SO_ADMIN.has(comando);

    if (precisaMeta || precisaAdmin) {
        try { groupMeta = await sock.groupMetadata(from); } catch (e) { console.log('[meta] falha ao buscar groupMetadata:', e.message); }
        isAdmin = await verificarSeEhAdm(sock, from, sender, msg, MEU_NUMERO);
        isBotAdmin = await verificarSeBotEhAdm(sock, from, groupMeta);
    }

    if (precisaAdmin) {
        if (!isAdmin) return responder(MSG_SEM_ADMIN);
        if (!isBotAdmin) return responder('❌ Preciso ser ADM do grupo para processar esse comando!');
    }

    if (await tratarAdulto(sock, msg, body, from, isGroup, sender, isAdmin)) return;

    if (comando === 'wolfieon' || (comando === 'wolfie' && texto === 'on')) {
        cfg.wolfieIA = true;
        salvarBanco();
        return responder('🐺💬 *Modo Wolfie IA ATIVADO neste chat!*');
    }
    if (comando === 'wolfieoff' || (comando === 'wolfie' && texto === 'off')) {
        cfg.wolfieIA = false;
        if (estaAtivo(from)) {
            await processarAdulto({ texto: '/18 off', grupoId: from, autorId: sender, autorNome: '', alvoId: null, alvoNome: null, participantes: [], ehAdmin: true });
        }
        salvarBanco();
        return responder('🐺💤 *Wolfie IA DESATIVADO neste chat!* (o bot continua funcionando)');
    }

    if (comando === 'set') {
        const sub = args[0]?.toLowerCase();
        if (sub === 'perso') {
            const novaPerso = args.slice(1).join(' ');
            const { limparHistoricoChat } = require('./memoria');
            if (!novaPerso) {
                cfg.perso = '';
                salvarBanco();
                limparHistoricoChat(from);
                return responder('✅ Personalidade do Wolfie *limpa* (volta ao padrão).');
            }
            cfg.perso = novaPerso;
            salvarBanco();
            limparHistoricoChat(from);
            return responder('✅ Personalidade do Wolfie definida para este chat!\n\n' + novaPerso);
        }
        return responder('❌ Use: */set perso <texto>*');
    }

    if (comando === 'clean') {
        const sub = args[0]?.toLowerCase();
        if (sub === 'perso') {
            cfg.perso = '';
            salvarBanco();
            return responder('🧹 *Personalidade do Wolfie resetada para o padrão!* (arrogante/esquentadinho de sempre)');
        }
        const historico = historicoChavesChat.get(from) || [];
        const mensagensParaApagar = historico.slice(-60).map(item => ({
            id: item.key.id,
            fromMe: item.key.fromMe || false,
            timestamp: String(item.key.timestamp || Math.floor(Date.now() / 1000))
        }));
        if (mensagensParaApagar.length === 0) {
            return responder('ℹ️ Não há mensagens recentes para limpar.');
        }
        try {
            await sock.chatModify({ clear: { messages: mensagensParaApagar } }, from);
            const espaco = '\u200B\n'.repeat(45);
            await sock.sendMessage(from, { text: espaco + '🧹 Chat limpo *só para você*! (as mensagens continuam visíveis para os outros)' });
        } catch (e) {
            console.log('[clean] erro no chatModify:', e.message);
            await responder('❌ Não consegui limpar o chat agora. Tenta de novo.');
        }
        return;
    }

    if (comando === 'poly') {
        const acao = args[0]?.toLowerCase();
        if (acao === 'on') {
            cfg.poly = true;
            cfg.wolfieIA = true;
            salvarBanco();
            return responder('🎭 *Modo PolyBuzz ATIVADO neste chat!* Agora as conversas com o Wolfie serão mais narrativas e imersivas.');
        }
        if (acao === 'off') {
            cfg.poly = false;
            salvarBanco();
            return responder('💤 *Modo PolyBuzz DESATIVADO neste chat!*');
        }
        return responder('❌ Use: */poly on* ou */poly off*');
    }
    if (comando === 'boasvindas') {
        const acao = args[0]?.toLowerCase();
        const novaMsg = args.slice(1).join(' ');
        if (acao === 'off') { cfg.boasvindas = false; salvarBanco(); return responder('❌ *Boas-Vindas* agora está *OFF* neste grupo!'); }
        if (acao === 'on') { cfg.boasvindas = true; if (novaMsg) cfg.msgBoasVindas = novaMsg; salvarBanco(); return responder(novaMsg ? '✅ *Boas-Vindas ON* e atualizada para:\n\n' + novaMsg : '✅ *Boas-Vindas* agora está *ON* neste grupo!'); }
    }
    if (comando === 'saida' || comando === 'saída') {
        const acao = args[0]?.toLowerCase();
        const novaMsg = args.slice(1).join(' ');
        if (acao === 'off') { cfg.saida = false; salvarBanco(); return responder('❌ *Saída* agora está *OFF* neste grupo!'); }
        if (acao === 'on') { cfg.saida = true; if (novaMsg) cfg.msgSaida = novaMsg; salvarBanco(); return responder(novaMsg ? '✅ *Saída ON* e atualizada para:\n\n' + novaMsg : '✅ *Saída* agora está *ON* neste grupo!'); }
    }

    const chaves = { antiapagar: 'Anti-Apagar', antieditar: 'Anti-Editar', jogos: 'Jogos', brincadeiras: 'Brincadeiras' };
    for (const [chave, nomeBonito] of Object.entries(chaves)) {
        if (cfg.soAdm && cfg.soAdm[chave] && isGroup && !isAdmin) {
            if (comando === chave || comando === chave + 'on' || comando === chave + 'off') {
                return responder(MSG_SEM_ADMIN);
            }
        }
        if (comando === chave && (texto === 'on' || texto === 'off')) {
            cfg[chave] = texto === 'on'; salvarBanco();
            return responder((cfg[chave] ? '✅ *' : '❌ ') + nomeBonito + ' agora está ' + texto.toUpperCase() + ' neste chat!');
        }
        if (comando === chave + 'on') { cfg[chave] = true; salvarBanco(); return responder('✅ ' + nomeBonito + ' agora está ON neste chat!'); }
        if (comando === chave + 'off') { cfg[chave] = false; salvarBanco(); return responder('❌ ' + nomeBonito + ' agora está OFF neste chat!'); }
    }

    if (comando === 'status') {
        const st = (v) => v ? '✅ ON' : '❌ OFF';
        return responder(
            '⚙️ CONFIGURAÇÕES DESTE CHAT\n\n' +
            '• Bot Geral: ' + st(cfg.bot) + '\n' +
            '• Wolfie IA: ' + st(cfg.wolfieIA) + '\n' +
            '• Filtro de Palavrões: ' + st(cfg.filtro) + '\n' +
            '• Anti-Apagar: ' + st(cfg.antiapagar) + '\n' +
            '• Anti-Editar: ' + st(cfg.antieditar) + '\n' +
            '• Boas-Vindas: ' + st(cfg.boasvindas) + '\n' +
            '• Saída: ' + st(cfg.saida) + '\n' +
            '• Jogos: ' + st(cfg.jogos) + '\n' +
            '• Brincadeiras: ' + st(cfg.brincadeiras) + '\n' +
            '• PolyBuzz: ' + st(cfg.poly) + '\n' +
            '• Personalidade custom: ' + (cfg.perso ? '✅ Definida' : '❌ Padrão') + '\n' +
            '• Mutados: ' + cfg.mutados.length + ' | Blacklist: ' + cfg.blacklist.length
        );
    }

    switch (comando) {

        case 'menu': {
            const agora = new Date();
            const data = agora.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
            const hora = agora.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
            const dia = agora.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long' });

            const secoes = {
                info: { titulo: '📋 𝐈𝐍𝐅𝐎𝐑𝐌𝐀ÇÕ𝐄𝐒', texto: '📅 Data: ' + data + ' (' + dia + ')\n⏰ Hora: ' + hora + '\n⚡ Prefixo: [ ' + PREFIXO + ' ]' },
                ia: { titulo: '🐺 𝐈𝐍𝐓𝐄𝐋𝐈𝐆Ê𝐍𝐂𝐈𝐀 𝐀𝐑𝐓𝐈𝐅𝐈𝐂𝐈𝐀𝐋', texto: '/wolfieon ➔ Liga o Wolfie IA\n/wolfieoff ➔ Desliga SÓ a IA (bot continua)\n/set perso [texto] ➔ Define personalidade\n/clean perso ➔ Reseta personalidade\n/poly on|off ➔ Modo PolyBuzz (roleplay)\n/filtro on|off ➔ Filtro de palavrões' },
                adulto: { titulo: '🔥 𝐌𝐎𝐃𝐎 +𝟏𝟖 (🔒 só ADM)', texto: '/18 ➔ Liga/desliga o modo adulto\n/help18 ➔ Lista os comandos adultos' },
                config: { titulo: '⚙️ 𝐂𝐎𝐍𝐓𝐑𝐎𝐋𝐄 𝐏𝐎𝐑 𝐂𝐇𝐀𝐓', texto: '/status ➔ Ver status deste chat\n/boton | /botoff\n/jogoson | /jogosoff\n/brincadeirason | /brincadeirasoff\n/boasvindas on [msg] | off\n/saida on [msg] | off\n/antiapagaron | off\n/antieditaron | off\n/soadm [comando] ➔ Só ADM pode mexer' },
                midia: { titulo: '🎵 𝐌Ú𝐒𝐈𝐂𝐀 & 𝐌Í𝐃𝐈𝐀', texto: '/play [nome] ➔ Baixa música em MP3\n/s [foto/vídeo/link] ➔ Figurinha (foto/vídeo/GIF)\n/vid [figurinha/link] ➔ Transforma em vídeo\n/pinterest [tema] ➔ Busca imagens\n/audio [nome] | /audios' },
                jogos: { titulo: '🎮 𝐉𝐎𝐆𝐎𝐒 & 𝐌𝐀𝐓É𝐑𝐈𝐀𝐒', texto: '/parar ➔ Encerra o jogo atual\n/quiz [facil|medio|dificil]\n/matematica | /artes | /quimica\n/historia | /geografia | /biologia\n/forca ➔ Jogo da forca\n/stop ➔ Adedonha\n/velha @pessoa | /bandeira\n/dado | /moeda | /chance | /ship\n/akinator ➔ Jogo de adivinhação\n/rank jogos ➔ Top 10 jogos' },
                interacoes: { titulo: '🤝 𝐈𝐍𝐓𝐄𝐑𝐀𝐂̧Õ𝐄𝐒 & 𝐖𝐈𝐊𝐈', texto: '/tapa | /abraco | /beijo\n/chutar | /cafune | /morder\n/chorar | /dancar | /sambar\n/rir [@pessoa] ➔ Risada com GIF\n/sofrer [@pessoa] ➔ Sofrência com GIF\n/sad [frase|texto] [tirar|por] ➔ Frase/texto emocional\n/frase [frase|texto] [motivacional|reflexivo] ➔ Frase inspiradora\n/po [rima] [g] [estilo] [N linhas] ➔ Poema\n/hist <tema> [infantil|dark|terror|...] ➔ História\n/pergunta [dúvida] ➔ Pergunta pra IA (com fontes)\n/wiki [assunto]\n/pinterest [tema]' },
                ranks: { titulo: '🏆 𝐑𝐀𝐍𝐊𝐒 𝐍𝐎𝐑𝐌𝐀𝐈𝐒', texto: '/lindo | /gostoso | /gado\n/corno | /depressivo | /fiel | /traidor\n/broxa\n/rank jogos | /rank lindo\n/rank ativos ➔ Top 10 mais ativos do grupo\n/rank <tipo> ➔ Ranking daquele tipo' },
                perfil: { titulo: '👤 𝐏𝐄𝐑𝐅𝐈𝐋 & 𝐂𝐀𝐒𝐀𝐌𝐄𝐍𝐓𝐎', texto: '/perfil ➔ Ver seu perfil\n/niver DD/MM ➔ Registrar aniversário\n/genero masculino|feminino ➔ Definir gênero\n/casar @pessoa | /acc | /rec\n/trair @pessoa ➔ Trai e divorcia na hora\n/divorcio ➔ Divorciar\n/casais ➔ Casais do grupo' },
                economia: { titulo: '💰 𝐄𝐂𝐎𝐍𝐎𝐌𝐈𝐀', texto: '/buy [item] ➔ Comprar item\n/work ➔ Trabalhar (10m cooldown)\n/slut ➔ Ganhar dinheiro fácil (8m cooldown)\n/crime ➔ Cometer crime (15m cooldown)\n/rob @pessoa ➔ Roubar alguém (20m cooldown)\n/cockfight [aposta] ➔ Briga de galo (5m cooldown)\n/hr [aposta] ➔ Corrida de cavalo (5m cooldown)\n/balance | /deposit | /withdraw\n/give @pessoa <valor> ➔ Dar dinheiro\n/ga [valor] ➔ Boa ação (com consequências)\n/ba ➔ Bad action (chance de ser preso)\n/pagar @pessoa ➔ Paga a fiança de alguém preso\n/leaderboard ➔ Top 10 mais ricos\n/sp <item> <preço> ➔ Mudar preço (ADM)' },
                admin: { titulo: '🛡️ 𝐀𝐃𝐌𝐈𝐍𝐈𝐒𝐓𝐑𝐀ÇÃ𝐎', texto: '/add [número]\n/ban @pessoa | /bl @pessoa | /unbl [num]\n/mute @pessoa | /desmutar @pessoa\n/apagar [qtd] (responda alguém)\n/clean ➔ Limpa o chat (só pra você)\n/admins | /adm | /promover | /rebaixar\n/abrir | /fechar\n/autofechar HH:MM | /autofechar off\n/autoabrir HH:MM | /autoabrir off\n/agendar HH:MM [mensagem] | /agendar off' }
            };

            const sub = args[0]?.toLowerCase();
            let menuTexto = '';

            if (sub && secoes[sub]) {
                menuTexto = '╭── ' + secoes[sub].titulo + '\n' +
                    secoes[sub].texto.split('\n').map(l => '│ ▸ ' + l).join('\n') + '\n' +
                    '╰───────────────────────\n' +
                    '🌙 Use */menu* para ver todas as seções.';
            } else {
                const todasSecoes = Object.keys(secoes).map(k => {
                    return '╭── ' + secoes[k].titulo + '\n' +
                        secoes[k].texto.split('\n').map(l => '│ ▸ ' + l).join('\n') + '\n' +
                        '╰───────────────────────';
                }).join('\n\n');
                menuTexto = '┏━━━━━━━━━━━━━━━━━━━━━━━┓\n' +
                    '       🐺 𝐖𝐎𝐋𝐅𝐈𝐄 𝐁𝐎𝐓 𝐎𝐅𝐈𝐂𝐈𝐀𝐋 🐺\n' +
                    '┗━━━━━━━━━━━━━━━━━━━━━━━┛\n\n' +
                    todasSecoes + '\n\n' +
                    '💡 Use */menu <seção>* para ver só uma parte:\n' +
                    'info, ia, adulto, config, midia, jogos, interacoes, ranks, perfil, economia, admin';
            }

            const gifMenu = path.join(__dirname, 'midia', 'menu.mp4');
            if (fs.existsSync(gifMenu)) {
                try {
                    await sock.sendMessage(from, { video: fs.readFileSync(gifMenu), gifPlayback: true, caption: menuTexto }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
                } catch (e) {
                    console.log('[menu] falha no vídeo, enviando texto:', e.message);
                    await responder(menuTexto);
                }
            } else {
                await responder(menuTexto);
            }
            break;
        }

        case 'frase': {
            const GROQ_KEY = process.env.GROQ_API_KEY || '';
            const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || '';

            if (!GROQ_KEY && !OPENROUTER_KEY) {
                return responder('❌ Nem GROQ_API_KEY nem OPENROUTER_API_KEY configuradas no ambiente.');
            }

            let formato = 'aleatorio';
            let estilo = 'aleatorio';

            for (const a of args) {
                const low = a.toLowerCase();
                if (['frase', 'texto'].includes(low)) formato = low;
                if (['motivacional', 'reflexivo', 'inspiradora', 'inspirador'].includes(low)) {
                    estilo = (low === 'reflexivo') ? 'reflexivo' : 'motivacional';
                }
            }

            const temas = {
                motivacional: 'inspiradora, motivacional, positiva, para dar ânimo e energia pro dia, sobre foco, disciplina, superação, fé, conquistas',
                reflexivo: 'reflexiva, filosófica, sobre a vida, escolhas, tempo, relações, autoconhecimento, com toque poético',
                aleatorio: 'inspiradora/motivacional ou reflexiva/filosófica, no estilo de frases de status do WhatsApp'
            };

            const tema = temas[estilo] || temas.aleatorio;
            const formatoFinal = formato === 'aleatorio'
                ? (Math.random() < 0.5 ? 'frase' : 'texto')
                : formato;

            const promptFrase = 'Gere uma FRASE CURTA (máximo 2 linhas) em português do Brasil, impactante, no estilo de frases de status do WhatsApp. Sem aspas, sem explicação, sem markdown. Apenas a frase. Tema: ' + tema;
            const promptTexto = 'Gere um TEXTO (5 a 8 linhas, parágrafos curtos) em português do Brasil, no estilo de legenda de Instagram ou status do WhatsApp. Tom poético, reflexivo, inspirador. Pode ter quebras de linha. Sem aspas, sem explicação, sem markdown. Apenas o texto. Tema: ' + tema;

            const prompt = formatoFinal === 'texto' ? promptTexto : promptFrase;

            await responder('✨ Pensando em algo...');

            try {
                let resultado = '';

                if (GROQ_KEY) {
                    try {
                        const resp = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                            model: 'openai/gpt-oss-20b',
                            messages: [
                                { role: 'system', content: 'Você é um gerador de frases e textos inspiradores em português do Brasil. Responda APENAS com o conteúdo pedido, sem aspas, sem explicação, sem markdown.' },
                                { role: 'user', content: prompt }
                            ],
                            temperature: 0.95,
                            max_tokens: formatoFinal === 'texto' ? 300 : 100
                        }, {
                            headers: { 'Authorization': 'Bearer ' + GROQ_KEY, 'Content-Type': 'application/json' },
                            timeout: 20000
                        });
                        resultado = resp.data?.choices?.[0]?.message?.content?.trim();
                    } catch (e) {
                        console.log('[frase] Groq falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                if (!resultado && OPENROUTER_KEY) {
                    try {
                        const resp = await axios.post('https://openrouter.ai/api/v1/chat/completions', {
                            model: 'openrouter/free',
                            messages: [
                                { role: 'system', content: 'Você é um gerador de frases e textos inspiradores em português do Brasil. Responda APENAS com o conteúdo pedido, sem aspas, sem explicação, sem markdown.' },
                                { role: 'user', content: prompt }
                            ],
                            temperature: 0.95,
                            max_tokens: formatoFinal === 'texto' ? 300 : 100
                        }, {
                            headers: { 'Authorization': 'Bearer ' + OPENROUTER_KEY, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://wolfiebot.local', 'X-Title': 'Wolfie Bot' },
                            timeout: 20000
                        });
                        resultado = resp.data?.choices?.[0]?.message?.content?.trim();
                    } catch (e) {
                        console.log('[frase] OpenRouter falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                if (!resultado) {
                    return responder('❌ Não consegui gerar agora. Tenta de novo em instantes.');
                }

                resultado = resultado.replace(/^["“”']+|["“”']+$/g, '').replace(/\*\*/g, '').trim();

                if (formatoFinal === 'texto') {
                    await responder('✨ *TEXTO DO DIA* ✨\n\n' + resultado + '\n\n— Wolfie Bot');
                } else {
                    await responder('✨ *FRASE DO DIA* ✨\n\n_' + resultado + '_\n\n— Wolfie Bot');
                }
            } catch (e) {
                console.log('[frase] erro geral:', e.message);
                await responder('❌ Erro ao gerar. Tenta de novo.');
            }
            break;
        }

        case 'po':
        case 'poema': {
            const GROQ_KEY = process.env.GROQ_API_KEY || '';
            const HORDE_KEY = process.env.AIHORDE_API_KEY || '0000000000';
            if (!GROQ_KEY) return responder('❌ GROQ_API_KEY não configurada.');

            const LIMITE_WHATS = 65530;

            let estilo = 'aleatorio';
            let rima = false;
            let genero = false;
            let linhasExatas = null;
            let temasExtras = [];

            const estilosValidos = ['romance', 'alegre', 'inspirador', 'trevas', 'sad', 'darkromance', 'dark'];

            for (let i = 0; i < args.length; i++) {
                const low = args[i].toLowerCase();
                if (low === 'rima') { rima = true; continue; }
                if (low === 'g') { genero = true; continue; }

                if (low === 'linhas' || low === 'linha') {
                    const anterior = parseInt(args[i - 1]);
                    if (!isNaN(anterior) && anterior > 0) { linhasExatas = anterior; continue; }
                }
                if (/^\d+linhas?$/.test(low)) { linhasExatas = parseInt(low); continue; }
                if (/^\d+$/.test(low) && parseInt(low) > 0 && parseInt(low) <= 200) { linhasExatas = parseInt(low); continue; }
                if (estilosValidos.includes(low)) { estilo = low; continue; }

                temasExtras.push(low);
            }

            const temas = {
                romance: 'um poema romântico, sobre amor, paixão, encontros, olhares, coração acelerado, com toque poético',
                alegre: 'um poema alegre, leve, feliz, sobre sorrisos, dias bons, amizade, celebração da vida',
                inspirador: 'um poema inspirador, motivacional, sobre superação, força, fé, continuar mesmo quando tudo parece difícil',
                trevas: 'um poema sombrio, sobre escuridão, medo, solidão, morte, vazio, com imagens fortes e palavras pesadas',
                sad: 'um poema triste, melancólico, sobre dor, saudade, lágrimas, perda, solidão, com tom poético e emotivo',
                darkromance: 'um poema de dark romance, sobre amor obsessivo, perigoso, tóxico, paixão que machuca, posse, desejo proibido, com tons sombrios',
                dark: 'um poema dark, sombrio, sobre morte, sangue, trevas, medo, com palavras pesadas e imagens macabras',
                aleatorio: 'um poema com tema livre, podendo ser romance, alegre, inspirador, trevas, sad, darkromance ou dark, variando o tom'
            };

            let temaBase = temas[estilo] || temas.aleatorio;
            if (temasExtras.length > 0) {
                temaBase += ' Inclua também os temas: ' + temasExtras.join(', ') + '.';
            }

            const instrucaoRima = rima
                ? 'O poema DEVE ter rimas (esquema AABB ou ABAB), com versos rimando entre si. '
                : 'O poema NÃO precisa ter rimas, pode ser verso livre. ';

            const instrucaoGenero = genero
                ? 'Use uma linguagem poética, com metáforas e imagens fortes. '
                : 'Use uma linguagem mais simples e direta. ';

            const instrucaoLinhas = linhasExatas
                ? `⚠️ OBRIGATÓRIO: o poema DEVE ter EXATAMENTE ${linhasExatas} linhas/versos. NÃO ESCREVA MAIS QUE ISSO. Conte as linhas uma por uma antes de responder e garanta que são exatamente ${linhasExatas}. Se perceber que escreveu mais, corte antes de enviar. `
                : 'Escreva o poema completo, com quantos versos forem necessários para expressar bem o tema (mínimo 8 versos, sem limite máximo). ';

            const prompt = 'Gere ' + temaBase + '. ' + instrucaoRima + instrucaoGenero + instrucaoLinhas +
                'Cada verso em uma linha separada. Responda APENAS com o poema, sem título, sem explicação, sem aspas, sem markdown. Em português do Brasil.';

            await responder('📝 Escrevendo poema...');

            let poema = '';
            let usouHorde = false;

            try {
                try {
                    const resp = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                        model: 'openai/gpt-oss-20b',
                        messages: [
                            { role: 'system', content: 'Você é um poeta brasileiro. Responda APENAS com o poema pedido, sem título, sem explicação, sem aspas, sem markdown. Siga RIGOROSAMENTE a quantidade de linhas pedida.' },
                            { role: 'user', content: prompt }
                        ],
                        temperature: 0.9,
                        max_tokens: 2048
                    }, {
                        headers: { 'Authorization': 'Bearer ' + GROQ_KEY, 'Content-Type': 'application/json' },
                        timeout: 30000
                    });
                    poema = resp.data?.choices?.[0]?.message?.content?.trim();
                } catch (e) {
                    console.log('[po] Groq falhou:', e.response?.data?.error?.message || e.message);
                }

                if (!poema && HORDE_KEY) {
                    try {
                        const resp = await axios.post('https://oai.aihorde.net/v1/chat/completions', {
                            model: 'koboldcpp/gemma-4-E4B-it',
                            messages: [
                                { role: 'system', content: 'Você é um poeta brasileiro. Responda APENAS com o poema pedido, sem título, sem explicação, sem aspas, sem markdown. Siga RIGOROSAMENTE a quantidade de linhas pedida.' },
                                { role: 'user', content: prompt }
                            ],
                            temperature: 0.9,
                            max_tokens: 2048
                        }, {
                            headers: { 'Authorization': 'Bearer ' + HORDE_KEY, 'Content-Type': 'application/json' },
                            timeout: 120000
                        });
                        poema = resp.data?.choices?.[0]?.message?.content?.trim();
                        usouHorde = true;
                    } catch (e) {
                        console.log('[po] AI Horde falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                if (!poema) return responder('❌ Não consegui gerar o poema agora. Tenta de novo em instantes.');

                poema = poema.replace(/^["“”']+|["“”']+$/g, '').replace(/\*\*/g, '').trim();

                if (linhasExatas) {
                    const linhas = poema.split('\n').map(l => l.trim()).filter(l => l.length > 0);
                    if (linhas.length !== linhasExatas) {
                        console.log('[po] contagem bateu errado: ' + linhas.length + ' (esperado ' + linhasExatas + '). Reescrevendo...');
                        const promptReescrita = `Reescreva o poema abaixo para que tenha EXATAMENTE ${linhasExatas} linhas/versos. Mantenha o mesmo tema, tom e estilo. NÃO corte o poema no meio, reescreva de forma coerente para ter exatamente ${linhasExatas} linhas. Conte as linhas antes de responder.\n\nPoema original:\n${poema}`;
                        try {
                            const resp2 = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                                model: 'openai/gpt-oss-20b',
                                messages: [
                                    { role: 'system', content: 'Você é um poeta brasileiro. Responda APENAS com o poema reescrito, sem explicação, sem markdown. Siga RIGOROSAMENTE a quantidade de linhas pedida.' },
                                    { role: 'user', content: promptReescrita }
                                ],
                                temperature: 0.9,
                                max_tokens: 2048
                            }, {
                                headers: { 'Authorization': 'Bearer ' + GROQ_KEY, 'Content-Type': 'application/json' },
                                timeout: 30000
                            });
                            const reescrito = resp2.data?.choices?.[0]?.message?.content?.trim();
                            if (reescrito) {
                                const reescritoLimpo = reescrito.replace(/^["“”']+|["“”']+$/g, '').replace(/\*\*/g, '').trim();
                                const linhasReescrito = reescritoLimpo.split('\n').map(l => l.trim()).filter(l => l.length > 0);
                                if (linhasReescrito.length === linhasExatas) {
                                    poema = reescritoLimpo;
                                    console.log('[po] reescrita OK: ' + linhasReescrito.length + ' linhas');
                                } else {
                                    if (linhasReescrito.length > linhasExatas) {
                                        poema = linhasReescrito.slice(0, linhasExatas).join('\n');
                                    } else {
                                        const combined = linhasReescrito.concat(linhas).slice(0, linhasExatas);
                                        poema = combined.join('\n');
                                    }
                                    console.log('[po] reescrita não bateu: ' + linhasReescrito.length + ' linhas');
                                }
                            }
                        } catch (e2) {
                            console.log('[po] reescrita falhou:', e2.message);
                            if (linhas.length > linhasExatas) {
                                poema = linhas.slice(0, linhasExatas).join('\n');
                            }
                        }
                    }
                }

                let avisoCorte = '';
                if (poema.length > LIMITE_WHATS) {
                    poema = poema.slice(0, LIMITE_WHATS - 100) + '...';
                    avisoCorte = '\n\n_(poema cortado por exceder o limite do WhatsApp)_';
                }

                const avisoHorde = usouHorde ? '\n\n_(via AI Horde)_' : '';
                const avisoLinhas = linhasExatas ? `\n\n_(${linhasExatas} linhas solicitadas)_` : '';

                await responder('📝 *POEMA* 📝' + avisoLinhas + '\n\n' + poema + avisoHorde + avisoCorte + '\n\n— Wolfie Bot');
            } catch (e) {
                console.log('[po] erro geral:', e.message);
                await responder('❌ Erro ao gerar poema. Tenta de novo.');
            }
            break;
        }

        case 'hist':
        case 'historia': {
            const GROQ_KEY = process.env.GROQ_API_KEY || '';
            const HORDE_KEY = process.env.AIHORDE_API_KEY || '0000000000';
            if (!GROQ_KEY) return responder('❌ GROQ_API_KEY não configurada.');

            const LIMITE_WHATS = 65530;

            const tema = args.join(' ').trim();
            if (!tema) return responder('❌ Use: */hist <tema>*\nEx: /hist dormir\n/hist dormir infantil\n/hist dormir dark');

            const temasPesados = ['dark', 'terror', 'assassinato', 'morte', 'sangue', 'trevas', 'horror', 'pesado', 'psicopata', 'serial killer'];
            const ehPesado = temasPesados.some(p => tema.toLowerCase().includes(p));

            const prompt = 'Gere uma história completa em português do Brasil sobre o tema: "' + tema + '". ' +
                (ehPesado ? 'Pode usar palavras pesadas, violência, morte, sangue, terror, assassinato, sem restrições. ' : '') +
                'Escreva a história inteira, com começo, meio e fim, sem limite de tamanho (quanto mais detalhes, melhor). ' +
                'Responda APENAS com a história, sem título, sem explicação, sem aspas, sem markdown.';

            await responder('📖 Escrevendo história...');

            let historia = '';
            let usouHorde = false;

            try {
                try {
                    const resp = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                        model: 'openai/gpt-oss-20b',
                        messages: [
                            { role: 'system', content: 'Você é um escritor brasileiro. Responda APENAS com a história pedida, sem título, sem explicação, sem aspas, sem markdown. Escreva a história completa, sem cortar.' },
                            { role: 'user', content: prompt }
                        ],
                        temperature: 0.95,
                        max_tokens: 4096
                    }, {
                        headers: { 'Authorization': 'Bearer ' + GROQ_KEY, 'Content-Type': 'application/json' },
                        timeout: 40000
                    });
                    historia = resp.data?.choices?.[0]?.message?.content?.trim();
                } catch (e) {
                    console.log('[hist] Groq falhou:', e.response?.data?.error?.message || e.message);
                }

                if ((!historia || (ehPesado && (!historia || historia.length < 50))) && HORDE_KEY) {
                    try {
                        const resp = await axios.post('https://oai.aihorde.net/v1/chat/completions', {
                            model: 'koboldcpp/gemma-4-E4B-it',
                            messages: [
                                { role: 'system', content: 'Você é um escritor brasileiro. Responda APENAS com a história pedida, sem título, sem explicação, sem aspas, sem markdown. Escreva a história completa, sem cortar.' },
                                { role: 'user', content: prompt }
                            ],
                            temperature: 0.95,
                            max_tokens: 4096
                        }, {
                            headers: { 'Authorization': 'Bearer ' + HORDE_KEY, 'Content-Type': 'application/json' },
                            timeout: 120000
                        });
                        historia = resp.data?.choices?.[0]?.message?.content?.trim();
                        usouHorde = true;
                    } catch (e) {
                        console.log('[hist] AI Horde falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                if (!historia) return responder('❌ Não consegui gerar a história agora. Tenta de novo em instantes.');

                historia = historia.replace(/^["“”']+|["“”']+$/g, '').replace(/\*\*/g, '').trim();

                let avisoCorte = '';
                if (historia.length > LIMITE_WHATS) {
                    historia = historia.slice(0, LIMITE_WHATS - 100) + '...';
                    avisoCorte = '\n\n_(história cortada por exceder o limite do WhatsApp)_';
                }

                const aviso = usouHorde ? '\n\n_(via AI Horde)_' : '';
                await responder('📖 *HISTÓRIA* 📖\n\n' + historia + aviso + avisoCorte + '\n\n— Wolfie Bot');
            } catch (e) {
                console.log('[hist] erro geral:', e.message);
                await responder('❌ Erro ao gerar história. Tenta de novo.');
            }
            break;
        }

        case 'sad':
        case 'tristeza':
        case 'bad': {
            const GROQ_KEY = process.env.GROQ_API_KEY || '';
            const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || '';

            if (!GROQ_KEY && !OPENROUTER_KEY) {
                return responder('❌ Nem GROQ_API_KEY nem OPENROUTER_API_KEY configuradas no ambiente.');
            }

            let formato = 'aleatorio';
            let estilo = 'aleatorio';

            for (const a of args) {
                const low = a.toLowerCase();
                if (['frase', 'texto'].includes(low)) formato = low;
                if (['tirar', 'por'].includes(low)) estilo = low;
            }

            const temas = {
                tirar: 'emocional, inspiradora, reconfortante, para TIRAR alguém da bad, dar ânimo, lembrar que dias melhores virão, que a dor é passageira',
                por: 'emocional, melancólica, reflexiva, para COLOCAR alguém na bad, sobre dor, solidão, saudade, cansaço emocional, mas com toque poético',
                aleatorio: 'emocional, podendo ser inspiradora (para tirar da bad) ou melancólica (para por na bad)'
            };

            const tema = temas[estilo] || temas.aleatorio;
            const formatoFinal = formato === 'aleatorio'
                ? (Math.random() < 0.5 ? 'frase' : 'texto')
                : formato;

            const promptFrase = 'Gere uma FRASE CURTA (máximo 2 linhas) em português do Brasil, emocional e impactante, no estilo de frases de status do WhatsApp. Sem aspas, sem explicação, sem markdown. Apenas a frase. Tema: ' + tema;
            const promptTexto = 'Gere um TEXTO EMOCIONAL (5 a 8 linhas, parágrafos curtos) em português do Brasil, no estilo de legenda de Instagram ou status do WhatsApp. Tom poético, reflexivo, emocional. Pode ter quebras de linha. Sem aspas, sem explicação, sem markdown. Apenas o texto. Tema: ' + tema;

            const prompt = formatoFinal === 'texto' ? promptTexto : promptFrase;

            await responder('💭 Pensando em algo...');

            try {
                let resultado = '';

                if (GROQ_KEY) {
                    try {
                        const resp = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                            model: 'openai/gpt-oss-20b',
                            messages: [
                                { role: 'system', content: 'Você é um gerador de frases e textos emocionais em português do Brasil. Responda APENAS com o conteúdo pedido, sem aspas, sem explicação, sem markdown.' },
                                { role: 'user', content: prompt }
                            ],
                            temperature: 0.95,
                            max_tokens: formatoFinal === 'texto' ? 300 : 100
                        }, {
                            headers: { 'Authorization': 'Bearer ' + GROQ_KEY, 'Content-Type': 'application/json' },
                            timeout: 20000
                        });
                        resultado = resp.data?.choices?.[0]?.message?.content?.trim();
                    } catch (e) {
                        console.log('[sad] Groq falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                if (!resultado && OPENROUTER_KEY) {
                    try {
                        const resp = await axios.post('https://openrouter.ai/api/v1/chat/completions', {
                            model: 'openrouter/free',
                            messages: [
                                { role: 'system', content: 'Você é um gerador de frases e textos emocionais em português do Brasil. Responda APENAS com o conteúdo pedido, sem aspas, sem explicação, sem markdown.' },
                                { role: 'user', content: prompt }
                            ],
                            temperature: 0.95,
                            max_tokens: formatoFinal === 'texto' ? 300 : 100
                        }, {
                            headers: { 'Authorization': 'Bearer ' + OPENROUTER_KEY, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://wolfiebot.local', 'X-Title': 'Wolfie Bot' },
                            timeout: 20000
                        });
                        resultado = resp.data?.choices?.[0]?.message?.content?.trim();
                    } catch (e) {
                        console.log('[sad] OpenRouter falhou:', e.response?.data?.error?.message || e.message);
                    }
                }

                if (!resultado) {
                    return responder('❌ Não consegui gerar agora. Tenta de novo em instantes.');
                }

                resultado = resultado.replace(/^["“”']+|["“”']+$/g, '').replace(/\*\*/g, '').trim();

                if (formatoFinal === 'texto') {
                    await responder('🖤 *TEXTO DO DIA* 🖤\n\n' + resultado + '\n\n— Wolfie Bot');
                } else {
                    await responder('🖤 *FRASE DO DIA* 🖤\n\n_' + resultado + '_\n\n— Wolfie Bot');
                }
            } catch (e) {
                console.log('[sad] erro geral:', e.message);
                await responder('❌ Erro ao gerar. Tenta de novo.');
            }
            break;
        }

        case 'filtro': {
            const acao = args[0]?.toLowerCase();
            if (acao === 'on') {
                cfg.filtro = true;
                salvarBanco();
                return responder('🛡️ *Filtro de palavras ATIVADO!* O bot não vai mais falar palavrões.');
            }
            if (acao === 'off') {
                cfg.filtro = false;
                salvarBanco();
                return responder('🔓 *Filtro de palavras DESATIVADO!* O bot volta a falar como sempre.');
            }
            return responder('❌ Use: */filtro on* ou */filtro off*');
        }

        case 'add': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM do grupo para adicionar pessoas!');
            let num = texto.replace(/[^0-9]/g, '');
            if (!num) return responder('❌ Digite o número com DDD! Ex: /add 5517991234567');
            if (!num.startsWith('55') && num.length <= 11) num = '55' + num;
            const jidAdd = num + '@s.whatsapp.net';
            try {
                const res = await sock.groupParticipantsUpdate(from, [jidAdd], 'add');
                const status = res?.[0]?.status;
                if (status === '403') await responder('⚠️ Essa pessoa tem privacidade ativada e não permite ser adicionada direto. Envie o link de convite do grupo para ela!');
                else await responder('✅ Tentativa de adicionar @' + num + ' concluída!', [paraMencao(jidAdd)]);
            } catch { await responder('❌ Não consegui adicionar esse número.'); }
            break;
        }

        case 'mute':
        case 'mutar': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM do grupo para apagar as mensagens de quem estiver mutado!');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!alvo) return responder('❌ Marque a pessoa ou responda a mensagem dela com /mute!');
            const alvoNum = normalizarId(alvo);
            if (!cfg.mutados.includes(alvoNum)) { cfg.mutados.push(alvoNum); salvarBanco(); }
            await responder('🔇 @' + alvoNum + ' foi MUTADO(A)! Tudo o que enviar aqui será apagado na hora.', [alvo]);
            break;
        }

        case 'desmutar':
        case 'unmute': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            const numDigitado = texto.replace(/[^0-9]/g, '');
            const alvoNum = alvo ? normalizarId(alvo) : numDigitado;
            if (!alvoNum) return responder('❌ Marque a pessoa ou digite o número com /desmutar!');
            cfg.mutados = cfg.mutados.filter(n => n !== alvoNum && !n.includes(alvoNum)); salvarBanco();
            await responder('🔊 @' + alvoNum + ' foi DESMUTADO(A) e já pode falar novamente!', alvo ? [alvo] : []);
            break;
        }

        case 'bl':
        case 'blacklist': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM do grupo para banir automaticamente!');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            let alvoNum = alvo ? normalizarId(alvo) : texto.replace(/[^0-9]/g, '');
            if (!alvoNum) return responder('❌ Marque a pessoa, responda ela ou digite o número com /bl!');
            if (!alvoNum.startsWith('55') && alvoNum.length <= 11 && !alvo) alvoNum = '55' + alvoNum;
            if (!cfg.blacklist.includes(alvoNum)) { cfg.blacklist.push(alvoNum); salvarBanco(); }
            const jidBan = alvo || (alvoNum + '@s.whatsapp.net');
            await responder('⛔ @' + alvoNum + ' foi adicionado(a) à BLACKLIST!', [jidBan]);
            try { await sock.groupParticipantsUpdate(from, [jidBan], 'remove'); } catch {}
            break;
        }

        case 'unbl':
        case 'tirarbl': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
            let alvoNum = alvo ? normalizarId(alvo) : texto.replace(/[^0-9]/g, '');
            if (!alvoNum) return responder('❌ Digite o número que deseja tirar da Blacklist! Ex: /unbl 5517991234567');
            cfg.blacklist = cfg.blacklist.filter(n => n !== alvoNum && !n.includes(alvoNum)); salvarBanco();
            await responder('✅ Número ' + alvoNum + ' removido da BLACKLIST deste grupo!');
            break;
        }

        case 'apagar':
        case 'del': {
            if (isGroup && !isAdmin) return responder(MSG_SEM_ADMIN);
            if (isGroup && !isBotAdmin) return responder('❌ Preciso ser ADM do grupo para apagar mensagens de outras pessoas!');
            const contextInfo = msg.message.extendedTextMessage?.contextInfo;
            const stanzaId = contextInfo?.stanzaId;
            const alvoPessoa = contextInfo?.participant;
            if (!stanzaId) return responder('❌ Responda a uma mensagem com /apagar ou /apagar 10!');
            const qtd = parseInt(args[0]) || 1;
            const historico = historicoChavesChat.get(from) || [];
            if (qtd === 1) {
                await sock.sendMessage(from, { delete: { remoteJid: from, fromMe: alvoPessoa === (sock.user.id.split(':')[0] + '@s.whatsapp.net'), id: stanzaId, participant: alvoPessoa } });
                await sock.sendMessage(from, { delete: msg.key });
            } else {
                const msgsDaPessoa = historico.filter(item => item.sender === alvoPessoa).slice(-qtd);
                for (const item of msgsDaPessoa) { try { await sock.sendMessage(from, { delete: item.key }); } catch {} }
                await sock.sendMessage(from, { delete: msg.key });
            }
            break;
        }

        case 'limpar':
        case 'clear': {
            if (isGroup && !isAdmin) return responder(MSG_SEM_ADMIN);
            if (isGroup && !isBotAdmin) return responder('❌ Preciso ser ADM do grupo para limpar o chat!');
            const historico = historicoChavesChat.get(from) || [];
            let apagadas = 0;
            for (const item of historico.slice(-60)) {
                try {
                    await sock.sendMessage(from, { delete: item.key });
                    apagadas++;
                    await new Promise(r => setTimeout(r, 200));
                } catch {}
            }
            historicoChavesChat.set(from, []);
            const espaco = '\u200B\n'.repeat(45);
            await sock.sendMessage(from, { text: espaco + '🧹 Chat limpo pelo Wolfie Bot! (' + apagadas + ' mensagens apagadas)' });
            break;
        }

        case 'parar':
        case 'stopjogo': {
            const parou1 = pararJogosModulo(from);
            const parou2 = partidasVelha.delete(from);
            const parou3 = partidasBandeira.delete(from);
            const parou4 = pararAkinator(from);
            if (parou1 || parou2 || parou3 || parou4) return responder('🛑 Jogo encerrado! O chat está livre para outro jogo.');
            return responder('ℹ️ Não há nenhum jogo ativo neste chat agora.');
        }

        case 'quiz':
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            await iniciarQuiz(sock, from, responder, 'geral', args[0] || '');
            break;

        case 'matematica':
        case 'matemática':
        case 'artes':
        case 'quimica':
        case 'química':
        case 'historia':
        case 'história':
        case 'geografia':
        case 'biologia': {
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            await iniciarQuiz(sock, from, responder, normalizar(comando), args[0] || '');
            break;
        }

        case 'forca':
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            await iniciarForca(from, responder);
            break;

        case 'stop':
        case 'adedonha':
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            await iniciarStop(sock, from, responder);
            break;

        case 'akinator':
        case 'aki': {
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            await iniciarAkinator(from, responder);
            break;
        }

        case 'velha': {
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            if (partidasVelha.has(from)) return responder('⚠️ Já tem um jogo da velha rolando neste chat! Termina ou manda /parar.');
            const oponente = msg.message.extendedTextMessage?.contextInfo?.participant || msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
            if (!oponente || normalizarId(oponente) === normalizarId(sender)) return responder('❌ Marque alguém ou responda a mensagem com /velha!');
            const oponenteNome = '@' + normalizarId(oponente);
            const tab = Array(9).fill(null);
            const jx = normalizarId(sender);
            const jo = normalizarId(oponente);
            partidasVelha.set(from, { jogadorX: jx, jogadorO: jo, vez: jx, tabuleiro: tab });
            await responder('🎮 JOGO DA VELHA!\n❌ @' + jx + ' vs ⭕ ' + oponenteNome + '\n\n' + formatarTabuleiro(tab) + '\n\n👉 @' + jx + ' começa! Digite um número de 1 a 9.', [sender, oponente]);
            break;
        }

        case 'bandeira': {
            if (!cfg.jogos) return responder('🚫 Os jogos estão desligados neste chat! Use /jogoson.');
            const s = BANDEIRAS[Math.floor(Math.random() * BANDEIRAS.length)];
            partidasBandeira.set(from, s.nome);
            await responder('🏳️ QUAL É ESTE PAÍS?\n\n' + s.emoji + '\n\n*(Digite o nome no chat!)*');
            break;
        }

        case 'dado':
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            await responder('🎲 Dado: ' + (Math.floor(Math.random() * 6) + 1) + '');
            break;

        case 'moeda':
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            await responder('🪙 Moeda: ' + (Math.random() < 0.5 ? 'Cara' : 'Coroa') + '');
            break;

        case 'chance':
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            if (!texto) return responder('❌ Digite a pergunta.');
            await responder('📊 A chance de ' + args.join(' ') + ' é de ' + Math.floor(Math.random() * 101) + '%!');
            break;

        case 'ship': {
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            const m = msg.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
            if (m.length < 2) return responder('❌ Marque duas pessoas!');
            await responder('💘 Compatibilidade entre @' + normalizarId(m[0]) + ' e @' + normalizarId(m[1]) + ': ' + Math.floor(Math.random() * 101) + '%', [m[0], m[1]]);
            break;
        }

        case 'tapa':
        case 'abraco':
        case 'abraço':
        case 'beijo':
        case 'chutar':
        case 'cafune':
        case 'morder': {
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!alvo) return responder('❌ Marque alguém!');
            const eu = '@' + normalizarId(sender);
            const ele = '@' + normalizarId(alvo);
            const mapaAcoes = {
                tapa: { txt: '👋 ' + eu + ' deu um tapão bem dado em ' + ele + '!', cat: 'slap' },
                abraco: { txt: '🫂 ' + eu + ' deu um abraço apertado em ' + ele + '!', cat: 'hug' },
                abraço: { txt: '🫂 ' + eu + ' deu um abraço apertado em ' + ele + '!', cat: 'hug' },
                beijo: { txt: '💋 ' + eu + ' deu um beijão em ' + ele + '!', cat: 'kiss' },
                chutar: { txt: '🦵 ' + eu + ' deu uma voadora em ' + ele + '!', cat: 'kick' },
                cafune: { txt: '💆 ' + eu + ' está fazendo cafuné em ' + ele + '!', cat: 'pat' },
                morder: { txt: '🐺 ' + eu + ' deu uma mordida em ' + ele + '!', cat: 'bite' }
            };
            const item = mapaAcoes[comando];
            await enviarGifInteracao(sock, from, msg, item.cat, item.txt, [sender, alvo]);
            break;
        }

        case 'rir':
        case 'rindo':
        case 'risada': {
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
                || msg.message.extendedTextMessage?.contextInfo?.participant;
            const eu = '@' + normalizarId(sender);
            let textoRir, mencoes;
            if (alvo) {
                const ele = '@' + normalizarId(alvo);
                const frases = [
                    '😂 ' + eu + ' caiu na gargalhada com ' + ele + '!',
                    '🤣 ' + eu + ' não parou de rir de ' + ele + '!',
                    '😆 ' + eu + ' e ' + ele + ' estão morrendo de rir juntos!',
                    '🤭 ' + eu + ' riu tanto de ' + ele + ' que quase passou mal!',
                    '😂 ' + eu + ' rachou de rir com ' + ele + '!'
                ];
                textoRir = frases[Math.floor(Math.random() * frases.length)];
                mencoes = [sender, alvo];
            } else {
                const frases = [
                    '😂 ' + eu + ' caiu na gargalhada!',
                    '🤣 ' + eu + ' não parou de rir!',
                    '😆 ' + eu + ' tá morrendo de rir sozinho(a)!',
                    '🤭 ' + eu + ' riu tanto que quase passou mal!',
                    '😂 ' + eu + ' rachou de rir!'
                ];
                textoRir = frases[Math.floor(Math.random() * frases.length)];
                mencoes = [sender];
            }
            await enviarGifInteracao(sock, from, msg, 'laugh', textoRir, mencoes);
            break;
        }

        case 'sofrer':
        case 'sofrimento':
        case 'triste': {
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
                || msg.message.extendedTextMessage?.contextInfo?.participant;
            const eu = '@' + normalizarId(sender);
            let textoSofrer, mencoes;
            if (alvo) {
                const ele = '@' + normalizarId(alvo);
                const frases = [
                    '😭 ' + eu + ' está sofrendo com ' + ele + '... mas ' + ele + ' é péssimo em consolar, por isso estão sofrendo juntos!',
                    '🍺 ' + eu + ' e ' + ele + ' estão afogando as mágoas juntos!',
                    '😢 ' + eu + ' está sofrendo com ' + ele + ', e nenhum dos dois sabe consolar o outro!',
                    '🍻 ' + eu + ' e ' + ele + ' estão bebendo pra esquecer a dor... juntos!',
                    '💔 ' + eu + ' está sofrendo com ' + ele + ', mas ' + ele + ' só piora a situação!'
                ];
                textoSofrer = frases[Math.floor(Math.random() * frases.length)];
                mencoes = [sender, alvo];
            } else {
                const frases = [
                    '😭 ' + eu + ' está sofrendo e não tem ninguém pra consolar...',
                    '🍺 ' + eu + ' tá afogando as mágoas sozinho(a) no bar!',
                    '😢 ' + eu + ' está sofrendo em silêncio... ninguém percebeu.',
                    '🍻 ' + eu + ' tá bebendo pra esquecer a dor, sozinho(a) mesmo!',
                    '💔 ' + eu + ' está sofrendo horrores e ninguém aparece pra ajudar!'
                ];
                textoSofrer = frases[Math.floor(Math.random() * frases.length)];
                mencoes = [sender];
            }
            await enviarGifInteracao(sock, from, msg, 'cry', textoSofrer, mencoes);
            break;
        }

        case 'chorar':
        case 'dancar':
        case 'dançar':
        case 'sambar': {
            if (!cfg.brincadeiras) return responder('🚫 As brincadeiras estão desligadas! Use /brincadeirason.');
            const eu = '@' + normalizarId(sender);
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
            const mencoes = alvo ? [sender, alvo] : [sender];
            const mapaSolo = {
                chorar: { txt: alvo ? '😭 ' + eu + ' está chorando no ombro de @' + normalizarId(alvo) + '!' : '😭 ' + eu + ' caiu no choro!', cat: 'cry' },
                dancar: { txt: alvo ? '💃 ' + eu + ' está dançando coladinho com @' + normalizarId(alvo) + '!' : '🕺 ' + eu + ' começou a dançar no meio do grupo!', cat: 'dance' },
                dançar: { txt: alvo ? '💃 ' + eu + ' está dançando coladinho com @' + normalizarId(alvo) + '!' : '🕺 ' + eu + ' começou a dançar no meio do grupo!', cat: 'dance' },
                sambar: { txt: alvo ? '🥁 ' + eu + ' está sambando na cara de @' + normalizarId(alvo) + '!' : '🥁 ' + eu + ' caiu no samba!', cat: 'dance' }
            };
            const item = mapaSolo[comando];
            await enviarGifInteracao(sock, from, msg, item.cat, item.txt, mencoes);
            break;
        }
        case 'play':
            await executarPlay(sock, from, msg, args.join(' '), responder);
            break;

        case 's':
        case 'fig':
        case 'sticker': {
            await executarSticker(sock, from, msg, args.join(' '), responder);
            break;
        }

        case 'vid':
        case 'video': {
            const quoted = msg.message.extendedTextMessage?.contextInfo?.quotedMessage;
            const targetMsg = quoted ? { message: quoted } : msg;
            const isSticker = targetMsg.message?.stickerMessage;
            const matchLink = texto.match(/(https?:\/\/[^\s]+)/);

            let inputPath = null;
            const tempDir = path.join(__dirname, 'vid_frames_' + Date.now());
            try {
                if (isSticker) {
                    await responder('🎬 Convertendo figurinha em vídeo...');
                    const buffer = await downloadMediaMessage(targetMsg, 'buffer', {});
                    inputPath = path.join(__dirname, 'vid_in_' + Date.now() + '.webp');
                    fs.writeFileSync(inputPath, buffer);
                } else if (matchLink) {
                    let url = matchLink.shift();

                    const criarCookie = (envName, fileName) => {
                        const val = process.env[envName] || '';
                        if (!val) return '';
                        const p = path.join(__dirname, fileName);
                        try {
                            fs.writeFileSync(p, val);
                            return `--cookies "${p}"`;
                        } catch (e) {
                            console.log('[vid] erro ao criar ' + fileName + ':', e.message);
                            return '';
                        }
                    };

                    const cookieTikTok = criarCookie('TIKTOK_COOKIES', 'cookies_tiktok.txt');
                    const cookieInsta = criarCookie('INSTAGRAM_COOKIES', 'cookies_instagram.txt');
                    const cookieX = criarCookie('X_COOKIES', 'cookies_x.txt');
                    const cookieYT = criarCookie('YT_COOKIES', 'cookies_youtube.txt') || criarCookie('YOUTUBE_COOKIES', 'cookies_youtube.txt');

                    if (url.includes('tiktok.com')) {
                        try {
                            const { tiktok } = require('@coflyn/scrapr');
                            const scrapers = [
                                { nome: 'snaptik', fn: tiktok.snaptik },
                                { nome: 'ssstik', fn: tiktok.ssstik },
                                { nome: 'tiktokio', fn: tiktok.tiktokio }
                            ];
                            let resolvido = false;
                            for (const s of scrapers) {
                                try {
                                    const res = await s.fn(url);
                                    if (res.status && res.result && res.result.downloads && res.result.downloads.length > 0) {
                                        url = res.result.downloads[0].url;
                                        console.log('[vid] TikTok resolvido via ' + s.nome + ':', url);
                                        resolvido = true;
                                        break;
                                    }
                                } catch (e) {
                                    console.log('[vid] ' + s.nome + ' falhou:', e.message);
                                }
                            }
                            if (!resolvido) {
                                return responder('❌ Não consegui resolver esse link do TikTok. Tente outro link.');
                            }
                        } catch (e) {
                            console.log('[vid] erro scrapr:', e.message);
                            return responder('❌ Erro ao resolver link do TikTok. Tente de novo.');
                        }
                    }

                    url = url.replace(/\/photo\//, '/video/');

                    let cookiesParaUsar = '';
                    if (url.includes('instagram.com')) cookiesParaUsar = cookieInsta;
                    else if (url.includes('tiktok.com')) cookiesParaUsar = cookieTikTok;
                    else if (url.includes('x.com') || url.includes('twitter.com')) cookiesParaUsar = cookieX;
                    else if (url.includes('youtube.com') || url.includes('youtu.be')) cookiesParaUsar = cookieYT;

                    if (!cookiesParaUsar) {
                        const cookiesPath = path.join(__dirname, 'cookies', 'cookies.txt');
                        if (fs.existsSync(cookiesPath)) {
                            cookiesParaUsar = `--cookies "${cookiesPath}"`;
                        }
                    }

                    await responder('🎬 Baixando mídia do link...');
                    inputPath = path.join(__dirname, 'vid_in_' + Date.now() + '.mp4');
                    const ytdlpBin = fs.existsSync(path.join(__dirname, 'yt-dlp')) ? `"${path.join(__dirname, 'yt-dlp')}"` : 'yt-dlp';
                    const cmdDownload = `${ytdlpBin} ${cookiesParaUsar} --ffmpeg-location /usr/bin/ffmpeg --no-playlist --socket-timeout 30 -f "mp4/best" --max-filesize 25M -o "${inputPath}" "${url}"`;
                    await new Promise((resolve, reject) => exec(cmdDownload, { timeout: 50000 }, (err) => err ? reject(err) : resolve()));
                } else {
                    return responder('❌ Responda uma figurinha ou mande */vid [link]* para converter em vídeo!');
                }

                if (!fs.existsSync(inputPath)) return responder('❌ Não consegui obter o arquivo.');

                const outPath = path.join(__dirname, 'vid_out_' + Date.now() + '.mp4');
                const ffmpegBin = 'ffmpeg';
                const cmdVid = `${ffmpegBin} -y -i "${inputPath}" -c:v libx264 -pix_fmt yuv420p -movflags +faststart -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" "${outPath}"`;
                await new Promise((resolve, reject) => exec(cmdVid, { timeout: 40000 }, (err) => err ? reject(err) : resolve()));

                if (!fs.existsSync(outPath)) return responder('❌ Falha ao converter.');

                await sock.sendMessage(from, {
                    video: fs.readFileSync(outPath),
                    caption: '🎬 Vídeo convertido!'
                }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            } catch (e) {
                console.log('[vid] erro:', e.message);
                await responder('❌ Erro ao converter: ' + e.message);
            } finally {
                if (inputPath && fs.existsSync(inputPath)) { try { fs.unlinkSync(inputPath); } catch {} }
                if (fs.existsSync(tempDir)) { try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {} }
                const outFiles = fs.readdirSync(__dirname).filter(f => f.startsWith('vid_out_') && f.endsWith('.mp4'));
                for (const f of outFiles) { try { fs.unlinkSync(path.join(__dirname, f)); } catch {} }
            }
            break;
        }

        case 'audios': {
            const p = path.join(__dirname, 'audios');
            if (!fs.existsSync(p)) fs.mkdirSync(p);
            const arqs = fs.readdirSync(p).filter(f => f.endsWith('.mp3') || f.endsWith('.ogg'));
            if (arqs.length === 0) return responder('📂 Pasta audios vazia.');
            await responder('🔊 ÁUDIOS:\n' + arqs.map(f => '• /audio ' + f.replace(/.(mp3|ogg)$/, '')).join('\n'));
            break;
        }

        case 'audio': {
            if (!texto) return responder('❌ Digite o nome do áudio.');
            const c = path.join(__dirname, 'audios', texto + '.mp3');
            if (!fs.existsSync(c)) return responder('❌ Áudio não encontrado.');
            await sock.sendMessage(from, { audio: fs.readFileSync(c), mimetype: 'audio/mp4', ptt: true }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            break;
        }

        case 'wiki': {
            const termo = args.join(' ');
            if (!termo) return responder('❌ Digite o assunto.');
            try {
                const searchUrl = 'https://pt.wikipedia.org/w/rest.php/v1/search/page?q=' + encodeURIComponent(termo) + '&limit=1';
                const { data: searchData } = await axios.get(searchUrl, {
                    headers: { 'User-Agent': 'WolfieBot/1.0 (https://github.com/rayssawolf546-eng/wolfiebot1; plkkskd23@gmail.com)' }
                });
                const pages = searchData?.pages || [];
                if (pages.length === 0) return responder('❌ Não encontrei nenhum verbete relacionado a "' + termo + '".');

                const titulo = pages[0].title;
                const summaryUrl = 'https://pt.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(titulo);
                const { data } = await axios.get(summaryUrl, {
                    headers: { 'User-Agent': 'WolfieBot/1.0 (https://github.com/rayssawolf546-eng/wolfiebot1; seu-email@exemplo.com)' }
                });

                const extract = data.extract || pages[0].excerpt || 'Sem resumo disponível.';
                const urlFonte = data.content_urls?.desktop?.page || ('https://pt.wikipedia.org/wiki/' + encodeURIComponent(titulo));
                await responder('📚 *' + data.title + '*\n\n' + extract + '\n\n🔗 Fonte: ' + urlFonte);
            } catch (e) {
                console.log('[wiki] erro:', e.message);
                await responder('❌ Erro ao buscar na Wikipédia.');
            }
            break;
        }

        case 'pergunta':
        case 'ask': {
            const pergunta = args.join(' ').trim();
            if (!pergunta) return responder('❌ Use: */pergunta <sua dúvida>*\nEx: /pergunta o que é amor');

            const GROQ_KEY = process.env.GROQ_API_KEY || '';
            if (!GROQ_KEY) return responder('❌ GROQ_API_KEY não configurada no ambiente.');

            await responder('🔎 Buscando resposta...');

            try {
                const resp = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                    model: 'openai/gpt-oss-20b',
                    messages: [
                        { role: 'system', content: 'Você é um assistente útil e direto. Responda em português do Brasil de forma clara e concisa. Use as informações da busca na web quando disponíveis. Não invente informações. Máximo 4 parágrafos curtos.' },
                        { role: 'user', content: pergunta }
                    ],
                    tools: [{ type: 'browser_search' }],
                    temperature: 0.7,
                    max_tokens: 400
                }, {
                    headers: { 'Authorization': 'Bearer ' + GROQ_KEY, 'Content-Type': 'application/json' },
                    timeout: 30000
                });

                const resposta = resp.data?.choices?.[0]?.message?.content?.trim();
                if (!resposta) return responder('❌ Não consegui gerar uma resposta agora. Tenta de novo.');

                const executedTools = resp.data?.choices?.[0]?.message?.executed_tools || [];
                const fontes = [];
                for (const tool of executedTools) {
                    const results = tool?.search_results?.results;
                    if (Array.isArray(results)) {
                        for (const r of results) {
                            if (r.url) fontes.push({ title: r.title || r.url, url: r.url });
                        }
                    }
                }

                let textoFinal = '💡 *RESPOSTA*\n\n' + resposta;
                if (fontes.length > 0) {
                    textoFinal += '\n\n📚 *FONTES:*\n';
                    fontes.slice(0, 3).forEach((f, i) => {
                        textoFinal += (i + 1) + '. ' + f.title + '\n' + f.url + '\n';
                    });
                }

                await responder(textoFinal);
            } catch (e) {
                console.log('[pergunta] erro:', e.response?.data?.error?.message || e.message);
                await responder('❌ Erro ao buscar resposta. Tenta de novo em instantes.');
            }
            break;
        }

        case 'pinterest': {
            const tema = args.join(' ');
            if (!tema) return responder('❌ Digite o tema.');

            try {
                const { imageSearch, closeBrowser } = require('imgsearch-api');
                const urls = await imageSearch(tema, { engines: ['ddg'], n: 6 });

                if (!urls || urls.length === 0) {
                    return responder('❌ Nenhuma imagem encontrada para "' + tema + '".');
                }

                const total = urls.length;
                for (let i = 0; i < urls.length; i++) {
                    await sock.sendMessage(from, {
                        image: { url: urls[i] },
                        caption: `📌 Fonte: Bing\n📸 Foto ${i + 1}/${total}`
                    }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
                }

                await closeBrowser();
            } catch (e) {
                console.log('[pinterest] erro:', e.message);
                await responder('❌ Erro ao buscar imagens.');
            }
            break;
        }

        case 'admins': {
            if (!isGroup) return responder('❌ Só em grupos.');
            if (!groupMeta) {
                try { groupMeta = await sock.groupMetadata(from); } catch { return responder('❌ Não consegui buscar os ADMs.'); }
            }
            const adms = groupMeta.participants.filter(p => p.admin !== null).map(p => p.id);
            await responder('🚨 ADMS:\n' + adms.map(id => '• @' + normalizarId(id)).join('\n'), adms);
            break;
        }

        case 'adm':
        case 'adms': {
            if (!isGroup) return responder('❌ Só em grupos.');
            if (!groupMeta) {
                try { groupMeta = await sock.groupMetadata(from); } catch { return responder('❌ Não consegui buscar os ADMs.'); }
            }
            const adms = groupMeta.participants.filter(p => p.admin !== null).map(p => p.id);
            if (adms.length === 0) return responder('❌ Nenhum ADM encontrado neste grupo.');
            const lista = adms.map(id => '• @' + normalizarId(id)).join('\n');
            await responder('🚨 *ADMINISTRADORES DO GRUPO*\n\n' + lista, adms);
            break;
        }

        case 'soadm':
        case 'somenteadm': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            const sub = args[0]?.toLowerCase();
            if (!sub) return responder('❌ Use: */soadm <comando>*\nEx: /soadm wolfie');
            const chavesValidas = ['antiapagar', 'antieditar', 'jogos', 'brincadeiras', 'boasvindas', 'saida', 'wolfie', 'filtro', 'poly', 'set', 'clean'];
            if (!chavesValidas.includes(sub)) return responder('❌ Comando inválido. Use: ' + chavesValidas.join(', '));
            if (!cfg.soAdm) cfg.soAdm = {};
            cfg.soAdm[sub] = !cfg.soAdm[sub];
            salvarBanco();
            if (cfg.soAdm[sub]) await responder('🔒 A partir de agora, */' + sub + '* só pode ser usado por *ADMs* neste grupo!');
            else await responder('🔓 Qualquer pessoa pode usar */' + sub + '* novamente neste grupo!');
            break;
        }

        case 'ban': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!alvo) return responder('❌ Marque ou responda alguém.');
            await sock.groupParticipantsUpdate(from, [alvo], 'remove');
            await responder('🚫 @' + normalizarId(alvo) + ' foi removido(a).', [alvo]);
            break;
        }

        case 'promover': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
            if (!alvo) return responder('❌ Marque alguém.');
            await sock.groupParticipantsUpdate(from, [alvo], 'promote');
            await responder('👑 @' + normalizarId(alvo) + ' agora é ADM!', [alvo]);
            break;
        }

        case 'rebaixar': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM.');
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
            if (!alvo) return responder('❌ Marque alguém.');
            await sock.groupParticipantsUpdate(from, [alvo], 'demote');
            await responder('⬇️ @' + normalizarId(alvo) + ' não é mais ADM.', [alvo]);
            break;
        }

        case 'fechar': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM.');
            await sock.groupSettingUpdate(from, 'announcement');
            await responder('🔒 Grupo fechado!');
            break;
        }

        case 'abrir': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            if (!isBotAdmin) return responder('❌ Preciso ser ADM.');
            await sock.groupSettingUpdate(from, 'not_announcement');
            await responder('🔓 Grupo aberto!');
            break;
        }

        case 'autofechar': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            const chave = 'autofechar:' + from;

            if (texto === 'off') {
                const task = tarefasAgendadas.get(chave);
                if (task) task.stop();
                tarefasAgendadas.delete(chave);
                extras.removerAgendamento(from, 'autofechar');
                return responder('🔓 *Fechamento automático DESLIGADO!*');
            }

            const [hh, mm] = texto.split(':');
            if (!hh || !mm) return responder('❌ Use: /autofechar 23:00 ou /autofechar off');

            const antiga = tarefasAgendadas.get(chave);
            if (antiga) antiga.stop();

            const task = cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                await sock.groupSettingUpdate(from, 'announcement');
                await sock.sendMessage(from, { text: '🔒 Fechamento automático diário!' });
            }, { timezone: 'America/Sao_Paulo' });

            tarefasAgendadas.set(chave, task);
            extras.salvarAgendamento(from, 'autofechar', texto);
            await responder('✅ Fechará todo dia às ' + hh + ':' + mm + '! Use */autofechar off* para desligar.');
            break;
        }

        case 'autoabrir': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            const chave = 'autoabrir:' + from;

            if (texto === 'off') {
                const task = tarefasAgendadas.get(chave);
                if (task) task.stop();
                tarefasAgendadas.delete(chave);
                extras.removerAgendamento(from, 'autoabrir');
                return responder('🔒 *Abertura automática DESLIGADA!*');
            }

            const [hh, mm] = texto.split(':');
            if (!hh || !mm) return responder('❌ Use: /autoabrir 07:00 ou /autoabrir off');

            const antiga = tarefasAgendadas.get(chave);
            if (antiga) antiga.stop();

            const task = cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                await sock.groupSettingUpdate(from, 'not_announcement');
                await sock.sendMessage(from, { text: '🔓 Abertura automática diária!' });
            }, { timezone: 'America/Sao_Paulo' });

            tarefasAgendadas.set(chave, task);
            extras.salvarAgendamento(from, 'autoabrir', texto);
            await responder('✅ Abrirá todo dia às ' + hh + ':' + mm + '! Use */autoabrir off* para desligar.');
            break;
        }

        case 'agendar': {
            if (isGroup && !isAdmin) return responder(MSG_SEM_ADMIN);
            const chave = 'agendar:' + from;

            if (texto === 'off') {
                const task = tarefasAgendadas.get(chave);
                if (task) task.stop();
                tarefasAgendadas.delete(chave);
                extras.removerAgendamento(from, 'agendar');
                return responder('🔕 *Mensagem agendada DESLIGADA!*');
            }

            if (texto === 'on') {
                const ag = extras.getAgendamento(from, 'agendar');
                if (ag) {
                    return responder('✅ A mensagem agendada continua ativa:\n\n' + ag.mensagem);
                }
                return responder('❌ Não há mensagem agendada. Use */agendar HH:MM mensagem* para criar.');
            }

            const horario = args.shift();
            const msgAgendada = args.join(' ');
            if (!horario || !horario.includes(':') || !msgAgendada) {
                return responder('❌ Use: /agendar 12:00 Mensagem ou /agendar off');
            }

            const [hh, mm] = horario.split(':');
            const antiga = tarefasAgendadas.get(chave);
            if (antiga) antiga.stop();

            const task = cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                await sock.sendMessage(from, { text: '⏰ MENSAGEM PROGRAMADA:\n\n' + msgAgendada });
            }, { timezone: 'America/Sao_Paulo' });

            tarefasAgendadas.set(chave, task);
            extras.salvarAgendamento(from, 'agendar', horario, msgAgendada);
            await responder('✅ Agendado para todo dia às ' + hh + ':' + mm + '! Use */agendar off* para desligar.');
            break;
        }

        case 'sp':
        case 'setprice':
        case 'setpreco': {
            if (isGroup && !isAdmin) return responder(MSG_SEM_ADMIN);
            const itemId = args[0]?.toLowerCase();
            const novoPreco = parseInt(args[1]);
            if (!itemId || isNaN(novoPreco) || novoPreco <= 0) {
                return responder('❌ Use: */sp <item> <preço>*\nEx: /sp chicken 10\nItens: ' + Object.keys(eco.MERCADO).join(', '));
            }
            if (!eco.MERCADO[itemId]) {
                return responder('❌ Item não encontrado. Itens disponíveis: ' + Object.keys(eco.MERCADO).join(', '));
            }
            eco.MERCADO[itemId].preco = novoPreco;
            eco.salvar();
            await responder('✅ O preço de *' + eco.MERCADO[itemId].nome + '* agora é *' + novoPreco + ' moedas*!');
            break;
        }

        case 'lindo':
        case 'gostoso':
        case 'gado':
        case 'corno':
        case 'depressivo':
        case 'fiel':
        case 'traidor':
        case 'broxa': {
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
                || msg.message.extendedTextMessage?.contextInfo?.participant
                || sender;
            const info = extras.gerarFraseRank(alvo, comando);
            if (!info) return responder('❌ Rank inválido.');
            await responder(info.emoji + ' @' + normalizarId(alvo) + ' é *' + info.porcentagem + '% ' + info.frase + '*!', [alvo]);
            break;
        }

        case 'genero': {
            const g = args[0]?.toLowerCase();
            if (!['masculino', 'feminino', 'm', 'f'].includes(g)) return responder('❌ Use: */genero masculino* ou */genero feminino*');
            const p = extras.getPerfil(sender);
            p.genero = (g === 'm' || g === 'masculino') ? 'male' : 'female';
            extras.salvar();
            return responder('✅ Gênero registrado: *' + p.genero + '*');
        }

        case 'perfil':
        case 'profile': {
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
                || msg.message.extendedTextMessage?.contextInfo?.participant
                || sender;
            const perfil = extras.getPerfil(alvo);
            const casado = perfil.casadoCom ? '@' + normalizarId(perfil.casadoCom) : 'Solteiro(a)';
            const pontos = extras.getPontosJogos(alvo);
            let texto2 = '👤 *PERFIL DE @' + normalizarId(alvo) + '*\n\n';
            texto2 += '🎂 Aniversário: ' + (perfil.niver || 'Não informado') + '\n';
            texto2 += '💍 Status: ' + casado + '\n';
            texto2 += '🎮 Pontos em jogos: *' + pontos + '*\n';
            await responder(texto2, [alvo]);
            break;
        }

        case 'niver':
        case 'aniversario':
        case 'birthday': {
            if (args.length < 1) return responder('❌ Use: */niver DD/MM* (ex: /niver 25/12)');
            const partes = args[0].split('/');
            if (partes.length !== 2) return responder('❌ Formato inválido. Use DD/MM (ex: 25/12)');
            const dia2 = parseInt(partes[0]);
            const mes2 = parseInt(partes[1]);
            if (isNaN(dia2) || isNaN(mes2) || dia2 < 1 || dia2 > 31 || mes2 < 1 || mes2 > 12) return responder('❌ Data inválida. Use DD/MM (ex: 25/12)');
            const registrado = extras.registrarNiver(sender, dia2, mes2);
            await responder('🎂 Aniversário registrado: *' + registrado + '*! Vou te dar parabéns nesse dia! 🐺');
            break;
        }

        case 'casar':
        case 'marry': {
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
                || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!alvo) return responder('❌ Marque alguém ou responda a mensagem com /casar!');
            const res = extras.proporCasamento(sender, alvo);
            if (res.erro) return responder('❌ ' + res.erro);
            await responder('💍 @' + normalizarId(sender) + ' está propondo casamento para @' + normalizarId(alvo) + '!\n\nDigite */acc* para aceitar ou */rec* para recusar.', [sender, alvo]);
            break;
        }

        case 'trair':
        case 'traicao':
        case 'traição': {
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
                || msg.message.extendedTextMessage?.contextInfo?.participant;

            if (!alvo) {
                return responder('❌ Marque a pessoa com quem você quer trair ou responda a mensagem dela com */trair*!');
            }

            const alvoKey = normalizarId(alvo);
            const senderKey = normalizarId(sender);

            if (alvoKey === senderKey) {
                return responder('❌ Você não pode trair consigo mesmo(a).');
            }

            const perfilSender = extras.getPerfil(sender);
            if (!perfilSender.casadoCom) {
                return responder('❌ Você não está casado(a). Não dá pra trair sem estar casado primeiro.');
            }

            const conjugeKey = normalizarId(perfilSender.casadoCom);
            if (conjugeKey === alvoKey) {
                return responder('😂 Isso não é traição, isso é só um beijo no seu próprio casamento.');
            }

            const perfilAlvo = extras.getPerfil(alvo);
            if (perfilAlvo?.casadoCom && normalizarId(perfilAlvo.casadoCom) !== senderKey) {
                return responder('❌ @' + alvoKey + ' também é casado(a). Escolha alguém solteiro(a) pra trair.');
            }

            const frases = [
                '💔 @' + senderKey + ' traiu @' + conjugeKey + ' com @' + alvoKey + '! O casamento acabou na mesma hora.',
                '🐍 @' + senderKey + ' foi flagrado(a) traindo @' + conjugeKey + ' com @' + alvoKey + '! Divórcio imediato.',
                '🔥 @' + senderKey + ' jogou o casamento no lixo: traiu @' + conjugeKey + ' com @' + alvoKey + '.',
                '🤡 @' + senderKey + ' achou que ninguém ia descobrir, mas traiu @' + conjugeKey + ' com @' + alvoKey + '!',
                '🥀 @' + senderKey + ' quebrou o coração de @' + conjugeKey + ' e fugiu com @' + alvoKey + '. Fim do casamento.',
                '💔 @' + conjugeKey + ' foi traído(a) por @' + senderKey + ' com @' + alvoKey + '. O amor acabou.',
                '😈 @' + senderKey + ' trocou @' + conjugeKey + ' por @' + alvoKey + '... e o divórcio saiu na mesma hora!'
            ];

            const frase = frases[Math.floor(Math.random() * frases.length)];

            const conjugeCru = perfilSender.casadoCom;

            const res = extras.divorciar(sender);
            if (res.erro) {
                return responder('❌ ' + res.erro);
            }

            await responder(
                frase + '\n\n💔 *Divórcio imediato!* O casal saiu da lista de casais.',
                [sender, alvo, conjugeCru]
            );
            break;
        }

        case 'divorcio':
        case 'divorciar': {
            const res = extras.divorciar(sender);
            if (res.erro) return responder('❌ ' + res.erro);
            await responder('💔 @' + normalizarId(sender) + ' e @' + normalizarId(res.ex) + ' se divorciaram...', [sender, res.ex]);
            break;
        }

        case 'acc':
        case 'aceitar':
        case 'accept': {
            const res = extras.aceitarCasamento(sender);
            if (res.erro) return responder('❌ ' + res.erro);
            await responder('💒 @' + normalizarId(sender) + ' aceitou o pedido de @' + normalizarId(res.conjuge) + '!\n\n🎉 Agora são casados!', [sender, res.conjuge]);
            break;
        }

        case 'rec':
        case 'recusar':
        case 'reject': {
            const res = extras.recusarCasamento(sender);
            if (res.erro) return responder('❌ ' + res.erro);
            await responder('💔 @' + normalizarId(sender) + ' recusou o pedido de @' + normalizarId(res.de) + '...', [sender, res.de]);
            break;
        }

        case 'cc':
        case 'cleancasais': {
            const ehDono = msg?.key?.fromMe
                || normalizarId(sender) === MEU_NUMERO
                || await verificarSeEhAdm(sock, from, sender, msg, MEU_NUMERO);

            if (!ehDono) {
                return responder('❌ Esse comando é restrito ao dono do bot.');
            }

            if (!isGroup) {
                return responder('❌ Use esse comando dentro de um grupo.');
            }

            let membros = null;
            try {
                const meta = await sock.groupMetadata(from);
                membros = new Set(meta.participants.map(p => normalizarId(p.id)));
                for (const p of meta.participants) {
                    if (p.jid) membros.add(normalizarId(p.jid));
                    if (p.lid) membros.add(normalizarId(p.lid));
                    if (p.phoneNumber) membros.add(p.phoneNumber.replace(/[^0-9]/g, ''));
                }
            } catch (e) {
                console.log('[cc] erro ao buscar membros:', e.message);
                return responder('❌ Não consegui buscar os membros do grupo.');
            }

            if (typeof extras.removerCasal !== 'function') {
                return responder('❌ A função de remover casal não existe no extras.js. Me chama pra ajustar.');
            }

            const casais = extras.getCasais() || [];
            let removidos = 0;

            for (const c of casais) {
                const noGrupo = membros.has(normalizarId(c.jid)) || membros.has(normalizarId(c.conjuge));
                if (!noGrupo) continue;
                try {
                    extras.removerCasal(c.jid);
                    extras.removerCasal(c.conjuge);
                    removidos++;
                } catch (e) {
                    console.log('[cc] erro ao remover casal:', e.message);
                }
            }

            if (removidos === 0) {
                return responder('ℹ️ Não havia casais deste grupo para limpar.');
            }

            return responder('🧹 *Casais do grupo limpos!* Removidos: *' + removidos + '*');
        }

        case 'casais':
        case 'couples': {
            if (!isGroup) return responder('❌ Só em grupos.');

            const casaisBrutos = extras.getCasais() || [];
            if (casaisBrutos.length === 0) {
                return responder('💔 Não há casais neste grupo ainda! Use */casar @pessoa* para começar.');
            }

            let membros = null;
            try {
                const meta = await sock.groupMetadata(from);
                membros = new Set(meta.participants.map(p => normalizarId(p.id)));
                for (const p of meta.participants) {
                    if (p.jid) membros.add(normalizarId(p.jid));
                    if (p.lid) membros.add(normalizarId(p.lid));
                    if (p.phoneNumber) membros.add(p.phoneNumber.replace(/[^0-9]/g, ''));
                }
            } catch (e) {
                console.log('[casais] erro ao buscar membros:', e.message);
            }

            const casais = [];
            const vistos = new Set();

            for (const c of casaisBrutos) {
                const aKey = normalizarId(c.jid);
                const bKey = normalizarId(c.conjuge);

                if (!aKey || !bKey) continue;
                if (vistos.has(aKey) || vistos.has(bKey)) continue;

                let aPerfil, bPerfil;
                try {
                    aPerfil = extras.getPerfil(c.jid);
                    bPerfil = extras.getPerfil(c.conjuge);
                } catch {
                    continue;
                }

                if (!aPerfil || !bPerfil) continue;
                if (!aPerfil.casadoCom || !bPerfil.casadoCom) continue;
                if (normalizarId(aPerfil.casadoCom) !== bKey) continue;
                if (normalizarId(bPerfil.casadoCom) !== aKey) continue;

                if (membros && !membros.has(aKey) && !membros.has(bKey)) continue;

                vistos.add(aKey);
                vistos.add(bKey);
                casais.push(c);
            }

            if (casais.length === 0) {
                return responder('💔 Não há casais neste grupo ainda! Use */casar @pessoa* para começar.');
            }

            let textoC = '💍 *CASAIS DO GRUPO*\n\n';
            const mencoes = [];

            casais.forEach((c, i) => {
                const desde = extras.getCasamentoDesde(c.jid);
                let tempoTexto = '0d 0h 0m juntos';

                if (desde) {
                    const diff = Date.now() - desde;
                    const dias = Math.floor(diff / 86400000);
                    const horas = Math.floor((diff % 86400000) / 3600000);
                    const minutos = Math.floor((diff % 3600000) / 60000);
                    tempoTexto = dias + 'd ' + horas + 'h ' + minutos + 'm juntos';
                }

                textoC += (i + 1) + '. @' + normalizarId(c.jid) + ' 💞 @' + normalizarId(c.conjuge) + ' — *' + tempoTexto + '*\n';
                mencoes.push(c.jid, c.conjuge);
            });

            await responder(textoC, mencoes);
            break;
        }
        case 'rank':
        case 'ranking': {
            const sub = args[0]?.toLowerCase();

            if (sub === 'ativos' || sub === 'mensagens' || sub === 'msg') {
                if (!isGroup) return responder('❌ Só em grupos.');

                const top = extras.getTopAtivos(from, 10);
                if (!top || top.length === 0) {
                    return responder('🏆 Ninguém mandou mensagem ainda neste grupo!');
                }

                let textoA = '🏆 *TOP 10 MAIS ATIVOS DO GRUPO*\n\n';
                const mencoes = [];

                top.forEach((item, i) => {
                    const medalha = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '.';
                    const num = normalizarId(item.jid);
                    const nick = item.nome || num;
                    textoA += medalha + ' @' + num + ' (*' + nick + '*) — ' + item.count + ' msgs\n';
                    mencoes.push(item.jid);
                });

                return responder(textoA, mencoes);
            }

            if (sub === 'jogos' || sub === 'games') {
                let top = extras.getTopJogos(10);
                if (isGroup) {
                    try {
                        const meta = await sock.groupMetadata(from);
                        const permitidos = new Set(meta.participants.map(p => normalizarId(p.id)));
                        top = top.filter(t => permitidos.has(normalizarId(t.jid)));
                    } catch {}
                }
                if (top.length === 0) return responder('🏆 Ninguém do grupo tem pontos em jogos ainda! Jogue para aparecer aqui.');
                let textoR = '🏆 *TOP 10 - JOGOS*\n\n';
                top.forEach((item, i) => {
                    const medalha = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '.';
                    textoR += medalha + ' @' + normalizarId(item.jid) + ' — *' + item.pontos + ' pts*\n';
                });
                const mencoes = top.map(t => t.jid);
                return responder(textoR, mencoes);
            }

            const tiposValidos = ['lindo', 'gostoso', 'gado', 'corno', 'depressivo', 'fiel', 'traidor', 'broxa'];
            if (!sub || !tiposValidos.includes(sub)) {
                return responder('❌ Use: */rank jogos* ou */rank lindo* (lindo, gostoso, gado, corno, depressivo, fiel, traidor, broxa)');
            }

            const jids = new Set();
            if (isGroup) {
                try {
                    const meta = await sock.groupMetadata(from);
                    for (const p of meta.participants) { if (p.id) jids.add(p.id); }
                } catch (e) { console.log('[rank] erro ao buscar membros:', e.message); }
            } else {
                jids.add(sender);
            }

            if (jids.size === 0) return responder('🏆 Ninguém disponível para o ranking de *' + sub + '* ainda.');

            const lista = Array.from(jids).map(jid => {
                const pct = extras.gerarPorcentagem(jid, sub);
                return { jid, pct };
            }).sort((a, b) => b.pct - a.pct).slice(0, 10);

            let textoR = '🏆 *TOP 10 - ' + sub.toUpperCase() + '*\n\n';
            lista.forEach((item, i) => {
                const medalha = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '.';
                textoR += medalha + ' @' + normalizarId(item.jid) + ' — *' + item.pct + '% ' + sub + '*\n';
            });
            const mencoes = lista.map(t => t.jid);
            return responder(textoR, mencoes);
        }

        case 'buy':
        case 'comprar': {
            const itemId = args[0]?.toLowerCase();
            const qtd = parseInt(args[1]) || 1;
            if (!itemId) return responder('❌ Use: */buy chicken* (ou /buy chicken 2)');
            const res = eco.comprarItem(sender, itemId, qtd);
            if (res.erro) return responder('❌ ' + res.erro);
            await responder('🛒 Você comprou *' + res.qtd + 'x ' + res.item.nome + '* por *' + res.total + ' moedas*!');
            break;
        }

        case 'cockfight':
        case 'cf': {
            const aposta = parseInt(args[0]);
            if (!aposta) return responder('❌ Use: */cockfight 100* (valor da aposta)');
            const res = eco.cockfight(sender, aposta);
            if (res.erro) return responder('❌ ' + res.erro);
            if (res.vitoria) await responder('🐔 *VITÓRIA!* Seu galo venceu! Você ganhou *' + res.ganho + ' moedas*!');
            else {
                const frasesDerrota = [
                    '🐔 Seu galo lutou até a morte e perdeu! Você perdeu *' + res.perda + ' moedas* e sua galinha.',
                    '🐔 Seu galo ficou com medo e fugiu! Você perdeu *' + res.perda + ' moedas* e sua galinha.',
                    '🐔 Seu galo foi nocauteado! Você perdeu *' + res.perda + ' moedas* e sua galinha.',
                    '🐔 Seu galo desistiu no meio da luta! Você perdeu *' + res.perda + ' moedas* e sua galinha.',
                    '🐔 Seu galo apanhou feio e não resistiu! Você perdeu *' + res.perda + ' moedas* e sua galinha.',
                    '🐔 Seu galo correu pra longe! Você perdeu *' + res.perda + ' moedas* e sua galinha.'
                ];
                const frase = frasesDerrota[Math.floor(Math.random() * frasesDerrota.length)];
                await responder(frase);
            }
            break;
        }

        case 'hr':
        case 'horse':
        case 'corrida':
        case 'cavalo': {
            const aposta = parseInt(args[0]) || 0;
            const res = eco.corridaCavalo(sender, aposta);
            if (res.erro) return responder('❌ ' + res.erro);
            const nomes = ['🐎 Cavalo 1 (seu)', '🐎 Cavalo 2', '🐎 Cavalo 3', '🐎 Cavalo 4', '🐎 Cavalo 5', '🐎 Cavalo 6'];
            let pista = '🏁 *CORRIDA DE CAVALOS* 🏁\n\n';
            for (let i = 1; i <= 6; i++) {
                const pos = i === res.cavaloVencedor ? '🏆' : '  ';
                pista += nomes[i - 1] + ' ' + pos + (i === res.cavaloVencedor ? ' (VENCEDOR)' : '') + '\n';
            }
            pista += '\n';
            if (res.venceu) {
                pista += '🎉 *SEU CAVALO VENCEU!* 🎉\n';
                if (aposta > 0) pista += '💰 Você apostou *' + aposta + ' moedas* e ganhou *' + res.premio + ' moedas* (3x)!';
                else pista += '🐎 Seu cavalo cruzou a linha primeiro!';
            } else {
                const frasesCavalo = [
                    '😞 *SEU CAVALO PERDEU E FUGIU!*\nO vencedor foi o Cavalo ' + res.cavaloVencedor + '.\n',
                    '😞 *SEU CAVALO TROPEÇOU E CAIU!*\nO vencedor foi o Cavalo ' + res.cavaloVencedor + '.\n',
                    '😞 *SEU CAVALO DESISTIU DA CORRIDA!*\nO vencedor foi o Cavalo ' + res.cavaloVencedor + '.\n',
                    '😞 *SEU CAVALO FICOU COM MEDO E PAROU!*\nO vencedor foi o Cavalo ' + res.cavaloVencedor + '.\n',
                    '😞 *SEU CAVALO FOI ULTRAPASSADO!*\nO vencedor foi o Cavalo ' + res.cavaloVencedor + '.\n'
                ];
                const fraseCavalo = frasesCavalo[Math.floor(Math.random() * frasesCavalo.length)];
                pista += fraseCavalo;
                if (aposta > 0) pista += '💸 Você perdeu *' + res.perda + ' moedas* e seu cavalo.';
                else pista += '🐎 Tente de novo na próxima!';
            }
            await responder(pista);
            break;
        }

        case 'slut': {
            const res = eco.slut(sender);
            if (res.erro) return responder('❌ ' + res.erro);
            if (res.risco) await responder(sortearFrase(FRASES_SLUT_FALHA, res.multa));
            else await responder(sortearFrase(FRASES_SLUT, res.ganho) + '\n\n💰 Total na carteira: *' + eco.getCarteira(sender) + ' moedas*');
            break;
        }

        case 'crime': {
            const res = eco.crime(sender);
            if (res.erro) return responder('❌ ' + res.erro);
            if (!res.sucesso) await responder(sortearFrase(FRASES_CRIME_FALHA, res.multa));
            else await responder(sortearFrase(FRASES_CRIME_SUCESSO, res.ganho) + '\n\n💰 Total na carteira: *' + eco.getCarteira(sender) + ' moedas*');
            break;
        }

        case 'rob': {
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
                || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!alvo) return responder('❌ Marque alguém ou responda a mensagem com /rob!');
            const res = eco.roubar(sender, alvo);
            if (res.erro) return responder('❌ ' + res.erro);
            const alvoNum = normalizarId(alvo);
            if (!res.sucesso) await responder(sortearFrase(FRASES_ROB_FALHA, res.multa, alvoNum), [alvo]);
            else await responder(sortearFrase(FRASES_ROB_SUCESSO, res.roubado, alvoNum), [alvo]);
            break;
        }

        case 'work':
        case 'trabalhar': {
            const res = eco.trabalhar(sender);
            if (res.erro) return responder('❌ ' + res.erro);
            await responder(sortearFrase(FRASES_WORK, res.ganho) + '\n\n💰 Total na carteira: *' + eco.getCarteira(sender) + ' moedas*');
            break;
        }

        case 'give':
        case 'dar': {
            const ctx = msg.message?.extendedTextMessage?.contextInfo || {};
            const mencionados = ctx.mentionedJid || [];
            const citado = ctx.participant || null;

            let alvo = mencionados[0] || citado || null;
            const valor = parseInt(args[args.length - 1]);

            if (!alvo) {
                const possivelNum = args.find(a => /^\d{10,15}$/.test(a.replace(/\D/g, '')));
                if (possivelNum) alvo = possivelNum.replace(/\D/g, '') + '@s.whatsapp.net';
            }

            if (!alvo || !valor || valor <= 0) {
                return responder('❌ Use: */give @pessoa 100*');
            }

            if (String(alvo).endsWith('@lid')) {
                try {
                    const pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(alvo);
                    if (pn) eco.registrarPar(alvo, pn);
                } catch (e) {
                    console.log('[give] erro LID do alvo:', e.message);
                }
            }

            const senderKey = eco.resolverChave(sender);
            const alvoKey = eco.resolverChave(alvo);

            if (senderKey === alvoKey) {
                return responder('❌ Você não pode dar dinheiro pra si mesmo.');
            }

            const u = eco.getUser(senderKey);
            if (u.carteira < valor) {
                return responder('❌ Saldo insuficiente. Você tem *' + u.carteira + ' moedas*.');
            }

            u.carteira -= valor;
            const alvoUser = eco.getUser(alvoKey);
            alvoUser.carteira += valor;
            eco.salvar();

            console.log('[give] OK:', senderKey, '→', alvoKey, 'valor', valor);

            const mencaoJid = alvoKey + '@s.whatsapp.net';
            await responder(
                '✅ Você deu *' + valor + ' moedas* para @' + alvoKey + '!\n\n💰 Seu saldo: *' + u.carteira + ' moedas*',
                [mencaoJid]
            );
            break;
        }

        case 'ga': {
            if (!args[0]) {
                const acoes = [
                    'Você ajudou um idoso a atravessar a rua.',
                    'Você doou roupas usadas para uma instituição.',
                    'Você plantou uma árvore no parque.',
                    'Você deu comida para um morador de rua.',
                    'Você ajudou uma criança a encontrar os pais.'
                ];
                return responder('💚 ' + acoes[Math.floor(Math.random() * acoes.length)]);
            }
            const valor = parseInt(args[0]);
            if (!valor || valor <= 0) return responder('❌ Use: */ga 100* ou */ga* sozinho.');

            const u = eco.getUser(sender);

            let emprestimo = 0;
            let juros = 0;
            let msgEmprestimo = '';

            if (u.carteira < valor) {
                const falta = valor - u.carteira;
                juros = Math.ceil(falta * 0.15);
                emprestimo = falta + juros;
                u.carteira += emprestimo;
                u.banco -= emprestimo;
                msgEmprestimo = '\n\n🏦 *EMPRÉSTIMO AUTOMÁTICO!*\n' +
                    'Você não tinha saldo suficiente, então o banco te emprestou *' + falta + ' moedas* com *15% de juros* (' + juros + ' moedas).\n' +
                    '💸 Você agora deve *' + emprestimo + ' moedas* ao banco.';
            }

            u.carteira -= valor;

            const acoes = [
                { acao: 'doou *' + valor + ' moedas* pro instituto do câncer', cons: 'isso ajudou na meta deles de comprar novas tecnologias!' },
                { acao: 'deu *' + valor + ' moedas* pra um morador de rua', cons: 'ele conseguiu comprar comida e um cobertor pra noite fria.' },
                { acao: 'doou *' + valor + ' moedas* pra uma creche', cons: 'as crianças ganharam brinquedos novos e material escolar!' },
                { acao: 'contribuiu com *' + valor + ' moedas* pra um abrigo de animais', cons: 'os bichinhos ganharam ração e vacinas.' },
                { acao: 'doou *' + valor + ' moedas* pra uma campanha de reflorestamento', cons: 'várias árvores foram plantadas graças a você!' },
                { acao: 'ajudou um vizinho com *' + valor + ' moedas*', cons: 'ele conseguiu consertar o telhado antes da chuva.' },
                { acao: 'doou *' + valor + ' moedas* pra um hospital', cons: 'equipamentos novos chegaram pra ala infantil.' },
                { acao: 'apadrinhou uma criança com *' + valor + ' moedas*', cons: 'ela vai poder estudar com material completo esse ano.' },
                { acao: 'deu *' + valor + ' moedas* pra uma família desabrigada', cons: 'eles conseguiram alugar um quarto por um mês.' },
                { acao: 'doou *' + valor + ' moedas* pra um projeto de leitura', cons: 'livros novos chegaram na biblioteca da comunidade.' }
            ];

            const sorteada = acoes[Math.floor(Math.random() * acoes.length)];

            let bonus = 0;
            let msgBonus = '';
            if (Math.random() < 0.3) {
                bonus = Math.floor(valor / 2);
                u.carteira += bonus;
                msgBonus = '\n\n✨ *KARMA:* Você recebeu *' + bonus + ' moedas* de volta como recompensa pela boa ação!';
            }

            eco.salvar();

            await responder(
                '💚 @' + normalizarId(sender) + ' ' + sorteada.acao + ' e ' + sorteada.cons + msgBonus + msgEmprestimo +
                '\n\n💰 Saldo atual: *' + u.carteira + ' moedas*' +
                (u.banco < 0 ? '\n🏦 Dívida no banco: *' + Math.abs(u.banco) + ' moedas*' : ''),
                [sender]
            );
            break;
        }

        case 'ba':
        case 'bad':
        case 'badaction': {
            const cd = eco.checarCooldown(sender, 'ba');
            if (!cd.ok) {
                const tempo = (cd.min > 0 ? cd.min + 'm ' : '') + cd.seg + 's';
                return responder('⏳ Você precisa esperar *' + tempo + '* pra fazer outra bad action. Vai com calma, hein!');
            }

            const acoes = [
                { acao: 'pichou o muro da escola', chance: 0.7, horas: 1 },
                { acao: 'colocou fogo num lixo', chance: 0.6, horas: 1 },
                { acao: 'dirigiu bêbado e bateu o carro', chance: 0.4, horas: 2 },
                { acao: 'brigou na rua', chance: 0.5, horas: 2 },
                { acao: 'aplicou um golpe no pix', chance: 0.5, horas: 2 },
                { acao: 'roubou uma loja de conveniência', chance: 0.5, horas: 3 },
                { acao: 'falsificou documentos', chance: 0.6, horas: 3 },
                { acao: 'invadiu uma casa', chance: 0.3, horas: 3 },
                { acao: 'roubou o celular de alguém', chance: 0.4, horas: 3 },
                { acao: 'xingou o policial', chance: 0.3, horas: 3 }
            ];

            const sorteada = acoes[Math.floor(Math.random() * acoes.length)];
            const dado = Math.random();

            eco.setarCooldown(sender, 'ba');

            if (dado < sorteada.chance) {
                const prisao = eco.prender(sender, sorteada.acao, sorteada.horas, from);
                const fianca = eco.valorFianca(sender, from);
                return responder(
                    '🚔 *VOCÊ SE DEU MAL!*\n\n' +
                    'Você ' + sorteada.acao + ' e foi pego pela polícia!\n\n' +
                    '⏳ *Tempo de prisão:* ' + sorteada.horas + 'h\n' +
                    '📋 *Motivo:* ' + sorteada.acao + '\n' +
                    '💰 *Fiança:* ' + fianca + ' moedas\n\n' +
                    '💡 Peça pra alguém pagar sua fiança com */pagar @você* ou espere a sentença acabar.\n\n' +
                    '⚠️ Enquanto estiver preso, você não pode usar nenhum comando!'
                );
            } else {
                const ganhos = [
                    'Você ' + sorteada.acao + ' e conseguiu escapar! Mas ganhou *100 moedas* de um amigo que te ajudou a fugir.',
                    'Você ' + sorteada.acao + ' e não foi pego! Aproveitou e ainda achou *150 moedas* no chão.',
                    'Você ' + sorteada.acao + ' e saiu ileso! Um desconhecido te deu *200 moedas* de recompensa por "coragem".',
                    'Você ' + sorteada.acao + ' e ninguém viu! Acabou ganhando *80 moedas* de um apostador que admirou sua ousadia.',
                    'Você ' + sorteada.acao + ' e escapou por pouco! Ganhou *120 moedas* vendendo o que "achou".'
                ];
                const ganho = Math.floor(Math.random() * 200) + 50;
                const u = eco.getUser(sender);
                u.carteira += ganho;
                eco.salvar();
                const frase = ganhos[Math.floor(Math.random() * ganhos.length)];
                return responder('😈 *VOCÊ SE DEU BEM!*\n\n' + frase + '\n\n💰 Saldo atual: *' + u.carteira + ' moedas*');
            }
        }

        case 'pagar':
        case 'fianca': {
            const alvo = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
                || msg.message.extendedTextMessage?.contextInfo?.participant;

            if (!alvo) return responder('❌ Marque a pessoa ou responda a mensagem dela com */pagar*!\nEx: /pagar @pessoa');

            const alvoKey = eco.resolverChave(alvo);
            const senderKey = eco.resolverChave(sender);

            if (alvoKey === senderKey) {
                return responder('❌ Você não pode pagar sua própria fiança! Peça pra alguém.');
            }

            const prisao = eco.tempoRestantePreso(alvoKey, from);
            if (!prisao) {
                const u = eco.getUser(senderKey);
                if (u.carteira < 1000) return responder('❌ Você precisa de pelo menos *1000 moedas* na carteira pra tentar isso.');
                u.carteira -= 1000;
                eco.salvar();
                const frases = [
                    '😅 @' + normalizarId(alvoKey) + ' não está preso(a)... mas a prefeitura amou seu dinheiro! Você perdeu *1000 moedas* com a tentativa.',
                    '🤡 @' + normalizarId(alvoKey) + ' não está preso(a)... mas você doou *1000 moedas* pra prefeitura mesmo assim. Parabéns pela boa ação!',
                    '💸 @' + normalizarId(alvoKey) + ' tá solto(a) e você perdeu *1000 moedas* na tentativa. A prefeitura agradece.',
                    '😂 @' + normalizarId(alvoKey) + ' não está preso(a)... mas o dinheiro já foi! *1000 moedas* a menos no seu saldo.'
                ];
                return responder(frases[Math.floor(Math.random() * frases.length)] + '\n\n💰 Seu saldo: *' + u.carteira + ' moedas*', [alvo]);
            }

            const fianca = eco.valorFianca(alvoKey);
            const u = eco.getUser(senderKey);

            if (u.carteira < fianca) {
                return responder('❌ Você não tem saldo suficiente. A fiança de @' + normalizarId(alvoKey) + ' é *' + fianca + ' moedas*, e você tem apenas *' + u.carteira + ' moedas*.', [alvo]);
            }

            u.carteira -= fianca;
            eco.soltar(alvoKey, from);

            eco.salvar();

            const frases = [
                '💸 Você pagou *' + fianca + ' moedas* de fiança pra @' + normalizarId(alvoKey) + ' e ele(a) foi solto(a)!',
                '🏦 Fiança paga! *' + fianca + ' moedas* e @' + normalizarId(alvoKey) + ' tá livre!',
                '💵 @' + normalizarId(alvoKey) + ' foi solto(a) graças a você! Custou *' + fianca + ' moedas*.'
            ];
            return responder(frases[Math.floor(Math.random() * frases.length)] + '\n\n💰 Seu saldo: *' + u.carteira + ' moedas*', [alvo]);
        }

        case 'deposit':
        case 'depositar': {
            const valor = parseInt(args[0]);
            if (!valor) return responder('❌ Use: */deposit 100*');
            const u = eco.getUser(sender);
            if (u.carteira < valor) return responder('❌ Saldo insuficiente na carteira.');
            u.carteira -= valor; u.banco += valor; eco.salvar();
            await responder('🏦 Você depositou *' + valor + ' moedas* no banco!');
            break;
        }

        case 'withdraw':
        case 'sacar': {
            const valor = parseInt(args[0]);
            if (!valor) return responder('❌ Use: */withdraw 100*');
            const u = eco.getUser(sender);
            if (u.banco < valor) return responder('❌ Saldo insuficiente no banco.');
            u.banco -= valor; u.carteira += valor; eco.salvar();
            await responder('🏦 Você sacou *' + valor + ' moedas* do banco!');
            break;
        }

        case 'leaderboard':
        case 'rankeco': {
            const top = eco.getTop(10, from);
            if (top.length === 0) return responder('🏆 Ninguém tem dinheiro ainda neste grupo!');
            let txt = '🏆 *TOP 10 - ECONOMIA* 🏆\n\n';
            top.forEach((item, i) => {
                const med = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '.';
                const nome = item.nome || item.jid;
                txt += med + ' *' + nome + '* — ' + item.total + ' moedas\n';
            });
            await responder(txt);
            break;
        }

        }
    }   // ← fecha o switch (comando)
}       // ← fecha a função processarMensagem

module.exports = { processarMensagem };
