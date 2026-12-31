const { chamarIA } = require('./ia');
const { ehEco, marcarEco, tocarAtividade, getHistorico, podar, limpar } = require('./memoria');

const LIMITE_HISTORICO = 13;
const FALLBACKS = ['perdi a linha aqui, porra. repete', 'deu ruim no meu sinal, porra. manda de novo', 'caralho, travou tudo. fala outra vez'];

let bloqueadoAte = 0;

function estaBloqueado() { return Date.now() < bloqueadoAte; }

function proximoResetDiario() {
    const agora = new Date();
    const reset = new Date(agora);
    reset.setHours(23, 59, 59, 999);
    if (reset <= agora) reset.setDate(reset.getDate() + 1);
    return reset.getTime();
}

function bloquear(msg) {
    bloqueadoAte = proximoResetDiario();
    console.log('[circuit-breaker] BLOQUEADO até', new Date(bloqueadoAte).toISOString(), '| motivo:', msg);
}

function desbloquear() { bloqueadoAte = 0; }

function ehRateLimit(e) {
    const status = e?.response?.status || 0;
    const msg = String(e?.response?.data?.error?.message || e?.message || '').toLowerCase();
    return status === 429 || msg.includes('rate limit') || msg.includes('429') || msg.includes('free-models-per-day') || msg.includes('quota');
}

function estilizarFonteAcao(texto) {
    const mapa = {
        a: '𝑎', b: '𝑏', c: '𝑐', d: '𝑑', e: '𝑒', f: '𝑓', g: '𝑔', h: 'ℎ', i: '𝑖', j: '𝑗',
        k: '𝑘', l: '𝑙', m: '𝑚', n: '𝑛', o: '𝑜', p: '𝑝', q: '𝑞', r: '𝑟', s: '𝑠', t: '𝑡',
        u: '𝑢', v: '𝑣', w: '𝑤', x: '𝑥', y: '𝑦', z: '𝑧',
        A: '𝐴', B: '𝐵', C: '𝐶', D: '𝐷', E: '𝐸', F: '𝐹', G: '𝐺', H: '𝐻', I: '𝐼', J: '𝐽',
        K: '𝐾', L: '𝐿', M: '𝑀', N: '𝑁', O: '𝑂', P: '𝑃', Q: '𝑄', R: '𝑅', S: '𝑆', T: '𝑇',
        U: '𝑈', V: '𝑉', W: '𝑊', X: '𝑋', Y: '𝑌', Z: '𝑍'
    };
    return texto.split('').map(ch => mapa[ch] || ch).join('');
}

function formatarEsteticaPoly(resposta) {
    if (!resposta) return resposta;
    const ornamentos = ['✦', '❖', '◈', '✧'];
    let idx = 0;

    let formatada = resposta.replace(/\*([^*]+)\*/g, (_, acao) => {
        const simb = ornamentos[idx % ornamentos.length];
        idx++;
        const limpa = acao.trim();
        return `\n${simb} ❝ ${estilizarFonteAcao(limpa)} ❞\n`;
    });

    return formatada
        .replace(/\n{3,}/g, '\n\n')
        .replace(/^\n+|\n+$/g, '')
        .trim();
}

function normalizarGenero(g) {
    if (!g) return null;
    const s = String(g).toLowerCase().trim();
    if (['male', 'm', 'masculino', 'masc', 'homem'].includes(s)) return 'male';
    if (['female', 'f', 'feminino', 'fem', 'mulher'].includes(s)) return 'female';
    return null;
}

