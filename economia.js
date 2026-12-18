const fs = require('fs');
const path = require('path');

const ARQ_ECO = path.join(__dirname, 'dados_economia.json');

// 🔑 Normaliza JID: remove sufixo @s.whatsapp.net, @lid, :device
function normalizarJid(jid) {
    if (!jid) return '';
    return String(jid).split('@')[0].split(':')[0];
}

let dados = {
    usuarios: {},
    mercado: {}
};

function salvar() {
    try { fs.writeFileSync(ARQ_ECO, JSON.stringify(dados, null, 2)); } catch {}
}

// 🔑 Mapeamento persistente LID ↔ PN
// Chave canônica = número de telefone (PN) quando conhecido, senão o LID
let mapaJid = {};  // { "lid@lid": "5517999999999", "5517999999999": "5517999999999" }

const ARQ_MAPA = path.join(__dirname, 'dados_mapa_jid.json');
if (fs.existsSync(ARQ_MAPA)) {
    try { mapaJid = JSON.parse(fs.readFileSync(ARQ_MAPA, 'utf8')); } catch {}
}

function salvarMapa() {
    try { fs.writeFileSync(ARQ_MAPA, JSON.stringify(mapaJid, null, 2)); } catch {}
}

// Registra um par LID ↔ PN (chame sempre que descobrir)
function registrarPar(lid, pn) {
    if (!lid || !pn) return;
    const lidKey = normalizarJid(lid);
    const pnKey = normalizarJid(pn);
    if (!lidKey || !pnKey) return;
    mapaJid[lidKey] = pnKey;
    mapaJid[pnKey] = pnKey;
    salvarMapa();
}

// Resolve qualquer JID para a chave canônica (PN se conhecido, senão o próprio)
function resolverChave(jid) {
    const k = normalizarJid(jid);
    if (!k) return '';
    return mapaJid[k] || k;
}

// 🔑 Cooldown individual por comando (em milissegundos)
const COOLDOWNS = {
    work: 10 * 60 * 1000,      // 10 minutos
    crime: 15 * 60 * 1000,     // 15 minutos
    slut: 8 * 60 * 1000,       // 8 minutos
    rob: 20 * 60 * 1000,       // 20 minutos
    cockfight: 5 * 60 * 1000,  // 5 minutos
    hr: 5 * 60 * 1000,         // 5 minutos
    ba: 30 * 60 * 1000,        // 30 minutos
    ga: 15 * 60 * 1000         // 15 minutos
};

function getUser(jid, grupoId = null) {
    const chave = resolverChave(jid);
    if (!dados.usuarios[chave]) {
        dados.usuarios[chave] = {
            nome: '',
            grupo: grupoId || '',
            carteira: 0,
            banco: 0,
            itens: {},
            cooldowns: {},
            ultimoTrabalho: 0,
            ultimoCrime: 0,
            ultimoSlut: 0,
            ultimoRob: 0
        };
        salvar();
    }
    const u = dados.usuarios[chave];
    if (grupoId && u.grupo !== grupoId) { u.grupo = grupoId; salvar(); }
    if (!u.itens) u.itens = {};
    if (!u.cooldowns) u.cooldowns = {};
    return u;
}

// 🔑 Salva o nick (pushName). Ignora vazio e ignora número puro.
function setNome(jid, nome) {
    const u = getUser(jid);
    const nomeLimpo = (nome || '').toString().trim();
    if (nomeLimpo && !/^\d+$/.test(nomeLimpo) && u.nome !== nomeLimpo) {
        u.nome = nomeLimpo;
        salvar();
    }
}

function getNome(jid) {
    const u = getUser(jid);
    return (u.nome && !/^\d+$/.test(u.nome)) ? u.nome : 'Anônimo';
}

function addCarteira(jid, valor) {
    const u = getUser(jid);
    u.carteira += valor;
    salvar();
    return u.carteira;
}

