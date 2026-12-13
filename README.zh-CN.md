# Win7-Browser-Agent (TabAgent-Lite)

[![Version](https://img.shields.io/badge/Version-v1.2.0-2563EB?style=flat-square)](https://github.com/860530hp-cyber/Win7-Browser-Agent/releases/tag/v1.2.0)
[![Platform](https://img.shields.io/badge/Platform-Windows%207%20SP1%20x64%2B-0078D6?style=flat-square)](#环境要求)
[![Chrome](https://img.shields.io/badge/Chrome-109%2B%20(MV3)-2563EB?style=flat-square)](#环境要求)
[![Architecture](https://img.shields.io/badge/Architecture-All--in--One%20Pure%20Extension-0EA5E9?style=flat-square)](#核心架构与-v120-更新内容)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero%20(No%20Node%20%2F%20No%20Python)-16A34A?style=flat-square)](#核心架构与-v120-更新内容)
[![i18n](https://img.shields.io/badge/Language-Auto%20EN%20%2F%20%E4%B8%AD%E6%96%87-7C3AED?style=flat-square)](#自动中英文切换与界面国际化)
[![License](https://img.shields.io/badge/License-MIT%20(TabAgent--Lite)-2563EB?style=flat-square)](#开源协议与历史版本归档)

🌐 [English](./README.md) | **简体中文**

> **Windows 7 (Chrome 109) 纯浏览器端 All-in-One AI 网页智能体扩展 · 跨域 `iframe` 穿透 · 在线代码编辑器原生读写 · 零 Python/Node 后台 · 自动中英双语切换**

**Win7-Browser-Agent（`TabAgent-Lite`）** 是专为老旧系统环境（特别是 **Windows 7 最终官方版 Google Chrome `109.0.5414.120`**）打造的开源纯浏览器端 AI 网页智能体，同时完美兼容 Windows 10 / 11、macOS 与 Linux 上的现代 Chromium 浏览器。

现代 AI 浏览器扩展在 Windows 7 上往往因依赖 Chrome 114+ 的 `chrome.sidePanel` API 或笨重的 Python / Node.js 桌面服务而无法运行。**`TabAgent-Lite` 彻底消除了本地后台与桥接服务**：大模型直连、Function Calling 决策循环、全帧跨域 DOM 操控与在线代码编辑器原生读写全部封装进一个仅 **`61.63 KB`** 的轻量 MV3 扩展包（`TabAgent-Lite-v1.2.0.zip`，共 21 个文件；解包源码亦可在仓库 [`TabAgent-Lite/`](./TabAgent-Lite) 目录直接浏览）。无需配置 Python/Node 环境，加载扩展并填入 API Key（或指向本地 Ollama）即可用自然语言全自动操控任意网页。

> **历史版本保留说明**：早期主线包 `TabAgent-Lite.zip`（`v1.1.0` / Release `v2.1.0`）以及早期双端测试版（`agentlimb-chrome-win7.zip`、`AgentLimb_Studio_Win7.exe` 与 `v1.0.0` Release）均完整保留在仓库中，不会被删除。

---

## 目录

- [核心架构与 v1.2.0 更新内容](#核心架构与-v120-更新内容)
- [自动中英文切换与界面国际化](#自动中英文切换与界面国际化)
- [Demo / Windows 7 安装演示视频](#demo--windows-7-安装演示视频)
- [快速安装与使用](#快速安装与使用)
- [文件下载与校验值](#文件下载与校验值)
- [项目目录结构](#项目目录结构)
- [环境要求](#环境要求)
- [内置工具集与执行流程](#内置工具集与执行流程)
- [常见问题与排查](#常见问题与排查)
- [开源协议与历史版本归档](#开源协议与历史版本归档)
- [反馈与致谢](#反馈与致谢)

---

## 核心架构与 v1.2.0 更新内容

### `v1.2.0` 核心升级亮点

- **全帧跨域 `iframe` 穿透**：通过 MV3 `chrome.scripting.executeScript` 的 `allFrames` / `frameIds` 能力与统一全局 `ref` 路由表，彻底打通同源及跨域嵌套 `iframe`，修复跨域 `iframe` 内页面元素无法读取与写入的问题。
- **在线代码编辑器原生读写**：自动识别 **Monaco Editor**、**CodeMirror 5/6**、**Ace Editor** 为 `code_editor` 节点（即使位于跨域 `iframe` 内也能精准识别），优先通过 Chrome `MAIN` 世界原生编辑器 API（`executeEdits` / `setValue` / `dispatch`）读写完整源码（附带 `execCommand('insertText')` / 合成 `paste` 自动兜底），并全面优化 `contenteditable` 富文本输入体验。
- **完整浏览器智能体工具集（10 项工具 · 零新增权限）**：新增 `read_editor_code`、`press_key`、`extract_text`、`wait`、`manage_tabs` 五大工具，并增强 `click_element`（支持双击）与 `scroll_page`（支持指定滚动容器 / `iframe` 滚动）；全程保持 **Windows 7 Chrome 109 MV3** 深度兼容，**零新增扩展权限**。

### `TabAgent-Lite`（`v1.2.0`）与早期 `v1.0.0` 测试版对比

| 维度 | 早期 `v1.0.0` 测试版（已归档） | `TabAgent-Lite` 当前主线（`v1.2.0`） |
|---|---|---|
| **架构形态** | 双端分离（`AgentLimb_Studio_Win7.exe` + Chrome 扩展） | **纯浏览器端 All-in-One MV3 扩展** |
| **运行依赖** | Python / PyInstaller 桌面端 + 本地 HTTP/SSE 桥接 | **零外部依赖**（纯 HTML / CSS / Vanilla JS） |
| **下载体积** | 合计 `11.05 MB`（EXE + 扩展包） | **`61.63 KB`**（`63,106` 字节，21 个文件） |
| **交互界面** | 外部桌面窗口 + 侧边栏兼容层 | **Popup 快速启动器 + ChatGPT 风格独立 AI 工作台标签页** |
| **iframe 与代码编辑器** | 仅顶层页面 / 同源表单 | **全帧跨域 `iframe` 穿透 + Monaco / CodeMirror 5 & 6 / Ace 原生 `code_editor` 读写** |
| **页面控制方式** | `chrome.debugger`（CDP，会常驻黄色调试横幅） | **`chrome.scripting.executeScript` 按需注入 + 天蓝色高亮框与点击涟漪（无调试横幅）** |
| **内置工具数量** | 基础单帧操作 | **10 项完整智能体工具**（含代码读写、快捷键、文本提取、等待与多标签页管理） |
| **语言支持** | 仅中文 | **中英文自动检测（`_locales` + `i18n.js`）+ 设置面板随时手动切换** |
| **步数控制** | 固定步数上限 | **默认每轮 `50` 步；填入 `0` 或 `> 50` 即开启无限制（Unlimited）模式** |
| **长上下文防爆** | 常规历史透传 | **自动折叠较早页面快照，防止长任务 Token 溢出** |
| **品牌与协议** | 上游测试命名 / BSL 1.1 | **独立 `TabAgent-Lite` 品牌、原创矢量图标、MIT 协议** |

### 专为 Windows 7 & Chrome 109 打造的工程细节

1. **彻底规避高版本 Chrome API 报错**：
   - 不使用 `chrome.sidePanel`（Chrome 114+）与 `chrome.runtime.getContexts`（Chrome 116+）。
   - 采用 `action.default_popup` 弹出快速入口，打开独立 AI 工作台标签页（`chat.html`）前自动记录当前活跃目标网页标签。
2. **Service Worker 直连免跨域 & 长任务保活**：
   - 通过 `host_permissions: ["<all_urls>"]` 由 `background.js` 直接发起 `fetch` 请求，原生支持 OpenAI、DeepSeek、通义千问（DashScope）、硅基流动及局域网 / 本机 Ollama，无 CORS 跨域拦截。
   - 使用 `chrome.runtime.connect` 长连接配合 20 秒 `PING` 心跳保活，防止 Chrome 109 在长推理或多步任务期间休眠 Service Worker。
3. **跨帧与后台标签页稳定执行**：
   - 规避 Chrome 109 不支持 `scrollIntoView({ behavior: 'instant' })` 的兼容问题，统一改用 `behavior: 'auto'`。
   - 跨 `allFrames` 注入 `content.js` 并维护全局 `ref` 到 `frameId` 的映射；采用 `rAF + setTimeout` 混合 `waitLayoutSettled` 机制，即使目标网页位于后台标签页也不会卡死。
4. **原生代码编辑器桥接 & 中文输入法兼容**：
   - 通过 `chrome.scripting.executeScript({ world: 'MAIN' })` 桥接至页面主世界，直接调用 Monaco、CodeMirror 5/6 与 Ace 原生编辑器 API 读写完整代码，并内置 `execCommand('insertText')` 与合成 `paste` 兜底。
   - 输入框严格检查 `!e.isComposing`，避免中文输入法回车选词误发送；表单写入兼容 React / Vue 受控组件与 `contenteditable` 富文本编辑器。

---

## 自动中英文切换与界面国际化

内置 `_locales` 与共享运行时词典 `i18n.js`（`TabAgentI18n`）：

- **自动检测（`Auto`）**：首次安装时自动读取 Chrome 界面语言（`chrome.i18n.getUILanguage()` / `navigator.language`）：
  - **简体/繁体中文浏览器（`zh*`）** -> 自动启用**中文界面**。
  - **其他语言浏览器** -> 自动启用**英文界面**（`default_locale: "en"`）。
- **随时手动切换**：在 **AI 工作台 -> 设置（Settings）** 中可自由切换 **`Auto` / `English` / `中文`**，配置持久化存储在 `chrome.storage.local` 的 `tabagent_language` 键下，Popup 与 AI 工作台实时同步生效。

---

## Demo / Windows 7 安装演示视频

直观查看 **TabAgent-Lite** 在 **Windows 7（Chrome 109 MV3）** 下的完整解压加载与运行效果（零 Python/Node 后台）：

https://github.com/user-attachments/assets/5067a84b-75ba-452e-9141-eadf9d065bb9

---

## 快速安装与使用

### 1. 下载并解压（注意纯英文路径）

1. 前往 [**Releases（`v1.2.0`）**](https://github.com/860530hp-cyber/Win7-Browser-Agent/releases/tag/v1.2.0) 下载 **`TabAgent-Lite.zip`**（或直接下载仓库根目录的 **`TabAgent-Lite-v1.2.0.zip`**）。
2. 将压缩包解压到一个**纯英文路径**（避免中文/非 ASCII 路径导致 Windows 版 Chrome 无法加载扩展脚本）：
   ```text
   C:\TabAgent-Lite
   ```
   > **安装提醒**：加载扩展时请选择**包含 `manifest.json` 的内层 `TabAgent-Lite` 目录**，不要选到外层嵌套文件夹。

### 2. 在 Chrome 中加载扩展

1. 打开 Chrome 地址栏输入 `chrome://extensions` 并回车。
2. 打开右上角的**开发者模式（Developer mode）**开关。
3. 点击**加载已解压的扩展程序（Load unpacked）**，选中包含 `manifest.json` 的 `TabAgent-Lite` 文件夹。

### 3. 配置语言与大模型服务

1. 点击浏览器工具栏上的 **TabAgent-Lite** 图标，点击**打开 AI 工作台**或**设置**。
2. 在左侧设置面板中填写配置：
   - **语言（Language）**：默认 `Auto` 自动识别，也可手动固定为 `中文` 或 `English`。
   - **快捷预设**：内置 OpenAI、DeepSeek、本地 Ollama、通义千问一键模板。
   - **API URL**：填写完整接口（如 `https://api.deepseek.com/v1/chat/completions`）或 Base URL（自动补全 `/v1/chat/completions`）。
   - **API Key**：填入对应服务商的密钥（本地 Ollama 可留空）。
   - **模型名称（Model Name）**：如 `deepseek-chat`、`gpt-4o-mini`、`qwen2.5:7b`。
   - **最大步数（Max Steps）**：默认 **`50`**；填入 **`0`** 或大于 **`50`** 的数值即可开启**无限制（Unlimited）**模式。
3. 点击**保存设置（Save Settings）**（保存在本地 `chrome.storage.local`）。

### 4. 选择目标标签页并开始自动化

1. 确认目标网页标签（默认自动锁定最近活跃的普通网页，也可直接让 AI 调用 `navigate` / `manage_tabs` 打开或切换页面）。
2. 输入自然语言指令（`Enter` 发送，`Shift + Enter` 换行）：
   - *“读取当前页面及嵌套 iframe 里的内容，总结重点并列出可点击按钮。”*
   - *“读取右侧在线代码编辑器中的完整代码，修复里面的 bug 并写回编辑器。”*
   - *“打开 https://example.com，搜索文档并提取第一条结果的正文。”*
3. 工作台会实时展示工具调用卡片，目标网页上的被操作元素会呈现**天蓝色高亮框与点击涟漪**；随时可点击停止按钮安全中断。

---

## 文件下载与校验值

下载后可在本地校验文件完整性：

### 当前推荐主线版本（`v1.2.0`）

| 文件名 | 说明 | 体积 | SHA-256 | MD5 |
|---|---|---|---|---|
| **`TabAgent-Lite-v1.2.0.zip`** *（Release 附件名：`TabAgent-Lite.zip`）* | **纯 MV3 All-in-One 扩展（`v1.2.0`，21 个文件，支持跨域 `iframe` 穿透与代码编辑器原生读写，自动中英双语）** | `63,106` 字节（`61.63 KB`） | `66BAC5F797892182D9673A2841E7D0AB455FBEC84D5DBC7F1C77EA7814BE2D8E` | `BAA6DF705C9AE8ED5034BC2114D3A28D` |

> `v1.2.0` 解包源码已同步上传至仓库 [`TabAgent-Lite/`](./TabAgent-Lite) 目录，可直接在线查阅全部源码。

### 历史版本归档（完整保留）

| 文件名 | 说明 | 体积 | SHA-256 | MD5 |
|---|---|---|---|---|
| `TabAgent-Lite.zip` | 上一版纯 MV3 主线包（`v1.1.0` / Release `v2.1.0`，21 个文件，自动中英双语） | `55,148` 字节（`53.86 KB`） | `1E37128775B4A7FB17E4C13E408BEC828696484E04E684DE96B37154E2E082D1` | `7AD7B1F91B29C779BDF58331F82B754C` |
| `agentlimb-chrome-win7.zip` | 归档早期 `v1.0.0` 测试版 Chrome 扩展（需配合 Studio EXE） | `1,831,202` 字节（`1.75 MB`） | `EFAB8D529DB627D8D3C774917C417AD864762B1314DBB9EC9EBFF16CD32161AC` | `E799DBDA58A50395047CBE4E7A33FACE` |
| `AgentLimb_Studio_Win7.exe` | 归档早期 `v1.0.0` Python 3.8 / PyInstaller Windows 7 桌面端桥接程序 | `9,748,752` 字节（`9.30 MB`） | `FA9BA44693091A963CBBCE544B859A3DFE5F22436489C60A633F670EA55F3A8B` | `14146DA24FD32F686E8A28841218482E` |

在 Windows PowerShell 中本地校验：

```powershell
Get-FileHash TabAgent-Lite-v1.2.0.zip -Algorithm SHA256
```

---

## 项目目录结构

仓库的 [`TabAgent-Lite/`](./TabAgent-Lite) 目录与 `TabAgent-Lite-v1.2.0.zip` 包含完全一致的 21 个原生扩展文件：

```text
TabAgent-Lite/
├── manifest.json                 # MV3 配置（v1.2.0，零新增权限，default_locale: "en"）
├── i18n.js                       # 共享中英双语词典与自动语言检测（支持 tabagent_language 覆盖）
├── background.js                 # Service Worker：免跨域大模型请求、全帧路由器、MAIN 世界编辑器桥接与 Agent 循环
├── content.js                    # 按需注入帧脚本：无障碍交互树、code_editor 识别器、高亮涟漪与 DOM 执行器
├── popup.html / .css / .js       # 扩展工具栏弹窗入口（打开 AI 工作台 / 设置）
├── chat.html / .css / .js        # ChatGPT 风格独立 AI 工作台标签页与配置侧边栏
├── _locales/
│   ├── en/messages.json          # 英文扩展元数据
│   ├── zh/messages.json          # 中文兜底元数据
│   ├── zh_CN/messages.json       # 简体中文扩展元数据
│   └── zh_TW/messages.json       # 繁体中文扩展元数据
├── icons/                        # 原创钴蓝矢量图标与 16/48/128 PNG 图标
├── LICENSE                       # MIT 开源协议（适用于 TabAgent-Lite）
├── README.md                     # 扩展内置双语速查文档
└── .gitignore
```

---

## 环境要求

- **操作系统**：Windows 7 SP1 64 位（建议已安装 KB2999226 / UCRT 与 SHA-2 补丁），同时完全支持 Windows 10 / 11、macOS 与 Linux
- **浏览器**：Google Chrome `109.0.5414.120`（Windows 7 最终官方版）或任意 Chromium `88+` 浏览器（Chrome、Edge、Brave 等）
- **大模型接口**：任意兼容 OpenAI `/v1/chat/completions` 且支持 Function Calling（`tools`）的接口：
  - **云端 API**：OpenAI、DeepSeek、通义千问（DashScope 兼容接口）、硅基流动等
  - **本地 / 自建服务**：Ollama、LM Studio、vLLM（推荐支持工具调用的模型，如 `qwen2.5`）

---

## 内置工具集与执行流程

```text
┌──────────────────────────┐    chrome.runtime.Port    ┌──────────────────────────┐
│   独立 AI 工作台标签页    │ ◀────（实时事件流）────▶ │     Service Worker       │
│   chat.html / chat.js    │     + 20s PING 心跳保活   │     background.js        │
└──────────────────────────┘                           └──────────┬───────┬───────┘
                                                                  │       │
          fetch (<all_urls> 权限，免 CORS 跨域) ──────────────────┘       │ chrome.scripting.executeScript
                                  ▼                                       ▼（allFrames / frameIds + MAIN 世界）
                     ┌──────────────────────────┐            ┌──────────────────────────────┐
                     │ OpenAI 兼容大模型接口     │            │ 目标网页 + 全帧同源/跨域 iframe │
                     │ OpenAI / DeepSeek /      │            │ content.js + MAIN 编辑器桥接   │
                     │ Ollama / 通义千问         │            │ （全局 ref + code_editor）    │
                     └──────────────────────────┘            └──────────────────────────────┘
```

| 工具名称 | 功能说明 |
|---|---|
| `read_page` | 扫描顶层页面、开放 Shadow DOM 及**同源 / 跨域 `iframe`**（`allFrames`），分配统一全局 `ref` ID，自动将 Monaco / CodeMirror 5 & 6 / Ace 识别为 `code_editor` 节点，并自动脱敏密码与银行卡字段为 `[redacted]`。 |
| `click_element` | 按全局 `ref` 路由至精准 `frameId`（或回退 CSS 选择器），自动滚动居中、绘制高亮与点击涟漪，支持**单击与双击**，并在触发跳转时自动等待页面就绪。 |
| `input_text` | 支持向 `<input>`、`<textarea>`、`<select>`、`contenteditable` 富文本及在线 `code_editor` 写入内容（代码编辑器优先调用 `MAIN` 世界原生 API，并内置 `execCommand` / 合成 `paste` 兜底），可选 `press_enter` 自动提交。 |
| `read_editor_code` | 直接读取已识别的 Monaco、CodeMirror 5/6、Ace 代码编辑器中的**完整无截断源码**（支持位于跨域 `iframe` 内的编辑器）。 |
| `press_key` | 向当前焦点元素或指定 `ref` 所在帧发送快捷键与特殊按键（如 `Enter`、`Escape`、`Tab`、`Ctrl+A` 等）。 |
| `scroll_page` | 支持对整页、指定滚动容器 `ref` 或嵌入式 `iframe` 进行上滚、下滚、滚至顶部或滚至底部操作。 |
| `extract_text` | 提取整页、指定 `ref` 区域或指定 `iframe` 中的干净纯文本内容，过滤无关标记噪声。 |
| `navigate` | 打开 `http/https` 网址，或执行 `back` / `forward` / `reload` 导航并在加载完成后返回最新页面状态。 |
| `wait` | 显式等待异步界面渲染、动画过渡或网络加载完成，提升复杂动态网页的执行稳定性。 |
| `manage_tabs` | 在智能体循环中直接列出已打开标签页、切换目标标签页、新建标签页或关闭标签页。 |

---

## 常见问题与排查

| 常见问题 | 可能原因 | 解决方法 |
|---|---|---|
| Windows 下 Chrome 提示无法加载扩展 JS 文件 | 解压目录包含中文/非 ASCII 字符，或选到了包含外层嵌套文件夹的目录 | 将 `TabAgent-Lite` 移动至纯英文路径（如 `C:\TabAgent-Lite`），并在 `chrome://extensions` 中选择直接包含 `manifest.json` 的内层目录重新加载。 |
| 提示“无法向受限浏览器页面注入脚本” | 目标标签页为 `chrome://`、`edge://`、Chrome 应用商店或 `about:blank` | 切换至普通 `http/https` 网页标签，或直接让 AI 使用 `navigate` 打开目标网址。 |
| 大模型请求失败或卡住 | 接口地址有误、API Key 无效，或所选模型不支持 Function Calling（`tools`） | 确认接口兼容 OpenAI Chat Completions；若使用本地 Ollama，请确认已开启服务且选用了支持工具调用的模型。 |
| 这个纯扩展版能否直接连本地 CLI 智能体（如 Codex / Claude Code）？ | 纯扩展版内置了大脑循环，只主动连接大模型 API，不作为 MCP Server 对外提供控制端口 | 如需由外部 MCP 智能体客户端反向驱动浏览器，请使用带有本地 Bridge 的双端架构版本。 |

---

## 开源协议与历史版本归档

- **当前主线（[`TabAgent-Lite/`](./TabAgent-Lite)、`TabAgent-Lite-v1.2.0.zip`、`TabAgent-Lite.zip`）**：采用独立重构架构与原创图标资源，基于 **MIT License** 开源（完整协议文本位于 [`TabAgent-Lite/LICENSE`](./TabAgent-Lite/LICENSE)），可自由学习、修改、二次开发与分发。
- **历史早期测试版（`v1.0.0`：`agentlimb-chrome-win7.zip` & `AgentLimb_Studio_Win7.exe`）**：作为早期探索性测试版完整保留于仓库根目录与 `v1.0.0` Release 中，其代码基于原作者海森堡（[hooosberg/AgentLimb](https://github.com/hooosberg/AgentLimb)）构建，仍沿用原有的 **Business Source License 1.1 (BSL 1.1)**（详见仓库根目录 [`LICENSE`](./LICENSE)）。

---

## 反馈与致谢

- 无障碍树元素引用与敏感字段脱敏等浏览器自动化设计思路受开源社区先驱项目启发，在此一并致谢。
- 欢迎通过 GitHub Issues 提交 Bug 反馈或功能建议，也可通过邮箱联系维护者：
  - **反馈邮箱**：[`rntacwljomxmxik@suiemail.com`](mailto:rntacwljomxmxik@suiemail.com)
