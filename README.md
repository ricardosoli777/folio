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

Every imported file is archived permanently on the user's device inside **IndexedDB** (`folio-reader-db`) with generated thumbnails/covers, works **100% offline**, remembers exact reading positions across sessions, and optionally syncs to each user's own **Google Drive** (into a private `Folio` folder using `drive.file` scope).

---

## Features

- **Physical Book-Paper Reading Experience**
  - **6 curated paper themes:** *Pollen Paper*, *Editorial Ivory*, *Antique Sepia*, *Comfort Green*, *Warm Night*, and *Original White*.
  - Fine controls for **Paper Warmth**, **Paper Brightness**, **Ink Contrast**, and subtle **Paper Fiber Texture**.
  - **Realistic Book Pagination:** screen-fitted leaves (`BookPaginator`) with zero vertical scrolling in book mode, realistic paper-curl page turns, and intuitive navigation by tapping the left/right edges of the screen, swiping, or using arrow keys.
- **Typography & Distraction-Free Interface**
  - **4 offline-bundled fonts:** `Literata`, `EB Garamond`, `Inter`, and `Atkinson Hyperlegible`.
  - Fixed top reading header with **Back to Library**, clickable **Page Counter** (`1 / X`), quick **`A-` / `A+`** text-size/zoom buttons, **Where I Stopped** bookmark toggle, and **Paper / Font** customization sheet.
  - Full bottom reading area free of toolbars or watermarks.
- **Multi-Format Document Support**
  - **PDF (`.pdf`)** — switch between screen-fitted reflowable book mode and original page rendering, with sidebar outline/thumbnails/search on desktop.
  - **XML & Brazilian Invoices (`.xml`)** — specialized **NF-e / NFC-e** viewer with invoice summary cards, itemized table, collapsible XML tree, and formatted source view.
  - **Word (`.docx`)** — converted cleanly into book-paper chapters via `mammoth` with responsive pagination.
  - **Excel & CSV (`.xlsx`, `.xls`, `.csv`)** — multi-sheet workbook tabs, sortable/filterable tables, and warm paper styling via SheetJS (`xlsx`).
- **Offline Storage, OS Integration & Cloud Backup**
  - **Permanent local library:** stored locally in IndexedDB with zero server upload required.
  - **Installable PWA:** includes Service Worker precaching (`Network-First` navigation + offline fallback), desktop **`file_handlers`** (*Open with → Folio*), and Android **`share_target`** integration.
  - **Optional Multi-User Google Drive Sync:** each user signs in with their own Google account; files and reading progress sync inside their private `Folio` folder (15 GB free quota per user).
- **Local EN → PT-BR Book Translation (Zero API Key):**
  - Open any selectable-text **PDF** or **Word (`.docx`)** book → tap **Paper** (`Aa`) → **Translate book to PT-BR**.
  - Uses Chrome's built-in on-device `Translator` API (downloading the offline language pack locally) with automatic fallback to a client-side browser translation model, and archives a ready-to-read `(PT-BR).pdf` copy directly into IndexedDB.
- **Bilingual UI:** switch between **English (`en`)** and **Portuguese (`pt-BR`)** inside **Paper / Font** settings.

---

## Using & Installing as an App (End Users)

After deploying your own instance (for example on Vercel) or running `npm run preview`, you can install Folio natively on your device:

