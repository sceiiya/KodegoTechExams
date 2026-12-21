import { randomUUID } from 'node:crypto';
import { createEmptyBoard } from '../../shared/gameLogic.js';
import {
  MATCH_TIMEOUT_MS,
  QUEUE_STALE_MS,
  assignMarks,
  authenticateMatchPlayer,
  publicMatchView,
  publicQueueView,
  resolveTimeout,
  sanitizeDisplayName,
  validateMatchMove,
} from '../../shared/matchLogic.js';
import { ensureSchema, withTransaction } from './db.js';

const MATCHMAKING_LOCK_KEY = 872314;

function asBoard(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : createEmptyBoard();
    } catch {
      return createEmptyBoard();
    }
  }
  return createEmptyBoard();
}

function normalizeMatch(row) {
  if (!row) return null;
  return {
    ...row,
    board: asBoard(row.board),
    winning_line: Array.isArray(row.winning_line)
      ? row.winning_line
      : row.winning_line
        ? asBoard(row.winning_line)
        : null,
  };
}

async function expireStaleQueue(client) {
  await client.query(
    `
      UPDATE ttt_queue
      SET status = 'expired'
      WHERE status = 'waiting'
        AND last_seen_at < NOW() - ($1::int * INTERVAL '1 millisecond')
    `,
    [QUEUE_STALE_MS],
  );
}

async function loadMatch(client, matchId) {
  const result = await client.query('SELECT * FROM ttt_matches WHERE id = $1', [matchId]);
  return normalizeMatch(result.rows[0]);
}

async function applyTimeoutIfNeeded(client, match) {
  const timeout = resolveTimeout(match);
  if (!timeout) return match;

  const updated = await client.query(
    `
      UPDATE ttt_matches
      SET status = $2,
          winner = $3,
          result_reason = $4,
          ended_at = NOW(),
          updated_at = NOW()
      WHERE id = $1 AND status = 'playing'
      RETURNING *
    `,
    [match.id, timeout.status, timeout.winner, timeout.resultReason],
  );

  return normalizeMatch(updated.rows[0] || match);
}

async function pairWaitingPlayer(client, playerId) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [MATCHMAKING_LOCK_KEY]);
  await expireStaleQueue(client);

  const selfResult = await client.query(
    'SELECT * FROM ttt_queue WHERE player_id = $1 FOR UPDATE',
    [playerId],
  );
  const self = selfResult.rows[0];
  if (!self) return null;

  if (self.status === 'matched' && self.match_id) {
    return self;
  }
  if (self.status !== 'waiting') {
    return self;
  }

  const opponentResult = await client.query(
    `
      SELECT *
      FROM ttt_queue
      WHERE status = 'waiting'
        AND player_id <> $1
        AND last_seen_at >= NOW() - ($2::int * INTERVAL '1 millisecond')
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    `,
    [playerId, QUEUE_STALE_MS],
  );

  const opponent = opponentResult.rows[0];
  if (!opponent) {
    return self;
  }

  const marks = assignMarks(
    { playerId: self.player_id, token: self.token, name: self.display_name },
    { playerId: opponent.player_id, token: opponent.token, name: opponent.display_name },
  );

  const matchId = randomUUID();
  await client.query(
    `
      INSERT INTO ttt_matches (
        id, player_x_id, player_o_id, player_x_token, player_o_token,
        player_x_name, player_o_name, board, turn, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, 'X', 'playing')
    `,
    [
      matchId,
      marks.x.playerId,
      marks.o.playerId,
      marks.x.token,
      marks.o.token,
      marks.x.name,
      marks.o.name,
      JSON.stringify(createEmptyBoard()),
    ],
  );

  await client.query(
    `
      UPDATE ttt_queue
      SET status = 'matched', match_id = $2, last_seen_at = NOW()
      WHERE player_id = ANY($1::text[])
    `,
    [[self.player_id, opponent.player_id], matchId],
  );

  const refreshed = await client.query(
    'SELECT * FROM ttt_queue WHERE player_id = $1',
    [playerId],
  );
  return refreshed.rows[0];
}

async function viewForQueueRow(client, row, token) {
  if (!row) return null;
  if (row.token !== token) {
    const error = new Error('Invalid queue credentials.');
    error.status = 401;
    throw error;
  }

  let matchView = null;
  if (row.match_id) {
    let match = await loadMatch(client, row.match_id);
    if (match) {
      match = await applyTimeoutIfNeeded(client, match);
      matchView = publicMatchView(match, row.player_id, token);
    }
  }

  return publicQueueView(row, matchView);
}

export async function joinQueue({ displayName, playerId, token }) {
  await ensureSchema();

  return withTransaction(async (client) => {
    const name = sanitizeDisplayName(displayName);
    let id = playerId;
    let secret = token;

    if (id && secret) {
      const existing = await client.query(
        'SELECT * FROM ttt_queue WHERE player_id = $1 FOR UPDATE',
        [id],
      );
      const row = existing.rows[0];
      if (row && row.token === secret && (row.status === 'waiting' || row.status === 'matched')) {
        await client.query(
          `
            UPDATE ttt_queue
            SET display_name = $2, last_seen_at = NOW()
            WHERE player_id = $1
          `,
          [id, name],
        );
        const paired = await pairWaitingPlayer(client, id);
        return viewForQueueRow(client, paired, secret);
      }
    }

    id = randomUUID();
    secret = randomUUID();

    await client.query(
      `
        INSERT INTO ttt_queue (player_id, token, display_name, status)
        VALUES ($1, $2, $3, 'waiting')
      `,
      [id, secret, name],
    );

    const paired = await pairWaitingPlayer(client, id);
    const view = await viewForQueueRow(client, paired, secret);
    return { ...view, token: secret };
  });
}

