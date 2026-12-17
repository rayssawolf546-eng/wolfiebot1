const fs = require('fs');
const path = require('path');

const ARQ_ECO = path.join(__dirname, 'dados_economia.json');

let dados = {
    usuarios: {},
    mercado: {}
};

if (fs.existsSync(ARQ_ECO)) {
    try { dados = JSON.parse(fs.readFileSync(ARQ_ECO, 'utf8')); } catch {}
}

if (!dados.usuarios) dados.usuarios = {};
if (!dados.mercado) dados.mercado = {};

function salvar() {
    try { fs.writeFileSync(ARQ_ECO, JSON.stringify(dados, null, 2)); } catch {}
}

// 🔑 Cooldown individual por comando (em milissegundos)
const COOLDOWNS = {
    work: 10 * 60 * 1000,      // 10 minutos
    crime: 15 * 60 * 1000,     // 15 minutos
    slut: 8 * 60 * 1000,       // 8 minutos
    rob: 20 * 60 * 1000,       // 20 minutos
    cockfight: 5 * 60 * 1000,  // 5 minutos
    hr: 5 * 60 * 1000          // 5 minutos
};

function getUser(jid) {
    if (!dados.usuarios[jid]) {
        dados.usuarios[jid] = {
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
    const u = dados.usuarios[jid];
    if (!u.itens) u.itens = {};
    if (!u.cooldowns) u.cooldowns = {};
    return u;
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
        u.carteira = Math.max(0, u.carteira - multa);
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
        u.carteira = Math.max(0, u.carteira - multa);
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
        ladrao.carteira = Math.max(0, ladrao.carteira - multa);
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
    if (aposta <= 0) return { erro: 'A aposta precisa ser maior que zero.' };
    const cd = checarCooldown(jid, 'cockfight');
    if (!cd.ok) {
        return { erro: '⏳ Calma! Espera ' + cd.min + 'm ' + cd.seg + 's pra brigar de galo de novo.' };
    }
    const u = getUser(jid);
    if (u.carteira < aposta) return { erro: 'Você não tem saldo suficiente na carteira.' };
    const vitoria = Math.random() < 0.5;
    setarCooldown(jid, 'cockfight');
    if (vitoria) {
        u.carteira += aposta;
        salvar();
        return { ok: true, vitoria: true, ganho: aposta };
    }
    u.carteira -= aposta;
    salvar();
    return { ok: true, vitoria: false, perda: aposta };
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
        salvar();
        return { ok: true, venceu: false, cavaloVencedor, perda: aposta, aposta };
    }
}

function getTop(limite = 10) {
    const lista = [];
    for (const [jid, u] of Object.entries(dados.usuarios)) {
        const total = u.carteira + u.banco;
        if (total > 0) lista.push({ jid, total, carteira: u.carteira, banco: u.banco });
    }
    lista.sort((a, b) => b.total - a.total);
    return lista.slice(0, limite);
}

module.exports = {
    getUser,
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
    COOLDOWNS
};