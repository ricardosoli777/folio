<div align="center">
  <img src="./docs/banner.png" alt="Folio — Book-Paper Offline Document Reader" width="100%" />

  <br />
  <br />

  <h1>Folio</h1>
  <p>
    <strong>Distraction-free, offline-first multi-format document reader styled like physical book paper for desktop and mobile.</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Offline%20PWA-IndexedDB%20%2B%20SW-366B46?style=for-the-badge" alt="Offline PWA" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-6.2-646CFF?style=for-the-badge" alt="Vite" />
    <a href="./LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-6E5D4B?style=for-the-badge" alt="MIT License" />
    </a>
  </p>

  <p>
    <strong>English</strong> · <a href="./README.pt-BR.md">Português (Brasil)</a>
  </p>
</div>

---

## Overview

**Folio** is an installable Progressive Web App (PWA) designed to read documents with the eye comfort of real book paper across any screen size—from desktop monitors to smartphones.

Every imported file is archived locally on your device inside **IndexedDB** (`folio-reader-db`) with generated covers, works **100% offline**, saves exact reading progress, and optionally syncs to each user's own **Google Drive** (inside a private `Folio` folder).

---

## Step-by-Step Installation Guide (Your Own Folio on Vercel)

Follow these steps to publish your own private copy of Folio on Vercel and install it as an app on your PC and phone.

### What You Need Before Starting

