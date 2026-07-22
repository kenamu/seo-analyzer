\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'one@example.com', '{"full_name":"One"}'),
  ('22222222-2222-4222-8222-222222222222', 'two@example.com', '{"full_name":"Two"}');

insert into public.google_connections (
  id, user_id, google_subject, google_account_email,
  encrypted_access_token, encrypted_refresh_token, token_expires_at, scopes
) values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '11111111-1111-4111-8111-111111111111',
    'google-subject-one', 'google-one@example.com', 'encrypted-a', 'encrypted-r',
    now() + interval '1 hour', 'https://www.googleapis.com/auth/webmasters.readonly'
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    '22222222-2222-4222-8222-222222222222',
    'google-subject-two', 'google-two@example.com', 'encrypted-a', 'encrypted-r',
    now() + interval '1 hour', 'https://www.googleapis.com/auth/webmasters.readonly'
  );

insert into public.search_console_properties (
  id, user_id, google_connection_id, site_url, property_type, permission_level
) values (
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  '11111111-1111-4111-8111-111111111111',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'sc-domain:one.example', 'domain', 'siteOwner'
);

insert into public.search_console_properties (
  id, user_id, google_connection_id, site_url, property_type, permission_level
) values (
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  '22222222-2222-4222-8222-222222222222',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'sc-domain:two.example', 'domain', 'siteOwner'
);

-- A normal authenticated user can read only their own property.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.search_console_properties;
  if v_count <> 1 then raise exception 'owner should read exactly one property'; end if;

  begin
    update public.search_console_properties
    set site_url = 'sc-domain:forged.example',
        property_type = 'url_prefix',
        permission_level = 'siteOwner',
        google_connection_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        is_selected = true,
        user_id = '22222222-2222-4222-8222-222222222222';
    raise exception 'authenticated property metadata update unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  begin
    update public.profiles set onboarding_completed = true;
    raise exception 'authenticated onboarding update unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.select_search_console_property(
      '11111111-1111-4111-8111-111111111111',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
    );
    raise exception 'authenticated selection RPC unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);

do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.search_console_properties
  where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  if v_count <> 0 then raise exception 'another user read an owner property'; end if;
end;
$$;

reset role;

-- Even the trusted selection function rejects another user's property when
-- supplied with the current application user's verified id.
do $$
begin
  begin
    perform public.select_search_console_property(
      '11111111-1111-4111-8111-111111111111',
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
    );
    raise exception 'cross-user property selection unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm = 'cross-user property selection unexpectedly succeeded' then raise; end if;
  end;

  if exists (
    select 1 from public.search_console_properties
    where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' and is_selected
  ) then raise exception 'failed selection changed the previous selection'; end if;
  if exists (
    select 1 from public.profiles
    where id = '11111111-1111-4111-8111-111111111111' and onboarding_completed
  ) then raise exception 'failed selection changed onboarding state'; end if;
end;
$$;

-- The composite FK rejects a property attached to another user's connection.
do $$
begin
  begin
    insert into public.search_console_properties (
      user_id, google_connection_id, site_url, property_type, permission_level
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      'sc-domain:cross-owner.example', 'domain', 'siteOwner'
    );
    raise exception 'cross-owner connection reference unexpectedly succeeded';
  exception when foreign_key_violation then
    null;
  end;
end;
$$;

-- Selection and onboarding completion commit together.
select public.select_search_console_property(
  '11111111-1111-4111-8111-111111111111',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
);

do $$
begin
  if not exists (
    select 1 from public.search_console_properties
    where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' and is_selected
  ) then raise exception 'property was not selected'; end if;
  if not exists (
    select 1 from public.profiles
    where id = '11111111-1111-4111-8111-111111111111' and onboarding_completed
  ) then raise exception 'onboarding was not completed atomically'; end if;
end;
$$;

-- Still-authorized properties survive reconciliation and receive fresh metadata.
select public.save_google_connection_and_reconcile_properties(
  '11111111-1111-4111-8111-111111111111',
  'google-subject-one', 'google-one@example.com', 'encrypted-new-a', 'encrypted-new-r',
  now() + interval '1 hour', 'https://www.googleapis.com/auth/webmasters.readonly',
  '[{"site_url":"sc-domain:one.example","property_type":"domain","permission_level":"siteFullUser"},
    {"site_url":"https://new.example/","property_type":"url_prefix","permission_level":"siteOwner"}]'::jsonb
);

do $$
begin
  if not exists (
    select 1 from public.search_console_properties
    where site_url = 'sc-domain:one.example'
      and permission_level = 'siteFullUser'
      and is_selected
  ) then raise exception 'still-authorized selected property was not preserved'; end if;
  if not exists (
    select 1 from public.profiles
    where id = '11111111-1111-4111-8111-111111111111' and onboarding_completed
  ) then raise exception 'valid preserved selection reset onboarding'; end if;
end;
$$;

-- Losing access removes the stale selected property and resets onboarding.
select public.save_google_connection_and_reconcile_properties(
  '11111111-1111-4111-8111-111111111111',
  'google-subject-one', 'google-one@example.com', 'encrypted-newer-a', 'encrypted-newer-r',
  now() + interval '1 hour', 'https://www.googleapis.com/auth/webmasters.readonly',
  '[{"site_url":"https://new.example/","property_type":"url_prefix","permission_level":"siteOwner"}]'::jsonb
);

do $$
begin
  if exists (
    select 1 from public.search_console_properties where site_url = 'sc-domain:one.example'
  ) then raise exception 'stale selected property was not removed'; end if;
  if exists (
    select 1 from public.search_console_properties where is_selected
  ) then raise exception 'stale selection was not cleared'; end if;
  if exists (
    select 1 from public.profiles
    where id = '11111111-1111-4111-8111-111111111111' and onboarding_completed
  ) then raise exception 'onboarding was not reset after selected property removal'; end if;
end;
$$;

-- Changing Google accounts replaces the previous account's property set.
select public.save_google_connection_and_reconcile_properties(
  '11111111-1111-4111-8111-111111111111',
  'google-subject-three', 'google-three@example.com', 'encrypted-third-a', 'encrypted-third-r',
  now() + interval '1 hour', 'https://www.googleapis.com/auth/webmasters.readonly',
  '[{"site_url":"sc-domain:three.example","property_type":"domain","permission_level":"siteOwner"}]'::jsonb
);

do $$
begin
  if exists (
    select 1 from public.search_console_properties where site_url = 'https://new.example/'
  ) then raise exception 'previous Google account property survived reconciliation'; end if;
  if not exists (
    select 1 from public.search_console_properties where site_url = 'sc-domain:three.example'
  ) then raise exception 'new Google account property was not inserted'; end if;
end;
$$;

-- Disconnect removes local credentials/properties and resets onboarding atomically.
select public.disconnect_google_connection('11111111-1111-4111-8111-111111111111');

do $$
begin
  if exists (
    select 1 from public.google_connections
    where user_id = '11111111-1111-4111-8111-111111111111'
  ) then raise exception 'connection survived disconnect'; end if;
  if exists (
    select 1 from public.search_console_properties
    where user_id = '11111111-1111-4111-8111-111111111111'
  ) then raise exception 'properties survived disconnect cascade'; end if;
  if exists (
    select 1 from public.profiles
    where id = '11111111-1111-4111-8111-111111111111' and onboarding_completed
  ) then raise exception 'onboarding survived disconnect'; end if;
end;
$$;

select 'phase1 database security tests passed' as result;
