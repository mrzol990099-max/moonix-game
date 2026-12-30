create table if not exists public.moonix_daily_claims (
  telegram_id text not null,
  claim_day date not null,
  primary key (telegram_id, claim_day)
);
alter table public.moonix_daily_claims enable row level security;

create or replace function public.claim_moonix_daily(p_telegram_id text)
returns text language plpgsql security definer set search_path = public as $$
declare
  inserted_count integer;
  updated_count integer;
begin
  if p_telegram_id !~ '^[0-9]{1,20}$' then raise exception 'Invalid user'; end if;
  if not exists (select 1 from public.players where telegram_id = p_telegram_id) then
    return 'missing';
  end if;
  insert into public.moonix_daily_claims(telegram_id, claim_day)
    values (p_telegram_id, (now() at time zone 'UTC')::date)
    on conflict do nothing;
  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then return 'claimed'; end if;
  update public.players set points = coalesce(points, 0) + 100, updated_at = now()
    where telegram_id = p_telegram_id;
  get diagnostics updated_count = row_count;
  if updated_count = 0 then raise exception 'Player missing'; end if;
  return 'ok';
end;
$$;
revoke all on function public.claim_moonix_daily(text) from public, anon, authenticated;
grant execute on function public.claim_moonix_daily(text) to service_role;
