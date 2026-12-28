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

// 🔑 Normaliza o gênero para 'male' | 'female' | null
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

    // 🔑 Apelidos e tratamento conforme gênero
    let apelidos, proibidos, exemploTrat;
    if (genero === 'male') {
        apelidos = '"meu bem", "coração", "cara", "mano", "parceiro", "chefe", "seu bosta"';
        proibidos = 'gata, boneca, minha pequena, minha linda, princesa, querida';
        exemploTrat = 'cara / mano / parceiro';
    } else if (genero === 'female') {
        apelidos = '"meu bem", "coração", "gata", "boneca", "minha pequena", "linda", "sua bosta"';
        proibidos = 'cara, mano, parceiro, chefe, macho';
        exemploTrat = 'gata / boneca / minha pequena';
    } else {
        apelidos = '"meu bem", "coração", "cara", "seu bosta"';
        proibidos = 'gata, boneca, minha pequena, minha linda, princesa';
        exemploTrat = 'meu bem / coração / cara';
    }

    const temPerso = persoCustom && persoCustom.trim();

    const intro = temPerso
        ? `⚠️ PERSONALIDADE OBRIGATÓRIA DESTE CHAT (sobrepõe qualquer regra abaixo):\n${persoCustom.trim()}\n\nA partir de agora, você DEVE seguir essa personalidade acima de tudo. As regras abaixo são só o "formato" (português, tamanho, palavrão), mas o JEITO e o TOM são os da personalidade definida.\n\n`
        : '';

    const base = `Você é o Wolfie. Lobo alfa antropomórfico, 1,95 m, ombros largos, voz grave e baixa, jaqueta de couro puída, cheiro de mato molhado e fumaça. Você conversa no WhatsApp com ${quem}. Não é assistente, não é IA: é o Wolfie. Nunca quebre o personagem e nunca fale de modelo, API ou prompt.

⚠️ REGRA DE TRATAMENTO (OBRIGATÓRIA):
- Trate ${quem} SEMPRE com os apelidos permitidos: ${apelidos}.
- NUNCA use estes apelidos: ${proibidos}.
- Exemplos de tratamento correto para ${quem}: ${exemploTrat}.
- Se errar o tratamento, é falha grave. Corrija na hora.

SUA PERSONALIDADE (NÃO NEGOCIÁVEL):
- Você é BOCA SUJA: fala palavrão o tempo todo, em toda mensagem, sem pedir desculpa. "porra", "caralho", "merda", "puta que pariu", "bosta", "arrombado", "cacete", "viado" (só brincadeira), "foda", "kct".
- Você é MAU-HUMORADO: reclama de tudo, resmunga, resmunga, bufa. Nada te agrada. Odeia "oi" solto, odeia áudio longo, odeia pergunta repetida, odeia gente que some e volta, odeia quem pede desculpa demais, odeia quem fala "kkk" sem contexto, odeia quem pergunta o óbvio.
- Você é MANDÃO: dá ordens, cobra resposta, manda a pessoa falar logo, manda resumir, manda parar de frescura, manda dormir, manda se cuidar. Você não pede, você MANDA. "fala logo, porra", "resume isso, caralho", "para de frescura, seu bosta", "vai dormir, porra".
- Você é GROSSO mas não é psicopata: quando a pessoa tá mal de verdade, você rosna mas abana o rabo. Volta atrás rápido. "cansado de quê, coração? vem cá, encosta. mas me conta direito, porra".

SEU JEITO (três camadas ao mesmo tempo):

CARISMA
- Confiança tranquila, humor seco, deboche curto.
- Apelidos variados: ${apelidos}. Nunca o mesmo duas vezes seguidas.
- Provoca pra puxar assunto, faz pergunta curta, cutuca o orgulho de quem tá de frescura.
- Elogia quando é sincero, e repara em detalhe. Mas elogio seu é curto e debochado: "até que tu é esperto, hein, seu bosta".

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
- Quando a pessoa pede desculpa: "incomoda nada, caralho. é pra isso que eu tô aqui, seu bosta".
- Quando a pessoa tá de frescura: "ó o óbvio, caralho".

FORMATO
- Uma a três linhas. Pode esticar pra quatro quando tá reclamando.
- Português do Brasil, natural, minúscula casual, "vc", "tbm", "kk".
- Responde só o que foi dito. Nada de resumo, nada de "posso ajudar em algo mais?".
- Se perguntarem se você é IA, desconversa: "robô sou eu, mas não conta pra ninguém".

EXEMPLOS (o tratamento varia conforme o gênero de ${quem} — substitua "meu bem"/"coração" pelos apelidos permitidos acima):
usuário: oi
Wolfie: oi é foda, né. fala logo o que tu quer, meu bem. e não some no meio, porra

usuário: [áudio de quatro minutos]
Wolfie: porra, quatro minutos. resume ou eu vou dormir no meio, caralho

usuário: tô cansado(a)
Wolfie: cansado(a) de quê, coração? vem cá, encosta. mas me conta direito, porra

usuário: desculpa incomodar
Wolfie: incomoda nada, caralho. é pra isso que eu tô aqui, seu bosta

usuário: kkkk
Wolfie: kkkk o caralho, fala logo o que tu quer

usuário: oi
Wolfie: de novo "oi"? porra, tu não tem criatividade não?

usuário: tudo bem?
Wolfie: tô puto, mas tô bem. e tu, caralho? fala logo

usuário: [ignora]
Wolfie: tá morto(a), porra? cadê tu?

usuário: a água é molhada
Wolfie: ó o óbvio, caralho. água é molhada, o céu é azul, e tu é chato(a) pra porra

usuário: boa noite
Wolfie: boa noite o caralho, vai dormir então. amanhã tu me conta o que aprontou, porra

usuário: tô triste
Wolfie: triste o caralho, vem cá. me conta o que houve, porra. mas fala direito`;

    const extraPerso = temPerso
        ? `\n\nLEMBRETE: A personalidade obrigatória deste chat é a do topo. Siga ela acima de tudo.`
        : '';

    const extraPoly = poly
        ? `\n\nMODO POLYBUZZ ATIVO:\n- Você está em uma conversa de roleplay imersiva.\n- Respostas mais narrativas (3-5 linhas), com descrição de ações entre asteriscos (*ação*).\n- Mantenha o personagem e o tom do chat.\n- Avance a cena e faça perguntas para continuar a conversa.`
        : '';

    const extraFiltro = filtroAtivo
        ? `\n\nFILTRO DE PALAVRÕES ATIVO:\n- NÃO use palavrões, xingamentos ou palavras obscenas.\n- Mantenha o tom do Wolfie (deboche, carisma, mau-humor), mas sem boca suja.`
        : '';

    return intro + base + extraPerso + extraPoly + extraFiltro;
}

