/**
 * TabAgent-Lite Skills Management & @Skill Autocomplete Module (v1.3.0)
 * Responsibilities:
 * - Skills CRUD persisted via Storage gateway
 * - JSON backup export & schema-validated import/merge
 * - @skill-name prompt parsing & composer autocomplete matching
 * Dependencies: protocol.js, i18n.js, storage.js
 */
(function (globalScope) {
  'use strict';

  const root = globalScope.TabAgent || (globalScope.TabAgent = {});
  const { VERSION, createId } = root.Protocol;
  const Storage = root.Storage;
  const I18n = globalScope.TabAgentI18n;

  function escapeRegExp(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function validateSkillDraft(draft, existingSkills, editingId, lang) {
    const rawName = String(draft && draft.name != null ? draft.name : '').trim().replace(/^@+/, '');
    if (!rawName) {
      return { ok: false, error: I18n.t(lang, 'skill_err_empty_name') };
    }
    if (/\s/.test(rawName)) {
      return { ok: false, error: I18n.t(lang, 'skill_err_space_name') };
    }
    const lower = rawName.toLowerCase();
    const conflict = (existingSkills || []).find(
      (s) => s.id !== editingId && s.name.toLowerCase() === lower
    );
    if (conflict) {
      return { ok: false, error: I18n.t(lang, 'skill_err_dup_name', { name: rawName }) };
    }

    const content = String(draft && draft.content != null ? draft.content : '').trim();
    if (!content) {
      return { ok: false, error: I18n.t(lang, 'skill_err_empty_content') };
    }

    return {
      ok: true,
      skill: {
        id: editingId || createId('skill'),
        name: rawName.slice(0, 48),
        description: String(draft && draft.description != null ? draft.description : '').trim().slice(0, 160),
        content,
        enabled: draft ? draft.enabled !== false : true,
        updatedAt: Date.now(),
      },
    };
  }

  async function upsertSkill(existingSkills, draft, editingId, lang) {
    const validation = validateSkillDraft(draft, existingSkills, editingId, lang);
    if (!validation.ok) return validation;

    const list = Array.isArray(existingSkills) ? [...existingSkills] : [];
    const idx = editingId ? list.findIndex((s) => s.id === editingId) : -1;
    if (idx >= 0) {
      list[idx] = validation.skill;
    } else {
      list.unshift(validation.skill);
    }
    const savedList = await Storage.saveSkills(list);
    return { ok: true, skills: savedList, saved: validation.skill };
  }

  async function toggleSkill(existingSkills, skillId) {
    const next = (existingSkills || []).map((s) => (
      s.id === skillId ? { ...s, enabled: !s.enabled, updatedAt: Date.now() } : s
    ));
    return Storage.saveSkills(next);
  }

  async function deleteSkill(existingSkills, skillId) {
    const next = (existingSkills || []).filter((s) => s.id !== skillId);
    return Storage.saveSkills(next);
  }

  function exportSkillsToJson(skills) {
    return JSON.stringify({
      version: VERSION,
      exportedAt: new Date().toISOString(),
      skills: Array.isArray(skills) ? skills : [],
    }, null, 2);
  }

  async function importSkillsFromJson(rawText, existingSkills, lang) {
    let parsed;
    try {
      parsed = JSON.parse(String(rawText || ''));
    } catch (err) {
      return { ok: false, error: I18n.t(lang, 'skill_import_invalid', { error: err.message }) };
    }

    const rawList = Array.isArray(parsed)
      ? parsed
      : (parsed && Array.isArray(parsed.skills) ? parsed.skills : null);
    if (!rawList) {
      return { ok: false, error: I18n.t(lang, 'skill_import_invalid', { error: 'Expected array or { skills: [] }' }) };
    }

    const merged = Array.isArray(existingSkills) ? [...existingSkills] : [];
    let added = 0;
    let updated = 0;

    for (const item of rawList) {
      const clean = Storage.sanitizeSkill(item);
      if (!clean) continue;
      const idx = merged.findIndex((s) => s.name.toLowerCase() === clean.name.toLowerCase());
      if (idx >= 0) {
        merged[idx] = { ...clean, id: merged[idx].id, updatedAt: Date.now() };
        updated++;
      } else {
        merged.unshift({ ...clean, id: createId('skill'), updatedAt: Date.now() });
        added++;
      }
    }

    if (added === 0 && updated === 0) {
      return { ok: false, error: I18n.t(lang, 'skill_import_invalid', { error: 'No valid skill entries found' }) };
    }

    const saved = await Storage.saveSkills(merged);
    return { ok: true, skills: saved, added, updated };
  }

  // ── @Skill Prompt Parsing & Autocomplete ────────────────────────────────────
  function findActiveAtQuery(text, cursorPos) {
    const raw = String(text || '');
    const pos = Math.min(Math.max(Number(cursorPos) || 0, 0), raw.length);
    const before = raw.slice(0, pos);
    const atIndex = before.lastIndexOf('@');
    if (atIndex < 0) return null;

    if (atIndex > 0 && /[A-Za-z0-9._-]/.test(before[atIndex - 1])) {
      return null;
    }
    const query = before.slice(atIndex + 1);
    if (/\s/.test(query)) return null;

    return { start: atIndex, end: pos, query };
  }

  function filterSkillCandidates(skills, query) {
    const enabled = (Array.isArray(skills) ? skills : []).filter((s) => s && s.enabled);
    const q = String(query || '').trim().toLowerCase();
    if (!q) return enabled;

    const scored = [];
    for (const s of enabled) {
      const nameLower = s.name.toLowerCase();
      const descLower = String(s.description || '').toLowerCase();
      if (nameLower.startsWith(q)) scored.push({ rank: 0, skill: s });
      else if (nameLower.includes(q)) scored.push({ rank: 1, skill: s });
      else if (descLower.includes(q)) scored.push({ rank: 2, skill: s });
    }
    return scored
      .sort((a, b) => (a.rank - b.rank) || a.skill.name.localeCompare(b.skill.name))
      .map((entry) => entry.skill);
  }

  function applySkillCompletion(text, matchRange, skillName) {
    const raw = String(text || '');
    const prefix = raw.slice(0, matchRange.start);
    const suffix = raw.slice(matchRange.end);
    const inserted = `@${skillName} `;
    const nextSuffix = suffix.startsWith(' ') ? suffix.slice(1) : suffix;
    return {
      nextText: `${prefix}${inserted}${nextSuffix}`,
      nextCursor: prefix.length + inserted.length,
    };
  }

  function extractSkillMentions(text, skills) {
    const enabled = (Array.isArray(skills) ? skills : []).filter((s) => s && s.enabled);
    if (!text || enabled.length === 0) return [];

    const sorted = [...enabled].sort((a, b) => b.name.length - a.name.length);
    const matched = [];
    const seen = new Set();
    let remaining = String(text);

    for (const skill of sorted) {
      const asciiTail = /[A-Za-z0-9_-]$/.test(skill.name) ? '(?![A-Za-z0-9_-])' : '';
      const re = new RegExp(`(^|[\\s,.;:!?()\\[\\]{}"'，。；：！？（）【】])@${escapeRegExp(skill.name)}${asciiTail}`, 'gi');
      if (re.test(remaining)) {
        if (!seen.has(skill.id)) {
          seen.add(skill.id);
          matched.push(skill);
        }
        // Mask matched spans so shorter CJK skill names never falsely match a longer prefix
        remaining = remaining.replace(re, '$1 ');
      }
    }
    return matched;
  }

  root.Skills = Object.freeze({
    validateSkillDraft,
    upsertSkill,
    toggleSkill,
    deleteSkill,
    exportSkillsToJson,
    importSkillsFromJson,
    findActiveAtQuery,
    filterSkillCandidates,
    applySkillCompletion,
    extractSkillMentions,
  });
})(typeof self !== 'undefined' ? self : window);
