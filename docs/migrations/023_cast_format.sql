-- PageCast — Cast Format
-- Apply after 022_language_pack_content.sql. Safe to run more than once.
-- The apps work both before and after this migration.

alter table public.books
  add column if not exists cast_format text,
  add column if not exists format_version integer not null default 1,
  add column if not exists format_data jsonb;

alter table public.scenes
  add column if not exists format_data jsonb;

-- Keeps cast_format filled while Studio still writes only content_type.
-- No list of allowed formats here: the apps' format registry validates the value.
create or replace function public.set_cast_format()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.cast_format is null then
    new.cast_format := case when new.content_type = 'language_pack' then 'language' else 'novel' end;
  elsif tg_op = 'UPDATE' then
    if new.content_type is distinct from old.content_type
       and new.cast_format = old.cast_format
       and old.cast_format in ('novel', 'language') then
      new.cast_format := case when new.content_type = 'language_pack' then 'language' else 'novel' end;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists books_set_cast_format on public.books;
create trigger books_set_cast_format
  before insert or update on public.books
  for each row execute function public.set_cast_format();

update public.books
set cast_format = case when content_type = 'language_pack' then 'language' else 'novel' end
where cast_format is null;

alter table public.books alter column cast_format set not null;

-- To undo:
--   drop trigger if exists books_set_cast_format on public.books;
--   drop function if exists public.set_cast_format();
--   alter table public.books drop column cast_format, drop column format_version, drop column format_data;
--   alter table public.scenes drop column format_data;