1. **Access to this GitHub repository:** [`https://github.com/ricardosoli777/folio`](https://github.com/ricardosoli777/folio)
2. **A free Vercel account:** sign up at [vercel.com/signup](https://vercel.com/signup)
3. **One of these tools on your computer:**
   - **Antigravity**, **Claude Code**, or **Codex** *(recommended — open the project folder in a new terminal/session and let the AI walk you through every step)*
   - Or **PowerShell** / Terminal *(with Node.js 18+ and Git installed)*

---

### Step 1 — Download or Clone the Project from GitHub

Choose one of the two ways below to get the files onto your computer:

- **Option 1 (Using Git in PowerShell / Terminal):**
  ```bash
  git clone https://github.com/ricardosoli777/folio.git
  cd folio
  ```
- **Option 2 (Without Git):**
  1. Open [`https://github.com/ricardosoli777/folio`](https://github.com/ricardosoli777/folio).
  2. Click the green **`<> Code`** button → **Download ZIP**.
  3. Extract the ZIP into a folder on your computer (for example, `Documents\folio`).

---

### Step 2 — Create Your Free Vercel Account

1. Go to [vercel.com/signup](https://vercel.com/signup).
2. Sign up using GitHub, Google, or email (the free **Hobby** plan is enough).

---

### Step 3 — Deploy Folio to Your Vercel Account

#### Option A — Guided Setup with AI (Antigravity, Claude Code, or Codex) *(Recommended)*

If you don't want to memorize commands, let an AI coding assistant deploy Folio to your Vercel account and guide you interactively:

1. Open the extracted **`folio`** folder inside **Antigravity**, **Claude Code**, or **Codex** (in a **new terminal / session**).
2. Copy and send this prompt to the AI:
   > **"Help me deploy this Folio project to my Vercel account step by step. Check my Node.js and Vercel CLI setup, install the dependencies, guide me through logging into my Vercel account, and publish Folio to production so I get my live URL."**
3. Follow the instructions shown by the AI—it will run the setup checks, ask you to confirm login in your browser for Vercel, deploy the project, and hand back your finished **Vercel URL** (for example, `https://your-folio.vercel.app`).

#### Option B — Manual Deploy via PowerShell / Terminal

If you prefer running the commands yourself in **PowerShell** (or Terminal) inside the `folio` folder:

```bash
# 1. Install project dependencies
npm install

# 2. Log in to your Vercel account (opens your browser to authorize)
npx vercel login

# 3. Link and deploy Folio to production on your Vercel account
npx vercel --prod
```

At the end of `npx vercel --prod`, Vercel outputs your live **Production URL** (for example, `https://your-folio.vercel.app`).

#### Option C — One-Click Import on the Vercel Website (No Terminal)

1. Click **Fork** at the top right of [`https://github.com/ricardosoli777/folio`](https://github.com/ricardosoli777/folio) to copy it to your GitHub account.
2. Open [vercel.com/new](https://vercel.com/new), select your forked `folio` repository, and click **Deploy**.
3. Wait a few seconds until Vercel displays your live **URL**.

---

## After Installation: Download & Use Folio as a PWA App

Once Vercel finishes deploying, it gives you your own **URL** (e.g., `https://your-folio.vercel.app`). Open that URL in your browser on desktop or mobile to install Folio as a standalone offline app:

### Android (Chrome / Edge)
1. Open your Vercel **URL** in **Chrome** (or Edge).
2. Tap **Folio ▾** in the top-left header → **Install App** *(or tap browser menu **⋮ → Install app / Add to Home screen**)*.
3. Folio installs as a real app on your home screen, works offline, and appears in Android's **Share** sheet for `.pdf`, `.xml`, `.docx`, `.xlsx`, `.xls`, and `.csv` files.

### iPhone / iPad (Safari)
1. Open your Vercel **URL** in **Safari**.
2. Tap the **Share** button (`□↑`) → **Add to Home Screen**.

### Windows / macOS / Linux (Chrome or Edge)
1. Open your Vercel **URL** in **Chrome** or **Edge**.
2. Click **Install App** in the top menu (or the install icon in the browser address bar).
3. On supported desktop systems, you can right-click any `.pdf`, `.xml`, `.docx`, `.xlsx`, `.xls`, or `.csv` file → **Open with → Folio** (and optionally set Folio as your default reader).

---

## Using "Explain with AI" (OpenAI API / Chat Playground)

Folio includes an interactive AI Reading Companion (**Explain**, **Simplify**, **Summarize**, follow-up chat, and **Voice Microphone**) plus optional OpenAI Neural voices. To unlock the AI chat with your own account:

1. Create an account on the **OpenAI Platform / Chat Playground**: [platform.openai.com](https://platform.openai.com/).
2. Open **Settings → Billing** (or **Billing → Add payment details**) and add prepaid API credits to your balance.
   > *Important: A ChatGPT Plus subscription does **not** include API credits—OpenAI API billing is separate.*
3. Open **API Keys → + Create new secret key**, create a key (`sk-...`), and copy it.
4. Inside **Folio**, open **Paper / Font (`Aa`)** (or tap the **Explain with AI** sparkles icon while reading), paste your `sk-...` key, and click **Save key**.

Your API key is saved **locally inside your browser's IndexedDB** and is sent only when you ask the AI a question.

> *(Alternative: You can also paste an [OpenRouter](https://openrouter.ai/) API key `sk-or-...` in the same key field if you prefer using OpenRouter models.)*

---

## Features

- **Physical Book-Paper Reading Experience**
  - **6 curated paper themes:** *Pollen Paper*, *Editorial Ivory*, *Antique Sepia*, *Comfort Green*, *Warm Night*, and *Original White*.
  - Fine controls for **Paper Warmth**, **Paper Brightness**, **Ink Contrast**, and subtle **Paper Fiber Texture**.
  - **Realistic Book Pagination:** screen-fitted leaves (`BookPaginator`) with zero vertical scrolling in book mode, realistic paper-curl page turns, and navigation via side taps, swipes, or arrow keys.
- **Built-in Free Neural Read Aloud (Edge TTS) + Screen-Off Playback**
  - Integrated neural voices (`pt-BR` and `en-US`) available out of the box without any API key, plus **Bilingual Audio Mode** (read English text while listening in PT-BR, or vice versa).
  - Supports **Media Session API** lock-screen player with book cover, title, page indicator, Bluetooth headphone controls (*Play/Pause, Next/Previous page*), and continuous playback across page turns.
- **Explain with AI + Voice Microphone & Page Crop**
  - Ask questions by text or voice microphone (`VoiceInputController`) about any page or highlighted excerpt.
  - **PDF Page Crop Tool (`Crop`)**: select any area of a PDF page and copy or save it as PNG or cropped PDF.
- **Multi-Format Document Support**
  - **PDF (`.pdf`)** — screen-fitted reflowable book mode or original page mode, with outline, thumbnails, and full-text search.
  - **XML & Brazilian Invoices (`.xml`)** — specialized **NF-e / NFC-e** viewer with summary cards, itemized tables, collapsible XML tree, and source code view.
  - **Word (`.docx`)** — converted into book-paper chapters via `mammoth`.
  - **Excel & CSV (`.xlsx`, `.xls`, `.csv`)** — multi-sheet tabs, sorting/filtering, and warm paper styling via SheetJS (`xlsx`).
- **Local EN → PT-BR Book Translation (Zero API Key)**
  - Open any selectable **PDF** or **Word (`.docx`)** → **Paper (`Aa`)** → **Translate book to PT-BR** using Chrome's built-in local `Translator` API with automatic fallback, saving a `(PT-BR).pdf` copy to IndexedDB.
- **Bilingual UI:** switch between **English (`en`)** and **Portuguese (`pt-BR`)** inside settings.

---

## Optional Google Drive Sync Setup

Each user can optionally sync books and page progress to their own **Google Drive** (inside a private `Folio` folder, 15 GB free per Google account):

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Open **APIs & Services → Library** and enable **Google Drive API**.
3. Configure **Google Auth Platform / OAuth consent screen** as **External** with scope `https://www.googleapis.com/auth/drive.file` (and publish the app or add test users).
4. Under **Credentials → + Create Credentials → OAuth client ID** (**Web application**), add your URLs under **Authorized JavaScript origins** (e.g., `https://your-folio.vercel.app`, `http://localhost:5173`). Leave **Authorized redirect URIs** empty.
5. Save the generated Client ID as `VITE_GOOGLE_CLIENT_ID` in Vercel **Environment Variables** (or paste it directly inside Folio's **Drive** modal).

---

## Local Development (Optional)

```bash
# Run dev server (accessible on LAN via --host, default http://localhost:5173)
npm run dev

# TypeScript verification
npm run typecheck

# Production build + offline Service Worker generation (dist/sw.js)
npm run build

# Preview production build locally (http://localhost:4173)
npm run preview
```

---

## Project Structure

```text
folio/
├── api/
│   ├── explain.ts               # Serverless AI explanation / chat endpoint (OpenAI & OpenRouter)
│   ├── share.ts                 # Shared Google Drive file proxy endpoint
│   └── tts.ts                   # Serverless Edge TTS & optional OpenAI TTS neural audio endpoint
├── docs/
│   └── banner.png               # Repository hero banner
├── public/
│   ├── icon.svg                 # Vector app icon
│   ├── icon-192.png             # PWA icon (192x192)
│   ├── icon-512.png             # PWA icon (512x512)
│   ├── manifest.webmanifest     # PWA manifest + file_handlers + share_target
│   └── sw.js                    # Dev Service Worker stub (production sw.js generated by Vite)
├── src/
│   ├── docEngines/
│   │   ├── excelEngine.ts       # .xlsx / .xls / .csv multi-sheet reader
│   │   ├── wordEngine.ts        # .docx parser via mammoth -> ReflowBlock[]
│   │   └── xmlEngine.ts         # Generic XML + Brazilian NF-e/NFC-e inspector
│   ├── styles/
│   │   └── main.css             # Paper themes, book layout, responsive mobile UI
│   ├── ui/
│   │   ├── appearance.ts        # Paper theme, font, warmth/brightness/contrast controls
│   │   ├── bookPaginator.ts     # Screen-fitted book pagination engine
│   │   ├── cropper.ts           # PDF page selection & PNG/PDF crop tool
│   │   ├── reader.ts            # Page-turn curl, side taps, swipe, PDF & reflow renderer
│   │   ├── search.ts            # Full-text PDF search
│   │   └── sidebar.ts           # Outline, page thumbnails & bookmarks sidebar
│   ├── aiExplain.ts             # AI explanation client + IndexedDB API key storage
│   ├── driveSync.ts             # Optional Google Drive API v3 OAuth sync
│   ├── i18n.ts                  # English (en) & Brazilian Portuguese (pt-BR) dictionaries
│   ├── main.ts                  # Application shell, library, OS launch & event wiring
│   ├── pdfBuilder.ts            # Multi-page PDF builder for translated books
│   ├── pdfEngine.ts             # pdf.js wrapper + text extraction & cover thumbnails
│   ├── samplePdf.ts             # Offline sample PDF helper
│   ├── storage.ts               # IndexedDB (folio-reader-db) + reading progress storage
│   ├── themes.ts                # 6 book-paper themes & 4 bundled fonts
│   ├── translator.ts            # Local zero-API Chrome Translator + fallback engine
│   ├── translatorWorker.ts      # Web Worker fallback for local translation
│   ├── ttsReader.ts             # Neural TTS playback controller + Media Session API
│   ├── types.ts                 # Shared TypeScript interfaces
│   ├── vite-env.d.ts            # Vite client & env typings
│   └── voiceInput.ts            # Continuous voice dictation controller for AI chat
├── .env.example                 # Template for optional environment variables
├── .gitignore
├── index.html                   # App shell markup
├── LICENSE                      # MIT License
├── package.json
├── README.md                    # English documentation
├── README.pt-BR.md              # Portuguese (BR) documentation
├── tsconfig.json
├── vercel.json                  # Vercel headers, PWA cache rules & SPA rewrites
└── vite.config.ts               # Vite config + custom Network-First precache SW plugin
```

---

## Privacy

- All documents live **locally inside your browser's IndexedDB** (`folio-reader-db`).
- Optional Google Drive sync transfers files **directly between your browser and your own Google account**.
- Your OpenAI / OpenRouter API key is stored locally in your device's IndexedDB and used only when you invoke **Explain with AI** or **OpenAI Neural TTS**.

## License

Licensed under the [MIT License](./LICENSE).
