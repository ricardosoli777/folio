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

**Site Oficial:** [https://foliopaper.app](https://foliopaper.app) · [Landing de Recursos e Planos](https://foliopaper.app/sobre) · [Licenças e Créditos de Vozes](https://foliopaper.app/sobre#licencas) · [Política de Privacidade](https://foliopaper.app/privacy) · [Termos de Uso](https://foliopaper.app/terms) · *Feito por Ricardo Soares*

---

## Telas do App e Recursos Premium

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-reader-themes.svg" alt="Papel de Livro Real — 10 Temas e 8 Fontes" width="100%" />
      <br /><strong>Papel de Livro Real (Grátis)</strong><br />10 temas, 8 fontes embutidas e modo texto fluido
    </td>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-neural-tts.svg" alt="Narração Neural Offline e Google Gemini" width="100%" />
      <br /><strong>Narração Neural Offline + Gemini (Folio Pro)</strong><br />17 vozes Piper offline (7 idiomas, Web Worker) + Edge Neural + Gemini TTS
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-ai-study.svg" alt="Assistente de Estudo IA + Microfone" width="100%" />
      <br /><strong>Assistente de Estudo IA + Microfone (Folio Pro)</strong><br />Google Gemini direto do aparelho com chave própria gratuita
    </td>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-dictionary-highlights.svg" alt="Marca-texto e Dicionário Multilíngue" width="100%" />
      <br /><strong>Marca-texto &amp; Dicionário (Grátis)</strong><br />4 cores de grifo e cache offline em 6 idiomas
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-stats-folders.svg" alt="Biblioteca, Pastas no Drive e Estatísticas" width="100%" />
      <br /><strong>Biblioteca, Pastas &amp; Estatísticas (Grátis)</strong><br />Pasta privada <code>Folio/</code> no seu Drive e ritmo de leitura
    </td>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-pdf-sign-docs.svg" alt="Todos os Formatos e Assinar PDF" width="100%" />
      <br /><strong>Todos os Formatos &amp; Assinar PDF (Grátis)</strong><br />PDF, EPUB, Word, Excel, XML/NF-e e assinatura local
    </td>
  </tr>
</table>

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
3. Pronto! O Folio passa a funcionar como aplicativo offline na sua tela inicial e aparece no menu **Compartilhar** do celular para abrir arquivos `.pdf`, `.epub`, `.xml`, `.docx`, `.xlsx`, `.xls` e `.csv` direto do WhatsApp, e-mail ou gerenciador de arquivos.

### iPhone / iPad (Safari)
1. Abra a **URL da Vercel** no **Safari**.
2. Toque no ícone de **Compartilhar** (`□↑`) → **Adicionar à Tela de Início**.

### Computador — Windows / macOS / Linux (Chrome ou Edge)
1. Abra a **URL da Vercel** no **Chrome** ou **Edge**.
2. Clique em **Instalar App** no cabeçalho (ou no ícone de instalação dentro da barra de endereços).
3. Nos sistemas compatíveis, você também pode clicar com o botão direito em qualquer `.pdf`, `.epub`, `.xml`, `.docx`, `.xlsx`, `.xls` ou `.csv` → **Abrir com → Folio** (podendo definir como leitor padrão).

---

## Como Usar a IA e a Voz Neural do Gemini (Google Gemini)

O Folio traz um assistente integrado para explicar trechos, simplificar textos, resumir capítulos e conversar por texto ou microfone sobre o livro, além da narração **Gemini Neural**. Tudo usa **uma única chave gratuita do Google Gemini**, criada com a sua própria conta Google:

1. Abra o **[Google AI Studio → API keys](https://aistudio.google.com/apikey)** e entre com a sua conta Google.
2. Se o Google AI Studio já tiver criado uma chave padrão para a sua conta, copie-a; senão, clique em **Criar chave de API** e siga o assistente (não precisa de cartão).
3. No **Folio**, abra **Papel / Fonte (`Aa`)** (ou o painel **Explicar com IA** durante a leitura), cole a chave e clique em **Salvar chave**.
4. Opcional: ative **Usar voz neural do Gemini (TTS)** para narrar com as vozes do Gemini.

A chave fica salva **apenas no IndexedDB do seu aparelho** e é enviada **direto ao Google** (`generativelanguage.googleapis.com`) — não existe servidor do Folio no meio. O chat usa o `gemini-3.8-flash`; a narração usa o `gemini-3.8-flash-lite-tts` (com reserva no `gemini-3.8-flash-tts`).

> *Observação sobre o plano gratuito: o Google define limites diários e pode usar o conteúdo enviado no plano gratuito para melhorar seus produtos. Ative o faturamento no seu projeto Google para limites maiores e mais privacidade.*

---

## Funcionalidades

- **Conforto de Papel de Livro Físico & Estilo Kindle Fosco**
  - **10 temas de papel:** *Papel Pólen*, *E-Ink / Kindle Fosco*, *Sépia Antigo*, *Marfim Editorial*, *Verde Sálvia*, *Kraft*, *Branco Original*, *Noturno Quente*, *Azul Noite* e *OLED Preto*.
  - **8 fontes offline integradas** (*Literata*, *EB Garamond*, *Inter*, *Atkinson Hyperlegible*, *Lora*, *Merriweather*, *Crimson Pro* e *Lexend*) e **Conforto Fino** com presets de 1 toque (*Dia / Sol*, *Noite*, *Estudo*), **Margens Laterais** (*Estreita / Normal / Larga*), **Alinhamento** (*Justificado / Esquerda*), **Espaço entre Parágrafos**, **Espaçamento entre Linhas**, **Calor**, **Brilho**, **Contraste da Tinta**, **Véu Anti-reflexo** e **Textura de Fibra**.
  - **Abertura instantânea (Cache-First):** carrega direto do cache local com cor de papel inline desde o primeiro quadro (sem tela preta no celular) e atualiza em segundo plano.
  - **Paginação realista estilo livro:** cálculo automático para caber na tela (`BookPaginator`), animação de virada de página e navegação por toque nas laterais (30% esquerda/direita), deslize ou setas do teclado.
- **Suporte Multi-Formato (5 Formatos)**
  - **PDF (`.pdf`)** — modo livro com texto ajustável ou páginas originais, **zoom completo no desktop** (`− / % / +`, `Ctrl+scroll`, rolagem em 4 direções e arrastar), sumário, miniaturas e busca textual.
  - **EPUB (`.epub`, sem DRM)** — extrai capa, título, autor, sumário de capítulos e texto fluido via `jszip` sob demanda.
  - **XML e Notas Fiscais (`.xml`)** — visualizador dedicado para **NF-e / NFC-e** com resumo, emitente/destinatário, itens, árvore XML e código formatado.
  - **Word (`.docx`)** — conversão limpa em capítulos estilo livro via `mammoth`.
  - **Excel e CSV (`.xlsx`, `.xls`, `.csv`)** — abas por planilha, filtro e visualização confortável via parser leve sem dependências externas (`JSZip` + `DOMParser` para `.xlsx` e CSV RFC-4180 com detecção automática de `,` / `;`).
- **Marca-texto (4 Cores), Notas Pessoais & Exportar Resumo (`.md`)**
  - Barra flutuante ao selecionar texto com **Amarelo**, **Verde**, **Rosa**, **Azul**, **Nota**, **Dicionário** e **Explicar**.
  - **Modo Marca-texto** dedicado (4 cores de tinta de papel: **Amarelo, Verde, Rosa e Azul**) com destaque em 1 toque na frase, arrastar para grifar, camada visual alinhada tanto no Texto Fluido quanto no **PDF Original**, menu rápido para trocar cor/nota/IA/apagar, aba dedicada **Grifos** na barra lateral, sincronização automática no Google Drive com tombstones de exclusão (grifos apagados não voltam em outros aparelhos) e exportação em **Markdown (`.md`)**.
- **Assinar e Preencher PDF (`pdf-lib`)**
  - **Bloco de assinatura reutilizável** (dedo ou mouse, tinta preta ou azul) salvo localmente no IndexedDB.
  - Insira, arraste e redimensione **Assinatura**, **+ Texto** e **+ Data** em qualquer página do PDF, salvando via **Salvar PDF como...** ou **Salvar no Folio**.
- **Salvar como (`Ctrl+S`) & Recorte de Página (Crop)**
  - **Salvar como** funciona em todos os formatos usando a janela nativa do sistema no PC (`showSaveFilePicker`) e o seletor nativo de pasta do Android (`ACTION_CREATE_DOCUMENT`) no APK.
  - **Recortar página (Crop):** selecione qualquer região do PDF e copie ou salve como PNG ou PDF recortado.
- **Pastas / Coleções na Biblioteca (Subpastas Reais no Drive)**
  - Organize livros, estudos e documentos em pastas que viram **subpastas reais dentro de `Folio/`** no seu Google Drive e sincronizam entre PC e celular.
  - Cada card de livro traz um **seletor global de pastas** (com opção `+ Pasta...` para criar nova pasta visível imediatamente em todos os livros) e a **busca da biblioteca também encontra livros pelo nome da pasta**.
- **Estatísticas de Leitura (`📊 Estatísticas`)**
  - Aba dedicada na biblioteca mostrando quantos livros estão **Lidos**, **Iniciados** e **Não lidos**, tempo total de leitura, média diária e gráfico dos últimos 7 dias, sequência de dias lidos, total de grifos e lista rápida **Em andamento**.
- **Dicionário Multilíngue (`Dicionário`)**
  - Consulta em 1 toque pela barra de seleção de texto (ou busca manual) com suporte a **Auto, PT, EN, ES, FR, DE e IT**, definições reais em português (*Dicionário Aberto*), definições em inglês com áudio de pronúncia, redução simples de plural, sinônimos clicáveis, **cache offline de até 200 palavras** e fallback opcional com Gemini IA.
- **Narração em Áudio Neural Offline (Piper Web Worker) + Edge Neural + Gemini TTS + Timer de Dormir**
  - **17 vozes neurais offline seguras para uso comercial** armazenadas no aparelho via OPFS (PT-BR: *Helena, Faber, Cadu, Jeff*; PT-PT: *Tugão*; EN-US: *Kristin, Joe, Bryce*; EN-GB: *Alba, Cori*; ES-MX: *Claude, Ald*; ES-ES: *Davefx*; DE-DE: *Thorsten*; FR-FR: *Siwis*; IT-IT: *Paola, Riccardo*) rodando em um **Web Worker dedicado** (`src/piperWorker.ts`) com cache de sessão única e cadência calibrada (`length_scale * 1.18`), sem travar a tela e com pausa/parada imediata.
  - **Vozes online opcionais Edge Neural** (`/api/tts` — 10 vozes multilíngues em caráter de melhor esforço), além do **Google Gemini 3.8 Flash TTS** com a sua chave gratuita do Google AI Studio.
  - **Interrupção por voz para perguntar à IA:** pause a narração no meio da leitura, faça uma pergunta pelo microfone, ouça a resposta e retome o livro.
  - **Modo Bilíngue** (texto em inglês com áudio em português, ou vice-versa).
  - **Filtro inteligente de fala** ignora símbolos decorativos, asteriscos, traços soltos, marcadores e pontilhados repetidos, mantendo `@` (e-mails), `©` (copyright), palavras com hífen, números e datas — tanto na narração do livro quanto no assistente de estudo.
  - **Media Session API** na tela de bloqueio com capa, título, página e comandos do fone Bluetooth (*Play/Pause, Próxima/Anterior*), transição contínua entre páginas.
  - **Timer de dormir** (`10m`, `15m`, `30m`, `45m`) com redução suave de volume nos últimos 4 segundos e parada imediata ao fechar o app ou trocar de livro.
- **Folio Grátis vs. Folio Pro (Pagamento Único Vitalício)**
  - **Grátis para sempre:** leitura ilimitada offline (PDF, EPUB, Word, Excel, NF-e), 10 temas de papel, 8 fontes offline, controles de Conforto Fino, zoom, marca-texto com 4 cores, notas, pastas, estatísticas de leitura, dicionário multilíngue e sincronização com o Google Drive.
  - **Folio Pro (`folio_pro_lifetime` via Google Play Digital Goods API):** desbloqueia vozes neurais offline, modo bilíngue, assistente de estudo com IA (com a própria chave gratuita do Google Gemini e guia passo a passo), microfone, histórico por livro e links de compartilhamento no Google Drive.
- **Assistente IA (Google Gemini) + "Relembrar onde parei" + Histórico por Livro**
  - Modos **Explicar**, **Simplificar**, **Resumir**, **Relembrar** (estilo NotebookLM com as últimas páginas lidas), **histórico de conversa salvo por livro** no IndexedDB e **microfone**.
  - Cada usuário salva a própria chave do Google AI Studio (Gemini) localmente no IndexedDB; as requisições vão direto do aparelho para o Google.
- **Cards Compactos em Fonte & Papel + Carregamento Sob Demanda**
  - As ações dentro de **Fonte & Papel** aparecem em grade de cards com ícones (4 por linha no PC, 3 por linha no celular).
  - Módulos pesados (`Word`, `Excel`, `XML`, `EPUB`, `Crop`, `Assinar PDF` e `pdfBuilder`) são carregados sob demanda para abertura instantânea no celular.
- **Tradução Local EN → PT-BR (Sem Chave de API) & Links Compartilháveis**
  - Traduza livros **PDF**, **EPUB** ou **Word** direto no navegador usando a API local do Chrome com fallback automático, e compartilhe livros com 1 clique pelo Google Drive.
- **Sincronização Automática Permanente com o Google Drive (estilo Whispersync)**
  - Rota opcional `/api/drive-auth` com **refresh token criptografado em AES-256-GCM**: conecte 1 única vez no PC e no celular e mantenha **livros, página onde parou, exclusões, pastas e grifos** sempre sincronizados nos dois sentidos, sem popup toda hora.
- **Bilíngue (`pt-BR` / `en`):** alterne o idioma dentro das configurações **Papel / Fonte**.

---

## Sincronização Opcional com o Google Drive

Cada usuário conecta a própria conta Google para salvar livros, pastas e grifos na sua pasta privada `Folio/` no Drive (15 GB gratuitos por conta):

1. Acesse o [Google Cloud Console](https://console.cloud.google.com/) e crie ou selecione um projeto.
2. Em **APIs e Serviços → Biblioteca**, ative a **Google Drive API**.
3. Configure a **Tela de permissão OAuth** como **Externo**, adicione o escopo `https://www.googleapis.com/auth/drive.file` e publique o app (ou cadastre usuários de teste).
4. Em **Credenciais → + Criar credenciais → ID do cliente OAuth** (**Aplicativo da Web**), adicione suas URLs em **Origens JavaScript autorizadas** (ex.: `https://seu-folio.vercel.app` e `http://localhost:5173`). Deixe **URIs de redirecionamento** em branco.
5. Salve o **Client ID** como `VITE_GOOGLE_CLIENT_ID` nas **Environment Variables** da Vercel (ou cole dentro do botão **Drive** no próprio aplicativo).
6. *(Recomendado para login permanente sem re-conectar a cada 1h)* Salve também o **Client Secret** como `GOOGLE_CLIENT_SECRET` (criptografado, *Production*) na Vercel. O Folio passa a usar `/api/drive-auth` com refresh tokens selados em AES-256-GCM; se não for definido, funciona normalmente no modo apenas navegador.

---

## APK Nativo Android & AAB para Google Play (Leitor Padrão de PDF)

No Android, o PWA cobre quase tudo, mas o wrapper nativo opcional em `android/` (`targetSdk 36`) permite que o **Folio** apareça diretamente na lista **"Abrir com / Sempre"** do sistema para `.pdf`, `.epub`, `.xml`, `.docx`, `.xlsx`, `.xls` e `.csv`:

- **`MainActivity`** abre a biblioteca principal via Chrome **Trusted Web Activity (TWA)** em tela cheia (mantendo login do Google Drive, Media Session, Google Play Billing e atualizações automáticas da Vercel).
- **`QuickReaderActivity`** abre qualquer arquivo tocado ou compartilhado direto em uma **segunda tela dedicada**, lendo o arquivo em blocos (`FolioNativeReader`) e usando o seletor nativo **Salvar como** do Android (`ACTION_CREATE_DOCUMENT`).
- **Política de Privacidade:** página bilíngue pronta para a Play Store em `/privacy.html` (`public/privacy.html`).

Para compilar o seu próprio APK assinado **e** o pacote `.aab` da Google Play pelo GitHub Actions, execute o workflow **Build Android APK & Play Store AAB** (`.github/workflows/build-android-apk.yml`) configurando os Secrets:
- `FOLIO_APP_HOST` *(seu domínio da Vercel sem `https://`)*
- `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`

---

## Desenvolvimento Local (Opcional)

```bash
# Iniciar servidor de desenvolvimento (http://localhost:5173, acessível na rede local com --host)
npm run dev

# Checagem de tipos TypeScript
npm run typecheck

# Testes unitários (Vitest)
npm test

# Build de produção + geração do Service Worker offline (dist/sw.js)
npm run build

# Visualizar build de produção localmente (http://localhost:4173)
npm run preview
```

---

## Estrutura do Projeto

```text
folio/
├── .github/workflows/
│   └── build-android-apk.yml    # Build automático do APK assinado no GitHub Actions
├── android/                     # Wrapper nativo opcional (TWA + QuickReaderActivity)
├── functions/api/               # Funções Cloudflare Pages (drive-auth, owner-session, share, tts)
├── server/                      # Handlers compartilhados em Web Standards (AES-256-GCM, Edge TTS, segurança)
├── api/
│   ├── drive-auth.ts            # Troca/renovação permanente de refresh token (AES-256-GCM)
│   ├── explain.ts               # Função serverless de sessão do dono (o chat com IA roda no aparelho via Gemini)
│   ├── share.ts                 # Proxy para links compartilhados do Google Drive
│   └── tts.ts                   # Rota opcional de vozes online Edge Neural
├── docs/
│   └── banner.png               # Banner principal do repositório
├── public/
│   ├── .well-known/
│   │   └── assetlinks.json      # Verificação Digital Asset Links do Android
│   ├── _headers                 # CSP e cabeçalhos de segurança na Cloudflare Pages
│   ├── icon.svg                 # Ícone vetorial
│   ├── icon-192.png             # Ícone PWA (192x192)
│   ├── icon-512.png             # Ícone PWA (512x512)
│   ├── manifest.webmanifest     # Manifesto PWA + file_handlers + share_target
│   ├── privacy.html             # Política de Privacidade bilíngue (Google Play)
│   ├── sobre.html               # Landing page bilíngue, planos e créditos/licenças
│   ├── terms.html               # Termos de Uso bilíngues
│   └── sw.js                    # Stub de Service Worker em dev (produção gerada pelo Vite)
├── src/
│   ├── __tests__/
│   │   └── core.test.ts         # Testes unitários Vitest (chave Gemini, filtro TTS, CSV, dict, stats)
│   ├── docEngines/
│   │   ├── epubEngine.ts        # Leitor .epub sob demanda (jszip) com capa e sumário
│   │   ├── excelEngine.ts       # Leitor multi-abas .xlsx / .csv via JSZip + DOMParser
│   │   ├── wordEngine.ts        # Conversor .docx via mammoth -> ReflowBlock[]
│   │   └── xmlEngine.ts         # Leitor XML + inspetor fiscal NF-e / NFC-e
│   ├── styles/
│   │   └── main.css             # Temas, grifos, assinatura PDF, pastas e UI responsiva
│   ├── ui/
│   │   ├── appearance.ts        # Tema de papel, fonte, calor, brilho e contraste
│   │   ├── bookPaginator.ts     # Paginação proporcional ao tamanho da tela
│   │   ├── cropper.ts           # Ferramenta de recorte (Crop) de páginas PDF
│   │   ├── pdfSigner.ts         # Estúdio de assinatura e preenchimento de PDF (pdf-lib)
│   │   ├── reader.ts            # Virada de página, zoom, toque lateral e grifos inline
│   │   ├── search.ts            # Busca textual em PDF
│   │   └── sidebar.ts           # Sumário, miniaturas, marcadores e grifos (.md)
│   ├── aiExplain.ts             # Cliente da IA/recap + auxiliar de sessão do dono
│   ├── dictionary.ts            # Dicionário multilíngue (Dicionário Aberto, Free Dict, Gemini fallback, cache)
│   ├── driveSync.ts             # Auto-sync Google Drive v3 (subpastas + metadados + tombstones)
│   ├── geminiApi.ts             # Cliente direto Google Gemini no aparelho (chat + TTS 3.8 Flash)
│   ├── i18n.ts                  # Dicionários Português (pt-BR) e Inglês (en)
│   ├── localNeuralTts.ts        # Catálogo Piper OPFS e fila do Web Worker (17 vozes comerciais seguras)
│   ├── piperUtils.ts            # Helpers puros Piper (cadência length_scale, WAV, mapa IPA)
│   ├── piperWorker.ts           # Web Worker dedicado para síntese ONNX sem travar a tela
│   ├── main.ts                  # Biblioteca, pastas, stats, dicionário, Salvar como e ponte Android
│   ├── pdfBuilder.ts            # Construtor de PDF traduzido multi-página
│   ├── pdfEngine.ts             # Wrapper pdf.js + extração de texto e capas
│   ├── proAccess.ts             # Controle Folio Grátis vs. Pro e Google Play Billing
│   ├── readingStats.ts          # Telemetria local de tempo, páginas, sequência e gráfico 7 dias
│   ├── samplePdf.ts             # Auxiliar de PDF de exemplo
│   ├── storage.ts               # IndexedDB (folio-reader-db), pastas, grifos e tombstones
│   ├── themes.ts                # 10 temas de papel e 8 fontes offline
│   ├── translator.ts            # Tradução local EN -> PT-BR sem chave de API
│   ├── translatorWorker.ts      # Web Worker auxiliar de tradução local
│   ├── ttsReader.ts             # Narração neural + Media Session API + Timer de dormir
│   ├── types.ts                 # Tipos compartilhados em TypeScript
│   ├── vite-env.d.ts            # Tipagens Vite
│   └── voiceInput.ts            # Ditado contínuo por voz para perguntas à IA
├── .env.example                 # Modelo opcional de variáveis de ambiente
├── .gitignore
├── index.html                   # Interface + tema inline no primeiro quadro + ponte Android
├── LICENSE                      # Licença MIT
├── package.json
├── README.md                    # Documentação em Inglês
├── README.pt-BR.md              # Documentação em Português (BR)
├── tsconfig.json
├── vercel.json                  # Cabeçalhos de segurança HTTP, cache PWA e rotas SPA na Vercel
└── vite.config.ts               # Configuração Vite + geração do SW Cache-First
```

---

## Privacidade

- Todos os documentos ficam **armazenados localmente no IndexedDB** (`folio-reader-db`).
- Quando o Google Drive é conectado, os arquivos trafegam **diretamente entre o navegador e a conta Google do próprio usuário**.
- A chave do Google Gemini fica salva apenas no IndexedDB do aparelho e só é enviada ao Google quando você solicita explicação por IA ou voz neural do Gemini.

## Licença

O Folio Paper é distribuído sob a **[Licença MIT](./LICENSE)** — Copyright © 2026 Ricardo Soares.

Para as licenças dos modelos de voz, atribuições obrigatórias **CC BY 4.0** (*Alba*, *Cori* / NVIDIA Hi-Fi TTS, *Siwis*), **Apache 2.0** (*Claude*), **MIT** (*Helena*) e o aviso **GNU GPLv3** referente ao `eSpeak NG` (embutido no `@diffusionstudio/piper-wasm`), consulte **[THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md)** (também publicado em [foliopaper.app/sobre#licencas](https://foliopaper.app/sobre#licencas)).
