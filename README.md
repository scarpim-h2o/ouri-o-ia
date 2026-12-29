# 🦔 Floresta Virtual — Ouriço Pesquisador IA

Aplicação web interativa em **3D** (Three.js + JavaScript ES Modules + Node.js) onde **Aurélio**, um ouriço pesquisador autônomo, vive em uma clareira na floresta com ciclo dia/noite em tempo real, cabana, lago, fogueira, mural de esboços 3D e um computador completo (**Ouriço OS**).

## ✨ Funcionalidades

- **Mundo 3D Low-Poly (Three.js):** floresta interativa com câmera orbital, ciclo dia/noite real ou acelerado, vaga-lumes noturnos, fogueira animada e construções desbloqueáveis (Piscina, Observatório Astronômico e Jardim Botânico).
- **Ouriço OS v0.4:** navegador integrado com pesquisa na Wikipédia (0 tokens), app de desenho (**Esboçar**) sincronizado em tempo real com o **Mural 3D**, **Caderno de Campo** e **Terminal** (`help`, `search <termo>`, `mural`, `paint`, `clear`).
- **Mente Científica & Grafo de Ideias:** cada investigação gera nós conectados em um grafo visual clicável, fila de perguntas internas e evolução de nível/habilidades.
- **IA Integrada com Chaves Ocultas no Servidor (`server.js`):**
  - As chaves de API ficam **exclusivamente** em variáveis de ambiente no servidor (`.env` ou configuração de nuvem como Google Cloud Run) — **nunca** são enviadas para o navegador nem aparecem na interface.
  - Suporte com rodízio e failover automático entre **Google Gemini**, **Groq**, **OpenRouter**, **OpenAI** e **Anthropic Claude**.
  - Funciona também em **Modo Local (0 tokens)** com pesquisas reais na Wikipédia mesmo sem nenhuma chave configurada.

## 🚀 Como rodar localmente

Requisitos: **Node.js 18+** (sem necessidade de instalar dependências externas).

```bash
# 1. Copie o modelo de variáveis de ambiente
cp .env.example .env

# 2. Edite o arquivo .env e adicione pelo menos uma chave (ex: GEMINI_API_KEY ou GROQ_API_KEY)
#    Nunca faça commit do arquivo .env!

# 3. Inicie o servidor
npm start
```

Depois abra `http://localhost:8080` no navegador.

## ☁️ Publicação com IA segura (ex.: Google Cloud Run)

Como a chave fica escondida no backend Node.js, publique o repositório em um serviço com suporte a Node.js (como **Google Cloud Run**, Render ou Railway) e configure a variável de ambiente `GEMINI_API_KEY` (ou `GROQ_API_KEY` / `OPENAI_API_KEY` / `OPENROUTER_API_KEY` / `ANTHROPIC_API_KEY`) diretamente no painel de variáveis do serviço.

## 📁 Estrutura do Projeto

| Arquivo | Função |
| --- | --- |
| `server.js` | Servidor HTTP Node.js + proxy seguro `/api/ai` (mantém chaves ocultas no servidor) |
| `index.html` | Interface HUD, chat, modal de Grafo Científico e loop principal |
| `ai.js` | Cérebro científico v3 (integração `/api/ai`, pesquisa 0-tokens e modo local) |
| `memory.js` | Persistência local, Grafo de Ideias, evolução e desejos construíveis |
| `world3d.js` | Cenário 3D da floresta, ciclo dia/noite, Mural 3D e estruturas |
| `hedgehog3d.js` | Modelo 3D e animações autônomas do Aurélio |
| `pc_os.js` | Sistema operacional do PC da clareira (Internet, Paint, Mural, Caderno, Terminal) |
| `.env.example` | Modelo de variáveis de ambiente para configurar as chaves com segurança |