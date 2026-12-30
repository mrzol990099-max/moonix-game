create table if not exists public.moonix_pass (
  telegram_id text primary key,
  expires_at timestamptz not null,
  last_claim date
);
create table if not exists public.moonix_pass_payments (
  charge_id text primary key,
  telegram_id text not null,
  created_at timestamptz not null default now()
);
alter table public.moonix_pass enable row level security;
alter table public.moonix_pass_payments enable row level security;
revoke all on public.moonix_pass, public.moonix_pass_payments from anon, authenticated;
grant all on public.moonix_pass, public.moonix_pass_payments to service_role;

create or replace function public.process_moonix_pass_payment(p_telegram_id text, p_telegram_payment_charge_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_telegram_id !~ '^[0-9]+$' or coalesce(p_telegram_payment_charge_id, '') = '' then
    raise exception 'Invalid payment';
  end if;
  insert into moonix_pass_payments(charge_id, telegram_id)
    values (p_telegram_payment_charge_id, p_telegram_id) on conflict do nothing;
  if not found then return; end if;
  insert into moonix_pass(telegram_id, expires_at) values (p_telegram_id, now() + interval '15 days')
  on conflict (telegram_id) do update set expires_at = greatest(moonix_pass.expires_at, now()) + interval '15 days';
end $$;
revoke all on function public.process_moonix_pass_payment(text,text) from public, anon, authenticated;
grant execute on function public.process_moonix_pass_payment(text,text) to service_role;

create or replace function public.claim_moonix_pass(p_telegram_id text)
returns bigint language plpgsql security definer set search_path = public as $$
declare balance bigint;
begin
  update moonix_pass set last_claim = (now() at time zone 'UTC')::date
  where telegram_id = p_telegram_id and expires_at > now()
    and (last_claim is null or last_claim < (now() at time zone 'UTC')::date);
  if not found then return null; end if;
  update players set points = points + 100 where telegram_id = p_telegram_id returning points into balance;
  if not found then raise exception 'Player not found'; end if;
  return balance;
end $$;
revoke all on function public.claim_moonix_pass(text) from public, anon, authenticated;
grant execute on function public.claim_moonix_pass(text) to service_role;
