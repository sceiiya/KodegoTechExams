-- Tic-Tac-Toe global multiplayer schema for Supabase.
-- Apply this file in the Supabase SQL editor.
-- Safe to re-run: tables, policies, and functions are created or replaced.

create extension if not exists pgcrypto;

create table if not exists public.ttt_queue (
  id uuid primary key default gen_random_uuid(),
  player_id text not null,
  player_name text not null,
  status text not null default 'waiting',
  match_id uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.ttt_matches (
  id uuid primary key default gen_random_uuid(),
  player_x_id text not null,
  player_x_name text not null,
  player_o_id text not null,
  player_o_name text not null,
  board jsonb not null default '[null,null,null,null,null,null,null,null,null]'::jsonb,
  current_turn text not null default 'X',
  status text not null default 'playing',
  winner text,
  winning_line jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint ttt_matches_status_check
    check (status in ('playing', 'won_x', 'won_o', 'draw', 'forfeit')),
  constraint ttt_matches_turn_check
    check (current_turn in ('X', 'O'))
);

create index if not exists ttt_queue_waiting_idx
  on public.ttt_queue (status, created_at)
  where status = 'waiting';

create index if not exists ttt_queue_player_id_idx
  on public.ttt_queue (player_id, created_at desc);

create index if not exists ttt_matches_players_idx
  on public.ttt_matches (player_x_id, player_o_id);

alter table public.ttt_queue replica identity full;
alter table public.ttt_matches replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'ttt_queue'
  ) then
    alter publication supabase_realtime add table public.ttt_queue;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'ttt_matches'
  ) then
    alter publication supabase_realtime add table public.ttt_matches;
  end if;
end $$;

create or replace function public.ttt_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists ttt_queue_touch_updated_at on public.ttt_queue;
create trigger ttt_queue_touch_updated_at
before update on public.ttt_queue
for each row execute function public.ttt_touch_updated_at();

drop trigger if exists ttt_matches_touch_updated_at on public.ttt_matches;
create trigger ttt_matches_touch_updated_at
before update on public.ttt_matches
for each row execute function public.ttt_touch_updated_at();

create or replace function public.ttt_board_winner(p_board jsonb)
returns table (winner text, winning_line jsonb)
language plpgsql
immutable
as $$
declare
  v_lines int[][] := array[
    array[0,1,2],
    array[3,4,5],
    array[6,7,8],
    array[0,3,6],
    array[1,4,7],
    array[2,5,8],
    array[0,4,8],
    array[2,4,6]
  ];
  v_line int[];
  v_a text;
  v_b text;
  v_c text;
begin
  foreach v_line slice 1 in array v_lines loop
    v_a := p_board ->> v_line[1];
    v_b := p_board ->> v_line[2];
    v_c := p_board ->> v_line[3];
    if v_a is not null and v_a = v_b and v_a = v_c then
      winner := v_a;
      winning_line := to_jsonb(v_line);
      return next;
      return;
    end if;
  end loop;
end;
$$;

