-- NCERT textbook passages that Cogni-Flow can quote from.
-- Only text is stored, not the PDFs: scripts/ingest-ncert.mjs reads the PDFs on your own machine,
-- splits each chapter into ~1,200-character passages and inserts them with the service-role key.
-- Signed-in users can read passages (through search_ncert()); nobody can write them from the app.

create table if not exists public.ncert_passages (
  id bigint generated always as identity primary key,
  class_level smallint not null check (class_level between 1 and 12),
  subject text not null check (char_length(subject) between 1 and 80),
  chapter_number smallint,
  chapter_title text not null check (char_length(chapter_title) between 1 and 200),
  source_file text not null,
  page_start integer,
  chunk_index integer not null,
  content text not null check (char_length(content) between 1 and 4000),
  search tsvector generated always as (
    setweight(to_tsvector('english', chapter_title), 'A') || setweight(to_tsvector('english', content), 'B')
  ) stored,
  created_at timestamptz not null default now(),
  unique (source_file, chunk_index)
);

create index if not exists ncert_passages_search_idx on public.ncert_passages using gin (search);
create index if not exists ncert_passages_book_idx on public.ncert_passages (class_level, subject);

alter table public.ncert_passages enable row level security;

drop policy if exists "Signed-in users can read NCERT passages" on public.ncert_passages;
create policy "Signed-in users can read NCERT passages"
  on public.ncert_passages for select
  to authenticated
  using (true);

revoke all on public.ncert_passages from anon;
revoke insert, update, delete on public.ncert_passages from authenticated;
grant select on public.ncert_passages to authenticated;

-- Finds the passages that best match a student's question. Any word of the question can match
-- (plainto_tsquery joins words with AND, which would miss most passages for a full sentence),
-- and passages from the student's own class rank a little higher.
create or replace function public.search_ncert(query text, student_class integer default null, max_results integer default 2)
returns table (
  class_level smallint,
  subject text,
  chapter_number smallint,
  chapter_title text,
  page_start integer,
  content text,
  rank real
)
language sql
stable
security invoker
set search_path = public
as $$
  with question as (
    select nullif(replace(plainto_tsquery('english', left(coalesce(query, ''), 500))::text, ' & ', ' | '), '')::tsquery as terms
  )
  select
    passage.class_level,
    passage.subject,
    passage.chapter_number,
    passage.chapter_title,
    passage.page_start,
    passage.content,
    (ts_rank_cd(passage.search, question.terms, 1) * case when passage.class_level = student_class then 1.5 else 1 end)::real as rank
  from public.ncert_passages passage, question
  where question.terms is not null and passage.search @@ question.terms
  order by rank desc
  limit least(greatest(coalesce(max_results, 2), 1), 5);
$$;

revoke all on function public.search_ncert(text, integer, integer) from public, anon;
grant execute on function public.search_ncert(text, integer, integer) to authenticated;
