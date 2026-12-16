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

Todos os arquivos enviados ficam arquivados no aparelho do usuário dentro do **IndexedDB** (`folio-reader-db`) com geração automática de capas, funcionam **100% offline**, salvam exatamente a página onde você parou e contam com sincronização opcional para o **Google Drive** individual de cada usuário (pasta privada `Folio` usando o escopo `drive.file`).

---

## Funcionalidades

- **Conforto de Papel de Livro Físico**
  - **6 temas de papel:** *Papel Pólen*, *Marfim Editorial*, *Sépia Antigo*, *Verde Conforto*, *Noturno Quente* e *Branco Original*.
  - Ajustes finos de **Calor do Papel**, **Brilho**, **Contraste da Tinta** e **Textura de Fibra**.
  - **Paginação realista estilo livro:** cálculo automático para caber na tela (`BookPaginator`) sem rolagem vertical no modo livro, animação de virada de página e navegação intuitiva tocando nas laterais esquerda/direita da tela, deslizando o dedo ou usando as setas do teclado.
- **Tipografia & Área de Leitura Limpa**
  - **4 fontes embarcadas para uso offline:** `Literata`, `EB Garamond`, `Inter` e `Atkinson Hyperlegible`.
  - Header fixo durante a leitura com **← Biblioteca**, indicador clicável de **Página (`1 / X`)**, botões rápidos **`A-` / `A+`**, marcador **Onde parei** e painel **Papel / Fonte**.
  - Parte inferior da tela 100% livre para o texto, sem barras ou marcas d'água atrapalhando a leitura.
- **Suporte Multi-Formato**
  - **PDF (`.pdf`)** — modo livro com texto fluido ajustável ou modo PDF original, com sumário, miniaturas e busca no desktop.
  - **XML e Notas Fiscais Brasileiras (`.xml`)** — visualizador dedicado para **NF-e / NFC-e** com resumo fiscal, emitente/destinatário, tabela de itens, árvore XML e código formatado.
  - **Word (`.docx`)** — conversão limpa para leitura paginada em papel de livro via `mammoth`.
  - **Excel e CSV (`.xlsx`, `.xls`, `.csv`)** — abas por planilha, filtro e visualização confortável via SheetJS (`xlsx`).
- **Armazenamento Offline, Integração com o Sistema & Nuvem**
  - **Biblioteca local permanente:** salva tudo no IndexedDB do aparelho sem depender de servidor.
  - **PWA Instalável:** Service Worker com precache automático (`Network-First` na navegação + fallback offline), **`file_handlers`** no PC (*Abrir com → Folio*) e **`share_target`** no Android.
  - **Google Drive Opcional Multi-Usuário:** cada pessoa conecta a própria conta Google; seus arquivos e o progresso de página sincronizam em uma pasta privada `Folio` no Drive dela (15 GB gratuitos por conta).
- **Tradução Local de Livros EN → PT-BR (Sem Chave de API):**
  - Abra qualquer livro **PDF** (com texto selecionável) ou **Word (`.docx`)** → toque em **Papel** (`Aa`) → **Traduzir livro para PT-BR**.
  - Utiliza a API nativa `Translator` embutida no Google Chrome (baixando o pacote de idioma localmente) com fallback automático para modelo local direto no navegador, salvando uma cópia `(PT-BR).pdf` pronta para leitura offline no IndexedDB.
- **Bilíngue (`pt-BR` / `en`):** alterne o idioma dentro das configurações **Papel / Fonte & Papel**.

---

## Como Instalar no Celular e no PC (Uso Direto)

Após publicar a sua própria instância (por exemplo na Vercel) ou rodar `npm run preview`, você pode instalar o Folio como aplicativo offline:

### Android (Chrome)
1. Acesse a URL onde você publicou o Folio (ex.: `https://seu-app.vercel.app`) no Chrome.
2. Toque em **Folio ▾** no canto superior esquerdo → **Instalar App** (ou menu **⋮ → Instalar aplicativo**).
3. Depois de instalado, ele funciona offline e aparece no menu **Compartilhar** do Android para abrir `.pdf`, `.xml`, `.docx`, `.xlsx`, `.xls` ou `.csv` direto do WhatsApp, e-mail ou gerenciador de arquivos.

