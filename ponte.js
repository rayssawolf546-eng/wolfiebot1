const { processarAdulto, responderAdulto } = require('./adulto');
const { responderComoWolfie } = require('./wolfie');

function marcarNomes(texto, autorId, autorNome, alvoId, alvoNome) {
    let t = texto;
    if (alvoId && alvoNome && t.length < 160) {
        t = t.split(alvoNome).join('@' + alvoId.split('@')[0]);
    }
    if (autorNome && t.length < 160) {
        t = t.split(autorNome).join('@' + autorId.split('@')[0]);
    }
    return t;
}

async function tratarAdulto(sock, msg, body, from, isGroup, sender) {
    if (!body) return false;

    const contexto = msg.message?.extendedTextMessage?.contextInfo;
    const alvoId = contexto?.participant || null;
    const mencionados = contexto?.mentionedJid || [];
    let alvoNome = null;
    let participantes = [];

    if (isGroup) {
        try {
            const meta = await sock.groupMetadata(from);
            participantes = meta.participants.map(p => ({
                id: p.id,
                nome: p.name || p.id.split('@')[0]
            }));
            const mapa = new Map(participantes.map(p => [p.id, p.nome]));
            alvoNome = alvoId ? mapa.get(alvoId) : null;
        } catch (e) {
            console.log('Erro metadata:', e.message);
        }
    }

    const autorId = sender;
    const autorNome = msg.pushName || sender.split('@')[0];

    const cmd = await processarAdulto({
        grupoId: from,
        autorId,
        autorNome,
        alvoId,
        alvoNome,
        texto: body,
        participantes
    });

    if (!cmd.tratado) return false;

    const mencoes = [autorId, alvoId].filter(Boolean);
    const texto = marcarNomes(cmd.texto, autorId, autorNome, alvoId, alvoNome);

    if (cmd.gif) {
        await sock.sendMessage(from, { image: { url: cmd.gif }, caption: texto, mentions: mencoes });
    } else {
        await sock.sendMessage(from, { text: texto, mentions: mencoes });
    }
    return true;
}

async function tratarWolfie(sock, msg, body, from, isGroup, sender) {
    if (!body) return false;

    const contexto = msg.message?.extendedTextMessage?.contextInfo;
    const citado = !!contexto?.participant;
    const mencionado = (contexto?.mentionedJid || []).length > 0;

    if (isGroup && !citado && !mencionado) return false;

    const autorNome = msg.pushName || sender.split('@')[0];
    const resposta = await responderComoWolfie(sender, autorNome, body);

    if (resposta) {
        await sock.sendMessage(from, { text: resposta });
        return true;
    }
    return false;
}

module.exports = { tratarAdulto, tratarWolfie };