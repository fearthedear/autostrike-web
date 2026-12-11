const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { QUESTIONS } = require('../play/questions.js');
const Engine = require('../play/game-engine.js');

test('question bank has valid unique questions across multiple categories', () => {
  assert.ok(QUESTIONS.length >= 45, `expected >=45 questions, got ${QUESTIONS.length}`);
  const ids = new Set();
  const categories = new Set();

  for (const q of QUESTIONS) {
    assert.ok(q.id && typeof q.id === 'string');
    assert.ok(!ids.has(q.id), `duplicate question id: ${q.id}`);
    ids.add(q.id);
    assert.ok(q.category && typeof q.category === 'string');
    categories.add(q.category);
    assert.ok(q.type === 'number' || q.type === 'year', `invalid type on ${q.id}`);
    assert.ok(typeof q.answer === 'number' && Number.isFinite(q.answer) && q.answer > 0, `invalid answer on ${q.id}`);
    assert.ok(q.prompt && q.prompt.length > 15, `prompt too short on ${q.id}`);
    assert.ok(q.fact && q.fact.length > 15, `fact too short on ${q.id}`);
    assert.equal(q.placeholder, undefined, `placeholder must not leak hints on ${q.id}`);
  }

  assert.ok(categories.size >= 6, `expected >=6 categories, got ${categories.size}`);
});

test('daily game set is deterministic for the same seed and varies across dates', () => {
  const a1 = Engine.buildGameSet(QUESTIONS, 'autostrike-daily-2026-12-11');
  const a2 = Engine.buildGameSet(QUESTIONS, 'autostrike-daily-2026-12-11');
  const b1 = Engine.buildGameSet(QUESTIONS, 'autostrike-daily-2026-12-12');

  assert.equal(a1.rounds.length, 7);
  assert.deepEqual(a1.rounds.map((q) => q.id), a2.rounds.map((q) => q.id));
  assert.equal(a1.goldenIndex, a2.goldenIndex);
  assert.ok(a1.goldenIndex >= 0 && a1.goldenIndex < 7);

  // Distinct dates should produce different sets
  assert.notDeepEqual(a1.rounds.map((q) => q.id), b1.rounds.map((q) => q.id));

  // No duplicate questions in a single game
  assert.equal(new Set(a1.rounds.map((q) => q.id)).size, 7);
});

test('parseGuess handles commas, currency, k/m suffixes, units, and rejects invalid input', () => {
  const numQ = { type: 'number' };
  const yearQ = { type: 'year' };

  assert.deepEqual(Engine.parseGuess('155', numQ), { valid: true, value: 155 });
  assert.deepEqual(Engine.parseGuess('3,600,000', numQ), { valid: true, value: 3600000 });
  assert.deepEqual(Engine.parseGuess('$3.6M', numQ), { valid: true, value: 3600000 });
  assert.deepEqual(Engine.parseGuess('12.5k', numQ), { valid: true, value: 12500 });
  assert.deepEqual(Engine.parseGuess('137 yds', numQ), { valid: true, value: 137 });
  assert.deepEqual(Engine.parseGuess('50%', numQ), { valid: true, value: 50 });

  assert.equal(Engine.parseGuess('', numQ).valid, false);
  assert.equal(Engine.parseGuess('abc', numQ).valid, false);
  assert.equal(Engine.parseGuess('-10', numQ).valid, false);
  assert.equal(Engine.parseGuess('99', yearQ).valid, false);
  assert.deepEqual(Engine.parseGuess('1997', yearQ), { valid: true, value: 1997 });
});

