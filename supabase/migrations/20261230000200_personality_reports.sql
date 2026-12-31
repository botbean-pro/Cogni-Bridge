-- Personality test results (/personality) for the student's mentors. The student's browser sends the report when they
-- finish: one row per student, replaced when they do the test again and removed when they delete it. Only that student
-- and the mentors they are under can read it.
--
-- While a student has no mentor, nobody else can read their report. Every mentor is told that this student has
-- finished and has no mentor (personality_notices), and the report opens to whoever adds the student.
--
-- A student can be under up to 7 mentors. Safe to run more than once.

create table if not exists public.personality_reports (
  student_id uuid primary key references public.profiles (id) on delete cascade,
  report jsonb not null check (jsonb_typeof(report) = 'object' and octet_length(report::text) <= 60000),
  finished_at timestamptz not null default now()
);

alter table public.personality_reports enable row level security;

drop policy if exists "Students and their mentors can read a personality report" on public.personality_reports;
create policy "Students and their mentors can read a personality report"
on public.personality_reports for select to authenticated
using (
  student_id = (select auth.uid())
  or exists (
    select 1
    from public.mentor_student_assignments assignment
    join public.profiles mentor on mentor.id = assignment.mentor_id and mentor.role = 'mentor'
    where assignment.mentor_id = (select auth.uid()) and assignment.student_id = personality_reports.student_id
  )
);

drop policy if exists "Students can delete their own personality report" on public.personality_reports;
create policy "Students can delete their own personality report"
on public.personality_reports for delete to authenticated
using (student_id = (select auth.uid()));

revoke all on public.personality_reports from public, anon, authenticated;
grant select, delete on public.personality_reports to authenticated;

-- Sends the caller's report, or replaces the one they sent before.
create or replace function public.send_personality_report(p_report jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'student') then
    raise exception 'Only students can send a personality report';
  end if;

  insert into public.personality_reports (student_id, report)
  values ((select auth.uid()), p_report)
  on conflict (student_id) do update set report = excluded.report, finished_at = now();
end;
$$;

-- What a mentor is told about: their own students who have finished, and finished students who have no mentor at all.
-- Names and dates only, never the report.
create or replace function public.personality_notices()
returns table (student_id uuid, display_name text, finished_at timestamptz, is_mine boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'mentor') then
    raise exception 'Only mentors can see these notices';
  end if;

  return query
  select report.student_id, student.display_name, report.finished_at, mentors.has_me is not null
  from public.personality_reports report
  join public.profiles student on student.id = report.student_id and student.role = 'student'
  -- Null when the student has no mentor.
  cross join lateral (
    select bool_or(assignment.mentor_id = (select auth.uid())) as has_me
    from public.mentor_student_assignments assignment
    join public.profiles mentor on mentor.id = assignment.mentor_id and mentor.role = 'mentor'
    where assignment.student_id = report.student_id
  ) mentors
  where mentors.has_me is not false
  order by report.finished_at desc;
end;
$$;

-- As in 20261013000500_mentor_student_selection.sql, now with the limit of 7 mentors.
create or replace function public.set_my_student(p_student_id uuid, p_assigned boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'mentor') then
    raise exception 'Only mentors can choose students';
  end if;
  -- The lock makes mentors who add the same student at the same moment take turns, so the count below is right.
  perform 1 from public.profiles where id = p_student_id and role = 'student' for no key update;
  if not found then
    raise exception 'That student does not exist';
  end if;

  if p_assigned then
    if (
      select count(*)
      from public.mentor_student_assignments assignment
      join public.profiles mentor on mentor.id = assignment.mentor_id and mentor.role = 'mentor'
      where assignment.student_id = p_student_id and assignment.mentor_id <> (select auth.uid())
    ) >= 7 then
      raise exception 'This student already has 7 mentors';
    end if;
    insert into public.mentor_student_assignments (mentor_id, student_id)
    values ((select auth.uid()), p_student_id)
    on conflict do nothing;
  else
    delete from public.mentor_student_assignments
    where mentor_id = (select auth.uid()) and student_id = p_student_id;
  end if;
end;
$$;

revoke all on function public.send_personality_report(jsonb) from public, anon;
revoke all on function public.personality_notices() from public, anon;
revoke all on function public.set_my_student(uuid, boolean) from public, anon;
grant execute on function public.send_personality_report(jsonb) to authenticated;
grant execute on function public.personality_notices() to authenticated;
grant execute on function public.set_my_student(uuid, boolean) to authenticated;