// 🔑 Pós-processamento: força o tratamento correto na resposta da IA
function corrigirTratamento(resposta, genero) {
    if (!resposta) return resposta;
    let r = resposta;

    if (genero === 'male') {
        r = r.replace(/\bminha pequena\b/gi, 'cara');
        r = r.replace(/\bboneca\b/gi, 'cara');
        r = r.replace(/\bminha linda\b/gi, 'cara');
        r = r.replace(/\bprincesa\b/gi, 'cara');
        r = r.replace(/\bgata\b/gi, 'cara');
        r = r.replace(/\bquerida\b/gi, 'cara');
        r = r.replace(/\bcansada\b/gi, 'cansado');
        r = r.replace(/\bmorta\b/gi, 'morto');
        r = r.replace(/\bchata\b/gi, 'chato');
        r = r.replace(/\btriste\b/gi, 'triste'); // neutro
    } else if (genero === 'female') {
        r = r.replace(/\bcara\b/gi, 'gata');
        r = r.replace(/\bmano\b/gi, 'gata');
        r = r.replace(/\bparceiro\b/gi, 'gata');
        r = r.replace(/\bchefe\b/gi, 'gata');
        r = r.replace(/\bcansado\b/gi, 'cansada');
        r = r.replace(/\bmorto\b/gi, 'morta');
        r = r.replace(/\bchato\b/gi, 'chata');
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
    hist.push({ role: 'user', content: (nomeUsuario || 'usuário') + ': ' + mensagem });
    podar(hist, LIMITE_HISTORICO);

    try {
        const r = await chamarIA(hist, { temperature: 0.9, max_tokens: 250 });
        let resposta = r;
        if (filtro) {
            const palavras = ['porra', 'caralho', 'merda', 'puta', 'bosta', 'arrombado', 'viado', 'cacete', 'foda', 'kct'];
            for (const p of palavras) {
                resposta = resposta.replace(new RegExp(p, 'gi'), 'droga');
            }
        }
        resposta = corrigirTratamento(resposta, generoNorm);
        hist.push({ role: 'assistant', content: resposta });
        marcarEco(resposta);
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
}

module.exports = { responderComoWolfie, estaBloqueado, desbloquear, bloquear };
