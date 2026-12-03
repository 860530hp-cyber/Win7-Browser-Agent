# Win7-Browser-Agent (TabAgent-Lite)

[![Platform](https://img.shields.io/badge/Platform-Windows%207%20SP1%20x64%2B-0078D6?style=flat-square)](#环境要求)
[![Chrome](https://img.shields.io/badge/Chrome-109%2B%20(MV3)-2563EB?style=flat-square)](#环境要求)
[![Architecture](https://img.shields.io/badge/Architecture-All--in--One%20Pure%20Extension-0EA5E9?style=flat-square)](#核心架构与版本更新说明)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero%20(No%20Node%20%2F%20No%20Python)-16A34A?style=flat-square)](#核心架构与版本更新说明)
[![i18n](https://img.shields.io/badge/Language-Auto%20EN%20%2F%20%E4%B8%AD%E6%96%87-7C3AED?style=flat-square)](#自动中英文切换与界面国际化)
[![License](https://img.shields.io/badge/License-MIT%20(TabAgent--Lite)-2563EB?style=flat-square)](#开源协议与历史版本归档)

🌐 [English](./README.md) | **简体中文**

> **Windows 7 (Chrome 109) 纯浏览器端 All-in-One AI 网页自动化扩展 · 零外部依赖 · 自动中英双语切换**

**Win7-Browser-Agent (`TabAgent-Lite`)** 是专为老旧系统环境（特别是 **Windows 7 最终官方版 Google Chrome `109.0.5414.120`**）打造的开源 AI 浏览器自动化项目，同时完美兼容 Windows 10 / 11、macOS 与 Linux 上的现代 Chromium 浏览器。

自 `TabAgent-Lite` 架构重构起，项目彻底告别了早期 `v1.0.0` 测试版中繁琐的“Python 桌面客户端 + Chrome 扩展 + 本地桥接端口”双端分离架构，将大模型通信、Function Calling 决策循环与网页 DOM 操控全部融合进一个仅 **`53.86 KB`** 的纯前端 **Manifest V3 (MV3)** 浏览器扩展（`TabAgent-Lite.zip`，共 `21` 个文件）中。**无需安装 Node.js、无需 Python 环境、无需运行任何后台服务**，安装扩展并填入 API Key（或连接本地 Ollama）即可直接在浏览器内用自然语言操控网页。

**`TabAgent-Lite v1.1.0`（对应仓库 Release `v2.1.0`）新增特性**：扩展安装后将**自动检测浏览器界面语言**——非中文环境默认以**英文版**运行，简体中文或繁体中文环境自动切换为**中文版**，并支持在插件**设置面板中随时手动切换「自动检测 / English / 中文」**。

> **历史版本保留说明**：仓库中早期发布的 `v1.0.0` 测试版本（`agentlimb-chrome-win7.zip` 与 `AgentLimb_Studio_Win7.exe`）及对应 Release 已完整保留作为历史归档，不会删除，方便需要双端桥接模式的用户按需取用。

---

## 目录

- [核心架构与版本更新说明](#核心架构与版本更新说明)
- [自动中英文切换与界面国际化](#自动中英文切换与界面国际化)
- [发布文件清单与校验信息](#发布文件清单与校验信息)
- [项目源码目录结构](#项目源码目录结构)
- [环境要求](#环境要求)
- [快速使用指南](#快速使用指南)
- [内置工具与执行机制](#内置工具与执行机制)
- [常见问题排查](#常见问题排查)
- [开源协议与历史版本归档](#开源协议与历史版本归档)
- [反馈与致谢](#反馈与致谢)

---

## 核心架构与版本更新说明

### 一、主线 `TabAgent-Lite` 与早期测试版对比

| 对比维度 | 早期 `v1.0.0` 测试版（归档保留） | 当前主线 `TabAgent-Lite`（扩展 `v1.1.0` / Release `v2.1.0`） |
|---|---|---|
| **架构形态** | 双端分离（`AgentLimb_Studio_Win7.exe` + Chrome 扩展） | **纯浏览器端 All-in-One 单扩展闭环** |
| **依赖环境** | 需同时运行桌面端 EXE 与本地 HTTP/SSE 桥接端口 | **零外部依赖**（纯 HTML / CSS / Vanilla JS） |
| **安装包体积** | `11.05 MB`（扩展包 + 桌面控制端） | **`53.86 KB`**（`55,148` 字节，共 `21` 个归档文件） |
| **语言支持** | 单一中文界面 | **自动识别中英双语（`zh`/`zh-TW` 中文，其余英文）+ 设置页手动切换** |
| **交互界面** | 外部独立窗体 + SidePanel 回退 | **Popup 快捷弹窗 + ChatGPT 风格独立标签页工作台** |
| **页面操控方式** | Chrome `debugger` (CDP，浏览器顶部出现调试黄条) | **`chrome.scripting.executeScript` 按需注入 + 天蓝色高亮框与波纹反馈（无调试横幅）** |
| **单轮步数控制** | 固定步数限制 | **默认 `50` 步；填写大于 `50` 或 `0` 自动切换无上限模式** |
| **长对话上下文** | 常规传递 | **超长时自动折叠早期页面快照，防止长任务爆 Token** |
| **品牌与开源协议** | 沿用上游测试命名与 BSL 1.1 | **全新独立命名 `TabAgent-Lite`、原创矢量图标、MIT 开源协议** |

### 二、针对 Windows 7 Chrome 109 的专项兼容性设计

1. **彻底规避高版本 MV3 API 报错**：
   - 绝对不使用 `chrome.sidePanel`（Chrome 114+ 引入）与 `chrome.runtime.getContexts`（Chrome 116+ 引入）。
   - 采用 `action.default_popup` 弹出轻量导航面板（提供「打开 AI 工作台」与「设置」入口），并自动记录点击扩展前的网页标签页，在独立标签页 `chat.html` 中实现完整 AI 交互与配置管理。
2. **Service Worker 长任务保活与跨域直连**：
   - 通过 `manifest.json` 配置 `host_permissions: ["<all_urls>"]`，在 `background.js` 中直接发起 `fetch` 请求，原生绕过网页 CORS 跨域限制，直连 DeepSeek、OpenAI、通义千问（DashScope）或本地/局域网 Ollama。
   - 工作台与 Service Worker 建立 `chrome.runtime.connect` 长连接并附带 20 秒 `PING` 心跳保活，防止 Chrome 109 在长推理请求期间回收后台 Worker。
3. **后台标签页定位防卡死优化**：
   - 修复 Chrome 109 不支持 `scrollIntoView({ behavior: 'instant' })` 的兼容性异常（统一采用 `behavior: 'auto'`）。
   - 针对独立工作台占用前台焦点导致目标网页处于后台、`requestAnimationFrame` 被浏览器节流暂停的问题，实现 `rAF + setTimeout` 双保险布局等待（`waitLayoutSettled`），确保后台网页元素点击与输入稳定执行。
4. **中文输入法与现代前端框架适配**：
   - 对话框回车发送支持 `!e.isComposing` 判定，避免 Windows 中文输入法选词回车误触发提交。
   - `content.js` 使用跨 `iframe` 安全的 `HTMLInputElement.prototype` / `HTMLTextAreaElement.prototype` 原生 `value` setter 注入文本并派发完整事件链，兼容 React / Vue 受控表单。

---

## 自动中英文切换与界面国际化

自 **`TabAgent-Lite v1.1.0`（Release `v2.1.0`）** 起，单个扩展安装包即可同时适配全球多语言环境：

- **自动语言识别（`Auto`）**：通过标准 `_locales` 多语言包（`en`、`zh`、`zh_CN`、`zh_TW`）与共享 `i18n.js`（`TabAgentI18n`），扩展会检测当前浏览器界面语言（`chrome.i18n.getUILanguage()` / `navigator.language`）：
  - 若浏览器为**英文或其他非中文语言** -> 自动启用 **English** 界面（`default_locale: "en"`）。
  - 若浏览器为**简体中文或繁体中文（`zh*`）** -> 自动启用**中文**界面。
- **设置内手动切换**：点击工作台左侧 **设置（Settings）** 中的语言选项，可在 **自动检测 / English / 中文** 之间自由切换并持久化保存至 `chrome.storage.local`（`tabagent_language`），Popup 与工作台页面会同步生效。

---

## 发布文件清单与校验信息

仓库根目录与 Releases 中提供的发布文件及校验值如下（下载后建议核对哈希值以确保文件完整）：

### 当前主线正式版本（推荐下载）

| 文件名 | 类型与规格 | 文件大小 | SHA-256 | MD5 |
|---|---|---|---|---|
| **`TabAgent-Lite.zip`** | **Chrome MV3 纯浏览器端 All-in-One 扩展（`v1.1.0` / Release `v2.1.0`，含 `21` 个文件，自动中英双语）** | `55,148` 字节 (`53.86 KB`) | `1E37128775B4A7FB17E4C13E408BEC828696484E04E684DE96B37154E2E082D1` | `7AD7B1F91B29C779BDF58331F82B754C` |

### 历史早期测试版本（归档保留，不删除）

| 文件名 | 类型与规格 | 文件大小 | SHA-256 | MD5 |
|---|---|---|---|---|
| `agentlimb-chrome-win7.zip` | 早期测试版 Chrome MV3 扩展包（需配合 Studio EXE） | `1,831,202` 字节 (`1.75 MB`) | `EFAB8D529DB627D8D3C774917C417AD864762B1314DBB9EC9EBFF16CD32161AC` | `E799DBDA58A50395047CBE4E7A33FACE` |
| `AgentLimb_Studio_Win7.exe` | 早期测试版 Python 3.8 / PyInstaller 桌面端控制程序 | `9,748,752` 字节 (`9.30 MB`) | `FA9BA44693091A963CBBCE544B859A3DFE5F22436489C60A633F670EA55F3A8B` | `14146DA24FD32F686E8A28841218482E` |

> 可在 Windows PowerShell 中运行以下命令校验文件完整性：
> ```powershell
> Get-FileHash TabAgent-Lite.zip -Algorithm SHA256
> ```

---

## 项目源码目录结构

解压 `TabAgent-Lite.zip` 后，扩展内部共包含 21 个原生文件，结构清晰简洁：

```text
TabAgent-Lite/
├── manifest.json                 # MV3 权限配置（storage / activeTab / scripting / tabs + <all_urls> + default_locale: en）
├── i18n.js                       # 中英双语运行时切换模块（自动检测 + tabagent_language 手动偏好）
├── background.js                 # Service Worker：大模型 Fetch 请求、Tools 定义与 Agent 循环调度
├── content.js                    # 页面注入脚本：无障碍树提取、元素定位、高亮反馈与事件模拟
├── popup.html / .css / .js       # 扩展图标弹窗 UI（“打开 AI 工作台” + “设置”）
├── chat.html / .css / .js        # 独立标签页 AI 工作台 UI（左侧配置栏 + 右侧对话区）
├── _locales/
│   ├── en/messages.json          # 英文语言包
│   ├── zh/messages.json          # 中文基础语言包
│   ├── zh_CN/messages.json       # 简体中文语言包
│   └── zh_TW/messages.json       # 繁体中文对应语言包
├── icons/                        # 原创钴蓝风格矢量（SVG）与多尺寸 PNG 图标（16 / 48 / 128）
├── LICENSE                       # MIT 开源协议（适用于 TabAgent-Lite）
├── README.md                     # 扩展内置说明文档
└── .gitignore                    # Git 忽略规则
```

---

## 环境要求

- **操作系统**：Windows 7 SP1 64 位（推荐安装 KB2999226 / UCRT 及 SHA-2 补丁），同样完美兼容 Windows 10 / 11、macOS 与 Linux
- **浏览器**：Google Chrome `109.0.5414.120`（Windows 7 官方最终版）或任意基于 Chromium `88+` 的现代浏览器（Chrome / Edge 等）
- **大模型接口**：任意兼容 OpenAI `/v1/chat/completions` 与 Function Calling（`tools`）格式的服务：
  - 云端 API：DeepSeek、OpenAI、通义千问（DashScope 兼容模式）、SiliconFlow 等
  - 本地 / 局域网模型：Ollama、LM Studio、vLLM（推荐支持工具调用的模型，如 `qwen2.5` 系列等）

---

## 快速使用指南

### 第一步：下载并解压 `TabAgent-Lite.zip`

1. 从本仓库根目录或 **Releases** 页面下载 **`TabAgent-Lite.zip`**。
2. 将压缩包完整解压到一个**纯英文路径（不含中文或非 ASCII 字符）**的目录下，例如：
   ```text
   C:\TabAgent-Lite
   ```
   > ⚠️ **Windows 环境重要提醒**：Chrome 在加载未打包扩展时，若目录路径中包含中文（例如中文用户名桌面 `C:\Users\张三\Desktop\...`），可能会出现脚本路径加载失败。建议统一放置于纯英文目录。

### 第二步：安装到 Chrome 浏览器

1. 打开 Chrome 地址栏并访问：
   ```text
   chrome://extensions
   ```
2. 开启右上角的 **开发者模式（Developer mode）**。
3. 点击左上角 **加载已解压的扩展程序（Load unpacked）**，选择解压后的 `TabAgent-Lite` 目录（内含 `manifest.json`）：即可完成安装。

### 第三步：配置语言与大模型接口

1. 点击浏览器右上角扩展栏中的 **TabAgent-Lite** 图标。
2. 点击 **「打开 AI 工作台」** 或 **「设置」**，在独立标签页左侧配置区填入参数：
   - **界面语言（Language）**：默认根据浏览器自动识别，也可手动切换为 `English` 或 `中文`。
   - **快速预设**：内置 DeepSeek、OpenAI、Ollama 本地、通义千问等一键预设模板。
   - **接口地址 (API URL)**：支持填写完整地址（如 `https://api.deepseek.com/v1/chat/completions`）或仅填 Base URL（自动补全 `/v1/chat/completions`）。
   - **密钥 (API Key)**：填写你的 API Key（连接本地 Ollama 时可留空）。
   - **模型名称 (Model)**：例如 `deepseek-chat`、`gpt-4o-mini`、`qwen2.5:7b`。
   - **单轮最大工具步数**：默认 **`50`** 步；若输入 **大于 `50` 的数字或 `0`**，将自动启用 **无上限模式**。
3. 点击 **「保存配置」**：数据将持久化保存在 `chrome.storage.local` 中。

### 第四步：选择目标网页并下达指令

1. 在左侧 **「操控目标标签页」** 下拉框中确认要操作的网页（默认自动选择最近活跃的普通网页，也可直接通过 AI 的 `navigate` 工具新建并打开网址）。
2. 在右侧对话输入框输入自然语言任务（`Enter` 发送，`Shift + Enter` 换行），例如：
   - *“读取当前页面内容，总结核心信息并列出可操作按钮”*
   - *“帮我打开 https://www.baidu.com 并搜索 Windows 7 Chrome 109”*
   - *“分析当前页面的登录/检索表单，填入对应信息并提交”*
3. 执行过程中，工作台会实时展开每一步的工具调用详情与耗时，目标网页上的被操作元素也会同步出现**天蓝色高亮框与点击波纹**；如需中途取消，随时点击 **「停止执行」** 即可。

---

## 内置工具与执行机制

```text
┌────────────────────────┐    chrome.runtime.Port    ┌──────────────────────────┐
│  独立标签页工作台         │ ◄────── (实时事件流) ────► │  Service Worker          │
│  chat.html / chat.js     │      + 20s 心跳保活       │  background.js           │
└──────────────────────────┘                           └──────────┬───────┬───────┘
                                                                  │       │
                fetch (host_permissions: <all_urls> 绕过 CORS) ───┘       │ chrome.scripting
                                  ▼                                       ▼ .executeScript
                     ┌──────────────────────────┐            ┌──────────────────────────┐
                     │ OpenAI 兼容大模型 API     │            │ 目标网页注入脚本          │
                     │ DeepSeek / OpenAI /      │            │ content.js               │
                     │ Ollama / Qwen            │            │ (无障碍树 + 高亮 + 交互) │
                     └──────────────────────────┘            └────────────────────┘
```

| 工具名称 | 核心能力说明 |
|---|---|
| `read_page` | 扫描目标网页（含同源 `iframe` 与开放 Shadow DOM）的可交互元素并分配稳定 `ref` 编号，同时提取页面标题、URL、滚动状态与正文摘要；密码及银行卡类敏感字段自动脱敏为 `[redacted]` |
| `click_element` | 根据 `ref`（或备用 CSS 选择器）自动滚动元素至视口中央、显示高亮与点击波纹，并触发完整 Pointer / Mouse 点击事件；若点击引发跳转会自动等待新页面加载完成 |
| `input_text` | 向 `<input>`、`<textarea>`、`<select>` 或 `contenteditable` 元素写入值并触发原生事件（兼容 React / Vue 受控组件），支持 `press_enter` 回车提交 |
| `navigate` | 控制目标标签页跳转至指定 `http/https` 网址，或执行 `back` / `forward` / `reload`，并在页面加载完成后返回最新状态 |
| `scroll_page` | 支持向下、向上、滚动到顶部或底部，辅助观察长页面折叠区域 |

---

## 常见问题排查

| 现象 | 原因说明 | 解决方法 |
|---|---|---|
| Chrome 加载扩展提示无法读取 JS 文件 | 解压路径包含中文或特殊非 ASCII 字符 | 将 `TabAgent-Lite` 文件夹移动到纯英文路径（如 `C:\TabAgent-Lite`）后重新加载 |
| 提示“属于浏览器受限页面，无法注入脚本” | 目标标签页是 `chrome://`、`edge://`、扩展商店或空白页 | 切换到普通 `http/https` 网页，或直接让 AI 执行 `navigate` 打开目标网址 |
| 请求大模型时报错或一直无响应 | API 地址有误、Key 无效，或模型不支持 Function Calling（`tools`） | 检查接口地址是否兼容 OpenAI 格式；若使用本地 Ollama，请确认已开启且选用了支持工具调用的模型 |
| 这个纯扩展版能否直接连本地 CLI 智能体（如 Codex / Claude Code）？ | 纯扩展版内置了大脑循环，只连接大模型 API 服务端，不作为 MCP Server 对外提供控制端口 | 如需由外部 MCP 智能体客户端反向驱动浏览器，请使用带有本地 Bridge 的双端架构版本 |

---

## 开源协议与历史版本归档

- **当前主线（`TabAgent-Lite.zip`）**：采用独立重构架构与原创图标资源，基于 **MIT License** 开源（完整协议文本位于压缩包内的 `LICENSE` 文件，可自由学习、修改、二次开发与分发。
- **历史早期测试版（`v1.0.0`：`agentlimb-chrome-win7.zip` & `AgentLimb_Studio_Win7.exe`）**：作为早期探索性测试版保留于仓库根目录与 `v1.0.0` Release 中，其代码基于原作者海森堡（[hooosberg/AgentLimb](https://github.com/hooosberg/AgentLimb)）构建，仍沿用其原有的 **Business Source License 1.1 (BSL 1.1)**（详见仓库根目录 [`LICENSE`](./LICENSE)）。

---

## 反馈与致谢

- 无障碍树元素引用与敏感字段脱敏等浏览器自动化设计思路受开源社区先驱项目启发，在此一并致谢。
- 欢迎通过 GitHub Issues 提交 Bug 反馈或功能建议，也可通过邮箱联系维护者：
  - **反馈邮箱**：[`rntacwljomxmxik@suiemail.com`](mailto:rntacwljomxmxik@suiemail.com)
