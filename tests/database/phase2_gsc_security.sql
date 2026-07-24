\set ON_ERROR_STOP on

-- Fresh fixture users, independent of phase1_security.sql's end-state (which
-- disconnects user one and leaves user two untouched) so this script's
-- assertions never depend on execution order.
insert into auth.users (id, email) values
  ('33333333-3333-4333-8333-333333333333', 'three@example.com'),
  ('44444444-4444-4444-8444-444444444444', 'four@example.com');

insert into public.google_connections (
  id, user_id, google_subject, google_account_email,
  encrypted_access_token, encrypted_refresh_token, token_expires_at, scopes
) values
  (
    'cccccccc-1111-4ccc-8ccc-cccccccccc11',
    '33333333-3333-4333-8333-333333333333',
    'google-subject-three', 'google-three@example.com', 'encrypted-a', 'encrypted-r',
    now() + interval '1 hour', 'https://www.googleapis.com/auth/webmasters.readonly'
  ),
  (
    'dddddddd-2222-4ddd-8ddd-dddddddddd22',
    '44444444-4444-4444-8444-444444444444',
    'google-subject-four', 'google-four@example.com', 'encrypted-a', 'encrypted-r',
    now() + interval '1 hour', 'https://www.googleapis.com/auth/webmasters.readonly'
  );

insert into public.search_console_properties (
  id, user_id, google_connection_id, site_url, property_type, permission_level, is_selected
) values
  (
    'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
    '33333333-3333-4333-8333-333333333333',
    'cccccccc-1111-4ccc-8ccc-cccccccccc11',
    'sc-domain:three.example', 'domain', 'siteOwner', true
  ),
  (
    'ffffffff-2222-4fff-8fff-ffffffffff22',
    '44444444-4444-4444-8444-444444444444',
    'dddddddd-2222-4ddd-8ddd-dddddddddd22',
    'sc-domain:four.example', 'domain', 'siteOwner', true
  );

-- Composite FKs reject a metric/job row attached to another user's property.
do $$
begin
  begin
    insert into public.gsc_daily_metrics (
      user_id, search_console_property_id, metric_date, clicks, impressions
    ) values (
      '44444444-4444-4444-8444-444444444444',
      'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
      current_date, 10, 100
    );
    raise exception 'cross-owner daily metric insert unexpectedly succeeded';
  exception when foreign_key_violation then
    null;
  end;

  begin
    insert into public.gsc_query_metrics (
      user_id, search_console_property_id, metric_date, query, clicks, impressions
    ) values (
      '44444444-4444-4444-8444-444444444444',
      'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
      current_date, 'shoes', 10, 100
    );
    raise exception 'cross-owner query metric insert unexpectedly succeeded';
  exception when foreign_key_violation then
    null;
  end;

  begin
    insert into public.gsc_page_metrics (
      user_id, search_console_property_id, metric_date, page, clicks, impressions
    ) values (
      '44444444-4444-4444-8444-444444444444',
      'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
      current_date, '/a', 10, 100
    );
    raise exception 'cross-owner page metric insert unexpectedly succeeded';
  exception when foreign_key_violation then
    null;
  end;

  begin
    insert into public.gsc_query_page_metrics (
      user_id, search_console_property_id, metric_date, query, page, clicks, impressions
    ) values (
      '44444444-4444-4444-8444-444444444444',
      'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
      current_date, 'shoes', '/a', 10, 100
    );
    raise exception 'cross-owner query-page metric insert unexpectedly succeeded';
  exception when foreign_key_violation then
    null;
  end;

  begin
    insert into public.gsc_sync_jobs (
      user_id, search_console_property_id, google_connection_id,
      sync_type, status, requested_start_date, requested_end_date
    ) values (
      '44444444-4444-4444-8444-444444444444',
      'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
      'cccccccc-1111-4ccc-8ccc-cccccccccc11',
      'manual', 'queued', current_date - 55, current_date
    );
    raise exception 'cross-owner sync job (property FK) insert unexpectedly succeeded';
  exception when foreign_key_violation then
    null;
  end;

  begin
    insert into public.gsc_sync_jobs (
      user_id, search_console_property_id, google_connection_id,
      sync_type, status, requested_start_date, requested_end_date
    ) values (
      '33333333-3333-4333-8333-333333333333',
      'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
      'dddddddd-2222-4ddd-8ddd-dddddddddd22',
      'manual', 'queued', current_date - 55, current_date
    );
    raise exception 'cross-owner sync job (connection FK) insert unexpectedly succeeded';
  exception when foreign_key_violation then
    null;
  end;
end;
$$;

-- RLS: an authenticated user reads only their own rows across every gsc_*
-- table, and cannot write to any of them even for rows they own -- ingestion
-- is service-role only.
insert into public.gsc_daily_metrics (
  user_id, search_console_property_id, metric_date, clicks, impressions
) values (
  '33333333-3333-4333-8333-333333333333',
  'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
  current_date, 5, 50
);
insert into public.gsc_daily_metrics (
  user_id, search_console_property_id, metric_date, clicks, impressions
) values (
  '44444444-4444-4444-8444-444444444444',
  'ffffffff-2222-4fff-8fff-ffffffffff22',
  current_date, 7, 70
);

