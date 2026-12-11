(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AutoStrikeFlightEngine = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ROUNDS_PER_GAME = 7;
  const ROUND_SECONDS = 30;
  const GRACE_SECONDS = 3;
  const SINK_YARDS_PER_SECOND = 4; // 4 yds/sec after 3s grace (max 108 yds sink)
  const YARDS_PER_POINT = 10;      // 1 pt = 10 yds climb (max 10,000 yds)
  const DIALED_BONUS = 25;
  const DIALED_RATIO_THRESHOLD = 0.015; // within ~1.5% log-ratio
  const LAUNCH_EPOCH_UTC = Date.UTC(2026, 11, 11); // Dec 11, 2026 = Flight #1

  /**
   * Format a UTC Date as YYYY-MM-DD.
   */
  function getUtcDateKey(date) {
    const d = date instanceof Date ? date : new Date(date || Date.now());
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  /**
   * Returns 1-based daily puzzle number from UTC date key.
   */
  function getPuzzleNumber(dateKey) {
    const [y, m, d] = String(dateKey).split('-').map(Number);
    if (!y || !m || !d) return 1;
    const ms = Date.UTC(y, m - 1, d) - LAUNCH_EPOCH_UTC;
    const diff = Math.floor(ms / 86400000);
    return diff >= 0 ? diff + 1 : 1;
  }

  /**
   * Deterministic FNV-1a 32-bit hash for string seeds.
   */
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  /**
   * Mulberry32 PRNG.
   */
  function createRng(seed) {
    let a = seed >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Pick 7 questions + 1 hidden Golden Hole deterministically for a seed string.
   * Spreads categories so a daily game feels varied.
   */
  function buildGameSet(questions, seedStr) {
    if (!Array.isArray(questions) || questions.length < ROUNDS_PER_GAME) {
      throw new Error('Not enough questions to build a 7-round game');
    }
    const rng = createRng(hashSeed(String(seedStr)));
    const pool = questions.slice();
    // Fisher-Yates shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }

    // Prefer category variety first, then fill any remaining slots
    const picked = [];
    const seenCategories = new Set();
    const leftovers = [];
    for (const q of pool) {
      if (picked.length < ROUNDS_PER_GAME && !seenCategories.has(q.category)) {
        seenCategories.add(q.category);
        picked.push(q);
      } else {
        leftovers.push(q);
      }
    }
    while (picked.length < ROUNDS_PER_GAME && leftovers.length > 0) {
      picked.push(leftovers.shift());
    }

    // Shuffle final 7 order so categories aren't predictable
    for (let i = picked.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = picked[i];
      picked[i] = picked[j];
      picked[j] = tmp;
    }

    // Hidden Golden Hole index (0..6)
    const goldenIndex = Math.floor(rng() * ROUNDS_PER_GAME);
    return {
      seed: String(seedStr),
      rounds: picked,
      goldenIndex
    };
  }

  /**
   * Parse user numeric input gracefully: handles commas, $, %, k/m suffixes, whitespace.
   * Returns { valid: true, value: number } or { valid: false, reason: string }.
   */
  function parseGuess(rawInput, question) {
    if (rawInput == null) {
      return { valid: false, reason: 'Enter a number to lock in your shot.' };
    }
    let cleaned = String(rawInput).trim().toLowerCase();
    if (!cleaned) {
      return { valid: false, reason: 'Enter a number to lock in your shot.' };
    }

    // Strip common currency/unit characters
    cleaned = cleaned.replace(/[$,%\s°]/g, '');
    // Strip trailing words like yds, yards, ft, mm, mph, g, cc, min, clubs
    cleaned = cleaned.replace(/(yards?|yds?|feet|ft|mm|mph|cc|mins?|minutes?|clubs?|holes?|strokes?|wins?|majors?|bunkers?|courses?|steps?|acres?|points?|cuts?|dimples?|in|g)$/i, '');

    let multiplier = 1;
    if (/^-?\d+(\.\d+)?k$/.test(cleaned)) {
      multiplier = 1000;
      cleaned = cleaned.slice(0, -1);
    } else if (/^-?\d+(\.\d+)?m$/.test(cleaned)) {
      multiplier = 1000000;
      cleaned = cleaned.slice(0, -1);
    }

    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
      return { valid: false, reason: 'Please enter a valid number (e.g. 155 or 3.6M).' };
    }

    const value = Number(cleaned) * multiplier;
    if (!Number.isFinite(value)) {
      return { valid: false, reason: 'Number is out of range.' };
    }

    if (question && question.type === 'year') {
      if (value < 1400 || value > 2035) {
        return { valid: false, reason: 'Enter a 4-digit year (e.g. 1997).' };
      }
    } else if (value <= 0) {
      return { valid: false, reason: 'Enter a positive number.' };
    }

    return { valid: true, value };
  }

  /**
   * Compute sink penalty in yards for elapsed thinking time (seconds).
   */
  function computeSinkYards(elapsedSeconds) {
    const clamped = Math.max(0, Math.min(ROUND_SECONDS, Number(elapsedSeconds) || 0));
    if (clamped <= GRACE_SECONDS) return 0;
    return Math.round((clamped - GRACE_SECONDS) * SINK_YARDS_PER_SECOND);
  }

  /**
   * Score a single round using Jetish / PlayPlain mechanics:
   * - Standard numbers: round(100 * exp(-2 * |ln(guess / answer)|))
   * - Years: linear decay (100 - 4 * |guess - answer|, floored at 0)
   * - Dialed bonus: +25 pts if exact year (or <=1 yr off for >=100yr old? keep exact or <=0.5% for years: exact year = dialed, 1 yr off = 96)
   *   For numbers: within 1.5% log-ratio (|ln(g/a)| <= 0.015) earns +25 Dialed bonus.
   *   For years: exact year (diff === 0) earns +25 Dialed bonus.
   * - Golden Hole doubles total round points (up to 250 pts = +2,500 yds).
   */
  function scoreRound({ guess, question, elapsedSeconds, isGolden, timedOut }) {
    const sinkYards = computeSinkYards(timedOut ? ROUND_SECONDS : elapsedSeconds);

    if (timedOut || guess == null || !Number.isFinite(guess)) {
      return {
        timedOut: true,
        guess: null,
        answer: question.answer,
        basePoints: 0,
        dialedBonus: 0,
        isDialed: false,
        isGolden: Boolean(isGolden),
        points: 0,
        climbYards: 0,
        sinkYards,
        netYards: -sinkYards,
        rating: 'out-of-bounds',
        ratingLabel: 'Time Out',
        emoji: '⬛',
        errorPct: null
      };
    }

    const answer = question.answer;
    let basePoints = 0;
    let isDialed = false;
    let errorPct = 0;

    if (question.type === 'year') {
      const diff = Math.abs(Math.round(guess) - answer);
      basePoints = Math.max(0, Math.round(100 - diff * 4));
      isDialed = diff === 0;
      errorPct = diff; // years off
    } else {
      const logDiff = Math.abs(Math.log(guess / answer));
      basePoints = Math.round(100 * Math.exp(-2 * logDiff));
      isDialed = logDiff <= DIALED_RATIO_THRESHOLD;
      errorPct = Math.abs((guess - answer) / answer) * 100;
    }

    const dialedBonus = isDialed ? DIALED_BONUS : 0;
    const subtotal = basePoints + dialedBonus;
    const multiplier = isGolden ? 2 : 1;
    const points = subtotal * multiplier;
    const climbYards = points * YARDS_PER_POINT;
    const netYards = climbYards - sinkYards;

    let rating = 'rough';
    let ratingLabel = 'In the Rough';
    let emoji = '🟥';

    if (isDialed) {
      rating = 'dialed';
      ratingLabel = 'Pin High · Dialed!';
      emoji = isGolden ? '🌟' : '🟩';
    } else if (basePoints >= 80) {
      rating = 'green';
      ratingLabel = 'On the Green';
      emoji = isGolden ? '⭐' : '🟩';
    } else if (basePoints >= 50) {
      rating = 'fairway';
      ratingLabel = 'Fairway';
      emoji = '🟨';
    } else if (basePoints >= 25) {
      rating = 'bunker';
      ratingLabel = 'Bunker';
      emoji = '🟧';
    }

    return {
      timedOut: false,
      guess,
      answer,
      basePoints,
      dialedBonus,
      isDialed,
      isGolden: Boolean(isGolden),
      points,
      climbYards,
      sinkYards,
      netYards,
      rating,
      ratingLabel,
      emoji,
      errorPct
    };
  }

  /**
   * Apply a round result to current altitude (floor at 0).
   */
  function applyAltitude(currentAltitude, roundResult) {
    const afterSink = Math.max(0, currentAltitude - roundResult.sinkYards);
    return Math.max(0, afterSink + roundResult.climbYards);
  }

  /**
   * Format a number with unit cleanly for display.
   */
  function formatValue(value, question) {
    if (value == null || !Number.isFinite(value)) return '—';
    const isYear = question && question.type === 'year';
    const unit = (question && question.unit) || '';
    const pos = (question && question.unitPosition) || 'suffix';

    let formatted;
    if (isYear) {
      formatted = String(Math.round(value));
    } else if (unit === '$' && value >= 1000000) {
      formatted = (value / 1000000).toFixed(value % 1000000 === 0 ? 0 : 1) + 'M';
    } else if (unit === '$' && value < 100) {
      formatted = Number(value).toFixed(2);
    } else if (Math.abs(value - Math.round(value)) < 1e-6) {
      formatted = Math.round(value).toLocaleString('en-US');
    } else {
      formatted = Number(value.toFixed(2)).toLocaleString('en-US');
    }

    if (!unit) return formatted;
    if (pos === 'prefix') return `${unit}${formatted}`;
    if (unit === '%' || unit === '°') return `${formatted}${unit}`;
    return `${formatted} ${unit}`;
  }

  /**
   * Golf rank badge based on final altitude (max 10,000 yds).
   */
  function getRankForAltitude(altitude) {
    if (altitude >= 8000) return { title: 'Tour Pro', badge: '🏆' };
    if (altitude >= 6500) return { title: 'Scratch Golfer', badge: '⛳' };
    if (altitude >= 5000) return { title: 'Single Digit', badge: '🏌️' };
    if (altitude >= 3500) return { title: 'Weekend Warrior', badge: '🌤️' };
    return { title: 'Range Rat', badge: '🎯' };
  }

  /**
   * Build Wordle/Jetish-style shareable text summary.
   */
  function buildShareText({ puzzleNumber, mode, altitude, totalPoints, results }) {
    const header = mode === 'daily'
      ? `AutoStrike Flight #${puzzleNumber}`
      : 'AutoStrike Flight (Practice)';
    const grid = results.map((r) => r.emoji).join('');
    const rank = getRankForAltitude(altitude);
    const dialedCount = results.filter((r) => r.isDialed).length;
    const dialedPart = dialedCount > 0 ? ` · ${dialedCount} Dialed` : '';
    return [
      `⛳ ${header}`,
      `🚀 ${altitude.toLocaleString('en-US')} yds (${totalPoints}/1,000 pts) — ${rank.badge} ${rank.title}${dialedPart}`,
      grid,
      'Play today\'s 7 golf shots: https://autostrikegolf.com/play/'
    ].join('\n');
  }

  return {
    ROUNDS_PER_GAME,
    ROUND_SECONDS,
    GRACE_SECONDS,
    SINK_YARDS_PER_SECOND,
    YARDS_PER_POINT,
    DIALED_BONUS,
    getUtcDateKey,
    getPuzzleNumber,
    hashSeed,
    createRng,
    buildGameSet,
    parseGuess,
    computeSinkYards,
    scoreRound,
    applyAltitude,
    formatValue,
    getRankForAltitude,
    buildShareText
  };
}));
