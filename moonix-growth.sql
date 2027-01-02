-- Run in the Supabase SQL Editor. All writes go through the server.
create table if not exists public.moonix_growth_users (
  telegram_id text primary key,
  referrer_id text,
  first_seen timestamptz not null default now(),
  last_tick timestamptz,
  active_ticks integer not null default 0,
  qualified_at timestamptz,
  week_start date,
  week_taps integer not null default 0
);
create table if not exists public.moonix_growth_sessions (
  session_id uuid primary key,
  telegram_id text not null references public.moonix_growth_users(telegram_id),
  started_at timestamptz not null default now()
);
create table if not exists public.moonix_growth_days (
  telegram_id text not null references public.moonix_growth_users(telegram_id),
  day date not null,
  primary key (telegram_id, day)
);
create table if not exists public.moonix_growth_rewards (
  telegram_id text not null references public.moonix_growth_users(telegram_id),
  reward_key text not null,
  amount integer not null check (amount > 0),
  request_id uuid,
  acknowledged_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (telegram_id, reward_key)
);
create table if not exists public.moonix_sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '',
  url text not null,
  image_url text,
  slots text[] not null default array['home','earn'],
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.moonix_growth_events (
  session_id uuid not null references public.moonix_growth_sessions(session_id),
  kind text not null check (kind in ('ad_view','sponsor_view','sponsor_click')),
  subject text not null,
  created_at timestamptz not null default now(),
  primary key (session_id, kind, subject)
);
create index if not exists moonix_growth_days_day on public.moonix_growth_days(day);
create index if not exists moonix_growth_sessions_started on public.moonix_growth_sessions(started_at);
create index if not exists moonix_growth_events_created on public.moonix_growth_events(created_at);
create index if not exists moonix_growth_referrer on public.moonix_growth_users(referrer_id);

alter table public.moonix_growth_users enable row level security;
alter table public.moonix_growth_sessions enable row level security;
alter table public.moonix_growth_days enable row level security;
alter table public.moonix_growth_rewards enable row level security;
alter table public.moonix_growth_events enable row level security;
alter table public.moonix_sponsors enable row level security;
revoke all on public.moonix_growth_users, public.moonix_growth_sessions, public.moonix_growth_days, public.moonix_growth_rewards, public.moonix_growth_events, public.moonix_sponsors from anon, authenticated;
grant all on public.moonix_growth_users, public.moonix_growth_sessions, public.moonix_growth_days, public.moonix_growth_rewards, public.moonix_growth_events, public.moonix_sponsors to service_role;

create or replace function public.moonix_growth_tick(p_id text, p_session uuid, p_ref text, p_taps integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.moonix_growth_users%rowtype;
  w date := date_trunc('week', now() at time zone 'UTC')::date;
  accepted boolean := false;
  ref text := null;
begin
  if p_id !~ '^[0-9]{1,20}$' then raise exception 'invalid id'; end if;
  if p_ref ~ '^[0-9]{1,20}$' and p_ref <> p_id
    and not exists(select 1 from public.players where telegram_id::text = p_id)
    and (exists(select 1 from public.moonix_growth_users where telegram_id = p_ref)
      or exists(select 1 from public.players where telegram_id::text = p_ref)) then ref := p_ref;
  end if;
  insert into public.moonix_growth_users(telegram_id, referrer_id) values (p_id, ref) on conflict do nothing;
  select * into u from public.moonix_growth_users where telegram_id = p_id for update;
  insert into public.moonix_growth_sessions(session_id, telegram_id) values (p_session, p_id) on conflict do nothing;
  if not exists(select 1 from public.moonix_growth_sessions where session_id = p_session and telegram_id = p_id) then raise exception 'invalid session'; end if;
  if u.last_tick is null or u.last_tick <= now() - interval '50 seconds' then
    accepted := true;
    update public.moonix_growth_users set last_tick = now(), active_ticks = active_ticks + 1,
      week_taps = least(1000000, (case when week_start = w then week_taps else 0 end) + greatest(0, least(coalesce(p_taps,0),240))),
      week_start = w where telegram_id = p_id returning * into u;
    insert into public.moonix_growth_days(telegram_id, day) values (p_id, (now() at time zone 'UTC')::date) on conflict do nothing;
    if u.referrer_id is not null and u.qualified_at is null and u.active_ticks >= 3 then
      update public.moonix_growth_users set qualified_at = now() where telegram_id = p_id;
      insert into public.moonix_growth_users(telegram_id) values (u.referrer_id) on conflict do nothing;
      insert into public.moonix_growth_rewards(telegram_id, reward_key, amount) values
        (p_id, 'invite:welcome', 500), (u.referrer_id, 'invite:' || p_id, 500) on conflict do nothing;
    end if;
  end if;
  return jsonb_build_object('accepted', accepted, 'week', w, 'taps', case when u.week_start = w then u.week_taps else 0 end,
    'theme', mod(mod(((w - date '2026-01-05') / 7),4)+4,4),
    'invites', (select count(*) from public.moonix_growth_users where referrer_id = p_id and qualified_at is not null),
    'seasonClaims', coalesce((select jsonb_agg(reward_key) from public.moonix_growth_rewards where telegram_id = p_id
      and reward_key like 'season:' || w::text || ':%'), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('key', reward_key, 'amount', amount) order by created_at)
      from public.moonix_growth_rewards where telegram_id = p_id and acknowledged_at is null), '[]'::jsonb));
