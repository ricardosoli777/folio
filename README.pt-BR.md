<div align="center">
  <img src="./docs/banner.png" alt="Folio — Leitor Offline em Papel de Livro" width="100%" />

  <br />
  <br />

  <h1>Folio</h1>
  <p>
    <strong>Leitor offline multi-formato com conforto visual de papel de livro físico para PC e celular.</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/PWA%20Offline-IndexedDB%20%2B%20SW-366B46?style=for-the-badge" alt="PWA Offline" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-6.2-646CFF?style=for-the-badge" alt="Vite" />
    <a href="./LICENSE">
      <img src="https://img.shields.io/badge/Licen%C3%A7a-MIT-6E5D4B?style=for-the-badge" alt="Licença MIT" />
    </a>
  </p>

  <p>
    <a href="./README.md">English</a> · <strong>Português (Brasil)</strong>
  </p>
</div>

---

## Visão Geral

O **Folio** é um Progressive Web App (PWA) instalável criado para ler documentos com o mesmo conforto visual de uma folha de livro em qualquer tamanho de tela — do monitor do computador ao celular.

Todos os arquivos enviados ficam arquivados localmente no seu aparelho dentro do **IndexedDB** (`folio-reader-db`) com geração automática de capas, funcionam **100% offline**, salvam exatamente a página onde você parou e contam com sincronização opcional para o **Google Drive** individual de cada pessoa (pasta privada `Folio`).

---

## Guia de Instalação Passo a Passo (Suba o Seu Próprio Folio na Vercel)

Siga o passo a passo abaixo para colocar o **seu próprio Folio** no ar dentro da sua conta na Vercel e instalá-lo como aplicativo no PC e no celular.

### O que você precisa ter antes de começar

