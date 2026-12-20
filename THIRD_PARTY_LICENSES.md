# Third-Party Licenses & Attributions

**Folio Paper** (`https://foliopaper.app`) is licensed under the **[MIT License](./LICENSE)** — Copyright (c) 2026 Ricardo Soares.

This document lists the licenses, upstream sources, and required attributions for third-party neural voice models, audio runtime components, core libraries, bundled fonts, and optional online services used by Folio Paper.

---

## 1. Offline Neural Voice Models (Piper — 17 Models)

All 17 downloadable offline neural voice models included in Folio Paper permit **commercial use**. Models are downloaded on demand directly to the user's device (OPFS) and are not embedded inside the app binary.

### CC0 1.0 Universal (Public Domain Dedication)

| Voice ID | Display Name | Language | Source / Dataset |
| :--- | :--- | :--- | :--- |
| `pt_BR-faber-medium` | Faber | `pt-BR` | [Open Home Foundation Voice Datasets](https://github.com/OHF-Voice/voice-datasets) (`rhasspy/piper-voices`) |
| `pt_BR-cadu-medium` | Cadu | `pt-BR` | [Open Home Foundation Voice Datasets](https://github.com/OHF-Voice/voice-datasets) (`rhasspy/piper-voices`) |
| `pt_BR-jeff-medium` | Jeff | `pt-BR` | [Open Home Foundation Voice Datasets](https://github.com/OHF-Voice/voice-datasets) (`rhasspy/piper-voices`) |
| `pt_PT-tugao-medium` | Tugão | `pt-PT` | [Open Home Foundation Voice Datasets](https://github.com/OHF-Voice/voice-datasets) (`rhasspy/piper-voices`) |
| `en_US-joe-medium` | Joe | `en-US` | [Open Home Foundation Voice Datasets](https://github.com/OHF-Voice/voice-datasets) (`rhasspy/piper-voices`) |
| `es_ES-davefx-medium` | Davefx | `es-ES` | [Open Home Foundation Voice Datasets](https://github.com/OHF-Voice/voice-datasets) (`rhasspy/piper-voices`) |
| `it_IT-paola-medium` | Paola | `it-IT` | [Open Home Foundation Voice Datasets](https://github.com/OHF-Voice/voice-datasets) (`rhasspy/piper-voices`) |
| `de_DE-thorsten-medium` | Thorsten | `de-DE` | [Thorsten-Voice](https://github.com/thorstenMueller/Thorsten-Voice) (`rhasspy/piper-voices`) |

### Public Domain / Unlicense / M-AILABS

| Voice ID | Display Name | Language | License & Source |
| :--- | :--- | :--- | :--- |
| `en_US-kristin-medium` | Kristin | `en-US` | Public Domain — [LibriVox](https://librivox.org) (`rhasspy/piper-voices`) |
| `en_US-bryce-medium` | Bryce | `en-US` | Public Domain — [LibriVox](https://librivox.org) (`rhasspy/piper-voices`) |
| `es_MX-ald-medium` | Ald | `es-MX` | [Unlicense](https://unlicense.org) — `rmcpantoja/Ald_Mexican_Spanish_speech_dataset` (`rhasspy/piper-voices`) |
| `it_IT-riccardo-x_low` | Riccardo | `it-IT` | [M-AILABS Speech Dataset](https://www.caito.de/2019/01/03/the-m-ailabs-speech-dataset/) (LibriVox public-domain sources; free for commercial ML use) |

### MIT License

| Voice ID | Display Name | Language | Source |
| :--- | :--- | :--- | :--- |
| `pt_BR-helena-medium` | Helena | `pt-BR` | [`brunodbarros/piper-tts-pt_BR-helena-medium`](https://huggingface.co/brunodbarros/piper-tts-pt_BR-helena-medium) (MIT License; note: training dataset is not listed in the upstream model card) |

### Apache License 2.0

| Voice ID | Display Name | Language | Source |
| :--- | :--- | :--- | :--- |
| `es_MX-claude-high` | Claude | `es-MX` | [`HirCoir/Piper-TTS-Spanish`](https://huggingface.co/spaces/HirCoir/Piper-TTS-Spanish) (`rhasspy/piper-voices`, Apache-2.0) |

### Creative Commons Attribution 4.0 International (CC BY 4.0) — Required Attributions

| Voice ID | Display Name | Language | Required Attribution |
| :--- | :--- | :--- | :--- |
| `en_GB-alba-medium` | Alba | `en-GB` | University of Edinburgh DataShare — [https://datashare.ed.ac.uk/handle/10283/3270](https://datashare.ed.ac.uk/handle/10283/3270), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |
| `en_GB-cori-medium` | Cori | `en-GB` | NVIDIA Corporation — *Hi-Fi Multi-Speaker English TTS Dataset* (Bakhturina, Lavrukhin, Ginsburg & Zhang, Interspeech 2021, [https://arxiv.org/abs/2104.01497](https://arxiv.org/abs/2104.01497)), [https://www.openslr.org/109/](https://www.openslr.org/109/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |
| `fr_FR-siwis-medium` | Siwis | `fr-FR` | *SIWIS French Speech Synthesis Database* — [https://datashare.is.ed.ac.uk/handle/10283/2353](https://datashare.is.ed.ac.uk/handle/10283/2353), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |

> **Excluded models:** Non-commercial (`CC BY-NC`), research-only, copyleft (`AGPLv3`), and broken models (including `pt_BR-edresson-low`, `dii`, `miro`, `en_US-ryan-medium`, `en_US-hfc_female-medium`, `en_US-lessac-medium`, and `fr_FR-tom-medium`) are intentionally excluded from Folio Paper.

---

## 2. Audio Runtime & Phonemizer Notices

- **`onnxruntime-web`** (`1.18.0`) — **MIT License** — Microsoft Corporation ([https://github.com/microsoft/onnxruntime](https://github.com/microsoft/onnxruntime)).
- **`@diffusionstudio/vits-web`** (`1.0.3`) — **MIT License** ([https://github.com/diffusionstudio/vits-web](https://github.com/diffusionstudio/vits-web)).
- **`@diffusionstudio/piper-wasm`** (`1.0.0`) — **MIT License** ([https://github.com/diffusion-studio/piper-wasm](https://github.com/diffusion-studio/piper-wasm)). Loaded from jsDelivr CDN when offline Piper voices are synthesized.
- **`eSpeak NG`** (compiled into `piper_phonemize.wasm` for IPA grapheme-to-phoneme conversion) — **GNU General Public License v3.0 (GPLv3)**.
  - Upstream source code: [https://github.com/espeak-ng/espeak-ng](https://github.com/espeak-ng/espeak-ng)
  - License text: [https://www.gnu.org/licenses/gpl-3.0.html](https://www.gnu.org/licenses/gpl-3.0.html)
  - Under GPLv3, users are entitled to the corresponding source code and modification rights for `eSpeak NG` and the `piper-wasm` phonemizer component. Folio Paper's own full source code is publicly available under the MIT License at [https://github.com/ricardosoli777/folio](https://github.com/ricardosoli777/folio).

---

## 3. Core Libraries & Offline Fonts

| Package | License |
| :--- | :--- |
| `pdfjs-dist` | Apache License 2.0 |
| `pdf-lib` | MIT License |
| `jszip` | MIT License |
| `mammoth` | BSD-2-Clause License |
| `@fontsource/atkinson-hyperlegible` | SIL Open Font License 1.1 |
| `@fontsource/crimson-pro` | SIL Open Font License 1.1 |
| `@fontsource/eb-garamond` | SIL Open Font License 1.1 |
| `@fontsource/inter` | SIL Open Font License 1.1 |
| `@fontsource/lexend` | SIL Open Font License 1.1 |
| `@fontsource/literata` | SIL Open Font License 1.1 |
| `@fontsource/lora` | SIL Open Font License 1.1 |
| `@fontsource/merriweather` | SIL Open Font License 1.1 |

---

## 4. Online Services Note

- **Google Gemini 3.8 Flash (AI Study Assistant, Voice Q&A & Neural TTS):** Invoked directly from the user's device using the user's own Google AI Studio API key, governed by Google's [Gemini API Terms of Service](https://ai.google.dev/gemini-api/terms).
- **Optional Edge Neural Online Voices (`/api/tts`):** Provided as optional, best-effort online voices routed transiently without logging or storing user text. Availability depends on third-party online service behavior and is not guaranteed.
