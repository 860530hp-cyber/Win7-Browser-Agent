# TabAgent-Lite (v1.2.0)

A lightweight **All-in-One browser-side AI web automation agent** built for **Windows 7 Chrome 109 (Manifest V3)** and modern Chromium browsers.  
No Python, no Node.js, and no local bridge server required—just install the extension, enter your LLM API key, and control any webpage (including cross-origin iframes and online code editors) using natural language.

一个专为 **Windows 7 最终官方版 Chrome 109（Manifest V3）** 优化的**纯浏览器端 All-in-One AI 网页智能体扩展**。无需 Python 或 Node.js 后台服务，安装并填入 API Key 即可用自然语言全自动操控网页（含跨域 iframe 与在线代码编辑器）。

---

## Key Features / 核心特性

- **Cross-Origin Iframe Penetration / 全帧跨域 iframe 穿透 (v1.2.0)**：
  - Uses MV3 `chrome.scripting.executeScript({ allFrames: true / frameIds })` with a unified global `ref` registry so `read_page`, `click_element`, `input_text`, `press_key`, `scroll_page`, and `extract_text` work seamlessly across nested and cross-origin iframes.
- **Native Online Code Editor Support / 在线代码编辑器原生读写 (v1.2.0)**：
  - Automatically detects **Monaco Editor**, **CodeMirror 5**, **CodeMirror 6**, and **Ace Editor** as `code_editor` elements (even inside cross-origin iframes).
  - Writes and reads complete source code directly via Chrome `MAIN`-world native editor APIs (`executeEdits` / `setValue` / `dispatch`), with automatic `execCommand('insertText')` + synthetic `paste` fallbacks.
- **Complete Browser Agent Toolset / 完整浏览器智能体工具集**：
  - `read_page`, `click_element` (click/double-click), `input_text`, `read_editor_code`, `press_key` (shortcuts & special keys), `scroll_page` (page/container/iframe), `extract_text`, `navigate`, `wait`, and `manage_tabs` (list/switch/open/close tabs).
- **Automatic Bilingual UI / 中英文自动检测与手动切换**：
  - Automatically detects your browser UI language on install: **Simplified/Traditional Chinese (`zh*`) → Chinese UI**, all other languages → **English UI**, plus a manual **Language** selector in **Settings**.
- **Zero External Dependencies / 零外部依赖**：Pure HTML / CSS / Vanilla JS running end-to-end inside the extension.
- **Chrome 109 MV3 Compatible / 深度兼容 Windows 7 Chrome 109**：
  - Does not use `chrome.sidePanel` (Chrome 114+), `chrome.runtime.getContexts` (Chrome 116+), or `scrollIntoView({ behavior: 'instant' })` (Chrome 113+).
  - Uses Popup + standalone AI Workbench tab (`chat.html`) with persistent `chrome.runtime.Port` + 20s heartbeat keepalive.
- **CORS Bypass via Service Worker**：`host_permissions: ["<all_urls>"]` allows `background.js` to fetch DeepSeek, OpenAI, Qwen DashScope, or local Ollama/LM Studio directly.
- **Flexible Step Limits / 灵活步数控制**：Default **50** steps per turn; entering **`> 50` or `0`** enables **Unlimited** mode with automatic context folding for long runs.

---

## Structure / 目录结构

```text
TabAgent-Lite/
├── _locales/              # Chrome extension locale bundles (en / zh_CN / zh_TW / zh)
├── manifest.json          # MV3 manifest (v1.2.0, default_locale: en)
├── i18n.js                # Shared auto-detection & bilingual dictionary
├── background.js          # Service Worker: LLM fetch, multi-frame router, MAIN-world editor bridge, agent loop
├── content.js             # Injected frame script: a11y tree, code editor detector, highlight overlay, actions
├── popup.html / css / js  # Extension popup launcher
├── chat.html / css / js   # Standalone AI workbench & settings tab
├── icons/                 # Custom vector & PNG icons (16 / 48 / 128)
├── LICENSE                # MIT License
└── README.md
```

---

## Quick Start / 快速使用

1. Extract `TabAgent-Lite.zip` to an ASCII-only directory (e.g., `C:\TabAgent-Lite`).
2. Open `chrome://extensions/`, enable **Developer mode**, click **Load unpacked**, and select `TabAgent-Lite`.
3. Click the **TabAgent-Lite** toolbar icon → **Open AI Workbench** (or **Settings**).
4. Configure your **Language**, **API URL**, **API Key** (optional for local Ollama), **Model Name**, and **Max Steps**, then click **Save Settings**.
5. Pick a target tab and send your instruction.

---

## License / 开源协议

Licensed under the [MIT License](./LICENSE).