end $$;

create or replace function public.moonix_growth_claim(p_id text, p_key text, p_request uuid)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  w date := date_trunc('week', now() at time zone 'UTC')::date;
  goal integer;
  amount_out integer;
  taps integer;
  r public.moonix_growth_rewards%rowtype;
begin
  if p_key like 'season:%' then
    select week_taps into taps from public.moonix_growth_users where telegram_id = p_id and week_start = w;
    goal := case p_key when 'season:' || w::text || ':100' then 100 when 'season:' || w::text || ':500' then 500 when 'season:' || w::text || ':1500' then 1500 else 0 end;
    if goal > 0 and coalesce(taps,0) >= goal then
      amount_out := case goal when 100 then 50 when 500 then 150 else 400 end;
      insert into public.moonix_growth_rewards(telegram_id, reward_key, amount) values (p_id,p_key,amount_out) on conflict do nothing;
    end if;
  end if;
  select * into r from public.moonix_growth_rewards where telegram_id = p_id and reward_key = p_key for update;
  if not found or r.acknowledged_at is not null then return 0; end if;
  if r.request_id is not null and r.request_id <> p_request then return 0; end if;
  update public.moonix_growth_rewards set request_id = p_request where telegram_id = p_id and reward_key = p_key;
  return r.amount;
end $$;

create or replace function public.moonix_growth_ack(p_id text, p_key text, p_request uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.moonix_growth_rewards set acknowledged_at = coalesce(acknowledged_at, now())
    where telegram_id = p_id and reward_key = p_key and request_id = p_request;
  return found;
end $$;

create or replace function public.moonix_growth_event(p_id text, p_session uuid, p_kind text, p_subject text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists(select 1 from public.moonix_growth_sessions where session_id = p_session and telegram_id = p_id) then return false; end if;
  if p_kind = 'ad_view' then
    if p_subject !~ '^[0-9a-f-]{36}$' then return false; end if;
  elsif p_kind in ('sponsor_view','sponsor_click') then
    if not exists(select 1 from public.moonix_sponsors where id::text = split_part(p_subject, ':', 1) and active
      and starts_at <= now() and (ends_at is null or ends_at > now()))
      or split_part(p_subject, ':', 2) not in ('home','earn') then return false; end if;
  else return false;
  end if;
  insert into public.moonix_growth_events(session_id,kind,subject) values (p_session,p_kind,p_subject) on conflict do nothing;
  return true;
end $$;

create or replace function public.moonix_growth_overview()
returns jsonb language sql security definer set search_path = public, pg_temp as $$
  with days as (select (now() at time zone 'UTC')::date - n as day from generate_series(0,6) n),
  daily as (select d.day, count(g.telegram_id) as users from days d left join public.moonix_growth_days g on g.day = d.day group by d.day),
  cohort as (select telegram_id, (first_seen at time zone 'UTC')::date as day from public.moonix_growth_users
    where (first_seen at time zone 'UTC')::date between (now() at time zone 'UTC')::date - 7 and (now() at time zone 'UTC')::date - 1)
  select jsonb_build_object('daily', (select jsonb_agg(jsonb_build_object('day',day,'users',users) order by day) from daily),
    'totalUsers',(select count(*) from public.moonix_growth_users),
    'sessions7d',(select count(*) from public.moonix_growth_sessions where started_at >= now() - interval '7 days'),
    'adViews7d',(select count(*) from public.moonix_growth_events where kind = 'ad_view' and created_at >= now() - interval '7 days'),
    'sponsorViews7d',(select count(*) from public.moonix_growth_events where kind = 'sponsor_view' and created_at >= now() - interval '7 days'),
    'sponsorClicks7d',(select count(*) from public.moonix_growth_events where kind = 'sponsor_click' and created_at >= now() - interval '7 days'),
    'qualified7d',(select count(*) from public.moonix_growth_users where qualified_at >= now() - interval '7 days'),
    'retentionEligible',(select count(*) from cohort),
    'retentionReturned',(select count(*) from cohort c where exists(select 1 from public.moonix_growth_days d where d.telegram_id = c.telegram_id and d.day = c.day + 1)));
$$;

revoke all on function public.moonix_growth_tick(text,uuid,text,integer), public.moonix_growth_claim(text,text,uuid), public.moonix_growth_ack(text,text,uuid), public.moonix_growth_event(text,uuid,text,text), public.moonix_growth_overview() from public, anon, authenticated;
grant execute on function public.moonix_growth_tick(text,uuid,text,integer), public.moonix_growth_claim(text,text,uuid), public.moonix_growth_ack(text,text,uuid), public.moonix_growth_event(text,uuid,text,text), public.moonix_growth_overview() to service_role;
notify pgrst, 'reload schema';