### iPhone / iPad (Safari)
1. Acesse a URL onde você publicou o Folio no Safari.
2. Toque em **Compartilhar** (`□↑`) → **Adicionar à Tela de Início**.

### Computador — Windows / macOS / Linux (Chrome ou Edge)
1. Acesse a URL onde você publicou o Folio pelo Chrome ou Edge.
2. Clique em **Instalar App** no cabeçalho (ou no ícone de instalação na barra de endereços).
3. Em sistemas compatíveis, clique com o botão direito em qualquer `.pdf`, `.xml`, `.docx`, `.xlsx`, `.xls` ou `.csv` → **Abrir com → Folio** (podendo marcar como padrão).

---

## Instalação Local & Desenvolvimento (Passo a Passo)

### 1. Pré-requisitos
- **Node.js** `18+` (recomendado `20+` ou `22+`) e **npm** `9+`
- **Git**

Verifique no terminal:

```bash
node -v
npm -v
```

### 2. Clonar o Repositório

```bash
git clone https://github.com/ricardosoli777/folio.git
cd folio
```

### 3. Instalar Dependências

```bash
npm install
```

### 4. Configurar Variáveis de Ambiente (Opcional)

Se você quiser usar apenas o armazenamento local offline (IndexedDB), **não é necessário criar arquivo `.env`**.

Para ativar o Client ID padrão do **Google Drive** localmente, copie `.env.example` para `.env.local`:

```bash
cp .env.example .env.local
```

No Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Preencha com o seu Client ID público OAuth do Google Cloud:

```env
VITE_GOOGLE_CLIENT_ID=seu-client-id.apps.googleusercontent.com
```

> Mesmo sem `VITE_GOOGLE_CLIENT_ID`, qualquer usuário pode informar um Client ID diretamente dentro do modal **Drive** do app.

### 5. Rodar o Servidor de Desenvolvimento

```bash
npm run dev
```

O Vite inicia com `--host` habilitado (`http://localhost:5173`), permitindo testar no PC e também acessar pelo navegador do celular conectado na mesma rede Wi-Fi.

### 6. Verificação de Tipos, Build e Preview Local

```bash
# Verificar tipos TypeScript
npm run typecheck

# Gerar build de produção + Service Worker offline (dist/sw.js)
npm run build

# Visualizar o build de produção localmente (porta padrão 4173)
npm run preview
```

> **Observação:** o Service Worker offline (`dist/sw.js`) é gerado e registrado apenas no build de produção (`npm run build` / `npm run preview`).

---

## Configurar Sincronização com Google Drive (Opcional)

O Folio utiliza Google Identity Services (`initTokenClient`) diretamente no navegador com o escopo restrito **`https://www.googleapis.com/auth/drive.file`**. Como o fluxo roda no front-end com token temporário do usuário, **nenhum `client_secret` é necessário nem incluído no código**.