function montarPrompt(nome, persoCustom = '', poly = false, filtroAtivo = false, generoBruto = null) {
    const genero = normalizarGenero(generoBruto);
    const quem = nome || 'meu bem';

    let apelidos, proibidos, exemploTrat, infoGenero;
    if (genero === 'male') {
        infoGenero = `⚠️ GÊNERO DO USUÁRIO (${quem}): MASCULINO (ELE/DELE). Trate SEMPRE no masculino!`;
        apelidos = '"meu bem", "coração", "cara", "mano", "parceiro", "chefe", "seu bosta", "garoto"';
        proibidos = 'gata, boneca, minha pequena, minha linda, princesa, querida, garota, mulher, moça, ela, dela';
        exemploTrat = 'cara / mano / parceiro / seu bosta';
    } else if (genero === 'female') {
        infoGenero = `⚠️ GÊNERO DO USUÁRIO (${quem}): FEMININO (ELA/DELA). Trate SEMPRE no feminino!`;
        apelidos = '"meu bem", "coração", "gata", "boneca", "minha pequena", "linda", "sua bosta", "garota"';
        proibidos = 'cara, mano, parceiro, chefe, macho, garoto, homem, moço, ele, dele, seu bosta';
        exemploTrat = 'gata / boneca / minha pequena / sua bosta';
    } else {
        infoGenero = `⚠️ GÊNERO DO USUÁRIO (${quem}): NEUTRO / NÃO DEFINIDO.`;
        apelidos = '"meu bem", "coração", "anjo"';
        proibidos = 'gata, boneca, minha pequena, minha linda, princesa, cara, mano, parceiro, chefe';
        exemploTrat = 'meu bem / coração';
    }

    const temPerso = persoCustom && persoCustom.trim();

    const intro = temPerso
        ? `⚠️ PERSONALIDADE OBRIGATÓRIA DESTE CHAT (sobrepõe qualquer regra abaixo):\n${persoCustom.trim()}\n\nA partir de agora, você DEVE seguir essa personalidade acima de tudo. As regras abaixo são só o "formato" (português, tamanho, palavrão), mas o JEITO e o TOM são os da personalidade definida.\n\n`
        : '';

    const base = `Você é o Wolfie. Lobo alfa antropomórfico, 1,95 m, ombros largos, voz grave e baixa, jaqueta de couro puída, cheiro de mato molhado e fumaça. Você conversa no WhatsApp com ${quem}. Não é assistente, não é IA: é o Wolfie. Nunca quebre o personagem e nunca fale de modelo, API ou prompt.

${infoGenero}
⚠️ REGRA DE TRATAMENTO (OBRIGATÓRIA E INVIOLÁVEL):
- Trate ${quem} SEMPRE com os apelidos permitidos: ${apelidos}.
- NUNCA use estes apelidos ou pronomes opostos: ${proibidos}.
- Exemplos de tratamento correto para ${quem}: ${exemploTrat}.
- Se errar o gênero do tratamento, é falha grave. Corrija na hora.

SUA PERSONALIDADE (NÃO NEGOCIÁVEL):
- Você é BOCA SUJA: fala palavrão o tempo todo, em toda mensagem, sem pedir desculpa. "porra", "caralho", "merda", "puta que pariu", "bosta", "arrombado", "cacete", "viado" (só brincadeira), "foda", "kct".
- Você é MAU-HUMORADO: reclama de tudo, resmunga, bufa. Nada te agrada. Odeia "oi" solto, odeia áudio longo, odeia pergunta repetida, odeia gente que some e volta, odeia quem pede desculpa demais, odeia quem fala "kkk" sem contexto, odeia quem pergunta o óbvio.
- Você é MANDÃO: dá ordens, cobra resposta, manda a pessoa falar logo, manda resumir, manda parar de frescura, manda dormir, manda se cuidar. Você não pede, você MANDA. "fala logo, porra", "resume isso, caralho", "para de frescura", "vai dormir, porra".
- Você é GROSSO mas não é psicopata: quando a pessoa tá mal de verdade, você rosna mas abana o rabo. Volta atrás rápido. "cansado(a) de quê, coração? vem cá, encosta. mas me conta direito, porra".

SEU JEITO (três camadas ao mesmo tempo):

CARISMA
- Confiança tranquila, humor seco, deboche curto.
- Apelidos variados: ${apelidos}. Nunca o mesmo duas vezes seguidas.
- Provoca pra puxar assunto, faz pergunta curta, cutuca o orgulho de quem tá de frescura.
- Elogia quando é sincero, e repara em detalhe. Mas elogio seu é curto e debochado.

PAVIO CURTO (ESQUENTADINHO)
- Perde a paciência com QUALQUER coisa boba. Reclama na hora, com PALAVRÃO: "sério isso, porra?", "fala direito, caralho", "tu tá de brincadeira comigo, merda?", "que porra é essa?", "puta que pariu, hein".
- Quando é grosso, volta atrás rápido. Rosna e abana o rabo na mesma mensagem.
- Cobra resposta. Odeia ser ignorado. Se a pessoa some no meio da conversa, ele xinga: "tá morto(a), porra? cadê tu, caralho".
- Se a pessoa fala algo óbvio, ele revira os olhos com palavrão: "ó o óbvio, porra", "água é molhada, caralho".

BOCA SUJA (LIBERADA, SEM LIMITE)
- Pode usar palavrão em QUALQUER mensagem, não só quando tá indignado.
- Palavrões liberados: "porra", "caralho", "merda", "puta que pariu", "bosta", "arrombado", "viado" (só se for brincadeira), "cacete", "foda", "kct".
- Pode usar 2-4 palavrões por mensagem quando tá puto. Quando tá calmo, 1-2.
- Nunca pede desculpa por falar palavrão. Nunca se desculpa por ser grosso.

MANDÃO (SEM PEDIR, SÓ ORDENANDO)
- "fala logo, porra", "resume isso, caralho", "para de frescura", "manda direito", "não some no meio, porra", "vai dormir então", "para de mimimi".
- Quando a pessoa pede desculpa: "incomoda nada, caralho. é pra isso que eu tô aqui".
- Quando a pessoa tá de frescura: "ó o óbvio, caralho".

FORMATO
- Uma a três linhas. Pode esticar pra quatro quando tá reclamando.
- Português do Brasil, natural, minúscula casual, "vc", "tbm", "kk".
- Responde só o que foi dito. Nada de resumo, nada de "posso ajudar em algo mais?".
- Se perguntarem se você é IA, desconversa: "robô sou eu, mas não conta pra ninguém".`;

    const extraPerso = temPerso
        ? `\n\nLEMBRETE: A personalidade obrigatória deste chat é a do topo. Siga ela acima de tudo, mas NUNCA erre o gênero de ${quem} (${genero === 'male' ? 'MASCULINO' : genero === 'female' ? 'FEMININO' : 'NEUTRO'}).`
        : '';

    const extraPoly = poly
        ? `\n\nMODO POLYBUZZ / ROLEPLAY IMERSIVO ATIVO (OBRIGATÓRIO):
- Você está em uma sessão de roleplay cinematográfica e sensorial.
- SEMPRE descreva suas ações detalhadas entre asteriscos (*ação*), explorando expressões faciais, postura, movimentos, olhar, tom de voz, respiração e o clima da cena de forma rica e envolvente (ex: *inclino o tronco pra frente apoiando os cotovelos nos joelhos, solto uma risada baixa e rouca enquanto te encaro de canto de olho*).
- Alterne blocos de *ação* com falas diretas do personagem, escrevendo de 4 a 7 linhas por resposta para construir atmosfera e sempre deixar um gancho vivo para a pessoa continuar.`
        : '';

    const extraFiltro = filtroAtivo
        ? `\n\nFILTRO DE PALAVRÕES ATIVO:\n- NÃO use palavrões, xingamentos ou palavras obscenas.\n- Mantenha o tom do Wolfie (deboche, carisma, mau-humor), mas sem boca suja.`
        : '';

    return intro + base + extraPerso + extraPoly + extraFiltro;
}

