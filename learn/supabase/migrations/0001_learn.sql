-- mystory-learn: the learner-side tables.
--
-- Runs against the SAME Supabase project as mystory. It creates nothing that
-- mystory owns: books, pages, media and auth stay exactly as they are, and
-- this migration only reads them through foreign keys.
--
-- Ids are text to match mystory's convention (auth.uid()::text).

create table if not exists public.learners (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  nikud_level text not null default 'full' check (nikud_level in ('full', 'partial', 'none')),
  help_language text not null default 'en' check (help_language in ('en', 'ar')),
  created_at timestamptz not null default now()
);

-- One row per lemma the learner has met. Hot table: keep it narrow.
create table if not exists public.learner_words (
  learner_id text not null references public.learners (id) on delete cascade,
  lemma text not null check (char_length(lemma) between 1 and 40),
  strength smallint not null default 0 check (strength between 0 and 9),
  due_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  primary key (learner_id, lemma)
);
create index if not exists learner_words_due_idx on public.learner_words (learner_id, due_at);

-- What the learner has read, so a book is not recommended twice.
create table if not exists public.learner_books (
  learner_id text not null references public.learners (id) on delete cascade,
  book_id text not null references public.books (id) on delete cascade,
  finished_at timestamptz,
  started_at timestamptz not null default now(),
  primary key (learner_id, book_id)
);

alter table public.learners enable row level security;
alter table public.learner_words enable row level security;
alter table public.learner_books enable row level security;

-- The server talks to the database with the service-role key and enforces
-- access in application code, as mystory does. These policies only guard
-- against direct use of the public anon key.
-- (select auth.uid()) rather than a bare call: Postgres evaluates the
-- subquery once per statement instead of once per row, as mystory does.
create policy learners_self on public.learners
  for select using (id = (select auth.uid())::text);
create policy learner_words_self on public.learner_words
  for select using (learner_id = (select auth.uid())::text);
create policy learner_books_self on public.learner_books
  for select using (learner_id = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Privileges
--
-- RLS alone is not the gate: without explicit grants these tables inherit
-- whatever default privileges the project happens to carry. mystory does not
-- rely on that and neither does this. The server writes with the service-role
-- key; the anon and authenticated roles get read access only, and the policies
-- above narrow that to the learner's own rows.
-- ---------------------------------------------------------------------------

grant all on public.learners, public.learner_words, public.learner_books to service_role;
revoke all on public.learners, public.learner_words, public.learner_books from anon, authenticated;
grant select on public.learners, public.learner_words, public.learner_books to anon, authenticated;
