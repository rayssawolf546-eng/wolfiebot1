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

const COMANDOS_SO_ADMIN = new Set(['18', 'adulto', 'adultos']);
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

async function processarMensagem(sock, msg, body, from, isGroup, sender, PREFIXO, historicoChavesChat) {
    const cfg = getChatConfig(from);
    const responder = (txt, mentions = []) => sock.sendMessage(from, { text: txt, mentions }, { quoted: msg });
    if (process.env.DEBUG) console.log('[DEBUG] processarMensagem: from=' + from + ' body=' + JSON.stringify(body) + ' bot=' + cfg.bot);

    // 🔑 Verifica se é resposta do Akinator (sem prefixo)
    if (!body.startsWith(PREFIXO)) {
        const respondeuAki = await responderAkinator(from, body.trim(), responder);
        if (respondeuAki) return;
    }

    if (isGroup && cfg.bot && cfg.mutados.length > 0 && !msg.key.fromMe) {
        const senderNum = sender.split('@')[0].split(':')[0];
        if (cfg.mutados.includes(senderNum) || cfg.mutados.includes(sender)) {
            try { await sock.sendMessage(from, { delete: msg.key }); } catch {}
            return;
        }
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
                const falaWolfie = await responderComoWolfie(from, nomeUser, body.trim(), cfg.perso || '', !!cfg.poly);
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
        cfg.wolfieIA = true; salvarBanco();
        return responder('🐺💬 *Modo Wolfie IA ATIVADO neste chat!*');
    }
    if (comando === 'wolfieoff' || (comando === 'wolfie' && texto === 'off')) {
        cfg.wolfieIA = false;
        cfg.bot = false;
        if (estaAtivo(from)) {
            await processarAdulto({ texto: '/18 off', grupoId: from, autorId: sender, autorNome: '', alvoId: null, alvoNome: null, participantes: [], ehAdmin: true });
        }
        salvarBanco();
        return responder('🐺💤 *Bot DESLIGADO neste chat!* (Wolfie IA + modo +18 + comandos)');
    }

    if (comando === 'set') {
        const sub = args[0]?.toLowerCase();
        if (sub === 'perso') {
            const novaPerso = args.slice(1).join(' ');
            if (!novaPerso) {
                cfg.perso = '';
                salvarBanco();
                return responder('✅ Personalidade do Wolfie *limpa* (volta ao padrão).');
            }
            cfg.perso = novaPerso;
            salvarBanco();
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
                ia: { titulo: '🐺 𝐈𝐍𝐓𝐄𝐋𝐈𝐆Ê𝐍𝐂𝐈𝐀 𝐀𝐑𝐓𝐈𝐅𝐈𝐂𝐈𝐀𝐋', texto: '/wolfieon ➔ Liga o Wolfie IA\n/wolfieoff ➔ Desliga o Bot inteiro\n/set perso [texto] ➔ Define personalidade\n/clean perso ➔ Reseta personalidade\n/poly on|off ➔ Modo PolyBuzz (roleplay)' },
                adulto: { titulo: '🔥 𝐌𝐎𝐃𝐎 +𝟏𝟖 (🔒 só ADM)', texto: '/18 ➔ Liga/desliga o modo adulto\n/help18 ➔ Lista os comandos adultos' },
                config: { titulo: '⚙️ 𝐂𝐎𝐍𝐓𝐑𝐎𝐋𝐄 𝐏𝐎𝐑 𝐂𝐇𝐀𝐓', texto: '/status ➔ Ver status deste chat\n/boton | /botoff\n/jogoson | /jogosoff\n/brincadeirason | /brincadeirasoff\n/boasvindas on [msg] | off\n/saida on [msg] | off\n/antiapagaron | off\n/antieditaron | off\n/soadm [comando] ➔ Só ADM pode mexer' },
                midia: { titulo: '🎵 𝐌Ú𝐒𝐈𝐂𝐀 & 𝐌Í𝐃𝐈𝐀', texto: '/play [nome] ➔ Baixa música em MP3\n/s [foto/vídeo/link] ➔ Figurinha c/ som\n/vid [figurinha/link] ➔ Transforma em vídeo\n/pinterest [tema] ➔ Busca imagens\n/audio [nome] | /audios' },
                jogos: { titulo: '🎮 𝐉𝐎𝐆𝐎𝐒 & 𝐌𝐀𝐓É𝐑𝐈𝐀𝐒', texto: '/parar ➔ Encerra o jogo atual\n/quiz [facil|medio|dificil]\n/matematica | /artes | /quimica\n/historia | /geografia | /biologia\n/forca ➔ Jogo da forca\n/stop ➔ Adedonha\n/velha @pessoa | /bandeira\n/dado | /moeda | /chance | /ship\n/akinator ➔ Jogo de adivinhação\n/rank jogos ➔ Top 10 jogos' },
                interacoes: { titulo: '🤝 𝐈𝐍𝐓𝐄𝐑𝐀ÇÕ𝐄𝐒 & 𝐖𝐈𝐊𝐈', texto: '/tapa | /abraco | /beijo\n/chutar | /cafune | /morder\n/chorar | /dancar | /sambar\n/wiki [assunto]\n/frase ➔ Frase inspiradora do dia' },
                ranks: { titulo: '🏆 𝐑𝐀𝐍𝐊𝐒 𝐍𝐎𝐑𝐌𝐀𝐈𝐒', texto: '/lindo | /gostoso | /gado\n/corno | /depressivo | /fiel | /traidor\n/broxa\n/rank jogos | /rank lindo\n/rank <tipo> ➔ Ranking daquele tipo' },
                perfil: { titulo: '👤 𝐏𝐄𝐑𝐅𝐈𝐋 & 𝐂𝐀𝐒𝐀𝐌𝐄𝐍𝐓𝐎', texto: '/perfil ➔ Ver seu perfil\n/niver DD/MM ➔ Registrar aniversário\n/casar @pessoa | /acc | /rec\n/casais ➔ Casais do grupo' },
                economia: { titulo: '💰 𝐄𝐂𝐎𝐍𝐎𝐌𝐈𝐀', texto: '/buy [item] ➔ Comprar item\n/work ➔ Trabalhar (10m cooldown)\n/slut ➔ Ganhar dinheiro fácil (8m cooldown)\n/crime ➔ Cometer crime (15m cooldown)\n/rob @pessoa ➔ Roubar alguém (20m cooldown)\n/cockfight [aposta] ➔ Briga de galo (5m cooldown)\n/hr [aposta] ➔ Corrida de cavalo (5m cooldown)\n/balance | /deposit | /withdraw\n/leaderboard ➔ Top 10 mais ricos\n/sp <item> <preço> ➔ Mudar preço (ADM)' },
                admin: { titulo: '🛡️ 𝐀𝐃𝐌𝐈𝐍𝐈𝐒𝐓𝐑𝐀ÇÃ𝐎', texto: '/add [número]\n/ban @pessoa | /bl @pessoa | /unbl [num]\n/mute @pessoa | /desmutar @pessoa\n/apagar [qtd] (responda alguém)\n/clean ➔ Limpa o chat (só pra você)\n/admins | /adm | /promover | /rebaixar\n/abrir | /fechar\n/autofechar HH:MM | /autoabrir HH:MM\n/agendar HH:MM [mensagem]' }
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
            if (!GROQ_KEY) return responder('❌ GROQ_API_KEY não configurada no ambiente.');
            try {
                await responder('⏳ Pensando em algo inspirador...');
                const resp = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
                    model: 'openai/gpt-oss-20b',
                    messages: [
                        { role: 'system', content: 'Você é um gerador de frases inspiradoras em português do Brasil. Responda APENAS com a frase, sem aspas, sem explicação, sem markdown. Máximo 2 frases curtas.' },
                        { role: 'user', content: 'Gere uma frase inspiradora e motivacional para o dia de hoje.' }
                    ],
                    temperature: 0.9,
                    max_tokens: 120
                }, {
                    headers: {
                        'Authorization': 'Bearer ' + GROQ_KEY,
                        'Content-Type': 'application/json'
                    },
                    timeout: 15000
                });
                const frase = resp.data?.choices?.[0]?.message?.content?.trim();
                if (!frase) return responder('❌ Não consegui gerar uma frase agora. Tenta de novo.');
                await responder('✨ *FRASE DO DIA* ✨\n\n' + frase);
            } catch (e) {
                console.log('[frase] erro:', e.response?.data?.error?.message || e.message);
                await responder('❌ Erro ao gerar frase. Tenta de novo em instantes.');
            }
            break;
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

            let oponenteNome = '@' + normalizarId(oponente);
            try {
                const meta = await sock.groupMetadata(from);
                const p = meta.participants.find(x => normalizarId(x.id) === normalizarId(oponente));
                if (p) oponenteNome = p.name || p.notify || ('@' + normalizarId(oponente));
            } catch {}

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
            try {
                if (isSticker) {
                    await responder('🎬 Convertendo figurinha em vídeo...');
                    const buffer = await downloadMediaMessage(targetMsg, 'buffer', {});
                    inputPath = path.join(__dirname, 'vid_in_' + Date.now() + '.webp');
                    fs.writeFileSync(inputPath, buffer);
                                } else if (matchLink) {
                    let url = matchLink.shift();

                    // 🔑 Se for TikTok, usa scrapr para resolver link curto
                    if (url.includes('tiktok.com')) {
                        try {
                            const { tiktok } = require('@coflyn/scrapr');
                            const res = await tiktok.snaptik(url);
                            if (res.status && res.result && res.result.downloads && res.result.downloads.length > 0) {
                                url = res.result.downloads[0].url;
                                console.log('[vid] TikTok resolvido via scrapr:', url);
                            } else {
                                return responder('❌ Não consegui resolver esse link do TikTok. Tente outro link.');
                            }
                        } catch (e) {
                            console.log('[vid] erro scrapr:', e.message);
                            return responder('❌ Erro ao resolver link do TikTok. Tente de novo.');
                        }
                    }

                    await responder('🎬 Baixando mídia do link...');
                    inputPath = path.join(__dirname, 'vid_in_' + Date.now() + '.mp4');
                    const ytdlpBin = fs.existsSync(path.join(__dirname, 'yt-dlp')) ? `"${path.join(__dirname, 'yt-dlp')}"` : 'yt-dlp';
                    const cookiesPath = path.join(__dirname, 'cookies', 'cookies.txt');
                    const cookiesArg = fs.existsSync(cookiesPath) ? `--cookies "${cookiesPath}"` : '';
                    const cmdDownload = `${ytdlpBin} ${cookiesArg} --no-playlist --socket-timeout 30 -f "mp4/best" --max-filesize 25M -o "${inputPath}" "${url}"`;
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
                const urlWiki = 'https://' + 'pt.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(termo);
                const { data } = await axios.get(urlWiki);
                await responder(data.extract ? '📚 ' + data.title + '\n\n' + data.extract : '❌ Não encontrado.');
            } catch { await responder('❌ Assunto não encontrado.'); }
            break;
        }
        case 'pinterest': {
            const tema = args.join(' ');
            if (!tema) return responder('❌ Digite o tema.');
            try {
                const url = 'https://' + 'bing.com' + encodeURIComponent(tema + ' site:pinterest.com') + '&first=1';
                const { data } = await axios.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
                const $ = cheerio.load(data);
                const imgs = [];
                $('a.iusc').each((i, el) => { const m = $(el).attr('m'); if (m) { const p = JSON.parse(m); if (p.murl) imgs.push(p.murl); } });
                if (imgs.length === 0) return responder('❌ Nenhuma imagem encontrada.');
                const esc = imgs[Math.floor(Math.random() * Math.min(imgs.length, 10))];
                await sock.sendMessage(from, { image: { url: esc }, caption: '📌 ' + tema + '' }, { quoted: msg, mediaUploadTimeoutMs: UPLOAD_TIMEOUT });
            } catch { await responder('❌ Erro ao buscar imagem.'); }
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
            if (!sub) return responder('❌ Use: */soadm <comando>*\nEx: /soadm brincadeiras');
            const chavesValidas = ['antiapagar', 'antieditar', 'jogos', 'brincadeiras', 'boasvindas', 'saida', 'wolfie'];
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
            const [hh, mm] = texto.split(':');
            if (!hh || !mm) return responder('❌ Use: /autofechar 23:00');
            cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                await sock.groupSettingUpdate(from, 'announcement');
                await sock.sendMessage(from, { text: '🔒 Fechamento automático diário!' });
            }, { timezone: 'America/Sao_Paulo' });
            await responder('✅ Fechará todo dia às ' + hh + ':' + mm + '!');
            break;
        }
        case 'autoabrir': {
            if (!isGroup || !isAdmin) return responder(MSG_SEM_ADMIN);
            const [hh, mm] = texto.split(':');
            if (!hh || !mm) return responder('❌ Use: /autoabrir 07:00');
            cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                await sock.groupSettingUpdate(from, 'not_announcement');
                await sock.sendMessage(from, { text: '🔓 Abertura automática diária!' });
            }, { timezone: 'America/Sao_Paulo' });
            await responder('✅ Abrirá todo dia às ' + hh + ':' + mm + '!');
            break;
        }
        case 'agendar': {
            if (isGroup && !isAdmin) return responder(MSG_SEM_ADMIN);
            const horario = args.shift();
            const msgAgendada = args.join(' ');
            if (!horario || !horario.includes(':') || !msgAgendada) return responder('❌ Use: /agendar 12:00 Mensagem');
            const [hh, mm] = horario.split(':');
            cron.schedule(parseInt(mm) + ' ' + parseInt(hh) + ' * * *', async () => {
                await sock.sendMessage(from, { text: '⏰ MENSAGEM PROGRAMADA:\n\n' + msgAgendada });
            }, { timezone: 'America/Sao_Paulo' });
            await responder('✅ Agendado para todo dia às ' + hh + ':' + mm + '!');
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
        case 'casais':
        case 'couples': {
            if (!isGroup) return responder('❌ Só em grupos.');
            const casais = extras.getCasais();
            if (casais.length === 0) return responder('💔 Não há casais neste grupo ainda! Use /casar @pessoa para começar.');
            let textoC = '💍 *CASAIS DO GRUPO*\n\n';
            const mencoes = [];
            casais.forEach((c, i) => {
                textoC += (i + 1) + '. @' + normalizarId(c.jid) + ' 💞 @' + normalizarId(c.conjuge) + '\n';
                mencoes.push(c.jid, c.conjuge);
            });
            await responder(textoC, mencoes);
            break;
        }
        case 'rank':
        case 'ranking': {
            const sub = args[0]?.toLowerCase();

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
            else await responder('🐔 *DERROTA!* Seu galo perdeu... Você perdeu *' + res.perda + ' moedas*.');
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
                pista += '😞 *SEU CAVALO PERDEU!*\nO vencedor foi o Cavalo ' + res.cavaloVencedor + '.\n';
                if (aposta > 0) pista += '💸 Você perdeu *' + res.perda + ' moedas*.';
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
        case 'balance':
        case 'saldo': {
            const u = eco.getUser(sender);
            await responder('💰 *SEU SALDO*\n\n• Carteira: *' + u.carteira + ' moedas*\n• Banco: *' + u.banco + ' moedas*\n• Total: *' + (u.carteira + u.banco) + ' moedas*');
            break;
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
            const top = eco.getTop(10);
            if (top.length === 0) return responder('🏆 Ninguém tem dinheiro ainda!');
            let txt = '🏆 *TOP 10 - ECONOMIA*\n\n';
            top.forEach((item, i) => {
                const med = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '.';
                txt += med + ' @' + normalizarId(item.jid) + ' — *' + item.total + ' moedas*\n';
            });
            await responder(txt, top.map(t => t.jid));
            break;
        }
    }
}

module.exports = { processarMensagem };