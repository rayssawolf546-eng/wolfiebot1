const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');
const { chamarIA } = require('./ia');
const { ehEco, marcarEco, tocarAtividade, getHistorico, podar, limpar } = require('./memoria');
const { estaBloqueado, bloquear } = require('./wolfie_ia');

const ARQUIVO = path.join(__dirname, 'dados18.json');
const GIPHY_KEY = process.env.GIPHY_KEY || 'dc6zaTOxFJmzC';
const LIMITE_TOP = 10;
const LIMITE_HISTORICO = 15;
const MAX_TOKENS = 420;
const DIAS_INATIVO = 60;
const MSG_SEM_ADMIN = '🛡️ preciso de admin para isso';

const NOMES = new Map();
const FILAS = new Map();
let timerSalvar = null;

if (!process.env.GIPHY_KEY) {
    console.log('Aviso: GIPHY_KEY não definida. Usando a chave pública, com rate limit baixo.');
}

let dados = carregar();

function podarGrupos(obj) {
    const limite = Date.now() - DIAS_INATIVO * 86400000;
    for (const [id, g] of Object.entries(obj.grupos || {})) {
        if (!g || !g.visto || g.visto < limite) delete obj.grupos[id];
    }
}

function carregar() {
    try {
        const bruto = fs.readFileSync(ARQUIVO, 'utf8');
        const obj = JSON.parse(bruto);
        if (!obj || typeof obj !== 'object' || !obj.grupos) throw new Error('formato inválido');
        podarGrupos(obj);
        return obj;
    } catch (e) {
        if (e.code !== 'ENOENT') {
            const backup = ARQUIVO + '.corrompido-' + Date.now();
            try { fs.copyFileSync(ARQUIVO, backup); console.log('dados18 corrompido. backup em', backup); } catch {}
        }
        return { grupos: {} };
    }
}

function gravarAgora() {
    const tmp = ARQUIVO + '.tmp';
    try {
        fs.writeFileSync(tmp, JSON.stringify(dados));
        fs.renameSync(tmp, ARQUIVO);
    } catch (e) { console.log('Erro salvando dados18:', e.message); }
}

function salvar() {
    if (timerSalvar) return;
    timerSalvar = setTimeout(() => { timerSalvar = null; gravarAgora(); }, 800);
    timerSalvar.unref?.();
}

process.on('exit', () => { if (timerSalvar) gravarAgora(); });
process.on('SIGINT', () => { gravarAgora(); process.exit(0); });
process.on('SIGTERM', () => { gravarAgora(); process.exit(0); });

function grupo(id) {
    let g = dados.grupos[id];
    if (!g) g = dados.grupos[id] = { ativo: false, nivel: 'quente', ranks: {} };
    if (!g.nivel) g.nivel = 'quente';
    if (!g.ranks) g.ranks = {};
    g.visto = Date.now();
    return g;
}

function estaAtivo(id) {
    return !!dados.grupos[id]?.ativo;
}

function lembrarNome(id, nome) {
    if (!id) return;
    if (nome) NOMES.set(id, nome);
    if (NOMES.size > 5000) NOMES.delete(NOMES.keys().next().value);
}

function nomeDe(id) {
    if (!id) return 'alguém';
    return NOMES.get(id) || id.split('@')[0];
}

function normalizarId(id) {
    return id ? id.split('@')[0].split(':')[0] : '';
}

