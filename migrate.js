const fs = require('fs');
const path = require('path');
const ARQ = path.join(__dirname, 'dados_economia.json');

if (!fs.existsSync(ARQ)) { console.log('Sem dados pra migrar.'); process.exit(0); }

const dados = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
const novo = { usuarios: {}, mercado: dados.mercado || {} };
let migrados = 0;

for (const [k, v] of Object.entries(dados.usuarios || {})) {
    const chave = k.split('@')[0].split(':')[0];
    if (novo.usuarios[chave]) {
        // Se já existe, soma os saldos (caso tenha duplicata @lid e @s.whatsapp.net)
        novo.usuarios[chave].carteira += v.carteira || 0;
        novo.usuarios[chave].banco += v.banco || 0;
    } else {
        novo.usuarios[chave] = v;
    }
    migrados++;
}

fs.writeFileSync(ARQ, JSON.stringify(novo, null, 2));
console.log('✅ Migrados ' + migrados + ' usuários. Chaves antigas removidas.');