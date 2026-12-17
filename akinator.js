const Akinator = require('silent-akinator-pro');

const partidasAkinator = new Map();

const MAPA_RESPOSTAS = {
    'sim': 'y',
    's': 'y',
    'yes': 'y',
    'nao': 'n',
    'não': 'n',
    'n': 'n',
    'no': 'n',
    'nao sei': 'idk',
    'não sei': 'idk',
    'idk': 'idk',
    'provavelmente': 'p',
    'p': 'p',
    'provavelmente nao': 'pn',
    'provavelmente não': 'pn',
    'pn': 'pn'
};

async function iniciarAkinator(chatId, responder) {
    if (partidasAkinator.has(chatId)) {
        return responder('⚠️ Já tem um Akinator rolando neste chat! Responde *sim*, *nao*, *nao sei*, *provavelmente* ou *provavelmente nao* (ou */parar*).');
    }

    try {
        const aki = new Akinator({ region: 'pt', childMode: false });
        await aki.start();
        partidasAkinator.set(chatId, { aki, step: 0 });
        await responder(
            '🧞 *AKINATOR* 🧞\n\n' +
            'Pense em um personagem (real ou fictício) e responda as perguntas!\n\n' +
            '*Pergunta 1:* ' + aki.question + '\n\n' +
            'Responda: *sim*, *nao*, *nao sei*, *provavelmente* ou *provavelmente nao*'
        );
    } catch (e) {
        console.log('[akinator] erro ao iniciar:', e.message);
        await responder('❌ Não consegui iniciar o Akinator agora. Tente novamente.');
    }
}

async function responderAkinator(chatId, resposta, responder) {
    const jogo = partidasAkinator.get(chatId);
    console.log('[akinator] chamado:', chatId, '| resposta:', JSON.stringify(resposta), '| jogo ativo:', !!jogo);
    if (!jogo) return false;

    const chave = resposta.toLowerCase().trim();
    const resp = MAPA_RESPOSTAS[chave];
    console.log('[akinator] chave:', JSON.stringify(chave), '| mapeada:', resp);
    if (!resp) return false;

    try {
        console.log('[akinator] respondendo:', resp, '| step:', jogo.step);
        const r = await jogo.aki.answer(resp);
        jogo.step++;
        console.log('[akinator] answer retornou:', JSON.stringify(r));

        // silent-akinator-pro usa aki.guessed ou aki.win
        const ganhou = jogo.aki.guessed || jogo.aki.win || (jogo.aki.guess && jogo.aki.guess.name);
        if (ganhou) {
            const g = jogo.aki.guess || {};
            const nome = g.name || 'alguém';
            partidasAkinator.delete(chatId);
            await responder(
                '🧞 *AKINATOR ACHOU!*\n\n' +
                'Eu pensei em: *' + nome + '*\n\n' +
                (g.description || '') +
                '\n\nAcertei? Se não, manda */akinator* pra jogar de novo.'
            );
            return true;
        }

        if (jogo.step >= 80) {
            partidasAkinator.delete(chatId);
            await responder('🧞 O Akinator desistiu! Você venceu! 🎉');
            return true;
        }

        const pergunta = r.question || jogo.aki.question || '...';
        console.log('[akinator] pergunta extraída:', pergunta);

        await responder(
            '🧞 *Pergunta ' + (jogo.step + 1) + ':* ' + pergunta + '\n\n' +
            'Responda: *sim*, *nao*, *nao sei*, *provavelmente* ou *provavelmente nao*'
        );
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

function temAkinatorAtivo(chatId) {
    return partidasAkinator.has(chatId);
}

module.exports = { iniciarAkinator, responderAkinator, pararAkinator, temAkinatorAtivo };