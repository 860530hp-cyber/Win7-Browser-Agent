/**
 * TabAgent-Lite Multi-Conversation State & Compaction Module (v1.3.0)
 * Responsibilities:
 * - Create, switch, delete conversations & auto-generate short titles
 * - Compact verbose tool call args/results before persisting to chrome.storage.local
 * - Build clean context history arrays for LLM turns
 * Dependencies: protocol.js, storage.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const { normalizeMode, createId } = root.Protocol;
  const Storage = root.Storage;

  const MAX_ARG_STR_CHARS = 360;
  const MAX_RESULT_TEXT_CHARS = 500;
  const MAX_RESULT_JSON_CHARS = 1400;

  function createConversation(mode) {
    const now = Date.now();
    return {
      id: createId('conv'),
      title: '',
      mode: normalizeMode(mode),
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
  }

  function generateTitle(prompt, maxLen = 34) {
    const raw = String(prompt || '').replace(/\s+/g, ' ').trim();
    if (!raw) return '';
    const stripped = raw.replace(/(?:^|\s)@[^\s]+/g, ' ').replace(/\s+/g, ' ').trim();
    const base = stripped || raw;
    return base.length > maxLen ? `${base.slice(0, maxLen - 1)}…` : base;
  }

  function trimString(value, limit) {
    const s = String(value == null ? '' : value);
    if (s.length <= limit) return s;
    return `${s.slice(0, limit)}… (${s.length} chars)`;
  }

  function compactArgsForStorage(args) {
    if (!args || typeof args !== 'object') return {};
    const out = {};
    for (const key of Object.keys(args)) {
      const val = args[key];
      out[key] = typeof val === 'string' ? trimString(val, MAX_ARG_STR_CHARS) : val;
    }
    return out;
  }

  function compactResultForStorage(result) {
    if (result == null) return null;
    if (typeof result !== 'object') return trimString(result, MAX_RESULT_TEXT_CHARS);

    const out = {};
    for (const key of Object.keys(result)) {
      const val = result[key];
      if (val === undefined) continue;
      if (typeof val === 'string') {
        const cap = key === 'tree' || key === 'pageText' || key === 'code' || key === 'text' || key === 'content'
          ? MAX_RESULT_TEXT_CHARS
          : 260;
        out[key] = trimString(val, cap);
      } else if (Array.isArray(val)) {
        out[key] = val.slice(0, 12);
      } else {
        out[key] = val;
      }
    }

    const serialized = JSON.stringify(out);
    if (serialized.length <= MAX_RESULT_JSON_CHARS) return out;
    return {
      ok: Boolean(out.ok !== false),
      summary: trimString(serialized, MAX_RESULT_TEXT_CHARS),
    };
  }

  function compactStepsForStorage(steps) {
    if (!Array.isArray(steps)) return [];
    return steps.slice(-40).map((s) => ({
      step: s.step,
      toolCallId: s.toolCallId,
      name: s.name,
      args: compactArgsForStorage(s.args),
      status: s.status || (s.ok ? 'ok' : 'error'),
      ok: Boolean(s.ok),
      durationMs: Number.isFinite(Number(s.durationMs)) ? Number(s.durationMs) : 0,
      result: compactResultForStorage(s.result),
    }));
  }

  function compactConversationForStorage(conv) {
    return {
      ...conv,
      messages: (conv.messages || []).slice(-80).map((m) => (
        m.role === 'assistant' && Array.isArray(m.steps) && m.steps.length > 0
          ? { ...m, steps: compactStepsForStorage(m.steps) }
          : m
      )),
    };
  }

  function appendUserMessage(conv, { content, mode, skillNames }) {
    const now = Date.now();
    const message = {
      id: createId('msg'),
      role: 'user',
      content: String(content || ''),
      mode: normalizeMode(mode || conv.mode),
      skills: Array.isArray(skillNames) ? [...skillNames] : [],
      steps: [],
      isError: false,
      createdAt: now,
    };
    if (!conv.title && conv.messages.length === 0) {
      conv.title = generateTitle(content);
    }
    conv.mode = message.mode;
    conv.messages.push(message);
    conv.updatedAt = now;
    return message;
  }

  function createPendingAssistantMessage(conv, mode) {
    const now = Date.now();
    const message = {
      id: createId('msg'),
      role: 'assistant',
      content: '',
      mode: normalizeMode(mode || conv.mode),
      skills: [],
      steps: [],
      isError: false,
      pending: true,
      createdAt: now,
    };
    conv.messages.push(message);
    conv.updatedAt = now;
    return message;
  }

  function buildContextHistory(conv, limit = 12) {
    if (!conv || !Array.isArray(conv.messages)) return [];
    return conv.messages
      .filter((m) => !m.isError && !m.pending && (m.role === 'user' || m.role === 'assistant') && m.content)
      .slice(-limit)
      .map((m) => ({ role: m.role, content: m.content }));
  }

  async function persistAll(conversations, activeId) {
    const compacted = (conversations || []).map(compactConversationForStorage);
    return Storage.saveConversationsState(compacted, activeId);
  }

  root.Conversations = Object.freeze({
    createConversation,
    generateTitle,
    compactArgsForStorage,
    compactResultForStorage,
    compactStepsForStorage,
    appendUserMessage,
    createPendingAssistantMessage,
    buildContextHistory,
    persistAll,
  });
})(typeof self !== 'undefined' ? self : window);
