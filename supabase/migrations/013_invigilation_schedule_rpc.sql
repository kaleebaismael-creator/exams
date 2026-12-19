create or replace function public.create_invigilation_schedule(
  p_examination_id uuid,
  p_allocation_id uuid,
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
  v_allocation public.allocations;
  v_schedule_id uuid;
  v_version integer;
  v_expected_positions integer;
  v_payload_positions integer;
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

  select * into v_exam from public.examinations where id = p_examination_id;
  if not found then
    raise exception 'Examination not found';
  end if;

  select * into v_allocation
  from public.allocations
  where id = p_allocation_id
    and examination_id = p_examination_id
    and is_current = true
    and status = 'published';
  if not found then
    raise exception 'A current published student allocation is required';
  end if;

  select coalesce(sum(r.required_invigilators), 0) * v_exam.duration_days
  into v_expected_positions
  from (
    select distinct aa.room_id
    from public.allocation_assignments aa
    where aa.allocation_id = p_allocation_id
  ) used
  join public.examination_rooms r on r.id = used.room_id and r.active = true;

  select count(*) into v_payload_positions
  from jsonb_array_elements(p_assignments);

  if v_payload_positions <> v_expected_positions then
    raise exception 'Schedule assignments do not contain every required supervision position';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    where not exists (
      select 1
      from public.allocation_assignments aa
      where aa.allocation_id = p_allocation_id
        and aa.room_id = (item ->> 'room_id')::uuid
    )
  ) then
    raise exception 'Schedule includes a room not used by the published student allocation';
  end if;

  if exists (
    select distinct used.room_id
    from (
      select distinct aa.room_id
      from public.allocation_assignments aa
      where aa.allocation_id = p_allocation_id
    ) used
    cross join generate_series(1, v_exam.duration_days) day_number
    where not exists (
      select 1
      from jsonb_array_elements(p_assignments) item
      where (item ->> 'room_id')::uuid = used.room_id
        and (item ->> 'day_number')::integer = day_number
    )
  ) then
    raise exception 'Every used room must have assignments on every examination day';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    left join public.teachers t on t.id = (item ->> 'teacher_id')::uuid and t.status = 'active'
    left join public.examination_rooms r on r.id = (item ->> 'room_id')::uuid and r.active = true
    where t.id is null or r.id is null
  ) then
    raise exception 'Assignments include inactive or unknown teachers or rooms';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    group by (item ->> 'day_number')::integer, (item ->> 'teacher_id')::uuid
    having count(*) > 1
  ) then
    raise exception 'A teacher cannot supervise more than one position on the same day';
  end if;

  if exists (
    select 1
    from (
      select (item ->> 'day_number')::integer day_number,
             (item ->> 'room_id')::uuid room_id,
             count(*) occupancy
      from jsonb_array_elements(p_assignments) item
      group by (item ->> 'day_number')::integer, (item ->> 'room_id')::uuid
    ) counts
    join public.examination_rooms r on r.id = counts.room_id
    where counts.occupancy <> r.required_invigilators
  ) then
    raise exception 'Schedule does not meet configured room supervision requirements';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    where (item ->> 'day_number')::integer not between 1 and v_exam.duration_days
  ) then
    raise exception 'Schedule contains an invalid examination day';
  end if;

  if exists (
    select 1
    from generate_series(1, v_exam.duration_days) day_number
    where not exists (
      select 1
      from jsonb_array_elements(p_assignments) item
      where (item ->> 'day_number')::integer = day_number
    )
  ) then
    raise exception 'Every examination day must have assignments';
  end if;

  select coalesce(max(version), 0) + 1 into v_version
  from public.examination_invigilation_schedules
  where examination_id = p_examination_id;

  update public.examination_invigilation_schedules
  set is_current = false, status = 'superseded', updated_at = now()
  where examination_id = p_examination_id and is_current = true;

  insert into public.examination_invigilation_schedules(
    examination_id, student_allocation_id, version, status, random_seed, created_by, is_current
  )
  values (
    p_examination_id, p_allocation_id, v_version, 'published', p_random_seed, auth.uid(), true
  )
  returning id into v_schedule_id;

  insert into public.examination_invigilation_days(schedule_id, day_number, examination_date)
  select v_schedule_id, day_number,
         case when v_exam.start_date is null then null
              else v_exam.start_date + (day_number - 1)
         end
  from generate_series(1, v_exam.duration_days) day_number;

  insert into public.examination_room_invigilators(
    day_id, room_id, teacher_id, position_number, teacher_snapshot, room_snapshot
  )
  select
    d.id,
    r.id,
    t.id,
    (item ->> 'position_number')::integer,
    jsonb_build_object('id', t.id, 'staff_number', t.staff_number, 'full_name', t.full_name),
    jsonb_build_object('id', r.id, 'name', r.name, 'capacity', r.capacity, 'required_invigilators', r.required_invigilators)
  from jsonb_array_elements(p_assignments) item
  join public.examination_invigilation_days d
    on d.schedule_id = v_schedule_id and d.day_number = (item ->> 'day_number')::integer
  join public.examination_rooms r on r.id = (item ->> 'room_id')::uuid
  join public.teachers t on t.id = (item ->> 'teacher_id')::uuid;

  insert into public.audit_logs(actor_id, entity_type, entity_id, action, details)
  values (
    auth.uid(), 'invigilation_schedule', v_schedule_id, 'publish',
    jsonb_build_object(
      'examination_id', p_examination_id,
      'student_allocation_id', p_allocation_id,
      'version', v_version,
      'seed', p_random_seed,
      'position_count', v_payload_positions
    )
  );

  return jsonb_build_object(
    'id', v_schedule_id,
    'examination_id', p_examination_id,
    'student_allocation_id', p_allocation_id,
    'version', v_version,
    'status', 'published',
    'position_count', v_payload_positions
  );
end;
$$;

revoke execute on function public.create_invigilation_schedule(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.create_invigilation_schedule(uuid, uuid, text, jsonb) to authenticated;

notify pgrst, 'reload schema';
