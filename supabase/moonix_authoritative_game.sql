-- Ensure the idempotency ledger exists even if the optional bot-rewards
-- migration has not been applied yet.
create table if not exists public.moonix_game_point_transactions (
  id bigint generated always as identity primary key,
  telegram_id text not null references public.players (telegram_id) on delete cascade,
  delta bigint not null check (delta <> 0),
  reason text not null check (reason in (
    'tap','auto_miner','tap_upgrade','energy_upgrade','auto_miner_upgrade','evolution'
  )),
  operation_id text not null,
  created_at timestamptz not null default now(),
  constraint moonix_game_point_transactions_idempotency unique (telegram_id, operation_id)
);

create index if not exists moonix_game_point_transactions_created_at_idx
  on public.moonix_game_point_transactions (created_at desc);

alter table public.moonix_game_point_transactions enable row level security;

-- Server-owned clocks for passive energy recovery and Auto Miner.
-- Existing players start accruing from this migration onward.
alter table public.players
  add column if not exists last_energy_at timestamptz not null default now(),
  add column if not exists last_auto_miner_at timestamptz not null default now();

-- MOONIX authoritative game actions.
-- Run this migration in Supabase SQL Editor before deploying the matching API.
-- It never accepts a balance delta or price from the client.

create or replace function public.process_moonix_game_action(
  p_telegram_id text,
  p_action text,
  p_operation_id text
) returns table (
  applied boolean,
  points bigint,
  energy integer,
  max_energy integer,
  tap_level integer,
  energy_level integer,
  auto_click_level integer,
  evolution integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_existing public.moonix_game_point_transactions%rowtype;
  v_delta bigint := 0;
  v_reason text;
  v_cost bigint := 0;
  v_new_level integer;
  v_last_tap_at timestamptz;
  v_energy_ticks integer := 0;
  v_miner_ticks integer := 0;
  v_miner_gain bigint := 0;
  v_now timestamptz := now();
  v_tap_costs bigint[] := array[0,2500,10000,35000,100000,300000,900000,2500000,7000000,20000000];
  v_tap_values bigint[] := array[1,2,4,7,12,20,32,50,80,125];
  v_energy_costs bigint[] := array[0,5000,18000,60000,180000,500000,1500000,4000000,12000000,30000000];
  v_auto_costs bigint[] := array[10000,35000,100000,300000,900000,2500000,7000000,20000000,60000000,150000000];
  v_evolution_costs bigint[] := array[0,5000,20000,75000,250000,750000,2000000,6000000,15000000,40000000,100000000,250000000,600000000,1500000000,4000000000];
begin
  if p_telegram_id is null or p_telegram_id !~ '^[0-9]{1,20}$' then
    raise exception 'Invalid Telegram user id';
  end if;
  if p_operation_id is null or p_operation_id !~ '^[a-zA-Z0-9_-]{8,100}$' then
    raise exception 'Invalid operation id';
  end if;
  if p_action not in ('sync','tap','tap_upgrade','energy_upgrade','auto_miner_upgrade','evolution') then
    raise exception 'Unsupported game action';
  end if;

  select * into v_player
    from public.players
   where telegram_id = p_telegram_id
   for update;

  if not found then
    raise exception 'Player does not exist; open the game and retry';
  end if;

  select * into v_existing
    from public.moonix_game_point_transactions
   where telegram_id = p_telegram_id and operation_id = p_operation_id;

  if found then
    return query select false, v_player.points, v_player.energy, v_player.max_energy,
      v_player.tap_level, v_player.energy_level, v_player.auto_click_level, v_player.evolution;
    return;
  end if;

  case p_action
    when 'sync' then
      -- Recover energy and Auto Miner income on the server. Offline miner
      -- accrual is capped at 24 hours; fractional 5-second time is retained.
      v_energy_ticks := least(
        greatest(floor(extract(epoch from (v_now - v_player.last_energy_at)) / 5), 0)::integer,
        greatest(v_player.max_energy - v_player.energy, 0)
      );

      v_miner_ticks := least(
        greatest(floor(extract(epoch from (v_now - v_player.last_auto_miner_at)) / 5), 0)::integer,
        17280
      );
      v_miner_gain := v_miner_ticks * (
        case
          when v_player.auto_click_level between 0 and 10 then
            (array[0,1,2,4,7,12,20,32,50,80,125]::bigint[])[v_player.auto_click_level + 1]
          else 0
        end
      );

      update public.players
         set energy = least(max_energy, energy + v_energy_ticks),
             last_energy_at = case
               when energy + v_energy_ticks >= max_energy then v_now
               else last_energy_at + make_interval(secs => v_energy_ticks * 5)
             end,
             points = points + v_miner_gain,
             last_auto_miner_at = case
               when v_now - last_auto_miner_at > interval '24 hours' then v_now
               else last_auto_miner_at + make_interval(secs => v_miner_ticks * 5)
             end,
             updated_at = v_now
       where telegram_id = p_telegram_id
       returning * into v_player;

      if v_miner_gain > 0 then
        v_delta := v_miner_gain;
        v_reason := 'auto_miner';
        insert into public.moonix_game_point_transactions
          (telegram_id, delta, reason, operation_id)
        values (p_telegram_id, v_delta, v_reason, p_operation_id);
      end if;

    when 'tap' then
      -- Limit tap requests to at most 10 per second per player.
      select max(created_at) into v_last_tap_at
        from public.moonix_game_point_transactions
       where telegram_id = p_telegram_id and reason = 'tap';
      if v_last_tap_at is not null
         and v_last_tap_at > now() - interval '100 milliseconds' then
        raise exception 'Tap rate limit exceeded';
      end if;
      if v_player.energy < 1 then raise exception 'Insufficient energy'; end if;
      v_delta := v_tap_values[v_player.tap_level];
      v_reason := 'tap';
      update public.players
         set points = points + v_delta, energy = energy - 1, updated_at = now()
       where telegram_id = p_telegram_id
       returning * into v_player;

    when 'tap_upgrade' then
      if v_player.tap_level >= array_length(v_tap_costs,1) then raise exception 'Tap level is max'; end if;
      v_cost := v_tap_costs[v_player.tap_level + 1];
      if v_player.points < v_cost then raise exception 'Insufficient points'; end if;
      v_delta := -v_cost; v_reason := 'tap_upgrade';
      update public.players set points = points - v_cost, tap_level = tap_level + 1, updated_at = now()
       where telegram_id = p_telegram_id returning * into v_player;

    when 'energy_upgrade' then
      if v_player.energy_level >= array_length(v_energy_costs,1) then raise exception 'Energy level is max'; end if;
      v_cost := v_energy_costs[v_player.energy_level + 1];
      if v_player.points < v_cost then raise exception 'Insufficient points'; end if;
      v_delta := -v_cost; v_reason := 'energy_upgrade';
      update public.players set points = points - v_cost, energy_level = energy_level + 1,
        max_energy = max_energy + 250, energy = least(energy + 250, max_energy + 250), updated_at = now()
       where telegram_id = p_telegram_id returning * into v_player;

    when 'auto_miner_upgrade' then
      if v_player.auto_click_level >= array_length(v_auto_costs,1) then raise exception 'Auto Miner level is max'; end if;
      v_cost := v_auto_costs[v_player.auto_click_level + 1];
      if v_player.points < v_cost then raise exception 'Insufficient points'; end if;
      v_delta := -v_cost; v_reason := 'auto_miner_upgrade';
      update public.players set points = points - v_cost, auto_click_level = auto_click_level + 1, updated_at = now()
       where telegram_id = p_telegram_id returning * into v_player;

    when 'evolution' then
      if v_player.evolution >= array_length(v_evolution_costs,1) then raise exception 'Evolution is max'; end if;
      v_cost := v_evolution_costs[v_player.evolution + 1];
      if v_player.points < v_cost then raise exception 'Insufficient points'; end if;
      v_delta := -v_cost; v_reason := 'evolution';
      update public.players set points = points - v_cost, evolution = evolution + 1, updated_at = now()
       where telegram_id = p_telegram_id returning * into v_player;
  end case;

  if p_action <> 'sync' then
    insert into public.moonix_game_point_transactions (telegram_id, delta, reason, operation_id)
    values (p_telegram_id, v_delta, v_reason, p_operation_id);
  end if;

  return query select true, v_player.points, v_player.energy, v_player.max_energy,
    v_player.tap_level, v_player.energy_level, v_player.auto_click_level, v_player.evolution;
end;
$$;

revoke all on function public.process_moonix_game_action(text, text, text)
  from public, anon, authenticated;
grant execute on function public.process_moonix_game_action(text, text, text)
  to service_role;