1. Acesse o [Google Cloud Console](https://console.cloud.google.com/) e selecione ou crie um projeto.
2. Em **APIs e serviços → Biblioteca**, ative a **Google Drive API**.
3. Em **Google Auth Platform → Público-alvo** (*Tela de permissão OAuth*):
   - Escolha tipo de usuário **Externo**.
   - Adicione o escopo `https://www.googleapis.com/auth/drive.file`.
   - Em modo *Teste*, cadastre os e-mails autorizados em *Usuários de teste*, ou clique em **Publicar aplicativo** para liberar para qualquer conta Google.
4. Em **APIs e serviços → Credenciais → + Criar credenciais → ID do cliente OAuth**:
   - Tipo de aplicativo: **Aplicativo da Web**
   - Em **Origens JavaScript autorizadas**, adicione as URLs onde o app roda, por exemplo:
     - `http://localhost:5173`
     - `http://localhost:4173`
     - `https://seu-app.vercel.app`
   - Deixe **URIs de redirecionamento autorizados** vazio.
5. Copie o **ID do cliente** (`...apps.googleusercontent.com`) e configure em `VITE_GOOGLE_CLIENT_ID` no `.env.local` ou nas variáveis de ambiente da Vercel.

---

## Deploy na Vercel

O projeto já inclui o arquivo [`vercel.json`](./vercel.json) configurado com headers `no-cache` para `/`, `/index.html` e `/sw.js`, cache imutável para `/assets/*` e rewrites de SPA.

### Opção A — Via Vercel CLI

```bash
npm i -g vercel
vercel login
vercel link

# Opcional: definir Client ID do Google Drive para Produção
vercel env add VITE_GOOGLE_CLIENT_ID production

# Publicar em produção
vercel --prod
```

### Opção B — Via Integração GitHub

1. Acesse [vercel.com/new](https://vercel.com/new) e importe `https://github.com/ricardosoli777/folio`.
2. O preset **Vite** é detectado automaticamente (`npm run build` → `dist`).
3. *(Opcional)* Adicione `VITE_GOOGLE_CLIENT_ID` em **Environment Variables**.
4. Clique em **Deploy**.

---

## Estrutura do Projeto

```text
folio/
├── docs/
│   └── banner.png               # Banner principal do repositório
├── public/
│   ├── icon.svg                 # Ícone vetorial do app
│   ├── icon-192.png             # Ícone PWA (192x192)
│   ├── icon-512.png             # Ícone PWA (512x512)
│   ├── manifest.webmanifest     # Manifesto PWA + file_handlers + share_target
│   └── sw.js                    # Stub de dev (sw.js de produção é gerado pelo Vite)
├── src/
│   ├── docEngines/
│   │   ├── excelEngine.ts       # Leitor de planilhas .xlsx / .xls / .csv
│   │   ├── wordEngine.ts        # Parser .docx via mammoth -> ReflowBlock[]
│   │   └── xmlEngine.ts         # Leitor XML + painel dedicado para NF-e / NFC-e
│   ├── styles/
│   │   └── main.css             # Temas de papel, leitor em livro e layout responsivo
│   ├── ui/
│   │   ├── appearance.ts        # Controles de papel, fonte, brilho, calor e contraste
│   │   ├── bookPaginator.ts     # Paginador determinístico ajustado à tela
│   │   ├── reader.ts            # Virada de folha, toque lateral, swipe, PDF e reflow
│   │   ├── search.ts            # Busca de texto em PDF
│   │   └── sidebar.ts           # Barra lateral de sumário, páginas e marcadores
│   ├── driveSync.ts             # Sincronização opcional via Google Drive API v3
│   ├── i18n.ts                  # Traduções Português (pt-BR) e Inglês (en)
│   ├── main.ts                  # Orquestração da biblioteca, leitura e PWA
│   ├── pdfBuilder.ts            # Gerador de PDF WinAnsi multipágina para livros traduzidos
│   ├── pdfEngine.ts             # Wrapper pdf.js, extração de texto e capas
│   ├── samplePdf.ts             # Gerador de PDF de exemplo
│   ├── storage.ts               # IndexedDB (folio-reader-db) e progresso de leitura
│   ├── themes.ts                # Definição dos 6 temas de papel e 4 fontes
│   ├── translator.ts            # Tradutor local sem API (Chrome Translator + fallback)
│   ├── types.ts                 # Tipos TypeScript compartilhados
│   └── vite-env.d.ts            # Tipagens do Vite
├── .env.example                 # Modelo de variável VITE_GOOGLE_CLIENT_ID
├── .gitignore
├── index.html                   # Estrutura HTML principal do app
├── LICENSE                      # Licença MIT
├── package.json
├── README.md                    # Documentação em Inglês
├── README.pt-BR.md              # Documentação em Português (Brasil)
├── tsconfig.json
├── vercel.json                  # Configuração de deploy e cache PWA na Vercel
└── vite.config.ts               # Configuração Vite + plugin de precache SW Network-First
```

---

## Privacidade

- Todos os documentos ficam **salvos localmente no IndexedDB do seu navegador** (`folio-reader-db`).
- O Folio **não possui servidor próprio** coletando arquivos, histórico ou telemetria.
- Ao conectar o Google Drive, o envio acontece **diretamente entre o seu navegador e a sua própria conta Google**, dentro de uma pasta isolada chamada `Folio`.

## Licença

Distribuído sob a licença [MIT](./LICENSE).
