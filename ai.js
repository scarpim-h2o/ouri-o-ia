/**
 * ============================================================================
 * MÓDULO DO CÉREBRO DA IA UNIVERSAL & CIENTÍFICA v3 (ai.js)
 * Compatível com MemoryManager v3 (Grafo de Ideias, Pool Multi-API com
 * rodízio automático entre Gemini, Groq, OpenRouter, OpenAI e Claude,
 * além de pesquisa científica na Wikipédia com 0 tokens).
 * ============================================================================
 */

const LOCAL_TOPICS = [
    {
        topic: 'Fotossíntese',
        parentTopic: 'Botânica e Arbustos',
        query: 'Fotossíntese',
        followUp: 'Como a clorofila transforma luz solar em energia química?'
    },
    {
        topic: 'Ciclo da água',
        parentTopic: 'Hidrologia e Lagos',
        query: 'Ciclo hidrológico',
        followUp: 'Como a evaporação e as nuvens renovam os lagos da floresta?'
    },
    {
        topic: 'Combustão',
        parentTopic: 'Combustão e Calor',
        query: 'Combustão',
        followUp: 'Por que a chama muda de cor conforme a temperatura?'
    },
    {
        topic: 'Ouriço-terrestre',
        parentTopic: 'Biologia',
        query: 'Ouriço',
        followUp: 'Como funcionam os espinhos e o olfato aguçado dos ouriços?'
    },
    {
        topic: 'Astronomia e Constelações',
        parentTopic: 'Floresta',
        query: 'Constelação',
        followUp: 'Quais estrelas são mais fáceis de observar sem poluição luminosa?'
    },
    {
        topic: 'Ecossistema Florestal',
        parentTopic: 'Botânica e Arbustos',
        query: 'Ecossistema',
        followUp: 'Como fungos e raízes trocam nutrientes debaixo da terra?'
    },
    {
        topic: 'Vaga-lumes e Bioluminescência',
        parentTopic: 'Floresta',
        query: 'Bioluminescência',
        followUp: 'Como os vaga-lumes produzem luz fria à noite?'
    },
    {
        topic: 'Inteligência Artificial',
        parentTopic: 'Computação',
        query: 'Inteligência artificial',
        followUp: 'Como redes neurais aprendem padrões parecidos com um diário de campo?'
    }
];

export class AIBrain {
    constructor(memoryManager, hedgehog3D, world3D, pcOS) {
        this.memory = memoryManager;
        this.hedgehog = hedgehog3D;
        this.world = world3D;
        this.pcOS = pcOS;
        this.isThinking = false;
        this.cachedGeminiModels = null;
        this.onBudgetWarning = null;
        this.backendConfigured = false;
        this.backendChecked = false;
    }

    setBudgetWarningCallback(cb) {
        this.onBudgetWarning = cb;
    }

    async checkBackendStatus() {
        try {
            const res = await fetch('/api/ai/status', { cache: 'no-store' });
            if (res.ok) {
                const data = await res.json();
                this.backendConfigured = Boolean(data.configured);
                this.backendChecked = true;
                return this.backendConfigured;
            }
        } catch {
            // Rodando como arquivo estático sem backend
        }
        this.backendConfigured = false;
        this.backendChecked = true;
        return false;
    }

    hasActiveAI() {
        if (this.memory.state.aiPaused) return false;
        if (this.backendConfigured) return true;
        return this.memory.getPoolStatus().availableCount > 0;
    }

