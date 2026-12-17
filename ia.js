const axios = require('axios');

// 🔑 chave da UncensoredLabs (vem do .env, sem aspas, sem Bearer)
const CHAVE = process.env.UNCENSOREDLABS_API_KEY || '';

// 🔑 modelo uncensored (abliterated = sem censura)
const MODELO = 'deepseek-v4.1-flash-1017-abliterated';

// 🔑 endpoint da UncensoredLabs (OpenAI-compatible)
const endpoint = 'https://uncensoredlabs.dev/v1/chat/completions';

async function chamarIA(messages, { temperature = 0.9, max_tokens = 220 } = {}) {
    if (!CHAVE) throw new Error('UNCENSOREDLABS_API_KEY não configurada no .env');

    const { data } = await axios.post(endpoint, {
        model: MODELO,
        messages,
        temperature,
        top_p: 0.9,
        max_tokens,
        presence_penalty: 0.4,
        frequency_penalty: 0.3
    }, {
        headers: {
            'Authorization': 'Bearer ' + CHAVE,
            'Content-Type': 'application/json'
        },
        timeout: 20000
    });

    const r = data?.choices?.[0]?.message?.content?.trim();
    if (!r) throw new Error('resposta vazia');
    return r.replace(/^Wolfie\s*:\s*/i, '').replace(/\*\*/g, '');
}

module.exports = { chamarIA };