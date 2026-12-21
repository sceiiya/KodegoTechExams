import { hasDatabaseUrl } from './_lib/db.js';
import {
  databaseMissing,
  getQuery,
  methodNotAllowed,
  readJsonBody,
  sendJson,
} from './_lib/http.js';
import { joinQueue, pollQueue } from './_lib/service.js';

export default async function handler(req, res) {
  if (!hasDatabaseUrl()) {
    databaseMissing(res);
    return;
  }

  try {
    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = await joinQueue({
        displayName: body.displayName,
        playerId: body.playerId,
        token: body.token,
      });
      sendJson(res, 200, result);
      return;
    }

    if (req.method === 'GET') {
      const query = getQuery(req);
      if (!query.playerId || !query.token) {
        sendJson(res, 400, { error: 'playerId and token are required.' });
        return;
      }
      const result = await pollQueue({
        playerId: query.playerId,
        token: query.token,
      });
      sendJson(res, 200, result);
      return;
    }

    methodNotAllowed(res, ['GET', 'POST']);
  } catch (error) {
    sendJson(res, error.status || 500, {
      error: error.status ? error.message : 'Unable to process matchmaking request.',
    });
  }
}
