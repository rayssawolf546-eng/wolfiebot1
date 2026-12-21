const axios = require('axios');

const CHAVE_IA = process.env.OPENROUTER_API_KEY || '';
const MODELO_IA = process.env.OPENROUTER_MODEL || 'openrouter/free';

if (!CHAVE_IA) {
    console.log('⚠️ OPENROUTER_API_KEY não definida. Jogos de matéria (quiz/forca/stop) vão falhar.');
}

const partidasQuiz = new Map();
const partidasForca = new Map();
const partidasStop = new Map();
const usadasQuiz = new Set();
const usadasForca = new Set();

function normalizar(str) {
    return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function pararJogosModulo(from) {
    let parouAlgo = false;
    if (partidasQuiz.has(from)) {
        clearTimeout(partidasQuiz.get(from).timer);
        partidasQuiz.delete(from);
        parouAlgo = true;
    }
    if (partidasForca.has(from)) {
        partidasForca.delete(from);
        parouAlgo = true;
    }
    if (partidasStop.has(from)) {
        clearTimeout(partidasStop.get(from).timer);
        partidasStop.delete(from);
        parouAlgo = true;
    }
    return parouAlgo;
}

function temJogoAtivo(from) {
    return partidasQuiz.has(from) || partidasForca.has(from) || partidasStop.has(from);
}

function temAkinatorAtivo(from) {
    try {
        const { temAkinatorAtivo: temAki } = require('./akinator');
        const r = temAki(from);
        console.log('[jogos] temAkinatorAtivo(' + from + ') =', r);
        return r;
    } catch (e) {
        console.log('[jogos] erro temAkinatorAtivo:', e.message);
        return false;
    }
}

async function pedirIAJSON(prompt) {
    if (!CHAVE_IA) throw new Error('OPENROUTER_API_KEY não configurada no .env');

    const endpoint = "https://openrouter.ai/api/v1/chat/completions";
    const { data } = await axios.post(endpoint, {
        model: MODELO_IA,
        messages: [
            { role: 'system', content: 'Você é um gerador de jogos em português do Brasil. Responda APENAS com JSON válido, sem markdown e sem texto extra.' },
            { role: 'user', content: prompt }
        ],
        temperature: 0.9
    }, {
        headers: {
            'Authorization': 'Bearer ' + CHAVE_IA,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://wolfie.bot',
            'X-Title': 'Wolfie Bot'
        },
        timeout: 15000
    });

    const bruto = data.choices[0].message.content.replace(/```json|```/g, '').trim();
    return JSON.parse(bruto);
}

async function iniciarQuiz(sock, from, responder, materia = 'geral', nivel = '') {
    if (partidasQuiz.has(from)) return responder('⚠️ Já existe um Quiz rodando! Responda A, B, C ou D (ou */parar*).');

    const tema = materia === 'geral' ? 'conhecimentos gerais variados' : 'a matéria escolar de ' + materia;
    const dif = nivel ? 'nível ' + nivel : 'nível variado';
    const tituloMateria = materia === 'geral' ? 'QUIZ DO WOLFIE' : 'QUIZ DE ' + materia.toUpperCase() + (nivel ? ' (' + nivel.toUpperCase() + ')' : '');
    const historico = Array.from(usadasQuiz).slice(-15).join('; ');

    await responder('⏳ Gerando pergunta...');
    try {
        const prompt = `Crie 1 pergunta criativa de múltipla escolha sobre ${tema} (${dif}), em português. Não repita nenhuma destas: [${historico}]. Retorne exatamente neste formato JSON: {"pergunta": "...", "certa": "...", "erradas": ["...", "...", "..."]}`;
        const dados = await pedirIAJSON(prompt);

        usadasQuiz.add(dados.pergunta);
        const opcoes = [dados.certa, ...dados.erradas].sort(() => Math.random() - 0.5);
        const letras = ['A', 'B', 'C', 'D'];
        const letraCerta = letras[opcoes.indexOf(dados.certa)];

        const timer = setTimeout(() => {
            if (partidasQuiz.has(from)) {
                partidasQuiz.delete(from);
                sock.sendMessage(from, { text: '⏰ *TEMPO ESGOTADO!*\n✅ A resposta certa era: *' + letraCerta + ') ' + dados.certa + '*' });
            }
        }, 30000);

        partidasQuiz.set(from, { letraCerta, certaPt: dados.certa, timer });

        const msgQuiz = '🧠 *' + tituloMateria + '* (30s)\n\n' +
            '❓ *' + dados.pergunta + '*\n\n' +
            '🅰️ *A)* ' + opcoes[0] + '\n' +
            '🅱️ *B)* ' + opcoes[1] + '\n' +
            '🅲 *C)* ' + opcoes[2] + '\n' +
            '🅳 *D)* ' + opcoes[3] + '\n\n' +
            '👋 *Digite A, B, C ou D no chat (ou /parar)!*';

        await responder(msgQuiz);
    } catch (err) {
        const motivo = err.response?.data?.error?.message || err.message;
        console.log('Erro Quiz IA:', motivo);
        if (!CHAVE_IA) {
            await responder('❌ Jogos de matéria precisam da chave *OPENROUTER_API_KEY* no .env!');
        } else if (String(motivo).toLowerCase().includes('rate limit')) {
            await responder('❌ A IA tá com rate limit agora. Tenta de novo em alguns minutos.');
        } else if (String(motivo).toLowerCase().includes('unavailable') || String(motivo).toLowerCase().includes('free')) {
            await responder('❌ O modelo gratuito tá indisponível. Tenta de novo em instantes.');
        } else {
            await responder('❌ Erro ao gerar pergunta. Tenta de novo.');
        }
    }
}

function desenharForca(erros) {
    const estagios = [
        '┏━━━┓\n┃   ┃\n┃\n┃\n┃\n┻━━━┻',
        '┏━━━┓\n┃   ┃\n┃   😰\n┃\n┃\n┻━━━┻',
        '┏━━━┓\n┃   ┃\n┃   😰\n┃   👕\n┃\n┻━━━┻',
        '┏━━━┓\n┃   ┃\n┃   😰\n┃  💪👕\n┃\n┻━━━┻',
        '┏━━━┓\n┃   ┃\n┃   😰\n┃  💪👕🤳\n┃\n┻━━━┻',
        '┏━━━┓\n┃   ┃\n┃   😰\n┃  💪👕🤳\n┃   🦵\n┻━━━┻',
        '┏━━━┓\n┃   ┃\n┃   💀\n┃  💪👕🤳\n┃   🦵🦵\n┻━━━┻'
    ];
    return estagios[Math.min(erros, 6)];
}

const EMOJI_DICA = '💡';

const EMOJI_CATEGORIA = {
    fruta: '🍎',
    animal: '🐾',
    profissao: '💼',
    profissão: '💼',
    pais: '🌍',
    país: '🌍',
    objeto: '📦',
    comida: '🍽️',
    esporte: '⚽',
    cor: '🎨',
    nome: '👤',
    cidade: '🏙️',
    bebida: '🥤',
    roupa: '👕',
    instrumento: '🎵',
    planta: '🌱',
    flor: '🌸',
    corpo: '🫀',
    natureza: '🌳',
    transporte: '🚗',
    filme: '🎬',
    musica: '🎵',
    música: '🎵',
    livro: '📚'
};

function emojiDaCategoria(dica) {
    if (!dica) return EMOJI_DICA;
    const low = String(dica).toLowerCase();
    for (const [chave, emoji] of Object.entries(EMOJI_CATEGORIA)) {
        if (low.includes(chave)) return emoji;
    }
    return EMOJI_DICA;
}

async function iniciarForca(from, responder) {
    if (partidasForca.has(from)) return responder('⚠️ Já existe uma Forca ativa! Digite 1 letra ou */parar*.');

    try {
        const historico = Array.from(usadasForca).slice(-20).join(', ');
        const prompt = `Sorteie 1 palavra única (sem espaços e sem hífen, entre 4 e 11 letras) em português e sua categoria (ex: Fruta, Animal, Profissão, País, Objeto, Comida, Esporte). Não repita: [${historico}]. Retorne APENAS JSON: {"palavra": "ABACAXI", "categoria": "Fruta"}`;
        const sorteio = await pedirIAJSON(prompt);

        const limpa = normalizar(sorteio.palavra).replace(/[^a-z]/g, '');
        usadasForca.add(limpa);

        const categoria = sorteio.categoria || 'Geral';
        const dicaTexto = 'Categoria: *' + categoria + '*';
        const emojiDica = emojiDaCategoria(categoria);

        const oculta = Array(limpa.length).fill('_');
        partidasForca.set(from, {
            palavra: limpa,
            exibicao: sorteio.palavra.toUpperCase(),
            dica: dicaTexto,
            emojiDica,
            oculta,
            erros: 0,
            tentativas: []
        });

        await responder(
            '🪢 *JOGO DA FORCA INICIADO!* 🪢\n\n' +
            emojiDica + ' *Dica:* ' + dicaTexto + '\n\n' +
            desenharForca(0) + '\n\n' +
            '📝 *Palavra:* `' + oculta.join(' ') + '` (' + limpa.length + ' letras)\n\n' +
            '👋 *Digite 1 letra ou chute a palavra (ou /parar)!*'
        );
    } catch (err) {
        const motivo = err.response?.data?.error?.message || err.message;
        console.log('Erro Forca IA:', motivo);
        if (!CHAVE_IA) await responder('❌ Jogos de matéria precisam da chave *OPENROUTER_API_KEY* no .env!');
        else await responder('❌ Erro ao sortear palavra. Tenta de novo.');
    }
}

async function iniciarStop(sock, from, responder) {
    if (partidasStop.has(from)) return responder('⚠️ Já tem Stop rolando! Envie suas 5 respostas separadas por vírgula (ou */parar*).');

    const alfabeto = 'ABCDEFGHIJLMNOPQRSTUV';
    const letra = alfabeto[Math.floor(Math.random() * alfabeto.length)];
    const respostas = new Map();
const timer = setTimeout(async () => {
    partidasStop.delete(from);
    if (respostas.size === 0) {
        return sock.sendMessage(from, { text: '⏰ *STOP ENCERRADO!* Ninguém enviou respostas a tempo.' });
    }

    let placar = '🛑 *RESULTADO DO STOP (Letra ' + letra + ')* 🛑\n\n';
    const mencoes = [];
    const ranking = [];

    for (const [jogador, lista] of respostas.entries()) {
        mencoes.push(jogador);
        const prompt = `Avalie um jogo de Stop/Adedonha na letra "${letra}". Categorias: [Nome, Animal, Cor, Fruta, País]. Respostas do jogador: ${JSON.stringify(lista)}. Desclassifique (false) se não começar com "${letra}" ou se for palavra inventada/fake (ex: cor "Osvaldo"). Retorne APENAS JSON: {"validas": [true, false, true, true, false]}`;
        let validas = [false, false, false, false, false];
        try {
            const res = await pedirIAJSON(prompt);
            validas = res.validas || validas;
        } catch {}

        const nomesCats = ['Nome', 'Animal', 'Cor', 'Fruta', 'País'];
        let pontos = 0;
        let palavrasValidas = 0;
        let detalhes = [];

        for (let i = 0; i < 5; i++) {
            const respUser = (lista[i] || '').trim();
            if (validas[i]) {
                pontos += 10;
                palavrasValidas += 1;
                detalhes.push('✅ ' + nomesCats[i] + ': ' + respUser);
            } else {
                detalhes.push('❌ ' + nomesCats[i] + ': ' + (respUser || 'Vazio') + ' *(Desclassificado)*');
            }
        }

        if (pontos > 0) require('./extras').adicionarPontosJogos(jogador, pontos);

        ranking.push({
            jogador,
            pontos,
            palavrasValidas,
            detalhes
        });
    }

    // 🔑 Ordena por pontos (maior primeiro)
    ranking.sort((a, b) => b.pontos - a.pontos);

    // 🔑 Descobre quem marcou mais pontos e quem teve mais palavras válidas
    const maiorPontuacao = ranking[0]?.pontos || 0;
    const maiorPalavras = Math.max(...ranking.map(r => r.palavrasValidas));

    for (const r of ranking) {
        const tagPontos = r.pontos === maiorPontuacao && maiorPontuacao > 0 ? ' 🏆 *MAIS PONTOS*' : '';
        const tagPalavras = r.palavrasValidas === maiorPalavras && maiorPalavras > 0 ? ' 📚 *MAIS PALAVRAS VÁLIDAS*' : '';
        placar += '👤 @' + r.jogador.split('@').shift() + ' — *' + r.pontos + ' pts* (' + r.palavrasValidas + ' válidas)' + tagPontos + tagPalavras + '\n' + r.detalhes.join('\n') + '\n\n';
    }

    placar += '━━━━━━━━━━━━━━━━━━\n';
    placar += '🏁 *FIM DA RODADA!* O jogo Stop foi encerrado.\n';
    placar += '💡 Use */stop* para começar uma nova rodada.';

    await sock.sendMessage(from, { text: placar, mentions: mencoes });
}, 45000);
    partidasStop.set(from, { letra, respostas, timer });

    await responder('🛑 *ADEDONHA / STOP INICIADO!* 🛑\n\n' +
        '🔤 *LETRA SORTEADA:* [ *' + letra + '* ]\n' +
        '⏱️ *TEMPO:* 45 segundos!\n\n' +
        'Envie uma única mensagem com as 5 categorias separadas por vírgula:\n' +
        '👋 *Nome, Animal, Cor, Fruta, País*\n\n' +
        '*(Ex: Maria, Macaco, Marrom, Morango, México)*');
}

async function verificarJogosChat(sock, msg, body, from, sender, PREFIXO) {
    if (body.startsWith(PREFIXO)) return false;
    const responder = (txt, mentions = []) => sock.sendMessage(from, { text: txt, mentions }, { quoted: msg });
    const textoLimpo = body.trim();

    // ===== QUIZ =====
    const respQuiz = textoLimpo.replace(/[^a-zA-Z]/g, '').toUpperCase();
    if (partidasQuiz.has(from) && /^[A-D]$/.test(respQuiz)) {
        const jogo = partidasQuiz.get(from);
        const chute = respQuiz;
        if (chute === jogo.letraCerta) {
            clearTimeout(jogo.timer);
            partidasQuiz.delete(from);
            require('./extras').adicionarPontosJogos(sender, 10);
            await responder('🎉 *ACERTOU!* @' + sender.split('@').shift() + ' marcou ponto!\n✅ Resposta: *' + jogo.letraCerta + ') ' + jogo.certaPt + '*', [sender]);
        } else {
            await responder('❌ @' + sender.split('@').shift() + ', a letra *' + chute + '* está errada!', [sender]);
        }
        return true;
    }

    // ===== FORCA (CORRIGIDO: só letra sozinha OU chute com tamanho exato) =====
    const respForca = textoLimpo.replace(/[^a-zA-ZçÇáéíóúâêôãõÁÉÍÓÚÂÊÔÃÕ]/g, '').toLowerCase();
    if (partidasForca.has(from)) {
        const jogo = partidasForca.get(from);
        const palpite = normalizar(respForca).replace(/[^a-z]/g, '');
        const dicaFormatada = jogo.emojiDica + ' *Dica:* ' + jogo.dica;

        // 🔑 Só aceita: 1 letra sozinha OU palavra inteira (mesmo tamanho da palavra)
        const isLetraSozinha = palpite.length === 1;
        const isChutePalavra = palpite.length > 1 && palpite.length === jogo.palavra.length;

        if (isLetraSozinha || isChutePalavra) {
            if (palpite.length > 1) {
                // Chute da palavra inteira
                if (palpite === jogo.palavra) {
                    partidasForca.delete(from);
                    require('./extras').adicionarPontosJogos(sender, 15);
                    await responder('🏆 *INCRÍVEL!* @' + sender.split('@').shift() + ' acertou a palavra inteira: *' + jogo.exibicao + '*!', [sender]);
                } else {
                    jogo.erros += 1;
                    if (jogo.erros >= 6) {
                        partidasForca.delete(from);
                        await responder('💀 *ENFORCADO! FIM DE JOGO!*\n\n' + desenharForca(6) + '\n\n' + dicaFormatada + '\n🔑 *A palavra era:* *' + jogo.exibicao + '*');
                    } else {
                        await responder('❌ Palavra errada! (' + jogo.erros + '/6 erros)\n' + dicaFormatada + '\n\n' + desenharForca(jogo.erros) + '\n\n📝 Palavra: ' + jogo.oculta.join(' ') + '');
                    }
                }
                return true;
            }

            // Letra sozinha
            if (jogo.tentativas.includes(palpite)) {
                await responder('⚠️ A letra ' + palpite.toUpperCase() + ' já foi usada!');
                return true;
            }
            jogo.tentativas.push(palpite);
            if (jogo.palavra.includes(palpite)) {
                for (let i = 0; i < jogo.palavra.length; i++) {
                    if (jogo.palavra[i] === palpite) jogo.oculta[i] = jogo.exibicao[i];
                }
                if (!jogo.oculta.includes('_')) {
                    partidasForca.delete(from);
                    require('./extras').adicionarPontosJogos(sender, 15);
                    await responder('🎉 VITÓRIA NA FORCA! @' + sender.split('@').shift() + ' completou: ' + jogo.exibicao + '!', [sender]);
                } else {
                    await responder('✅ Boa! Tem a letra ' + palpite.toUpperCase() + '!\n' + dicaFormatada + '\n\n' + desenharForca(jogo.erros) + '\n\n📝 Palavra: ' + jogo.oculta.join(' ') + '\n🔤 Usadas: ' + jogo.tentativas.join(', ').toUpperCase());
                }
            } else {
                jogo.erros += 1;
                if (jogo.erros >= 6) {
                    partidasForca.delete(from);
                    await responder('💀 ENFORCADO! FIM DE JOGO!\n\n' + desenharForca(6) + '\n\n' + dicaFormatada + '\n🔑 A palavra era: ' + jogo.exibicao + '');
                } else {
                    await responder('❌ Não tem a letra ' + palpite.toUpperCase() + '! (' + jogo.erros + '/6 erros)\n' + dicaFormatada + '\n\n' + desenharForca(jogo.erros) + '\n\n📝 Palavra: ' + jogo.oculta.join(' ') + '\n🔤 Usadas: ' + jogo.tentativas.join(', ').toUpperCase());
                }
            }
            return true;
        }
        // Se não for letra sozinha nem chute válido, ignora (não retorna true)
        return false;
    }

    // ===== STOP =====
    if (partidasStop.has(from) && (textoLimpo.includes(',') || textoLimpo.includes(';'))) {
        const jogo = partidasStop.get(from);
        const itens = textoLimpo.split(/[,;]/).map(s => s.trim()).filter(Boolean);
        if (itens.length >= 5 && !jogo.respostas.has(sender)) {
            jogo.respostas.set(sender, itens.slice(0, 5));
            await responder('📝 Respostas de @' + sender.split('@').shift() + ' registradas! Aguardando o tempo acabar...', [sender]);
            return true;
        }
    }
    return false;
}

module.exports = { iniciarQuiz, iniciarForca, iniciarStop, verificarJogosChat, pararJogosModulo, temJogoAtivo, temAkinatorAtivo };