1. **Acesso ao repositório no GitHub:** [`https://github.com/ricardosoli777/folio`](https://github.com/ricardosoli777/folio)
2. **Uma conta gratuita na Vercel:** crie em [vercel.com/signup](https://vercel.com/signup)
3. **Uma destas ferramentas no computador:**
   - **Antigravity**, **Claude Code** ou **Codex** *(recomendado — você abre os arquivos em um novo terminal/sessão e pede para a própria IA fazer o deploy e te guiar passo a passo)*
   - Ou **PowerShell** / Terminal *(com Node.js 18+ e Git instalados)*

---

### Passo 1 — Baixar ou Clonar os Arquivos do GitHub

Escolha uma das duas formas para ter a pasta do Folio no seu computador:

- **Opção 1 (Clonando via Git no PowerShell / Terminal):**
  ```bash
  git clone https://github.com/ricardosoli777/folio.git
  cd folio
  ```
- **Opção 2 (Baixando o ZIP direto no GitHub):**
  1. Acesse [`https://github.com/ricardosoli777/folio`](https://github.com/ricardosoli777/folio).
  2. Clique no botão verde **`<> Code`** → **Download ZIP**.
  3. Extraia o arquivo ZIP para uma pasta no seu computador (por exemplo, `Documentos\folio`).

---

### Passo 2 — Criar sua Conta Gratuita na Vercel

1. Acesse [vercel.com/signup](https://vercel.com/signup).
2. Crie sua conta gratuitamente (você pode entrar direto com GitHub ou Google no plano **Hobby** gratuito).

---

### Passo 3 — Subir o Folio para a sua Conta na Vercel

#### Opção A — Instalação Guiada por IA (Antigravity, Claude Code ou Codex) *(Recomendado)*

Se você não quiser lidar com comandos técnicos sozinho, deixe a inteligência artificial conduzir o processo:

1. Abra a pasta **`folio`** que você baixou dentro do **Antigravity**, **Claude Code** ou **Codex** (em um **novo terminal / nova conversa**).
2. Copie e envie exatamente esta mensagem para a IA:
   > **"Me ajude a subir este projeto do Folio na minha conta da Vercel passo a passo. Verifique o Node.js e a CLI da Vercel, instale as dependências, me oriente a fazer login na minha conta da Vercel e faça o deploy em produção para gerar a minha URL."**
3. Siga as orientações da própria IA: ela vai verificar o ambiente, abrir a confirmação de login da Vercel no seu navegador quando necessário e entregar a **URL final do seu aplicativo** (ex.: `https://seu-folio.vercel.app`).

#### Opção B — Subindo Manualmente pelo PowerShell / Terminal

Se preferir executar os comandos direto no **PowerShell** (ou Terminal) dentro da pasta `folio`:

```bash
# 1. Instalar as dependências do projeto
npm install

# 2. Entrar na sua conta da Vercel (vai abrir o navegador para autorizar)
npx vercel login

# 3. Vincular e publicar o Folio em produção na sua conta
npx vercel --prod
```

Ao final do comando `npx vercel --prod`, a Vercel mostra no terminal a **URL do seu aplicativo no ar** (ex.: `https://seu-folio.vercel.app`).

#### Opção C — Publicando Direto pelo Site da Vercel (Sem Terminal)

1. No repositório [`https://github.com/ricardosoli777/folio`](https://github.com/ricardosoli777/folio), clique em **Fork** para copiar o projeto para o seu GitHub.
2. Entre em [vercel.com/new](https://vercel.com/new), selecione o seu repositório `folio` e clique em **Deploy**.
3. Em poucos segundos a Vercel disponibiliza a **URL** do seu app.

---

## Depois de Instalado: Baixar o App (PWA) no PC e no Celular

Assim que o deploy terminar, a **Vercel disponibiliza a sua URL** (ex.: `https://seu-folio.vercel.app`). Agora basta abrir essa URL no navegador do seu computador ou do celular e instalar o aplicativo:

### Android (Chrome / Edge)
1. Abra a **URL da Vercel** no **Chrome** (ou Edge) do celular.
2. Toque em **Folio ▾** no topo esquerdo → **Instalar App** *(ou no menu **⋮ → Instalar aplicativo / Adicionar à tela inicial**)*.
3. Pronto! O Folio passa a funcionar como aplicativo offline na sua tela inicial e aparece no menu **Compartilhar** do celular para abrir arquivos `.pdf`, `.xml`, `.docx`, `.xlsx`, `.xls` e `.csv` direto do WhatsApp, e-mail ou gerenciador de arquivos.

### iPhone / iPad (Safari)
1. Abra a **URL da Vercel** no **Safari**.
2. Toque no ícone de **Compartilhar** (`□↑`) → **Adicionar à Tela de Início**.

### Computador — Windows / macOS / Linux (Chrome ou Edge)
1. Abra a **URL da Vercel** no **Chrome** ou **Edge**.
2. Clique em **Instalar App** no cabeçalho (ou no ícone de instalação dentro da barra de endereços).
3. Nos sistemas compatíveis, você também pode clicar com o botão direito em qualquer `.pdf`, `.xml`, `.docx`, `.xlsx`, `.xls` ou `.csv` → **Abrir com → Folio** (podendo definir como leitor padrão).

---

## Como Usar a IA ("Explicar com IA" e Microfone)

O Folio traz um assistente integrado para explicar trechos, simplificar textos, resumir capítulos e conversar por texto ou microfone sobre o livro. Para ativar a conversa com a IA na sua instalação:

1. Crie uma conta na plataforma da OpenAI (**OpenAI Platform / Chat Playground**): [platform.openai.com](https://platform.openai.com/).
2. Acesse **Settings → Billing** (Faturamento) e adicione saldo de **créditos de API** na sua conta.
   > *Importante: a assinatura do ChatGPT Plus **não** inclui créditos da API — a carteira da OpenAI API no Playground é separada.*
3. Vá em **API Keys → + Create new secret key**, gere uma chave (`sk-...`) e copie-a.
4. Abra o seu **Folio**, acesse **Papel / Fonte (`Aa`)** (ou o painel **Explicar com IA** durante a leitura), cole a sua chave `sk-...` e clique em **Salvar chave**.

A chave fica salva **apenas no IndexedDB do seu aparelho** (também libera a opção de voz neural da OpenAI para leitura em áudio).

> *(Alternativa: no mesmo campo você também pode colar uma chave `sk-or-...` da [OpenRouter](https://openrouter.ai/), caso prefira usar modelos disponíveis por lá.)*

---

## Funcionalidades

- **Conforto de Papel de Livro Físico**
  - **6 temas de papel:** *Papel Pólen*, *Marfim Editorial*, *Sépia Antigo*, *Verde Conforto*, *Noturno Quente* e *Branco Original*.
  - Ajustes finos de **Calor do Papel**, **Brilho**, **Contraste da Tinta** e **Textura de Fibra**.
  - **Paginação realista estilo livro:** cálculo automático para caber na tela (`BookPaginator`) sem rolagem vertical no modo livro, animação de virada de página e navegação por toque nas laterais, deslize ou setas do teclado.
- **Narração em Áudio Gratuita (Edge TTS) + Tela Bloqueada**
  - Vozes neurais integradas (`pt-BR` e `en-US`) gratuitas sem precisar de chave de API, além de **Modo Bilíngue** (texto em inglês com áudio em português, ou texto em português com áudio em inglês).
  - Suporte à **Media Session API**: mostra capa, título do livro e página na tela de bloqueio do celular e responde aos comandos do fone Bluetooth (*Play/Pause, Próxima página, Página anterior*) com transição contínua entre páginas.
- **Explicar com IA, Microfone e Recorte (Crop)**
  - Tire dúvidas sobre a página ou trecho selecionado digitando ou ditando pelo **microfone**.
  - **Recortar página (Crop):** selecione qualquer trecho visual do PDF e copie ou salve como PNG ou PDF recortado.
- **Suporte Multi-Formato**
  - **PDF (`.pdf`)** — modo livro com texto ajustável ou páginas originais, sumário, miniaturas e busca no desktop.
  - **XML e Notas Fiscais (`.xml`)** — visualizador dedicado para **NF-e / NFC-e** com resumo, emitente/destinatário, itens, árvore XML e código formatado.
  - **Word (`.docx`)** — conversão limpa em capítulos estilo livro via `mammoth`.
  - **Excel e CSV (`.xlsx`, `.xls`, `.csv`)** — abas por planilha, filtro e visualização confortável via SheetJS (`xlsx`).
- **Tradução Local de Livros EN → PT-BR (Sem Chave de API)**
  - Abra qualquer livro **PDF** (com texto selecionável) ou **Word (`.docx`)** → toque em **Papel (`Aa`)** → **Traduzir livro para PT-BR** usando a API local embutida no Chrome com fallback automático no navegador, salvando uma cópia `(PT-BR).pdf` no IndexedDB.
- **Bilíngue (`pt-BR` / `en`):** alterne o idioma dentro das configurações **Papel / Fonte**.

---

## Sincronização Opcional com o Google Drive

Cada usuário pode conectar a própria conta Google para salvar livros e progresso de página na sua pasta privada `Folio` no Drive (15 GB gratuitos por conta):

1. Acesse o [Google Cloud Console](https://console.cloud.google.com/) e crie ou selecione um projeto.
2. Em **APIs e Serviços → Biblioteca**, ative a **Google Drive API**.
3. Configure a **Tela de permissão OAuth** como **Externo**, adicione o escopo `https://www.googleapis.com/auth/drive.file` e publique o app (ou cadastre usuários de teste).
4. Em **Credenciais → + Criar credenciais → ID do cliente OAuth** (**Aplicativo da Web**), adicione suas URLs em **Origens JavaScript autorizadas** (ex.: `https://seu-folio.vercel.app` e `http://localhost:5173`). Deixe **URIs de redirecionamento** em branco.
5. Salve o **Client ID** como `VITE_GOOGLE_CLIENT_ID` nas **Environment Variables** da Vercel (ou cole dentro do botão **Drive** no próprio aplicativo).

---

## Desenvolvimento Local (Opcional)

```bash
# Iniciar servidor de desenvolvimento (http://localhost:5173, acessível na rede local com --host)
npm run dev

# Checagem de tipos TypeScript
npm run typecheck

# Build de produção + geração do Service Worker offline (dist/sw.js)
npm run build

# Visualizar build de produção localmente (http://localhost:4173)
npm run preview
```

---

## Estrutura do Projeto

```text
folio/
├── api/
│   ├── explain.ts               # Função serverless para IA (OpenAI e OpenRouter)
│   ├── share.ts                 # Proxy para links compartilhados do Google Drive
│   └── tts.ts                   # Função serverless para Edge TTS e OpenAI TTS neural
├── docs/
│   └── banner.png               # Banner principal do repositório
├── public/
│   ├── icon.svg                 # Ícone vetorial
│   ├── icon-192.png             # Ícone PWA (192x192)
│   ├── icon-512.png             # Ícone PWA (512x512)
│   ├── manifest.webmanifest     # Manifesto PWA + file_handlers + share_target
│   └── sw.js                    # Stub de Service Worker em dev (produção gerada pelo Vite)
├── src/
│   ├── docEngines/
│   │   ├── excelEngine.ts       # Leitor multi-abas para .xlsx / .xls / .csv
│   │   ├── wordEngine.ts        # Conversor .docx via mammoth -> ReflowBlock[]
│   │   └── xmlEngine.ts         # Leitor XML + inspetor fiscal NF-e / NFC-e
│   ├── styles/
│   │   └── main.css             # Temas de papel, layout de livro e UI mobile
│   ├── ui/
│   │   ├── appearance.ts        # Tema de papel, fonte, calor, brilho e contraste
│   │   ├── bookPaginator.ts     # Paginação proporcional ao tamanho da tela
│   │   ├── cropper.ts           # Ferramenta de recorte (Crop) de páginas PDF
│   │   ├── reader.ts            # Virada de página, toque lateral, PDF e modo livro
│   │   ├── search.ts            # Busca textual em PDF
│   │   └── sidebar.ts           # Sumário, miniaturas e marcadores
│   ├── aiExplain.ts             # Cliente da IA + armazenamento local de chave no IndexedDB
│   ├── driveSync.ts             # Sincronização opcional via Google Drive API v3
│   ├── i18n.ts                  # Dicionários Português (pt-BR) e Inglês (en)
│   ├── main.ts                  # Orquestração da biblioteca, leitor e PWA
│   ├── pdfBuilder.ts            # Construtor de PDF traduzido multi-página
│   ├── pdfEngine.ts             # Wrapper pdf.js + extração de texto e capas
│   ├── samplePdf.ts             # Auxiliar de PDF de exemplo
│   ├── storage.ts               # IndexedDB (folio-reader-db) + progresso de leitura
│   ├── themes.ts                # 6 temas de papel e 4 fontes offline
│   ├── translator.ts            # Tradução local EN -> PT-BR sem chave de API
│   ├── translatorWorker.ts      # Web Worker auxiliar de tradução local
│   ├── ttsReader.ts             # Controle de narração neural + Media Session API
│   ├── types.ts                 # Tipos compartilhados em TypeScript
│   ├── vite-env.d.ts            # Tipagens Vite
│   └── voiceInput.ts            # Ditado contínuo por voz para perguntas à IA
├── .env.example                 # Modelo opcional de variáveis de ambiente
├── .gitignore
├── index.html                   # Estrutura principal da interface
├── LICENSE                      # Licença MIT
├── package.json
├── README.md                    # Documentação em Inglês
├── README.pt-BR.md              # Documentação em Português (BR)
├── tsconfig.json
├── vercel.json                  # Cabeçalhos PWA, cache e rotas SPA na Vercel
└── vite.config.ts               # Configuração Vite + geração do SW offline
```

---

## Privacidade

- Todos os documentos ficam **armazenados localmente no IndexedDB** (`folio-reader-db`).
- Quando o Google Drive é conectado, os arquivos trafegam **diretamente entre o navegador e a conta Google do próprio usuário**.
- A chave da OpenAI / OpenRouter fica salva apenas no IndexedDB do aparelho e só é enviada quando você solicita explicação por IA ou voz neural da OpenAI.

## Licença

Distribuído sob a [Licença MIT](./LICENSE).
