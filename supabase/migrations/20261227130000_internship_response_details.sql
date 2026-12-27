-- The scan can also pass due_at (adds a task), interview_at + interview_type
-- (adds the interview), and create_card for a confirmation whose application
-- was never added to the tracker.
create or replace function public.internship_record_responses(p_user_id uuid, p_items jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  item jsonb;
  new_id uuid;
  outcome text;
  app uuid;
  received timestamptz;
  meets timestamptz;
  counts jsonb := '{"applied":0,"review":0,"no_change":0,"skipped":0}';
begin
  for item in select value from jsonb_array_elements(p_items) order by (value ->> 'received_at')::timestamptz loop
    new_id := null;
    received := (item ->> 'received_at')::timestamptz;
    select id into app from public.internship_applications
      where user_id = p_user_id and id = nullif(item ->> 'application_id', '')::uuid;
    insert into public.internship_responses
      (user_id, message_id, company, role_title, kind, summary, email_url, received_at, application_id)
    values (p_user_id, item ->> 'message_id', left(item ->> 'company', 200), left(item ->> 'role_title', 300),
      item ->> 'kind', left(coalesce(item ->> 'summary', ''), 500), nullif(item ->> 'email_url', ''), received, app)
    on conflict (user_id, message_id) do nothing
    returning id into new_id;

    if new_id is null then
      outcome := 'skipped';
    else
      if app is null and item ->> 'kind' = 'confirmation' and (item ->> 'create_card')::boolean
         and nullif(item ->> 'role_title', '') is not null then
        insert into public.internship_applications (user_id, company, role_title, stage, source, season)
        values (p_user_id, left(item ->> 'company', 200), left(item ->> 'role_title', 300), 'wishlist', 'email', 'summer_2027')
        returning id into app;
      end if;
      if app is null then
        outcome := 'review';
      else
        outcome := public.internship_apply_response(new_id, app, true);
        if nullif(item ->> 'due_at', '') is not null and (item ->> 'due_at')::timestamptz > now() then
          insert into public.internship_tasks (user_id, application_id, title, due_date)
          values (p_user_id, app, left((item ->> 'company') || ': ' || coalesce(nullif(item ->> 'summary', ''), 'answer their email'), 300),
            (item ->> 'due_at')::timestamptz);
        end if;
        meets := nullif(item ->> 'interview_at', '')::timestamptz;
        if meets > now() and not exists (
          select 1 from public.internship_interviews i
          where i.application_id = app and i.scheduled_at between meets - interval '1 day' and meets + interval '1 day'
        ) then
          insert into public.internship_interviews (user_id, application_id, type, scheduled_at, prep_notes)
          values (p_user_id, app,
            case when item ->> 'interview_type' in ('oa', 'phone', 'technical', 'onsite', 'behavioral')
              then item ->> 'interview_type' else 'phone' end,
            meets, 'Added from the ' || (item ->> 'company') || ' email');
        end if;
      end if;
    end if;
    counts := jsonb_set(counts, array[outcome], to_jsonb((counts ->> outcome)::int + 1));
  end loop;
  return counts;
end $$;
revoke execute on function public.internship_record_responses(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.internship_record_responses(uuid, jsonb) to service_role;
