begin;
insert into public.email_accounts(email, display_name) values ('priority-a@example.com', 'A'), ('priority-b@example.com', 'B');
do $$
declare result jsonb;
begin
  perform public.change_email_commitment('priority-a@example.com', '2026-11-23', 'add', '00000000-0000-4000-8000-000000000001', 'First');
  perform public.change_email_commitment('priority-a@example.com', '2026-11-24', 'add', '00000000-0000-4000-8000-000000000002', 'Done');
  perform public.change_email_commitment('priority-a@example.com', '2026-11-25', 'add', '00000000-0000-4000-8000-000000000003', 'Third', null, '2026-12-01 12:00Z');
  perform public.change_email_commitment('priority-a@example.com', '2026-11-30', 'update', '00000000-0000-4000-8000-000000000002', null, true);
  result := public.move_email_commitment('PRIORITY-A@example.com', '00000000-0000-4000-8000-000000000003', -1);
  assert result->0->>'title' = 'Third', 'Moved task is highest priority';
  assert result->1->>'title' = 'Done', 'Completed task retained';
  assert result->2->>'title' = 'First', 'Active neighbor swapped';
  assert result->0->>'day' = '2026-11-25', 'Original day retained';
  assert (result->0->>'dueAt')::timestamptz = '2026-12-01 12:00Z'::timestamptz, 'Deadline retained';
  assert public.email_commitments_for_day('priority-a@example.com', current_date) = result, 'Order persisted';
  assert public.move_email_commitment('priority-a@example.com', '00000000-0000-4000-8000-000000000003', -1) = result, 'Top boundary is no-op';
  begin
    perform public.move_email_commitment('priority-b@example.com', '00000000-0000-4000-8000-000000000003', 1);
    raise exception using errcode = 'XX000', message = 'Cross-account mutation accepted';
  exception when raise_exception then assert sqlerrm = 'Commitment no longer active. Reload your list'; end;
  result := public.change_email_commitment('priority-a@example.com', '2026-11-30', 'add', '00000000-0000-4000-8000-000000000004', 'Newest');
  assert result->3->>'title' = 'Newest', 'New tasks append to saved order';
end;
$$;
rollback;
select 'Priority SQL checks passed' as result;