### Android (Chrome)
1. Open your deployed Folio URL (e.g., `https://your-folio-app.vercel.app`) in Chrome.
2. Tap **Folio ▾** in the top-left header → **Install App** (or Chrome's **⋮ → Add to Home screen / Install app**).
3. Once installed, Folio appears as a standalone offline app—and you can share `.pdf`, `.xml`, `.docx`, `.xlsx`, `.xls`, or `.csv` files directly to **Folio** from WhatsApp, email, or your file manager.

### iPhone / iPad (Safari)
1. Open your deployed Folio URL in Safari.
2. Tap the **Share** button (`□↑`) → **Add to Home Screen**.

### Windows / macOS / Linux (Chrome or Edge)
1. Open your deployed Folio URL in Chrome or Edge.
2. Click **Install App** in the top bar (or the install icon in the browser address bar).
3. On desktop OSs supporting PWA File Handlers, right-click a `.pdf`, `.xml`, `.docx`, `.xlsx`, `.xls`, or `.csv` file → **Open with → Folio** (and optionally set as default).

---

## Local Installation & Development

### 1. Prerequisites
- **Node.js** `18+` (recommended `20+` or `22+`) and **npm** `9+`
- **Git**

Check your environment:

```bash
node -v
npm -v
```

### 2. Clone the Repository

```bash
git clone https://github.com/ricardosoli777/folio.git
cd folio
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables (Optional)

If you only need local offline storage (IndexedDB), **no `.env` file is required**.

To enable the optional **Google Drive Sync** button locally with a pre-configured Client ID, copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Then set your public Google OAuth Web Client ID inside `.env.local`:

```env
VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
```

> Without `VITE_GOOGLE_CLIENT_ID`, users can still paste their own Client ID directly inside the in-app **Drive** modal.

### 5. Run the Development Server

```bash
npm run dev
```

Vite starts with `--host` enabled (default URL: `http://localhost:5173`), making it accessible on your PC and from phones on the same local network.

### 6. Typecheck, Production Build & Local Preview

```bash
# Run TypeScript type checking
npm run typecheck

# Build production bundle + generate offline dist/sw.js precache manifest
npm run build

# Preview production build locally (default port 4173)
npm run preview
```

> **Note:** Service Worker offline caching (`dist/sw.js`) is only registered in production builds (`npm run build` / `npm run preview`).

---

## Optional Google Drive Sync Setup

Folio uses Google Identity Services (`initTokenClient`) directly in the browser with the restricted **`https://www.googleapis.com/auth/drive.file`** scope. Because it uses client-side OAuth tokens, **no `client_secret` is ever required or exposed**.

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and select or create a project.
2. Open **APIs & Services → Library** and enable **Google Drive API**.
3. Open **Google Auth Platform → Audience** (or *OAuth consent screen*):
   - Choose **External** user type.
   - Add the scope `https://www.googleapis.com/auth/drive.file`.
   - Keep in *Testing* (add your email as a Test User) or click **Publish App** when ready for public multi-user access.
4. Open **APIs & Services → Credentials → + Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Under **Authorized JavaScript origins**, add every URL where your app runs, for example:
     - `http://localhost:5173`
     - `http://localhost:4173`
     - `https://your-app.vercel.app`
   - Leave **Authorized redirect URIs** empty.
5. Copy the generated **Client ID** (`...apps.googleusercontent.com`) and save it as `VITE_GOOGLE_CLIENT_ID` in `.env.local` (local dev) or in your hosting provider's environment variables.

---

## Deploying to Vercel

Folio ships with a pre-configured [`vercel.json`](./vercel.json) defining `no-cache` headers for `/`, `/index.html`, and `/sw.js`, immutable long-term caching for `/assets/*`, and clean SPA rewrites.

### Option A — Deploy via Vercel CLI

```bash
npm i -g vercel
vercel login
vercel link

# Optional: set Google Drive OAuth Client ID for Production
vercel env add VITE_GOOGLE_CLIENT_ID production

# Deploy to production
vercel --prod
```

### Option B — Deploy via GitHub Integration

1. Import `https://github.com/ricardosoli777/folio` in [vercel.com/new](https://vercel.com/new).
2. Framework Preset is automatically detected as **Vite** (`npm run build` → `dist`).
3. *(Optional)* Under **Environment Variables**, add `VITE_GOOGLE_CLIENT_ID`.
4. Click **Deploy**.

---

## Project Structure

```text
folio/
├── docs/
│   └── banner.png               # GitHub repository hero banner
├── public/
│   ├── icon.svg                 # Vector app icon
│   ├── icon-192.png             # PWA icon (192x192)
│   ├── icon-512.png             # PWA icon (512x512)
│   ├── manifest.webmanifest     # PWA manifest + file_handlers + share_target
│   └── sw.js                    # Development SW stub (production sw.js built by Vite)
├── src/
│   ├── docEngines/
│   │   ├── excelEngine.ts       # .xlsx / .xls / .csv multi-sheet reader
│   │   ├── wordEngine.ts        # .docx parser via mammoth -> ReflowBlock[]
│   │   └── xmlEngine.ts         # Generic XML + Brazilian NF-e/NFC-e inspector
│   ├── styles/
│   │   └── main.css             # Paper themes, book layout, responsive mobile UI
│   ├── ui/
│   │   ├── appearance.ts        # Paper theme, font, warmth/brightness/contrast controls
│   │   ├── bookPaginator.ts     # Deterministic screen-fitted pagination engine
│   │   ├── reader.ts            # Page-turn curl, side taps, swipe, PDF & reflow renderer
│   │   ├── search.ts            # Full-text PDF search
│   │   └── sidebar.ts           # Outline, page thumbnails & bookmarks sidebar
│   ├── driveSync.ts             # Optional Google Drive API v3 OAuth sync
│   ├── i18n.ts                  # English (en) & Brazilian Portuguese (pt-BR) dictionaries
│   ├── main.ts                  # Application shell, library, OS launch & event wiring
│   ├── pdfBuilder.ts            # Multi-page WinAnsi PDF builder for translated books
│   ├── pdfEngine.ts             # pdf.js wrapper + text extraction & cover thumbnails
│   ├── samplePdf.ts             # Offline sample PDF generator helper
│   ├── storage.ts               # IndexedDB (folio-reader-db) + reading progress storage
│   ├── themes.ts                # 6 book-paper themes & 4 font definitions
│   ├── translator.ts            # Local zero-API Chrome Translator + fallback engine
│   ├── types.ts                 # Shared TypeScript interfaces
│   └── vite-env.d.ts            # Vite client & env typings
├── .env.example                 # Template for optional VITE_GOOGLE_CLIENT_ID
├── .gitignore
├── index.html                   # App shell markup
├── LICENSE                      # MIT License
├── package.json
├── README.md                    # English documentation
├── README.pt-BR.md              # Portuguese (BR) documentation
├── tsconfig.json
├── vercel.json                  # Vercel build & PWA Service Worker cache headers
└── vite.config.ts               # Vite config + custom Network-First precache SW plugin
```

---

## Privacy

- All documents live **locally inside your browser's IndexedDB** (`folio-reader-db`).
- There is **no Folio backend** collecting files, reading history, or telemetry.
- If you connect Google Drive, transfers happen **directly between your browser and your own Google account** inside a dedicated `Folio` folder.

## License

Licensed under the [MIT License](./LICENSE).
