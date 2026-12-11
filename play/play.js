(function () {
  'use strict';

  const Data = window.AutoStrikeFlightData;
  const Engine = window.AutoStrikeFlightEngine;
  if (!Data || !Engine) return;

  const STORAGE_KEY = 'autostrike_flight_v1';
  const MAX_ALTITUDE = 10000;

  const dom = {
    hudModeLabel: document.getElementById('hud-mode-label'),
    hudHoleProgress: document.getElementById('hud-hole-progress'),
    hudAltitude: document.getElementById('hud-altitude'),
    hudStreak: document.getElementById('hud-streak'),
    flightPath: document.getElementById('flight-path'),
    flightArea: document.getElementById('flight-area'),
    ballMarker: document.getElementById('golf-ball-marker'),
    ballDelta: document.getElementById('ball-delta'),
    holeDots: document.getElementById('hole-dots'),

    screenStart: document.getElementById('screen-start'),
    screenPlay: document.getElementById('screen-play'),
    screenReveal: document.getElementById('screen-reveal'),
    screenSummary: document.getElementById('screen-summary'),

    btnStartDaily: document.getElementById('btn-start-daily'),
    btnStartPractice: document.getElementById('btn-start-practice'),
    startDailyStatus: document.getElementById('start-daily-status'),

    qCategory: document.getElementById('q-category'),
    timerWrap: document.getElementById('timer-wrap'),
    qTimer: document.getElementById('q-timer'),
    qSinkIndicator: document.getElementById('q-sink-indicator'),
    timerBarFill: document.getElementById('timer-bar-fill'),
    qPrompt: document.getElementById('q-prompt'),
    guessForm: document.getElementById('guess-form'),
    guessInput: document.getElementById('guess-input'),
    unitPrefix: document.getElementById('unit-prefix'),
    unitSuffix: document.getElementById('unit-suffix'),
    btnSkipRound: document.getElementById('btn-skip-round'),
    guessError: document.getElementById('guess-error'),

    revealRatingPill: document.getElementById('reveal-rating-pill'),
    revealGoldenPill: document.getElementById('reveal-golden-pill'),
    revealGuess: document.getElementById('reveal-guess'),
    revealAnswer: document.getElementById('reveal-answer'),
    revealDelta: document.getElementById('reveal-delta'),
    revealBreakdown: document.getElementById('reveal-breakdown'),
    revealFact: document.getElementById('reveal-fact'),
    btnNextRound: document.getElementById('btn-next-round'),

    summaryRankBadge: document.getElementById('summary-rank-badge'),
    summaryEyebrow: document.getElementById('summary-eyebrow'),
    summaryRankTitle: document.getElementById('summary-rank-title'),
    summaryAltitude: document.getElementById('summary-altitude'),
    summaryPoints: document.getElementById('summary-points'),
    summaryStreak: document.getElementById('summary-streak'),
    summaryEmojiStrip: document.getElementById('summary-emoji-strip'),
    btnShareScore: document.getElementById('btn-share-score'),
    btnPlayPracticeAgain: document.getElementById('btn-play-practice-again'),
    shareFeedback: document.getElementById('share-feedback'),
    summaryRoundsList: document.getElementById('summary-rounds-list'),
    nextFlightNote: document.getElementById('next-flight-note'),

    btnHowTo: document.getElementById('btn-how-to'),
    modalHowTo: document.getElementById('modal-how-to'),
    btnCloseHowTo: document.getElementById('btn-close-how-to'),
    btnGotIt: document.getElementById('btn-got-it'),

    headerDownloadBtn: document.getElementById('header-download-btn'),
    summaryDownloadBtn: document.getElementById('summary-download-btn'),
    modalDownload: document.getElementById('modal-download'),
    btnCloseDownload: document.getElementById('btn-close-download')
  };

  let state = {
    mode: 'daily', // 'daily' | 'practice'
    dateKey: Engine.getUtcDateKey(new Date()),
    puzzleNumber: 1,
    gameSet: null,
    roundIndex: 0,
    altitude: 0,
    altitudeHistory: [0],
    results: [],
    timerId: null,
    roundStartedAt: 0,
    roundBaseAltitude: 0,
    deltaTimeoutId: null
  };

  function loadStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { streak: 0, lastCompletedDate: null, dailyCompletions: {} };
      const parsed = JSON.parse(raw);
      return {
        streak: Number(parsed.streak) || 0,
        lastCompletedDate: parsed.lastCompletedDate || null,
        dailyCompletions: parsed.dailyCompletions && typeof parsed.dailyCompletions === 'object'
          ? parsed.dailyCompletions
          : {}
      };
    } catch (_) {
      return { streak: 0, lastCompletedDate: null, dailyCompletions: {} };
    }
  }

  function saveStorage(store) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (_) {
      // ignore private browsing quota errors
    }
  }

  function previousUtcDateKey(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const prev = new Date(Date.UTC(y, m - 1, d - 1));
    return Engine.getUtcDateKey(prev);
  }

  function recordDailyCompletion(dateKey, payload) {
    const store = loadStorage();
    if (!store.dailyCompletions[dateKey]) {
      const yesterday = previousUtcDateKey(dateKey);
      if (store.lastCompletedDate === yesterday) {
        store.streak = (store.streak || 0) + 1;
      } else if (store.lastCompletedDate !== dateKey) {
        store.streak = 1;
      }
      store.lastCompletedDate = dateKey;
      store.dailyCompletions[dateKey] = payload;
      saveStorage(store);
    }
    return store;
  }

  function showScreen(activeEl) {
    [dom.screenStart, dom.screenPlay, dom.screenReveal, dom.screenSummary].forEach((el) => {
      el.classList.toggle('hidden', el !== activeEl);
    });
  }

  function renderHoleDots() {
    dom.holeDots.innerHTML = '';
    for (let i = 0; i < Engine.ROUNDS_PER_GAME; i++) {
      const dot = document.createElement('div');
      dot.className = 'hole-dot';
      if (state.results[i]) {
        dot.classList.add(state.results[i].rating);
      } else if (state.gameSet && i === state.roundIndex && !dom.screenStart.classList.contains('hidden') === false) {
        if (!dom.screenSummary.classList.contains('hidden')) {
          // completed
        } else {
          dot.classList.add('active');
        }
      }
      dom.holeDots.appendChild(dot);
    }
  }

  function updateFlightVisual(displayAltitude, stepFraction) {
    const clampedAlt = Math.max(0, Math.min(MAX_ALTITUDE, Math.round(displayAltitude)));
    dom.hudAltitude.textContent = clampedAlt.toLocaleString('en-US');

    const width = 640;
    const height = 180;
    const padLeft = 36;
    const padRight = 30;
    const padTop = 18;
    const padBottom = 24;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const points = [];
    const hist = state.altitudeHistory;
    for (let i = 0; i < hist.length; i++) {
      const x = padLeft + (i / Engine.ROUNDS_PER_GAME) * plotW;
      const y = height - padBottom - (Math.min(MAX_ALTITUDE, hist[i]) / MAX_ALTITUDE) * plotH;
      points.push({ x, y });
    }

    // Live sinking point during an active round
    if (typeof stepFraction === 'number' && stepFraction > hist.length - 1) {
      const x = padLeft + (Math.min(Engine.ROUNDS_PER_GAME, stepFraction) / Engine.ROUNDS_PER_GAME) * plotW;
      const y = height - padBottom - (clampedAlt / MAX_ALTITUDE) * plotH;
      points.push({ x, y });
    }

    if (points.length === 1) {
      points.push({ x: points[0].x + 2, y: points[0].y });
    }

    const lineD = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const last = points[points.length - 1];
    const first = points[0];
    const areaD = `${lineD} L ${last.x.toFixed(1)} ${(height - padBottom).toFixed(1)} L ${first.x.toFixed(1)} ${(height - padBottom).toFixed(1)} Z`;

    dom.flightPath.setAttribute('d', lineD);
    dom.flightArea.setAttribute('d', areaD);

    const leftPct = (last.x / width) * 100;
    const bottomPct = ((height - last.y) / height) * 100;
    dom.ballMarker.style.left = `${leftPct.toFixed(2)}%`;
    dom.ballMarker.style.bottom = `${bottomPct.toFixed(2)}%`;
  }

  function flashBallDelta(netYards) {
    if (state.deltaTimeoutId) clearTimeout(state.deltaTimeoutId);
    const sign = netYards >= 0 ? '+' : '';
    dom.ballDelta.textContent = `${sign}${netYards.toLocaleString('en-US')} yds`;
    dom.ballDelta.className = `ball-delta visible ${netYards >= 0 ? 'positive' : 'negative'}`;
    state.deltaTimeoutId = setTimeout(() => {
      dom.ballDelta.classList.remove('visible');
    }, 2200);
  }

  function updateHudHeader() {
    const store = loadStorage();
    dom.hudStreak.textContent = `${store.streak || 0}🔥`;
    dom.hudModeLabel.textContent = state.mode === 'daily'
      ? `Daily Flight #${state.puzzleNumber}`
      : 'Practice Flight';
    const holeDisplay = Math.min(Engine.ROUNDS_PER_GAME, state.roundIndex + 1);
    dom.hudHoleProgress.textContent = `Hole ${holeDisplay} / ${Engine.ROUNDS_PER_GAME}`;
  }

  function stopRoundTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startRound(index) {
    stopRoundTimer();
    state.roundIndex = index;
    state.roundBaseAltitude = state.altitude;
    state.roundStartedAt = Date.now();

    const q = state.gameSet.rounds[index];
    dom.qCategory.textContent = q.category;
    dom.qPrompt.textContent = q.prompt;
    dom.guessInput.value = '';
    dom.guessInput.placeholder = q.placeholder || 'Enter number';
    dom.guessError.classList.add('hidden');
    dom.guessError.textContent = '';

    // Prefix / suffix unit display
    if (q.unit && q.unitPosition === 'prefix') {
      dom.unitPrefix.textContent = q.unit;
      dom.unitPrefix.classList.remove('hidden');
      dom.unitSuffix.classList.add('hidden');
    } else if (q.unit) {
      dom.unitSuffix.textContent = q.unit;
      dom.unitSuffix.classList.remove('hidden');
      dom.unitPrefix.classList.add('hidden');
    } else {
      dom.unitPrefix.classList.add('hidden');
      dom.unitSuffix.classList.add('hidden');
    }

    updateHudHeader();
    showScreen(dom.screenPlay);
    renderHoleDots();
    updateFlightVisual(state.altitude, index);

    // Focus input on desktop/mobile
    setTimeout(() => {
      dom.guessInput.focus();
    }, 40);

    const tick = () => {
      const elapsed = (Date.now() - state.roundStartedAt) / 1000;
      const remaining = Math.max(0, Engine.ROUND_SECONDS - elapsed);
      const pct = (remaining / Engine.ROUND_SECONDS) * 100;

      dom.qTimer.textContent = `${remaining.toFixed(1)}s`;
      dom.timerBarFill.style.width = `${pct.toFixed(1)}%`;

      const sink = Engine.computeSinkYards(elapsed);
      const liveAlt = Math.max(0, state.roundBaseAltitude - sink);

      dom.timerWrap.classList.remove('sinking', 'urgent');
      dom.timerBarFill.classList.remove('sinking', 'urgent');

      if (elapsed <= Engine.GRACE_SECONDS) {
        dom.qSinkIndicator.textContent = 'Grace';
      } else {
        dom.qSinkIndicator.textContent = `-${sink} yds`;
        if (remaining <= 7) {
          dom.timerWrap.classList.add('urgent');
          dom.timerBarFill.classList.add('urgent');
        } else {
          dom.timerWrap.classList.add('sinking');
          dom.timerBarFill.classList.add('sinking');
        }
      }

      const frac = index + Math.min(0.65, (elapsed / Engine.ROUND_SECONDS) * 0.65);
      updateFlightVisual(liveAlt, frac);

      if (remaining <= 0) {
        finishRound(null, true);
      }
    };

    tick();
    state.timerId = setInterval(tick, 100);
  }

  function finishRound(parsedValue, timedOut) {
    stopRoundTimer();
    const q = state.gameSet.rounds[state.roundIndex];
    const elapsed = (Date.now() - state.roundStartedAt) / 1000;
    const isGolden = state.roundIndex === state.gameSet.goldenIndex;

    const result = Engine.scoreRound({
      guess: parsedValue,
      question: q,
      elapsedSeconds: elapsed,
      isGolden,
      timedOut
    });

    const newAltitude = Engine.applyAltitude(state.roundBaseAltitude, result);
    const actualDelta = newAltitude - state.roundBaseAltitude;

    state.altitude = newAltitude;
    state.altitudeHistory.push(newAltitude);
    state.results.push({ ...result, question: q, actualDelta });

    updateFlightVisual(newAltitude);
    flashBallDelta(actualDelta);
    renderHoleDots();

    // Populate reveal screen
    dom.revealRatingPill.textContent = result.ratingLabel;
    dom.revealRatingPill.className = `rating-pill ${result.rating}`;
    dom.revealGoldenPill.classList.toggle('hidden', !result.isGolden);

    dom.revealGuess.textContent = result.timedOut
      ? 'No Shot'
      : Engine.formatValue(result.guess, q);
    dom.revealAnswer.textContent = Engine.formatValue(result.answer, q);

    const deltaSign = actualDelta >= 0 ? '+' : '';
    dom.revealDelta.textContent = `${deltaSign}${actualDelta.toLocaleString('en-US')} yds`;
    dom.revealDelta.className = `reveal-stat-value ${actualDelta >= 0 ? 'lime' : ''}`;

    const parts = [];
    parts.push(`${result.basePoints} base pts`);
    if (result.dialedBonus > 0) parts.push(`+${result.dialedBonus} Dialed`);
    if (result.isGolden) parts.push('× 2 Golden');
    parts.push(`= +${result.climbYards.toLocaleString('en-US')} yds climb`);
    if (result.sinkYards > 0) parts.push(`-${result.sinkYards} yds time drop`);
    dom.revealBreakdown.textContent = parts.join(' · ');
    dom.revealFact.textContent = q.fact;

    dom.btnNextRound.textContent =
      state.roundIndex + 1 >= Engine.ROUNDS_PER_GAME ? 'See Final Scorecard →' : 'Next Hole →';

    showScreen(dom.screenReveal);
  }

  function showSummary(savedPayload) {
    stopRoundTimer();
    const isSavedReplay = Boolean(savedPayload);
    const altitude = isSavedReplay ? savedPayload.altitude : state.altitude;
    const results = isSavedReplay ? savedPayload.results : state.results;
    const totalPoints = results.reduce((sum, r) => sum + r.points, 0);
    const rank = Engine.getRankForAltitude(altitude);

    let store = loadStorage();
    if (!isSavedReplay && state.mode === 'daily') {
      store = recordDailyCompletion(state.dateKey, {
        puzzleNumber: state.puzzleNumber,
        altitude,
        totalPoints,
        altitudeHistory: state.altitudeHistory,
        results: results.map((r) => ({
          prompt: r.question.prompt,
          category: r.question.category,
          guess: r.guess,
          answer: r.answer,
          unit: r.question.unit,
          unitPosition: r.question.unitPosition,
          type: r.question.type,
          points: r.points,
          isGolden: r.isGolden,
          isDialed: r.isDialed,
          rating: r.rating,
          emoji: r.emoji,
          timedOut: r.timedOut
        }))
      });
    }

    if (isSavedReplay && Array.isArray(savedPayload.altitudeHistory)) {
      state.altitudeHistory = savedPayload.altitudeHistory;
      state.altitude = altitude;
      state.results = results;
      state.roundIndex = Engine.ROUNDS_PER_GAME - 1;
      updateFlightVisual(altitude);
      renderHoleDots();
    }

    updateHudHeader();
    dom.summaryRankBadge.textContent = rank.badge;
    dom.summaryRankTitle.textContent = rank.title;
    dom.summaryEyebrow.textContent = state.mode === 'daily'
      ? `Daily Flight #${state.puzzleNumber} Complete`
      : 'Practice Flight Complete';

    dom.summaryAltitude.textContent = `${altitude.toLocaleString('en-US')} yds`;
    dom.summaryPoints.textContent = `${totalPoints.toLocaleString('en-US')} / 1,000`;
    dom.summaryStreak.textContent = `${store.streak || 0} ${(store.streak || 0) === 1 ? 'day' : 'days'}`;
    dom.summaryEmojiStrip.textContent = results.map((r) => r.emoji).join('');
    dom.shareFeedback.classList.add('hidden');

    // Render 7-hole breakdown
    dom.summaryRoundsList.innerHTML = '';
    results.forEach((r, idx) => {
      const qObj = r.question || r;
      const row = document.createElement('div');
      row.className = 'summary-round-row';
      const guessStr = r.timedOut ? 'Timed out' : Engine.formatValue(r.guess, qObj);
      const ansStr = Engine.formatValue(r.answer, qObj);
      const goldenTag = r.isGolden ? ' ⭐2×' : '';
      row.innerHTML = `
        <div>
          <div class="summary-round-q">${idx + 1}. ${escapeHtml(qObj.prompt)}</div>
          <div class="summary-round-meta">Your shot: ${escapeHtml(guessStr)} · Answer: ${escapeHtml(ansStr)}${goldenTag}</div>
        </div>
        <div class="summary-round-pts">${r.emoji} ${r.points} pts</div>
      `;
      dom.summaryRoundsList.appendChild(row);
    });

    dom.nextFlightNote.textContent = 'New Daily Flight tees off every day at 00:00 UTC.';
    showScreen(dom.screenSummary);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function startNewGame(mode) {
    state.mode = mode;
    state.dateKey = Engine.getUtcDateKey(new Date());
    state.puzzleNumber = Engine.getPuzzleNumber(state.dateKey);

    if (mode === 'daily') {
      const store = loadStorage();
      if (store.dailyCompletions[state.dateKey]) {
        showSummary(store.dailyCompletions[state.dateKey]);
        return;
      }
      state.gameSet = Engine.buildGameSet(Data.QUESTIONS, `autostrike-daily-${state.dateKey}`);
    } else {
      const practiceSeed = `autostrike-practice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      state.gameSet = Engine.buildGameSet(Data.QUESTIONS, practiceSeed);
    }

    state.roundIndex = 0;
    state.altitude = 0;
    state.altitudeHistory = [0];
    state.results = [];
    startRound(0);
  }

  function handleShare() {
    const results = state.results;
    const totalPoints = results.reduce((sum, r) => sum + r.points, 0);
    const text = Engine.buildShareText({
      puzzleNumber: state.puzzleNumber,
      mode: state.mode,
      altitude: state.altitude,
      totalPoints,
      results
    });

    if (navigator.share) {
      navigator.share({ title: 'AutoStrike Flight', text }).catch(() => {
        copyToClipboard(text);
      });
    } else {
      copyToClipboard(text);
    }
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        showShareFeedback('Scorecard copied — paste it into your golf group chat!');
      }).catch(() => {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showShareFeedback('Scorecard copied — paste it into your golf group chat!');
    } catch (_) {
      showShareFeedback('Could not copy automatically — take a screenshot to share!');
    }
    document.body.removeChild(ta);
  }

  function showShareFeedback(msg) {
    dom.shareFeedback.textContent = msg;
    dom.shareFeedback.classList.remove('hidden');
  }

  function isDesktopDevice() {
    return !/iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  }

  function handleDownloadClick(e) {
    if (isDesktopDevice()) {
      e.preventDefault();
      dom.modalDownload.classList.remove('hidden');
    }
  }

  // Event listeners
  dom.btnStartDaily.addEventListener('click', () => startNewGame('daily'));
  dom.btnStartPractice.addEventListener('click', () => startNewGame('practice'));
  dom.btnPlayPracticeAgain.addEventListener('click', () => startNewGame('practice'));

  dom.guessForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = state.gameSet.rounds[state.roundIndex];
    const parsed = Engine.parseGuess(dom.guessInput.value, q);
    if (!parsed.valid) {
      dom.guessError.textContent = parsed.reason;
      dom.guessError.classList.remove('hidden');
      dom.guessInput.focus();
      return;
    }
    dom.guessError.classList.add('hidden');
    finishRound(parsed.value, false);
  });

  dom.btnSkipRound.addEventListener('click', () => {
    finishRound(null, true);
  });

  dom.btnNextRound.addEventListener('click', () => {
    if (state.roundIndex + 1 >= Engine.ROUNDS_PER_GAME) {
      showSummary(null);
    } else {
      startRound(state.roundIndex + 1);
    }
  });

  dom.btnShareScore.addEventListener('click', handleShare);

  // Modals
  const closeHowTo = () => dom.modalHowTo.classList.add('hidden');
  dom.btnHowTo.addEventListener('click', () => dom.modalHowTo.classList.remove('hidden'));
  dom.btnCloseHowTo.addEventListener('click', closeHowTo);
  dom.btnGotIt.addEventListener('click', closeHowTo);
  dom.modalHowTo.addEventListener('click', (e) => {
    if (e.target === dom.modalHowTo) closeHowTo();
  });

  const closeDownload = () => dom.modalDownload.classList.add('hidden');
  dom.headerDownloadBtn.addEventListener('click', handleDownloadClick);
  dom.summaryDownloadBtn.addEventListener('click', handleDownloadClick);
  dom.btnCloseDownload.addEventListener('click', closeDownload);
  dom.modalDownload.addEventListener('click', (e) => {
    if (e.target === dom.modalDownload) closeDownload();
  });

  // Keyboard shortcut: Enter advances from reveal screen
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeHowTo();
      closeDownload();
    } else if (e.key === 'Enter' && !dom.screenReveal.classList.contains('hidden')) {
      if (dom.modalHowTo.classList.contains('hidden') && dom.modalDownload.classList.contains('hidden')) {
        e.preventDefault();
        dom.btnNextRound.click();
      }
    }
  });

  // Initial render
  function init() {
    state.dateKey = Engine.getUtcDateKey(new Date());
    state.puzzleNumber = Engine.getPuzzleNumber(state.dateKey);
    const store = loadStorage();
    const todayDone = store.dailyCompletions[state.dateKey];

    updateHudHeader();
    renderHoleDots();
    updateFlightVisual(0);

    if (todayDone) {
      dom.btnStartDaily.textContent = `View Today's Scorecard (${todayDone.altitude.toLocaleString('en-US')} yds)`;
      dom.startDailyStatus.textContent = `You already completed Daily Flight #${state.puzzleNumber}. Play Unlimited Practice or check back at 00:00 UTC.`;
    } else {
      dom.startDailyStatus.textContent = `Daily Flight #${state.puzzleNumber} is live · ${Data.QUESTIONS.length} curated golf prompts in the bank.`;
    }
  }

  init();
})();
