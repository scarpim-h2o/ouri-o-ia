/**
 * ============================================================================
 * SERVIDOR BACKEND SEGURO — FLORESTA VIRTUAL / OURIÇO PESQUISADOR IA
 * Serve os arquivos estáticos e mantém todas as chaves de API escondidas
 * exclusivamente nas variáveis de ambiente do servidor (nunca no frontend).
 * ============================================================================
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Carrega .env local se existir (sem dependências externas obrigatórias)
function loadLocalEnv() {
    const envPath = path.join(__dirname, '.env');
    if (!fs.existsSync(envPath)) return;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        if (key && !(key in process.env)) {
            process.env[key] = val;
        }
    }
}
loadLocalEnv();

const PORT = Number(process.env.PORT) || 8080;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.ico': 'image/x-icon'
};

// Arquivos permitidos para servir estaticamente (nunca expõe .env, .git ou server.js)
const ALLOWED_STATIC_FILES = new Set([
    '/index.html',
    '/ai.js',
    '/memory.js',
    '/hedgehog3d.js',
    '/world3d.js',
    '/pc_os.js'
]);

const PROVIDERS_ORDER = ['gemini', 'groq', 'openrouter', 'openai', 'claude'];
let rotationIndex = 0;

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

function sendJson(res, statusCode, payload) {
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(payload));
}

function readJsonBody(req, maxBytes = 64 * 1024) {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks = [];
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > maxBytes) {
                reject(new Error('Payload muito grande.'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            try {
                const raw = Buffer.concat(chunks).toString('utf8');
                resolve(raw ? JSON.parse(raw) : {});
            } catch {
                reject(new Error('JSON inválido.'));
            }
        });
        req.on('error', reject);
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

const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    // 1. Status da IA no servidor (nunca expõe chaves!)
    if (req.method === 'GET' && pathname === '/api/ai/status') {
        const providers = getConfiguredProviders();
        return sendJson(res, 200, {
            configured: providers.length > 0,
            providerCount: providers.length
        });
    }

    // 2. Proxy seguro de IA com rodízio + failover entre chaves de ambiente
    if (req.method === 'POST' && pathname === '/api/ai') {
        const providers = getConfiguredProviders();
        if (providers.length === 0) {
            return sendJson(res, 503, {
                error: 'Nenhuma chave de IA configurada no servidor.',
                fallbackLocal: true
            });
        }

        try {
            const body = await readJsonBody(req);
            const systemPrompt = String(body.systemPrompt || '').slice(0, 8000);
            const userPrompt = String(body.userPrompt || '').slice(0, 2000);
            const history = Array.isArray(body.history) ? body.history.slice(-10) : [];
            const isAutonomous = Boolean(body.isAutonomous);

            if (!userPrompt) {
                return sendJson(res, 400, { error: 'Campo userPrompt é obrigatório.' });
            }

            let lastErr = null;
            for (let i = 0; i < providers.length; i++) {
                const idx = (rotationIndex + i) % providers.length;
                const picked = providers[idx];
                try {
                    const result = await runProviderCall(picked, systemPrompt, history, userPrompt, isAutonomous);
                    rotationIndex = (idx + 1) % providers.length;
                    return sendJson(res, 200, { text: result.text });
                } catch (err) {
                    console.warn(`[API Proxy] Falha em ${picked.name}:`, err.message);
                    lastErr = err;
                }
            }

            return sendJson(res, 502, {
                error: 'Provedores de IA temporariamente indisponíveis.',
                detail: lastErr?.message || 'Falha desconhecida',
                fallbackLocal: true
            });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // 3. Arquivos estáticos permitidos
    if (req.method === 'GET') {
        const target = pathname === '/' ? '/index.html' : pathname;
        if (!ALLOWED_STATIC_FILES.has(target)) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            return res.end('Not found');
        }
        const filePath = path.join(__dirname, target.slice(1));
        fs.readFile(filePath, (err, content) => {
            if (err) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                return res.end('Not found');
            }
            const ext = path.extname(filePath);
            res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
            res.end(content);
        });
        return;
    }

    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
});

server.listen(PORT, '0.0.0.0', () => {
    const count = getConfiguredProviders().length;
    console.log(`🦔 Ouriço Pesquisador IA rodando em http://localhost:${PORT} (APIs ocultas configuradas: ${count})`);
});
