create or replace function public.validate_allocation_assignment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exam_id uuid;
  v_room_capacity integer;
  v_room_active boolean;
  v_student_active text;
  v_occupancy integer;
begin
  select examination_id into v_exam_id
  from public.allocations
  where id = new.allocation_id;

  if v_exam_id is null then
    raise exception 'Allocation not found';
  end if;

  select capacity, active into v_room_capacity, v_room_active
  from public.examination_rooms
  where id = new.room_id;

  if not coalesce(v_room_active, false) then
    raise exception 'Assignment room is inactive';
  end if;

  select status into v_student_active
  from public.students
  where id = new.student_id;

  if tg_op = 'INSERT' and coalesce(v_student_active, '') <> 'active' then
    raise exception 'Assignment student is inactive';
  end if;

  if not exists (
    select 1
    from public.examination_room_selections
    where examination_id = v_exam_id and room_id = new.room_id
  ) then
    raise exception 'Assignment room is not selected for the examination';
  end if;

  select count(*) into v_occupancy
  from public.allocation_assignments
  where allocation_id = new.allocation_id
    and room_id = new.room_id
    and (tg_op = 'INSERT' or id <> new.id);

  if v_occupancy >= coalesce(v_room_capacity, 0) then
    raise exception 'Room capacity would be exceeded';
  end if;

  return new;
end;
$$;

drop trigger if exists allocation_assignment_validate on public.allocation_assignments;
create trigger allocation_assignment_validate
before insert or update of allocation_id, student_id, room_id
on public.allocation_assignments
for each row execute function public.validate_allocation_assignment();

notify pgrst, 'reload schema';
