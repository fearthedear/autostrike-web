const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const PLAYER_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
}

function validateSubmission(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'Invalid JSON payload' };
  }
  const dateKey = String(body.dateKey || '').trim();
  if (!DATE_KEY_RE.test(dateKey)) {
    return { error: 'Invalid dateKey (expected YYYY-MM-DD)' };
  }
  const playerId = String(body.playerId || '').trim();
  if (!PLAYER_ID_RE.test(playerId)) {
    return { error: 'Invalid playerId' };
  }
  const puzzleNumber = Number(body.puzzleNumber);
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1 || puzzleNumber > 100000) {
    return { error: 'Invalid puzzleNumber' };
  }
  const altitude = Number(body.altitude);
  if (!Number.isInteger(altitude) || altitude < 0 || altitude > 10000) {
    return { error: 'Invalid altitude' };
  }
  const totalPoints = Number(body.totalPoints);
  if (!Number.isInteger(totalPoints) || totalPoints < 0 || totalPoints > 1000) {
    return { error: 'Invalid totalPoints' };
  }
  const streak = Math.max(1, Math.min(10000, Math.round(Number(body.streak) || 1)));

  if (!Array.isArray(body.rounds) || body.rounds.length !== 7) {
    return { error: 'rounds must contain exactly 7 items' };
  }
  const sanitizedRounds = body.rounds.map((r) => ({
    id: String((r && r.id) || '').slice(0, 80),
    guess: r && typeof r.guess === 'number' && Number.isFinite(r.guess) ? r.guess : null,
    answer: r && typeof r.answer === 'number' && Number.isFinite(r.answer) ? r.answer : null,
    points: Math.max(0, Math.min(250, Math.round(Number(r && r.points) || 0))),
    isGolden: Boolean(r && r.isGolden),
    isDialed: Boolean(r && r.isDialed),
    timedOut: Boolean(r && r.timedOut),
    rating: String((r && r.rating) || '').slice(0, 24)
  }));

  const dialedCount = sanitizedRounds.filter((r) => r.isDialed).length;
  return {
    value: {
      dateKey,
      puzzleNumber,
      playerId,
      altitude,
      totalPoints,
      dialedCount,
      streak,
      roundsJson: JSON.stringify(sanitizedRounds)
    }
  };
}

async function getDailyStats(db, dateKey, altitude) {
  const agg = await db
    .prepare(
      `SELECT COUNT(*) AS plays,
              ROUND(AVG(altitude)) AS avg_altitude,
              MAX(altitude) AS top_altitude
       FROM flight_games
       WHERE date_key = ?1`
    )
    .bind(dateKey)
    .first();

  const plays = Number(agg && agg.plays) || 0;
  const avgAltitude = Number(agg && agg.avg_altitude) || 0;
  const topAltitude = Number(agg && agg.top_altitude) || 0;

  let percentile = null;
  if (typeof altitude === 'number' && Number.isFinite(altitude) && plays > 0) {
    const belowRow = await db
      .prepare(
        `SELECT COUNT(*) AS lower_or_equal
         FROM flight_games
         WHERE date_key = ?1 AND altitude <= ?2`
      )
      .bind(dateKey, altitude)
      .first();
    const lowerOrEqual = Number(belowRow && belowRow.lower_or_equal) || 0;
    percentile = Math.max(1, Math.min(100, Math.round((lowerOrEqual / plays) * 100)));
  }

  return { plays, avgAltitude, topAltitude, percentile };
}

export async function onRequestPost(context) {
  const db = context.env && context.env.FLIGHT_DB;
  if (!db) {
    return jsonResponse({ ok: false, error: 'FLIGHT_DB binding unavailable' }, 503);
  }

  let body;
  try {
    body = await context.request.json();
  } catch (_) {
    return jsonResponse({ ok: false, error: 'Malformed JSON body' }, 400);
  }

  const parsed = validateSubmission(body);
  if (parsed.error) {
    return jsonResponse({ ok: false, error: parsed.error }, 400);
  }

  const v = parsed.value;
  const country = (context.request.cf && context.request.cf.country) || null;
  const userAgent = (context.request.headers.get('user-agent') || '').slice(0, 200) || null;

  try {
    await db
      .prepare(
        `INSERT OR IGNORE INTO flight_games
          (date_key, puzzle_number, player_id, altitude, total_points, dialed_count, streak, rounds_json, country, user_agent)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
      )
      .bind(
        v.dateKey,
        v.puzzleNumber,
        v.playerId,
        v.altitude,
        v.totalPoints,
        v.dialedCount,
        v.streak,
        v.roundsJson,
        country,
        userAgent
      )
      .run();

    const stats = await getDailyStats(db, v.dateKey, v.altitude);
    return jsonResponse({ ok: true, recorded: true, dateKey: v.dateKey, stats }, 201);
  } catch (err) {
    return jsonResponse({ ok: false, error: 'Database write failed' }, 500);
  }
}

export async function onRequestGet(context) {
  const db = context.env && context.env.FLIGHT_DB;
  if (!db) {
    return jsonResponse({ ok: false, error: 'FLIGHT_DB binding unavailable' }, 503);
  }

  const url = new URL(context.request.url);
  const dateKey = (url.searchParams.get('dateKey') || new Date().toISOString().slice(0, 10)).trim();
  if (!DATE_KEY_RE.test(dateKey)) {
    return jsonResponse({ ok: false, error: 'Invalid dateKey' }, 400);
  }
  const altParam = url.searchParams.get('altitude');
  const altitude = altParam !== null && altParam !== '' ? Number(altParam) : null;

  try {
    const stats = await getDailyStats(db, dateKey, altitude);
    return jsonResponse({ ok: true, dateKey, stats }, 200);
  } catch (_) {
    return jsonResponse({ ok: false, error: 'Database read failed' }, 500);
  }
}
