create table if not exists public.moonix_coin_equipment (
  telegram_id text primary key,
  equipped_coin text not null default 'classic' check (equipped_coin in ('classic','aurora','nebula'))
);
alter table public.moonix_coin_equipment enable row level security;
revoke all on public.moonix_coin_equipment from anon, authenticated;
grant all on public.moonix_coin_equipment to service_role;
notify pgrst, 'reload schema';
