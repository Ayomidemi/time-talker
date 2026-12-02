begin;
insert into public.email_accounts(email, display_name) values ('edit-a@example.com', 'A'), ('edit-b@example.com', 'B');
do $$
declare result jsonb; old_priority bigint;
begin
  perform public.change_email_commitment('edit-a@example.com', '2026-11-23', 'add', '00000000-0000-4000-8000-000000000001', 'Old title');
  perform public.change_email_commitment('edit-a@example.com', '2026-12-02', 'update', '00000000-0000-4000-8000-000000000001', null, true);
  select priority into old_priority from public.email_commitments where id = '00000000-0000-4000-8000-000000000001';
  result := public.change_email_commitment('edit-a@example.com', '2026-12-02', 'edit', '00000000-0000-4000-8000-000000000001', ' New title ', null, '2026-12-03 10:30:00+01');
  assert result->0->>'title' = 'New title', 'Title updated';
  assert (result->0->>'dueAt')::timestamptz = '2026-12-03 09:30:00Z'::timestamptz, 'Deadline saved';
  assert (result->0->>'done')::boolean, 'Completed state retained';
  assert result->0->>'day' = '2026-11-23', 'Original day retained';
  assert (select priority from public.email_commitments where id = '00000000-0000-4000-8000-000000000001') = old_priority, 'Priority retained';
  result := public.change_email_commitment('edit-a@example.com', '2026-12-02', 'edit', '00000000-0000-4000-8000-000000000001', 'New title', null, null);
  assert result->0->>'dueAt' is null, 'Deadline cleared';
  begin
    perform public.change_email_commitment('edit-b@example.com', '2026-12-02', 'edit', '00000000-0000-4000-8000-000000000001', 'Wrong account');
    raise exception using errcode = 'XX000', message = 'Cross-account edit accepted';
  exception when raise_exception then assert sqlerrm = 'Commitment no longer exists. Reload your list'; end;
end;
$$;
rollback;
select 'Edit SQL checks passed' as result;
