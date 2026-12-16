-- MOONIX bot reward ledger
-- Apply after reviewing the migration. This file is intentionally separate
-- from moonix_stars.sql and does not modify Telegram Stars or entitlements.

create table if not exists public.moonix_point_transactions (
  id bigint generated always as identity primary key,
  telegram_id text not null
    references public.players (telegram_id) on delete cascade,
  amount bigint not null check (amount > 0),
  reason text not null check (
    reason in (
      'daily_reward',
      'referral_reward',
      'referral_bonus_3',
      'referral_bonus_5'
    )
  ),
  reference_id text not null,
  created_at timestamptz not null default now(),
  constraint moonix_point_transactions_idempotency
    unique (telegram_id, reason, reference_id)
);

create index if not exists moonix_point_transactions_created_at_idx
  on public.moonix_point_transactions (created_at desc);

alter table public.moonix_point_transactions enable row level security;

create or replace function public.apply_moonix_bot_reward(
  p_telegram_id text,
  p_amount bigint,
  p_reason text,
  p_reference_id text
) returns table (
  applied boolean,
  new_points bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted integer;
  v_points bigint;
begin
  if p_telegram_id is null
     or p_telegram_id !~ '^[0-9]{1,20}$' then
    raise exception 'Invalid Telegram user id';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Reward amount must be positive';
  end if;

  if p_reason not in (
    'daily_reward',
    'referral_reward',
    'referral_bonus_3',
    'referral_bonus_5'
  ) then
    raise exception 'Unsupported reward reason';
  end if;

  if p_reference_id is null or length(trim(p_reference_id)) = 0 then
    raise exception 'Reward reference is required';
  end if;

  insert into public.moonix_point_transactions (
    telegram_id,
    amount,
    reason,
    reference_id
  )
  values (
    p_telegram_id,
    p_amount,
    p_reason,
    p_reference_id
  )
  on conflict (telegram_id, reason, reference_id) do nothing;

  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    select points
      into v_points
      from public.players
     where telegram_id = p_telegram_id;

    if not found then
      raise exception 'Player does not exist';
    end if;

    return query select false, v_points;
    return;
  end if;

  update public.players
     set points = points + p_amount,
         updated_at = now()
   where telegram_id = p_telegram_id
   returning points into v_points;

  if not found then
    raise exception 'Player does not exist';
  end if;

  return query select true, v_points;
end;
$$;

revoke all on function public.apply_moonix_bot_reward(text, bigint, text, text)
  from public, anon, authenticated;

grant execute on function public.apply_moonix_bot_reward(text, bigint, text, text)
  to service_role;

-- Separate idempotent ledger for game-side balance mutations.
-- The API must authenticate Telegram initData and validate each operation
-- before calling this function with the service-role key.
create table if not exists public.moonix_game_point_transactions (
  id bigint generated always as identity primary key,
  telegram_id text not null
    references public.players (telegram_id) on delete cascade,
  delta bigint not null check (delta <> 0),
  reason text not null check (
    reason in (
      'tap',
      'auto_miner',
      'tap_upgrade',
      'energy_upgrade',
      'auto_miner_upgrade',
      'evolution'
    )
  ),
  operation_id text not null,
  created_at timestamptz not null default now(),
  constraint moonix_game_point_transactions_idempotency
    unique (telegram_id, operation_id)
);

create index if not exists moonix_game_point_transactions_created_at_idx
  on public.moonix_game_point_transactions (created_at desc);

alter table public.moonix_game_point_transactions enable row level security;

create or replace function public.apply_moonix_game_point_delta(
  p_telegram_id text,
  p_delta bigint,
  p_reason text,
  p_operation_id text
) returns table (
  applied boolean,
  new_points bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted integer;
  v_points bigint;
begin
  if p_telegram_id is null
     or p_telegram_id !~ '^[0-9]{1,20}$' then
    raise exception 'Invalid Telegram user id';
  end if;

  if p_delta is null or p_delta = 0 then
    raise exception 'Point delta must not be zero';
  end if;

  if p_reason not in (
    'tap',
    'auto_miner',
    'tap_upgrade',
    'energy_upgrade',
    'auto_miner_upgrade',
    'evolution'
  ) then
    raise exception 'Unsupported game operation';
  end if;

  if p_operation_id is null
     or length(trim(p_operation_id)) = 0
     or length(p_operation_id) > 100 then
    raise exception 'Invalid operation id';
  end if;

  insert into public.moonix_game_point_transactions (
    telegram_id,
    delta,
    reason,
    operation_id
  )
  values (
    p_telegram_id,
    p_delta,
    p_reason,
    p_operation_id
  )
  on conflict (telegram_id, operation_id) do nothing;

  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    select points
      into v_points
      from public.players
     where telegram_id = p_telegram_id;

    if not found then
      raise exception 'Player does not exist';
    end if;

    return query select false, v_points;
    return;
  end if;

  update public.players
     set points = points + p_delta,
         updated_at = now()
   where telegram_id = p_telegram_id
     and points + p_delta >= 0
   returning points into v_points;

  if not found then
    raise exception 'Player does not exist or insufficient points';
  end if;

  return query select true, v_points;
end;
$$;

revoke all on function public.apply_moonix_game_point_delta(
  text, bigint, text, text
) from public, anon, authenticated;

grant execute on function public.apply_moonix_game_point_delta(
  text, bigint, text, text
) to service_role;
