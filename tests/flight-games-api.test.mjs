import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet, onRequestPost } from '../functions/api/flight-games.js';

function createMockDb() {
  const rows = [];
  return {
    rows,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              if (sql.includes('INSERT OR IGNORE INTO flight_games')) {
                const [date_key, puzzle_number, player_id, altitude, total_points, dialed_count, streak, rounds_json, country, user_agent] = args;
                const exists = rows.some((r) => r.date_key === date_key && r.player_id === player_id);
                if (!exists) {
                  rows.push({ date_key, puzzle_number, player_id, altitude, total_points, dialed_count, streak, rounds_json, country, user_agent });
                }
                return { success: true };
              }
              return { success: true };
            },
            async first() {
              if (sql.includes('AVG(altitude)')) {
                const [date_key] = args;
                const matching = rows.filter((r) => r.date_key === date_key);
                if (matching.length === 0) {
                  return { plays: 0, avg_altitude: null, top_altitude: null };
                }
                const sum = matching.reduce((s, r) => s + r.altitude, 0);
                const max = Math.max(...matching.map((r) => r.altitude));
                return { plays: matching.length, avg_altitude: Math.round(sum / matching.length), top_altitude: max };
              }
              if (sql.includes('lower_or_equal')) {
                const [date_key, altitude] = args;
                const lower = rows.filter((r) => r.date_key === date_key && r.altitude <= altitude).length;
                return { lower_or_equal: lower };
              }
              return null;
            }
          };
        }
      };
    }
  };
}

const sampleRounds = Array.from({ length: 7 }, (_, i) => ({
  id: `q-${i}`,
  guess: 150,
  answer: 155,
  points: 95,
  isGolden: i === 2,
  isDialed: i === 0,
  timedOut: false,
  rating: 'green'
}));

test('POST /api/flight-games validates input, records game, deduplicates per player/day, and returns stats', async () => {
  const db = createMockDb();

  // Invalid payload rejected
  const badRes = await onRequestPost({
    env: { FLIGHT_DB: db },
    request: new Request('https://autostrikegolf.com/api/flight-games', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dateKey: 'bad', playerId: 'x' })
    })
  });
  assert.equal(badRes.status, 400);

  // Valid player 1 submission
  const res1 = await onRequestPost({
    env: { FLIGHT_DB: db },
    request: new Request('https://autostrikegolf.com/api/flight-games', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': 'TestBrowser/1.0' },
      body: JSON.stringify({
        dateKey: '2026-12-11',
        puzzleNumber: 1,
        playerId: 'player_test_0001',
        altitude: 6200,
        totalPoints: 640,
        streak: 1,
        rounds: sampleRounds
      })
    })
  });
  assert.equal(res1.status, 201);
  const body1 = await res1.json();
  assert.equal(body1.ok, true);
  assert.equal(body1.stats.plays, 1);
  assert.equal(body1.stats.avgAltitude, 6200);

  // Duplicate submission from same player on same date is ignored (idempotent)
  const dupRes = await onRequestPost({
    env: { FLIGHT_DB: db },
    request: new Request('https://autostrikegolf.com/api/flight-games', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        dateKey: '2026-12-11',
        puzzleNumber: 1,
        playerId: 'player_test_0001',
        altitude: 9999,
        totalPoints: 999,
        streak: 1,
        rounds: sampleRounds
      })
    })
  });
  assert.equal(dupRes.status, 201);
  assert.equal(db.rows.length, 1);

  // Second player submission updates daily field stats
  const res2 = await onRequestPost({
    env: { FLIGHT_DB: db },
    request: new Request('https://autostrikegolf.com/api/flight-games', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        dateKey: '2026-12-11',
        puzzleNumber: 1,
        playerId: 'player_test_0002',
        altitude: 7800,
        totalPoints: 800,
        streak: 2,
        rounds: sampleRounds
      })
    })
  });
  const body2 = await res2.json();
  assert.equal(body2.stats.plays, 2);
  assert.equal(body2.stats.avgAltitude, 7000);
  assert.equal(body2.stats.percentile, 100);

  // GET daily stats
  const getRes = await onRequestGet({
    env: { FLIGHT_DB: db },
    request: new Request('https://autostrikegolf.com/api/flight-games?dateKey=2026-12-11&altitude=6200')
  });
  assert.equal(getRes.status, 200);
  const getBody = await getRes.json();
  assert.equal(getBody.stats.plays, 2);
  assert.equal(getBody.stats.percentile, 50);
});