set role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.gsc_daily_metrics;
  if v_count <> 1 then raise exception 'owner should read exactly one daily metric row'; end if;

  begin
    update public.gsc_daily_metrics set clicks = 999;
    raise exception 'authenticated daily metrics update unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  begin
    delete from public.gsc_daily_metrics;
    raise exception 'authenticated daily metrics delete unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into public.gsc_sync_jobs (
      user_id, search_console_property_id, google_connection_id,
      sync_type, status, requested_start_date, requested_end_date
    ) values (
      '33333333-3333-4333-8333-333333333333',
      'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
      'cccccccc-1111-4ccc-8ccc-cccccccccc11',
      'manual', 'queued', current_date - 55, current_date
    );
    raise exception 'authenticated sync job insert unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

reset role;

-- Partial unique index: at most one queued/running sync job per property.
insert into public.gsc_sync_jobs (
  user_id, search_console_property_id, google_connection_id,
  sync_type, status, requested_start_date, requested_end_date
) values (
  '33333333-3333-4333-8333-333333333333',
  'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
  'cccccccc-1111-4ccc-8ccc-cccccccccc11',
  'manual', 'queued', current_date - 55, current_date
);

do $$
begin
  begin
    insert into public.gsc_sync_jobs (
      user_id, search_console_property_id, google_connection_id,
      sync_type, status, requested_start_date, requested_end_date,
      lease_owner, lease_expires_at, heartbeat_at
    ) values (
      '33333333-3333-4333-8333-333333333333',
      'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
      'cccccccc-1111-4ccc-8ccc-cccccccccc11',
      'manual', 'running', current_date - 55, current_date,
      'constraint-test-worker', now() + interval '2 minutes', now()
    );
    raise exception 'a second active sync job for the same property unexpectedly succeeded';
  exception when unique_violation then
    null;
  end;
end;
$$;

update public.gsc_sync_jobs
set status = 'succeeded', completed_at = now(), published_at = now(), current_stage = 'succeeded'
where search_console_property_id = 'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11';

-- Once the previous job is terminal, a new one is no longer blocked.
insert into public.gsc_sync_jobs (
  user_id, search_console_property_id, google_connection_id,
  sync_type, status, requested_start_date, requested_end_date
) values (
  '33333333-3333-4333-8333-333333333333',
  'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
  'cccccccc-1111-4ccc-8ccc-cccccccccc11',
  'manual', 'queued', current_date - 55, current_date
);

-- Upsert idempotency: re-importing the same (property, date, search_type)
-- row updates in place rather than duplicating -- exactly the conflict
-- target metrics-repo.ts upserts against.
insert into public.gsc_query_metrics (
  user_id, search_console_property_id, metric_date, query, search_type, clicks, impressions
) values (
  '33333333-3333-4333-8333-333333333333',
  'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
  current_date, 'shoes', 'web', 10, 100
)
on conflict (search_console_property_id, metric_date, query, search_type)
do update set clicks = excluded.clicks, impressions = excluded.impressions;

insert into public.gsc_query_metrics (
  user_id, search_console_property_id, metric_date, query, search_type, clicks, impressions
) values (
  '33333333-3333-4333-8333-333333333333',
  'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11',
  current_date, 'shoes', 'web', 25, 250
)
on conflict (search_console_property_id, metric_date, query, search_type)
do update set clicks = excluded.clicks, impressions = excluded.impressions;

do $$
declare
  v_count integer;
  v_clicks integer;
begin
  select count(*), max(clicks) into v_count, v_clicks
  from public.gsc_query_metrics
  where search_console_property_id = 'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11'
    and query = 'shoes';
  if v_count <> 1 then raise exception 'repeated import duplicated a query metric row'; end if;
  if v_clicks <> 25 then raise exception 'repeated import did not update clicks in place'; end if;
end;
$$;

-- Cascade: deleting the owning property (or its connection) removes every
-- gsc_* row for it, not just search_console_properties itself.
delete from public.google_connections where id = 'cccccccc-1111-4ccc-8ccc-cccccccccc11';

do $$
begin
  if exists (
    select 1 from public.search_console_properties
    where id = 'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11'
  ) then raise exception 'property survived connection delete'; end if;
  if exists (
    select 1 from public.gsc_daily_metrics
    where search_console_property_id = 'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11'
  ) then raise exception 'daily metrics survived connection delete cascade'; end if;
  if exists (
    select 1 from public.gsc_query_metrics
    where search_console_property_id = 'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11'
  ) then raise exception 'query metrics survived connection delete cascade'; end if;
  if exists (
    select 1 from public.gsc_sync_jobs
    where search_console_property_id = 'eeeeeeee-1111-4eee-8eee-eeeeeeeeee11'
  ) then raise exception 'sync jobs survived connection delete cascade'; end if;
end;
$$;

select 'phase2 database security tests passed' as result;
