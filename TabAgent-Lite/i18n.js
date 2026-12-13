/**
 * TabAgent-Lite Shared i18n Module
 * Works in browser extension pages (window) and MV3 Service Worker (importScripts).
 * Auto-detects Chrome UI language: Simplified/Traditional Chinese (zh*) -> 'zh', all others -> 'en'.
 */
(function (globalScope) {
  'use strict';

  const LANG_STORAGE_KEY = 'tabagent_language';
  const CONFIG_KEY = 'tabagent_config';

  function getRawBrowserLanguage() {
    try {
      if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function') {
        const uiLang = chrome.i18n.getUILanguage();
        if (uiLang) return uiLang;
      }
    } catch (_) {}

    if (typeof navigator !== 'undefined') {
      return navigator.language || (Array.isArray(navigator.languages) && navigator.languages[0]) || 'en';
    }
    return 'en';
  }

  function detectBrowserLanguage() {
    const raw = String(getRawBrowserLanguage() || '').trim().toLowerCase();
    if (/^zh(?:[-_]|$)/.test(raw)) {
      return 'zh';
    }
    return 'en';
  }

  function normalizePreference(pref) {
    if (pref === 'zh' || pref === 'en' || pref === 'auto') {
      return pref;
    }
    return 'auto';
  }

  function resolveLanguage(pref) {
    const clean = normalizePreference(pref);
    if (clean === 'zh' || clean === 'en') return clean;
    return detectBrowserLanguage();
  }

  async function loadLanguagePreference() {
    const detected = detectBrowserLanguage();
    try {
      const stored = await chrome.storage.local.get([LANG_STORAGE_KEY, CONFIG_KEY]);
      const pref = normalizePreference(
        stored[LANG_STORAGE_KEY] != null
          ? stored[LANG_STORAGE_KEY]
          : (stored[CONFIG_KEY] && stored[CONFIG_KEY].language)
      );
      return {
        preference: pref,
        lang: resolveLanguage(pref),
        detected,
        rawBrowserLang: getRawBrowserLanguage(),
      };
    } catch (_) {
      return {
        preference: 'auto',
        lang: detected,
        detected,
        rawBrowserLang: getRawBrowserLanguage(),
      };
    }
  }

  async function saveLanguagePreference(pref) {
    const normalized = normalizePreference(pref);
    await chrome.storage.local.set({ [LANG_STORAGE_KEY]: normalized });
    return {
      preference: normalized,
      lang: resolveLanguage(normalized),
      detected: detectBrowserLanguage(),
    };
  }

  const MESSAGES = {
    en: {
      // Popup
      popup_model_config: 'Model Config',
      popup_not_configured: 'Not Configured',
      popup_target_tab: 'Target Tab',
      popup_detecting: 'Detecting...',
      popup_restricted_tab: 'Restricted page (pick tab in workbench)',
      popup_no_tab: 'No webpage detected',
      popup_read_failed: 'Failed to read status',
      popup_open_workbench: 'Open AI Workbench',
      popup_settings: 'Settings',
      popup_footer: 'Pure Browser MV3 · No Python / Node Server',

      // Chat Workbench Page
      chat_page_title: 'TabAgent-Lite · AI Workbench',
      sidebar_settings_title: 'Settings',
      field_language: 'Language',
      lang_opt_auto: 'Auto (Follow Browser: {detected})',
      lang_opt_en: 'English',
      lang_opt_zh: '中文 (Chinese)',
      lang_hint: 'Defaults to Chinese for zh/zh-TW browsers and English for others.',
      lang_saved_toast: 'Language switched to {label}',
      lang_name_zh: 'Chinese',
      lang_name_en: 'English',

      field_preset: 'Quick Preset',
      preset_placeholder: '-- Select preset or custom --',
      preset_deepseek: 'DeepSeek (deepseek-chat)',
      preset_openai: 'OpenAI (gpt-4o-mini)',
      preset_ollama: 'Ollama Local (http://localhost:11434)',
      preset_qwen: 'Qwen DashScope (qwen-plus)',

      field_api_url: 'API URL',
      api_url_placeholder: 'https://api.openai.com/v1/chat/completions',
      api_url_hint: 'Supports Base URL or full /chat/completions endpoint',

      field_api_key: 'API Key',
      api_key_placeholder: 'sk-... (optional for local Ollama)',
      btn_toggle_key_title: 'Show/Hide API Key',
      btn_show: 'Show',
      btn_hide: 'Hide',

      field_model: 'Model Name',
      model_placeholder: 'gpt-4o-mini',

      field_max_steps: 'Max Steps per Turn',
      max_steps_placeholder: 'Default 50 (>50 or 0 = unlimited)',
      max_steps_hint_limited: 'Active: up to {n} steps (default 50; >50 or 0 = unlimited)',
      max_steps_hint_unlimited: 'Active: Unlimited (runs until AI finishes or you click Stop)',

      btn_save_config: 'Save Settings',
      err_empty_api_url: 'Please enter an API URL',
      err_empty_model: 'Please enter a Model Name',
      feedback_saved: 'Saved to chrome.storage.local (Max steps: {steps})',
      steps_unlimited_label: 'Unlimited',
      steps_count_label: '{n} steps',

      sidebar_target_title: 'Target Webpage Tab',
      btn_refresh: 'Refresh',
      target_auto_option: 'Auto-select most recent webpage',
      target_tab_hint: 'AI tools (read, click, input, navigate) operate on this tab',
      btn_focus_target: 'Switch to Target Tab',
      btn_clear_chat: 'Clear Chat History',

      btn_toggle_sidebar_title: 'Toggle Sidebar',
      topbar_target_label: 'Target:',
      topbar_target_none: 'Unbound (auto-select or opened via navigate)',
      topbar_target_auto: 'Auto ({title})',
      topbar_target_empty: 'No open webpage (use navigate to open one)',
      untitled_tab: 'Untitled Tab',

      status_ready: 'Ready',
      status_running: 'Running...',
      status_connecting: 'Connecting to LLM...',
      status_thinking_limited: 'Thinking (Round {step}/{maxSteps})...',
      status_thinking_unlimited: 'Thinking (Round {step} · Unlimited)...',
      status_executing_tool: 'Running tool: {tool}',

      composer_placeholder: 'Enter an instruction, e.g.: Summarize this page, or open Google and search Win7 Chrome 109...',
      composer_tip: 'Enter to send · Shift+Enter for new line',
      btn_stop: 'Stop',
      btn_send: 'Send',

      welcome_title: 'TabAgent-Lite AI Workbench',
      welcome_desc: 'Configure your LLM API on the left and choose a target tab, then tell the AI in natural language to read pages, click buttons, fill forms, or navigate.',
      chip1_label: 'Summarize current page',
      chip1_prompt: 'Read the current webpage, summarize the key content, and list the main interactive buttons.',
      chip2_label: 'Search with Google',
      chip2_prompt: 'Open https://www.google.com and search for Win7 Chrome 109',
      chip3_label: 'Inspect page forms',
      chip3_prompt: 'Analyze the form inputs on the current page and tell me what fields need to be filled.',

      step_running: 'Running...',
      step_done: 'Done ({ms}ms)',
      step_failed: 'Failed',
      step_args: 'Arguments:',
      step_result: 'Result:',
      step_error: 'Error:',
      bubble_thinking: 'AI is thinking and planning actions...',
      bubble_executing: 'Running webpage action ({name})...',
      bubble_done_fallback: '(Completed)',
      msg_sw_disconnected: 'Connection to background Service Worker dropped. Please try again.',
      msg_run_error: 'Execution error: {error}',
      msg_unknown_error: 'Unknown error',
      msg_run_aborted: 'Task stopped by user.',
      msg_send_failed: 'Failed to send prompt: {error}',
      msg_save_required: 'Please configure and save API URL and Model Name first',

      // Background messages
      bg_no_web_tab: 'No controllable webpage tab found (http/https/file). Open a webpage first or use navigate.',
      bg_tab_closed: 'Tab was closed',
      bg_load_timeout: 'Page load timed out; continuing execution',
      bg_tab_not_found: 'Tab {tabId} does not exist',
      bg_tab_restricted: 'Current page ({url}) is a restricted browser page and cannot be scripted',
      bg_content_not_ready: 'content.js failed to initialize properly',
      bg_no_script_result: 'Script execution returned no result',
      bg_empty_script_result: 'Page script returned an empty result',
      bg_nav_missing_url: 'navigate is missing the url parameter',
      bg_nav_no_tab: 'No webpage tab available to navigate',
      bg_nav_http_only: 'For security, navigate only supports http/https URLs: {url}',
      bg_unknown_tool: 'Unknown tool: {name}',
      bg_missing_api_url: 'API URL is not configured',
      bg_api_error: 'LLM API error ({status}): {detail}',
      bg_bad_response: 'Unexpected LLM response format: missing choices field',
      bg_missing_config: 'Please configure and save API URL and Model Name in Settings first',
      bg_bad_tool_args: 'Failed to parse tool JSON arguments: {error}',
      bg_done_fallback: 'Done.',
      bg_max_steps_reached: 'Reached the maximum tool steps limit ({maxSteps} rounds) for this turn. Send a follow-up prompt to continue.',
      bg_snapshot_folded: 'Earlier page snapshot folded to stay within context window limits',
      bg_ref_expired: 'Element ref={ref} is no longer valid (page changed or refreshed). Call read_page again to get fresh refs.',
      bg_tab_invalid_id: 'A valid numeric tab_id is required for this tab action',
    },

    zh: {
      // Popup
      popup_model_config: '模型配置',
      popup_not_configured: '未配置',
      popup_target_tab: '当前目标页',
      popup_detecting: '检测中...',
      popup_restricted_tab: '当前页受限（可在工作台选页）',
      popup_no_tab: '未检测到网页',
      popup_read_failed: '读取状态失败',
      popup_open_workbench: '打开 AI 工作台',
      popup_settings: '设置',
      popup_footer: '纯浏览器端 MV3 · 无需 Python / Node 服务',

      // Chat Workbench Page
      chat_page_title: 'TabAgent-Lite · AI 工作台',
      sidebar_settings_title: '设置',
      field_language: '界面语言 (Language)',
      lang_opt_auto: '自动（跟随浏览器：{detected}）',
      lang_opt_en: 'English (英文)',
      lang_opt_zh: '中文 (简体/繁体)',
      lang_hint: '非中文浏览器默认使用英文，简体/繁体中文浏览器自动使用中文。',
      lang_saved_toast: '语言已切换为：{label}',
      lang_name_zh: '中文',
      lang_name_en: '英文',

      field_preset: '快速预设',
      preset_placeholder: '-- 选择预设或自定义 --',
      preset_deepseek: 'DeepSeek (deepseek-chat)',
      preset_openai: 'OpenAI (gpt-4o-mini)',
      preset_ollama: 'Ollama 本地 (http://localhost:11434)',
      preset_qwen: '通义千问 DashScope (qwen-plus)',

      field_api_url: '接口地址 (API URL)',
      api_url_placeholder: 'https://api.deepseek.com/v1/chat/completions',
      api_url_hint: '支持填写 Base URL 或完整 /chat/completions 地址',

      field_api_key: '密钥 (API Key)',
      api_key_placeholder: 'sk-... (本地 Ollama 可留空)',
      btn_toggle_key_title: '显示/隐藏密钥',
      btn_show: '显示',
      btn_hide: '隐藏',

      field_model: '模型名称 (Model)',
      model_placeholder: 'deepseek-chat',

      field_max_steps: '单轮最大工具步数',
      max_steps_placeholder: '默认 50（大于 50 或填 0 为无上限）',
      max_steps_hint_limited: '当前生效：最多 {n} 步（默认 50，大于 50 或填 0 为无上限）',
      max_steps_hint_unlimited: '当前生效：无上限（任务会持续执行直到 AI 完成或手动停止）',

      btn_save_config: '保存配置',
      err_empty_api_url: '请填写接口地址 (API URL)',
      err_empty_model: '请填写模型名称 (Model)',
      feedback_saved: '配置已保存（最大步数：{steps}）',
      steps_unlimited_label: '无上限',
      steps_count_label: '{n} 步',

      sidebar_target_title: '操控目标标签页',
      btn_refresh: '刷新',
      target_auto_option: '自动选择最近活跃网页',
      target_tab_hint: 'AI 工具（读页面、点击、输入、跳转）将作用于此标签页',
      btn_focus_target: '切换到该目标标签页',
      btn_clear_chat: '清空对话记录',

      btn_toggle_sidebar_title: '折叠/展开设置边栏',
      topbar_target_label: '目标网页:',
      topbar_target_none: '未绑定（将自动选择或由 navigate 打开）',
      topbar_target_auto: '自动 ({title})',
      topbar_target_empty: '暂无已打开网页（可用 navigate 打开）',
      untitled_tab: '未命名标签',

      status_ready: '就绪',
      status_running: '执行中...',
      status_connecting: '正在连接大模型...',
      status_thinking_limited: '思考中 (第 {step}/{maxSteps} 轮)...',
      status_thinking_unlimited: '思考中 (第 {step} 轮 · 无上限)...',
      status_executing_tool: '执行工具: {tool}',

      composer_placeholder: '输入自然语言指令，例如：读取当前页面内容，或者帮我打开百度搜索 Win7 Chrome 109...',
      composer_tip: 'Enter 发送 · Shift+Enter 换行',
      btn_stop: '停止执行',
      btn_send: '发送',

      welcome_title: 'TabAgent-Lite AI 工作台',
      welcome_desc: '在左侧填入大模型 API 配置并选择目标网页，即可通过自然语言让 AI 自动读取页面、点击按钮、填写表单或跳转网页。',
      chip1_label: '总结当前网页',
      chip1_prompt: '读取当前网页内容，总结核心信息并列出主要可操作按钮',
      chip2_label: '打开百度并搜索',
      chip2_prompt: '帮我打开 https://www.baidu.com 并搜索 Win7 Chrome 109',
      chip3_label: '检查页面表单',
      chip3_prompt: '分析当前页面的表单输入框，告诉我需要填写哪些字段',

      step_running: '执行中...',
      step_done: '完成 ({ms}ms)',
      step_failed: '失败',
      step_args: '参数:',
      step_result: '结果:',
      step_error: '错误:',
      bubble_thinking: 'AI 正在思考与规划操作...',
      bubble_executing: '正在执行网页操作 ({name})...',
      bubble_done_fallback: '（操作已完成）',
      msg_sw_disconnected: '与后台 Service Worker 的连接意外断开，请重试。',
      msg_run_error: '执行出错: {error}',
      msg_unknown_error: '未知错误',
      msg_run_aborted: '任务已被用户手动停止。',
      msg_send_failed: '发送指令失败: {error}',
      msg_save_required: '请先配置并保存 API URL 与模型名称',

      // Background messages
      bg_no_web_tab: '未找到可操控的普通网页标签页（http/https/file），请先打开一个网页或使用 navigate 跳转。',
      bg_tab_closed: '标签页已关闭',
      bg_load_timeout: '页面加载超时，已继续执行',
      bg_tab_not_found: '标签页 {tabId} 不存在',
      bg_tab_restricted: '当前页面 ({url}) 属于浏览器受限页面，无法注入脚本',
      bg_content_not_ready: 'content.js 未能正确初始化',
      bg_no_script_result: '脚本执行未返回结果',
      bg_empty_script_result: '页面脚本返回空结果',
      bg_nav_missing_url: 'navigate 缺少 url 参数',
      bg_nav_no_tab: '没有可操作的网页标签页',
      bg_nav_http_only: '出于安全考虑，navigate 仅支持 http/https 网址: {url}',
      bg_unknown_tool: '未知工具: {name}',
      bg_missing_api_url: '未配置 API URL',
      bg_api_error: '模型接口返回错误 ({status}): {detail}',
      bg_bad_response: '模型返回格式异常：缺少 choices 字段',
      bg_missing_config: '请先在左侧配置并保存 API URL 与模型名称',
      bg_bad_tool_args: '工具参数 JSON 解析失败: {error}',
      bg_done_fallback: '操作已完成。',
      bg_max_steps_reached: '已达到单轮最大工具执行步数上限 ({maxSteps} 轮)，如需继续请发送下一步指令。',
      bg_snapshot_folded: '早期页面观察结果已折叠以防止超出上下文长度限制',
      bg_ref_expired: '元素编号 ref={ref} 已失效（页面可能已刷新或跳转），请重新调用 read_page 获取最新编号',
      bg_tab_invalid_id: '该标签页操作需要有效的数字 tab_id',
    },
  };

  function t(lang, key, vars) {
    const resolvedLang = lang === 'zh' ? 'zh' : 'en';
    const dict = MESSAGES[resolvedLang] || MESSAGES.en;
    let template = dict[key] != null ? dict[key] : (MESSAGES.en[key] != null ? MESSAGES.en[key] : key);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach((varKey) => {
        template = template.split(`{${varKey}}`).join(String(vars[varKey] ?? ''));
      });
    }
    return template;
  }

  globalScope.TabAgentI18n = {
    LANG_STORAGE_KEY,
    getRawBrowserLanguage,
    detectBrowserLanguage,
    normalizePreference,
    resolveLanguage,
    loadLanguagePreference,
    saveLanguagePreference,
    t,
  };
})(typeof self !== 'undefined' ? self : window);