function addBanco(jid, valor) {
    const u = getUser(jid);
    u.banco += valor;
    salvar();
    return u.banco;
}

function getCarteira(jid) { return getUser(jid).carteira; }
function getBanco(jid) { return getUser(jid).banco; }
function getTotal(jid) { return getUser(jid).carteira + getUser(jid).banco; }

const MERCADO = {
    chicken: { nome: 'Galinha', preco: 500, desc: 'Uma galinha de briga' },
    dog: { nome: 'Cachorro', preco: 800, desc: 'Um cachorro fiel' },
    cat: { nome: 'Gato', preco: 600, desc: 'Um gato preguiçoso' },
    lottery: { nome: 'Bilhete de Loteria', preco: 100, desc: 'Tente a sorte' },
    horse: { nome: 'Cavalo', preco: 1000, desc: 'Um cavalo de corrida' }
};

function comprarItem(jid, itemId, qtd = 1) {
    const item = MERCADO[itemId];
    if (!item) return { erro: 'Item não encontrado na loja.' };
    const total = item.preco * qtd;
    const u = getUser(jid);
    if (u.carteira < total) return { erro: 'Saldo insuficiente na carteira. Você tem ' + u.carteira + ' moedas.' };
    u.carteira -= total;
    u.itens[itemId] = (u.itens[itemId] || 0) + qtd;
    salvar();
    return { ok: true, item, total, qtd };
}

function getItens(jid) {
    return getUser(jid).itens;
}

// 🔑 Checa cooldown individual do comando (retorna ok: true/false + tempo restante)
function checarCooldown(jid, comando) {
    const u = getUser(jid);
    const tempo = COOLDOWNS[comando] || 0;
    if (tempo === 0) return { ok: true };

    const ultimo = (u.cooldowns && u.cooldowns[comando]) || 0;
    const agora = Date.now();
    const diff = agora - ultimo;

    if (diff < tempo) {
        const restante = tempo - diff;
        const min = Math.floor(restante / 60000);
        const seg = Math.floor((restante % 60000) / 1000);
        return { ok: false, restante, min, seg };
    }
    return { ok: true };
}

function setarCooldown(jid, comando) {
    const u = getUser(jid);
    if (!u.cooldowns) u.cooldowns = {};
    u.cooldowns[comando] = Date.now();
    salvar();
}

const TRABALHOS = [
    { nome: 'Entregador', min: 20, max: 250 },
    { nome: 'Garçom', min: 20, max: 250 },
    { nome: 'Programador', min: 20, max: 250 },
    { nome: 'Médico', min: 20, max: 250 },
    { nome: 'Advogado', min: 20, max: 250 }
];

function trabalhar(jid) {
    const cd = checarCooldown(jid, 'work');
    if (!cd.ok) {
        return { erro: '⏳ Você está cansado. Descanse ' + cd.min + 'm ' + cd.seg + 's pra trabalhar de novo.' };
    }
    const u = getUser(jid);
    const trab = TRABALHOS[Math.floor(Math.random() * TRABALHOS.length)];
    const ganho = Math.floor(Math.random() * (trab.max - trab.min + 1)) + trab.min;
    u.carteira += ganho;
    setarCooldown(jid, 'work');
    salvar();
    return { ok: true, trabalho: trab.nome, ganho };
}

function slut(jid) {
    const cd = checarCooldown(jid, 'slut');
    if (!cd.ok) {
        return { erro: '⏳ Você precisa esperar ' + cd.min + 'm ' + cd.seg + 's pra isso de novo.' };
    }
    const u = getUser(jid);
    const ganho = Math.floor(Math.random() * 300) + 50;
    const risco = Math.random() < 0.25;
    if (risco) {
        const multa = Math.floor(Math.random() * 200) + 50;
        u.carteira -= multa;
        setarCooldown(jid, 'slut');
        salvar();
        return { ok: true, ganho: 0, multa, risco: true };
    }
    u.carteira += ganho;
    setarCooldown(jid, 'slut');
    salvar();
    return { ok: true, ganho, multa: 0, risco: false };
}

