create table if not exists public.moonix_bundles (
  telegram_id text primary key,
  charge_id text not null unique,
  purchased_at timestamptz not null default now()
);
alter table public.moonix_bundles enable row level security;
revoke all on public.moonix_bundles from anon, authenticated;
grant all on public.moonix_bundles to service_role;

create or replace function public.process_moonix_bundle_payment(
  p_telegram_id text, p_telegram_payment_charge_id text
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_telegram_id !~ '^[0-9]+$' or coalesce(p_telegram_payment_charge_id, '') = '' then
    raise exception 'Invalid payment';
  end if;
  insert into moonix_bundles(telegram_id, charge_id)
    values (p_telegram_id, p_telegram_payment_charge_id) on conflict do nothing;
end $$;
revoke all on function public.process_moonix_bundle_payment(text,text) from public, anon, authenticated;
grant execute on function public.process_moonix_bundle_payment(text,text) to service_role;
