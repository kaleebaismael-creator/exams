create or replace function public.create_allocation_version(
  p_examination_id uuid,
  p_random_seed text,
  p_assignments jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exam public.examinations;
  v_year public.academic_years;
  v_term public.terms;
  v_version integer;
  v_allocation_id uuid;
  v_display_id text;
  v_expected integer;
  v_payload_count integer;
  v_unique_students integer;
  v_room_count integer;
  v_unallocated integer;
  v_capacity integer;
begin
  if not public.is_administrator() then
    raise exception 'Administrator access required';
  end if;
  if coalesce(length(btrim(p_random_seed)), 0) = 0 then
    raise exception 'Randomisation seed is required';
  end if;
  if p_assignments is null or jsonb_typeof(p_assignments) <> 'array' then
    raise exception 'Assignments must be a JSON array';
  end if;

  select * into v_exam
  from public.examinations
  where id = p_examination_id
  for update;
  if not found then
    raise exception 'Examination not found';
  end if;
  if v_exam.status = 'completed' then
    raise exception 'Completed examinations cannot receive allocations';
  end if;

  select * into v_year from public.academic_years where id = v_exam.academic_year_id;
  select * into v_term from public.terms where id = v_exam.term_id;

  select count(*) into v_expected
  from public.student_enrolments e
  join public.students s on s.id = e.student_id
  join public.classes c on c.id = e.class_id
  where e.status = 'active'
    and s.status = 'active'
    and c.active = true;

  select count(*), count(distinct (item ->> 'student_id')::uuid)
  into v_payload_count, v_unique_students
  from jsonb_array_elements(p_assignments) item;

  if v_payload_count <> v_expected or v_unique_students <> v_expected then
    raise exception 'Assignments do not contain every eligible student exactly once (expected %, got %, unique %)',
      v_expected, v_payload_count, v_unique_students;
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    left join public.student_enrolments e
      on e.student_id = (item ->> 'student_id')::uuid and e.status = 'active'
    left join public.students s
      on s.id = e.student_id and s.status = 'active'
    left join public.classes c
      on c.id = e.class_id and c.active = true
    where e.student_id is null or s.id is null or c.id is null
  ) then
    raise exception 'Assignments include students without an active class enrolment';
  end if;

  if exists (
    select 1
    from public.student_enrolments e
    join public.students s on s.id = e.student_id
    join public.classes c on c.id = e.class_id
    where e.status = 'active' and s.status = 'active' and c.active = true
      and not exists (
        select 1 from jsonb_array_elements(p_assignments) item
        where (item ->> 'student_id')::uuid = s.id
      )
  ) then
    raise exception 'One or more active students are not assigned';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    left join public.examination_room_selections ers
      on ers.examination_id = v_exam.id
      and ers.room_id = (item ->> 'room_id')::uuid
    left join public.examination_rooms r
      on r.id = ers.room_id and r.active = true
    where ers.room_id is null or r.id is null
  ) then
    raise exception 'Assignments include a room not selected and active for this examination';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    where coalesce((item ->> 'seat_number')::integer, 0) < 1
  ) then
    raise exception 'Seat numbers must be positive';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    group by (item ->> 'room_id')::uuid, (item ->> 'seat_number')::integer
    having count(*) > 1
  ) then
    raise exception 'Duplicate seat assignment';
  end if;

  if exists (
    select 1
    from (
      select (item ->> 'room_id')::uuid as room_id, count(*) as occupancy
      from jsonb_array_elements(p_assignments) item
      group by (item ->> 'room_id')::uuid
    ) counts
    join public.examination_rooms r on r.id = counts.room_id
    where counts.occupancy > r.capacity
  ) then
    raise exception 'Room capacity would be exceeded';
  end if;

  select count(distinct (item ->> 'room_id')::uuid)
  into v_room_count
  from jsonb_array_elements(p_assignments) item;

  select coalesce(sum(r.capacity), 0)
  into v_capacity
  from public.examination_room_selections ers
  join public.examination_rooms r on r.id = ers.room_id and r.active = true
  where ers.examination_id = v_exam.id;

  v_unallocated := greatest(v_expected - v_payload_count, 0);
  if v_unallocated > 0 then
    raise exception 'Cannot save an incomplete allocation';
  end if;

  select coalesce(max(version), 0) + 1 into v_version
  from public.allocations
  where examination_id = v_exam.id;

  v_display_id := format(
    'ALLOC-%s-T%s-%s-V%s',
    v_year.start_year,
    v_term.term_number,
    v_exam.examination_type,
    lpad(v_version::text, 2, '0')
  );

  insert into public.allocations(
    examination_id,
    academic_year_id,
    term_id,
    random_seed,
    status,
    total_students,
    allocated_students,
    unallocated_students,
    total_rooms_used,
    version,
    display_id,
    created_by,
    is_current
  )
  values (
    v_exam.id,
    v_exam.academic_year_id,
    v_exam.term_id,
    p_random_seed,
    'generated',
    v_expected,
    v_payload_count,
    0,
    v_room_count,
    v_version,
    v_display_id,
    auth.uid(),
    false
  )
  returning id into v_allocation_id;

  insert into public.allocation_assignments(
    allocation_id,
    student_id,
    room_id,
    student_snapshot,
    room_snapshot,
    seat_number
  )
  select
    v_allocation_id,
    s.id,
    r.id,
    jsonb_build_object(
      'id', s.id,
      'student_id', s.student_id,
      'first_name', s.first_name,
      'last_name', s.last_name,
      'full_name', s.full_name,
      'class_name', c.name,
      'senior_level', c.senior_level
    ),
    jsonb_build_object('id', r.id, 'name', r.name, 'capacity', r.capacity),
    (item ->> 'seat_number')::integer
  from jsonb_array_elements(p_assignments) item
  join public.students s on s.id = (item ->> 'student_id')::uuid
  join public.student_enrolments e
    on e.student_id = s.id and e.status = 'active'
  join public.classes c on c.id = e.class_id
  join public.examination_rooms r on r.id = (item ->> 'room_id')::uuid;

  update public.examinations
  set status = 'allocated', updated_at = now()
  where id = v_exam.id;

  insert into public.audit_logs(actor_id, entity_type, entity_id, action, details)
  values (
    auth.uid(),
    'allocation',
    v_allocation_id,
    'generate',
    jsonb_build_object(
      'examination_id', v_exam.id,
      'version', v_version,
      'display_id', v_display_id,
      'student_count', v_expected,
      'room_count', v_room_count,
      'capacity', v_capacity,
      'seed', p_random_seed
    )
  );

  return jsonb_build_object(
    'id', v_allocation_id,
    'display_id', v_display_id,
    'examination_id', v_exam.id,
    'version', v_version,
    'status', 'generated',
    'total_students', v_expected,
    'total_rooms_used', v_room_count
  );
end;
$$;

notify pgrst, 'reload schema';
