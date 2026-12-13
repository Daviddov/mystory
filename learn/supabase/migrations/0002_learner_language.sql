-- mystory-learn 0002: which language the learner reads, and which they learn.
--
-- `learners` could say how much nikud a learner wants and which parallel text
-- to show beside a story, but not what language the app should speak to them
-- in, nor what they are here to learn. Neither mattered while the product was
-- a shelf of books, because a book carries its own language. A lesson does
-- not, so a learner has to.
--
-- `help_language` stays and is NOT the same thing: it keys into a page's
-- translations, so it cannot be Hebrew, and the one documented learner is a
-- Hebrew speaker.

alter table public.learners
  add column if not exists ui_language text
    check (ui_language is null or ui_language in ('he', 'ar', 'en'));

alter table public.learners
  add column if not exists learning text
    check (learning is null or learning in ('he', 'ar', 'en'));

-- Nullable with no default on purpose. A null is an honest "never chosen", and
-- the mapping layer reads it as Hebrew; a stored default would make every row
-- claim a choice the learner has not made yet.

comment on column public.learners.ui_language is
  'Language the interface speaks to this learner in. Null until chosen.';
comment on column public.learners.learning is
  'Language this learner is learning. Null until chosen.';
