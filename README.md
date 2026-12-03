# Win7-Browser-Agent (TabAgent-Lite)

[![Platform](https://img.shields.io/badge/Platform-Windows%207%20SP1%20x64%2B-0078D6?style=flat-square)](#requirements)
[![Chrome](https://img.shields.io/badge/Chrome-109%2B%20(MV3)-2563EB?style=flat-square)](#requirements)
[![Architecture](https://img.shields.io/badge/Architecture-All--in--One%20Pure%20Extension-0EA5E9?style=flat-square)](#architecture--whats-new)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero%20(No%20Node%20%2F%20No%20Python)-16A34A?style=flat-square)](#architecture--whats-new)
[![i18n](https://img.shields.io/badge/Language-Auto%20EN%20%2F%20%E4%B8%AD%E6%96%87-7C3AED?style=flat-square)](#bilingual-ui--auto-locale-detection)
[![License](https://img.shields.io/badge/License-MIT%20(TabAgent--Lite)-2563EB?style=flat-square)](#licensing--archived-releases)

🌐 **English** | [简体中文](./README.zh-CN.md)

> **Turn Chrome 109 on Windows 7 (and any Chromium 88+ browser) into an autonomous AI web agent — packed into one zero-dependency `53.86 KB` Manifest V3 extension with automatic English / Chinese UI.**

**Win7-Browser-Agent (`TabAgent-Lite`)** is an open-source, pure-browser AI automation agent engineered specifically for legacy environments — most notably **Google Chrome 109 (`109.0.5414.120`), the final official release for Windows 7** — while working seamlessly across Windows 10/11, macOS, and Linux.

Most modern Chrome AI extensions break immediately on Windows 7 because they rely on newer Manifest V3 APIs such as `chrome.sidePanel` (Chrome 114+) or require bulky local Python/Node.js servers. **`TabAgent-Lite` eliminates the entire desktop bridge.** All LLM requests, Function Calling loops, and DOM automation run natively inside one lightweight Chrome extension (`TabAgent-Lite.zip`, **`53.86 KB`**, 21 files). Just load the extension, drop in an API key (or point it at local Ollama), and automate any web page with natural language.

> **Note on Archived `v1.0.0` Test Release**: The earlier dual-process test build (`agentlimb-chrome-win7.zip`, `AgentLimb_Studio_Win7.exe`, and GitHub Release `v1.0.0`) remains preserved intact in this repository and will **not** be deleted for users who still need the legacy bridge mode.

---

## Table of Contents

- [Architecture & What's New](#architecture--whats-new)
- [Bilingual UI & Auto Locale Detection](#bilingual-ui--auto-locale-detection)
- [Verified Downloads & Checksums](#verified-downloads--checksums)
- [Project Layout](#project-layout)
- [Requirements](#requirements)
- [Quick Start](#quick-start)
- [Built-in Tools & Execution Flow](#built-in-tools--execution-flow)
- [Troubleshooting & FAQ](#troubleshooting--faq)
- [Licensing & Archived Releases](#licensing--archived-releases)
- [Feedback & Acknowledgments](#feedback--acknowledgments)

---

## Architecture & What's New

### `TabAgent-Lite` (v1.1.0 / Release `v2.1.0`) vs. Legacy `v1.0.0` Test Build

| Dimension | Legacy `v1.0.0` Test Build (Archived) | `TabAgent-Lite` Mainline (`v1.1.0` / Release `v2.1.0`) |
|---|---|---|
| **Architecture** | Split dual-process (`AgentLimb_Studio_Win7.exe` + Chrome extension) | **All-in-One pure browser MV3 extension** |
| **Runtime Dependencies** | Python/PyInstaller EXE + local HTTP/SSE bridge | **Zero external dependencies** (pure HTML / CSS / Vanilla JS) |
| **Download Size** | `11.05 MB` combined (`EXE` + extension archive) | **`53.86 KB`** (`55,148` bytes, 21 packaged files) |
| **User Interface** | External desktop window + SidePanel fallback | **Popup quick launcher + ChatGPT-style dedicated AI Workbench tab** |
| **Browser Automation** | `chrome.debugger` (CDP — displays persistent debugging banner) | **`chrome.scripting.executeScript` on-demand injection + sky-blue highlight & click ripple (no banner)** |
| **Language Support** | Chinese only | **Automatic EN / ZH detection (`_locales` + `i18n.js`) + manual switcher in Settings** |
| **Step Budget Control** | Fixed step cap | **Default `50` steps per turn; enter `0` or `> 50` for Unlimited mode** |
| **Long Context Guard** | Standard history forwarding | **Automatic older snapshot compaction to prevent token overflow** |
| **Branding & License** | Upstream test naming & BSL 1.1 | **Independent `TabAgent-Lite` brand, custom vector icon, MIT License** |

### Engineered Specifically for Windows 7 & Chrome 109

1. **Zero Post-Chrome-109 API Errors**:
   - Strictly avoids `chrome.sidePanel` (Chrome 114+) and `chrome.runtime.getContexts` (Chrome 116+).
   - Uses `action.default_popup` for quick launch (`Open AI Workbench` / `Settings`), automatically captures the active target webpage tab before opening `chat.html` in a dedicated tab.
2. **CORS-Free Direct Model Requests & Service Worker Keep-Alive**:
   - Configures `host_permissions: ["<all_urls>"]` so `background.js` issues `fetch` calls directly from the extension Service Worker — connecting natively to OpenAI, DeepSeek, Qwen (DashScope), SiliconFlow, or LAN/local Ollama without CORS blocks.
   - Maintains a `chrome.runtime.connect` port with a 20-second `PING` heartbeat so Chrome 109 does not suspend the Service Worker mid-task during long multi-step reasoning loops.
3. **Background-Tab Reliable DOM Execution**:
   - Avoids Chrome 109 incompatibilities with `scrollIntoView({ behavior: 'instant' })` by using `behavior: 'auto'`.
   - When the AI Workbench tab (`chat.html`) stays in focus, target tabs sit in the background where browsers throttle `requestAnimationFrame`. A hybrid `rAF + setTimeout` `waitLayoutSettled` guard ensures scrolling, clicking, and typing complete cleanly without hanging.
4. **IME-Safe Input & Modern Framework Support**:
   - Uses `!e.isComposing` checks on the workspace composer so CJK Input Method Editor selection keys never trigger accidental early sends.
   - `content.js` injects text via cross-`iframe`-safe native `HTMLInputElement.prototype` / `HTMLTextAreaElement.prototype` value setters and dispatches full synthetic event chains compatible with React and Vue controlled forms.

---

## Bilingual UI & Auto Locale Detection

New in **extension `v1.1.0` (`v2.1.0` GitHub Release)**:

- **Automatic Detection (`Auto`)**: On first install, `i18n.js` (`TabAgentI18n`) checks Chrome's UI locale (`chrome.i18n.getUILanguage()` / `navigator.language`) alongside Chrome's native `_locales` bundles (`en`, `zh`, `zh_CN`, `zh_TW`).
  - **Non-Chinese browsers** -> launches directly in **English** (`default_locale: "en"`).
  - **Simplified or Traditional Chinese browsers (`zh*`)** -> automatically launches in **Chinese**.
- **Manual Override**: Inside **AI Workbench -> Settings**, users can switch between **`Auto`**, **`English`**, and **`中文`** at any time; the choice persists in `chrome.storage.local` under `tabagent_language` and updates both the Popup and AI Workbench immediately.

---

## Verified Downloads & Checksums

Verify integrity after downloading directly from the repository root or the **Releases** page:

### Current Mainline Release (Recommended)

| File | Description | Size | SHA-256 | MD5 |
|---|---|---|---|---|
| **`TabAgent-Lite.zip`** | **Pure MV3 All-in-One Extension (`v1.1.0` / Release `v2.1.0`, 21 files, Auto EN/ZH)** | `55,148` bytes (`53.86 KB`) | `1E37128775B4A7FB17E4C13E408BEC828696484E04E684DE96B37154E2E082D1` | `7AD7B1F91B29C779BDF58331F82B754C` |

### Archived Legacy `v1.0.0` Test Release (Preserved Intact)

| File | Description | Size | SHA-256 | MD5 |
|---|---|---|---|---|
| `agentlimb-chrome-win7.zip` | Legacy test Chrome MV3 extension (requires Studio EXE) | `1,831,202` bytes (`1.75 MB`) | `EFAB8D529DB627D8D3C774917C417AD864762B1314DBB9EC9EBFF16CD32161AC` | `E799DBDA58A50395047CBE4E7A33FACE` |
| `AgentLimb_Studio_Win7.exe` | Legacy Python 3.8 / PyInstaller Windows 7 desktop bridge | `9,748,752` bytes (`9.30 MB`) | `FA9BA44693091A963CBBCE544B859A3DFE5F22436489C60A633F670EA55F3A8B` | `14146DA24FD32F686E8A28841218482E` |

Verify locally in Windows PowerShell:

```powershell
Get-FileHash TabAgent-Lite.zip -Algorithm SHA256
```

---

## Project Layout

Extracting `TabAgent-Lite.zip` reveals a clean, self-contained 21-file vanilla extension structure:

```text
TabAgent-Lite/
├── manifest.json                 # MV3 config (storage, activeTab, scripting, tabs, <all_urls>, default_locale: "en")
├── i18n.js                       # Shared EN/ZH runtime i18n helper (auto locale + tabagent_language override)
├── background.js                 # Service Worker: CORS-free LLM fetch, tool schemas & agent loop
├── content.js                    # Injected script: a11y/interactive tree, highlighting & DOM actions
├── popup.html / .css / .js       # Toolbar popup ("Open AI Workbench" & "Settings")
├── chat.html / .css / .js        # Dedicated ChatGPT-style AI Workbench tab & configuration sidebar
├── _locales/
│   ├── en/messages.json          # English localization strings
│   ├── zh/messages.json          # Chinese fallback localization strings
│   ├── zh_CN/messages.json       # Simplified Chinese localization strings
│   └── zh_TW/messages.json       # Traditional Chinese mapped localization strings
├── icons/                        # Original cobalt SVG + 16/48/128 PNG icons
├── LICENSE                       # MIT License (applies to TabAgent-Lite)
├── README.md                     # Bundled extension reference
└── .gitignore
```

---

## Requirements

- **OS**: Windows 7 SP1 64-bit (KB2999226 / UCRT and SHA-2 code-signing updates recommended), plus full compatibility with Windows 10/11, macOS, and Linux
- **Browser**: Google Chrome `109.0.5414.120` (final official Windows 7 release) or any Chromium `88+` browser (Chrome, Edge, Brave, etc.)
- **LLM Endpoint**: Any service implementing OpenAI-compatible `/v1/chat/completions` with Function Calling (`tools`):
  - **Cloud**: OpenAI, DeepSeek, Qwen (DashScope OpenAI-compatible endpoint), SiliconFlow, etc.
  - **Local / Self-Hosted**: Ollama, LM Studio, vLLM (tool-capable models such as `qwen2.5` recommended)

---

## Quick Start

### 1. Download & Extract

1. Download **`TabAgent-Lite.zip`** from this repository or the **Releases** page.
2. Extract it into an **ASCII-only directory path** (avoid non-ASCII / CJK folder names to prevent Chrome Windows script-loading issues):
   ```text
   C:\TabAgent-Lite
   ```

### 2. Load into Chrome

1. Open Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the extracted `TabAgent-Lite` folder containing `manifest.json`.

### 3. Configure Language & LLM Provider

1. Click the **TabAgent-Lite** toolbar icon and choose **Open AI Workbench** or **Settings**.
2. Configure the left-hand Settings panel:
   - **Language**: Leave on `Auto` (browser-detected) or switch manually between `English` and `中文`.
   - **Quick Presets**: One-click templates for OpenAI, DeepSeek, Local Ollama, and Qwen.
   - **API URL**: Enter a full endpoint (e.g., `https://api.deepseek.com/v1/chat/completions`) or Base URL (auto-completes `/v1/chat/completions`).
   - **API Key**: Your provider API key (optional / leave blank for local Ollama).
   - **Model Name**: e.g., `gpt-4o-mini`, `deepseek-chat`, `qwen2.5:7b`.
   - **Max Steps**: Default is **`50`**; enter **`0`** or any number **greater than `50`** to enable **Unlimited** steps.
3. Click **Save Settings** (persisted in `chrome.storage.local`).

### 4. Pick a Target Tab & Run Tasks

1. Confirm your target page under the target tab selector (auto-selects the most recent regular webpage, or let the AI open URLs with `navigate`).
2. Enter a natural-language prompt (`Enter` sends, `Shift + Enter` inserts a newline):
   - *"Read this page, summarize the key information, and list clickable controls."*
   - *"Navigate to https://example.com, search for documentation, and inspect the first result."*
   - *"Inspect the form fields on this page, fill them in, and submit."*
3. Watch live tool execution cards in the AI Workbench while targeted DOM elements flash with a **sky-blue highlight and ripple indicator**. Click Stop at any time to abort cleanly.

---

## Built-in Tools & Execution Flow

```text
┌──────────────────────────┐    chrome.runtime.Port    ┌──────────────────────────┐
│ Dedicated Workspace Tab  │ ◄──── (live events) ────► │     Service Worker       │
│ chat.html / chat.js      │     + 20s PING keepalive  │     background.js        │
└──────────────────────────┘                           └──────────┬───────┬───────┘
                                                                  │       │
          fetch (<all_urls> host_permissions, CORS-free) ─────────┘       │ chrome.scripting
                                  ▼                                       ▼ .executeScript
                     ┌──────────────────────────┐            ┌──────────────────────────┐
                     │  OpenAI-Compatible LLM   │            │   Target Web Page DOM    │
                     │  OpenAI / DeepSeek /     │            │   content.js             │
                     │  Ollama / Qwen           │            │  (a11y refs + visual UI) │
                     └──────────────────────────┘            └──────────────────────────┘
```

| Tool | Capability |
|---|---|
| `read_page` | Extracts interactive elements (across same-origin `iframe`s and open Shadow DOM) with stable `ref` IDs, page title, URL, scroll position, and text digest; sensitive password/card fields are automatically redacted as `[redacted]`. |
| `click_element` | Scrolls the target `ref` (or fallback CSS selector) to viewport center, draws a highlight + click ripple, dispatches complete Pointer/Mouse events, and waits for page load if navigation triggers. |
| `input_text` | Writes into `<input>`, `<textarea>`, `<select>`, or `contenteditable` targets via native prototype setters (React/Vue friendly), with optional `press_enter` submission. |
| `navigate` | Opens an `http/https` URL or runs `back` / `forward` / `reload`, returning updated page state once loaded. |
| `scroll_page` | Scrolls up, down, to top, or to bottom so the agent can inspect off-screen content. |

---

## Troubleshooting & FAQ

| Issue | Cause | Fix |
|---|---|---|
| Chrome cannot load extension JS files on Windows | Extracted folder path contains non-ASCII / CJK characters (e.g., localized username folder) | Move `TabAgent-Lite` to an ASCII-only directory such as `C:\TabAgent-Lite` and reload in `chrome://extensions`. |
| "Cannot inject script into restricted browser page" | Target tab is `chrome://`, `edge://`, Chrome Web Store, or `about:blank` | Switch to a standard `http/https` tab or ask the AI to open a URL with `navigate`. |
| Model request fails or stalls | Wrong endpoint URL, invalid key, or selected model does not support Function Calling (`tools`) | Verify OpenAI Chat Completions compatibility; on local Ollama, pick a model with native tool-calling support. |
| Can external CLI agents (e.g., Codex / Claude Code) control this extension as an MCP server? | `TabAgent-Lite` embeds its own agent loop and connects *outbound* to LLM APIs rather than exposing an inbound MCP bridge | If you need an external MCP host driving Chrome over a local bridge, use a dual-process bridge architecture instead. |

---

## Licensing & Archived Releases

- **`TabAgent-Lite` Mainline (`TabAgent-Lite.zip`)**: Rebuilt from scratch with zero external dependencies and custom icon artwork, licensed under the **MIT License** (see the `LICENSE` file packaged inside `TabAgent-Lite.zip`).
- **Archived Legacy Test Build (`v1.0.0`: `agentlimb-chrome-win7.zip` & `AgentLimb_Studio_Win7.exe`)**: Retained intact at the repository root and in GitHub Release `v1.0.0`. Derived from upstream work by [hooosberg/AgentLimb](https://github.com/hooosberg/AgentLimb), it remains governed by **Business Source License 1.1 (BSL 1.1)** (see root [`LICENSE`](./LICENSE)).

---

## Feedback & Acknowledgments

- Inspired by open-source browser automation concepts such as accessibility-ref indexing and client-side sensitive-field redaction.
- Bug reports and feature suggestions are welcome via GitHub Issues or email:
  - **Contact**: [`rntacwljomxmxik@suiemail.com`](mailto:rntacwljomxmxik@suiemail.com)
