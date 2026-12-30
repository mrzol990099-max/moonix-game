create table if not exists public.moonix_weekly_scores (
  week_start date not null,
  telegram_id text not null,
  score bigint not null default 0,
  primary key (week_start, telegram_id)
);
alter table public.moonix_weekly_scores enable row level security;
revoke all on public.moonix_weekly_scores from anon, authenticated;
grant select, insert, update on public.moonix_weekly_scores to service_role;

create or replace function public.track_moonix_weekly() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  gain bigint;
  monday date := date_trunc('week', now() at time zone 'UTC')::date;
begin
  if tg_op = 'INSERT' then gain := 0;
  else gain := greatest(0, coalesce(new.points, 0)::bigint - coalesce(old.points, 0)::bigint);
  end if;
  if gain > 0 then
    insert into public.moonix_weekly_scores(week_start, telegram_id, score)
      values (monday, new.telegram_id::text, gain)
      on conflict (week_start, telegram_id) do update
      set score = moonix_weekly_scores.score + excluded.score;
  end if;
  return new;
end;
$$;
revoke all on function public.track_moonix_weekly() from public, anon, authenticated;
drop trigger if exists moonix_weekly_tracking on public.players;
create trigger moonix_weekly_tracking after insert or update of points on public.players
for each row execute function public.track_moonix_weekly();

create or replace function public.get_moonix_weekly()
returns table(name text, score bigint) language sql security definer set search_path = public as $$
  select coalesce(p.username, 'Player'), w.score
  from public.moonix_weekly_scores w
  left join public.players p on p.telegram_id::text = w.telegram_id
  where w.week_start = date_trunc('week', now() at time zone 'UTC')::date
  order by w.score desc limit 50
$$;
revoke all on function public.get_moonix_weekly() from public, anon, authenticated;
grant execute on function public.get_moonix_weekly() to service_role;
