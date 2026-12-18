const historicoChat = new Map();
const respostasDoBot = new Map();
const atividade = new Map();

const TTL_ECO = 45000;
const LIMITE_CHATS = 300;

function normalizar(t) {
    return String(t).toLowerCase().replace(/\s+/g, ' ').trim();
}

function ehEco(t) {
    const k = normalizar(t);
    if (!respostasDoBot.has(k)) return false;
    respostasDoBot.delete(k);
    return true;
}

function marcarEco(t) {
    respostasDoBot.set(normalizar(t), Date.now());
}

function tocarAtividade(chave) {
    atividade.set(chave, Date.now());
}

function getHistorico(chave, promptSistema) {
    if (!historicoChat.has(chave)) {
        historicoChat.set(chave, [{ role: 'system', content: promptSistema }]);
    }
    return historicoChat.get(chave);
}

function podar(hist, limite) {
    while (hist.length > limite) hist.splice(1, 1);
}

function limpar() {
    const agora = Date.now();
    for (const [k, ts] of respostasDoBot) {
        if (agora - ts > TTL_ECO) respostasDoBot.delete(k);
    }
    if (historicoChat.size <= LIMITE_CHATS) return;
    const ordenado = [...atividade.entries()].sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < historicoChat.size - LIMITE_CHATS; i++) {
        historicoChat.delete(ordenado[i][0]);
        atividade.delete(ordenado[i][0]);
    }
}
function limparHistoricoChat(chave) {
    historicoChat.delete(chave);
}

module.exports = { ehEco, marcarEco, tocarAtividade, getHistorico, podar, limpar, normalizar, limparHistoricoChat };