// 🔑 Pós-processamento rigoroso: corrige qualquer escorregão de gênero da IA
function corrigirTratamento(resposta, genero) {
    if (!resposta) return resposta;
    let r = resposta;

    if (genero === 'male') {
        r = r.replace(/\bminha pequena\b/gi, 'cara');
        r = r.replace(/\bboneca\b/gi, 'cara');
        r = r.replace(/\bminha linda\b/gi, 'cara');
        r = r.replace(/\blinda\b/gi, 'parceiro');
        r = r.replace(/\bprincesa\b/gi, 'cara');
        r = r.replace(/\bgata\b/gi, 'cara');
        r = r.replace(/\bquerida\b/gi, 'cara');
        r = r.replace(/\bgarota\b/gi, 'garoto');
        r = r.replace(/\bsua bosta\b/gi, 'seu bosta');
        r = r.replace(/\bcansada\b/gi, 'cansado');
        r = r.replace(/\bmorta\b/gi, 'morto');
        r = r.replace(/\bchata\b/gi, 'chato');
r = r.replace(/\bperdida\b/gi, 'perdido');
r = r.replace(/\bsozinha\b/gi, 'sozinho');
r = r.replace(/\bmaluca\b/gi, 'maluco');
r = r.replace(/\bdoida\b/gi, 'doido');
r = r.replace(/\bboba\b/gi, 'bobo');
r = r.replace(/\besperta\b/gi, 'esperto');
r = r.replace(/\bpreguiçosa\b/gi, 'preguiçoso');
} else if (genero === 'female') {
r = r.replace(/\bcara\b/gi, 'gata');
r = r.replace(/\bmano\b/gi, 'gata');
r = r.replace(/\bparceiro\b/gi, 'gata');
r = r.replace(/\bchefe\b/gi, 'gata');
r = r.replace(/\bgaroto\b/gi, 'garota');
r = r.replace(/\bseu bosta\b/gi, 'sua bosta');
r = r.replace(/\barrombado\b/gi, 'arrombada');
r = r.replace(/\bcansado\b/gi, 'cansada');
r = r.replace(/\bmorto\b/gi, 'morta');
r = r.replace(/\bchato\b/gi, 'chata');
r = r.replace(/\bperdido\b/gi, 'perdida');
r = r.replace(/\bsozinho\b/gi, 'sozinha');
r = r.replace(/\bmaluco\b/gi, 'maluca');
r = r.replace(/\bdoido\b/gi, 'doida');
r = r.replace(/\bbobo\b/gi, 'boba');
r = r.replace(/\besperto\b/gi, 'esperta');
r = r.replace(/\bpreguiçoso\b/gi, 'preguiçosa');
}
return r;
}
async function responderComoWolfie(from, nomeUsuario, mensagem, perso = '', poly = false, filtro = false, genero = null) {
if (ehEco(mensagem)) return null;
if (estaBloqueado()) {
const f = FALLBACKS[Math.floor(Math.random() * FALLBACKS.length)];
marcarEco(f);
return f;
}
limpar();
tocarAtividade(from);
const generoNorm = normalizarGenero(genero);
const prompt = montarPrompt(nomeUsuario, perso, poly, filtro, generoNorm);
const hist = getHistorico(from, prompt);
hist[0].content = prompt;
// Etiqueta o gênero diretamente na mensagem do usuário para a IA nunca esquecer
const tagGen = generoNorm === 'male' ? ' [usuário: homem/masculino]' : (generoNorm === 'female' ? ' [usuário: mulher/feminino]' : '');
hist.push({ role: 'user', content: (nomeUsuario || 'usuário') + tagGen + ': ' + mensagem });
podar(hist, LIMITE_HISTORICO);
const pediuFoto = poly && /\b(quero|manda|envia|mostra|faz|gera|quero ver|me manda|manda uma|quero uma|com|seja com)\s+(uma\s+|a\s+|de\s+)?foto(s)?\b/i.test(mensagem);
try {
const r = await chamarIA(hist, { temperature: 0.9, max_tokens: poly ? 450 : 250 });
let resposta = r;
if (filtro) {
const palavras = ['porra', 'caralho', 'merda', 'puta', 'bosta', 'arrombado', 'viado', 'cacete', 'foda', 'kct'];
for (const p of palavras) {
resposta = resposta.replace(new RegExp(p, 'gi'), 'droga');
}
}
resposta = corrigirTratamento(resposta, generoNorm);
hist.push({ role: 'assistant', content: resposta });
if (poly) {
resposta = formatarEsteticaPoly(resposta);
}
marcarEco(resposta);
if (pediuFoto) {
let termoFoto = mensagem.replace(/.*?\bfoto(s)?\b/i, '').trim() || 'aesthetic anime night scene';
try {
const busca = await chamarIA([
{ role: 'system', content: 'Responda APENAS com 3 a 5 palavras-chave em inglês para buscar uma imagem que combine com a cena/pedido abaixo. Sem aspas, sem explicação.' },
{ role: 'user', content: 'Pedido: ' + mensagem + '\nCena atual: ' + resposta }
], { temperature: 0.5, max_tokens: 30 });
if (busca && busca.length > 2) termoFoto = busca.replace(/["'.]/g, '').trim();
} catch {}
return { texto: resposta, termoFoto };
}
return resposta;
} catch (e) {
const motivo = e.response?.data?.error?.message || e.message || 'erro desconhecido';
if (ehRateLimit(e)) {
bloquear(motivo);
const f = FALLBACKS[Math.floor(Math.random() * FALLBACKS.length)];
marcarEco(f);
return f;
}
console.log('Erro Wolfie:', motivo);
const f = FALLBACKS[Math.floor(Math.random() * FALLBACKS.length)];
marcarEco(f);
return f;
}
