/**
 * TabAgent-Lite Shared Protocol & Constants (v1.3.0)
 * Dependencies: none
 * Used by: Service Worker (importScripts), chat.html, popup.html
 */
(function (globalScope) {
  'use strict';

  const VERSION = '1.3.0';
  const PORT_NAME = 'tabagent-chat';

  const STORAGE_KEYS = Object.freeze({
    CONFIG: 'tabagent_config',
    LANGUAGE: 'tabagent_language',
    CONVERSATIONS: 'tabagent_conversations',
    ACTIVE_CONVERSATION: 'tabagent_active_conversation_id',
    SKILLS: 'tabagent_skills',
    LAST_MODE: 'tabagent_last_mode',
    LEGACY_HISTORY: 'tabagent_chat_history',
    LEGACY_TARGET_TAB: 'tabagent_target_tab_id',
  });

  const MODES = Object.freeze({
    CHAT: 'chat',
    CONTROL: 'control',
  });

  const MSG = Object.freeze({
    PING: 'PING',
    PONG: 'PONG',
    RUN_AGENT: 'RUN_AGENT',
    STOP_RUN: 'STOP_RUN',
    RUN_STATUS: 'RUN_STATUS',
    TOOL_CALL_START: 'TOOL_CALL_START',
    TOOL_CALL_RESULT: 'TOOL_CALL_RESULT',
    RUN_COMPLETE: 'RUN_COMPLETE',
    RUN_ERROR: 'RUN_ERROR',
    RUN_ABORTED: 'RUN_ABORTED',
    FETCH_MODELS: 'FETCH_MODELS',
    WORKBENCH_ACTIVATE: 'WORKBENCH_ACTIVATE',
  });

  const PRESETS = Object.freeze({
    deepseek: Object.freeze({
      apiUrl: 'https://api.deepseek.com/v1/chat/completions',
      model: 'deepseek-chat',
    }),
    openai: Object.freeze({
      apiUrl: 'https://api.openai.com/v1/chat/completions',
      model: 'gpt-4o-mini',
    }),
    ollama: Object.freeze({
      apiUrl: 'http://localhost:11434/v1/chat/completions',
      model: 'qwen2.5:7b',
    }),
    qwen: Object.freeze({
      apiUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      model: 'qwen-plus',
    }),
  });

  function normalizeMode(raw) {
    return raw === MODES.CHAT ? MODES.CHAT : MODES.CONTROL;
  }

  function parseMaxStepsSetting(rawValue) {
    const trimmed = String(rawValue == null ? '' : rawValue).trim();
    if (!trimmed) return { stored: 50, unlimited: false, effective: 50 };
    const n = Math.floor(Number(trimmed));
    if (!Number.isFinite(n) || n < 0) return { stored: 50, unlimited: false, effective: 50 };
    if (n === 0 || n > 50) return { stored: n, unlimited: true, effective: Infinity };
    return { stored: n, unlimited: false, effective: n };
  }

  function createId(prefix) {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2, 10)}`;
  }

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  root.Protocol = Object.freeze({
    VERSION,
    PORT_NAME,
    STORAGE_KEYS,
    MODES,
    MSG,
    PRESETS,
    normalizeMode,
    parseMaxStepsSetting,
    createId,
  });
})(typeof self !== 'undefined' ? self : window);
