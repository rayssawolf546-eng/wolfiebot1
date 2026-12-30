


const axios = require('axios');

const CHAVE = process.env.INFERWAY_API_KEY || '';

const MODELO = 'qwen/qwen4-35b-a3b-uncensored';

const endpoint = 'https://api.inferway.ai/v1/chat/completions';

async function chamarIA(messages, { temperature = 0.9, max_tokens = 220 } = {}) {
    if (!CHAVE) throw new Error('INFERWAY_API_KEY não configurada no Railway');

    const { data } = await axios.post(endpoint, {
        model: MODELO,
        messages,
        temperature,
        max_tokens
    }, {
        headers: {
            'Authorization': 'Bearer ' + CHAVE,
            'Content-Type': 'application/json'
        },
        timeout: 60000
    });

    const r = data?.choices?.[0]?.message?.content?.trim();
    if (!r) throw new Error('resposta vazia');
    return r.replace(/^Wolfie\s*:\s*/i, '').replace(/\*\*/g, '');
}

module.exports = { chamarIA };