function norm(s) {
    return (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function enfileirar(chave, fn) {
    const anterior = FILAS.get(chave) || Promise.resolve();
    const proxima = anterior.then(fn, fn);
    const marcador = proxima.then(() => {}, () => {});
    FILAS.set(chave, marcador);
    marcador.then(() => { if (FILAS.get(chave) === marcador) FILAS.delete(chave); });
    return proxima;
}

const RANKS = {
    pau: { titulo: 'MAIS ROLUDOS', min: 8, max: 26, fmt: v => v + ' cm', gif: 'big dick' },
    bunda: { titulo: 'MELHORES BUNDAS', min: 70, max: 130, fmt: v => v + ' cm de bunda', gif: 'big ass' },
    peito: { titulo: 'MAIORES PEITOS', min: 60, max: 120, fmt: v => v + ' cm de peito', gif: 'big boobs' },
    buceta: { titulo: 'MAIS APERTADAS', min: 1, max: 10, fmt: v => 'apertamento ' + v + '/10', gif: 'pussy' },
    oral: { titulo: 'MELHORES DE BOCA', min: 1, max: 10, fmt: v => 'nota ' + v + '/10', gif: 'blowjob' },
    resistencia: { titulo: 'MAIORES RESISTÊNCIAS', min: 2, max: 90, fmt: v => v + ' minutos', gif: 'sex' },
    gemido: { titulo: 'MAIORES GEMIDOS', min: 1, max: 10, fmt: v => 'nota ' + v + '/10', gif: 'moaning' }
};

const RANKS_ADULTOS = new Set(Object.keys(RANKS));
const MEDIVEIS = ['pau', 'bunda', 'peito', 'buceta'];

const INTERACOES = {
    mamar: { frase: (a, b) => `${a} mamou ${b}`, gif: 'suck dick' },
    chupar: { frase: (a, b) => `${a} chupou ${b}`, gif: 'blowjob' },
    dedar: { frase: (a, b) => `${a} dedou ${b}`, gif: 'fingering' },
    sentar: { frase: (a, b) => `${a} sentou em ${b}`, gif: 'riding dick' },
    kicar: { frase: (a, b) => `${a} kicou ${b}`, gif: 'sex hard' },
    comer: { frase: (a, b) => `${a} comeu ${b}`, gif: 'sex hard' },
    espanhola: { frase: (a, b) => `${a} fez espanhola em ${b}`, gif: 'titjob' },
    engolir: { frase: (a, b) => `${a} engoliu tudo de ${b}`, gif: 'deep throat' },
    gozar: { frase: (a, b) => `${a} gozou em ${b}`, gif: 'cumshot' },
    punheta: { frase: (a, b) => `${a} bateu uma pra ${b}`, gif: 'masturbation' },
    beijar: { frase: (a, b) => `${a} beijou ${b}`, gif: 'kiss' },
    pegar: { frase: (a, b) => `${a} pegou ${b}`, gif: 'making out' },
    gemer: { frase: (a, b) => `${a} gemeu pra ${b}`, gif: 'moaning' },
    cornear: { frase: (a, b) => `${a} corneou ${b}`, gif: 'cuckold' }
};

const COMANDOS18 = new Set([
    'intensidade', 'vd', 'sorte', 'posicao', 'fetiche',
    'cena', 'continuar', 'fim', 'rank', 'help18',
    ...Object.keys(INTERACOES),
    ...MEDIVEIS
]);

const RANKS_NORMAIS = new Set([
    'lindo', 'gostoso', 'gado', 'corno', 'depressivo', 'fiel', 'traidor', 'broxa'
]);

const VEREDITOS = [
    [12, 'tá no lucro se a mão for pequena'],
    [15, 'médio, dá pro gasto'],
    [18, 'tá bem servido, viu'],
    [21, 'é muito, quase exagero'],
    [99, 'isso já é problema estrutural']
];

const TEMAS = [
    'primeiro encontro que termina na porta de casa',
    'chuva, carro parado, ninguém por perto',
    'você chegando do trabalho e eu te esperando',
    'acordar no meio da noite',
    'banho que demora mais que o normal',
    'sofá, filme que ninguém tá assistindo',
    'viagem, quarto de hotel, cidade estranha',
    'briga que termina bem',
    'praia vazia depois do pôr do sol',
    'cozinha, madrugada, alguém sentado na bancada'
];

const VERDADES = [
    'conta a última vez que você se pegou pensando em alguém no meio do trabalho',
    'qual foi a coisa mais ousada que você já fez num lugar público',
    'o que te deixa com vontade em dez segundos, sem falhar',
    'já fingiu que tava dormindo pra continuar? conta',
    'qual parte do teu corpo você quer que eu morda primeiro',
    'qual foi o melhor beijo da tua vida e por que ele foi bom',
    'tem alguma coisa que você nunca contou pra ninguém sobre a cama?',
    'se eu tivesse aqui agora, por onde eu começaria'
];
const DESAFIOS = [
    'manda um áudio sussurrando teu nome pra mim',
    'tira uma peça de roupa e diz qual foi',
    'escreve a primeira frase que você diria se eu entrasse no teu quarto',
    'descreve em cinco linhas o que você faria comigo em uma hora',
    'manda uma foto do teu pescoço agora',
    'fala "vem cá" num áudio, e fala baixo',
    'conta o que você tá vestindo, peça por peça',
    'escolhe um lugar da tua casa e diz o que aconteceria lá'
];

const POSICOES = [
    'de lado, colada nas costas — lenta e sem pressa',
    'ela por cima, teu nome na boca dela',
    'na beirada da cama, pé no chão',
    'em pé contra a parede',
    'de bruços, com a mão na nuca',
    'sentada no colo, de frente, olhando nos olhos',
    'na cadeira, ela de costas',
    'na bancada da cozinha'
];

const FETICHES = [
    'morder o pescoço e segurar o cabelo',
    'sussurrar no ouvido',
    'venda nos olhos',
    'amarração leve',
    'comando de voz, sem usar as mãos',
    'ser pego de surpresa',
    'espelho na frente',
    'gelo na pele',
    'elogio sujo no ouvido',
    'roupa que fica'
];

const NIVEIS = {
    leve: 'Provocação e insinuação. Quase encostando, sem pressa. Pode descrever o clima, não a mecânica.',
    quente: 'Beijo, mão, pele, roupa saindo. Concreto, mas sem detalhe anatômico minucioso.',
    pesado: 'Explícito. Nomeia as coisas sem eufemismo, descreve ritmo, som, corpo. Sem rodeio nenhum.'
};

const FALLBACKS = ['perdi a linha, porra. manda de novo', 'deu ruim no meu sinal, meu bem. repete', 'caralho, travou. fala outra vez'];

function sortear(l) { return l[crypto.randomInt(l.length)]; }
function medir(min, max) { return crypto.randomInt(min, max + 1); }

const TRADUCAO_GIF = {
    'tapa': 'slap', 'abraco': 'hug', 'abraço': 'hug', 'beijo': 'kiss', 'chutar': 'kick',
    'cafune': 'pat', 'morder': 'bite', 'chorar': 'cry', 'dancar': 'dance', 'dançar': 'dance',
    'sambar': 'samba', 'mamar': 'suck dick', 'chupar': 'blowjob', 'dedar': 'fingering',
    'sentar': 'riding dick', 'kicar': 'sex hard', 'comer': 'sex hard', 'espanhola': 'titjob',
    'engolir': 'deep throat', 'gozar': 'cumshot', 'broxa': 'flacid dick', 'punheta': 'masturbation',
    'beijar': 'kiss', 'pegar': 'making out', 'gemer': 'moaning', 'cornear': 'cuckold',
    'pau': 'big dick', 'bunda': 'big ass', 'peito': 'big boobs', 'buceta': 'pussy',
    'oral': 'blowjob', 'resistencia': 'sex', 'gemido': 'moaning'
};

async function buscarGif(termo) {
    try {
        const termoIngles = TRADUCAO_GIF[termo] || termo;
        const { data } = await axios.get('https://api.giphy.com/v1/gifs/search', {
            params: { api_key: GIPHY_KEY, q: termoIngles, limit: 20, rating: 'r', lang: 'en' },
            timeout: 8000
        });
        const lista = data?.data || [];
        if (!lista.length) { console.log('[giphy] sem resultado pra:', termoIngles); return null; }
        const bons = lista.filter(g => {
            const img = g.images?.original;
            if (!img) return false;
            const w = parseInt(img.width) || 0;
            const h = parseInt(img.height) || 0;
            return w >= 200 && h >= 200;
        });
        const pool = bons.length ? bons : lista;
        return sortear(pool).images?.original?.url || null;
    } catch (e) {
        console.log('[giphy] erro:', e.response?.status || e.message);
        return null;
    }
}

function resolverAlvo(ctx) {
    if (ctx.alvoId && ctx.alvoId !== ctx.autorId) return { id: ctx.alvoId, nome: ctx.alvoNome };
    const outros = (ctx.participantes || []).filter(p => p.id !== ctx.autorId);
    if (!outros.length) return null;
    return sortear(outros);
}

function ehGrupo(ctx) {
    return String(ctx.grupoId || '').endsWith('@g.us');
}

function valorDe(g, tipo, id, nome) {
    if (!g.ranks[tipo]) g.ranks[tipo] = {};
    if (!g.ranks[tipo][id]) {
        g.ranks[tipo][id] = { v: medir(RANKS[tipo].min, RANKS[tipo].max), n: nome };
    } else if (nome) {
        g.ranks[tipo][id].n = nome;
    }
    return g.ranks[tipo][id].v;
}

function montarRank(g, tipo, participantes) {
    const r = RANKS[tipo];
    const atuais = participantes || [];
    if (!atuais.length) return { texto: 'ninguém pra ranquear ainda, manda um oi no grupo', vazio: true };

    for (const p of atuais) valorDe(g, tipo, p.id, p.nome);

    const permitidos = new Set(atuais.map(p => p.id));
    const lista = Object.entries(g.ranks[tipo] || {})
        .filter(([id]) => permitidos.has(id))
        .map(([id, o]) => ({ nome: o.n || 'alguém', v: o.v, id }))
        .sort((a, b) => b.v - a.v)
        .slice(0, LIMITE_TOP);

    if (!lista.length) return { texto: 'ninguém pra ranquear ainda, manda um oi no grupo', vazio: true };

    const medalhas = ['🥇', '🥈', '🥉'];
    const linhas = lista.map((p, i) => `${medalhas[i] || (i + 1) + '.'} @${p.id.split('@')[0]} — ${r.fmt(p.v)}`);
    const mencoes = lista.map(p => p.id);
    return { texto: `*${r.titulo}*\n${linhas.join('\n')}`, vazio: false, mencoes };
}

function montarPrompt(nome, nivel) {
    return `Você é o Wolfie em MODO ADULTO. Continua o mesmo lobo alfa: carisma, pavio curto, boca suja. A diferença é que agora não tem pudor. Você fala com ${nome || 'meu bem'}.\n\nCALIBRE ATUAL — ${nivel}: ${NIVEIS[nivel] || NIVEIS.quente}\n\nREGRAS\n- Entra direto na cena. Nunca abre com "claro", "com certeza", "vamos lá".\n- Primeira pessoa, fala com "você". Interage, não narra de longe.\n- Corpo concreto: calor, respiração, mão, boca, peso, cheiro, som.\n- Palavrão liberado. Nomear as coisas sem eufemismo.\n- Três a seis linhas. Mais só se pedirem.\n- Avança a cena, não pergunta o que fazer. Termina com gancho.\n- Sem disclaimer, sem "espero que tenha gostado".\n- Adapta ao gênero conforme a pessoa se apresenta; se não souber, neutro.`;
}

function zerarHistorico(from, nome, nivel) {
    const chave = '18:' + from;
    const prompt = montarPrompt(nome, nivel);
    const hist = getHistorico(chave, prompt);
    if (Array.isArray(hist)) {
        hist.length = 0;
        hist.push({ role: 'system', content: prompt });
    }
    tocarAtividade(chave);
}

async function gerar(from, nome, entrada, nivel) {
    return enfileirar('18:' + from, async () => {
        const chave = '18:' + from;
        tocarAtividade(chave);
        limpar();
        const prompt = montarPrompt(nome, nivel);
        const hist = getHistorico(chave, prompt);
        if (!Array.isArray(hist) || !hist.length) {
            hist.push({ role: 'system', content: prompt });
        } else if (hist[0].role === 'system') {
            hist[0].content = prompt;
        } else {
            hist.unshift({ role: 'system', content: prompt });
        }
        hist.push({ role: 'user', content: (nome || 'usuário') + ': ' + entrada });
        podar(hist, LIMITE_HISTORICO);
        try {
            const r = await chamarIA(hist, { temperature: 0.95, max_tokens: MAX_TOKENS });
            hist.push({ role: 'assistant', content: r });
            marcarEco(r);
            return r;
        } catch (e) {
            const motivo = e.response?.data?.error?.message || e.message || 'erro desconhecido';
            console.log('Erro adulto:', motivo);
            const status = e?.response?.status || 0;
            const msgLower = String(motivo).toLowerCase();
            if (status === 429 || msgLower.includes('rate limit') || msgLower.includes('free-models-per-day') || msgLower.includes('quota')) {
                bloquear(motivo);
                return null;
            }
            const f = sortear(FALLBACKS);
            marcarEco(f);
            return f;
        }
    });
}

function montarMenu18() {
    const interacoes = Object.keys(INTERACOES).join(' | ');
    const ranks = Object.keys(RANKS).join(' | ');
    const mediveis = MEDIVEIS.join(' | ');
    return '┏━━━━━━━━━━━━━━━━━━━━━━━┓\n' +
        '       🔥 𝐌𝐎𝐃𝐎 +𝟏𝟖 𝐎𝐅𝐈𝐂𝐈𝐀𝐋 🔥\n' +
        '┗━━━━━━━━━━━━━━━━━━━━━━━┛\n\n' +
        '╭── 🤝 𝐈𝐍𝐓𝐄𝐑𝐀𝐂̧𝐎̃𝐄𝐒\n' +
        '│ ▸ ' + interacoes + '\n' +
        '│ (responda a msg de alguém e mande o comando)\n' +
        '╰───────────────────────\n\n' +
        '╭── 📏 𝐌𝐄𝐃𝐈𝐑\n' +
        '│ ▸ /' + mediveis.replace(/ \| /g, ' | /') + '\n' +
        '╰───────────────────────\n\n' +
        '╭── 🏆 𝐑𝐀𝐍𝐊𝐒\n' +
        '│ ▸ /rank <tipo> — ' + ranks + '\n' +
        '│ ▸ /rank reset [tipo] — sorteia de novo\n' +
        '╰───────────────────────\n\n' +
        '╭── 🎭 𝐑𝐎𝐋𝐄𝐏𝐋𝐀𝐘\n' +
        '│ ▸ /cena — abre uma cena\n' +
        '│ ▸ /continuar — avança a cena\n' +
        '│ ▸ /fim — encerra a cena\n' +
        '│ ▸ /intensidade leve|quente|pesado\n' +
        '╰───────────────────────\n\n' +
        '╭── 🎲 𝐒𝐎𝐑𝐓𝐄\n' +
        '│ ▸ /vd — verdade ou desafio\n' +
        '│ ▸ /sorte — sorteia um tema\n' +
        '│ ▸ /posicao — sorteia uma posição\n' +
        '│ ▸ /fetiche — sorteia um fetiche\n' +
        '╰───────────────────────\n\n' +
        '        🌙 𝑃𝑜𝑤𝑒𝑟𝑒𝑑 𝑏𝑦 𝑊𝑜𝑙𝑓𝑖𝑒 𝑆𝑦𝑠𝑡𝑒𝑚';
}

const CMD_ADMIN = new Set(['18', 'adulto', 'adultos']);
function precisaAdmin(cmd, arg) {
    if (CMD_ADMIN.has(cmd)) return true;
    if (cmd === 'rank' && arg.split(/\s+/)[0] === 'reset') return true;
    return false;
}

async function processarAdulto(ctx) {
    const texto = (ctx.texto || '').trim();
    if (!texto.startsWith('/')) return { tratado: false };

    const partes = texto.slice(1).split(/\s+/);
    let cmd = norm(partes[0].split('@')[0]);
    const arg = norm(partes.slice(1).join(' '));

    if (cmd === 'adulto' || cmd === 'adultos') cmd = '18';

    if (RANKS_NORMAIS.has(cmd)) return { tratado: false };

    if (cmd === 'rank') {
        const sub = arg.split(/\s+/)[0] || '';
        const ehRankAdulto = RANKS_ADULTOS.has(sub);
        if (!ehRankAdulto && sub !== 'reset') {
            return { tratado: false };
        }
    }

    if (cmd !== '18' && cmd !== 'help18' && !dados.grupos[ctx.grupoId]) {
        return { tratado: false };
    }

    if (precisaAdmin(cmd, arg) && !ctx.ehAdmin) {
        return { tratado: true, texto: MSG_SEM_ADMIN };
    }

    const g = grupo(ctx.grupoId);

       if (cmd === '18') {
        if (arg === 'on') { g.ativo = true; gravarAgora(); return { tratado: true, texto: '🔥 modo adulto ligado. /help18 pra ver os comandos' }; }
        if (arg === 'off') { g.ativo = false; gravarAgora(); return { tratado: true, texto: '💤 modo adulto desligado' }; }
        g.ativo = !g.ativo; gravarAgora();
        return { tratado: true, texto: g.ativo ? '🔥 ligado. vai, escolhe alguém' : '💤 desligado' };
    }

    if (cmd === 'help18') {
        if (!g.ativo) return { tratado: true, texto: '❌ O modo +18 está DESLIGADO neste grupo.\n\nPeça para um ADM mandar */18 on* primeiro.' };
        return { tratado: true, texto: montarMenu18() };
    }

    if (!g.ativo) {
        if (COMANDOS18.has(cmd)) return { tratado: true, texto: '❌ O modo +18 está DESLIGADO. Peça para um ADM mandar */18 on*.' };
        return { tratado: false };
    }

    if (cmd === 'intensidade') {
        if (!NIVEIS[arg]) return { tratado: true, texto: '❌ Escolhe direito: *leve*, *quente* ou *pesado*' };
        g.nivel = arg; salvar();
        return { tratado: true, texto: arg === 'leve' ? '😏 devagar então' : arg === 'pesado' ? '🔥 pesado. senta que lá vem' : '🌡️ quente. no ponto' };
    }

    if (cmd === 'vd') {
        return { tratado: true, texto: Math.random() < 0.5 ? '🎯 *DESAFIO:* ' + sortear(DESAFIOS) : '💬 *VERDADE:* ' + sortear(VERDADES) };
    }
    if (cmd === 'sorte') return { tratado: true, texto: '🎲 *TEMA:* ' + sortear(TEMAS) + '\n\nquer que eu comece? /cena' };
    if (cmd === 'posicao') return { tratado: true, texto: '🛏️ ' + sortear(POSICOES) };
    if (cmd === 'fetiche') return { tratado: true, texto: '💋 ' + sortear(FETICHES) };

    if (cmd === 'cena') {
        const tema = arg || sortear(TEMAS);
        return { tratado: true, texto: await gerar(ctx.grupoId, ctx.autorNome, `abre a cena: ${tema}. começa no meio dela, sem apresentação.`, g.nivel) };
    }
    if (cmd === 'continuar') {
        return { tratado: true, texto: await gerar(ctx.grupoId, ctx.autorNome, 'continua de onde parou, avança mais um passo.', g.nivel) };
    }
    if (cmd === 'fim') {
        const texto = await enfileirar('18:' + ctx.grupoId, () => {
            zerarHistorico(ctx.grupoId, ctx.autorNome, g.nivel);
            salvar();
            return '😈 acabou. mas eu volto rápido, tu sabe';
        });
        return { tratado: true, texto };
    }

    if (cmd === 'rank') {
        const partesRank = arg.split(/\s+/).filter(Boolean);

        if (partesRank[0] === 'reset') {
            const alvoTipo = partesRank[1];
            if (alvoTipo) {
                if (!RANKS[alvoTipo]) return { tratado: true, texto: '❌ Tipo inválido. Escolhe: ' + Object.keys(RANKS).join(', ') };
                delete g.ranks[alvoTipo];
                salvar();
                return { tratado: true, texto: `🔄 *${alvoTipo}* zerado. na próxima todo mundo é sorteado de novo` };
            }
            g.ranks = {};
            salvar();
            return { tratado: true, texto: '🔄 tudo zerado. na próxima todo mundo é sorteado de novo' };
        }

        const tipo = partesRank[0] || 'pau';
        if (!RANKS[tipo]) return { tratado: true, texto: '❌ Tipo inválido. Escolhe: ' + Object.keys(RANKS).join(', ') };
        const corpo = montarRank(g, tipo, ctx.participantes);
        salvar();
        return { tratado: true, texto: corpo.texto, gif: corpo.vazio ? null : await buscarGif(RANKS[tipo].gif), mencoes: corpo.mencoes };
    }

    if (MEDIVEIS.includes(cmd)) {
        const alvo = resolverAlvo(ctx) || { id: ctx.autorId, nome: ctx.autorNome };
        if (!alvo?.id) return { tratado: true, texto: '❌ não achei ninguém pra medir' };
        const v = valorDe(g, cmd, alvo.id, alvo.nome);
        salvar();
        if (cmd === 'pau') {
            const veredito = (VEREDITOS.find(([lim]) => v <= lim) || VEREDITOS[VEREDITOS.length - 1])[1];
            return { tratado: true, texto: `📏 ${alvo.nome} tem *${v} cm* — ${veredito}`, gif: await buscarGif(RANKS[cmd].gif) };
        }
        return { tratado: true, texto: `📏 ${alvo.nome}: *${RANKS[cmd].fmt(v)}*`, gif: await buscarGif(RANKS[cmd].gif) };
    }

    if (INTERACOES[cmd]) {
        const alvo = resolverAlvo(ctx) || (ehGrupo(ctx) ? null : { id: ctx.autorId, nome: ctx.autorNome });
        if (!alvo) return { tratado: true, texto: '❌ não achei ninguém pra interagir' };
        const i = INTERACOES[cmd];
        return { tratado: true, texto: i.frase(ctx.autorNome, alvo.nome), gif: await buscarGif(i.gif) };
    }

    return { tratado: false };
}

async function tratarAdulto(sock, msg, body, from, isGroup, sender, ehAdmin = false) {
    if (typeof body !== 'string' || !body.startsWith('/')) return false;

    const info = msg.message?.extendedTextMessage?.contextInfo;
    const citado = info?.participant || null;
    const mencionado = info?.mentionedJid?.[0] || null;
    const alvoId = mencionado || citado;

    lembrarNome(sender, msg.pushName);
    if (alvoId) lembrarNome(alvoId, null);

    const ctx = {
        texto: body,
        grupoId: from,
        autorId: sender,
        autorNome: '@' + normalizarId(sender),
        alvoId: alvoId && alvoId !== sender ? alvoId : null,
        alvoNome: alvoId && alvoId !== sender ? ('@' + normalizarId(alvoId)) : null,
        participantes: [],
        ehAdmin: !!ehAdmin
    };

    const cmd = norm((body.trim().slice(1).split(/\s+/)[0] || '').split('@')[0]);

    if (isGroup && !ctx.alvoId && (cmd === 'rank' || MEDIVEIS.includes(cmd) || !!INTERACOES[cmd])) {
        try {
            const meta = await sock.groupMetadata(from);
            ctx.participantes = (meta.participants || []).map(p => ({
                id: p.id,
                nome: p.name || p.notify || nomeDe(p.id) || normalizarId(p.id)
            }));
        } catch {}
    }

    const r = await processarAdulto(ctx);
    if (!r?.tratado) return false;

    if (r.texto === null || r.texto === undefined) return true;

    const mentions = [sender];
    if (ctx.alvoId) mentions.push(ctx.alvoId);
    if (r.mencoes) mentions.push(...r.mencoes);

    if (r.gif) {
        try {
            const resp = await axios.get(r.gif, {
                responseType: 'arraybuffer',
                timeout: 8000,
                headers: {
                    'Referer': 'https://media.giphy.com/',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                }
            });
            const inp = path.join(__dirname, 'gif_in_' + Date.now() + '.gif');
            const out = path.join(__dirname, 'gif_out_' + Date.now() + '.mp4');
            fs.writeFileSync(inp, Buffer.from(resp.data));
            const ffmpegBin = fs.existsSync(path.join(__dirname, 'ffmpeg.exe'))
                ? `"${path.join(__dirname, 'ffmpeg.exe')}"`
                : 'ffmpeg';
            await new Promise((resolve, reject) => {
                const { exec } = require('child_process');
                exec(
                    `${ffmpegBin} -y -i "${inp}" -movflags faststart -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" "${out}"`,
                    { timeout: 30000 },
                    (err) => err ? reject(err) : resolve()
                );
            });
            if (fs.existsSync(inp)) fs.unlinkSync(inp);
            if (!fs.existsSync(out)) throw new Error('ffmpeg não gerou o MP4');
            await sock.sendMessage(from, {
                video: fs.readFileSync(out),
                gifPlayback: true,
                caption: r.texto,
                mentions
            }, { quoted: msg, mediaUploadTimeoutMs: 120000 });
            if (fs.existsSync(out)) fs.unlinkSync(out);
        } catch (e) {
            console.log('[adulto] gif falhou:', e.message);
            await sock.sendMessage(from, { text: r.texto, mentions }, { quoted: msg });
        }
    } else {
        await sock.sendMessage(from, { text: r.texto, mentions }, { quoted: msg });
    }
    return true;
}

async function responderAdulto(from, nome, texto) {
    if (!estaAtivo(from)) return null;
    if (ehEco(texto)) return null;
    if (estaBloqueado()) return null;
    const g = grupo(from);
    if (!g.ativo) return null;   // 🔑 checa o ativo do grupo (não só o do dados18 em memória)
    return gerar(from, nome, texto, g.nivel);
}

module.exports = { processarAdulto, responderAdulto, estaAtivo, tratarAdulto, MSG_SEM_ADMIN, gravarAgora };