export async function pollQueue({ playerId, token }) {
  await ensureSchema();

  return withTransaction(async (client) => {
    const existing = await client.query(
      'SELECT * FROM ttt_queue WHERE player_id = $1 FOR UPDATE',
      [playerId],
    );
    const row = existing.rows[0];
    if (!row || row.token !== token) {
      const error = new Error('Invalid queue credentials.');
      error.status = 401;
      throw error;
    }

    await client.query(
      'UPDATE ttt_queue SET last_seen_at = NOW() WHERE player_id = $1',
      [playerId],
    );

    const paired = row.status === 'waiting' ? await pairWaitingPlayer(client, playerId) : row;
    return viewForQueueRow(client, paired, token);
  });
}

export async function leaveQueue({ playerId, token }) {
  await ensureSchema();

  return withTransaction(async (client) => {
    const existing = await client.query(
      'SELECT * FROM ttt_queue WHERE player_id = $1 FOR UPDATE',
      [playerId],
    );
    const row = existing.rows[0];
    if (!row || row.token !== token) {
      const error = new Error('Invalid queue credentials.');
      error.status = 401;
      throw error;
    }

    if (row.status === 'waiting') {
      await client.query(
        `
          UPDATE ttt_queue
          SET status = 'cancelled', last_seen_at = NOW()
          WHERE player_id = $1
        `,
        [playerId],
      );
    }

    return { ok: true };
  });
}

async function touchMatchPresence(client, match, mark) {
  const sql =
    mark === 'X'
      ? `
          UPDATE ttt_matches
          SET x_last_seen_at = NOW(), updated_at = NOW()
          WHERE id = $1
          RETURNING *
        `
      : `
          UPDATE ttt_matches
          SET o_last_seen_at = NOW(), updated_at = NOW()
          WHERE id = $1
          RETURNING *
        `;
  const updated = await client.query(sql, [match.id]);
  return normalizeMatch(updated.rows[0]);
}

export async function pollMatch({ matchId, playerId, token }) {
  await ensureSchema();

  return withTransaction(async (client) => {
    const locked = await client.query(
      'SELECT * FROM ttt_matches WHERE id = $1 FOR UPDATE',
      [matchId],
    );
    let match = normalizeMatch(locked.rows[0]);
    if (!match) {
      const error = new Error('Match not found.');
      error.status = 404;
      throw error;
    }

    const player = authenticateMatchPlayer(match, playerId, token);
    if (!player) {
      const error = new Error('Invalid match credentials.');
      error.status = 401;
      throw error;
    }

    match = await touchMatchPresence(client, match, player.mark);
    match = await applyTimeoutIfNeeded(client, match);
    return publicMatchView(match, playerId, token);
  });
}

export async function playMove({ matchId, playerId, token, cell }) {
  await ensureSchema();

  return withTransaction(async (client) => {
    const locked = await client.query(
      'SELECT * FROM ttt_matches WHERE id = $1 FOR UPDATE',
      [matchId],
    );
    let match = normalizeMatch(locked.rows[0]);
    if (!match) {
      const error = new Error('Match not found.');
      error.status = 404;
      throw error;
    }

    const player = authenticateMatchPlayer(match, playerId, token);
    if (!player) {
      const error = new Error('Invalid match credentials.');
      error.status = 401;
      throw error;
    }

    match = await touchMatchPresence(client, match, player.mark);
    match = await applyTimeoutIfNeeded(client, match);

    const validation = validateMatchMove({ match, playerId, token, cell });
    if (!validation.ok) {
      const error = new Error(validation.error);
      error.status = validation.status;
      throw error;
    }

    const updated = await client.query(
      `
        UPDATE ttt_matches
        SET board = $2::jsonb,
            turn = $3,
            status = $4,
            winner = $5,
            winning_line = $6::jsonb,
            result_reason = $7,
            ended_at = CASE WHEN $4 = 'playing' THEN ended_at ELSE NOW() END,
            updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `,
      [
        matchId,
        JSON.stringify(validation.board),
        validation.turn,
        validation.status,
        validation.winner,
        validation.winningLine ? JSON.stringify(validation.winningLine) : null,
        validation.resultReason,
      ],
    );

    return publicMatchView(normalizeMatch(updated.rows[0]), playerId, token);
  });
}

export async function forfeitMatch({ matchId, playerId, token }) {
  await ensureSchema();

  return withTransaction(async (client) => {
    const locked = await client.query(
      'SELECT * FROM ttt_matches WHERE id = $1 FOR UPDATE',
      [matchId],
    );
    let match = normalizeMatch(locked.rows[0]);
    if (!match) {
      const error = new Error('Match not found.');
      error.status = 404;
      throw error;
    }

    const player = authenticateMatchPlayer(match, playerId, token);
    if (!player) {
      const error = new Error('Invalid match credentials.');
      error.status = 401;
      throw error;
    }

    if (match.status === 'playing') {
      const status = player.mark === 'X' ? 'o_won' : 'x_won';
      const winner = player.mark === 'X' ? 'O' : 'X';
      const updated = await client.query(
        `
          UPDATE ttt_matches
          SET status = $2,
              winner = $3,
              result_reason = 'forfeit',
              ended_at = NOW(),
              updated_at = NOW()
          WHERE id = $1 AND status = 'playing'
          RETURNING *
        `,
        [matchId, status, winner],
      );
      match = normalizeMatch(updated.rows[0] || match);
    }

    return publicMatchView(match, playerId, token);
  });
}

export { MATCH_TIMEOUT_MS };
