/**
 * ============================================================================
 * NETLIFY FUNCTION SEGURA — /api/ai e /api/ai/status
 * Mantém todas as chaves de API 100% ocultas nas Environment Variables do
 * Netlify (nunca expostas no navegador nem no GitHub).
 * ============================================================================
 */

const PROVIDERS_ORDER = ['gemini', 'groq', 'openrouter', 'openai', 'claude'];

function getConfiguredProviders() {
    const map = {
        gemini: process.env.GEMINI_API_KEY?.trim() || '',
        groq: process.env.GROQ_API_KEY?.trim() || '',
        openrouter: process.env.OPENROUTER_API_KEY?.trim() || '',
        openai: process.env.OPENAI_API_KEY?.trim() || '',
        claude: process.env.ANTHROPIC_API_KEY?.trim() || ''
    };
    return PROVIDERS_ORDER
        .filter((name) => map[name].length > 5)
        .map((name) => ({ name, key: map[name] }));
}

function jsonResponse(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
        }
    });
}

async function callGemini(apiKey, systemPrompt, history, userPrompt, isAutonomous) {
    const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-1.5-flash'];
    const contents = isAutonomous
        ? [{ role: 'user', parts: [{ text: userPrompt }] }]
        : [
            ...history.map((m) => ({
                role: m.role === 'user' ? 'user' : 'model',
                parts: [{ text: String(m.text || '').slice(0, 1200) }]
            })),
            { role: 'user', parts: [{ text: userPrompt }] }
        ];

    let lastError = null;
    for (const model of models) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents,
                generationConfig: {
                    temperature: 0.85,
                    maxOutputTokens: isAutonomous ? 480 : 280
                }
            })
        });
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!data.error && text) return { text, model };
        lastError = new Error(data?.error?.message || `Gemini ${model} falhou`);
    }
    throw lastError || new Error('Gemini indisponível');
}

async function callOpenAICompatible(endpoint, apiKey, models, systemPrompt, history, userPrompt, isAutonomous, extraHeaders = {}) {
    const messages = isAutonomous
        ? [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
        ]
        : [
            { role: 'system', content: systemPrompt },
            ...history.map((m) => ({
                role: m.role === 'user' ? 'user' : 'assistant',
                content: String(m.text || '').slice(0, 1200)
            })),
            { role: 'user', content: userPrompt }
        ];

    let lastError = null;
    for (const model of models) {
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`,
                ...extraHeaders
            },
            body: JSON.stringify({
                model,
                messages,
                temperature: 0.85,
                max_tokens: isAutonomous ? 480 : 280
            })
        });
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (!data.error && text) return { text, model };
        lastError = new Error(data?.error?.message || `Modelo ${model} falhou`);
    }
    throw lastError || new Error('Provedor OpenAI-compatível indisponível');
}

async function callClaude(apiKey, systemPrompt, history, userPrompt, isAutonomous) {
    const models = ['claude-3-5-haiku-latest', 'claude-3-5-sonnet-latest'];
    const messages = isAutonomous
        ? [{ role: 'user', content: userPrompt }]
        : [
            ...history.map((m) => ({
                role: m.role === 'user' ? 'user' : 'assistant',
                content: String(m.text || '').slice(0, 1200)
            })),
            { role: 'user', content: userPrompt }
        ];

    let lastError = null;
    for (const model of models) {
        const res = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify({
                model,
                system: systemPrompt,
                messages,
                max_tokens: isAutonomous ? 480 : 280
            })
        });
        const data = await res.json();
        const text = data?.content?.[0]?.text;
        if (!data.error && text) return { text, model };
        lastError = new Error(data?.error?.message || `Claude ${model} falhou`);
    }
    throw lastError || new Error('Claude indisponível');
}

async function runProviderCall(provider, systemPrompt, history, userPrompt, isAutonomous) {
    if (provider.name === 'gemini') {
        return callGemini(provider.key, systemPrompt, history, userPrompt, isAutonomous);
    }
    if (provider.name === 'groq') {
        return callOpenAICompatible(
            'https://api.groq.com/openai/v1/chat/completions',
            provider.key,
            ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
            systemPrompt,
            history,
            userPrompt,
            isAutonomous
        );
    }
    if (provider.name === 'openrouter') {
        return callOpenAICompatible(
            'https://openrouter.ai/api/v1/chat/completions',
            provider.key,
            ['google/gemini-2.0-flash-exp:free', 'meta-llama/llama-3.3-70b-instruct:free', 'openrouter/auto'],
            systemPrompt,
            history,
            userPrompt,
            isAutonomous,
            { 'X-Title': 'Floresta Virtual - Ourico Pesquisador IA' }
        );
    }
    if (provider.name === 'claude') {
        return callClaude(provider.key, systemPrompt, history, userPrompt, isAutonomous);
    }
    return callOpenAICompatible(
        'https://api.openai.com/v1/chat/completions',
        provider.key,
        ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'],
        systemPrompt,
        history,
        userPrompt,
        isAutonomous
    );
}

export default async (req) => {
    const url = new URL(req.url);
    const pathname = url.pathname;
    const providers = getConfiguredProviders();

    if (req.method === 'GET' && pathname.endsWith('/status')) {
        return jsonResponse({
            configured: providers.length > 0,
            providerCount: providers.length
        });
    }

    if (req.method !== 'POST') {
        return jsonResponse({ error: 'Método não permitido.' }, 405);
    }

    if (providers.length === 0) {
        return jsonResponse({
            error: 'Nenhuma chave de IA configurada nas variáveis de ambiente do Netlify.',
            fallbackLocal: true
        }, 503);
    }

    let body = {};
    try {
        body = await req.json();
    } catch {
        return jsonResponse({ error: 'JSON inválido.' }, 400);
    }

    const systemPrompt = String(body.systemPrompt || '').slice(0, 8000);
    const userPrompt = String(body.userPrompt || '').slice(0, 2000);
    const history = Array.isArray(body.history) ? body.history.slice(-10) : [];
    const isAutonomous = Boolean(body.isAutonomous);

    if (!userPrompt) {
        return jsonResponse({ error: 'Campo userPrompt é obrigatório.' }, 400);
    }

    const startIdx = Math.floor(Math.random() * providers.length);
    let lastErr = null;

    for (let i = 0; i < providers.length; i++) {
        const picked = providers[(startIdx + i) % providers.length];
        try {
            const result = await runProviderCall(picked, systemPrompt, history, userPrompt, isAutonomous);
            return jsonResponse({ text: result.text });
        } catch (err) {
            console.warn(`[Netlify AI Proxy] Falha em ${picked.name}:`, err.message);
            lastErr = err;
        }
    }

    return jsonResponse({
        error: 'Provedores de IA temporariamente indisponíveis.',
        detail: lastErr?.message || 'Falha desconhecida',
        fallbackLocal: true
    }, 502);
};

export const config = {
    path: ['/api/ai', '/api/ai/status']
};
