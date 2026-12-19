const fs = require('fs');
const path = require('path');
const { AkinatorClient, Languages, Answers, Themes } = require('akinator-client');

const ARQ_EXTRAS = path.join(__dirname, 'dados_extras.json');

let dados = {
    perfis: {},
    casamentos: {},
    propostas: {}
};

if (fs.existsSync(ARQ_EXTRAS)) {
    try { dados = JSON.parse(fs.readFileSync(ARQ_EXTRAS, 'utf8')); } catch {}
}

function salvar() {
    try { fs.writeFileSync(ARQ_EXTRAS, JSON.stringify(dados, null, 2)); } catch {}
}

const RANKS = {
    lindo:      { emoji: '😍', frases: ['lindo', 'linda', 'gato', 'gata', 'maravilhoso'] },
    gostoso:    { emoji: '🥵', frases: ['gostoso', 'gostosa', 'tesão', 'quente'] },
    gado:       { emoji: '🐂', frases: ['gado', 'gada', 'apaixonado', 'iludido'] },
    corno:      { emoji: '🦌', frases: ['corno', 'corna', 'chifrudo'] },
    depressivo: { emoji: '😞', frases: ['depressivo', 'depressiva', 'na bad', 'melancólico'] },
    fiel:       { emoji: '🤝', frases: ['fiel', 'leal', 'confiável'] },
    traidor:    { emoji: '🗡️', frases: ['traidor', 'traidora', 'desleal', 'falso'] },
    broxa:      { emoji: '🍆', frases: ['broxa', 'brocha', 'fraco', 'mole'] }
};

const CICLO_MS = 26 * 60 * 60 * 1000;

function gerarPorcentagem(jid, tipo) {
    const ciclo = Math.floor(Date.now() / CICLO_MS);
    const str = jid + tipo + '|' + ciclo;
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = ((hash << 5) - hash) + str.charCodeAt(i);
    return Math.abs(hash) % 101;
}

function gerarFraseRank(jid, tipo) {
    const r = RANKS[tipo];
    if (!r) return null;
    const pct = gerarPorcentagem(jid, tipo);
    const ciclo = Math.floor(Date.now() / CICLO_MS);
    const str = jid + tipo + '|' + ciclo;
    let h = 0;
    for (let i = 0; i < str.length; i++) h = ((h << 5) - h) + str.charCodeAt(i);
    const frase = r.frases[Math.abs(h) % r.frases.length];
    return { emoji: r.emoji, porcentagem: pct, frase };
}

function getPerfil(jid) {
    if (!dados.perfis[jid]) {
        dados.perfis[jid] = { niver: null, casadoCom: null, criadoEm: Date.now(), pontosJogos: 0, genero: null };
        salvar();
    }
    if (typeof dados.perfis[jid].pontosJogos !== 'number') dados.perfis[jid].pontosJogos = 0;
    return dados.perfis[jid];
}

function getPontosJogos(jid) {
    return getPerfil(jid).pontosJogos;
}

function adicionarPontosJogos(jid, pontos) {
    const p = getPerfil(jid);
    p.pontosJogos += pontos;
    salvar();
    return p.pontosJogos;
}

function getTopJogos(limite = 10) {
    const lista = [];
    for (const [jid, p] of Object.entries(dados.perfis)) {
        if (typeof p.pontosJogos === 'number' && p.pontosJogos > 0) {
            lista.push({ jid, pontos: p.pontosJogos });
        }
    }
    lista.sort((a, b) => b.pontos - a.pontos);
    return lista.slice(0, limite);
}

function getRankJogos(limite = 10) {
    return getTopJogos(limite).map(u => ({ id: u.jid, pontos: u.pontos }));
}

// 🔑 CORRIGIDO: busca membros do grupo via contagemMsgs, sem filtrar por pontosJogos
function getRankTipo(tipo, limite = 10, from = null) {
    let jids = [];

    if (from && dados.contagemMsgs && dados.contagemMsgs[from]) {
        jids = Object.keys(dados.contagemMsgs[from]);
    } else {
        jids = Object.keys(dados.perfis);
    }

    if (jids.length === 0) return [];

    const lista = jids.map(jid => ({
        id: jid,
        porcentagem: gerarPorcentagem(jid, tipo)
    }));

    lista.sort((a, b) => b.porcentagem - a.porcentagem);
    return lista.slice(0, limite);
}

function proporCasamento(deJid, paraJid) {
    if (deJid === paraJid) return { erro: 'Você não pode casar consigo mesmo! 😂' };
    if (dados.casamentos[deJid]) return { erro: 'Você já é casado(a)!' };
    if (dados.casamentos[paraJid]) return { erro: 'Essa pessoa já é casada!' };
    dados.propostas[paraJid] = { de: deJid, expira: Date.now() + 120000 };
    salvar();
    return { ok: true };
}

