const fs = require('fs');
const path = require('path');

const ARQUIVO_DB = path.join(__dirname, 'dados_chats.json');
let bancoChats = {};

if (fs.existsSync(ARQUIVO_DB)) {
    try {
        bancoChats = JSON.parse(fs.readFileSync(ARQUIVO_DB, 'utf8'));
    } catch {
        bancoChats = {};
    }
}

function salvarBanco() {
    try {
        fs.writeFileSync(ARQUIVO_DB, JSON.stringify(bancoChats, null, 2));
    } catch {}
}

function getChatConfig(chatId) {
    if (!bancoChats[chatId]) {
        bancoChats[chatId] = {
            bot: true,
            jogos: true,
            perso: '',
            brincadeiras: true,
            antiapagar: false,
            antieditar: false,
            boasvindas: false,
            saida: false,
            wolfieIA: false,
            filtro: false,
            mutados: [],
            blacklist: [],
            msgBoasVindas: '🐺 *Bem-vindo(a) ao {grupo}!*\nOlá {user}, leia as regras e divirta-se!',
            msgSaida: '👋 {user} saiu do grupo *{grupo}*. Até mais!',
            perso: '',
            poly: false
        };
        salvarBanco();
    }
    const cfg = bancoChats[chatId];
    if (!cfg.mutados) cfg.mutados = [];
    if (!cfg.blacklist) cfg.blacklist = [];
    if (cfg.perso === undefined) cfg.perso = '';
    if (cfg.poly === undefined) cfg.poly = false;
    if (cfg.filtro === undefined) cfg.filtro = false;
    return cfg;
}

module.exports = { getChatConfig, salvarBanco };
