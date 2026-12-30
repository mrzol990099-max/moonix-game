create table if not exists public.moonix_bot_preferences (
  telegram_id text primary key,
  language text not null default 'en' check (language in ('en', 'ru'))
);
alter table public.moonix_bot_preferences enable row level security;
revoke all on public.moonix_bot_preferences from anon, authenticated;
grant select, insert, update on public.moonix_bot_preferences to service_role;
