alter table public.students
  add column if not exists source_key text,
  add column if not exists source_serial_number text;

create unique index if not exists students_source_key_uidx
  on public.students(source_key)
  where source_key is not null;

create index if not exists students_pending_id_idx
  on public.students(pending_id)
  where pending_id = true;

create or replace function public.seed_initial_students(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb;
  v_source_key text;
  v_student_id uuid;
  v_class_id uuid;
  v_senior_level text;
  v_class_name text;
  v_existing record;
  v_inserted integer := 0;
  v_existing_count integer := 0;
  v_conflicts integer := 0;
  v_enrolments integer := 0;
  v_rejected integer := 0;
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'array' then
    return jsonb_build_object(
      'success', false,
      'message', 'Payload must be a JSON array',
      'inserted', 0,
      'existing', 0,
      'conflicts', 0,
      'enrolments', 0,
      'rejected', 0
    );
  end if;

  insert into public.classes(name, senior_level, active)
  values
    ('1A', 'SENIOR 1', true), ('1B', 'SENIOR 1', true),
    ('1C', 'SENIOR 1', true), ('1D', 'SENIOR 1', true),
    ('2A', 'SENIOR 2', true), ('2B', 'SENIOR 2', true),
    ('3A', 'SENIOR 3', true), ('3B', 'SENIOR 3', true),
    ('ARH', 'SENIOR 4', true), ('MS1', 'SENIOR 4', true),
    ('MS2', 'SENIOR 4', true), ('ARH', 'SENIOR 5', true),
    ('MS1', 'SENIOR 5', true), ('MS2', 'SENIOR 5', true),
    ('PCB', 'SENIOR 6', true), ('PCM', 'SENIOR 6', true),
    ('MPC', 'SENIOR 6', true), ('MPG', 'SENIOR 6', true),
    ('MCB', 'SENIOR 6', true), ('MEG', 'SENIOR 6', true),
    ('HGL', 'SENIOR 6', true), ('HLP', 'SENIOR 6', true)
  on conflict (name, senior_level) do update
    set active = true;

  for v_row in select * from jsonb_array_elements(p_payload)
  loop
    v_source_key := btrim(v_row ->> 'source_key');
    v_senior_level := btrim(v_row ->> 'senior_level');
    v_class_name := btrim(v_row ->> 'class_name');

    if v_source_key = '' or v_senior_level = '' or v_class_name = ''
       or btrim(v_row ->> 'first_name') = '' or btrim(v_row ->> 'last_name') = ''
    then
      v_rejected := v_rejected + 1;
      continue;
    end if;

    select id into v_class_id
    from public.classes
    where name = v_class_name
      and senior_level = v_senior_level
      and active = true
    limit 1;

    if v_class_id is null then
      v_rejected := v_rejected + 1;
      continue;
    end if;

    select s.* into v_existing
    from public.students s
    where s.source_key = v_source_key
    limit 1;

    if v_existing.id is not null then
      v_existing_count := v_existing_count + 1;

      if v_existing.first_name is distinct from btrim(v_row ->> 'first_name')
         or v_existing.last_name is distinct from btrim(v_row ->> 'last_name')
         or v_existing.class_id is distinct from v_class_id
      then
        v_conflicts := v_conflicts + 1;
      end if;

      v_student_id := v_existing.id;
    else
      insert into public.students(
        student_id,
        first_name,
        last_name,
        full_name,
        class_id,
        status,
        pending_id,
        source_key,
        source_serial_number
      )
      values (
        null,
        btrim(v_row ->> 'first_name'),
        btrim(v_row ->> 'last_name'),
        btrim(v_row ->> 'first_name') || ' ' || btrim(v_row ->> 'last_name'),
        v_class_id,
        'active',
        true,
        v_source_key,
        nullif(btrim(v_row ->> 'source_serial_number'), '')
      )
      returning id into v_student_id;

      v_inserted := v_inserted + 1;
    end if;

    insert into public.student_enrolments(
      student_id,
      class_id,
      status,
      enrolled_at
    )
    select v_student_id, v_class_id, 'active', now()
    where not exists (
      select 1
      from public.student_enrolments se
      where se.student_id = v_student_id
        and se.status = 'active'
    );

    if found then
      v_enrolments := v_enrolments + 1;

      insert into public.audit_logs(entity_type, entity_id, action, details)
      values (
        'student',
        v_student_id,
        'initial_seed',
        jsonb_build_object(
          'source_key', v_source_key,
          'class_id', v_class_id,
          'source_serial_number', v_row ->> 'source_serial_number'
        )
      );
    end if;
  end loop;

  return jsonb_build_object(
    'success', true,
    'inserted', v_inserted,
    'existing', v_existing_count,
    'conflicts', v_conflicts,
    'enrolments', v_enrolments,
    'rejected', v_rejected
  );
end;
$$;

revoke execute on function public.seed_initial_students(jsonb) from public;
revoke execute on function public.seed_initial_students(jsonb) from anon;
revoke execute on function public.seed_initial_students(jsonb) from authenticated;
grant execute on function public.seed_initial_students(jsonb) to service_role;
