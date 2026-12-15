/* HKDSE Mathematics Section A(1) Revision Hub — Progress Tracker
   Safe localStorage wrapper with in-memory fallback */
(function (globalScope) {
  'use strict';

  const memoryFallback = new Map();
  const LANG_KEY = 'mathHub_lang';

  function safeGet(key, defaultValue = null) {
    try {
      if (typeof globalScope.localStorage !== 'undefined') {
        const raw = globalScope.localStorage.getItem(key);
        if (raw !== null) return raw;
      }
    } catch (_err) {
      // Fallback to memory store
    }
    return memoryFallback.has(key) ? memoryFallback.get(key) : defaultValue;
  }

  function safeSet(key, value) {
    const str = typeof value === 'string' ? value : JSON.stringify(value);
    memoryFallback.set(key, str);
    try {
      if (typeof globalScope.localStorage !== 'undefined') {
        globalScope.localStorage.setItem(key, str);
        return true;
      }
    } catch (_err) {
      // In-memory fallback already updated
    }
    return false;
  }

  function safeRemove(key) {
    memoryFallback.delete(key);
    try {
      if (typeof globalScope.localStorage !== 'undefined') {
        globalScope.localStorage.removeItem(key);
      }
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function safeGetJson(key, fallbackObj) {
    const raw = safeGet(key, null);
    if (!raw) return fallbackObj;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : fallbackObj;
    } catch (_err) {
      return fallbackObj;
    }
  }

  function defaultTopicProgress() {
    return {
      practice: {},       // { [qId]: "got_it" | "review_later" }
      mastered: {},       // { [qId]: { firstTry: boolean, lastAt: string } }
      dailyReviews: {},   // { [qId]: "YYYY-MM-DD" }
      levelBest: { 1: 0, 2: 0, 3: 0 },
      demoUnlocked: false,
      updatedAt: null
    };
  }

  function topicStorageKey(slug) {
    return `mathHub_progress_${slug}`;
  }

  function getTopicProgress(slug) {
    const base = defaultTopicProgress();
    const stored = safeGetJson(topicStorageKey(slug), null);
    if (!stored) return base;
    return {
      practice: stored.practice && typeof stored.practice === 'object' ? stored.practice : {},
      mastered: stored.mastered && typeof stored.mastered === 'object' ? stored.mastered : {},
      dailyReviews: stored.dailyReviews && typeof stored.dailyReviews === 'object' ? stored.dailyReviews : {},
      levelBest: Object.assign({ 1: 0, 2: 0, 3: 0 }, stored.levelBest || {}),
      demoUnlocked: Boolean(stored.demoUnlocked),
      updatedAt: stored.updatedAt || null
    };
  }

  function saveTopicProgress(slug, data) {
    const clean = Object.assign(defaultTopicProgress(), data, {
      updatedAt: new Date().toISOString()
    });
    safeSet(topicStorageKey(slug), JSON.stringify(clean));
    return clean;
  }

  function setPracticeStatus(slug, qId, status) {
    const progress = getTopicProgress(slug);
    if (status === 'got_it' || status === 'review_later') {
      progress.practice[qId] = status;
    } else {
      delete progress.practice[qId];
    }
    return saveTopicProgress(slug, progress);
  }

  function markQuestionMastered(slug, qId, firstTry) {
    const progress = getTopicProgress(slug);
    const alreadyMastered = Boolean(progress.mastered[qId]);
    if (!alreadyMastered) {
      progress.mastered[qId] = {
        firstTry: Boolean(firstTry),
        lastAt: new Date().toISOString()
      };
    } else {
      progress.mastered[qId].lastAt = new Date().toISOString();
    }
    return { progress: saveTopicProgress(slug, progress), wasNew: !alreadyMastered };
  }

  function recordDailyReview(slug, qId, dateStr) {
    const progress = getTopicProgress(slug);
    const prev = progress.dailyReviews[qId];
    if (prev === dateStr) {
      return { awarded: false, progress };
    }
    progress.dailyReviews[qId] = dateStr;
    return { awarded: true, progress: saveTopicProgress(slug, progress) };
  }

  function updateLevelScore(slug, level, correctCount) {
    const progress = getTopicProgress(slug);
    const lvlKey = String(level);
    const prev = Number(progress.levelBest[lvlKey] || 0);
    if (correctCount > prev) {
      progress.levelBest[lvlKey] = correctCount;
    }
    return saveTopicProgress(slug, progress);
  }

  function setDemoUnlock(slug, unlocked) {
    const progress = getTopicProgress(slug);
    progress.demoUnlocked = Boolean(unlocked);
    return saveTopicProgress(slug, progress);
  }

  function isDemoUnlocked(slug) {
    return Boolean(getTopicProgress(slug).demoUnlocked);
  }

  function isLevel3Unlocked(slug) {
    const progress = getTopicProgress(slug);
    return Number(progress.levelBest['2'] || 0) >= 3 || Boolean(progress.demoUnlocked);
  }

  function getTopicMasteryPercent(slug, totalQuestions = 52) {
    if (!totalQuestions || totalQuestions <= 0) return 0;
    const progress = getTopicProgress(slug);
    const uniqueIds = new Set();
    for (const [qId, st] of Object.entries(progress.practice)) {
      if (st === 'got_it') uniqueIds.add(qId);
    }
    for (const qId of Object.keys(progress.mastered)) {
      uniqueIds.add(qId);
    }
    return Math.min(100, Math.round((uniqueIds.size / totalQuestions) * 100));
  }

  function getLanguage() {
    const lang = safeGet(LANG_KEY, 'en');
    return lang === 'zh' ? 'zh' : 'en';
  }

  function setLanguage(lang) {
    const clean = lang === 'zh' ? 'zh' : 'en';
    safeSet(LANG_KEY, clean);
    return clean;
  }

  globalScope.MathHubProgress = {
    safeGet,
    safeSet,
    safeRemove,
    safeGetJson,
    getTopicProgress,
    saveTopicProgress,
    setPracticeStatus,
    markQuestionMastered,
    recordDailyReview,
    updateLevelScore,
    setDemoUnlock,
    isDemoUnlocked,
    isLevel3Unlocked,
    getTopicMasteryPercent,
    getLanguage,
    setLanguage
  };
})(typeof window !== 'undefined' ? window : globalThis);