test('log-ratio scoring, Dialed bonus, Golden Hole, and max 1,000 pts / 10,000 yds', () => {
  const q = { type: 'number', answer: 200 };

  // Exact match within grace period = 100 base + 25 Dialed = 125 pts = +1,250 yds
  const exact = Engine.scoreRound({ guess: 200, question: q, elapsedSeconds: 2, isGolden: false, timedOut: false });
  assert.equal(exact.basePoints, 100);
  assert.equal(exact.dialedBonus, 25);
  assert.equal(exact.points, 125);
  assert.equal(exact.climbYards, 1250);
  assert.equal(exact.sinkYards, 0);
  assert.equal(exact.isDialed, true);

  // Golden exact match = 250 pts = +2,500 yds
  const golden = Engine.scoreRound({ guess: 200, question: q, elapsedSeconds: 1, isGolden: true, timedOut: false });
  assert.equal(golden.points, 250);
  assert.equal(golden.climbYards, 2500);

  // Symmetry: 2x and 0.5x give identical base points
  const doubleGuess = Engine.scoreRound({ guess: 400, question: q, elapsedSeconds: 3, isGolden: false, timedOut: false });
  const halfGuess = Engine.scoreRound({ guess: 100, question: q, elapsedSeconds: 3, isGolden: false, timedOut: false });
  assert.equal(doubleGuess.basePoints, halfGuess.basePoints);
  assert.equal(doubleGuess.basePoints, 25); // round(100 * exp(-2 * ln(2))) = 25

  // 6 standard dialed (750) + 1 golden dialed (250) = 1,000 pts = 10,000 yds
  assert.equal(6 * exact.points + golden.points, 1000);
  assert.equal(6 * exact.climbYards + golden.climbYards, 10000);
});

test('year scoring uses linear decay and exact year earns Dialed bonus', () => {
  const q = { type: 'year', answer: 1997 };
  const exact = Engine.scoreRound({ guess: 1997, question: q, elapsedSeconds: 2, isGolden: false, timedOut: false });
  assert.equal(exact.basePoints, 100);
  assert.equal(exact.dialedBonus, 25);
  assert.equal(exact.points, 125);

  const off5 = Engine.scoreRound({ guess: 2002, question: q, elapsedSeconds: 2, isGolden: false, timedOut: false });
  assert.equal(off5.basePoints, 80);
  assert.equal(off5.dialedBonus, 0);
  assert.equal(off5.isDialed, false);
});

test('sink penalty applies 3s grace period then 4 yds/sec up to 108 yds, floored at 0 altitude', () => {
  assert.equal(Engine.computeSinkYards(0), 0);
  assert.equal(Engine.computeSinkYards(3), 0);
  assert.equal(Engine.computeSinkYards(13), 40);
  assert.equal(Engine.computeSinkYards(30), 108);

  const timeoutRes = Engine.scoreRound({
    guess: null,
    question: { type: 'number', answer: 155 },
    elapsedSeconds: 30,
    isGolden: false,
    timedOut: true
  });
  assert.equal(timeoutRes.points, 0);
  assert.equal(timeoutRes.sinkYards, 108);
  assert.equal(Engine.applyAltitude(50, timeoutRes), 0);
  assert.equal(Engine.applyAltitude(500, timeoutRes), 392);
});

test('share text and static HTML wiring are valid', () => {
  const share = Engine.buildShareText({
    puzzleNumber: 1,
    mode: 'daily',
    altitude: 7450,
    totalPoints: 760,
    results: [
      { emoji: '🟩', isDialed: true },
      { emoji: '🌟', isDialed: true },
      { emoji: '🟨', isDialed: false },
      { emoji: '🟩', isDialed: false },
      { emoji: '🟧', isDialed: false },
      { emoji: '🟩', isDialed: false },
      { emoji: '🟥', isDialed: false }
    ]
  });
  assert.match(share, /AutoStrike Flight #1/);
  assert.match(share, /7,450 yds/);
  assert.match(share, /https:\/\/autostrikegolf\.com\/play\//);

  const html = fs.readFileSync(path.join(__dirname, '..', 'play', 'index.html'), 'utf8');
  assert.match(html, /\/play\/questions\.js/);
  assert.match(html, /\/play\/game-engine\.js/);
  assert.match(html, /\/play\/play\.js/);
  assert.match(html, /id6762587973/);
});
