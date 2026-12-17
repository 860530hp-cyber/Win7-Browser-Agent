# TabAgent-Lite (v1.3.0)

A lightweight **All-in-One browser-side AI workbench & web automation agent** engineered for **Windows 7 Chrome 109 (Manifest V3)** and modern Chromium browsers.  
Zero build step, zero npm dependencies, and no Python/Node local bridge server required—just load the extension, configure your LLM API, and chat or automate any webpage (including cross-origin iframes and online code editors) with natural language and custom `@skills`.

一个专为 **Windows 7 最终官方版 Chrome 109（Manifest V3）** 优化的**纯浏览器端 All-in-One AI 工作台与网页智能体扩展**。零构建、零外部依赖、无需 Python 或 Node.js 本地服务，安装并填入大模型接口即可进行纯文本对话或全自动操控任意网页（含跨域 iframe、在线代码编辑器与 `@技能` 系统）。

---

## What's New in v1.3.0 / v1.3.0 核心升级

- **Codex Minimal Engineering UI / Codex 极简工程风重构**：
  - Clean Design-Token CSS architecture with a slim left sidebar (**New Chat**, **Saved Conversations**, **Skills**, **Model Settings**), minimalist top status bar, compact monospace collapsible tool-call cards, and a centered floating composer.
  - **Model Settings** and **Custom Skills** live in collapsible slide-over drawers (collapsed by default; Settings auto-closes after saving).
- **Dual Modes: Chat vs Control / 纯聊天模式与控制模式双态切换**：
  - **Chat Mode (`聊天模式`)**: Pure text & code conversation—sends **zero** browser tools, never injects `content.js`, and never touches browser tabs.
  - **Control Mode (`控制模式`)**: Full browser automation ReAct loop with cross-origin iframe penetration and native code editor APIs.
- **Auto Model Discovery / 自动拉取模型列表**：
  - Enter a Base URL or `/chat/completions` endpoint and TabAgent-Lite derives `/models` (with automatic `/api/tags` fallback for local Ollama) via the Service Worker to bypass CORS.
  - Supports both dropdown selection and manual text input fallback without blocking configuration saves.
- **Multi-Conversation Persistence / 多对话本地持久化**：
  - Create, switch, and delete local conversations with automatic titles derived from your first message and automatic tool-output compaction before saving to `chrome.storage.local`.
- **Natural-Language Automatic Tab Control / 移除手动选页，自然语言自动控制**：
  - No manual target-tab dropdown! In Control Mode, the live summary of controllable open tabs is injected per turn so the AI automatically switches to matching tabs via `manage_tabs`, opens new tabs when needed, or acts on the most recently active webpage tab.
- **Custom Skills & `@skill` Invocation / 自定义技能与 `@技能名称` 补全**：
  - Full CRUD manager with enable/disable toggles and JSON import/export backup.
  - Type `@` in the composer for keyboard-navigable autocomplete (`↑` / `↓` / `Enter`) and explicit high-priority rule injection (displayed as mounted `@skill` badges).
  - Control Mode also exposes a lightweight enabled-skills directory and the `read_skill` tool so the agent reads relevant skills before acting even without explicit `@`.
- **Inherited Core Strengths / 完整保留 v1.2.0 核心能力**：
  - Cross-origin iframe penetration (`allFrames` + unified global `ref` registry), native **Monaco / CodeMirror 5 / CodeMirror 6 / Ace** code editor reading & writing via `MAIN` world, 20s `chrome.runtime.Port` heartbeat keepalive, automatic bilingual UI (`en` / `zh`), and strict Chrome 109 MV3 compatibility (no `chrome.sidePanel`, no `chrome.runtime.getContexts`, no `scrollIntoView({ behavior: 'instant' })`).

---

## Modular Architecture / 目录结构

```text
TabAgent-Lite/
├── _locales/                 # Chrome extension locale bundles (en / zh_CN / zh_TW / zh)
├── icons/                    # Extension icons (16 / 48 / 128 / svg)
├── bg/                       # Background Service Worker layers (loaded via importScripts)
│   ├── llm.js                # API & /models URL normalization, Ollama /api/tags fallback, LLM fetch
│   ├── prompts.js            # Bilingual Chat/Control prompts, skill injection, read_skill & tool schemas
│   ├── tabs-router.js        # Auto tab recency tracking, multi-frame injection, MAIN-world editor bridge
│   └── agent-loop.js         # Pure Chat mode runner & Control mode ReAct tool-calling loop
├── ui/                       # Pure DOM renderers & event bindings (zero storage/network logic)
│   ├── markdown.js           # Safe HTML escaping, Markdown & copyable code block renderer
│   ├── sidebar.js            # Left sidebar: New Chat, conversation list, drawer triggers
│   ├── messages.js           # Topbar, welcome chips, mounted skill tags & monospace tool cards
│   ├── composer.js           # Floating composer: Chat/Control toggle, @skill autocomplete, send/stop
│   ├── settings.js           # Collapsible Settings drawer: presets, model picker + manual input
│   └── skills-drawer.js      # Skills manager drawer: CRUD form, enable toggles, JSON import/export
├── manifest.json             # MV3 manifest (v1.3.0, default_locale: en)
├── protocol.js               # Shared constants: VERSION, MSG, STORAGE_KEYS, MODES, PRESETS
├── i18n.js                   # Shared bilingual dictionary & browser language detection
├── storage.js                # Unified chrome.storage.local gateway, validation & v1.2 migration
├── skills.js                 # Skills CRUD, JSON import/export & @skill parsing/autocomplete logic
├── conversations.js          # Multi-conversation CRUD, title generation & tool output compaction
├── background.js             # MV3 Service Worker entry (CONTENT_SCRIPT_VERSION = '1.3.0')
├── content.js                # Injected frame script (v1.3.0): a11y tree, code editors, overlay, actions
├── chat.html / chat.css      # Codex-style AI Workbench shell & Design Token stylesheet
├── chat.js                   # Workbench coordinator: Single Source of Truth store & Port keepalive
├── popup.html / css / js     # Codex-style popup launcher
├── LICENSE                   # MIT License
└── README.md
```

---

## Quick Start / 快速使用

1. Open `chrome://extensions/` in Chrome 109 (Windows 7) or any modern Chromium browser.
2. Enable **Developer mode** (`开发者模式`), click **Load unpacked** (`加载已解压的扩展程序`), and select the `TabAgent-Lite` folder.
3. Click the **TabAgent-Lite** toolbar icon → **Open AI Workbench** (or **Settings**).
4. In **Model Settings**, pick a preset or enter your **API URL** & **API Key** (optional for local Ollama), click **Fetch Models** (or type a model name manually), and click **Save Settings**.
5. Toggle **Chat** or **Control** in the composer, optionally type `@` to invoke custom skills, and send your instruction.

---

## License / 开源协议

Licensed under the [MIT License](./LICENSE).
