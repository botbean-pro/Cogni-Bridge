-- How many photos each person had an AI read today. /api/graphology and /api/spelling call claim_ai_photo() before
-- every AI call, with the signed-in user's own token, so one person can't use up the AI credit.
create table public.ai_photo_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  usage_date date not null default current_date,
  kind text not null check (kind in ('graphology', 'spelling')),
  photos integer not null default 1,
  primary key (user_id, usage_date, kind)
);

alter table public.ai_photo_usage enable row level security;
revoke all on public.ai_photo_usage from public, anon, authenticated;

-- Counts one more photo and returns true, or returns false once the day's limit is reached. It only ever adds, so a
-- student calling it directly just uses up their own photos.
create function public.claim_ai_photo(p_kind text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in';
  end if;

  insert into public.ai_photo_usage (user_id, kind)
  values ((select auth.uid()), p_kind)
  on conflict (user_id, usage_date, kind)
  do update set photos = public.ai_photo_usage.photos + 1
  where public.ai_photo_usage.photos < p_limit;
  return found;
end;
$$;

revoke all on function public.claim_ai_photo(text, integer) from public, anon;
grant execute on function public.claim_ai_photo(text, integer) to authenticated;
