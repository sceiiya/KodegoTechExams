async function parseResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed.');
    error.status = response.status;
    error.code = data.code;
    error.fallback = Boolean(data.fallback);
    throw error;
  }
  return data;
}

export async function fetchHealth() {
  const response = await fetch('/api/health');
  return parseResponse(response);
}

export async function joinQueue(payload) {
  const response = await fetch('/api/queue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse(response);
}

export async function pollQueue(playerId, token) {
  const params = new URLSearchParams({ playerId, token });
  const response = await fetch(`/api/queue?${params.toString()}`);
  return parseResponse(response);
}

export async function leaveQueue(playerId, token) {
  const response = await fetch('/api/leave', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId, token }),
  });
  return parseResponse(response);
}

export async function pollMatch(matchId, playerId, token) {
  const params = new URLSearchParams({ matchId, playerId, token });
  const response = await fetch(`/api/match?${params.toString()}`);
  return parseResponse(response);
}

export async function playOnlineMove(payload) {
  const response = await fetch('/api/move', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse(response);
}

export async function forfeitOnlineMatch(payload) {
  const response = await fetch('/api/forfeit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse(response);
}