function crime(jid) {
    const cd = checarCooldown(jid, 'crime');
    if (!cd.ok) {
        return { erro: '⏳ Você está de olho na polícia. Espere ' + cd.min + 'm ' + cd.seg + 's.' };
    }
    const u = getUser(jid);
    const sucesso = Math.random() < 0.5;
    if (!sucesso) {
        const multa = Math.floor(Math.random() * 500) + 100;
        u.carteira -= multa;
        setarCooldown(jid, 'crime');
        salvar();
        return { ok: true, sucesso: false, multa };
    }
    const ganho = Math.floor(Math.random() * 800) + 200;
    u.carteira += ganho;
    setarCooldown(jid, 'crime');
    salvar();
    return { ok: true, sucesso: true, ganho };
}

function roubar(ladraoJid, vitimaJid) {
    if (ladraoJid === vitimaJid) return { erro: 'Você não pode roubar a si mesmo!' };
    const cd = checarCooldown(ladraoJid, 'rob');
    if (!cd.ok) {
        return { erro: '⏳ Você está de olho. Espere ' + cd.min + 'm ' + cd.seg + 's pra roubar de novo.' };
    }
    const ladrao = getUser(ladraoJid);
    const vitima = getUser(vitimaJid);
    if (vitima.carteira <= 0) return { erro: 'Essa pessoa não tem dinheiro na carteira.' };

    const sucesso = Math.random() < 0.6;
    if (!sucesso) {
        const multa = Math.floor(Math.random() * 200) + 50;
        ladrao.carteira -= multa;
        setarCooldown(ladraoJid, 'rob');
        salvar();
        return { ok: true, sucesso: false, multa };
    }
    const roubado = Math.floor(vitima.carteira * 0.3);
    vitima.carteira -= roubado;
    ladrao.carteira += roubado;
    setarCooldown(ladraoJid, 'rob');
    salvar();
    return { ok: true, sucesso: true, roubado };
}

function cockfight(jid, aposta) {
    const u = getUser(jid);
    if (!u.itens || !u.itens.chicken || u.itens.chicken <= 0) {
        return { erro: 'Você não tem uma galinha! Compre uma com */buy chicken*.' };
    }
    if (aposta <= 0) return { erro: 'A aposta precisa ser maior que zero.' };
    const cd = checarCooldown(jid, 'cockfight');
    if (!cd.ok) {
        return { erro: '⏳ Calma! Espera ' + cd.min + 'm ' + cd.seg + 's pra brigar de galo de novo.' };
    }
    if (u.carteira < aposta) return { erro: 'Você não tem saldo suficiente na carteira.' };
    const vitoria = Math.random() < 0.5;
    setarCooldown(jid, 'cockfight');
    if (vitoria) {
        u.carteira += aposta;
        salvar();
        return { ok: true, vitoria: true, ganho: aposta };
    }
    u.carteira -= aposta;
    u.itens.chicken -= 1;
    salvar();
    return { ok: true, vitoria: false, perda: aposta, galinhaFugiu: true };
}

function corridaCavalo(jid, aposta = 0) {
    const cd = checarCooldown(jid, 'hr');
    if (!cd.ok) {
        return { erro: '⏳ Calma! Espera ' + cd.min + 'm ' + cd.seg + 's pra correr de cavalo de novo.' };
    }
    const u = getUser(jid);
    const temCavalo = u.itens.horse && u.itens.horse > 0;

    if (!temCavalo) {
        return { erro: 'Você não tem um cavalo! Compre um com */buy horse*.' };
    }

    if (aposta > 0 && u.carteira < aposta) {
        return { erro: 'Você não tem saldo suficiente na carteira para apostar ' + aposta + ' moedas.' };
    }

    const cavaloVencedor = Math.floor(Math.random() * 6) + 1;
    const seuCavalo = 1;
    const venceu = seuCavalo === cavaloVencedor;

    setarCooldown(jid, 'hr');
    if (venceu) {
        const premio = aposta > 0 ? aposta * 3 : 0;
        if (aposta > 0) u.carteira += premio;
        salvar();
        return { ok: true, venceu: true, cavaloVencedor, premio, aposta };
    } else {
        if (aposta > 0) u.carteira -= aposta;
        u.itens.horse -= 1;
        salvar();
        return { ok: true, venceu: false, cavaloVencedor, perda: aposta, aposta, cavaloFugiu: true };
    }
}

