const fs = require('fs');
const path = require('path');

const ARQ_ECO = path.join(__dirname, 'dados_economia.json');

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

let mapaJid = {};

const ARQ_MAPA = path.join(__dirname, 'dados_mapa_jid.json');
if (fs.existsSync(ARQ_MAPA)) {
    try { mapaJid = JSON.parse(fs.readFileSync(ARQ_MAPA, 'utf8')); } catch {}
}

function salvarMapa() {
    try { fs.writeFileSync(ARQ_MAPA, JSON.stringify(mapaJid, null, 2)); } catch {}
}

function registrarPar(lid, pn) {
    if (!lid || !pn) return;
    const lidKey = normalizarJid(lid);
    const pnKey = normalizarJid(pn);
    if (!lidKey || !pnKey) return;
    mapaJid[lidKey] = pnKey;
    mapaJid[pnKey] = pnKey;
    salvarMapa();
}

function resolverChave(jid) {
    const k = normalizarJid(jid);
    if (!k) return '';
    return mapaJid[k] || k;
}

const COOLDOWNS = {
    work: 10 * 60 * 1000,
    crime: 15 * 60 * 1000,
    slut: 8 * 60 * 1000,
    rob: 20 * 60 * 1000,
    cockfight: 5 * 60 * 1000,
    hr: 5 * 60 * 1000,
    ba: 30 * 60 * 1000,
    ga: 15 * 60 * 1000
};

