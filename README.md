# Win7-Browser-Agent (TabAgent-Lite)

[![Version](https://img.shields.io/badge/Version-v1.3.0-2563EB?style=flat-square)](https://github.com/860530hp-cyber/Win7-Browser-Agent/releases/tag/v1.3.0)
[![Platform](https://img.shields.io/badge/Platform-Windows%207%20SP1%20x64%2B-0078D6?style=flat-square)](#requirements)
[![Chrome](https://img.shields.io/badge/Chrome-109%2B%20(MV3)-2563EB?style=flat-square)](#requirements)
[![Architecture](https://img.shields.io/badge/Architecture-All--in--One%20Pure%20Extension-0EA5E9?style=flat-square)](#architecture--whats-new)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero%20(No%20Node%20%2F%20No%20Python)-16A34A?style=flat-square)](#architecture--whats-new)
[![i18n](https://img.shields.io/badge/Language-Auto%20EN%20%2F%20%E4%B8%AD%E6%96%87-7C3AED?style=flat-square)](#bilingual-ui--auto-locale-detection)
[![License](https://img.shields.io/badge/License-MIT%20(TabAgent--Lite)-2563EB?style=flat-square)](#licensing--archived-releases)

🌐 **English** | [简体中文](./README.zh-CN.md)

> **Turn Chrome 109 on Windows 7 (and any Chromium 88+ browser) into a Codex-style All-in-One AI workbench & autonomous web agent — packed into one zero-dependency `98.38 KB` Manifest V3 extension with Chat/Control dual modes, auto model discovery, multi-conversation persistence, custom `@skills`, cross-origin `iframe` penetration, native online code editor R/W, and automatic English / Chinese UI.**

**Win7-Browser-Agent (`TabAgent-Lite`)** is an open-source, pure-browser AI workbench and web automation agent engineered specifically for legacy environments — most notably **Google Chrome 109 (`109.0.5414.120`), the final official release for Windows 7** — while working seamlessly across Windows 10/11, macOS, and Linux.

Most modern Chrome AI extensions break immediately on Windows 7 because they rely on newer Manifest V3 APIs such as `chrome.sidePanel` (Chrome 114+) or require bulky local Python/Node.js servers. **`TabAgent-Lite` eliminates the entire desktop bridge.** All LLM requests, auto model discovery, multi-conversation history, custom `@skills`, Function Calling loops, cross-frame DOM automation, and native code editor read/write operations run natively inside one lightweight Chrome extension (`TabAgent-Lite-v1.3.0.zip`, **`98.38 KB`**, 35 modular files — also browsable directly in [`TabAgent-Lite/`](./TabAgent-Lite)). Just load the extension, configure your endpoint (or point it at local Ollama), and chat or automate any webpage with natural language.

> **Note on Preserved Previous Releases**: Earlier mainline packages `TabAgent-Lite-v1.2.0.zip` (`v1.2.0`) and `TabAgent-Lite.zip` (`v1.1.0` / Release `v2.1.0`), as well as the archived dual-process test build (`agentlimb-chrome-win7.zip`, `AgentLimb_Studio_Win7.exe`, and GitHub Release `v1.0.0`), remain preserved intact in this repository for users who need them.

---

## Table of Contents

- [Architecture & What's New](#architecture--whats-new)
- [Bilingual UI & Auto Locale Detection](#bilingual-ui--auto-locale-detection)
- [Demo / Windows 7 Installation Video](#demo--windows-7-installation-video)
- [Quick Start](#quick-start)
- [Verified Downloads & Checksums](#verified-downloads--checksums)
- [Project Layout](#project-layout)
- [Requirements](#requirements)
- [Built-in Tools & Execution Flow](#built-in-tools--execution-flow)
- [Troubleshooting & FAQ](#troubleshooting--faq)
- [Licensing & Archived Releases](#licensing--archived-releases)
- [Feedback & Acknowledgments](#feedback--acknowledgments)

---

## Architecture & What's New

### What's New in `v1.3.0`

- **Codex Minimal Engineering UI & Collapsible Drawers**: Redesigned the AI Workbench and Popup with a clean Design-Token layout — a slim left sidebar for **New Chat** and **Saved Conversations**, compact collapsible monospace tool-call cards, a centered floating composer, and right-side slide-over drawers for **Model Settings** and **Custom Skills** (collapsed by default; Settings auto-closes after saving).
- **Dual Modes — Chat vs. Control (`纯聊天 / 控制`)**: Switch between **Chat Mode** and **Control Mode** directly from the composer. Chat Mode sends **zero** browser tools, never injects `content.js`, and focuses on pure text/code dialogue with Markdown rendering and one-click code block copy.
- **Auto Model Discovery (`/models` & Ollama `/api/tags`)**: Enter a Base URL or `/chat/completions` endpoint and TabAgent-Lite derives `/models` (with automatic `/api/tags` fallback for local Ollama) via the Service Worker to bypass CORS, supporting dropdown selection, manual input fallback, and local caching.
- **Multi-Conversation Persistence & v1.2 Migration**: Create, switch, and delete multiple local conversations with automatic titles derived from the first user message, automatic tool-snapshot compaction before saving to `chrome.storage.local`, and seamless migration of v1.2 history.
- **Natural-Language Automatic Tab Control**: Removed the manual target-tab dropdown. In Control Mode, the live summary of controllable open tabs is injected per turn so the AI automatically matches, switches, or opens target tabs based on natural language.
- **Custom Skills & `@skill` Autocomplete (`read_skill`)**: Full local Skills CRUD manager with enable/disable toggles and JSON import/export backup. Type `@` in the composer for keyboard/mouse autocomplete and high-priority rule injection (mounted `@skill` badges); when not explicitly invoked, Control Mode exposes a lightweight enabled-skills directory plus the `read_skill` tool so the agent reads relevant skills before acting.
- **Full Modular Refactor & Expanded Bilingual i18n**: Split the codebase into a shared core (`protocol.js`, `storage.js`, `skills.js`, `conversations.js`), 4 background modules (`bg/`), and 6 pure UI modules (`ui/`), with `i18n.js` expanded to **176 symmetric EN/ZH entries** — while preserving all v1.2 strengths (zero external dependencies, cross-origin `iframe` penetration, native Monaco/CodeMirror/Ace editor R/W, 20s heartbeat keepalive, and strict Win7 Chrome 109 MV3 compatibility).

### `TabAgent-Lite` (`v1.3.0`) vs. Legacy `v1.0.0` Test Build

| Dimension | Legacy `v1.0.0` Test Build (Archived) | `TabAgent-Lite` Mainline (`v1.3.0`) |
|---|---|---|
| **Architecture** | Split dual-process (`AgentLimb_Studio_Win7.exe` + Chrome extension) | **Modular All-in-One pure browser MV3 extension** (`bg/` + `ui/` + shared core) |
| **Runtime Dependencies** | Python/PyInstaller EXE + local HTTP/SSE bridge | **Zero external dependencies** (pure HTML / CSS / Vanilla JS) |
| **Download Size** | `11.05 MB` combined (`EXE` + extension archive) | **`98.38 KB`** (`100,746` bytes, 35 packaged files) |
| **User Interface** | External desktop window + SidePanel fallback | **Codex minimal engineering UI**: slim history sidebar, collapsible Settings/Skills drawers, floating composer |
| **Operating Modes** | Browser control only | **Dual Mode (`Chat` pure text/Markdown vs. `Control` web automation)** |
| **Model & Conversation Mgmt** | Manual model typing, single session | **Auto `/models` + Ollama `/api/tags` discovery, multi-conversation persistence & compaction** |
| **Skills & Tab Routing** | Manual tab binding, no skill system | **Natural-language auto tab routing + Custom Skills CRUD, JSON backup, `@skill` autocomplete & `read_skill`** |
| **Frame & Editor Support** | Top frame / same-origin only | **Cross-origin `iframe` penetration (`allFrames`/`frameIds`) + native Monaco / CodeMirror 5 & 6 / Ace `code_editor` R/W** |
| **Browser Automation** | `chrome.debugger` (CDP — displays persistent debugging banner) | **`chrome.scripting.executeScript` on-demand injection + sky-blue highlight & click ripple (no banner)** |
| **Built-in Tools** | Basic single-frame actions | **11 complete tools** (`read_skill`, `read_page`, `click_element`, `input_text`, `read_editor_code`, `press_key`, `scroll_page`, `extract_text`, `navigate`, `wait`, `manage_tabs`) |
| **Language Support** | Chinese only | **Automatic EN / ZH detection (`_locales` + 176-key `i18n.js`) + manual switcher in Settings** |
| **Branding & License** | Upstream test naming & BSL 1.1 | **Independent `TabAgent-Lite` brand, custom vector icon, MIT License** |

### Engineered Specifically for Windows 7 & Chrome 109

1. **Zero Post-Chrome-109 API Errors**:
   - Strictly avoids `chrome.sidePanel` (Chrome 114+) and `chrome.runtime.getContexts` (Chrome 116+).
   - Uses `action.default_popup` for quick launch (`Open AI Workbench` / `Settings`), automatically tracking the most recently active regular webpage tab before opening `chat.html` in a dedicated tab.
2. **CORS-Free Direct Model Requests, Auto Model Discovery & Service Worker Keep-Alive**:
   - Configures `host_permissions: ["<all_urls>"]` so `bg/llm.js` issues LLM completions and `/models` (or Ollama `/api/tags`) discovery requests directly from the Service Worker without CORS blocks.
   - Maintains a `chrome.runtime.connect` port with a 20-second `PING` heartbeat so Chrome 109 does not suspend the Service Worker mid-task during long multi-step reasoning loops.
3. **Cross-Origin Multi-Frame & Background-Tab Execution**:
   - Avoids Chrome 109 incompatibilities with `scrollIntoView({ behavior: 'instant' })` by using `behavior: 'auto'`.
   - Injects `content.js` across `allFrames` and maps global `ref` IDs to exact `frameId` targets; a hybrid `rAF + setTimeout` `waitLayoutSettled` guard ensures scrolling, clicking, and typing complete reliably even when the target tab sits in the background.
4. **Native Code Editor Bridge, IME-Safe Input & Modern Framework Support**:
   - Bridges into Chrome's `MAIN` execution world via `chrome.scripting.executeScript({ world: 'MAIN' })` to invoke native Monaco, CodeMirror 5/6, and Ace editor instances directly, with `execCommand('insertText')` and synthetic `paste` fallbacks.
   - Uses `!e.isComposing` checks on the workspace composer so CJK Input Method Editor selection keys never trigger accidental early sends, and dispatches native prototype setters + full synthetic event chains for React, Vue, and `contenteditable` rich-text editors.

---

## Bilingual UI & Auto Locale Detection

Built into `TabAgent-Lite` via `_locales` + `i18n.js` (176 symmetric EN/ZH entries):

- **Automatic Detection (`Auto`)**: On first install, `i18n.js` (`TabAgentI18n`) checks Chrome's UI locale (`chrome.i18n.getUILanguage()` / `navigator.language`) alongside Chrome's native `_locales` bundles (`en`, `zh`, `zh_CN`, `zh_TW`).
  - **Non-Chinese browsers** -> launches directly in **English** (`default_locale: "en"`).
  - **Simplified or Traditional Chinese browsers (`zh*`)** -> automatically launches in **Chinese**.
- **Manual Override**: Inside **AI Workbench -> Model Settings**, users can switch between **`Auto`**, **`English`**, and **`中文`** at any time; the choice persists in `chrome.storage.local` under `tabagent_language` and updates both the Popup and AI Workbench immediately.

---

## Demo / Windows 7 Installation Video

Watch **TabAgent-Lite** installed and running directly on **Windows 7 (Chrome 109 MV3)** with zero Python/Node backend:

https://github.com/user-attachments/assets/5067a84b-75ba-452e-9141-eadf9d065bb9

---

## Quick Start

### 1. Download & Extract

1. Download **`TabAgent-Lite.zip`** from [**Releases (`v1.3.0`)**](https://github.com/860530hp-cyber/Win7-Browser-Agent/releases/tag/v1.3.0) (or **`TabAgent-Lite-v1.3.0.zip`** directly from this repository root).
2. Extract it into an **ASCII-only directory path** (avoid non-ASCII / CJK folder names to prevent Chrome Windows script-loading issues):
   ```text
   C:\TabAgent-Lite
   ```
   > **Tip**: Make sure you select the inner `TabAgent-Lite` folder that directly contains `manifest.json` when loading unpacked in Chrome.

### 2. Load into Chrome

1. Open Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the extracted `TabAgent-Lite` folder containing `manifest.json`.

### 3. Configure Language & LLM Provider

1. Click the **TabAgent-Lite** toolbar icon and choose **Open AI Workbench** or **Settings**.
2. Open the **Model Settings** drawer from the sidebar:
   - **Language**: Leave on `Auto` (browser-detected) or switch manually between `English` and `中文`.
   - **Quick Presets**: One-click templates for OpenAI, DeepSeek, Local Ollama, and Qwen.
   - **API URL**: Enter a full endpoint (e.g., `https://api.deepseek.com/v1/chat/completions`) or Base URL (auto-completes `/v1/chat/completions` and derives `/models`).
   - **API Key**: Your provider API key (optional / leave blank for local Ollama).
   - **Model Name**: Click **Fetch Models** to auto-discover available models from `/models` (or Ollama `/api/tags`) and pick from the dropdown, or type a model name manually.
   - **Max Steps**: Default is **`50`**; enter **`0`** or any number **greater than `50`** to enable **Unlimited** steps.
3. Click **Save Settings** (saved to `chrome.storage.local`; the drawer collapses automatically).

### 4. Switch Modes, Mount `@skills` & Run Tasks

1. Toggle between **Chat** (pure text & Markdown conversation, zero tab injection) and **Control** (browser automation with automatic natural-language tab routing) right in the floating composer.
2. Optionally manage reusable rules in the **Skills** drawer (create, edit, enable/disable, JSON import/export) and type `@` in the composer to autocomplete and mount skills explicitly.
3. Enter a natural-language prompt (`Enter` sends, `Shift + Enter` inserts a newline):
   - *"Switch to my GitHub tab, read the open page (including embedded iframes), and summarize key controls."*
   - *"Read the current code in the online Monaco/CodeMirror editor, fix the bug, and write the updated code back."*
   - *"`@my-skill` Navigate to https://example.com and extract the structured summary."*
4. Watch compact monospace tool-call cards in the AI Workbench while targeted DOM elements flash with a **sky-blue highlight and ripple indicator**. Click Stop at any time to abort cleanly.

---

## Verified Downloads & Checksums

Verify integrity after downloading directly from the repository root or the **Releases** page:

### Current Mainline Release (`v1.3.0`, Recommended)

| File | Description | Size | SHA-256 | MD5 |
|---|---|---|---|---|
| **`TabAgent-Lite-v1.3.0.zip`** *(Release asset: `TabAgent-Lite.zip`)* | **Pure MV3 All-in-One Extension (`v1.3.0`, 35 modular files, Codex UI, Dual Chat/Control Modes, Auto `/models`, Multi-Conversation, Custom `@skills`, Cross-Origin `iframe` + Code Editor R/W, Auto EN/ZH)** | `100,746` bytes (`98.38 KB`) | `A7AF1D676E756D2FA6C6E175D31BCA1E5D1626414C3AD35923969BB092625E6F` | `C90E4A82E0805740D25D29D2B345BA9D` |

> Unpacked `v1.3.0` source files are also browsable directly in [`TabAgent-Lite/`](./TabAgent-Lite).

### Previous & Archived Releases (Preserved Intact)

| File | Description | Size | SHA-256 | MD5 |
|---|---|---|---|---|
| `TabAgent-Lite-v1.2.0.zip` | Previous Pure MV3 Mainline (`v1.2.0`, 21 files, Cross-Origin `iframe` + Code Editor R/W, Auto EN/ZH) | `63,106` bytes (`61.63 KB`) | `66BAC5F797892182D9673A2841E7D0AB455FBEC84D5DBC7F1C77EA7814BE2D8E` | `BAA6DF705C9AE8ED5034BC2114D3A28D` |
| `TabAgent-Lite.zip` | Earlier Pure MV3 Mainline (`v1.1.0` / Release `v2.1.0`, 21 files, Auto EN/ZH) | `55,148` bytes (`53.86 KB`) | `1E37128775B4A7FB17E4C13E408BEC828696484E04E684DE96B37154E2E082D1` | `7AD7B1F91B29C779BDF58331F82B754C` |
| `agentlimb-chrome-win7.zip` | Archived legacy `v1.0.0` test Chrome MV3 extension (requires Studio EXE) | `1,831,202` bytes (`1.75 MB`) | `EFAB8D529DB627D8D3C774917C417AD864762B1314DBB9EC9EBFF16CD32161AC` | `E799DBDA58A50395047CBE4E7A33FACE` |
| `AgentLimb_Studio_Win7.exe` | Archived legacy `v1.0.0` Python 3.8 / PyInstaller Windows 7 desktop bridge | `9,748,752` bytes (`9.30 MB`) | `FA9BA44693091A963CBBCE544B859A3DFE5F22436489C60A633F670EA55F3A8B` | `14146DA24FD32F686E8A28841218482E` |

Verify locally in Windows PowerShell:

```powershell
Get-FileHash TabAgent-Lite-v1.3.0.zip -Algorithm SHA256
```

---

## Project Layout

Both the repository's [`TabAgent-Lite/`](./TabAgent-Lite) directory and `TabAgent-Lite-v1.3.0.zip` contain the same clean, self-contained 35-file modular vanilla extension structure:

```text
TabAgent-Lite/
├── manifest.json                 # MV3 manifest (v1.3.0, storage, activeTab, scripting, tabs, <all_urls>, default_locale: "en")
├── protocol.js                   # Shared constants: VERSION, MSG, STORAGE_KEYS, MODES, PRESETS
├── i18n.js                       # Shared EN/ZH runtime dictionary (176 symmetric keys) & auto locale detection
├── storage.js                    # Unified chrome.storage.local gateway, validation & v1.2 migration
├── skills.js                     # Custom Skills CRUD, JSON import/export & @skill parsing/autocomplete
├── conversations.js              # Multi-conversation CRUD, auto titles & tool-output compaction
├── background.js                 # MV3 Service Worker entry (loads bg/* via importScripts)
├── bg/
│   ├── llm.js                    # API & /models URL normalization, Ollama /api/tags fallback & LLM fetch
│   ├── prompts.js                # Bilingual Chat/Control prompts, skill injection, read_skill & tool schemas
│   ├── tabs-router.js            # Auto tab recency tracking, multi-frame injection & MAIN-world editor bridge
│   └── agent-loop.js             # Pure Chat mode runner & Control mode ReAct tool-calling loop
├── content.js                    # Injected frame script (v1.3.0): a11y tree, code_editor detector, overlay & DOM actions
├── chat.html / .css / .js        # Codex-style AI Workbench shell, Design-Token CSS & Single Source of Truth coordinator
├── ui/
│   ├── markdown.js               # Safe HTML escaping, Markdown & copyable code block renderer
│   ├── sidebar.js                # Left sidebar: New Chat, saved conversations & drawer triggers
│   ├── messages.js               # Topbar, welcome chips, mounted @skill badges & compact monospace tool cards
│   ├── composer.js               # Floating composer: Chat/Control toggle, @skill autocomplete & send/stop
│   ├── settings.js               # Collapsible Settings drawer: presets, model discovery dropdown + manual input
│   └── skills-drawer.js          # Collapsible Skills manager drawer: CRUD form, enable toggles & JSON import/export
├── popup.html / .css / .js       # Codex-style toolbar popup launcher
├── _locales/
│   ├── en/messages.json          # English localization strings
│   ├── zh/messages.json          # Chinese fallback localization strings
│   ├── zh_CN/messages.json       # Simplified Chinese localization strings
│   └── zh_TW/messages.json       # Traditional Chinese localization strings
├── icons/                        # Original cobalt SVG + 16/48/128 PNG icons
├── LICENSE                       # MIT License (applies to TabAgent-Lite)
├── README.md                     # Bundled extension reference
└── .gitignore
```

---

## Requirements

- **OS**: Windows 7 SP1 64-bit (KB2999226 / UCRT and SHA-2 code-signing updates recommended), plus full compatibility with Windows 10/11, macOS, and Linux
- **Browser**: Google Chrome `109.0.5414.120` (final official Windows 7 release) or any Chromium `88+` browser (Chrome, Edge, Brave, etc.)
- **LLM Endpoint**: Any service implementing OpenAI-compatible `/v1/chat/completions` (and Function Calling `tools` for Control Mode):
  - **Cloud**: OpenAI, DeepSeek, Qwen (DashScope OpenAI-compatible endpoint), SiliconFlow, etc.
  - **Local / Self-Hosted**: Ollama, LM Studio, vLLM (tool-capable models such as `qwen2.5` recommended for Control Mode)

---

## Built-in Tools & Execution Flow

```text
┌──────────────────────────┐    chrome.runtime.Port    ┌──────────────────────────┐
│ Codex AI Workbench Tab   │ ◀──── (live events) ────▶ │ Modular Service Worker   │
│ chat.html / chat.js / ui │    + 20s PING keepalive   │ background.js + bg/*     │
└──────────────────────────┘                           └──────────┬───────┬───────┘
                                                                  │       │
   fetch (<all_urls>, CORS-free: /chat/completions, /models) ─────┘       │ chrome.scripting.executeScript
                                  ▼                                       ▼ (Control Mode: allFrames + MAIN world)
                     ┌──────────────────────────┐            ┌──────────────────────────────┐
                     │ OpenAI-Compatible LLM    │            │ Auto-Routed Tab + All iframes│
                     │ OpenAI / DeepSeek /      │            │ content.js + MAIN bridge     │
                     │ Ollama / Qwen            │            │ (global refs + code_editor)  │
                     └──────────────────────────┘            └──────────────────────────────┘
```

| Tool | Capability |
|---|---|
| `read_skill` | *(New in v1.3.0)* Reads the full instructions of an enabled custom skill on demand from the lightweight skill directory before executing browser actions. |
| `read_page` | Scans top-level DOM, open Shadow DOM, and **same-origin & cross-origin `iframe`s** (`allFrames`), assigning unified global `ref` IDs, detecting Monaco / CodeMirror 5 & 6 / Ace editors as `code_editor` nodes, and redacting sensitive password/card values as `[redacted]`. |
| `click_element` | Routes to the exact `frameId` of target `ref` (or fallback CSS selector), scrolls into view, draws a highlight + click ripple, supports **single-click and double-click**, and waits for navigation settlement. |
| `input_text` | Writes into `<input>`, `<textarea>`, `<select>`, `contenteditable` rich-text editors, and online `code_editor` instances (via `MAIN`-world native editor APIs with `execCommand` / synthetic `paste` fallbacks), with optional `press_enter`. |
| `read_editor_code` | Reads complete, untruncated source code directly from detected Monaco, CodeMirror 5/6, or Ace `code_editor` instances (including inside cross-origin `iframe`s). |
| `press_key` | Sends keyboard shortcuts and special keys (`Enter`, `Escape`, `Tab`, `Ctrl+A`, etc.) to the active element or specified `ref` frame. |
| `scroll_page` | Scrolls the page, a specific scrollable container `ref`, or an embedded `iframe` up, down, to top, or to bottom. |
| `extract_text` | Extracts clean readable text from the page, a specific `ref` subtree, or an `iframe` without noisy markup. |
| `navigate` | Opens an `http/https` URL or runs `back` / `forward` / `reload`, returning updated page state once loaded. |
| `wait` | Pauses cleanly for asynchronous UI updates, animations, or network renders before the next tool step. |
| `manage_tabs` | Lists open tabs, switches active target tabs automatically from natural-language intent, opens new tabs, or closes tabs directly from the agent loop. |

---

## Troubleshooting & FAQ

| Issue | Cause | Fix |
|---|---|---|
| Chrome cannot load extension JS files on Windows | Extracted folder path contains non-ASCII / CJK characters (e.g., localized username folder), or outer wrapper folder was selected | Move `TabAgent-Lite` to an ASCII-only directory such as `C:\TabAgent-Lite` and select the inner folder containing `manifest.json` in `chrome://extensions`. |
| "Cannot inject script into restricted browser page" | Target tab is `chrome://`, `edge://`, Chrome Web Store, or `about:blank` | Switch to a standard `http/https` tab, ask the AI to open a URL with `navigate`, or toggle to **Chat Mode** for pure text Q&A. |
| Model request fails or stalls | Wrong endpoint URL, invalid key, or selected model does not support Function Calling (`tools`) | Verify OpenAI Chat Completions compatibility (or use **Fetch Models** to pick an available model); on local Ollama, pick a model with native tool-calling support for Control Mode. |
| Can external CLI agents (e.g., Codex / Claude Code) control this extension as an MCP server? | `TabAgent-Lite` embeds its own agent loop and connects *outbound* to LLM APIs rather than exposing an inbound MCP bridge | If you need an external MCP host driving Chrome over a local bridge, use a dual-process bridge architecture instead. |

---

## Licensing & Archived Releases

- **`TabAgent-Lite` Mainline ([`TabAgent-Lite/`](./TabAgent-Lite), `TabAgent-Lite-v1.3.0.zip`, `TabAgent-Lite-v1.2.0.zip`, `TabAgent-Lite.zip`)**: Rebuilt from scratch with zero external dependencies and custom icon artwork, licensed under the **MIT License** (see [`TabAgent-Lite/LICENSE`](./TabAgent-Lite/LICENSE)).
- **Archived Legacy Test Build (`v1.0.0`: `agentlimb-chrome-win7.zip` & `AgentLimb_Studio_Win7.exe`)**: Retained intact at the repository root and in GitHub Release `v1.0.0`. Derived from upstream work by [hooosberg/AgentLimb](https://github.com/hooosberg/AgentLimb), it remains governed by **Business Source License 1.1 (BSL 1.1)** (see root [`LICENSE`](./LICENSE)).

---

## Feedback & Acknowledgments

- Inspired by open-source browser automation concepts such as accessibility-ref indexing and client-side sensitive-field redaction.
- Bug reports and feature suggestions are welcome via GitHub Issues or email:
  - **Contact**: [`rntacwljomxmxik@suiemail.com`](mailto:rntacwljomxmxik@suiemail.com)