// 🔑 Top da economia: filtra por grupo, usa o nick (não o número), fallback Anônimo
function getTop(limite = 10, grupoId = null) {
    const lista = [];
    for (const [chave, u] of Object.entries(dados.usuarios)) {
        if (grupoId && u.grupo !== grupoId) continue;
        const total = u.carteira + u.banco;
        if (total > 0) lista.push({
            jid: chave,
            nome: (u.nome && !/^\d+$/.test(u.nome)) ? u.nome : 'Anônimo',
            total,
            carteira: u.carteira,
            banco: u.banco
        });
    }
    lista.sort((a, b) => b.total - a.total);
    return lista.slice(0, limite);
}

// 🔒 Sistema de prisão por chat (grupo)
function prender(jid, motivo, horas = 3, chatId = null) {
    const chave = resolverChave(jid);
    const u = getUser(chave);
    if (!u.prisoes) u.prisoes = {};
    const agora = Date.now();
    const fim = agora + (horas * 60 * 60 * 1000);
    const id = chatId || 'global';
    u.prisoes[id] = { motivo, inicio: agora, fim };
    salvar();
    return u.prisoes[id];
}

function estaPreso(jid, chatId = null) {
    const chave = resolverChave(jid);
    const u = getUser(chave);
    if (!u.prisoes) return null;

    const id = chatId || 'global';
    const p = u.prisoes[id];
    if (!p) return null;

    if (Date.now() >= p.fim) {
        delete u.prisoes[id];
        salvar();
        return null;
    }
    return p;
}

function soltar(jid, chatId = null) {
    const chave = resolverChave(jid);
    const u = getUser(chave);
    if (!u.prisoes) return false;

    const id = chatId || 'global';
    const era = !!u.prisoes[id];
    delete u.prisoes[id];
    salvar();
    return era;
}

function tempoRestantePreso(jid, chatId = null) {
    const p = estaPreso(jid, chatId);
    if (!p) return null;

    const restante = p.fim - Date.now();
    const horas = Math.floor(restante / 3600000);
    const minutos = Math.floor((restante % 3600000) / 60000);
    const segundos = Math.floor((restante % 60000) / 1000);
    return { restante, horas, minutos, segundos, motivo: p.motivo };
}

function valorFianca(jid, chatId = null) {
    const chave = resolverChave(jid);
    const tempo = tempoRestantePreso(chave, chatId);
    if (!tempo) return 0;

    const base = 5000;
    const max = 12000;
    const proporcao = Math.min(1, tempo.restante / (3 * 3600000));
    const valor = Math.floor(base + (max - base) * proporcao);
    return Math.min(valor, max);
}

module.exports = {
    getUser,
    setNome,
    getNome,
    addCarteira,
    addBanco,
    getCarteira,
    getBanco,
    getTotal,
    MERCADO,
    comprarItem,
    getItens,
    trabalhar,
    slut,
    crime,
    roubar,
    cockfight,
    corridaCavalo,
    getTop,
    salvar,
    checarCooldown,
    setarCooldown,
    COOLDOWNS,
    normalizarJid,
    resolverChave,
    registrarPar,
    prender,
    estaPreso,
    soltar,
    tempoRestantePreso,
    valorFianca
};
