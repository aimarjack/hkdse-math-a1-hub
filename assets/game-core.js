/* HKDSE Mathematics Section A(1) Revision Hub — Game Core
   XP Engine (Lv. 1-10), NameGuard moderation, eval-free verifier, Audio FX & Online Sync */
(function (globalScope) {
  'use strict';

  const ONLINE_SYNC_ENDPOINT = '';
  const PLAYER_KEY = 'mathHub_player';
  const LEADERBOARD_KEY = 'mathHub_leaderboard';
  const SYNC_QUEUE_KEY = 'mathHub_sync_queue';
  const MUTE_KEY = 'mathHub_muted';

  const Progress = globalScope.MathHubProgress || {
    safeGet: () => null,
    safeSet: () => false,
    safeRemove: () => {},
    safeGetJson: (_k, d) => d,
    getTopicProgress: () => ({ mastered: {}, dailyReviews: {}, levelBest: { 1: 0, 2: 0, 3: 0 }, practice: {}, demoUnlocked: false }),
    markQuestionMastered: () => ({ wasNew: true }),
    recordDailyReview: () => ({ awarded: true })
  };

  const RANKS = [
    { level: 1, minXp: 0, en: 'Boutique Apprentice', zh: '精品見習生' },
    { level: 2, minXp: 60, en: 'Ribbon Curator', zh: '緞帶策展人' },
    { level: 3, minXp: 140, en: 'Silk Bookkeeper', zh: '絲絨記帳師' },
    { level: 4, minXp: 240, en: 'Ledger Stylist', zh: '帳簿造型師' },
    { level: 5, minXp: 360, en: 'Margin Artisan', zh: '利潤工藝師' },
    { level: 6, minXp: 500, en: 'Compound Strategist', zh: '複利策劃師' },
    { level: 7, minXp: 660, en: 'Atelier Treasurer', zh: '工坊司庫' },
    { level: 8, minXp: 840, en: 'Maison Director', zh: '名店總管' },
    { level: 9, minXp: 1050, en: 'Crown Auditor', zh: '皇冠核數師' },
    { level: 10, minXp: 1300, en: 'Grand Atelier Master', zh: '殿堂精品總監' }
  ];

  const TIER_XP = { 1: 20, 2: 35, 3: 50 };
  const FIRST_TRY_BONUS = 10;
  const STREAK_BONUS = 15;
  const DAILY_REVIEW_XP = 5;

  function todayDateStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getRankInfo(totalXp) {
    const xp = Math.max(0, Math.floor(Number(totalXp) || 0));
    let current = RANKS[0];
    let next = RANKS[1] || null;
    for (let i = 0; i < RANKS.length; i += 1) {
      if (xp >= RANKS[i].minXp) {
        current = RANKS[i];
        next = RANKS[i + 1] || null;
      }
    }
    let progressPct = 100;
    if (next) {
      const span = next.minXp - current.minXp;
      progressPct = span > 0 ? Math.min(100, Math.round(((xp - current.minXp) / span) * 100)) : 100;
    }
    return {
      level: current.level,
      title: { en: current.en, zh: current.zh },
      currentXp: xp,
      minXp: current.minXp,
      nextThreshold: next ? next.minXp : null,
      progressPct
    };
  }

  function getProfile() {
    const base = {
      name: '',
      xp: 0,
      roundsCompleted: 0,
      updatedAt: null
    };
    const stored = Progress.safeGetJson(PLAYER_KEY, null);
    if (!stored) return base;
    return {
      name: typeof stored.name === 'string' ? stored.name : '',
      xp: Math.max(0, Number(stored.xp) || 0),
      roundsCompleted: Math.max(0, Number(stored.roundsCompleted) || 0),
      updatedAt: stored.updatedAt || null
    };
  }

  function saveProfile(profile) {
    const clean = {
      name: typeof profile.name === 'string' ? profile.name : '',
      xp: Math.max(0, Math.floor(Number(profile.xp) || 0)),
      roundsCompleted: Math.max(0, Math.floor(Number(profile.roundsCompleted) || 0)),
      updatedAt: new Date().toISOString()
    };
    Progress.safeSet(PLAYER_KEY, JSON.stringify(clean));
    return clean;
  }

  /* NameGuard Moderation Filter */
  const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g;
  const UNSAFE_CHARS_RE = /[\u0000-\u001F\u007F<>]/;

  const LEET_I_MAP = {
    '0': 'o',
    '1': 'i',
    '3': 'e',
    '4': 'a',
    '5': 's',
    '7': 't',
    '8': 'b',
    '@': 'a',
    '$': 's',
    '!': 'i'
  };

  const LEET_L_MAP = {
    '0': 'o',
    '1': 'l',
    '3': 'e',
    '4': 'a',
    '5': 's',
    '7': 't',
    '8': 'b',
    '@': 'a',
    '$': 's',
    '!': 'i'
  };

  function mapLeet(str, mapObj) {
    return str.replace(/[0134578@$!]/g, (ch) => mapObj[ch] || ch);
  }

  function collapseRepeats(str, keepDouble = true) {
    return keepDouble ? str.replace(/(.)\1{2,}/g, '$1') : str.replace(/(.)\1+/g, '$1');
  }

  const ENGLISH_BOUNDARY_PROFANITY = /\b(fuck|fucking|fucker|shit|shitty|bitch|cunt|dick|cock|pussy|asshole|bastard|whore|slut|fag|faggot|nigger|nigga|retard|retarded|porn|porno|penis|vagina|boob|boobs|tits|ass|damn|crap|wank|wanker|twat|prick|motherfucker|bullshit|sex|sexy)\b/i;
  const SEVERE_STRIPPED_PROFANITY = /(fuck|shit|bitch|cunt|asshole|whore|nigger|nigga|faggot|motherfucker|bullshit|dllm|dklm|hamgachan)/i;
  const CANTONESE_BOUNDARY_RE = /\b(pk|on9|dllm|dklm|diu)\b/i;
  const CJK_BLOCKED_PHRASES = [
    '屌',
    '撚',
    '鳩',
    '柒',
    '閪',
    '仆街',
    '戇居',
    '戇鳩',
    '白痴',
    '智障',
    '臭西',
    '去死',
    '色情',
    '死全家',
    '含撚',
    '契弟',
    '粉腸'
  ];

  const RESERVED_TITLES_EN = [
    'admin',
    'administrator',
    'moderator',
    'teacher',
    'tutor',
    'principal',
    'headmaster',
    'headmistress',
    'staff',
    'official',
    'system',
    'hkeaa',
    'edb'
  ];

  const RESERVED_TITLES_ZH = [
    '老師',
    '教師',
    '校長',
    '副校長',
    '主任',
    '管理員',
    '版主',
    '系統',
    '官方',
    '考評局',
    '教育局'
  ];

  const NameGuard = {
    validate(raw) {
      const nfkc = String(raw ?? '').normalize('NFKC');
      const cleaned = nfkc.replace(ZERO_WIDTH_RE, '').trim().replace(/\s+/g, ' ');
      const chars = Array.from(cleaned);

      if (chars.length < 2 || chars.length > 16) {
        return {
          ok: false,
          cleanName: cleaned,
          reasonCode: 'length',
          message: {
            en: 'Please enter a display name between 2 and 16 characters.',
            zh: '請輸入 2 至 16 個字元的顯示名稱。'
          }
        };
      }

      if (UNSAFE_CHARS_RE.test(cleaned)) {
        return {
          ok: false,
          cleanName: cleaned,
          reasonCode: 'chars',
          message: {
            en: 'Display name cannot contain <, >, or control characters.',
            zh: '顯示名稱不可包含 <、> 或控制字元。'
          }
        };
      }

      const lower = cleaned.toLowerCase();
      const leetI = collapseRepeats(mapLeet(lower, LEET_I_MAP), true);
      const leetL = collapseRepeats(mapLeet(lower, LEET_L_MAP), true);
      const leetICollapsed = collapseRepeats(mapLeet(lower, LEET_I_MAP), false);
      const leetLCollapsed = collapseRepeats(mapLeet(lower, LEET_L_MAP), false);
      const strippedI = leetICollapsed.replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
      const strippedL = leetLCollapsed.replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
      const rawStripped = lower.replace(/[^a-z0-9\u4e00-\u9fff]/g, '');

      // Check reserved titles (English & Chinese)
      for (const title of RESERVED_TITLES_EN) {
        const boundaryRe = new RegExp(`\\b${title}\\b`, 'i');
        if (
          boundaryRe.test(lower) ||
          boundaryRe.test(leetI) ||
          boundaryRe.test(leetL) ||
          strippedI === title ||
          strippedL === title ||
          strippedI.includes(title) && title.length >= 5 ||
          strippedL.includes(title) && title.length >= 5
        ) {
          return {
            ok: false,
            cleanName: cleaned,
            reasonCode: 'reserved',
            message: {
              en: 'Reserved school or system titles (e.g. Admin, Teacher, Principal) are not allowed.',
              zh: '不可使用管理員、老師或校長等保留職稱。'
            }
          };
        }
      }

      for (const zhTitle of RESERVED_TITLES_ZH) {
        if (rawStripped.includes(zhTitle) || cleaned.includes(zhTitle)) {
          return {
            ok: false,
            cleanName: cleaned,
            reasonCode: 'reserved',
            message: {
              en: 'Reserved school or system titles (e.g. 老師, 校長) are not allowed.',
              zh: '不可使用「老師」、「校長」或「管理員」等保留職稱。'
            }
          };
        }
      }

      // Check English word-boundary profanity & Cantonese romaji
      const boundaryCandidates = [lower, leetI, leetL, leetICollapsed, leetLCollapsed];
      for (const cand of boundaryCandidates) {
        if (ENGLISH_BOUNDARY_PROFANITY.test(cand) || CANTONESE_BOUNDARY_RE.test(cand)) {
          return {
            ok: false,
            cleanName: cleaned,
            reasonCode: 'profanity',
            message: {
              en: 'Please choose a respectful classroom display name.',
              zh: '請使用友善得體的課堂顯示名稱。'
            }
          };
        }
      }

      // Check severe stripped profanity (catches f.u.c.k, f u c k, b!tch)
      if (
        SEVERE_STRIPPED_PROFANITY.test(rawStripped) ||
        SEVERE_STRIPPED_PROFANITY.test(strippedI) ||
        SEVERE_STRIPPED_PROFANITY.test(strippedL)
      ) {
        return {
          ok: false,
          cleanName: cleaned,
          reasonCode: 'profanity',
          message: {
            en: 'Please choose a respectful classroom display name.',
            zh: '請使用友善得體的課堂顯示名稱。'
          }
        };
      }

      // Check Chinese / Cantonese blocked phrases
      for (const phrase of CJK_BLOCKED_PHRASES) {
        if (cleaned.includes(phrase) || rawStripped.includes(phrase)) {
          return {
            ok: false,
            cleanName: cleaned,
            reasonCode: 'profanity',
            message: {
              en: 'Please choose a respectful classroom display name.',
              zh: '請使用友善得體的課堂顯示名稱。'
            }
          };
        }
      }

      return {
        ok: true,
        cleanName: cleaned,
        reasonCode: 'ok',
        message: { en: 'Name approved!', zh: '名稱已通過檢查！' }
      };
    }
  };

  function setPlayerName(rawName) {
    const check = NameGuard.validate(rawName);
    if (!check.ok) return check;
    const profile = getProfile();
    profile.name = check.cleanName;
    saveProfile(profile);
    return check;
  }

  /* Eval-free Answer Normalization & Verifier */
  function normalizeAnswer(raw) {
    let s = String(raw ?? '')
      .normalize('NFKC')
      .trim()
      .toLowerCase();
    // Convert Unicode minus / en-dash / em-dash to ASCII hyphen-minus
    s = s.replace(/[−–—]/g, '-');
    // Remove whitespace and thousand-separator commas
    s = s.replace(/[\s,]+/g, '');
    // Strip currency prefixes/tokens (hk$, hkd, $)
    s = s.replace(/hk\$|hkd|\$/g, '');
    // Strip leading '+'
    s = s.replace(/^\+/, '');
    // Normalize trailing '.00' / '.0' before optional '%' without eval
    s = s.replace(/^(-?\d+)\.0+(%?)$/, '$1$2');
    s = s.replace(/^(-?\d+\.\d*?[1-9])0+(%?)$/, '$1$2');
    return s;
  }

  function verifyAnswer(rawInput, question) {
    const normInput = normalizeAnswer(rawInput);
    if (!normInput) {
      return {
        correct: false,
        empty: true,
        feedback: {
          en: 'Please enter an answer using the keypad or keyboard.',
          zh: '請使用數字鍵盤或電腦鍵盤輸入答案。'
        }
      };
    }

    const accepted = Array.isArray(question.acceptable_plain_answers)
      ? question.acceptable_plain_answers.map(normalizeAnswer)
      : [];

    if (accepted.includes(normInput)) {
      return {
        correct: true,
        empty: false,
        normalized: normInput,
        feedback: {
          en: 'Spot on! Exact Boutique Ledger calculation.',
          zh: '完全正確！精準掌握精品帳簿計算。'
        }
      };
    }

    // Specific trap checks from JSON
    if (Array.isArray(question.trap_checks)) {
      for (const trap of question.trap_checks) {
        const trapSet = (trap.answers || []).map(normalizeAnswer);
        if (trapSet.includes(normInput)) {
          return {
            correct: false,
            empty: false,
            trapHit: true,
            feedback: trap.feedback
          };
        }
      }
    }

    // Generic sign, %, or rounding diagnostics
    const primary = accepted[0] || '';
    if (accepted.some((a) => `-${normInput}` === a || normInput === `-${a}`)) {
      return {
        correct: false,
        empty: false,
        trapHit: true,
        feedback: {
          en: `Sign check: verify whether the value increases (+) or decreases (−)! ${question.common_error_note || ''}`.trim(),
          zh: `正負號檢查：請核對數值是增加 (+) 還是減少 (−)！${question.common_error_note || ''}`.trim()
        }
      };
    }
    if (primary.endsWith('%') && accepted.includes(`${normInput}%`)) {
      return {
        correct: false,
        empty: false,
        trapHit: true,
        feedback: {
          en: 'Numeric value matches — remember to include the % sign!',
          zh: '數值正確，但記得加上百分號 %！'
        }
      };
    }
    if (!primary.endsWith('%') && normInput.endsWith('%') && accepted.includes(normInput.slice(0, -1))) {
      return {
        correct: false,
        empty: false,
        trapHit: true,
        feedback: {
          en: 'This question asks for a value/dollar amount, not a percentage — remove %.',
          zh: '此題求數值／金額而非百分率，請移除 %。'
        }
      };
    }

    const numericInput = Number(normInput.replace(/%$/, ''));
    const numericPrimary = Number(primary.replace(/%$/, ''));
    if (
      Number.isFinite(numericInput) &&
      Number.isFinite(numericPrimary) &&
      Math.abs(numericInput - numericPrimary) === 1 &&
      normInput.endsWith('%') === primary.endsWith('%')
    ) {
      return {
        correct: false,
        empty: false,
        trapHit: true,
        feedback: {
          en: `Rounding check: you are off by 1 — check the next decimal digit before rounding! ${question.common_error_note || ''}`.trim(),
          zh: `捨入檢查：結果與標準答案相差 1，請檢查小數點後下一位才四捨五入！${question.common_error_note || ''}`.trim()
        }
      };
    }

    const trapNote = question.common_error_note ? ` Tip: ${question.common_error_note}` : '';
    const trapNoteZh = question.common_error_note ? ` 提示：${question.common_error_note}` : '';

    return {
      correct: false,
      empty: false,
      trapHit: false,
      feedback: {
        en: `Not quite.${trapNote}`,
        zh: `未中目標。${trapNoteZh}`
      }
    };
  }

  /* Explicit Base / Method Classification for All 52 Questions */
  const QUESTION_METHOD_MAP = {
    Q1: { primary: 'cost', allowed: ['cost'] },
    Q2: { primary: 'marked', allowed: ['marked'] },
    Q3: { primary: 'simple', allowed: ['simple'] },
    Q4: { primary: 'compound', allowed: ['compound'] },
    Q5: { primary: 'cost', allowed: ['cost'] },
    Q6: { primary: 'marked', allowed: ['marked'] },
    Q7: { primary: 'simple', allowed: ['simple'] },
    Q8: { primary: 'compound', allowed: ['compound'] },
    Q9: { primary: 'cost', allowed: ['cost'] },
    Q10: { primary: 'cost', allowed: ['cost'] },
    Q11: { primary: 'compound', allowed: ['compound', 'simple'] },
    Q12: { primary: 'compound', allowed: ['compound'] },
    Q13: { primary: 'cost', allowed: ['cost'] },
    Q14: { primary: 'cost', allowed: ['cost'] },
    Q15: { primary: 'cost', allowed: ['cost'] },
    Q16: { primary: 'cost', allowed: ['cost'] },
    Q17: { primary: 'marked', allowed: ['marked'] },
    Q18: { primary: 'marked', allowed: ['marked'] },
    Q19: { primary: 'cost', allowed: ['cost'] },
    Q20: { primary: 'cost', allowed: ['cost'] },
    Q21: { primary: 'simple', allowed: ['simple'] },
    Q22: { primary: 'simple', allowed: ['simple'] },
    Q23: { primary: 'compound', allowed: ['compound'] },
    Q24: { primary: 'compound', allowed: ['compound'] },
    Q25: { primary: 'cost', allowed: ['cost'] },
    Q26: { primary: 'cost', allowed: ['cost'] },
    Q27: { primary: 'cost', allowed: ['cost'] },
    Q28: { primary: 'cost', allowed: ['cost'] },
    Q29: { primary: 'cost', allowed: ['cost'] },
    Q30: { primary: 'marked', allowed: ['marked'] },
    Q31: { primary: 'marked', allowed: ['marked'] },
    Q32: { primary: 'marked', allowed: ['marked'] },
    Q33: { primary: 'marked', allowed: ['marked'] },
    Q34: { primary: 'marked', allowed: ['marked'] },
    Q35: { primary: 'compound', allowed: ['compound', 'cost'] },
    Q36: { primary: 'simple', allowed: ['simple'] },
    Q37: { primary: 'compound', allowed: ['compound'] },
    Q38: { primary: 'compound', allowed: ['compound'] },
    Q39: { primary: 'compound', allowed: ['compound'] },
    Q40: { primary: 'compound', allowed: ['compound'] },
    Q41: { primary: 'cost', allowed: ['cost'] },
    Q42: { primary: 'cost', allowed: ['cost'] },
    Q43: { primary: 'cost', allowed: ['cost'] },
    Q44: { primary: 'cost', allowed: ['cost'] },
    Q45: { primary: 'marked', allowed: ['marked'] },
    Q46: { primary: 'marked', allowed: ['marked'] },
    Q47: { primary: 'marked', allowed: ['marked'] },
    Q48: { primary: 'cost', allowed: ['cost'] },
    Q49: { primary: 'compound', allowed: ['compound', 'cost'] },
    Q50: { primary: 'compound', allowed: ['compound'] },
    Q51: { primary: 'compound', allowed: ['compound'] },
    Q52: { primary: 'compound', allowed: ['compound'] }
  };

  function getAllowedMethods(question) {
    if (!question) return { primary: 'cost', allowed: ['cost'] };
    if (question.method_base) {
      return { primary: question.method_base, allowed: [question.method_base] };
    }
    if (question.id && QUESTION_METHOD_MAP[question.id]) {
      return QUESTION_METHOD_MAP[question.id];
    }
    const skill = question.linked_skill_id || question.skill_id || 'S1';
    const html = String(question.question_html || '').toLowerCase();
    if (skill === 'S3') return { primary: 'simple', allowed: ['simple'] };
    if (skill === 'S4') return { primary: 'compound', allowed: ['compound'] };
    if (skill === 'S2' && html.includes('marked price')) return { primary: 'marked', allowed: ['marked'] };
    return { primary: 'cost', allowed: ['cost'] };
  }

  /* XP Awarding with First-Try, 3-Streak & Anti-Farming Daily Review Cap */
  function awardCorrectAnswer({ slug, question, firstTryInRound, currentStreak }) {
    const tier = Number(question.level_num || question.tier) || 1;
    const baseXp = TIER_XP[tier] || 20;
    const prevRank = getRankInfo(getProfile().xp).level;
    const res = Progress.markQuestionMastered(slug, question.id, firstTryInRound);

    let earned = 0;
    let breakdown = { base: 0, firstTry: 0, streak: 0, review: 0, capped: false };

    if (res.wasNew) {
      breakdown.base = baseXp;
      earned += baseXp;
      if (firstTryInRound) {
        breakdown.firstTry = FIRST_TRY_BONUS;
        earned += FIRST_TRY_BONUS;
      }
      if (currentStreak > 0 && currentStreak % 3 === 0) {
        breakdown.streak = STREAK_BONUS;
        earned += STREAK_BONUS;
      }
    } else {
      const reviewRes = Progress.recordDailyReview(slug, question.id, todayDateStr());
      if (reviewRes.awarded) {
        breakdown.review = DAILY_REVIEW_XP;
        earned += DAILY_REVIEW_XP;
      } else {
        breakdown.capped = true;
      }
    }

    const profile = getProfile();
    profile.xp += earned;
    saveProfile(profile);
    const newRank = getRankInfo(profile.xp);

    return {
      earned,
      breakdown,
      wasNewMastery: res.wasNew,
      totalXp: profile.xp,
      rankInfo: newRank,
      leveledUp: newRank.level > prevRank
    };
  }

  /* Leaderboard & Online Sync Queue */
  function getLeaderboard() {
    const list = Progress.safeGetJson(LEADERBOARD_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  function saveLocalRound(record) {
    const list = getLeaderboard();
    list.unshift(record);
    const trimmed = list.slice(0, 30);
    Progress.safeSet(LEADERBOARD_KEY, JSON.stringify(trimmed));

    const profile = getProfile();
    profile.roundsCompleted += 1;
    saveProfile(profile);
    return trimmed;
  }

  function enqueueSync(record) {
    const queue = Progress.safeGetJson(SYNC_QUEUE_KEY, []);
    const next = Array.isArray(queue) ? queue : [];
    next.push(record);
    Progress.safeSet(SYNC_QUEUE_KEY, JSON.stringify(next.slice(-50)));
  }

  async function flushSyncQueue() {
    if (!ONLINE_SYNC_ENDPOINT) return { flushed: 0 };
    const queue = Progress.safeGetJson(SYNC_QUEUE_KEY, []);
    if (!Array.isArray(queue) || queue.length === 0) return { flushed: 0 };
    const remaining = [];
    let flushed = 0;
    for (const item of queue) {
      try {
        const resp = await globalScope.fetch(ONLINE_SYNC_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item)
        });
        if (resp.ok) {
          flushed += 1;
        } else {
          remaining.push(item);
        }
      } catch (_err) {
        remaining.push(item);
      }
    }
    Progress.safeSet(SYNC_QUEUE_KEY, JSON.stringify(remaining));
    return { flushed, remaining: remaining.length };
  }

  async function syncRecordOnline(record) {
    const stamped = Object.assign({}, record, {
      syncedAt: new Date().toISOString()
    });
    saveLocalRound(stamped);

    if (!ONLINE_SYNC_ENDPOINT) {
      return { status: 'local', record: stamped };
    }

    try {
      const resp = await globalScope.fetch(ONLINE_SYNC_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stamped)
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      await flushSyncQueue();
      return { status: 'synced', record: stamped };
    } catch (_err) {
      enqueueSync(stamped);
      return { status: 'queued', record: stamped };
    }
  }

  function resetLocalData() {
    Progress.safeRemove(PLAYER_KEY);
    Progress.safeRemove(LEADERBOARD_KEY);
    Progress.safeRemove(SYNC_QUEUE_KEY);
    Progress.safeRemove('mathHub_progress_02-percentages-compound-interest');
  }

  if (typeof globalScope.addEventListener === 'function') {
    globalScope.addEventListener('online', () => {
      if (ONLINE_SYNC_ENDPOINT) {
        flushSyncQueue().catch(() => {});
      }
    });
  }

  /* Synthesized Web Audio FX */
  let audioCtx = null;

  function isMuted() {
    return Progress.safeGet(MUTE_KEY, '0') === '1';
  }

  function setMuted(muted) {
    Progress.safeSet(MUTE_KEY, muted ? '1' : '0');
    return Boolean(muted);
  }

  function ensureAudioCtx() {
    if (isMuted()) return null;
    try {
      const Ctx = globalScope.AudioContext || globalScope.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch (_err) {
      return null;
    }
  }

  function playTone(freq, durationSec, type = 'sine', gainVal = 0.06, delaySec = 0) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch (_err) {
      // Ignore audio errors
    }
  }

  const SoundFX = {
    isMuted,
    setMuted,
    playTap() {
      playTone(540, 0.045, 'triangle', 0.03);
    },
    playCorrect() {
      playTone(587.33, 0.12, 'sine', 0.07, 0);
      playTone(880.0, 0.18, 'sine', 0.07, 0.08);
    },
    playWrong() {
      playTone(220, 0.14, 'triangle', 0.06, 0);
      playTone(185, 0.18, 'triangle', 0.05, 0.09);
    },
    playLevelUp() {
      playTone(523.25, 0.12, 'sine', 0.07, 0);
      playTone(659.25, 0.12, 'sine', 0.07, 0.09);
      playTone(783.99, 0.14, 'sine', 0.07, 0.18);
      playTone(1046.5, 0.24, 'sine', 0.08, 0.27);
    }
  };

  globalScope.MathHubGameCore = {
    ONLINE_SYNC_ENDPOINT,
    RANKS,
    TIER_XP,
    FIRST_TRY_BONUS,
    STREAK_BONUS,
    DAILY_REVIEW_XP,
    getRankInfo,
    getProfile,
    saveProfile,
    setPlayerName,
    NameGuard,
    normalizeAnswer,
    verifyAnswer,
    getAllowedMethods,
    awardCorrectAnswer,
    getLeaderboard,
    syncRecordOnline,
    flushSyncQueue,
    resetLocalData,
    SoundFX
  };
})(typeof window !== 'undefined' ? window : globalThis);
