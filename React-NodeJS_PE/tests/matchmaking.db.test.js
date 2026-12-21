import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closePool, getPool } from '../api/_lib/db.js';
import { joinQueue, playMove, pollMatch, pollQueue } from '../api/_lib/service.js';

const hasDb = Boolean(process.env.DATABASE_URL);

async function waitForMatch(player) {
  if (player.status === 'matched' && player.match?.matchId) {
    return player;
  }

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const polled = await pollQueue({ playerId: player.playerId, token: player.token });
    if (polled.status === 'matched' && polled.match?.matchId) {
      return { ...player, ...polled };
    }
  }

  throw new Error(`Player ${player.playerId} was not matched.`);
}

describe.skipIf(!hasDb)('postgres matchmaking', () => {
  beforeAll(async () => {
    const pool = getPool();
    await pool.query('DROP TABLE IF EXISTS ttt_matches');
    await pool.query('DROP TABLE IF EXISTS ttt_queue');
  });

  afterAll(async () => {
    await closePool();
  });

  it('pairs concurrent players into isolated matches without collisions', async () => {
    const players = await Promise.all([
      joinQueue({ displayName: 'Alpha' }),
      joinQueue({ displayName: 'Beta' }),
      joinQueue({ displayName: 'Gamma' }),
      joinQueue({ displayName: 'Delta' }),
    ]);

    const matched = await Promise.all(players.map((player) => waitForMatch(player)));
    const matchIds = matched.map((player) => player.match.matchId);
    const uniqueMatches = new Set(matchIds);

    expect(uniqueMatches.size).toBe(2);
    for (const matchId of uniqueMatches) {
      expect(matchIds.filter((id) => id === matchId)).toHaveLength(2);
    }

    const pool = getPool();
    const rows = await pool.query('SELECT player_x_id, player_o_id FROM ttt_matches');
    const seated = rows.rows.flatMap((row) => [row.player_x_id, row.player_o_id]);
    expect(new Set(seated).size).toBe(4);
  });

  it('rejects a move from the player who does not own the turn', async () => {
    const hostJoin = await joinQueue({ displayName: 'Host' });
    const guestJoin = await joinQueue({ displayName: 'Guest' });
    const host = await waitForMatch(hostJoin);
    const guest = await waitForMatch(guestJoin);
    const matchId = host.match.matchId;
    expect(guest.match.matchId).toBe(matchId);

    const xPlayer = host.match.you === 'X' ? host : guest;
    const oPlayer = xPlayer.playerId === host.playerId ? guest : host;

    await expect(
      playMove({
        matchId,
        playerId: oPlayer.playerId,
        token: oPlayer.token,
        cell: 0,
      }),
    ).rejects.toThrow(/not your turn/i);

    const moved = await playMove({
      matchId,
      playerId: xPlayer.playerId,
      token: xPlayer.token,
      cell: 0,
    });
    expect(moved.board[0]).toBe('X');
    expect(moved.turn).toBe('O');

    const synced = await pollMatch({
      matchId,
      playerId: oPlayer.playerId,
      token: oPlayer.token,
    });
    expect(synced.board[0]).toBe('X');
    expect(synced.yourTurn).toBe(true);
  });
});
