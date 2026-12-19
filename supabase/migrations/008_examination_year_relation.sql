do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'examinations_academic_year_id_fkey'
      and conrelid = 'public.examinations'::regclass
  ) then
    alter table public.examinations
      add constraint examinations_academic_year_id_fkey
      foreign key (academic_year_id)
      references public.academic_years(id)
      on delete restrict;
  end if;
end;
$$;

notify pgrst, 'reload schema';
