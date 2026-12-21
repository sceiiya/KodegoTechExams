import { supabase, supabaseConfigured } from './supabaseClient';
import { sanitizePlayerName, viewFromSupabaseMatch } from '../../shared/onlineMatch.js';

function requireClient() {
  if (!supabaseConfigured || !supabase) {
    const error = new Error(
      'Online matchmaking is unavailable because VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are not configured.',
    );
    error.fallback = true;
    error.code = 'SUPABASE_CONFIG_MISSING';
    throw error;
  }
  return supabase;
}

function unwrap(result) {
  if (result.error) {
    throw new Error(result.error.message || 'Supabase request failed.');
  }
  return result.data;
}

export async function joinQueue({ playerId, displayName }) {
  const client = requireClient();
  return unwrap(
    await client.rpc('join_ttt_queue', {
      p_player_id: playerId,
      p_player_name: sanitizePlayerName(displayName),
    }),
  );
}

export async function leaveQueue(playerId) {
  const client = requireClient();
  return unwrap(await client.rpc('leave_ttt_queue', { p_player_id: playerId }));
}

export async function playOnlineMove({ matchId, playerId, cell }) {
  const client = requireClient();
  const row = unwrap(
    await client.rpc('make_ttt_move', {
      p_match_id: matchId,
      p_player_id: playerId,
      p_cell_index: cell,
    }),
  );
  return viewFromSupabaseMatch(row, playerId);
}

export async function forfeitOnlineMatch({ matchId, playerId }) {
  const client = requireClient();
  const row = unwrap(
    await client.rpc('forfeit_ttt_match', {
      p_match_id: matchId,
      p_player_id: playerId,
    }),
  );
  return viewFromSupabaseMatch(row, playerId);
}

export async function fetchQueueRow(queueId) {
  const client = requireClient();
  return unwrap(
    await client.from('ttt_queue').select('*').eq('id', queueId).maybeSingle(),
  );
}

export async function fetchMatchRow(matchId) {
  const client = requireClient();
  return unwrap(
    await client.from('ttt_matches').select('*').eq('id', matchId).maybeSingle(),
  );
}

export function subscribeToQueue(queueId, onChange) {
  const client = requireClient();
  const channel = client
    .channel(`ttt-queue-${queueId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'ttt_queue',
        filter: `id=eq.${queueId}`,
      },
      (payload) => onChange(payload.new || payload.old),
    )
    .subscribe();

  return () => {
    client.removeChannel(channel);
  };
}

export function subscribeToMatch(matchId, onChange) {
  const client = requireClient();
  const channel = client
    .channel(`ttt-match-${matchId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'ttt_matches',
        filter: `id=eq.${matchId}`,
      },
      (payload) => onChange(payload.new || payload.old),
    )
    .subscribe();

  return () => {
    client.removeChannel(channel);
  };
}
