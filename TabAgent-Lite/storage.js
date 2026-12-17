/**
 * TabAgent-Lite Unified Storage Gateway (v1.3.0)
 * Single point of access for chrome.storage.local with schema validation & v1.2 migration.
 * Dependencies: protocol.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const { STORAGE_KEYS, MODES, normalizeMode, parseMaxStepsSetting, createId } = root.Protocol;

  const MAX_CONVERSATIONS = 50;
  const MAX_MESSAGES_PER_CONV = 80;
  const MAX_SKILL_CONTENT_CHARS = 30000;

  function normalizeLanguagePref(pref) {
    if (pref === 'zh' || pref === 'en' || pref === 'auto') return pref;
    return 'auto';
  }

  function sanitizeConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const parsedSteps = parseMaxStepsSetting(src.maxSteps);
    const cachedModels = Array.isArray(src.cachedModels)
      ? Array.from(new Set(src.cachedModels.map((m) => String(m || '').trim()).filter(Boolean)))
      : [];
    return {
      apiUrl: String(src.apiUrl || '').trim(),
      apiKey: String(src.apiKey || '').trim(),
      model: String(src.model || '').trim(),
      maxSteps: parsedSteps.stored,
      language: normalizeLanguagePref(src.language),
      cachedModels,
    };
  }

  function sanitizeSkill(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name || '').trim().replace(/^@+/, '').replace(/\s+/g, '-');
    const content = String(raw.content || '').trim().slice(0, MAX_SKILL_CONTENT_CHARS);
    if (!name || !content) return null;
    return {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : createId('skill'),
      name: name.slice(0, 48),
      description: String(raw.description || '').trim().slice(0, 160),
      content,
      enabled: raw.enabled !== false,
      updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
    };
  }

  function sanitizeMessage(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const role = raw.role === 'user' || raw.role === 'assistant' ? raw.role : null;
    if (!role) return null;
    const skills = Array.isArray(raw.skills)
      ? raw.skills.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 20)
      : [];
    const steps = Array.isArray(raw.steps) ? raw.steps.slice(0, 60) : [];
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : createId('msg'),
      role,
      content: String(raw.content || ''),
      mode: normalizeMode(raw.mode),
      skills,
      steps,
      isError: Boolean(raw.isError),
      createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now(),
    };
  }

  function sanitizeConversation(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const messages = Array.isArray(raw.messages)
      ? raw.messages.map(sanitizeMessage).filter(Boolean).slice(-MAX_MESSAGES_PER_CONV)
      : [];
    const now = Date.now();
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : createId('conv'),
      title: String(raw.title || '').trim().slice(0, 60),
      mode: normalizeMode(raw.mode),
      createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : now,
      updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : now,
      messages,
    };
  }

  async function readRaw(keys) {
    return chrome.storage.local.get(keys);
  }

  async function writeRaw(entries) {
    await chrome.storage.local.set(entries);
  }

  async function removeRaw(keys) {
    await chrome.storage.local.remove(keys);
  }

  async function getConfig() {
    const data = await readRaw([STORAGE_KEYS.CONFIG, STORAGE_KEYS.LANGUAGE]);
    const cfg = sanitizeConfig(data[STORAGE_KEYS.CONFIG]);
    if (data[STORAGE_KEYS.LANGUAGE] != null) {
      cfg.language = normalizeLanguagePref(data[STORAGE_KEYS.LANGUAGE]);
    }
    return cfg;
  }

  async function saveConfig(partial) {
    const current = await getConfig();
    const merged = sanitizeConfig({ ...current, ...partial });
    await writeRaw({
      [STORAGE_KEYS.CONFIG]: merged,
      [STORAGE_KEYS.LANGUAGE]: merged.language,
    });
    return merged;
  }

  async function getLanguagePref() {
    const data = await readRaw([STORAGE_KEYS.LANGUAGE, STORAGE_KEYS.CONFIG]);
    const pref = data[STORAGE_KEYS.LANGUAGE] != null
      ? data[STORAGE_KEYS.LANGUAGE]
      : (data[STORAGE_KEYS.CONFIG] && data[STORAGE_KEYS.CONFIG].language);
    return normalizeLanguagePref(pref);
  }

  async function saveLanguagePref(pref) {
    const normalized = normalizeLanguagePref(pref);
    const data = await readRaw([STORAGE_KEYS.CONFIG]);
    const updates = { [STORAGE_KEYS.LANGUAGE]: normalized };
    if (data[STORAGE_KEYS.CONFIG] && typeof data[STORAGE_KEYS.CONFIG] === 'object') {
      updates[STORAGE_KEYS.CONFIG] = { ...sanitizeConfig(data[STORAGE_KEYS.CONFIG]), language: normalized };
    }
    await writeRaw(updates);
    return normalized;
  }

  async function getSkills() {
    const data = await readRaw([STORAGE_KEYS.SKILLS]);
    const list = Array.isArray(data[STORAGE_KEYS.SKILLS]) ? data[STORAGE_KEYS.SKILLS] : [];
    return list.map(sanitizeSkill).filter(Boolean);
  }

  async function saveSkills(skills) {
    const clean = (Array.isArray(skills) ? skills : []).map(sanitizeSkill).filter(Boolean);
    await writeRaw({ [STORAGE_KEYS.SKILLS]: clean });
    return clean;
  }

  async function getLastMode() {
    const data = await readRaw([STORAGE_KEYS.LAST_MODE]);
    return normalizeMode(data[STORAGE_KEYS.LAST_MODE] || MODES.CONTROL);
  }

  async function saveLastMode(mode) {
    const normalized = normalizeMode(mode);
    await writeRaw({ [STORAGE_KEYS.LAST_MODE]: normalized });
    return normalized;
  }

  async function migrateLegacyStorageIfNeeded() {
    const data = await readRaw([
      STORAGE_KEYS.CONVERSATIONS,
      STORAGE_KEYS.LEGACY_HISTORY,
      STORAGE_KEYS.LEGACY_TARGET_TAB,
    ]);

    const keysToRemove = [];
    if (Object.prototype.hasOwnProperty.call(data, STORAGE_KEYS.LEGACY_TARGET_TAB)) {
      keysToRemove.push(STORAGE_KEYS.LEGACY_TARGET_TAB);
    }

    const existingConvs = Array.isArray(data[STORAGE_KEYS.CONVERSATIONS]) ? data[STORAGE_KEYS.CONVERSATIONS] : null;
    const legacyHistory = Array.isArray(data[STORAGE_KEYS.LEGACY_HISTORY]) ? data[STORAGE_KEYS.LEGACY_HISTORY] : null;

    if (!existingConvs && legacyHistory && legacyHistory.length > 0) {
      const firstUser = legacyHistory.find((m) => m && m.role === 'user' && m.content);
      const title = firstUser ? String(firstUser.content).trim().slice(0, 32) : 'Previous Chat';
      const migrated = sanitizeConversation({
        id: createId('conv'),
        title,
        mode: MODES.CONTROL,
        messages: legacyHistory,
      });
      await writeRaw({
        [STORAGE_KEYS.CONVERSATIONS]: migrated ? [migrated] : [],
        [STORAGE_KEYS.ACTIVE_CONVERSATION]: migrated ? migrated.id : null,
      });
      keysToRemove.push(STORAGE_KEYS.LEGACY_HISTORY);
    } else if (Object.prototype.hasOwnProperty.call(data, STORAGE_KEYS.LEGACY_HISTORY)) {
      keysToRemove.push(STORAGE_KEYS.LEGACY_HISTORY);
    }

    if (keysToRemove.length > 0) {
      await removeRaw(keysToRemove);
    }
  }

  async function getConversationsState() {
    await migrateLegacyStorageIfNeeded();
    const data = await readRaw([STORAGE_KEYS.CONVERSATIONS, STORAGE_KEYS.ACTIVE_CONVERSATION]);
    const list = Array.isArray(data[STORAGE_KEYS.CONVERSATIONS]) ? data[STORAGE_KEYS.CONVERSATIONS] : [];
    const conversations = list
      .map(sanitizeConversation)
      .filter(Boolean)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CONVERSATIONS);
    const activeId = typeof data[STORAGE_KEYS.ACTIVE_CONVERSATION] === 'string'
      ? data[STORAGE_KEYS.ACTIVE_CONVERSATION]
      : null;
    return { conversations, activeId };
  }

  async function saveConversationsState(conversations, activeId) {
    const clean = (Array.isArray(conversations) ? conversations : [])
      .map(sanitizeConversation)
      .filter(Boolean)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CONVERSATIONS);
    await writeRaw({
      [STORAGE_KEYS.CONVERSATIONS]: clean,
      [STORAGE_KEYS.ACTIVE_CONVERSATION]: activeId || (clean[0] ? clean[0].id : null),
    });
    return clean;
  }

  root.Storage = Object.freeze({
    sanitizeConfig,
    sanitizeSkill,
    sanitizeConversation,
    getConfig,
    saveConfig,
    getLanguagePref,
    saveLanguagePref,
    getSkills,
    saveSkills,
    getLastMode,
    saveLastMode,
    getConversationsState,
    saveConversationsState,
  });
})(typeof self !== 'undefined' ? self : window);