function aceitarCasamento(jid) {
    const prop = dados.propostas[jid];
    if (!prop || Date.now() > prop.expira) {
        delete dados.propostas[jid]; salvar();
        return { erro: 'Nenhuma proposta válida (expirou ou não existe).' };
    }
    dados.casamentos[prop.de] = jid;
    dados.casamentos[jid] = prop.de;
    getPerfil(prop.de).casadoCom = jid;
    getPerfil(jid).casadoCom = prop.de;
    if (!dados.casamentosDesde) dados.casamentosDesde = {};
    dados.casamentosDesde[prop.de] = Date.now();
    dados.casamentosDesde[jid] = Date.now();
    delete dados.propostas[jid];
    salvar();
    return { ok: true, conjuge: prop.de };
}

function recusarCasamento(jid) {
    const prop = dados.propostas[jid];
    if (!prop) return { erro: 'Nenhuma proposta para recusar.' };
    delete dados.propostas[jid]; salvar();
    return { ok: true, de: prop.de };
}

function getCasais() {
    const lista = [];
    const vistos = new Set();
    for (const [jid, conjuge] of Object.entries(dados.casamentos)) {
        if (vistos.has(jid)) continue;
        vistos.add(jid);
        vistos.add(conjuge);
        lista.push({ jid, conjuge });
    }
    return lista;
}

function listarCasais() {
    return getCasais();
}

function registrarNiver(jid, dia, mes) {
    const p = getPerfil(jid);
    p.niver = String(dia).padStart(2, '0') + '/' + String(mes).padStart(2, '0');
    salvar();
    return p.niver;
}

function verificarAniversarios(sock) {
    const hoje = new Date();
    const dataHoje = String(hoje.getDate()).padStart(2, '0') + '/' + String(hoje.getMonth() + 1).padStart(2, '0');
    for (const [jid, p] of Object.entries(dados.perfis)) {
        if (p.niver === dataHoje && p._parabensEnviadoHoje !== dataHoje) {
            p._parabensEnviadoHoje = dataHoje;
            salvar();
            sock.sendMessage(jid, {
                text: '🎂🎉 *FELIZ ANIVERSÁRIO!* 🎉🎂\n\nParabéns, @' + jid.split('@')[0] + '! Que seu dia seja incrível! 🐺💙',
                mentions: [jid]
            }).catch(() => {});
        }
    }
}

const partidasAkinator = new Map();

async function iniciarAkinator(chatId, responder) {
    try {
        const aki = new Akinator({ region: 'pt', childMode: false });
        await aki.start();
        partidasAkinator.set(chatId, { aki, step: 0 });
        await responder('🧞 *AKINATOR* 🧞\n\nPense em um personagem (real ou fictício) e responda as perguntas!\n\n*Pergunta 1:* ' + aki.question + '\n\nResponda: *sim*, *nao*, *nao sei*, *provavelmente* ou *provavelmente nao*');
    } catch (e) {
        console.log('[akinator] erro ao iniciar:', e.message);
        await responder('❌ Não consegui iniciar o Akinator agora. Tente novamente.');
    }
}

async function responderAkinator(chatId, resposta, responder) {
    const jogo = partidasAkinator.get(chatId);
    if (!jogo) return false;

    const mapa = {
        'sim': 'y', 's': 'y', 'yes': 'y',
        'nao': 'n', 'não': 'n', 'n': 'n', 'no': 'n',
        'nao sei': 'idk', 'não sei': 'idk', 'idk': 'idk',
        'provavelmente': 'p', 'p': 'p',
        'provavelmente nao': 'pn', 'provavelmente não': 'pn', 'pn': 'pn'
    };
    const resp = mapa[resposta.toLowerCase().trim()];
    if (!resp) return false;

    try {
        const r = await jogo.aki.answer(resp);
        jogo.step++;

        const ganhou = jogo.aki.guessed || jogo.aki.win || (jogo.aki.guess && jogo.aki.guess.name);
        if (ganhou) {
            const g = jogo.aki.guess || {};
            const nome = g.name || 'alguém';
            partidasAkinator.delete(chatId);
            await responder('🧞 *AKINATOR ACHOU!*\n\nEu pensei em: *' + nome + '*\n\n' + (g.description || ''));
            return true;
        }

        if (jogo.step >= 80) {
            partidasAkinator.delete(chatId);
            await responder('🧞 O Akinator desistiu! Você venceu! 🎉');
            return true;
        }

        const pergunta = r.question || jogo.aki.question || '...';
        await responder('🧞 *Pergunta ' + (jogo.step + 1) + ':* ' + pergunta + '\n\nResponda: *sim*, *nao*, *nao sei*, *provavelmente* ou *provavelmente nao*');
    } catch (e) {
        console.log('[akinator] erro:', e.message);
        partidasAkinator.delete(chatId);
        await responder('❌ O Akinator deu erro. Tente /akinator de novo.');
    }
    return true;
}

