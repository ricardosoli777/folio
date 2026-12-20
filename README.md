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

**Official Live Site:** [https://foliopaper.app](https://foliopaper.app) · [Features & Pricing](https://foliopaper.app/sobre) · [Licenses & Voice Credits](https://foliopaper.app/sobre#licencas) · [Privacy Policy](https://foliopaper.app/privacy) · [Terms of Use](https://foliopaper.app/terms) · *Made by Ricardo Soares*

---

## App Preview & Premium Features

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-reader-themes.svg" alt="Real Book Paper — 10 Themes & 8 Fonts" width="100%" />
      <br /><strong>Real Book Paper (Free)</strong><br />10 themes, 8 built-in fonts &amp; reflow mode
    </td>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-neural-tts.svg" alt="Offline Neural Voice + Gemini TTS" width="100%" />
      <br /><strong>Neural Voice Narration (Folio Pro)</strong><br />17 offline Piper voices (7 languages, Web Worker) + Edge Neural + Gemini TTS
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-ai-study.svg" alt="AI Study Assistant + Mic" width="100%" />
      <br /><strong>AI Study Assistant + Mic (Folio Pro)</strong><br />On-device Google Gemini with your own free key
    </td>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-dictionary-highlights.svg" alt="Highlights & Multilingual Dictionary" width="100%" />
      <br /><strong>Highlights &amp; Dictionary (Free)</strong><br />4-color highlights &amp; 6-language offline cache
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-stats-folders.svg" alt="Library, Drive Folders & Reading Stats" width="100%" />
      <br /><strong>Library, Drive Folders &amp; Stats (Free)</strong><br />Auto-synced private <code>Folio/</code> folder &amp; reading pace
    </td>
    <td width="50%" align="center">
      <img src="./public/screenshots/screen-pdf-sign-docs.svg" alt="All Formats & Sign PDF" width="100%" />
      <br /><strong>All Formats &amp; Sign PDF (Free)</strong><br />PDF, EPUB, Word, Excel, XML/NF-e &amp; reusable signature
    </td>
  </tr>
</table>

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
3. Folio installs as a real app on your home screen, works offline, and appears in Android's **Share** sheet for `.pdf`, `.epub`, `.xml`, `.docx`, `.xlsx`, `.xls`, and `.csv` files.

### iPhone / iPad (Safari)
1. Open your Vercel **URL** in **Safari**.
2. Tap the **Share** button (`□↑`) → **Add to Home Screen**.

### Windows / macOS / Linux (Chrome or Edge)
1. Open your Vercel **URL** in **Chrome** or **Edge**.
2. Click **Install App** in the top menu (or the install icon in the browser address bar).
3. On supported desktop systems, you can right-click any `.pdf`, `.epub`, `.xml`, `.docx`, `.xlsx`, `.xls`, or `.csv` file → **Open with → Folio** (and optionally set Folio as your default reader).

---

## Using "Explain with AI" and Gemini Neural Voice (Google Gemini)

Folio includes an interactive AI Reading Companion (**Explain**, **Simplify**, **Summarize**, follow-up chat, and **Voice Microphone**) plus optional **Gemini Neural** narration. Both run on a single **free Google Gemini API key** that you create with your own Google account:

1. Open **[Google AI Studio → API keys](https://aistudio.google.com/apikey)** and sign in with your Google account.
2. If Google AI Studio already created a default key for your account, copy it; otherwise click **Create API key** and follow the prompt (no credit card required).
3. Inside **Folio**, open **Paper / Font (`Aa`)** (or tap the **Explain with AI** sparkles icon while reading), paste the key, and click **Save key**.
4. Optional: turn on **Use Gemini Neural voice (TTS)** to narrate with Gemini voices.

The key is saved **only in your device's IndexedDB** and is sent **directly to Google** (`generativelanguage.googleapis.com`) — there is no Folio server in between. Chat uses `gemini-3.8-flash`; narration uses `gemini-3.8-flash-lite-tts` (falling back to `gemini-3.8-flash-tts`).

> *Free tier note: Google sets daily limits for the free tier and may use free-tier content to improve its products. Enable billing on your Google project for higher limits and stronger privacy.*

---

## Features

- **Physical Book-Paper & Kindle-Style Anti-Glare Reading**
  - **10 curated paper themes:** *Pollen Paper*, *E-Ink / Kindle Matte*, *Antique Sepia*, *Editorial Ivory*, *Sage Green*, *Kraft*, *Original White*, *Warm Night*, *Night Blue*, and *OLED Black*.
  - **8 bundled offline fonts** (*Literata*, *EB Garamond*, *Inter*, *Atkinson Hyperlegible*, *Lora*, *Merriweather*, *Crimson Pro*, *Lexend*) plus **Fine Comfort** controls: 1-tap presets (*Day / Sun*, *Night*, *Study*), **Side Margins** (*Narrow / Normal / Wide*), **Text Alignment** (*Justified / Left*), **Paragraph Spacing**, **Line Spacing**, **Paper Warmth**, **Paper Brightness**, **Ink Contrast**, **Anti-Glare Veil**, and subtle **Paper Fiber Texture**.
  - **Instant Cache-First Startup:** opens directly from local cache with inline first-paint theme color (no black-screen delay on mobile), updating silently in the background.
  - **Realistic Book Pagination:** screen-fitted leaves (`BookPaginator`) with paper-curl page turns and navigation via side taps (30% left/right), swipes, or arrow keys.
- **Multi-Format Support (5 Formats)**
  - **PDF (`.pdf`)** — screen-fitted reflowable book mode or original page mode, **desktop zoom controls** (`− / % / +`, `Ctrl+wheel`, 4-way scroll & drag-to-pan), outline, thumbnails, and full-text search.
  - **EPUB (`.epub`, DRM-free)** — extracts cover image, title, author, chapter Table of Contents, and reflowable book layout via lazy-loaded `jszip`.
  - **XML & Brazilian Invoices (`.xml`)** — specialized **NF-e / NFC-e** viewer with summary cards, itemized tables, collapsible XML tree, and source code view.
  - **Word (`.docx`)** — converted into book-paper chapters via `mammoth`.
  - **Excel & CSV (`.xlsx`, `.xls`, `.csv`)** — multi-sheet tabs, sorting/filtering, and warm paper styling via a lightweight zero-dependency `JSZip` + `DOMParser` `.xlsx` & RFC-4180 CSV parser (auto-detects `,` / `;`).
- **Highlighter (4 Colors), Personal Notes & Markdown Export**
  - Floating selection toolbar with **Yellow**, **Green**, **Pink**, and **Blue** highlight dots, **Note**, **Dictionary**, and **Explain**.
  - Dedicated **Highlighter Mode** button (4 paper-ink colors: **Yellow, Green, Pink, Blue**) with 1-tap sentence highlighting, drag-to-highlight, full visual overlays on both Reflow and **Original PDF** pages, quick popover to change color/note/ask AI/delete, dedicated **Highlights** sidebar tab, automatic Google Drive metadata sync with deletion tombstones (deleted highlights stay deleted across devices), and **Export Notes (`.md`)**.
- **Sign & Fill PDF (`pdf-lib`)**
  - Built-in reusable **Signature Pad** (mouse or touch, black/blue ink) saved locally in IndexedDB.
  - Place, drag, and resize **Signatures**, **+ Text**, and **+ Date** stamps on any PDF page, then **Save PDF As...** or **Save to Folio**.
- **Save As (`Ctrl+S`) & PDF Page Crop**
  - **Save As** works across all formats using the native OS folder picker on desktop (`showSaveFilePicker`) and Android's native folder picker (`ACTION_CREATE_DOCUMENT`) inside the APK.
  - **PDF Page Crop Tool (`Crop`)**: select any area of a PDF page and copy or save it as PNG or cropped PDF.
- **Library Folders / Collections (Mirrored to Google Drive)**
  - Organize books, study notes, and work documents into custom folders that automatically mirror as real subfolders inside `Folio/` on your Google Drive.
  - Every book card includes a **global folder selector** (with instant `+ Folder...` creation immediately visible across all books) and **library search matches folder names** too.
- **Reading Statistics (`📊 Statistics`)**
  - Dedicated library tab showing **Finished**, **In Progress**, and **Unread** book counts, total reading time, 7-day daily average & bar chart, reading streak, total highlights, and a quick-resume list.
- **Multilingual Dictionary (`Dictionary`)**
  - 1-tap lookup from the text selection toolbar (or manual search) supporting **Auto, PT, EN, ES, FR, DE, IT** with real Portuguese definitions (*Dicionário Aberto*), English definitions + pronunciation audio, simple plural stemming, clickable synonyms, a **200-word offline cache**, and optional Gemini AI fallback for rare or technical terms.
- **Downloadable Offline Neural Read Aloud (Piper Web Worker) + Edge Neural + Gemini TTS + Sleep Timer**
  - **17 commercial-safe offline neural voices** stored on-device via OPFS (PT-BR: *Helena, Faber, Cadu, Jeff*; PT-PT: *Tugão*; EN-US: *Kristin, Joe, Bryce*; EN-GB: *Alba, Cori*; ES-MX: *Claude, Ald*; ES-ES: *Davefx*; DE-DE: *Thorsten*; FR-FR: *Siwis*; IT-IT: *Paola, Riccardo*) running inside a dedicated ES Module **Web Worker** (`src/piperWorker.ts`) with single-session caching and calibrated audiobook pacing (`length_scale * 1.18`) for zero UI freezes and instant pause/stop.
  - **Optional Edge Neural online voices** (`/api/tts` — 10 multilingual voices provided on a best-effort basis) plus **Google Gemini 3.8 Flash TTS** with your own free Google AI Studio API key.
  - **Interrupt-to-Ask AI Microphone:** pause narration mid-sentence, ask a voice question about the current page, hear the spoken reply, and smoothly resume reading.
  - **Bilingual Audio Mode** (read English text while listening in PT-BR, or vice versa).
  - **Clean speech sanitization** automatically skips decorative symbols, asterisks, dashes, bullets, and repeated dots while preserving `@` (emails), `©` (copyright), hyphenated words, numbers, and dates — across both book narration and AI Study Assistant voice replies.
  - **Media Session API** lock-screen player with book cover, title, page indicator, Bluetooth headphone controls (*Play/Pause, Next/Previous page*), and continuous playback across page turns.
  - **Sleep Timer** (`10m`, `15m`, `30m`, `45m`) with smooth 4-second fade-out, plus immediate stop on app close or book switch.
- **Folio Free vs. Folio Pro (One-Time Lifetime Unlock)**
  - **Free forever:** unlimited offline reading (PDF, EPUB, Word, Excel, XML), 10 book-paper themes, 8 offline fonts, Fine Comfort controls, zoom, 4-color highlighter, notes, folders, reading statistics, multilingual dictionary, and Google Drive sync.
  - **Folio Pro (`folio_pro_lifetime` via Google Play Digital Goods API):** unlocks offline neural voices, bilingual audio, AI Study Assistant (with user's own free Google Gemini key & step-by-step setup guide), voice microphone, per-book AI chat history, and Google Drive share links.
- **AI Reading Companion (Google Gemini) + NotebookLM-Style Recap**
  - **Explain**, **Simplify**, **Summarize**, **Recap where I left off**, **persistent per-book chat history** saved in IndexedDB, and **continuous Voice Microphone** dictation.
  - Each user stores their own Google AI Studio (Gemini) API key locally in IndexedDB; requests go straight from the device to Google.
- **Compact Icon Cards Grid & Fast Lazy-Loaded Startup**
  - Quick actions inside **Font & Paper** are arranged in a responsive icon cards grid (4 per row on desktop, 3 per row on mobile).
  - Heavy engines (`Word`, `Excel`, `XML`, `EPUB`, `Crop`, `Sign PDF`, and `pdfBuilder`) load on demand for instant startup on mobile.
- **Local EN → PT-BR Book Translation (Zero API Key) & Share Links**
  - Translate selectable **PDF**, **EPUB**, or **Word** books locally using Chrome's built-in `Translator` API with automatic fallback, plus one-click Google Drive share links.
- **Permanent Automatic Google Drive Sync (Whispersync-Style)**
  - Optional server-side `/api/drive-auth` endpoint exchanges OAuth codes for **AES-256-GCM sealed refresh tokens**, keeping PC and phone silently synced in both directions (**books, reading page position, deletions, folders, and highlights**) with zero repeated popups.
- **Bilingual UI:** switch between **English (`en`)** and **Portuguese (`pt-BR`)** inside settings.

---

## Optional Google Drive Sync Setup

Each user can connect their own **Google Drive** (inside a private `Folio/` folder with subfolders, 15 GB free per Google account):

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Open **APIs & Services → Library** and enable **Google Drive API**.
3. Configure **Google Auth Platform / OAuth consent screen** as **External** with scope `https://www.googleapis.com/auth/drive.file` and publish the app (or add test users).
4. Under **Credentials → + Create Credentials → OAuth client ID** (**Web application**), add your URLs under **Authorized JavaScript origins** (e.g., `https://your-folio.vercel.app`, `http://localhost:5173`). Leave **Authorized redirect URIs** empty.
5. Save the generated Client ID as `VITE_GOOGLE_CLIENT_ID` in Vercel **Environment Variables** (or paste it directly inside Folio's **Drive** modal).
6. *(Recommended for permanent auto-sync without hourly re-login)* Also save the **Client Secret** as `GOOGLE_CLIENT_SECRET` (Encrypted, Production) in Vercel **Environment Variables**. Folio will automatically use `/api/drive-auth` with AES-256-GCM sealed refresh tokens; if omitted, it falls back gracefully to browser-only sign-in.

---

## Optional Native Android APK & Play Store AAB (Default Document Reader)

Installing the PWA covers almost everything on Android, while the optional native Android wrapper in `android/` (`targetSdk 36`) lets **Folio** appear directly in Android's **Open with / Always** default reader menu for `.pdf`, `.epub`, `.xml`, `.docx`, `.xlsx`, `.xls`, and `.csv`:

- **`MainActivity`** launches your Folio deployment in full-screen Chrome **Trusted Web Activity (TWA)** (preserving Google Drive OAuth, Media Session, Play Billing Digital Goods API, and automatic Vercel updates).
- **`QuickReaderActivity`** opens tapped/shared local files directly in a dedicated warm-paper second screen using pull-based chunked loading (`FolioNativeReader`) and Android's native **Save As** picker (`ACTION_CREATE_DOCUMENT`).
- **Privacy Policy:** bilingual Google Play-compliant policy hosted at `/privacy.html` (`public/privacy.html`).

To build your own signed APK **and** Play Store `.aab` bundle on GitHub Actions, run the **Build Android APK & Play Store AAB** workflow (`.github/workflows/build-android-apk.yml`) with these repository secrets:
- `FOLIO_APP_HOST` *(your Vercel domain without `https://`)*
- `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`

---

## Local Development (Optional)

```bash
# Run dev server (accessible on LAN via --host, default http://localhost:5173)
npm run dev

# TypeScript verification
npm run typecheck

# Unit tests (Vitest)
npm test

# Production build + offline Service Worker generation (dist/sw.js)
npm run build

# Preview production build locally (http://localhost:4173)
npm run preview
```

---

## Project Structure

```text
folio/
├── .github/workflows/
│   └── build-android-apk.yml    # GitHub Actions signed Android APK builder
├── android/                     # Optional native TWA + QuickReaderActivity wrapper
├── functions/api/               # Cloudflare Pages Functions (drive-auth, owner-session, share, tts)
├── server/                      # Shared Web-Standards server handlers (AES-256-GCM, Edge TTS, security)
├── api/
│   ├── drive-auth.ts            # Permanent Google Drive OAuth refresh-token exchange (AES-256-GCM)
│   ├── explain.ts               # Serverless owner-session endpoint (AI chat now runs on-device via Gemini)
│   ├── share.ts                 # Shared Google Drive file proxy endpoint
│   └── tts.ts                   # Optional Edge Neural online TTS endpoint
├── docs/
│   └── banner.png               # Repository hero banner
├── public/
│   ├── .well-known/
│   │   └── assetlinks.json      # Android Digital Asset Links verification
│   ├── _headers                 # Cloudflare Pages CSP & security headers
│   ├── icon.svg                 # Vector app icon
│   ├── icon-192.png             # PWA icon (192x192)
│   ├── icon-512.png             # PWA icon (512x512)
│   ├── manifest.webmanifest     # PWA manifest + file_handlers + share_target
│   ├── privacy.html             # Bilingual Privacy Policy (Google Play compliant)
│   ├── sobre.html               # Bilingual Landing Page, Pricing & Licenses/Voice Credits
│   ├── terms.html               # Bilingual Terms of Use
│   └── sw.js                    # Dev Service Worker stub (production sw.js generated by Vite)
├── src/
│   ├── __tests__/
│   │   └── core.test.ts         # Vitest unit tests (Gemini key, TTS filter, CSV, dict, stats)
│   ├── docEngines/
│   │   ├── epubEngine.ts        # Lazy-loaded .epub parser (jszip) with cover & TOC
│   │   ├── excelEngine.ts       # .xlsx / .csv multi-sheet reader via JSZip + DOMParser
│   │   ├── wordEngine.ts        # .docx parser via mammoth -> ReflowBlock[]
│   │   └── xmlEngine.ts         # Generic XML + Brazilian NF-e/NFC-e inspector
│   ├── styles/
│   │   └── main.css             # Paper themes, highlights, PDF signer, folders & responsive UI
│   ├── ui/
│   │   ├── appearance.ts        # Paper theme, font, warmth/brightness/contrast controls
│   │   ├── bookPaginator.ts     # Screen-fitted book pagination engine
│   │   ├── cropper.ts           # PDF page selection & PNG/PDF crop tool
│   │   ├── pdfSigner.ts         # Lazy-loaded PDF sign & fill studio (pdf-lib) + signature pad
│   │   ├── reader.ts            # Page-turn curl, side taps, zoom, inline highlights & reflow
│   │   ├── search.ts            # Full-text PDF search
│   │   └── sidebar.ts           # Outline, thumbnails, bookmarks & highlights (Markdown export)
│   ├── aiExplain.ts             # AI explanation / recap client + owner-session helper
│   ├── dictionary.ts            # Multilingual dictionary (Dicionário Aberto, Free Dict, Gemini fallback, cache)
│   ├── driveSync.ts             # Google Drive API v3 auto-sync (subfolders + metadata + tombstones)
│   ├── geminiApi.ts             # On-device Google Gemini API client (chat + 3.8 Flash TTS)
│   ├── i18n.ts                  # English (en) & Brazilian Portuguese (pt-BR) dictionaries
│   ├── localNeuralTts.ts        # Piper OPFS catalog & Web Worker queue manager (17 commercial-safe voices)
│   ├── piperUtils.ts            # Shared pure Piper helpers (length_scale pacing, WAV encoding, IPA map)
│   ├── piperWorker.ts           # Dedicated ES Module Web Worker for zero-jank Piper ONNX synthesis
│   ├── main.ts                  # Application shell, library folders, stats, dict, Save As & Android bridge
│   ├── pdfBuilder.ts            # Multi-page PDF builder for translated books
│   ├── pdfEngine.ts             # pdf.js wrapper + text extraction & cover thumbnails
│   ├── proAccess.ts             # Folio Free vs. Pro entitlement & Google Play Billing wrapper
│   ├── readingStats.ts          # Local reading time, page turns, streak & 7-day chart telemetry
│   ├── samplePdf.ts             # Offline sample PDF helper
│   ├── storage.ts               # IndexedDB (folio-reader-db), folders, highlights & tombstones
│   ├── themes.ts                # 10 book-paper themes & 8 bundled offline fonts
│   ├── translator.ts            # Local zero-API Chrome Translator + fallback engine
│   ├── translatorWorker.ts      # Web Worker fallback for local translation
│   ├── ttsReader.ts             # Neural TTS controller + Media Session API + Sleep Timer
│   ├── types.ts                 # Shared TypeScript interfaces
│   ├── vite-env.d.ts            # Vite client & env typings
│   └── voiceInput.ts            # Continuous voice dictation controller for AI chat
├── .env.example                 # Template for optional environment variables
├── .gitignore
├── index.html                   # App shell markup + inline first-paint theme & Android bridge
├── LICENSE                      # MIT License
├── package.json
├── README.md                    # English documentation
├── README.pt-BR.md              # Portuguese (BR) documentation
├── tsconfig.json
├── vercel.json                  # Security headers, PWA cache rules & SPA rewrites
└── vite.config.ts               # Vite config + instant Cache-First SW generator plugin
```

---

## Privacy

- All documents live **locally inside your browser's IndexedDB** (`folio-reader-db`).
- Optional Google Drive sync transfers files **directly between your browser and your own Google account**.
- Your Google Gemini API key is stored locally in your device's IndexedDB and sent only to Google when you invoke **Explain with AI** or **Gemini Neural TTS**.

## License

Folio Paper is licensed under the **[MIT License](./LICENSE)** — Copyright © 2026 Ricardo Soares.

For third-party neural voice model licenses, required **CC BY 4.0** attributions (*Alba*, *Cori* / NVIDIA Hi-Fi TTS, *Siwis*), **Apache 2.0** (*Claude*), **MIT** (*Helena*), and the **GNU GPLv3** notice for `eSpeak NG` (embedded in `@diffusionstudio/piper-wasm`), see **[THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md)** (also published live at [foliopaper.app/sobre#licencas](https://foliopaper.app/sobre#licencas)).
