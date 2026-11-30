-- Run after 20261125_commitment_history.sql. Existing ordering and data are preserved.
begin;
alter table public.email_commitments add column if not exists priority bigint;
with ranked as (
  select id, row_number() over (partition by email order by created_at, id) as position
  from public.email_commitments
)
update public.email_commitments c set priority = ranked.position from ranked where c.id = ranked.id and c.priority is null;
alter table public.email_commitments alter column priority set not null;
create or replace function public.email_commitments_for_day(target_email text, target_day date)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'title', title, 'done', done, 'day', day,
    'createdAt', created_at, 'dueAt', due_at
  ) order by priority, created_at, id), '[]'::jsonb)
  from public.email_commitments
  where email = lower(btrim(target_email));
$$;

create or replace function public.change_email_commitment(
  target_email text, target_day date, operation text, item_id uuid,
  item_title text default null, item_done boolean default null, item_due_at timestamptz default null
)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare normalized_email text := lower(btrim(target_email));
begin
  if target_day is null or item_id is null then raise exception 'Day and ID are required'; end if;
  -- Serialize account mutations and preserve idempotent retries.
  perform 1 from public.email_accounts where email = normalized_email for update;
  if not found then raise exception 'Account not found'; end if;
  if operation = 'add' then
    if item_title is null or length(btrim(item_title)) not between 1 and 120 then
      raise exception 'Title must be between 1 and 120 characters';
    end if;
    -- Retrying a completed request with the same ID is harmless.
    if not exists (select 1 from public.email_commitments where id = item_id and email = normalized_email and day = target_day) then
      insert into public.email_commitments(id, email, title, day, due_at, priority)
      values(item_id, normalized_email, btrim(item_title), target_day, item_due_at,
        (select coalesce(max(priority), 0) + 1 from public.email_commitments where email = normalized_email));
    end if;
  elsif operation = 'update' then
    if item_done is null then raise exception 'Done is required'; end if;
    update public.email_commitments set done = item_done
    where id = item_id and email = normalized_email;
    if not found then raise exception 'Commitment no longer exists. Refresh your list'; end if;
  elsif operation = 'delete' then
    delete from public.email_commitments where id = item_id and email = normalized_email;
  else
    raise exception 'Invalid operation';
  end if;
  return public.email_commitments_for_day(normalized_email, target_day);
end;
$$;

create or replace function public.move_email_commitment(target_email text, item_id uuid, direction integer)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare normalized_email text := lower(btrim(target_email));
  current_priority bigint; neighbor_priority bigint; neighbor_id uuid;
begin
  if direction is null or direction not in (-1, 1) then raise exception 'Invalid direction'; end if;
  perform 1 from public.email_accounts where email = normalized_email for update;
  if not found then raise exception 'Account not found'; end if;
  select priority into current_priority from public.email_commitments where email = normalized_email and id = item_id and not done;
  if not found then raise exception 'Commitment no longer active. Reload your list'; end if;
  if direction = -1 then
    select id, priority into neighbor_id, neighbor_priority from public.email_commitments
      where email = normalized_email and not done and priority < current_priority order by priority desc limit 1;
  else
    select id, priority into neighbor_id, neighbor_priority from public.email_commitments
      where email = normalized_email and not done and priority > current_priority order by priority asc limit 1;
  end if;
  if neighbor_id is not null then
    update public.email_commitments set priority = case when id = item_id then neighbor_priority else current_priority end
      where email = normalized_email and id in (item_id, neighbor_id);
  end if;
  return public.email_commitments_for_day(normalized_email, current_date);
end;
$$;
revoke all on function public.move_email_commitment(text, uuid, integer) from public;
grant execute on function public.move_email_commitment(text, uuid, integer) to anon, authenticated;
commit;