create or replace function public.join_ttt_queue(p_player_id text, p_player_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_self public.ttt_queue%rowtype;
  v_opponent public.ttt_queue%rowtype;
  v_match public.ttt_matches%rowtype;
  v_self_is_x boolean;
  v_queue_id uuid;
begin
  if p_player_id is null or length(trim(p_player_id)) = 0 then
    raise exception 'player_id is required';
  end if;

  v_name := left(trim(coalesce(p_player_name, '')), 20);
  if v_name = '' then
    v_name := 'Player';
  end if;

  -- Drop abandoned waiting rows so the queue cannot stall on ghosts.
  delete from public.ttt_queue
  where status = 'waiting'
    and created_at < now() - interval '2 minutes';

  -- Serialize pairing for this queue without blocking unrelated match moves.
  perform pg_advisory_xact_lock(872314);

  select *
    into v_self
  from public.ttt_queue
  where player_id = p_player_id
    and status in ('waiting', 'matched')
  order by created_at desc
  limit 1
  for update;

  if found and v_self.status = 'matched' and v_self.match_id is not null then
    return jsonb_build_object(
      'status', 'matched',
      'queue_id', v_self.id,
      'match_id', v_self.match_id,
      'player_id', p_player_id,
      'player_name', v_self.player_name
    );
  end if;

  select *
    into v_opponent
  from public.ttt_queue
  where status = 'waiting'
    and player_id <> p_player_id
  order by created_at asc
  for update skip locked
  limit 1;

  if found then
    v_self_is_x := random() < 0.5;

    insert into public.ttt_matches (
      player_x_id, player_x_name, player_o_id, player_o_name, board, current_turn, status
    ) values (
      case when v_self_is_x then p_player_id else v_opponent.player_id end,
      case when v_self_is_x then v_name else v_opponent.player_name end,
      case when v_self_is_x then v_opponent.player_id else p_player_id end,
      case when v_self_is_x then v_opponent.player_name else v_name end,
      '[null,null,null,null,null,null,null,null,null]'::jsonb,
      'X',
      'playing'
    )
    returning * into v_match;

    update public.ttt_queue
    set status = 'matched',
        match_id = v_match.id,
        player_name = case when player_id = p_player_id then v_name else player_name end
    where id = v_opponent.id;

    if v_self.id is not null then
      update public.ttt_queue
      set status = 'matched',
          match_id = v_match.id,
          player_name = v_name
      where id = v_self.id
      returning id into v_queue_id;
    else
      insert into public.ttt_queue (player_id, player_name, status, match_id)
      values (p_player_id, v_name, 'matched', v_match.id)
      returning id into v_queue_id;
    end if;

    return jsonb_build_object(
      'status', 'matched',
      'queue_id', v_queue_id,
      'match_id', v_match.id,
      'player_id', p_player_id,
      'player_name', v_name,
      'match', to_jsonb(v_match)
    );
  end if;

  if v_self.id is not null and v_self.status = 'waiting' then
    update public.ttt_queue
    set player_name = v_name
    where id = v_self.id
    returning id into v_queue_id;
  else
    insert into public.ttt_queue (player_id, player_name, status)
    values (p_player_id, v_name, 'waiting')
    returning id into v_queue_id;
  end if;

  return jsonb_build_object(
    'status', 'waiting',
    'queue_id', v_queue_id,
    'player_id', p_player_id,
    'player_name', v_name
  );
end;
$$;

create or replace function public.leave_ttt_queue(p_player_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.ttt_queue
  where player_id = p_player_id
    and status = 'waiting';

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.make_ttt_move(p_match_id uuid, p_player_id text, p_cell_index int)
returns public.ttt_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.ttt_matches%rowtype;
  v_mark text;
  v_board jsonb;
  v_winner text;
  v_line jsonb;
  v_filled int;
begin
  if p_cell_index is null or p_cell_index < 0 or p_cell_index > 8 then
    raise exception 'cell_index must be an integer from 0 to 8';
  end if;

  select *
    into v_match
  from public.ttt_matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'Match not found';
  end if;

  if v_match.status <> 'playing' then
    raise exception 'This match is already over';
  end if;

  if p_player_id = v_match.player_x_id then
    v_mark := 'X';
  elsif p_player_id = v_match.player_o_id then
    v_mark := 'O';
  else
    raise exception 'You are not a player in this match';
  end if;

  if v_match.current_turn <> v_mark then
    raise exception 'It is not your turn';
  end if;

  if v_match.board ->> p_cell_index is not null then
    raise exception 'That cell is already occupied';
  end if;

  v_board := jsonb_set(v_match.board, array[p_cell_index::text], to_jsonb(v_mark), false);

  select w.winner, w.winning_line
    into v_winner, v_line
  from public.ttt_board_winner(v_board) as w;

  select count(*)
    into v_filled
  from jsonb_array_elements_text(v_board) as cell(value)
  where cell.value is not null;

  if v_winner is not null then
    update public.ttt_matches
    set board = v_board,
        status = case when v_winner = 'X' then 'won_x' else 'won_o' end,
        winner = v_winner,
        winning_line = v_line,
        current_turn = v_match.current_turn
    where id = p_match_id
    returning * into v_match;
  elsif v_filled = 9 then
    update public.ttt_matches
    set board = v_board,
        status = 'draw',
        winner = null,
        winning_line = null,
        current_turn = v_match.current_turn
    where id = p_match_id
    returning * into v_match;
  else
    update public.ttt_matches
    set board = v_board,
        current_turn = case when v_mark = 'X' then 'O' else 'X' end
    where id = p_match_id
    returning * into v_match;
  end if;

  return v_match;
end;
$$;

create or replace function public.forfeit_ttt_match(p_match_id uuid, p_player_id text)
returns public.ttt_matches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.ttt_matches%rowtype;
  v_winner text;
begin
  select *
    into v_match
  from public.ttt_matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'Match not found';
  end if;

  if p_player_id <> v_match.player_x_id and p_player_id <> v_match.player_o_id then
    raise exception 'You are not a player in this match';
  end if;

  if v_match.status = 'playing' then
    v_winner := case when p_player_id = v_match.player_x_id then 'O' else 'X' end;
    update public.ttt_matches
    set status = 'forfeit',
        winner = v_winner
    where id = p_match_id
    returning * into v_match;
  end if;

  return v_match;
end;
$$;

alter table public.ttt_queue enable row level security;
alter table public.ttt_matches enable row level security;

revoke all on table public.ttt_queue from public, anon, authenticated;
revoke all on table public.ttt_matches from public, anon, authenticated;

grant select on table public.ttt_queue to anon, authenticated;
grant select on table public.ttt_matches to anon, authenticated;

drop policy if exists ttt_queue_anon_select on public.ttt_queue;
create policy ttt_queue_anon_select
  on public.ttt_queue
  for select
  to anon, authenticated
  using (true);

drop policy if exists ttt_matches_anon_select on public.ttt_matches;
create policy ttt_matches_anon_select
  on public.ttt_matches
  for select
  to anon, authenticated
  using (true);

revoke all on function public.join_ttt_queue(text, text) from public;
revoke all on function public.leave_ttt_queue(text) from public;
revoke all on function public.make_ttt_move(uuid, text, int) from public;
revoke all on function public.forfeit_ttt_match(uuid, text) from public;
revoke all on function public.ttt_board_winner(jsonb) from public;
revoke all on function public.ttt_touch_updated_at() from public;

grant execute on function public.join_ttt_queue(text, text) to anon, authenticated;
grant execute on function public.leave_ttt_queue(text) to anon, authenticated;
grant execute on function public.make_ttt_move(uuid, text, int) to anon, authenticated;
grant execute on function public.forfeit_ttt_match(uuid, text) to anon, authenticated;
