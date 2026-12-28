// ========== aluguel.js — Sistema de aluguel por número ==========
const fs = require('fs');
const path = require('path');

const ARQ = path.join(__dirname, 'dados_aluguel.json');
const DONO = '5517991840116'; // mesmo MEU_NUMERO do comandos.js
const VALOR_MENSAL = 20; // R$ por mês (ajuste aqui)
const DIAS_VALIDADE = 30;

let dados = {};
if (fs.existsSync(ARQ)) {
    try { dados = JSON.parse(fs.readFileSync(ARQ, 'utf8')); } catch { dados = {}; }
}

function salvar() {
    try { fs.writeFileSync(ARQ, JSON.stringify(dados, null, 2)); } catch {}
}

function normalizarNum(n) {
    return String(n || '').replace(/[^0-9]/g, '');
}

function getAluguel(numero) {
    const n = normalizarNum(numero);
    return dados[n] || null;
}

function ativarAluguel(numero) {
    const n = normalizarNum(numero);
    const expiraEm = Date.now() + DIAS_VALIDADE * 24 * 60 * 60 * 1000;
    dados[n] = { ativo: true, expiraEm, criadoEm: Date.now() };
    salvar();
    return dados[n];
}

function desativarAluguel(numero) {
    const n = normalizarNum(numero);
    if (dados[n]) {
        dados[n].ativo = false;
        salvar();
        return true;
    }
    return false;
}

function estaAtivo(numero) {
    const n = normalizarNum(numero);
    if (n === DONO) return true; // dono sempre ativo
    const a = dados[n];
    if (!a || !a.ativo) return false;
    if (Date.now() > a.expiraEm) {
        a.ativo = false;
        salvar();
        return false;
    }
    return true;
}

function diasRestantes(numero) {
    const n = normalizarNum(numero);
    const a = dados[n];
    if (!a || !a.ativo) return 0;
    return Math.max(0, Math.ceil((a.expiraEm - Date.now()) / (24 * 60 * 60 * 1000)));
}

// 🔑 Verifica todos e desativa expirados; retorna lista de expirados agora
function verificarExpirados() {
    const agora = Date.now();
    const expirados = [];
    for (const [num, info] of Object.entries(dados)) {
        if (info.ativo && agora > info.expiraEm) {
            info.ativo = false;
            expirados.push(num);
        }
    }
    if (expirados.length > 0) salvar();
    return expirados;
}

function mensagemConnect() {
    return '🔒 *ALUGUEL DO WOLFIE BOT* 🔒\n\n' +
        'Pra usar o bot no *seu número*, é só pagar *R$ ' + VALOR_MENSAL + ',00/mês* via PIX.\n\n' +
        '💠 *Como funciona:*\n' +
        '1️⃣ Faça o PIX de R$ ' + VALOR_MENSAL + ',00\n' +
        '2️⃣ Mande o comprovante pro dono\n' +
        '3️⃣ O dono usa /desbloq e te manda um *código de pareamento*\n' +
        '4️⃣ Você conecta o bot no seu WhatsApp com esse código\n\n' +
        '⏳ *Validade:* ' + DIAS_VALIDADE + ' dias. Depois disso o bot para de responder no seu número.\n\n' +
        '📲 *Chave PIX:* (o dono te passa no privado)\n' +
        '👤 *Dono:* @' + DONO;
}

function mensagemDesbloq(numero, codigo) {
    return '✅ *PAGAMENTO CONFIRMADO!* ✅\n\n' +
        '📱 *Número:* ' + normalizarNum(numero) + '\n' +
        '🔑 *Código de pareamento:* `' + codigo + '`\n' +
        '⏳ *Validade:* ' + DIAS_VALIDADE + ' dias\n\n' +
        '📲 *COMO CONECTAR:*\n' +
        '1. Abra o WhatsApp no celular\n' +
        '2. Configurações → Dispositivos conectados → Conectar dispositivo\n' +
        '3. Digite o código acima\n\n' +
        '⚠️ *IMPORTANTE:* o código é *exclusivo* pro seu número. Não compartilhe.\n' +
        '💡 Depois de ' + DIAS_VALIDADE + ' dias o bot para de responder no seu número. Renove com o dono.';
}

module.exports = {
    DONO,
    VALOR_MENSAL,
    DIAS_VALIDADE,
    getAluguel,
    ativarAluguel,
    desativarAluguel,
    estaAtivo,
    diasRestantes,
    verificarExpirados,
    mensagemConnect,
    mensagemDesbloq,
    normalizarNum
};