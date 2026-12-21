import { hasDatabaseUrl } from './_lib/db.js';
import {
  databaseMissing,
  methodNotAllowed,
  readJsonBody,
  sendJson,
} from './_lib/http.js';
import { forfeitMatch } from './_lib/service.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    methodNotAllowed(res, ['POST']);
    return;
  }
  if (!hasDatabaseUrl()) {
    databaseMissing(res);
    return;
  }

  try {
    const body = await readJsonBody(req);
    if (!body.matchId || !body.playerId || !body.token) {
      sendJson(res, 400, { error: 'matchId, playerId, and token are required.' });
      return;
    }
    const result = await forfeitMatch({
      matchId: body.matchId,
      playerId: body.playerId,
      token: body.token,
    });
    sendJson(res, 200, result);
  } catch (error) {
    sendJson(res, error.status || 500, {
      error: error.status ? error.message : 'Unable to forfeit the match.',
    });
  }
}
