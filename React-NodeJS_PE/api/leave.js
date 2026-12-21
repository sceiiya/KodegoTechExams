import { hasDatabaseUrl } from './_lib/db.js';
import {
  databaseMissing,
  methodNotAllowed,
  readJsonBody,
  sendJson,
} from './_lib/http.js';
import { leaveQueue } from './_lib/service.js';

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
    if (!body.playerId || !body.token) {
      sendJson(res, 400, { error: 'playerId and token are required.' });
      return;
    }
    const result = await leaveQueue({
      playerId: body.playerId,
      token: body.token,
    });
    sendJson(res, 200, result);
  } catch (error) {
    sendJson(res, error.status || 500, {
      error: error.status ? error.message : 'Unable to leave the queue.',
    });
  }
}
