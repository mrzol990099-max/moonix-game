create table if not exists public.moonix_star_payments (
  telegram_payment_charge_id text primary key,
  provider_payment_charge_id text not null default '',
  telegram_id text not null,
  product_id text not null check (
    product_id in (
      'crown_1',
      'crown_2',
      'crown_3',
      'ad_pass',
      'energy_boost'
    )
  ),
  stars integer not null check (stars > 0),
  paid_at timestamptz not null default now()
);

create table if not exists public.moonix_entitlements (
  telegram_id text primary key,
  crown_level integer not null default 0
    check (crown_level between 0 and 3),
  crown_expires_at timestamptz,
  ad_pass_expires_at timestamptz,
  energy_boost_expires_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.moonix_star_payments enable row level security;
alter table public.moonix_entitlements enable row level security;

create or replace function public.process_moonix_star_payment(
  p_telegram_id text,
  p_product_id text,
  p_stars integer,
  p_telegram_payment_charge_id text,
  p_provider_payment_charge_id text default ''
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_days integer;
  v_crown_level integer;
  v_inserted integer;
begin
  if p_telegram_id is null
     or p_telegram_id !~ '^[0-9]{1,20}$' then
    raise exception 'Invalid Telegram user id';
  end if;

  select days, crown_level
  into v_days, v_crown_level
  from (
    values
      ('crown_1', 7, 1),
      ('crown_2', 30, 2),
      ('crown_3', 30, 3),
      ('ad_pass', 30, 0),
      ('energy_boost', 7, 0)
  ) as catalog(product_id, days, crown_level)
  where catalog.product_id = p_product_id;

  if v_days is null then
    raise exception 'Unknown product';
  end if;

  insert into public.moonix_star_payments (
    telegram_payment_charge_id,
    provider_payment_charge_id,
    telegram_id,
    product_id,
    stars
  )
  values (
    p_telegram_payment_charge_id,
    coalesce(p_provider_payment_charge_id, ''),
    p_telegram_id,
    p_product_id,
    p_stars
  )
  on conflict (telegram_payment_charge_id) do nothing;

  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    return false;
  end if;

  insert into public.moonix_entitlements (telegram_id)
  values (p_telegram_id)
  on conflict (telegram_id) do nothing;

  if p_product_id in ('crown_1', 'crown_2', 'crown_3') then
    update public.moonix_entitlements
    set
      crown_level = case
        when crown_expires_at is null
             or crown_expires_at <= now()
          then v_crown_level
        else greatest(crown_level, v_crown_level)
      end,
      crown_expires_at =
        greatest(coalesce(crown_expires_at, now()), now())
        + make_interval(days => v_days),
      updated_at = now()
    where telegram_id = p_telegram_id;

  elsif p_product_id = 'ad_pass' then
    update public.moonix_entitlements
    set
      ad_pass_expires_at =
        greatest(coalesce(ad_pass_expires_at, now()), now())
        + make_interval(days => v_days),
      updated_at = now()
    where telegram_id = p_telegram_id;

  elsif p_product_id = 'energy_boost' then
    update public.moonix_entitlements
    set
      energy_boost_expires_at =
        greatest(coalesce(energy_boost_expires_at, now()), now())
        + make_interval(days => v_days),
      updated_at = now()
    where telegram_id = p_telegram_id;
  end if;

  return true;
end;
$$;

revoke all on function public.process_moonix_star_payment(
  text,
  text,
  integer,
  text,
  text
) from public, anon, authenticated;

grant execute on function public.process_moonix_star_payment(
  text,
  text,
  integer,
  text,
  text
) to service_role;
