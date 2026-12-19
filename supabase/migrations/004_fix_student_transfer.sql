create or replace function public.transfer_student(
  p_student_id uuid,
  p_destination_class_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_from uuid;
begin
  if not public.is_administrator() then
    raise exception 'Only administrators may transfer students';
  end if;

  select class_id into v_from
  from public.student_enrolments
  where student_id = p_student_id and status = 'active';

  if v_from is null then
    raise exception 'Student has no active enrolment';
  end if;
  if v_from = p_destination_class_id then
    raise exception 'Student is already enrolled in the destination class';
  end if;

  update public.student_enrolments
  set status = 'transferred',
      ended_at = now(),
      transfer_reason = p_reason
  where student_id = p_student_id and status = 'active';

  insert into public.student_enrolments(
    student_id,
    class_id,
    status,
    enrolled_at,
    transfer_reason,
    created_by
  )
  values (
    p_student_id,
    p_destination_class_id,
    'active',
    now(),
    p_reason,
    v_actor
  );

  update public.students
  set class_id = p_destination_class_id,
      status = 'active',
      withdrawn_at = null,
      withdrawal_reason = null,
      updated_at = now()
  where id = p_student_id;

  insert into public.student_transfer_history(
    student_id,
    from_class_id,
    to_class_id,
    administrator_id,
    reason
  )
  values (
    p_student_id,
    v_from,
    p_destination_class_id,
    v_actor,
    p_reason
  );
end;
$$;