// 🔑 Chave composta: jid|grupo (se tiver grupo) ou só jid (se não tiver)
function getUser(jid, grupoId = null) {
    const jidLimpo = resolverChave(jid);
    const chave = grupoId ? (jidLimpo + '|' + grupoId) : jidLimpo;

    if (!dados.usuarios[chave]) {
        dados.usuarios[chave] = {
            nome: '',
            grupo: grupoId || '',
            jidOriginal: jidLimpo,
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
    if (!u.itens) u.itens = {};
    if (!u.cooldowns) u.cooldowns = {};
    return u;
}

function setNome(jid, nome, grupoId = null) {
    const u = getUser(jid, grupoId);
    const nomeLimpo = (nome || '').toString().trim();
    if (nomeLimpo && !/^\d+$/.test(nomeLimpo) && u.nome !== nomeLimpo) {
        u.nome = nomeLimpo;
        salvar();
    }
}

function getNome(jid, grupoId = null) {
    const u = getUser(jid, grupoId);
    return (u.nome && !/^\d+$/.test(u.nome)) ? u.nome : 'Anônimo';
}

function addCarteira(jid, valor, grupoId = null) {
    const u = getUser(jid, grupoId);
    u.carteira += valor;
    salvar();
    return u.carteira;
}

function addBanco(jid, valor, grupoId = null) {
    const u = getUser(jid, grupoId);
    u.banco += valor;
    salvar();
    return u.banco;
}

function getCarteira(jid, grupoId = null) { return getUser(jid, grupoId).carteira; }
function getBanco(jid, grupoId = null) { return getUser(jid, grupoId).banco; }
function getTotal(jid, grupoId = null) { return getUser(jid, grupoId).carteira + getUser(jid, grupoId).banco; }

const MERCADO = {
    chicken: { nome: 'Galinha', preco: 500, desc: 'Uma galinha de briga' },
    dog: { nome: 'Cachorro', preco: 800, desc: 'Um cachorro fiel' },
    cat: { nome: 'Gato', preco: 600, desc: 'Um gato preguiçoso' },
    lottery: { nome: 'Bilhete de Loteria', preco: 100, desc: 'Tente a sorte' },
    horse: { nome: 'Cavalo', preco: 1000, desc: 'Um cavalo de corrida' }
};

function comprarItem(jid, itemId, qtd = 1, grupoId = null) {
    const item = MERCADO[itemId];
    if (!item) return { erro: 'Item não encontrado na loja.' };
    const total = item.preco * qtd;
    const u = getUser(jid, grupoId);
    if (u.carteira < total) return { erro: 'Saldo insuficiente na carteira. Você tem ' + u.carteira + ' moedas.' };
    u.carteira -= total;
    u.itens[itemId] = (u.itens[itemId] || 0) + qtd;
    salvar();
    return { ok: true, item, total, qtd };
}

function getItens(jid, grupoId = null) {
    return getUser(jid, grupoId).itens;
}

function checarCooldown(jid, comando, grupoId = null) {
    const u = getUser(jid, grupoId);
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

function setarCooldown(jid, comando, grupoId = null) {
    const u = getUser(jid, grupoId);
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

function trabalhar(jid, grupoId = null) {
    const cd = checarCooldown(jid, 'work', grupoId);
    if (!cd.ok) {
        return { erro: '⏳ Você está cansado. Descanse ' + cd.min + 'm ' + cd.seg + 's pra trabalhar de novo.' };
    }
    const u = getUser(jid, grupoId);
    const trab = TRABALHOS[Math.floor(Math.random() * TRABALHOS.length)];
    const ganho = Math.floor(Math.random() * (trab.max - trab.min + 1)) + trab.min;
    u.carteira += ganho;
    setarCooldown(jid, 'work', grupoId);
    salvar();
    return { ok: true, trabalho: trab.nome, ganho };
}

function slut(jid, grupoId = null) {
    const cd = checarCooldown(jid, 'slut', grupoId);
    if (!cd.ok) {
        return { erro: '⏳ Você precisa esperar ' + cd.min + 'm ' + cd.seg + 's pra isso de novo.' };
    }
    const u = getUser(jid, grupoId);
    const ganho = Math.floor(Math.random() * 300) + 50;
    const risco = Math.random() < 0.25;
    if (risco) {
        const multa = Math.floor(Math.random() * 200) + 50;
        u.carteira -= multa;
        setarCooldown(jid, 'slut', grupoId);
        salvar();
        return { ok: true, ganho: 0, multa, risco: true };
    }
    u.carteira += ganho;
    setarCooldown(jid, 'slut', grupoId);
    salvar();
    return { ok: true, ganho, multa: 0, risco: false };
}

function crime(jid, grupoId = null) {
    const cd = checarCooldown(jid, 'crime', grupoId);
    if (!cd.ok) {
        return { erro: '⏳ Você está de olho na polícia. Espere ' + cd.min + 'm ' + cd.seg + 's.' };
    }
    const u = getUser(jid, grupoId);
    const sucesso = Math.random() < 0.5;
    if (!sucesso) {
        const multa = Math.floor(Math.random() * 500) + 100;
        u.carteira -= multa;
        setarCooldown(jid, 'crime', grupoId);
        salvar();
        return { ok: true, sucesso: false, multa };
    }
    const ganho = Math.floor(Math.random() * 800) + 200;
    u.carteira += ganho;
    setarCooldown(jid, 'crime', grupoId);
    salvar();
    return { ok: true, sucesso: true, ganho };
}

function roubar(ladraoJid, vitimaJid, grupoId = null) {
    if (ladraoJid === vitimaJid) return { erro: 'Você não pode roubar a si mesmo!' };
    const cd = checarCooldown(ladraoJid, 'rob', grupoId);
    if (!cd.ok) {
        return { erro: '⏳ Você está de olho. Espere ' + cd.min + 'm ' + cd.seg + 's pra roubar de novo.' };
    }
    const ladrao = getUser(ladraoJid, grupoId);
    const vitima = getUser(vitimaJid, grupoId);
    if (vitima.carteira <= 0) return { erro: 'Essa pessoa não tem dinheiro na carteira.' };

    const sucesso = Math.random() < 0.6;
    if (!sucesso) {
        const multa = Math.floor(Math.random() * 200) + 50;
        ladrao.carteira -= multa;
        setarCooldown(ladraoJid, 'rob', grupoId);
        salvar();
        return { ok: true, sucesso: false, multa };
    }
    const roubado = Math.floor(vitima.carteira * 0.3);
    vitima.carteira -= roubado;
    ladrao.carteira += roubado;
    setarCooldown(ladraoJid, 'rob', grupoId);
    salvar();
    return { ok: true, sucesso: true, roubado };
}

function cockfight(jid, aposta, grupoId = null) {
    const u = getUser(jid, grupoId);
    if (!u.itens || !u.itens.chicken || u.itens.chicken <= 0) {
        return { erro: 'Você não tem uma galinha! Compre uma com */buy chicken*.' };
    }
    if (aposta <= 0) return { erro: 'A aposta precisa ser maior que zero.' };
    const cd = checarCooldown(jid, 'cockfight', grupoId);
    if (!cd.ok) {
        return { erro: '⏳ Calma! Espera ' + cd.min + 'm ' + cd.seg + 's pra brigar de galo de novo.' };
    }
    if (u.carteira < aposta) return { erro: 'Você não tem saldo suficiente na carteira.' };
    const vitoria = Math.random() < 0.5;
    setarCooldown(jid, 'cockfight', grupoId);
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

function corridaCavalo(jid, aposta = 0, grupoId = null) {
    const cd = checarCooldown(jid, 'hr', grupoId);
    if (!cd.ok) {
        return { erro: '⏳ Calma! Espera ' + cd.min + 'm ' + cd.seg + 's pra correr de cavalo de novo.' };
    }
    const u = getUser(jid, grupoId);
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

    setarCooldown(jid, 'hr', grupoId);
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

// 🔑 Função auxiliar: cobra um valor da carteira, pegando do banco se precisar,
// e deixando o banco negativo (empréstimo automático) se não tiver nem no banco.
function cobrar(jid, valor, grupoId = null) {
    const u = getUser(jid, grupoId);
    let veioDoBanco = 0;
    let emprestimo = 0;

    if (u.carteira >= valor) {
        u.carteira -= valor;
    } else {
        const falta = valor - u.carteira;
        u.carteira = 0;

        if (u.banco >= falta && u.banco >= 0) {
            u.banco -= falta;
            veioDoBanco = falta;
        } else {
            // 🔑 Banco já está negativo (dívida existente) ou não cobre o valor
            const bancoAtual = u.banco; // pode ser positivo ou negativo
            const bancoPositivo = bancoAtual > 0 ? bancoAtual : 0;
            const dividaAtual = bancoAtual < 0 ? -bancoAtual : 0;

            const faltaAposPositivo = falta - bancoPositivo;
            const novaDivida = faltaAposPositivo > 0 ? faltaAposPositivo : 0;
            const dividaTotal = dividaAtual + novaDivida;

            u.banco = dividaTotal > 0 ? -dividaTotal : 0;
            veioDoBanco = bancoPositivo;
            emprestimo = novaDivida;
        }
    }

    salvar();
    return { ok: true, veioDoBanco, emprestimo, carteira: u.carteira, banco: u.banco };
}

function goodAction(jid, grupoId = null) {
    const cd = checarCooldown(jid, 'ga', grupoId);
    if (!cd.ok) {
        return { erro: '⏳ Calma! Você já fez uma boa ação. Volte em ' + cd.min + 'm ' + cd.seg + 's.' };
    }

    const u = getUser(jid, grupoId);
    setarCooldown(jid, 'ga', grupoId);

    const deuMoedas = Math.random() < 0.5;

    if (deuMoedas) {
        const eventos = [
            { frase: 'Você ajudou um idoso a atravessar a rua, mas ele era um CEO de sucesso e te deu *{amount} moedas* de gratidão!', min: 50, max: 300 },
            { frase: 'Você devolveu uma carteira perdida e o dono te recompensou com *{amount} moedas*!', min: 50, max: 250 },
            { frase: 'Você doou sangue e recebeu *{amount} moedas* de incentivo!', min: 30, max: 150 },
            { frase: 'Você ajudou uma criança a encontrar os pais e a família te deu *{amount} moedas*!', min: 40, max: 200 },
            { frase: 'Você plantou uma árvore e ganhou *{amount} moedas* de um projeto ambiental!', min: 20, max: 100 },
            { frase: 'Você deu comida para um morador de rua e ele te deu *{amount} moedas* de volta (ele era rico disfarçado)!', min: 30, max: 180 },
            { frase: 'Você ajudou alguém a consertar o carro e ganhou *{amount} moedas*!', min: 40, max: 200 },
            { frase: 'Você salvou um gato de uma árvore e o dono te deu *{amount} moedas*!', min: 30, max: 150 }
        ];
        const ev = eventos[Math.floor(Math.random() * eventos.length)];
        const ganho = Math.floor(Math.random() * (ev.max - ev.min + 1)) + ev.min;
        u.carteira += ganho;
        salvar();
        return { ok: true, tipo: 'ganho', ganho, frase: ev.frase.replace('{amount}', ganho) };
    } else {
        const eventos = [
            { frase: 'Você deu *{amount} moedas* para um morador de rua comprar comida.', min: 20, max: 100 },
            { frase: 'Você doou *{amount} moedas* para uma instituição de caridade.', min: 30, max: 150 },
            { frase: 'Você comprou *{amount} moedas* de comida para um animal de rua.', min: 20, max: 80 },
            { frase: 'Você pagou *{amount} moedas* de entrada para uma criança carente no parque.', min: 30, max: 120 },
            { frase: 'Você deu *{amount} moedas* de gorjeta para um garçom esforçado.', min: 10, max: 60 },
            { frase: 'Você comprou *{amount} moedas* de remédio para um idoso doente.', min: 40, max: 200 },
            { frase: 'Você doou *{amount} moedas* para a Cruz Vermelha.', min: 50, max: 250 },
            { frase: 'Você pagou *{amount} moedas* de comida para um amigo que estava com fome.', min: 20, max: 100 }
        ];
        const ev = eventos[Math.floor(Math.random() * eventos.length)];
        const perda = Math.floor(Math.random() * (ev.max - ev.min + 1)) + ev.min;

        const cobranca = cobrar(jid, perda, grupoId);
        let sufixo = '';
        if (cobranca.emprestimo > 0) {
            sufixo = ' ⚠️ *Empréstimo automático de ' + cobranca.emprestimo + ' moedas* (banco ficou negativo).';
        } else if (cobranca.veioDoBanco > 0) {
            sufixo = ' (pegou *' + cobranca.veioDoBanco + ' moedas* do banco automaticamente)';
        }
        return { ok: true, tipo: 'perda', perda, frase: ev.frase.replace('{amount}', perda) + sufixo };
    }
}

function badAction(jid, grupoId = null) {
    const cd = checarCooldown(jid, 'ba', grupoId);
    if (!cd.ok) {
        return { erro: '⏳ Calma! Você já fez uma má ação. Volte em ' + cd.min + 'm ' + cd.seg + 's.' };
    }

    const u = getUser(jid, grupoId);
    setarCooldown(jid, 'ba', grupoId);

    const sorteio = Math.random();

    if (sorteio < 0.33) {
        const eventosPrisao = [
            { motivo: 'Atropelou um idoso', horas: 2 },
            { motivo: 'Assaltou um banco', horas: 4 },
            { motivo: 'Xingou um policial', horas: 1 },
            { motivo: 'Roubou uma loja', horas: 2 },
            { motivo: 'Bateu em alguém na rua', horas: 1 },
            { motivo: 'Fez vandalismo', horas: 2 },
            { motivo: 'Roubou um carro', horas: 3 },
            { motivo: 'Vendeu drogas', horas: 5 },
            { motivo: 'Aplicou um golpe', horas: 3 },
            { motivo: 'Furou a fila do banco', horas: 1 },
            { motivo: 'Roubou uma bicicleta', horas: 1 },
            { motivo: 'Ameaçou alguém', horas: 2 }
        ];
        const ev = eventosPrisao[Math.floor(Math.random() * eventosPrisao.length)];
        prender(jid, ev.motivo, ev.horas, grupoId);
        const fianca = valorFianca(jid, grupoId);
        return { ok: true, tipo: 'prisao', motivo: ev.motivo, horas: ev.horas, fianca };
    } else if (sorteio < 0.66) {
        const eventosGanho = [
            { frase: 'Você achou uma carteira com *{amount} moedas* na rua e ficou com ela!', min: 50, max: 300 },
            { frase: 'Você roubou *{amount} moedas* de alguém distraído!', min: 30, max: 200 },
            { frase: 'Você aplicou um golpe e ganhou *{amount} moedas*!', min: 50, max: 400 },
            { frase: 'Você vendeu algo roubado por *{amount} moedas*!', min: 40, max: 250 },
            { frase: 'Você fez uma aposta ilegal e ganhou *{amount} moedas*!', min: 60, max: 350 },
            { frase: 'Você hackeou uma conta e desviou *{amount} moedas*!', min: 80, max: 500 },
            { frase: 'Você pegou *{amount} moedas* que caíram do bolso de alguém!', min: 20, max: 100 }
        ];
        const ev = eventosGanho[Math.floor(Math.random() * eventosGanho.length)];
        const ganho = Math.floor(Math.random() * (ev.max - ev.min + 1)) + ev.min;
        u.carteira += ganho;
        salvar();
        return { ok: true, tipo: 'ganho', ganho, frase: ev.frase.replace('{amount}', ganho) };
    } else {
        const eventosPerda = [
            { frase: 'Você foi multado em *{amount} moedas* por excesso de velocidade!', min: 30, max: 150 },
            { frase: 'Você pagou *{amount} moedas* de propina para não ser preso!', min: 50, max: 200 },
            { frase: 'Você quebrou algo e teve que pagar *{amount} moedas* de prejuízo!', min: 40, max: 180 },
            { frase: 'Você perdeu *{amount} moedas* em uma aposta!', min: 30, max: 200 },
            { frase: 'Você foi roubado e perdeu *{amount} moedas*!', min: 50, max: 250 },
            { frase: 'Você teve que pagar *{amount} moedas* de advogado!', min: 60, max: 300 },
            { frase: 'Você comprou algo roubado e a polícia te multou em *{amount} moedas*!', min: 40, max: 150 }
        ];
        const ev = eventosPerda[Math.floor(Math.random() * eventosPerda.length)];
        const perda = Math.floor(Math.random() * (ev.max - ev.min + 1)) + ev.min;

        const cobranca = cobrar(jid, perda, grupoId);
        let sufixo = '';
        if (cobranca.emprestimo > 0) {
            sufixo = ' ⚠️ *Empréstimo automático de ' + cobranca.emprestimo + ' moedas* (banco ficou negativo).';
        } else if (cobranca.veioDoBanco > 0) {
            sufixo = ' (pegou *' + cobranca.veioDoBanco + ' moedas* do banco automaticamente)';
        }
        return { ok: true, tipo: 'perda', perda, frase: ev.frase.replace('{amount}', perda) + sufixo };
    }
}

function getTop(limite = 10, grupoId = null) {
    const lista = [];
    for (const [chave, u] of Object.entries(dados.usuarios)) {
        if (grupoId && u.grupo !== grupoId) continue;
        const total = u.carteira + u.banco;
        if (total > 0) lista.push({
            jid: u.jidOriginal || chave.split('|')[0],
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
    const u = getUser(chave, chatId);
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
    const u = getUser(chave, chatId);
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
    const u = getUser(chave, chatId);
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
    goodAction,
    badAction,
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
    valorFianca,
    cobrar
};
