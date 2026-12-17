# Win7-Browser-Agent (TabAgent-Lite)

[![Version](https://img.shields.io/badge/Version-v1.3.0-2563EB?style=flat-square)](https://github.com/860530hp-cyber/Win7-Browser-Agent/releases/tag/v1.3.0)
[![Platform](https://img.shields.io/badge/Platform-Windows%207%20SP1%20x64%2B-0078D6?style=flat-square)](#环境要求)
[![Chrome](https://img.shields.io/badge/Chrome-109%2B%20(MV3)-2563EB?style=flat-square)](#环境要求)
[![Architecture](https://img.shields.io/badge/Architecture-All--in--One%20Pure%20Extension-0EA5E9?style=flat-square)](#核心架构与-v130-更新内容)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero%20(No%20Node%20%2F%20No%20Python)-16A34A?style=flat-square)](#核心架构与-v130-更新内容)
[![i18n](https://img.shields.io/badge/Language-Auto%20EN%20%2F%20%E4%B8%AD%E6%96%87-7C3AED?style=flat-square)](#自动中英文切换与界面国际化)
[![License](https://img.shields.io/badge/License-MIT%20(TabAgent--Lite)-2563EB?style=flat-square)](#开源协议与历史版本归档)

🌐 [English](./README.md) | **简体中文**

> **Windows 7 (Chrome 109) Codex 工程风纯浏览器端 All-in-One AI 工作台与网页智能体扩展 · 纯聊天/控制双模式 · 自动拉取模型列表 · 多对话持久化 · 自定义 `@技能` 系统 · 跨域 `iframe` 穿透 · 在线代码编辑器原生读写 · 零 Python/Node 后台**

**Win7-Browser-Agent（`TabAgent-Lite`）** 是专为老旧系统环境（特别是 **Windows 7 最终官方版 Google Chrome `109.0.5414.120`**）打造的开源纯浏览器端 AI 工作台与网页智能体，同时完美兼容 Windows 10 / 11、macOS 与 Linux 上的现代 Chromium 浏览器。

现代 AI 浏览器扩展在 Windows 7 上往往因依赖 Chrome 114+ 的 `chrome.sidePanel` API 或笨重的 Python / Node.js 桌面服务而无法运行。**`TabAgent-Lite` 彻底消除了本地后台与桥接服务**：大模型直连与自动拉取模型列表、多对话本地持久化、自定义 `@技能` 系统、Function Calling 决策循环、全帧跨域 DOM 操控与在线代码编辑器原生读写全部封装进一个仅 **`98.38 KB`** 的轻量模块化 MV3 扩展包（`TabAgent-Lite-v1.3.0.zip`，共 35 个文件；解包源码亦可在仓库 [`TabAgent-Lite/`](./TabAgent-Lite) 目录直接浏览）。无需配置 Python/Node 环境，加载扩展并填入 API Key（或指向本地 Ollama）即可进行纯文本对话或用自然语言全自动操控任意网页。

> **历史版本保留说明**：早期主线包 `TabAgent-Lite-v1.2.0.zip`（`v1.2.0`）与 `TabAgent-Lite.zip`（`v1.1.0` / Release `v2.1.0`），以及早期双端测试版（`agentlimb-chrome-win7.zip`、`AgentLimb_Studio_Win7.exe` 与 `v1.0.0` Release）均完整保留在仓库中，不会被删除。

---

## 目录

- [核心架构与 v1.3.0 更新内容](#核心架构与-v130-更新内容)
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

## 核心架构与 v1.3.0 更新内容

### `v1.3.0` 核心升级亮点

- **Codex 极简工程风 UI 重构与可折叠抽屉**：全新设计工作台与弹窗界面，左侧精简为新建对话与历史对话列表，中间采用紧凑可折叠的等宽字体工具卡片，底部改为居中悬浮输入栏；**模型配置**与**技能面板**收起为右侧滑出抽屉（默认收起，保存配置后自动折叠）。
- **双模式一键切换（纯聊天 / 控制）**：输入栏直接切换 **聊天模式（Chat）** 与 **控制模式（Control）**。聊天模式不传浏览器工具、不注入页面脚本，专注纯文本/代码对话，支持 Markdown 渲染与一键复制代码块。
- **接口自动拉取模型列表（`/models` + Ollama `/api/tags`）**：填入 Base URL 或 `/chat/completions` 后自动推导 `/models`（本地 Ollama 自动兜底 `/api/tags`），经 Service Worker 绕过 CORS 拉取模型并支持下拉选择、手动输入兜底及本地缓存。
- **多对话管理与本地持久化（兼容 v1.2 迁移）**：支持新建、切换、删除多条历史对话，自动依据首条消息生成标题，写入 `chrome.storage.local` 前自动压缩超长工具快照，并平滑兼容迁移 v1.2 旧记录。
- **移除手动选页，升级为自然语言自动控制**：删除手动绑定标签页下拉框；控制模式每轮自动感知当前可操控标签页清单，AI 根据自然语言自动匹配、切换或新建目标标签页。
- **自定义技能（Skills）管理与 `@技能名称` 补全**：支持本地技能的新建、编辑、启用/停用、删除及 JSON 一键导入/导出备份；输入 `@` 支持键盘/鼠标筛选补全并高亮挂载标签；显式 `@` 直接注入最高优先级规则，未显式 `@` 时提供轻量技能目录 + `read_skill` 工具供 AI 按需“先看技能再运行”。
- **底层全面模块化重构与 176 条双语同步**：拆分为公共层（`protocol.js` / `storage.js` / `skills.js` / `conversations.js`）、后台层（`bg/` 4 个模块）与视图层（`ui/` 6 个模块），`i18n.js` 扩充至 **176 条完整对称的中英文词条**；完整延续 v1.2 核心能力（零外部依赖、跨域 `iframe` 穿透、Monaco / CodeMirror / Ace 在线代码编辑器原生读写、20 秒心跳保活与 Win7 Chrome 109 MV3 深度兼容）。

### `TabAgent-Lite`（`v1.3.0`）与早期 `v1.0.0` 测试版对比

| 维度 | 早期 `v1.0.0` 测试版（已归档） | `TabAgent-Lite` 当前主线（`v1.3.0`） |
|---|---|---|
| **架构形态** | 双端分离（`AgentLimb_Studio_Win7.exe` + Chrome 扩展） | **模块化纯浏览器端 All-in-One MV3 扩展**（`bg/` + `ui/` + 公共核心层） |
| **运行依赖** | Python / PyInstaller 桌面端 + 本地 HTTP/SSE 桥接 | **零外部依赖**（纯 HTML / CSS / Vanilla JS） |
| **下载体积** | 合计 `11.05 MB`（EXE + 扩展包） | **`98.38 KB`**（`100,746` 字节，35 个文件） |
| **交互界面** | 外部桌面窗口 + 侧边栏兼容层 | **Codex 极简工程风工作台**：精简历史侧栏、右侧可折叠抽屉、居中悬浮输入栏 |
| **运行模式** | 仅网页控制 | **纯聊天（Chat，支持 Markdown 复制） / 网页控制（Control）一键双态切换** |
| **模型与对话管理** | 手动填写模型、单会话 | **自动拉取 `/models` & Ollama `/api/tags`、多对话持久化与快照压缩** |
| **技能与标签页路由** | 手动绑定标签页、无技能系统 | **自然语言自动控页 + 自定义技能 CRUD / JSON 备份 / `@技能` 补全 / `read_skill`** |
| **iframe 与代码编辑器** | 仅顶层页面 / 同源表单 | **全帧跨域 `iframe` 穿透 + Monaco / CodeMirror 5 & 6 / Ace 原生 `code_editor` 读写** |
| **页面控制方式** | `chrome.debugger`（CDP，会常驻黄色调试横幅） | **`chrome.scripting.executeScript` 按需注入 + 天蓝色高亮框与点击涟漪（无调试横幅）** |
| **内置工具数量** | 基础单帧操作 | **11 项完整智能体工具**（新增 `read_skill`，涵盖代码读写、快捷键、文本提取、等待与自动多标签页管理） |
| **语言支持** | 仅中文 | **中英文自动检测（`_locales` + 176 词条 `i18n.js`）+ 设置面板随时手动切换** |
| **品牌与协议** | 上游测试命名 / BSL 1.1 | **独立 `TabAgent-Lite` 品牌、原创矢量图标、MIT 协议** |

### 专为 Windows 7 & Chrome 109 打造的工程细节

1. **彻底规避高版本 Chrome API 报错**：
   - 不使用 `chrome.sidePanel`（Chrome 114+）与 `chrome.runtime.getContexts`（Chrome 116+）。
   - 采用 `action.default_popup` 弹出快速入口，打开独立 AI 工作台标签页（`chat.html`）前自动追踪最近活跃的目标网页标签。
2. **Service Worker 直连免跨域、自动模型发现与长任务保活**：
   - 通过 `host_permissions: ["<all_urls>"]` 由 `bg/llm.js` 直接发起对话与 `/models`（含本地 Ollama `/api/tags`）拉取请求，原生支持 OpenAI、DeepSeek、通义千问（DashScope）、硅基流动及局域网 / 本机 Ollama，无 CORS 跨域拦截。
   - 使用 `chrome.runtime.connect` 长连接配合 20 秒 `PING` 心跳保活，防止 Chrome 109 在长推理或多步任务期间休眠 Service Worker。
3. **跨帧与后台标签页稳定执行**：
   - 规避 Chrome 109 不支持 `scrollIntoView({ behavior: 'instant' })` 的兼容问题，统一改用 `behavior: 'auto'`。
   - 跨 `allFrames` 注入 `content.js` 并维护全局 `ref` 到 `frameId` 的映射；采用 `rAF + setTimeout` 混合 `waitLayoutSettled` 机制，即使目标网页位于后台标签页也不会卡死。
4. **原生代码编辑器桥接 & 中文输入法兼容**：
   - 通过 `chrome.scripting.executeScript({ world: 'MAIN' })` 桥接至页面主世界，直接调用 Monaco、CodeMirror 5/6 与 Ace 原生编辑器 API 读写完整代码，并内置 `execCommand('insertText')` 与合成 `paste` 兜底。
   - 输入框严格检查 `!e.isComposing`，避免中文输入法回车选词误发送；表单写入兼容 React / Vue 受控组件与 `contenteditable` 富文本编辑器。

---

## 自动中英文切换与界面国际化

内置 `_locales` 与共享运行时词典 `i18n.js`（`TabAgentI18n`，完整覆盖 **176 条对称中英文词条**）：

- **自动检测（`Auto`）**：首次安装时自动读取 Chrome 界面语言（`chrome.i18n.getUILanguage()` / `navigator.language`）：
  - **简体/繁体中文浏览器（`zh*`）** -> 自动启用**中文界面**。
  - **其他语言浏览器** -> 自动启用**英文界面**（`default_locale: "en"`）。
- **随时手动切换**：在 **AI 工作台 -> 模型配置（Model Settings）** 抽屉中可自由切换 **`Auto` / `English` / `中文`**，配置持久化存储在 `chrome.storage.local` 的 `tabagent_language` 键下，Popup 与 AI 工作台实时同步生效。

---

## Demo / Windows 7 安装演示视频

直观查看 **TabAgent-Lite** 在 **Windows 7（Chrome 109 MV3）** 下的完整解压加载与运行效果（零 Python/Node 后台）：

https://github.com/user-attachments/assets/5067a84b-75ba-452e-9141-eadf9d065bb9

---

## 快速安装与使用

### 1. 下载并解压（注意纯英文路径）

1. 前往 [**Releases（`v1.3.0`）**](https://github.com/860530hp-cyber/Win7-Browser-Agent/releases/tag/v1.3.0) 下载 **`TabAgent-Lite.zip`**（或直接下载仓库根目录的 **`TabAgent-Lite-v1.3.0.zip`**）。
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
2. 在左侧栏打开右侧滑出的 **模型配置（Model Settings）** 抽屉：
   - **语言（Language）**：默认 `Auto` 自动识别，也可手动固定为 `中文` 或 `English`。
   - **快捷预设**：内置 OpenAI、DeepSeek、本地 Ollama、通义千问一键模板。
   - **API URL**：填写完整接口（如 `https://api.deepseek.com/v1/chat/completions`）或 Base URL（自动补全 `/v1/chat/completions` 并推导 `/models`）。
   - **API Key**：填入对应服务商的密钥（本地 Ollama 可留空）。
   - **模型名称（Model Name）**：点击**拉取模型**自动获取可用模型并下拉选择（本地 Ollama 自动兜底 `/api/tags`），也支持直接手动输入。
   - **最大步数（Max Steps）**：默认 **`50`**；填入 **`0`** 或大于 **`50`** 的数值即可开启**无限制（Unlimited）**模式。
3. 点击**保存设置（Save Settings）**（持久化存储在本地 `chrome.storage.local`，保存后抽屉自动折叠）。

### 4. 切换模式、调用 `@技能` 并开始任务

1. 在底部居中悬浮输入栏一键切换 **聊天模式（Chat）**（纯文本与 Markdown 对话，不注入网页）或 **控制模式（Control）**（自然语言自动感知并操控目标标签页）。
2. 可在 **技能（Skills）** 抽屉中新建、编辑、启停或 JSON 导入导出自定义技能；在输入框键入 `@` 即可通过键盘/鼠标筛选补全并挂载技能标签。
3. 输入自然语言指令（`Enter` 发送，`Shift + Enter` 换行）：
   - *“切换到我打开的 GitHub 标签页，读取当前页面及嵌套 iframe 里的内容，总结重点并列出可点击按钮。”*
   - *“读取在线代码编辑器中的完整代码，修复里面的 bug 并写回编辑器。”*
   - *“`@我的技能` 打开 https://example.com，按技能规范提取关键信息。”*
4. 工作台中间区域会以紧凑可折叠的等宽字体卡片实时展示工具调用过程，目标网页上的被操作元素会呈现**天蓝色高亮框与点击涟漪**；随时可点击停止按钮安全中断。

---

## 文件下载与校验值

下载后可在本地校验文件完整性：

### 当前推荐主线版本（`v1.3.0`）

| 文件名 | 说明 | 体积 | SHA-256 | MD5 |
|---|---|---|---|---|
| **`TabAgent-Lite-v1.3.0.zip`** *（Release 附件名：`TabAgent-Lite.zip`）* | **纯 MV3 All-in-One 扩展（`v1.3.0`，35 个模块化文件，Codex 工程风 UI、纯聊天/控制双模式、自动拉取模型、多对话持久化、自定义 `@技能`、跨域 `iframe` + 代码编辑器原生读写，自动中英双语）** | `100,746` 字节（`98.38 KB`） | `A7AF1D676E756D2FA6C6E175D31BCA1E5D1626414C3AD35923969BB092625E6F` | `C90E4A82E0805740D25D29D2B345BA9D` |

> `v1.3.0` 解包源码已同步上传至仓库 [`TabAgent-Lite/`](./TabAgent-Lite) 目录，可直接在线查阅全部源码。

### 历史版本归档（完整保留）

| 文件名 | 说明 | 体积 | SHA-256 | MD5 |
|---|---|---|---|---|
| `TabAgent-Lite-v1.2.0.zip` | 上一版纯 MV3 主线包（`v1.2.0`，21 个文件，跨域 `iframe` 穿透与代码编辑器原生读写，自动中英双语） | `63,106` 字节（`61.63 KB`） | `66BAC5F797892182D9673A2841E7D0AB455FBEC84D5DBC7F1C77EA7814BE2D8E` | `BAA6DF705C9AE8ED5034BC2114D3A28D` |
| `TabAgent-Lite.zip` | 早期纯 MV3 主线包（`v1.1.0` / Release `v2.1.0`，21 个文件，自动中英双语） | `55,148` 字节（`53.86 KB`） | `1E37128775B4A7FB17E4C13E408BEC828696484E04E684DE96B37154E2E082D1` | `7AD7B1F91B29C779BDF58331F82B754C` |
| `agentlimb-chrome-win7.zip` | 归档早期 `v1.0.0` 测试版 Chrome 扩展（需配合 Studio EXE） | `1,831,202` 字节（`1.75 MB`） | `EFAB8D529DB627D8D3C774917C417AD864762B1314DBB9EC9EBFF16CD32161AC` | `E799DBDA58A50395047CBE4E7A33FACE` |
| `AgentLimb_Studio_Win7.exe` | 归档早期 `v1.0.0` Python 3.8 / PyInstaller Windows 7 桌面端桥接程序 | `9,748,752` 字节（`9.30 MB`） | `FA9BA44693091A963CBBCE544B859A3DFE5F22436489C60A633F670EA55F3A8B` | `14146DA24FD32F686E8A28841218482E` |

在 Windows PowerShell 中本地校验：

```powershell
Get-FileHash TabAgent-Lite-v1.3.0.zip -Algorithm SHA256
```

---

## 项目目录结构

仓库的 [`TabAgent-Lite/`](./TabAgent-Lite) 目录与 `TabAgent-Lite-v1.3.0.zip` 包含完全一致的 35 个原生模块化扩展文件：

```text
TabAgent-Lite/
├── manifest.json                 # MV3 配置（v1.3.0，零新增权限，default_locale: "en"）
├── protocol.js                   # 公共协议常量：VERSION、MSG、STORAGE_KEYS、MODES、PRESETS
├── i18n.js                       # 共享中英双语词典（176 条对称词条）与自动语言检测
├── storage.js                    # 统一 chrome.storage.local 读写网关、校验与 v1.2 数据迁移
├── skills.js                     # 自定义技能 CRUD、JSON 导入导出与 @技能 解析补全
├── conversations.js              # 多对话 CRUD、自动标题生成与超长工具快照压缩
├── background.js                 # MV3 Service Worker 入口（通过 importScripts 加载 bg/*）
├── bg/
│   ├── llm.js                    # 接口与 /models 地址归一化、Ollama /api/tags 兜底与模型请求
│   ├── prompts.js                # 双语 Chat/Control 提示词、技能注入、read_skill 与工具定义
│   ├── tabs-router.js            # 自动标签页活跃度追踪、多帧注入与 MAIN 世界编辑器桥接
│   └── agent-loop.js             # 纯聊天模式执行器与控制模式 ReAct 工具调用循环
├── content.js                    # 按需注入帧脚本（v1.3.0）：无障碍交互树、code_editor 识别器、高亮与 DOM 执行
├── chat.html / .css / .js        # Codex 极简工程风工作台壳层、Design Token 样式与单一数据源协调器
├── ui/
│   ├── markdown.js               # 安全 HTML 转义、Markdown 与可一键复制代码块渲染器
│   ├── sidebar.js                # 左侧栏：新建对话、历史会话列表与抽屉入口
│   ├── messages.js               # 顶栏、欢迎卡片、挂载 @技能 标签与等宽字体工具卡片
│   ├── composer.js               # 底部悬浮输入栏：聊天/控制切换、@技能 补全与发送/停止
│   ├── settings.js               # 右侧模型配置抽屉：预设模板、模型拉取下拉框 + 手动输入兜底
│   └── skills-drawer.js          # 右侧技能管理抽屉：新建/编辑/启停/删除与 JSON 导入导出
├── popup.html / .css / .js       # Codex 风格扩展工具栏弹窗入口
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
- **大模型接口**：任意兼容 OpenAI `/v1/chat/completions` 的接口（控制模式需支持 Function Calling `tools`）：
  - **云端 API**：OpenAI、DeepSeek、通义千问（DashScope 兼容接口）、硅基流动等
  - **本地 / 自建服务**：Ollama、LM Studio、vLLM（控制模式推荐支持工具调用的模型，如 `qwen2.5`）

---

## 内置工具集与执行流程

```text
┌──────────────────────────┐    chrome.runtime.Port    ┌──────────────────────────┐
│  Codex 独立 AI 工作台     │ ◀────（实时事件流）────▶ │  模块化 Service Worker   │
│  chat.html / chat.js / ui│     + 20s PING 心跳保活   │  background.js + bg/*    │
└──────────────────────────┘                           └──────────┬───────┬───────┘
                                                                  │       │
   fetch (<all_urls> 免 CORS：/chat/completions, /models) ────────┘       │ chrome.scripting.executeScript
                                  ▼                                       ▼（控制模式：allFrames + MAIN 世界）
                     ┌──────────────────────────┐            ┌──────────────────────────────┐
                     │ OpenAI 兼容大模型接口     │            │ 自动路由目标页 + 全帧 iframe  │
                     │ OpenAI / DeepSeek /      │            │ content.js + MAIN 编辑器桥接   │
                     │ Ollama / 通义千问         │            │ （全局 ref + code_editor）    │
                     └──────────────────────────┘            └──────────────────────────────┘
```

| 工具名称 | 功能说明 |
|---|---|
| `read_skill` | *（v1.3.0 新增）* 当未显式 `@` 技能时，从轻量技能目录中按需读取已启用自定义技能的完整规则，实现“先看技能再运行”。 |
| `read_page` | 扫描顶层页面、开放 Shadow DOM 及**同源 / 跨域 `iframe`**（`allFrames`），分配统一全局 `ref` ID，自动将 Monaco / CodeMirror 5 & 6 / Ace 识别为 `code_editor` 节点，并自动脱敏密码与银行卡字段为 `[redacted]`。 |
| `click_element` | 按全局 `ref` 路由至精准 `frameId`（或回退 CSS 选择器），自动滚动居中、绘制高亮与点击涟漪，支持**单击与双击**，并在触发跳转时自动等待页面就绪。 |
| `input_text` | 支持向 `<input>`、`<textarea>`、`<select>`、`contenteditable` 富文本及在线 `code_editor` 写入内容（代码编辑器优先调用 `MAIN` 世界原生 API，并内置 `execCommand` / 合成 `paste` 兜底），可选 `press_enter` 自动提交。 |
| `read_editor_code` | 直接读取已识别的 Monaco、CodeMirror 5/6、Ace 代码编辑器中的**完整无截断源码**（支持位于跨域 `iframe` 内的编辑器）。 |
| `press_key` | 向当前焦点元素或指定 `ref` 所在帧发送快捷键与特殊按键（如 `Enter`、`Escape`、`Tab`、`Ctrl+A` 等）。 |
| `scroll_page` | 支持对整页、指定滚动容器 `ref` 或嵌入式 `iframe` 进行上滚、下滚、滚至顶部或滚至底部操作。 |
| `extract_text` | 提取整页、指定 `ref` 区域或指定 `iframe` 中的干净纯文本内容，过滤无关标记噪声。 |
| `navigate` | 打开 `http/https` 网址，或执行 `back` / `forward` / `reload` 导航并在加载完成后返回最新页面状态。 |
| `wait` | 显式等待异步界面渲染、动画过渡或网络加载完成，提升复杂动态网页的执行稳定性。 |
| `manage_tabs` | 根据自然语言意图自动列出已打开标签页、切换目标标签页、新建标签页或关闭标签页。 |

---

## 常见问题与排查

| 常见问题 | 可能原因 | 解决方法 |
|---|---|---|
| Windows 下 Chrome 提示无法加载扩展 JS 文件 | 解压目录包含中文/非 ASCII 字符，或选到了包含外层嵌套文件夹的目录 | 将 `TabAgent-Lite` 移动至纯英文路径（如 `C:\TabAgent-Lite`），并在 `chrome://extensions` 中选择直接包含 `manifest.json` 的内层目录重新加载。 |
| 提示“无法向受限浏览器页面注入脚本” | 目标标签页为 `chrome://`、`edge://`、Chrome 应用商店或 `about:blank` | 切换至普通 `http/https` 网页标签、让 AI 调用 `navigate` 打开目标网址，或切换至**聊天模式**进行纯文本对话。 |
| 大模型请求失败或卡住 | 接口地址有误、API Key 无效，或所选模型不支持 Function Calling（`tools`） | 确认接口兼容 OpenAI Chat Completions（可使用**拉取模型**验证接口与模型名）；本地 Ollama 在控制模式下请选用支持工具调用的模型。 |
| 这个纯扩展版能否直接连本地 CLI 智能体（如 Codex / Claude Code）？ | 纯扩展版内置了大脑循环，只主动连接大模型 API，不作为 MCP Server 对外提供控制端口 | 如需由外部 MCP 智能体客户端反向驱动浏览器，请使用带有本地 Bridge 的双端架构版本。 |

---

## 开源协议与历史版本归档

- **当前主线（[`TabAgent-Lite/`](./TabAgent-Lite)、`TabAgent-Lite-v1.3.0.zip`、`TabAgent-Lite-v1.2.0.zip`、`TabAgent-Lite.zip`）**：采用独立模块化重构架构与原创图标资源，基于 **MIT License** 开源（完整协议文本位于 [`TabAgent-Lite/LICENSE`](./TabAgent-Lite/LICENSE)），可自由学习、修改、二次开发与分发。
- **历史早期测试版（`v1.0.0`：`agentlimb-chrome-win7.zip` & `AgentLimb_Studio_Win7.exe`）**：作为早期探索性测试版完整保留于仓库根目录与 `v1.0.0` Release 中，其代码基于原作者海森堡（[hooosberg/AgentLimb](https://github.com/hooosberg/AgentLimb)）构建，仍沿用原有的 **Business Source License 1.1 (BSL 1.1)**（详见仓库根目录 [`LICENSE`](./LICENSE)）。

---

## 反馈与致谢

- 无障碍树元素引用与敏感字段脱敏等浏览器自动化设计思路受开源社区先驱项目启发，在此一并致谢。
- 欢迎通过 GitHub Issues 提交 Bug 反馈或功能建议，也可通过邮箱联系维护者：
  - **反馈邮箱**：[`rntacwljomxmxik@suiemail.com`](mailto:rntacwljomxmxik@suiemail.com)
