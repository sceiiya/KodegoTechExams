import { hasDatabaseUrl } from './_lib/db.js';
import {
  databaseMissing,
  getQuery,
  methodNotAllowed,
  sendJson,
} from './_lib/http.js';
import { pollMatch } from './_lib/service.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    methodNotAllowed(res, ['GET']);
    return;
  }
  if (!hasDatabaseUrl()) {
    databaseMissing(res);
    return;
  }

  try {
    const query = getQuery(req);
    if (!query.matchId || !query.playerId || !query.token) {
      sendJson(res, 400, { error: 'matchId, playerId, and token are required.' });
      return;
    }
    const result = await pollMatch({
      matchId: query.matchId,
      playerId: query.playerId,
      token: query.token,
    });
    sendJson(res, 200, result);
  } catch (error) {
    sendJson(res, error.status || 500, {
      error: error.status ? error.message : 'Unable to load match.',
    });
  }
}
