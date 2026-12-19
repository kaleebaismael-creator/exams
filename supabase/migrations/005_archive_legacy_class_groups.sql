alter table public.classes
  add column if not exists active boolean not null default true;

update public.classes
set active = false
where (senior_level = 'SENIOR 4' and name in ('4 Arts', '4 Sciences'))
   or (senior_level = 'SENIOR 5' and name in ('5 Arts', '5 Sciences'))
   or (senior_level = 'SENIOR 6' and name in ('6 Arts', '6 Sciences'));