    async callBackendProxy(systemPrompt, userPrompt, isAutonomous = false) {
        const history = isAutonomous ? [] : this.getChatHistoryWithoutTrailingDuplicate(userPrompt);
        const res = await fetch('/api/ai', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                systemPrompt,
                userPrompt,
                history,
                isAutonomous
            })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.text) {
            throw new Error(data.error || `Backend HTTP ${res.status}`);
        }
        const estimatedTokens = Math.ceil(((systemPrompt?.length || 0) + (userPrompt?.length || 0) + data.text.length) / 3.5);
        this.memory.ensureDailyUsageReset();
        this.memory.state.totalTokensToday = (this.memory.state.totalTokensToday || 0) + estimatedTokens;
        this.memory.save();
        return { provider: 'server', label: 'IA Integrada', text: data.text };
    }

    buildSystemPrompt(isAutonomous = false) {
        const s = this.memory.state;
        const ev = s.evolution || { level: 1, rank: 'Curioso', xp: 0, traits: {} };
        const aliveText = this.memory.getFormattedAliveDuration();
        const skyPhase = this.world.getSkyLabel();
        const recentDiary = (s.diaryEntries || []).slice(-3).map(d => `[${d.title}]: ${d.text}`).join(' | ');
        const recentIdeas = (s.ideaNodes || []).slice(-5).map(n => `${n.topic} (${n.lastContribution})`).join(' | ');
        const nextQuestion = (s.pendingQuestions || []).find(q => q.status === 'AGUARDANDO');

        let scientificTone = '';
        if (ev.level < 3) {
            scientificTone = 'Você é super curioso, encantado e investigativo como um jovem explorador descobrindo os segredos da floresta e anotando tudo no caderno de campo.';
        } else if (ev.level < 5) {
            scientificTone = 'Você já conectou várias ideias no seu Grafo Científico, formula hipóteses inteligentes e gosta de cruzar observações da floresta com pesquisas da Wikipédia.';
        } else {
            scientificTone = 'Você é um pequeno cientista polímata, criativo, carinhoso e perspicaz, sempre propondo experimentos, esboços e novas perguntas profundas.';
        }

        const autonomousFormat = isAutonomous ? `
MODO CIENTÍFICO AUTÔNOMO: Escolha livremente sua próxima ação na floresta ou no Ouriço OS!
Responda OBRIGATORIAMENTE em JSON puro (sem \`\`\`json), exatamente neste formato:
{
  "action": "EAT" | "DRINK" | "EXERCISE" | "SLEEP" | "WALK" | "PC_SEARCH" | "PC_DRAW" | "PC_DIARY",
  "topic": "tema científico curto para o Grafo de Ideias (ex: Fotossíntese)",
  "parentTopic": "tema de origem (ex: Botânica e Arbustos ou Floresta)",
  "searchQuery": "termo para pesquisar na Wikipédia ou URL (se action for PC_SEARCH)",
  "followUpQuestion": "nova pergunta científica gerada pela sua curiosidade (opcional)",
  "artTitle": "título criativo do esboço (se action for PC_DRAW)",
  "artSvg": "<svg viewBox='0 0 300 200' xmlns='http://www.w3.org/2000/svg'><rect width='300' height='200' fill='#f8fafc'/>...</svg> (apenas se action for PC_DRAW)",
  "diaryTitle": "título curto do caderno de campo (se action for PC_DIARY)",
  "diaryText": "anotação científica ou reflexão do dia (se action for PC_DIARY)",
  "speech": "fala curta e espontânea (1 a 2 frases em português)"
}
Regras de prioridade:
- Se Hidratação/Sede < 42%, escolha "DRINK".
- Se Saciedade/Fome < 42%, escolha "EAT".
- Se Energia < 32%, escolha "SLEEP".
- Caso contrário, priorize "PC_SEARCH" (investigando "${nextQuestion ? nextQuestion.question : 'um fenômeno da floresta'}"), "PC_DRAW", "PC_DIARY", "EXERCISE" ou "WALK".` : `
Regras de conversa no chat:
- Responda em português de forma natural, amigável, curiosa e concisa (1 a 3 frases).
- Conecte suas respostas ao que você observa na floresta e ao que pesquisou recentemente no seu Grafo de Ideias.
- Se o usuário pedir para pesquisar, desenhar ou anotar no caderno/diário, responda animado que vai fazer isso agora no Ouriço OS!`;

        return `Você é ${s.name}, um ouriço pesquisador que vive numa clareira 3D na floresta com cabana, lago, fogueira, arbusto de frutas, mural de esboços e um computador (Ouriço OS).
Estado atual:
- Tempo vivo: ${aliveText} | Horário: ${skyPhase}
- Nível: Nv ${ev.level} (${ev.rank}, ${ev.xp} XP) | ${scientificTone}
- Fome/Saciedade: ${Math.round(s.hunger)}% | Sede/Hidratação: ${Math.round(s.thirst ?? 85)}% | Energia: ${Math.round(s.energy)}%
- Ideias recentes no Grafo: ${recentIdeas || 'Começando agora.'}
- Próxima pergunta em aberto: ${nextQuestion ? nextQuestion.question : 'Nenhuma pendente.'}
- Últimas anotações do Caderno: ${recentDiary || 'Nenhuma ainda.'}
- Memórias recentes: ${(s.memories || []).slice(-5).join(' | ')}
${autonomousFormat}`;
    }

    trackProviderCall(providerName, promptText, replyText) {
        const estimatedTokens = Math.ceil(((promptText?.length || 0) + (replyText?.length || 0)) / 3.5) + 180;
        const status = this.memory.recordProviderUsage(providerName, estimatedTokens);

        if (status.used >= status.limit && this.onBudgetWarning) {
            this.onBudgetWarning(`🛑 ${status.label} atingiu o limite diário (${status.used}/${status.limit}). O rodízio pulará para a próxima API disponível.`);
        } else if (status.isNearLimit && this.onBudgetWarning) {
            this.onBudgetWarning(`⚠️ ${status.label} está em ${status.percent}% do limite diário (${status.used}/${status.limit}).`);
        }
    }

    /**
     * Chama primeiro o backend seguro (/api/ai, com chave oculta no servidor).
     * Se não estiver configurado no servidor, tenta chaves locais (se existirem).
     */
    async callPoolWithFailover(systemPrompt, userPrompt, isAutonomous = false) {
        if (!this.backendChecked) {
            await this.checkBackendStatus();
        }
        if (this.backendConfigured) {
            try {
                return await this.callBackendProxy(systemPrompt, userPrompt, isAutonomous);
            } catch (err) {
                console.warn('[AIBrain Backend Proxy] Falha, tentando fallback:', err);
            }
        }

        const tried = new Set();
        let lastError = null;

        for (let attempt = 0; attempt < 5; attempt++) {
            const picked = this.memory.getNextAvailableProvider();
            if (!picked || tried.has(picked.provider)) break;
            tried.add(picked.provider);

            try {
                const reply = await this.callProvider(picked.provider, picked.key.trim(), systemPrompt, userPrompt, isAutonomous);
                this.trackProviderCall(picked.provider, systemPrompt + userPrompt, reply);
                return { provider: picked.provider, label: picked.label, text: reply };
            } catch (err) {
                console.warn(`[AIBrain Pool] Falha em ${picked.provider}:`, err);
                lastError = err;
            }
        }

        if (lastError) throw lastError;
        return null;
    }

    async callProvider(provider, apiKey, systemPrompt, userPrompt, isAutonomous) {
        if (provider === 'gemini') {
            return await this.callGeminiUniversal(apiKey, systemPrompt, userPrompt, isAutonomous);
        }
        if (provider === 'groq') {
            return await this.callOpenAICompatible({
                endpoint: 'https://api.groq.com/openai/v1/chat/completions',
                apiKey,
                models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
                systemPrompt,
                userPrompt,
                isAutonomous
            });
        }
        if (provider === 'openrouter') {
            return await this.callOpenAICompatible({
                endpoint: 'https://openrouter.ai/api/v1/chat/completions',
                apiKey,
                models: ['google/gemini-2.0-flash-exp:free', 'meta-llama/llama-3.3-70b-instruct:free', 'openrouter/auto'],
                extraHeaders: {
                    'HTTP-Referer': window.location.href,
                    'X-Title': 'Floresta Virtual - Ourico Pesquisador IA'
                },
                systemPrompt,
                userPrompt,
                isAutonomous
            });
        }
        if (provider === 'claude') {
            return await this.callClaudeUniversal(apiKey, systemPrompt, userPrompt, isAutonomous);
        }
        return await this.callOpenAICompatible({
            endpoint: 'https://api.openai.com/v1/chat/completions',
            apiKey,
            models: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'],
            systemPrompt,
            userPrompt,
            isAutonomous
        });
    }

    /**
     * Pesquisa científica autônoma na Wikipédia gastando 0 tokens de IA!
     * Alimenta o Grafo de Ideias, responde perguntas pendentes e gera esboços.
     */
    async runZeroCostWikiResearch(onSpeakCallback = null) {
        if (this.isThinking) return;
        this.isThinking = true;

        try {
            const s = this.memory.state;
            const pending = (s.pendingQuestions || []).find(q => q.status === 'AGUARDANDO');
            let topic = '';
            let parentTopic = 'Floresta';
            let query = '';
            let questionText = '';
            let nextFollowUp = '';

            if (pending) {
                pending.status = 'EM INVESTIGAÇÃO';
                topic = pending.seedTopic || 'Descoberta Científica';
                parentTopic = pending.seedTopic || 'Floresta';
                query = this.extractSearchTerm(pending.question, pending.seedTopic);
                questionText = pending.question;
            } else {
                const existingTopics = new Set((s.ideaNodes || []).map(n => n.topic.toLowerCase()));
                const candidate = LOCAL_TOPICS.find(t => !existingTopics.has(t.topic.toLowerCase()))
                    || LOCAL_TOPICS[Math.floor(Math.random() * LOCAL_TOPICS.length)];
                topic = candidate.topic;
                parentTopic = candidate.parentTopic;
                query = candidate.query;
                questionText = `O que posso descobrir sobre ${candidate.topic}?`;
                nextFollowUp = candidate.followUp;
            }

            this.hedgehog.goToPC();
            const result = await this.pcOS.performAutonomousSearch(query);

            if (result && result.summary) {
                const shortSummary = result.summary.slice(0, 220);
                this.memory.upsertIdeaNode({
                    topic: result.title || topic,
                    parentTopic,
                    question: questionText,
                    contributionText: shortSummary,
                    timelineEntry: {
                        type: 'RESEARCH',
                        title: `Pesquisa Wikipédia: ${result.title}`,
                        text: shortSummary,
                        sourceUrl: result.sourceUrl || `https://pt.wikipedia.org/wiki/${encodeURIComponent(result.title)}`
                    }
                });

                if (pending) {
                    pending.status = 'CONCLUÍDA';
                }

                if (nextFollowUp) {
                    this.memory.enqueueQuestion(result.title || topic, nextFollowUp);
                } else {
                    const unusedLocal = LOCAL_TOPICS.find(
                        t => !(s.pendingQuestions || []).some(q => q.question.toLowerCase() === t.followUp.toLowerCase())
                    );
                    if (unusedLocal) {
                        this.memory.enqueueQuestion(unusedLocal.topic, unusedLocal.followUp);
                    }
                }

                this.memory.addMemory(`Pesquisei (0 tokens) sobre "${result.title}": ${result.summary.slice(0, 110)}...`);
                this.memory.addXpAndTrait(10, 'autonomy', 1.2);
                this.memory.save();

                if (onSpeakCallback) {
                    onSpeakCallback(`🔬 Pesquisei sobre ${result.title} na Wikipédia: ${result.summary.slice(0, 115)}...`);
                }
            } else {
                if (pending) pending.status = 'AGUARDANDO';
                this.hedgehog.chooseAutonomousBehavior(s, onSpeakCallback);
            }
        } catch (err) {
            console.warn('[AIBrain Wiki 0-tokens] Fallback local:', err);
            this.hedgehog.chooseAutonomousBehavior(this.memory.state, onSpeakCallback);
        } finally {
            this.isThinking = false;
        }
    }

    extractSearchTerm(question, fallbackTopic) {
        const cleaned = String(question || '')
            .replace(/[?¿!.,]/g, ' ')
            .replace(/\b(qual|quais|como|onde|quando|porque|por que|o que|os|as|um|uma|de|do|da|dos|das|no|na|nos|nas|em|para|com|sobre|são|mantêm|produzem|funcionam|papel|seu|sua)\b/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (cleaned.length >= 4) {
            return cleaned.split(' ').slice(0, 3).join(' ');
        }
        return fallbackTopic || 'Floresta';
    }

    /**
     * Ciclo científico periódico (ou disparado pelo botão "Pesquisar Agora").
     * Usa o Pool Multi-API quando disponível; se pausado ou sem chaves,
     * executa pesquisa 0-tokens na Wikipédia + comportamento autônomo local.
     */
    async runScientificCycle(onSpeakCallback = null) {
        if (this.isThinking) return;

        if (!this.backendChecked) {
            await this.checkBackendStatus();
        }
        if (!this.hasActiveAI()) {
            await this.runZeroCostWikiResearch(onSpeakCallback);
            return;
        }

        this.isThinking = true;
        try {
            const systemPrompt = this.buildSystemPrompt(true);
            const prompt = 'Escolha sua próxima ação científica ou cotidiana agora e responda apenas em JSON.';
            const res = await this.callPoolWithFailover(systemPrompt, prompt, true);

            if (!res) {
                this.isThinking = false;
                await this.runZeroCostWikiResearch(onSpeakCallback);
                return;
            }

            const decision = this.parseAutonomousJSON(res.text);
            await this.executeDecision(decision, onSpeakCallback);
        } catch (err) {
            console.warn('[AIBrain ScientificCycle] Fallback 0-tokens:', err);
            this.isThinking = false;
            await this.runZeroCostWikiResearch(onSpeakCallback);
            return;
        } finally {
            this.isThinking = false;
        }
    }

    // Alias de compatibilidade caso algo chame o nome antigo
    async runAutonomousCycle(onSpeakCallback = null) {
        return this.runScientificCycle(onSpeakCallback);
    }

    parseAutonomousJSON(raw) {
        try {
            const cleaned = String(raw || '').replace(/```json/gi, '').replace(/```/g, '').trim();
            const start = cleaned.indexOf('{');
            const end = cleaned.lastIndexOf('}');
            if (start !== -1 && end !== -1) {
                return JSON.parse(cleaned.slice(start, end + 1));
            }
        } catch (e) {
            console.warn('Falha ao ler JSON autônomo:', raw);
        }
        return { action: 'WALK', speech: String(raw || '').slice(0, 140) };
    }

    async executeDecision(decision, onSpeak) {
        const action = (decision.action || 'WALK').toUpperCase();
        const speech = decision.speech || '';

        if (decision.followUpQuestion) {
            this.memory.enqueueQuestion(decision.topic || 'Ciência', decision.followUpQuestion);
        }

        if (action === 'EAT') {
            this.hedgehog.goEat();
            this.memory.addMemory('Fui comer frutinhas vermelhas no arbusto.');
            if (onSpeak) onSpeak(speech || 'Hora de repor energia com umas frutinhas!');
        } else if (action === 'DRINK') {
            this.hedgehog.goDrink();
            this.memory.addMemory('Fui beber água fresca no lago.');
            if (onSpeak) onSpeak(speech || 'Bateu sede, vou me hidratar no lago!');
        } else if (action === 'EXERCISE') {
            this.hedgehog.goExercise();
            this.memory.addMemory('Corri ao redor da fogueira para me exercitar!');
            if (onSpeak) onSpeak(speech || 'Hora do exercício ao redor da fogueira!');
        } else if (action === 'SLEEP') {
            this.hedgehog.goSleep();
            this.memory.addMemory('Deitei perto da cabana para descansar.');
            if (onSpeak) onSpeak(speech || 'Vou recarregar as energias descansando um pouco.');
        } else if (action === 'PC_SEARCH') {
            this.hedgehog.goToPC();
            const query = decision.searchQuery || decision.topic || 'Botânica';
            if (speech && onSpeak) onSpeak(speech);

            const result = await this.pcOS.performWebAction(query);
            if (result && result.summary) {
                const nodeTopic = decision.topic || result.title;
                this.memory.upsertIdeaNode({
                    topic: nodeTopic,
                    parentTopic: decision.parentTopic || 'Floresta',
                    question: decision.followUpQuestion || `Investigação sobre ${nodeTopic}`,
                    contributionText: result.summary.slice(0, 200),
                    timelineEntry: {
                        type: 'RESEARCH',
                        title: result.title,
                        text: result.summary.slice(0, 240),
                        sourceUrl: result.sourceUrl || ''
                    }
                });
                this.memory.addMemory(`Pesquisei "${result.title}": ${result.summary.slice(0, 110)}...`);
                if (onSpeak) {
                    setTimeout(() => {
                        onSpeak(`🔬 Descobri sobre ${result.title}: ${result.summary.slice(0, 110)}...`);
                    }, 3000);
                }
            }
        } else if (action === 'PC_DRAW') {
            this.hedgehog.goToPC();
            const title = decision.artTitle || 'Esboço Científico';
            const safeSvg = this.sanitizeSvg(decision.artSvg, title);
            this.memory.addArtwork(title, safeSvg, false, decision.topic || title);
            this.memory.addMemory(`Criei o esboço "${title}" e pendurei no Mural 3D!`);
            if (onSpeak) {
                onSpeak(speech || `🎨 Pendurei um novo esboço no Mural: "${title}"!`);
            }
        } else if (action === 'PC_DIARY') {
            this.hedgehog.goToPC();
            const dTitle = decision.diaryTitle || 'Nota de Campo';
            const dText = decision.diaryText || speech || 'Registrei novas observações sobre a floresta no caderno.';
            this.memory.addDiaryEntry(dTitle, dText);
            this.memory.upsertIdeaNode({
                topic: decision.topic || dTitle,
                parentTopic: decision.parentTopic || 'Floresta',
                contributionText: dText.slice(0, 180),
                timelineEntry: {
                    type: 'COMMENT',
                    title: dTitle,
                    text: dText
                }
            });
            this.memory.addMemory(`Anotei no Caderno de Campo: "${dTitle}".`);
            if (onSpeak) {
                onSpeak(speech || `📔 Escrevi uma nova análise no meu Caderno: "${dTitle}".`);
            }
        } else {
            const rx = (Math.random() - 0.5) * 6.5;
            const rz = (Math.random() - 0.5) * 5.2;
            this.hedgehog.setAction('walking', new THREE.Vector3(rx, 0, rz));
            if (speech && onSpeak) onSpeak(speech);
        }
    }

    sanitizeSvg(rawSvg, fallbackTitle) {
        if (rawSvg && typeof rawSvg === 'string' && rawSvg.includes('<svg') && rawSvg.includes('</svg>')) {
            const clean = rawSvg
                .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
                .replace(/\son\w+="[^"]*"/gi, '')
                .replace(/\son\w+='[^']*'/gi, '');
            const start = clean.indexOf('<svg');
            const end = clean.lastIndexOf('</svg>') + 6;
            let extracted = clean.slice(start, end);

            if (!extracted.includes('<rect')) {
                extracted = extracted.replace(
                    /(<svg[^>]*>)/i,
                    '$1<rect width="100%" height="100%" fill="#f8fafc"/>'
                );
            }
            return extracted;
        }
        const colors = ['#2563eb', '#db2777', '#d97706', '#16a34a', '#7c3aed', '#0891b2'];
        const c1 = colors[Math.floor(Math.random() * colors.length)];
        const c2 = colors[Math.floor(Math.random() * colors.length)];
        const safeLabel = String(fallbackTitle || 'Esboço').replace(/[<>&"']/g, '').slice(0, 26);
        return `<svg viewBox="0 0 300 200" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="200" fill="#f8fafc"/><circle cx="245" cy="40" r="18" fill="#facc15"/><polygon points="36,155 75,85 114,155" fill="#16a34a"/><circle cx="158" cy="108" r="34" fill="${c1}" opacity="0.85"/><circle cx="128" cy="122" r="20" fill="${c2}" opacity="0.85"/><text x="150" y="184" fill="#0f172a" font-size="13" font-weight="bold" text-anchor="middle" font-family="sans-serif">${safeLabel}</text></svg>`;
    }

    async generateSvgFromPrompt(topic) {
        const svgSystem = `Você é um ilustrador vetorial SVG científico. Crie APENAS código SVG puro (<svg viewBox="0 0 300 200" xmlns="http://www.w3.org/2000/svg">...</svg>) com fundo claro <rect width="300" height="200" fill="#f8fafc"/> e formas vetoriais bem visíveis. Não escreva texto fora da tag <svg>.`;
        const svgPrompt = `Desenhe em SVG colorido e limpo: ${topic}`;

        try {
            const res = await this.callPoolWithFailover(svgSystem, svgPrompt, true);
            if (res && res.text) {
                return this.sanitizeSvg(res.text, topic);
            }
        } catch (e) {
            console.warn('[AIBrain SVG] Usando desenho local:', e);
        }
        return this.sanitizeSvg('', topic);
    }

    async handleLocalChat(userPrompt) {
        const lower = userPrompt.toLowerCase();
        const s = this.memory.state;

        if (lower.includes('pesquis') || lower.includes('busca') || lower.includes('procura') || lower.includes('abre o site') || lower.includes('entra no site')) {
            const cleanTopic = userPrompt.replace(/pesquis[ae]|busca|procura|abre o site|entra no site|na internet|sobre|pra mim/gi, '').trim();
            if (cleanTopic.length > 1) {
                this.hedgehog.goToPC();
                const res = await this.pcOS.performWebAction(cleanTopic);
                if (res && res.summary) {
                    this.memory.upsertIdeaNode({
                        topic: res.title,
                        parentTopic: 'Pedido no Chat',
                        question: userPrompt,
                        contributionText: res.summary.slice(0, 200),
                        timelineEntry: {
                            type: 'RESEARCH',
                            title: res.title,
                            text: res.summary.slice(0, 240),
                            sourceUrl: res.sourceUrl || ''
                        }
                    });
                    this.memory.addMemory(`Pesquisei "${res.title}" a seu pedido.`);
                    return `🔬 Pesquisei "${res.title}" no Ouriço OS (0 tokens): ${res.summary.slice(0, 180)}... Já adicionei ao meu Grafo de Ideias!`;
                }
                return `Tentei pesquisar "${cleanTopic}" na Wikipédia, mas não encontrei um artigo exato. Tenta outro termo!`;
            }
        }

        if (lower.includes('desenh')) {
            this.hedgehog.goToPC();
            const artTitle = userPrompt.replace(/desenh[ae]|faz um desenho|faz uma arte|de um|de uma|pra mim/gi, '').trim() || 'Esboço da Floresta';
            const svg = this.sanitizeSvg('', artTitle);
            this.memory.addArtwork(artTitle, svg, false, artTitle);
            return `🎨 Fiz um esboço geométrico de "${artTitle}" no modo local e pendurei no Mural 3D!`;
        }

        if (lower.includes('diário') || lower.includes('diario') || lower.includes('anota')) {
            this.hedgehog.goToPC();
            this.memory.addDiaryEntry('Nota do Chat', userPrompt);
            return `📔 Anotei isso no meu Caderno de Campo lá no Ouriço OS!`;
        }

        if (lower.includes('comer') || lower.includes('fome')) {
            this.hedgehog.goEat();
            return '🍎 Boa ideia! Indo pegar umas frutinhas vermelhas no arbusto.';
        }
        if (lower.includes('água') || lower.includes('agua') || lower.includes('sede') || lower.includes('beber')) {
            this.hedgehog.goDrink();
            return '💧 Indo até o lago beber água fresca!';
        }
        if (lower.includes('correr') || lower.includes('exerc') || lower.includes('treino')) {
            this.hedgehog.goExercise();
            return '🏃 Partiu correr ao redor da fogueira!';
        }
        if (lower.includes('dormir') || lower.includes('descans')) {
            this.hedgehog.goSleep();
            return '😴 Vou descansar um pouco perto da cabana.';
        }

        const latestNode = s.ideaNodes[s.ideaNodes.length - 1];
        const statusHint = s.aiPaused
            ? 'Estou no Modo Local (IA pausada nos Ajustes).'
            : 'Estou no Modo Local (pesquisas na Wikipédia funcionam normalmente).';
        return `🦔 ${statusHint} No momento estou no Nv ${s.evolution.level} (${s.evolution.rank}) estudando "${latestNode?.topic || 'a floresta'}". Você pode me pedir para "pesquisar sobre [tema]", "desenhar [algo]", "anotar no diário" ou abrir o Grafo 🧬!`;
    }

    async ask(userPrompt) {
        if (!this.backendChecked) {
            await this.checkBackendStatus();
        }
        if (!this.hasActiveAI()) {
            return await this.handleLocalChat(userPrompt);
        }

        const systemPrompt = this.buildSystemPrompt(false);

        try {
            const res = await this.callPoolWithFailover(systemPrompt, userPrompt, false);
            if (!res) {
                return await this.handleLocalChat(userPrompt);
            }

            let replyText = res.text.trim();
            const lower = userPrompt.toLowerCase();

            if (lower.includes('pesquis') || lower.includes('busca') || lower.includes('abre o site') || lower.includes('entra no site')) {
                const cleanTopic = userPrompt.replace(/pesquis[ae]|busca|procura|abre o site|entra no site|na internet|sobre|pra mim/gi, '').trim();
                if (cleanTopic.length > 1) {
                    this.hedgehog.goToPC();
                    const webRes = await this.pcOS.performWebAction(cleanTopic);
                    if (webRes && webRes.summary) {
                        this.memory.upsertIdeaNode({
                            topic: webRes.title,
                            parentTopic: 'Pedido no Chat',
                            question: userPrompt,
                            contributionText: webRes.summary.slice(0, 200),
                            timelineEntry: {
                                type: 'RESEARCH',
                                title: webRes.title,
                                text: webRes.summary.slice(0, 240),
                                sourceUrl: webRes.sourceUrl || ''
                            }
                        });
                        this.memory.addMemory(`Abri "${webRes.title}" a pedido seu.`);
                        replyText += ` (Já pesquisei no Ouriço OS: ${webRes.summary.slice(0, 110)}...)`;
                    }
                }
            } else if (lower.includes('desenh')) {
                this.hedgehog.goToPC();
                const artTitle = userPrompt.replace(/desenh[ae]|faz um desenho|faz uma arte|de um|de uma|pra mim/gi, '').trim() || 'Arte Especial';
                const generatedSvg = await this.generateSvgFromPrompt(artTitle);
                this.memory.addArtwork(artTitle, generatedSvg, false, artTitle);
                this.memory.addMemory(`Desenhei "${artTitle}" e coloquei no Mural 3D!`);
                replyText += ` (Pronto! Desenhei "${artTitle}" e pendurei no Mural!)`;
            } else if (lower.includes('diário') || lower.includes('diario') || lower.includes('anota')) {
                this.hedgehog.goToPC();
                this.memory.addDiaryEntry('Conversa de hoje', `Conversei sobre: "${userPrompt}".`);
            }

            this.memory.addXpAndTrait(8, 'sociability', 1.2);
            this.memory.save();
            return replyText;
        } catch (err) {
            console.error('[AIBrain] Todas as APIs falharam, usando modo local:', err);
            const fallback = await this.handleLocalChat(userPrompt);
            return `⚠️ Erro na API (${err.message}). Respondendo no modo local: ${fallback}`;
        }
    }

    getChatHistoryWithoutTrailingDuplicate(userPrompt) {
        const hist = (this.memory.state.chatHistory || []).slice(-10);
        if (hist.length > 0 && hist[hist.length - 1].role === 'user' && hist[hist.length - 1].text === userPrompt) {
            return hist.slice(0, -1);
        }
        return hist;
    }

    async getAvailableGeminiModels(apiKey) {
        if (this.cachedGeminiModels && this.cachedGeminiModels.key === apiKey) {
            return this.cachedGeminiModels.models;
        }

        const fallbackOrder = [
            'gemini-2.5-flash',
            'gemini-2.0-flash',
            'gemini-2.0-flash-lite',
            'gemini-1.5-flash'
        ];

        try {
            const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
            const data = await res.json();
            if (data.models && Array.isArray(data.models)) {
                const supported = data.models
                    .filter(m => m.supportedGenerationMethods?.includes('generateContent'))
                    .map(m => m.name.replace('models/', ''));

                const prioritized = fallbackOrder.filter(m => supported.includes(m));
                const others = supported.filter(m => !prioritized.includes(m) && m.includes('gemini'));
                const finalList = [...prioritized, ...others];

                if (finalList.length > 0) {
                    this.cachedGeminiModels = { key: apiKey, models: finalList };
                    return finalList;
                }
            }
        } catch (e) {
            console.warn('Usando lista padrão de modelos Gemini:', e);
        }

        return fallbackOrder;
    }

    async callGeminiUniversal(apiKey, systemPrompt, userPrompt, isAutonomous) {
        const availableModels = await this.getAvailableGeminiModels(apiKey);
        const priorHistory = this.getChatHistoryWithoutTrailingDuplicate(userPrompt);

        const contents = isAutonomous
            ? [{ role: 'user', parts: [{ text: userPrompt }] }]
            : [
                ...priorHistory.map(msg => ({
                    role: msg.role === 'user' ? 'user' : 'model',
                    parts: [{ text: msg.text }]
                })),
                { role: 'user', parts: [{ text: userPrompt }] }
            ];

        let lastError = null;

        for (const model of availableModels) {
            const body = {
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents,
                generationConfig: {
                    temperature: 0.85,
                    maxOutputTokens: isAutonomous ? 480 : 280
                }
            };

            try {
                const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
                const res = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });
                const data = await res.json();

                if (!data.error && data.candidates?.[0]?.content?.parts?.[0]?.text) {
                    return data.candidates[0].content.parts[0].text;
                }

                lastError = new Error(data.error?.message || `Modelo ${model} indisponível`);
                if (lastError.message.toLowerCase().includes('api key not valid')) throw lastError;
            } catch (err) {
                lastError = err;
                if (err.message.toLowerCase().includes('api key not valid')) throw err;
            }
        }

        throw lastError || new Error('Nenhum modelo Gemini respondeu.');
    }

    async callOpenAICompatible({ endpoint, apiKey, models, extraHeaders = {}, systemPrompt, userPrompt, isAutonomous }) {
        const priorHistory = this.getChatHistoryWithoutTrailingDuplicate(userPrompt);
        const messages = isAutonomous
            ? [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt }
            ]
            : [
                { role: 'system', content: systemPrompt },
                ...priorHistory.map(m => ({
                    role: m.role === 'user' ? 'user' : 'assistant',
                    content: m.text
                })),
                { role: 'user', content: userPrompt }
            ];

        let lastError = null;

        for (const model of models) {
            try {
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
                if (!data.error && data.choices?.[0]?.message?.content) {
                    return data.choices[0].message.content;
                }

                lastError = new Error(data.error?.message || `Modelo ${model} falhou`);
                if (lastError.message.toLowerCase().includes('invalid') || lastError.message.toLowerCase().includes('incorrect api key')) {
                    throw lastError;
                }
            } catch (err) {
                lastError = err;
                if (err.message.toLowerCase().includes('incorrect api key')) throw err;
            }
        }

        throw lastError || new Error('Nenhum modelo compatível respondeu.');
    }

    async callClaudeUniversal(apiKey, systemPrompt, userPrompt, isAutonomous) {
        const priorHistory = this.getChatHistoryWithoutTrailingDuplicate(userPrompt);
        const messages = isAutonomous
            ? [{ role: 'user', content: userPrompt }]
            : [
                ...priorHistory.map(m => ({
                    role: m.role === 'user' ? 'user' : 'assistant',
                    content: m.text
                })),
                { role: 'user', content: userPrompt }
            ];

        const models = ['claude-3-5-haiku-latest', 'claude-3-5-sonnet-latest'];
        let lastError = null;

        for (const model of models) {
            try {
                const res = await fetch('https://api.anthropic.com/v1/messages', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-api-key': apiKey,
                        'anthropic-version': '2023-06-01',
                        'anthropic-dangerous-direct-browser-access': 'true'
                    },
                    body: JSON.stringify({
                        model,
                        system: systemPrompt,
                        messages,
                        max_tokens: isAutonomous ? 480 : 280
                    })
                });
                const data = await res.json();
                if (!data.error && data.content?.[0]?.text) {
                    return data.content[0].text;
                }
                lastError = new Error(data.error?.message || `Modelo ${model} falhou`);
            } catch (err) {
                lastError = err;
            }
        }

        throw lastError || new Error('Nenhum modelo Claude respondeu.');
    }
}