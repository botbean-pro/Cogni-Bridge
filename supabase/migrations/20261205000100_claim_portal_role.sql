-- Lets one Google account sign in on either the Student tab or the Parent tab.
-- Google OAuth can't carry account_type metadata, so the profile trigger always makes a
-- student; the tab the person picked decides the side. This moves a profile between
-- 'student' and 'parent' only while the account holds no data belonging to the role it
-- leaves, so nothing is ever stranded behind the wrong portal.
-- Mentors are never converted and no other role is reachable.
create or replace function public.claim_portal_role(target_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  held_role text;
begin
  if caller is null then
    raise exception 'Not signed in';
  end if;
  if target_role not in ('student', 'parent') then
    raise exception 'Unsupported role';
  end if;

  select role::text into held_role from public.profiles where id = caller;
  if held_role is null then
    raise exception 'No profile for this account';
  end if;
  if held_role = target_role then
    return;
  end if;
  if held_role not in ('student', 'parent') then
    raise exception 'This account cannot be switched';
  end if;

  if held_role = 'student' then
    -- Leaving the student side: refuse while the account carries student work, or while
    -- a parent is watching it.
    if exists (select 1 from public.sensory_checkins where student_id = caller)
      or exists (select 1 from public.session_registrations where student_id = caller)
      or exists (select 1 from public.mentor_student_assignments where student_id = caller)
      or exists (select 1 from public.parent_student_links where student_id = caller) then
      raise exception 'This account cannot be switched to a parent account';
    end if;
  else
    -- Leaving the parent side: refuse while the account is linked to a child or has
    -- written to a mentor.
    if exists (select 1 from public.parent_student_links where parent_id = caller)
      or exists (select 1 from public.parent_teacher_messages where parent_id = caller) then
      raise exception 'This account cannot be switched to a student account';
    end if;
  end if;

  update public.profiles
  set role = target_role::public.cognibridge_role
  where id = caller;
end;
$$;

revoke all on function public.claim_portal_role(text) from public, anon;
grant execute on function public.claim_portal_role(text) to authenticated;

-- The parent-only entry point stays, so a browser still running an older bundle works.
create or replace function public.claim_parent_role()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.claim_portal_role('parent');
end;
$$;

revoke all on function public.claim_parent_role() from public, anon;
grant execute on function public.claim_parent_role() to authenticated;