function pararAkinator(chatId) {
    return partidasAkinator.delete(chatId);
}

function getCasamentoDesde(jid) {
    return dados.casamentosDesde?.[jid] || null;
}

function divorciar(jid) {
    const conjuge = dados.casamentos?.[jid];
    if (!conjuge) return { erro: 'Você não é casado(a).' };
    delete dados.casamentos[jid];
    delete dados.casamentos[conjuge];
    if (dados.perfis?.[jid]) dados.perfis[jid].casadoCom = null;
    if (dados.perfis?.[conjuge]) dados.perfis[conjuge].casadoCom = null;
    if (dados.casamentosDesde) {
        delete dados.casamentosDesde[jid];
        delete dados.casamentosDesde[conjuge];
    }
    salvar();
    return { ok: true, ex: conjuge };
}

function removerCasal(jid) {
    const chave = String(jid).split('@')[0].split(':')[0];
    let removeu = false;

    for (const [id, conjuge] of Object.entries(dados.casamentos || {})) {
        const idLimpo = String(id).split('@')[0].split(':')[0];
        const conjLimpo = String(conjuge || '').split('@')[0].split(':')[0];

        if (idLimpo === chave || conjLimpo === chave) {
            delete dados.casamentos[id];
            delete dados.casamentos[conjuge];
            removeu = true;
        }
    }

    if (dados.casamentosDesde) {
        for (const id of Object.keys(dados.casamentosDesde)) {
            const idLimpo = String(id).split('@')[0].split(':')[0];
            if (idLimpo === chave) {
                delete dados.casamentosDesde[id];
            }
        }
        for (const [id, perfil] of Object.entries(dados.perfis || {})) {
            if (!perfil) continue;
            const idLimpo = String(id).split('@')[0].split(':')[0];
            const conjLimpo = String(perfil.casadoCom || '').split('@')[0].split(':')[0];
            if (idLimpo === chave || conjLimpo === chave) {
                delete dados.casamentosDesde[id];
            }
        }
    }

    for (const [id, perfil] of Object.entries(dados.perfis || {})) {
        if (!perfil) continue;
        const idLimpo = String(id).split('@')[0].split(':')[0];
        const conjLimpo = String(perfil.casadoCom || '').split('@')[0].split(':')[0];

        if (idLimpo === chave || conjLimpo === chave) {
            perfil.casadoCom = null;
            perfil.casadoDesde = null;
        }
    }

    salvar();
    return removeu;
}

function contarMensagem(chatId, jid, nome) {
    if (!dados.contagemMsgs) dados.contagemMsgs = {};
    if (!dados.contagemMsgs[chatId]) dados.contagemMsgs[chatId] = {};
    if (!dados.contagemMsgs[chatId][jid]) {
        dados.contagemMsgs[chatId][jid] = { count: 0, nome: nome || '' };
    }
    dados.contagemMsgs[chatId][jid].count++;
    if (nome) dados.contagemMsgs[chatId][jid].nome = nome;
    salvar();
}

function getTopAtivos(chatId, limite = 10) {
    if (!dados.contagemMsgs || !dados.contagemMsgs[chatId]) return [];
    const lista = Object.entries(dados.contagemMsgs[chatId]).map(([jid, info]) => ({
        jid,
        count: info.count,
        nome: info.nome || ''
    }));
    lista.sort((a, b) => b.count - a.count);
    return lista.slice(0, limite);
}

function getRankAtivos(from, limite = 10) {
    return getTopAtivos(from, limite).map(u => ({ id: u.jid, count: u.count }));
}

module.exports = {
    RANKS,
    gerarFraseRank,
    gerarPorcentagem,
    getPerfil,
    getPontosJogos,
    adicionarPontosJogos,
    getTopJogos,
    getRankJogos,
    getRankTipo,
    proporCasamento,
    aceitarCasamento,
    recusarCasamento,
    getCasais,
    listarCasais,
    registrarNiver,
    verificarAniversarios,
    iniciarAkinator,
    responderAkinator,
    pararAkinator,
    getCasamentoDesde,
    divorciar,
    removerCasal,
    contarMensagem,
    getTopAtivos,
    getRankAtivos,
    salvar
};
