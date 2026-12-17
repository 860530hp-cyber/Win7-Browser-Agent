/**
 * TabAgent-Lite Background LLM Client & Model Discovery Layer (v1.3.0)
 * Responsibilities:
 * - Normalize chat completion URLs and /models endpoints (with Ollama /api/tags fallback)
 * - Fetch deduplicated sorted model lists via Service Worker (bypassing CORS)
 * - Execute OpenAI-compatible chat completion requests (with or without tools)
 * Dependencies: protocol.js, i18n.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const I18n = globalScope.TabAgentI18n;
  const MODELS_TIMEOUT_MS = 12000;

  function normalizeApiUrl(rawUrl, lang) {
    const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!clean) throw new Error(I18n.t(lang, 'bg_missing_api_url'));
    if (/\/chat\/completions$/i.test(clean) || /\/completions$/i.test(clean)) {
      return clean;
    }
    if (/\/models$/i.test(clean)) {
      return clean.replace(/\/models$/i, '/chat/completions');
    }
    if (/\/v\d+(beta\d*)?(\/openai)?$/i.test(clean)) {
      return `${clean}/chat/completions`;
    }
    return `${clean}/v1/chat/completions`;
  }

  function normalizeModelsUrl(rawUrl, lang) {
    const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!clean) throw new Error(I18n.t(lang, 'bg_missing_api_url'));
    if (/\/models$/i.test(clean)) return clean;
    if (/\/chat\/completions$/i.test(clean)) {
      return clean.replace(/\/chat\/completions$/i, '/models');
    }
    if (/\/completions$/i.test(clean)) {
      return clean.replace(/\/completions$/i, '/models');
    }
    if (/\/v\d+(beta\d*)?(\/openai)?$/i.test(clean)) {
      return `${clean}/models`;
    }
    return `${clean}/v1/models`;
  }

  function deriveOllamaTagsUrl(rawUrl) {
    try {
      const parsed = new URL(String(rawUrl || '').trim());
      const host = parsed.hostname.toLowerCase();
      const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '0.0.0.0';
      const isOllamaHint = parsed.port === '11434' || String(rawUrl).toLowerCase().includes('ollama');
      if (!isLocal && !isOllamaHint) return null;
      return `${parsed.origin}/api/tags`;
    } catch (err) {
      console.warn('[TabAgent-Lite llm] Invalid URL for Ollama fallback:', err.message);
      return null;
    }
  }

  function extractModelIds(payload) {
    const set = new Set();
    const candidates = Array.isArray(payload)
      ? payload
      : Array.isArray(payload && payload.data)
        ? payload.data
        : Array.isArray(payload && payload.models)
          ? payload.models
          : [];

    for (const item of candidates) {
      const rawId = typeof item === 'string'
        ? item
        : (item && (item.id || item.name || item.model));
      const clean = String(rawId || '').trim();
      if (clean) set.add(clean);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  async function fetchJsonWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || MODELS_TIMEOUT_MS);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      const rawText = await response.text();
      let json = null;
      try {
        json = JSON.parse(rawText);
      } catch (parseErr) {
        console.warn('[TabAgent-Lite llm] Non-JSON response from', url, parseErr.message);
      }
      return { ok: response.ok, status: response.status, rawText, json };
    } finally {
      clearTimeout(timer);
    }
  }

  function buildErrorDetail(res) {
    const errObj = res.json && res.json.error;
    if (errObj) {
      return typeof errObj === 'string' ? errObj : (errObj.message || JSON.stringify(errObj));
    }
    return (res.rawText || '').slice(0, 220) || `HTTP ${res.status}`;
  }

  async function fetchModelList({ apiUrl, apiKey, lang }) {
    const resolvedLang = lang === 'zh' ? 'zh' : 'en';
    const modelsUrl = normalizeModelsUrl(apiUrl, resolvedLang);
    const headers = { Accept: 'application/json' };
    if (apiKey && String(apiKey).trim()) {
      headers.Authorization = `Bearer ${String(apiKey).trim()}`;
    }

    let primaryError = null;
    try {
      const res = await fetchJsonWithTimeout(modelsUrl, { method: 'GET', headers }, MODELS_TIMEOUT_MS);
      if (res.ok) {
        const models = extractModelIds(res.json);
        if (models.length > 0) {
          return { ok: true, models, endpoint: modelsUrl, source: 'openai_models' };
        }
        primaryError = I18n.t(resolvedLang, 'bg_models_empty');
      } else {
        primaryError = I18n.t(resolvedLang, 'bg_api_error', {
          status: res.status,
          detail: buildErrorDetail(res),
        });
      }
    } catch (err) {
      primaryError = err && err.name === 'AbortError'
        ? I18n.t(resolvedLang, 'bg_models_timeout')
        : (err && err.message ? err.message : String(err));
    }

    const ollamaUrl = deriveOllamaTagsUrl(apiUrl);
    if (ollamaUrl) {
      try {
        const fallback = await fetchJsonWithTimeout(ollamaUrl, { method: 'GET', headers: { Accept: 'application/json' } }, MODELS_TIMEOUT_MS);
        if (fallback.ok) {
          const models = extractModelIds(fallback.json);
          if (models.length > 0) {
            return { ok: true, models, endpoint: ollamaUrl, source: 'ollama_tags' };
          }
        }
      } catch (fallbackErr) {
        console.warn('[TabAgent-Lite llm] Ollama /api/tags fallback failed:', fallbackErr.message);
      }
    }

    throw new Error(primaryError || I18n.t(resolvedLang, 'bg_models_fetch_failed'));
  }

  async function callChatCompletion({ apiUrl, apiKey, model, messages, tools, signal, lang }) {
    const resolvedLang = lang === 'zh' ? 'zh' : 'en';
    const endpoint = normalizeApiUrl(apiUrl, resolvedLang);
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey && String(apiKey).trim()) {
      headers.Authorization = `Bearer ${String(apiKey).trim()}`;
    }

    const body = {
      model,
      messages,
      temperature: Array.isArray(tools) && tools.length > 0 ? 0.2 : 0.7,
    };
    if (Array.isArray(tools) && tools.length > 0) {
      body.tools = tools;
      body.tool_choice = 'auto';
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });

    const rawText = await response.text();
    let json = null;
    try {
      json = JSON.parse(rawText);
    } catch (parseErr) {
      console.warn('[TabAgent-Lite llm] Failed to parse completion JSON:', parseErr.message);
    }

    if (!response.ok) {
      throw new Error(I18n.t(resolvedLang, 'bg_api_error', {
        status: response.status,
        detail: buildErrorDetail({ status: response.status, rawText, json }),
      }));
    }

    if (!json || !Array.isArray(json.choices) || json.choices.length === 0 || !json.choices[0].message) {
      throw new Error(I18n.t(resolvedLang, 'bg_bad_response'));
    }

    return json.choices[0].message;
  }

  root.BgLlm = Object.freeze({
    normalizeApiUrl,
    normalizeModelsUrl,
    deriveOllamaTagsUrl,
    extractModelIds,
    fetchModelList,
    callChatCompletion,
  });
})(typeof self !== 'undefined' ? self : window);
