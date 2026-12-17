/**
 * TabAgent-Lite Shared Bilingual i18n Module (v1.3.0)
 * Pure synchronous dictionary & browser language detection (no direct storage access).
 * Dependencies: none
 */
(function (globalScope) {
  'use strict';

  function getRawBrowserLanguage() {
    try {
      if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function') {
        const uiLang = chrome.i18n.getUILanguage();
        if (uiLang) return uiLang;
      }
    } catch (err) {
      console.warn('[TabAgent-Lite i18n] getUILanguage failed:', err.message);
    }

    if (typeof navigator !== 'undefined') {
      return navigator.language || (Array.isArray(navigator.languages) && navigator.languages[0]) || 'en';
    }
    return 'en';
  }

  function detectBrowserLanguage() {
    const raw = String(getRawBrowserLanguage() || '').trim().toLowerCase();
    return /^zh(?:[-_]|$)/.test(raw) ? 'zh' : 'en';
  }

  function normalizePreference(pref) {
    if (pref === 'zh' || pref === 'en' || pref === 'auto') return pref;
    return 'auto';
  }

  function resolveLanguage(pref) {
    const clean = normalizePreference(pref);
    if (clean === 'zh' || clean === 'en') return clean;
    return detectBrowserLanguage();
  }

  const MESSAGES = {
    en: {
      // Popup
      popup_subtitle: 'v1.3.0 · Win7 Chrome 109',
      popup_model_config: 'Model',
      popup_not_configured: 'Not Configured',
      popup_skills_label: 'Custom Skills',
      popup_skills_count: '{n} enabled',
      popup_tab_mode_label: 'Tab Routing',
      popup_tab_mode_auto: 'Auto (Natural Language)',
      popup_read_failed: 'Failed to read status',
      popup_open_workbench: 'Open AI Workbench',
      popup_manage_skills: 'Skills',
      popup_settings: 'Settings',
      popup_footer: 'v1.3.0 · Pure Browser MV3 · Zero Server',

      // Workbench Shell & Sidebar
      chat_page_title: 'TabAgent-Lite · AI Workbench',
      btn_new_chat: 'New Chat',
      sidebar_history_title: 'Conversations',
      sidebar_history_empty: 'No saved conversations yet',
      sidebar_skills_btn: 'Skills',
      sidebar_settings_btn: 'Model Settings',
      btn_toggle_sidebar_title: 'Toggle Sidebar',
      btn_delete_conv_title: 'Delete conversation',
      conv_untitled: 'New Conversation',
      mode_chat: 'Chat',
      mode_control: 'Control',
      mode_chat_badge: 'Chat Mode',
      mode_control_badge: 'Control Mode',
      mode_chat_title: 'Pure text chat — no browser tools or tab injection',
      mode_control_title: 'Browser agent — auto-matches tabs, iframes & editors',
      topbar_model_unset: 'Configure model',
      topbar_model_title: 'Click to open Model Settings',

      // Run Status
      status_ready: 'Ready',
      status_running: 'Running...',
      status_connecting: 'Connecting...',
      status_thinking_limited: 'Thinking ({step}/{maxSteps})...',
      status_thinking_unlimited: 'Thinking (Round {step})...',
      status_executing_tool: 'Tool: {tool}',

      // Welcome & Prompt Chips
      welcome_title: 'TabAgent-Lite',
      welcome_version: 'v1.3.0',
      welcome_desc_control: 'Control Mode automatically discovers your open tabs from natural language—read pages, cross iframes, edit online code, or invoke custom @skills.',
      welcome_desc_chat: 'Pure Chat Mode answers questions and writes code directly without touching any browser tabs. Type @ to attach custom skills.',
      chip_ctrl_1_label: 'Summarize current webpage',
      chip_ctrl_1_prompt: 'Read the active webpage, summarize its key information, and list the main interactive actions.',
      chip_ctrl_2_label: 'Search on Google',
      chip_ctrl_2_prompt: 'Open https://www.google.com and search for Windows 7 Chrome 109 MV3',
      chip_ctrl_3_label: 'Inspect open tabs',
      chip_ctrl_3_prompt: 'List my open webpage tabs and summarize what is on the most relevant page.',
      chip_chat_1_label: 'Explain a concept',
      chip_chat_1_prompt: 'Explain how Manifest V3 Service Workers maintain long-lived connections with Ports in 5 bullet points.',
      chip_chat_2_label: 'Refactor code snippet',
      chip_chat_2_prompt: 'Give me a clean vanilla JS debounce helper with comments explaining edge cases.',
      chip_chat_3_label: 'Draft structured notes',
      chip_chat_3_prompt: 'Help me draft a concise engineering checklist for releasing a browser extension.',

      // Composer & @Skill Autocomplete
      composer_placeholder_control: 'Tell AI what to do on any tab (type @ to invoke a skill)...',
      composer_placeholder_chat: 'Ask anything in pure chat mode (type @ to attach a skill)...',
      composer_tip: 'Enter send · Shift+Enter newline · @ skills',
      btn_at_skill_title: 'Insert @ to invoke a custom skill',
      btn_stop: 'Stop',
      btn_send: 'Send',
      at_popup_header: 'Enabled Skills',
      at_popup_empty: 'No matching enabled skills',
      mounted_skills_label: 'Skills:',

      // Messages & Tool Cards
      step_running: 'Running',
      step_done: '{ms}ms',
      step_failed: 'Failed',
      step_args: 'Arguments',
      step_result: 'Output',
      step_error: 'Error',
      btn_copy: 'Copy',
      btn_copied: 'Copied',
      bubble_thinking: 'Thinking...',
      bubble_executing: 'Running {name}...',
      bubble_done_fallback: '(Completed)',
      msg_sw_disconnected: 'Connection to background Service Worker dropped. Please try again.',
      msg_run_error: 'Execution error: {error}',
      msg_unknown_error: 'Unknown error',
      msg_run_aborted: 'Stopped by user.',
      msg_send_failed: 'Failed to send prompt: {error}',
      msg_save_required: 'Please configure and save API URL and Model Name first.',

      // Settings Drawer
      settings_drawer_title: 'Model Settings',
      btn_close: 'Close',
      field_language: 'Language',
      lang_opt_auto: 'Auto (Browser: {detected})',
      lang_opt_en: 'English',
      lang_opt_zh: '中文 (Chinese)',
      lang_hint: 'Follows browser UI language when set to Auto.',
      lang_name_zh: 'Chinese',
      lang_name_en: 'English',
      lang_saved_toast: 'Language updated: {label}',
      field_preset: 'Provider Preset',
      preset_placeholder: '-- Select preset or custom --',
      preset_deepseek: 'DeepSeek (deepseek-chat)',
      preset_openai: 'OpenAI (gpt-4o-mini)',
      preset_ollama: 'Ollama Local (http://localhost:11434)',
      preset_qwen: 'Qwen DashScope (qwen-plus)',
      field_api_url: 'API URL',
      api_url_placeholder: 'https://api.openai.com/v1/chat/completions',
      api_url_hint: 'Accepts Base URL or full /chat/completions endpoint.',
      field_api_key: 'API Key',
      api_key_placeholder: 'sk-... (optional for local Ollama)',
      btn_toggle_key_title: 'Show/Hide API Key',
      btn_show: 'Show',
      btn_hide: 'Hide',
      field_model: 'Model',
      model_select_placeholder: '-- Pick fetched model --',
      model_placeholder: 'Enter or pick a model (e.g. gpt-4o-mini)',
      btn_fetch_models: 'Fetch Models',
      btn_fetching_models: 'Fetching...',
      models_status_loaded: 'Loaded {n} models',
      models_status_loaded_ollama: 'Loaded {n} local Ollama models',
      models_status_fallback: 'Could not auto-fetch models ({error}). Enter model name manually.',
      models_status_need_url: 'Enter an API URL first to fetch models.',
      field_max_steps: 'Max Steps per Turn (Control Mode)',
      max_steps_placeholder: 'Default 50 (>50 or 0 = unlimited)',
      max_steps_hint_limited: 'Active: up to {n} steps (>50 or 0 = unlimited)',
      max_steps_hint_unlimited: 'Active: Unlimited (runs until done or stopped)',
      btn_save_config: 'Save Settings',
      err_empty_api_url: 'Please enter an API URL',
      err_empty_model: 'Please enter a Model Name',
      feedback_saved: 'Settings saved (Max steps: {steps})',
      steps_unlimited_label: 'Unlimited',
      steps_count_label: '{n} steps',

      // Skills Drawer
      skills_drawer_title: 'Custom Skills',
      skills_drawer_hint: 'Use @skill-name in the composer to mount rules directly, or let Control Mode read enabled skills on demand via read_skill.',
      btn_add_skill: 'New Skill',
      btn_import_skills: 'Import JSON',
      btn_export_skills: 'Export JSON',
      skills_empty: 'No custom skills yet. Create one to teach TabAgent repeatable workflows or rules.',
      skill_form_new: 'Create Skill',
      skill_form_edit: 'Edit Skill',
      field_skill_name: 'Skill Name (@trigger)',
      skill_name_placeholder: 'e.g. github-review or page-summary (no spaces)',
      field_skill_desc: 'Short Description',
      skill_desc_placeholder: 'Shown in @ autocomplete & system skill directory',
      field_skill_content: 'Skill Rules / Instructions',
      skill_content_placeholder: 'Write step-by-step rules, output format, or constraints the AI must follow...',
      field_skill_enabled: 'Enabled',
      btn_save_skill: 'Save Skill',
      btn_cancel: 'Cancel',
      btn_edit: 'Edit',
      btn_delete: 'Delete',
      skill_err_empty_name: 'Skill name is required',
      skill_err_space_name: 'Skill name cannot contain spaces',
      skill_err_dup_name: 'A skill named "@{name}" already exists',
      skill_err_empty_content: 'Skill rules content is required',
      skill_saved_toast: 'Saved skill @{name}',
      skill_deleted_toast: 'Deleted skill @{name}',
      skill_exported_toast: 'Exported {n} skills to JSON',
      skill_export_empty: 'No skills to export',
      skill_imported_toast: 'Imported {added} new, updated {updated} skills',
      skill_import_invalid: 'Invalid skills JSON: {error}',

      // Background errors
      bg_no_web_tab: 'No controllable webpage tab found (http/https/file). Open a webpage or use navigate/manage_tabs.',
      bg_tab_closed: 'Tab was closed',
      bg_load_timeout: 'Page load timed out; continuing execution',
      bg_tab_not_found: 'Tab {tabId} does not exist',
      bg_tab_restricted: 'Page ({url}) is a restricted browser page and cannot be scripted',
      bg_content_not_ready: 'content.js failed to initialize properly',
      bg_no_script_result: 'Script execution returned no result',
      bg_empty_script_result: 'Page script returned an empty result',
      bg_nav_missing_url: 'navigate is missing the url parameter',
      bg_nav_no_tab: 'No webpage tab available to navigate',
      bg_nav_http_only: 'For security, navigate only supports http/https URLs: {url}',
      bg_unknown_tool: 'Unknown tool: {name}',
      bg_missing_api_url: 'API URL is not configured',
      bg_api_error: 'API error ({status}): {detail}',
      bg_bad_response: 'Unexpected LLM response format: missing choices field',
      bg_missing_config: 'Please configure and save API URL and Model Name in Settings first',
      bg_bad_tool_args: 'Failed to parse tool JSON arguments: {error}',
      bg_done_fallback: 'Done.',
      bg_max_steps_reached: 'Reached maximum tool steps limit ({maxSteps} rounds). Send a follow-up to continue.',
      bg_snapshot_folded: 'Earlier page snapshot folded to stay within context window limits',
      bg_ref_expired: 'Element ref={ref} is no longer valid (page changed). Call read_page again.',
      bg_tab_invalid_id: 'A valid numeric tab_id is required for this tab action',
      bg_models_empty: 'Endpoint returned an empty model list',
      bg_models_timeout: 'Request timed out',
      bg_models_fetch_failed: 'Failed to fetch model list',
      bg_skill_missing_name: 'read_skill requires a skill name',
      bg_skill_not_found: 'Enabled skill "{name}" was not found',
    },

    zh: {
      // Popup
      popup_subtitle: 'v1.3.0 · Win7 Chrome 109',
      popup_model_config: '当前模型',
      popup_not_configured: '未配置',
      popup_skills_label: '自定义技能',
      popup_skills_count: '已启用 {n} 项',
      popup_tab_mode_label: '选页方式',
      popup_tab_mode_auto: '自然语言自动控制',
      popup_read_failed: '读取状态失败',
      popup_open_workbench: '打开 AI 工作台',
      popup_manage_skills: '技能管理',
      popup_settings: '模型配置',
      popup_footer: 'v1.3.0 · 纯浏览器端 MV3 · 零本地服务',

      // Workbench Shell & Sidebar
      chat_page_title: 'TabAgent-Lite · AI 工作台',
      btn_new_chat: '新建对话',
      sidebar_history_title: '历史对话',
      sidebar_history_empty: '暂无本地对话记录',
      sidebar_skills_btn: '技能管理',
      sidebar_settings_btn: '模型配置',
      btn_toggle_sidebar_title: '折叠/展开侧边栏',
      btn_delete_conv_title: '删除对话',
      conv_untitled: '新对话',
      mode_chat: '聊天',
      mode_control: '控制',
      mode_chat_badge: '聊天模式',
      mode_control_badge: '控制模式',
      mode_chat_title: '纯文字对话：不传任何浏览器工具，不读取或操控标签页',
      mode_control_title: '浏览器智能体：自然语言自动选页、跨 iframe 与编辑器操控',
      topbar_model_unset: '去配置模型',
      topbar_model_title: '点击打开模型配置',

      // Run Status
      status_ready: '就绪',
      status_running: '执行中...',
      status_connecting: '连接中...',
      status_thinking_limited: '思考中 ({step}/{maxSteps})...',
      status_thinking_unlimited: '思考中 (第 {step} 轮)...',
      status_executing_tool: '工具: {tool}',

      // Welcome & Prompt Chips
      welcome_title: 'TabAgent-Lite',
      welcome_version: 'v1.3.0',
      welcome_desc_control: '控制模式支持自然语言自动识别并操控任意已打开网页，穿透跨域 iframe 与代码编辑器，并可通过 @技能名称 调用自定义规则。',
      welcome_desc_chat: '聊天模式专注纯文字问答与代码编写，不注入或操作任何网页标签页。输入 @ 可随时挂载自定义技能。',
      chip_ctrl_1_label: '总结当前网页',
      chip_ctrl_1_prompt: '读取当前活跃网页内容，总结核心信息并列出主要可操作入口。',
      chip_ctrl_2_label: '打开百度搜索',
      chip_ctrl_2_prompt: '帮我打开 https://www.baidu.com 并搜索 Win7 Chrome 109',
      chip_ctrl_3_label: '查看所有标签页',
      chip_ctrl_3_prompt: '列出我当前打开的网页标签页，并概括最相关页面的核心内容。',
      chip_chat_1_label: '原理解析',
      chip_chat_1_prompt: '用 5 条要点解释 Manifest V3 中 Service Worker 如何通过 Port 保活。',
      chip_chat_2_label: '编写工具函数',
      chip_chat_2_prompt: '写一个零依赖原生 JS 防抖函数，并说明常见边界情况。',
      chip_chat_3_label: '梳理发布清单',
      chip_chat_3_prompt: '帮我起草一份 Chrome 浏览器扩展发布前的精简自检清单。',

      // Composer & @Skill Autocomplete
      composer_placeholder_control: '输入自然语言指令控制任意网页（输入 @ 调用技能）...',
      composer_placeholder_chat: '输入任意问题进行纯文本对话（输入 @ 挂载技能）...',
      composer_tip: 'Enter 发送 · Shift+Enter 换行 · @ 调用技能',
      btn_at_skill_title: '插入 @ 触发技能补全',
      btn_stop: '停止',
      btn_send: '发送',
      at_popup_header: '已启用技能',
      at_popup_empty: '没有匹配的已启用技能',
      mounted_skills_label: '已挂载技能:',

      // Messages & Tool Cards
      step_running: '执行中',
      step_done: '{ms}ms',
      step_failed: '失败',
      step_args: '参数',
      step_result: '输出',
      step_error: '错误',
      btn_copy: '复制',
      btn_copied: '已复制',
      bubble_thinking: '正在思考...',
      bubble_executing: '正在执行 {name}...',
      bubble_done_fallback: '（操作已完成）',
      msg_sw_disconnected: '与后台 Service Worker 的连接意外断开，请重试。',
      msg_run_error: '执行出错: {error}',
      msg_unknown_error: '未知错误',
      msg_run_aborted: '已手动停止。',
      msg_send_failed: '发送指令失败: {error}',
      msg_save_required: '请先在模型配置中填写并保存接口地址与模型名称。',

      // Settings Drawer
      settings_drawer_title: '模型配置',
      btn_close: '关闭',
      field_language: '界面语言 (Language)',
      lang_opt_auto: '自动（跟随浏览器：{detected}）',
      lang_opt_en: 'English (英文)',
      lang_opt_zh: '中文 (简体/繁体)',
      lang_hint: '选择“自动”时中文浏览器默认中文，其他语言默认英文。',
      lang_name_zh: '中文',
      lang_name_en: '英文',
      lang_saved_toast: '语言已切换为：{label}',
      field_preset: '服务商预设',
      preset_placeholder: '-- 选择预设或自定义 --',
      preset_deepseek: 'DeepSeek (deepseek-chat)',
      preset_openai: 'OpenAI (gpt-4o-mini)',
      preset_ollama: 'Ollama 本地 (http://localhost:11434)',
      preset_qwen: '通义千问 DashScope (qwen-plus)',
      field_api_url: '接口地址 (API URL)',
      api_url_placeholder: 'https://api.deepseek.com/v1/chat/completions',
      api_url_hint: '支持 Base URL 或完整 /chat/completions 地址，将自动推导 /models。',
      field_api_key: '密钥 (API Key)',
      api_key_placeholder: 'sk-... (本地 Ollama 可留空)',
      btn_toggle_key_title: '显示/隐藏密钥',
      btn_show: '显示',
      btn_hide: '隐藏',
      field_model: '模型选择 (Model)',
      model_select_placeholder: '-- 从已拉取列表中选择 --',
      model_placeholder: '选择或手动输入模型名称（如 deepseek-chat）',
      btn_fetch_models: '获取模型',
      btn_fetching_models: '拉取中...',
      models_status_loaded: '已获取 {n} 个模型',
      models_status_loaded_ollama: '已获取 {n} 个本地 Ollama 模型',
      models_status_fallback: '无法自动拉取模型列表（{error}），可直接在下方手动输入并保存。',
      models_status_need_url: '请先填写 API URL 再获取模型列表。',
      field_max_steps: '单轮最大工具步数（控制模式）',
      max_steps_placeholder: '默认 50（大于 50 或填 0 为无上限）',
      max_steps_hint_limited: '当前生效：最多 {n} 步（大于 50 或填 0 为无上限）',
      max_steps_hint_unlimited: '当前生效：无上限（持续执行直到完成或手动停止）',
      btn_save_config: '保存配置',
      err_empty_api_url: '请填写接口地址 (API URL)',
      err_empty_model: '请填写模型名称 (Model)',
      feedback_saved: '配置已保存（最大步数：{steps}）',
      steps_unlimited_label: '无上限',
      steps_count_label: '{n} 步',

      // Skills Drawer
      skills_drawer_title: '自定义技能管理',
      skills_drawer_hint: '在输入框中键入 @技能名称 即可优先注入完整规则；控制模式下模型也可通过 read_skill 按需阅读已启用技能。',
      btn_add_skill: '新建技能',
      btn_import_skills: '导入 JSON',
      btn_export_skills: '导出 JSON',
      skills_empty: '暂无自定义技能。新建一个技能来沉淀固定工作流或网页操作规范。',
      skill_form_new: '新建技能',
      skill_form_edit: '编辑技能',
      field_skill_name: '技能短名称（@触发词）',
      skill_name_placeholder: '例如 网页总结 或 github-pr（不可含空格）',
      field_skill_desc: '简短说明',
      skill_desc_placeholder: '展示在 @ 补全列表与系统技能目录中',
      field_skill_content: '技能规则正文',
      skill_content_placeholder: '填写 AI 必须先阅读并严格遵守的操作步骤、输出格式或约束规则...',
      field_skill_enabled: '启用此技能',
      btn_save_skill: '保存技能',
      btn_cancel: '取消',
      btn_edit: '编辑',
      btn_delete: '删除',
      skill_err_empty_name: '请填写技能名称',
      skill_err_space_name: '技能名称不能包含空格',
      skill_err_dup_name: '技能 "@{name}" 已存在，请换一个名称',
      skill_err_empty_content: '请填写技能规则正文',
      skill_saved_toast: '已保存技能 @{name}',
      skill_deleted_toast: '已删除技能 @{name}',
      skill_exported_toast: '已导出 {n} 项技能为 JSON',
      skill_export_empty: '暂无可导出的技能',
      skill_imported_toast: '导入完成：新增 {added} 项，更新 {updated} 项',
      skill_import_invalid: '技能 JSON 格式无效：{error}',

      // Background errors
      bg_no_web_tab: '未找到可操控的普通网页标签页（http/https/file），请先打开网页或由 AI 调用 navigate 打开。',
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
      bg_api_error: '接口返回错误 ({status}): {detail}',
      bg_bad_response: '模型返回格式异常：缺少 choices 字段',
      bg_missing_config: '请先在模型配置中填写并保存 API URL 与模型名称',
      bg_bad_tool_args: '工具参数 JSON 解析失败: {error}',
      bg_done_fallback: '操作已完成。',
      bg_max_steps_reached: '已达到单轮最大工具执行步数上限 ({maxSteps} 轮)，如需继续请发送下一步指令。',
      bg_snapshot_folded: '早期页面观察结果已折叠以防止超出上下文长度限制',
      bg_ref_expired: '元素编号 ref={ref} 已失效（页面可能已刷新或跳转），请重新调用 read_page 获取最新编号',
      bg_tab_invalid_id: '该标签页操作需要有效的数字 tab_id',
      bg_models_empty: '接口返回的模型列表为空',
      bg_models_timeout: '请求超时',
      bg_models_fetch_failed: '拉取模型列表失败',
      bg_skill_missing_name: 'read_skill 缺少技能名称参数',
      bg_skill_not_found: '未找到已启用的技能 "{name}"',
    },
  };

  function t(lang, key, vars) {
    const resolvedLang = lang === 'zh' ? 'zh' : 'en';
    const dict = MESSAGES[resolvedLang] || MESSAGES.en;
    let template = dict[key] != null ? dict[key] : (MESSAGES.en[key] != null ? MESSAGES.en[key] : key);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach((varKey) => {
        const val = vars[varKey] == null ? '' : vars[varKey];
        template = template.split(`{${varKey}}`).join(String(val));
      });
    }
    return template;
  }

  globalScope.TabAgentI18n = Object.freeze({
    getRawBrowserLanguage,
    detectBrowserLanguage,
    normalizePreference,
    resolveLanguage,
    t,
  });
})(typeof self !== 'undefined' ? self : window);
