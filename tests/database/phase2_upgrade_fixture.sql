\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('55555555-5555-4555-8555-555555555555', 'legacy-owner@example.com'),
  ('66666666-6666-4666-8666-666666666666', 'legacy-other@example.com');

insert into public.google_connections (
  id, user_id, google_subject, google_account_email,
  encrypted_access_token, encrypted_refresh_token, token_expires_at, scopes
) values
  ('aaaaaaaa-5555-4aaa-8aaa-aaaaaaaa5555',
   '55555555-5555-4555-8555-555555555555',
   'legacy-google-owner', 'legacy-owner@google.example',
   'encrypted-a', 'encrypted-r', now() + interval '1 hour',
   'https://www.googleapis.com/auth/webmasters.readonly'),
  ('bbbbbbbb-6666-4bbb-8bbb-bbbbbbbb6666',
   '66666666-6666-4666-8666-666666666666',
   'legacy-google-other', 'legacy-other@google.example',
   'encrypted-a', 'encrypted-r', now() + interval '1 hour',
   'https://www.googleapis.com/auth/webmasters.readonly');

insert into public.search_console_properties (
  id, user_id, google_connection_id, site_url, property_type, permission_level, is_selected
) values
  ('10000000-5555-4000-8000-000000000001','55555555-5555-4555-8555-555555555555','aaaaaaaa-5555-4aaa-8aaa-aaaaaaaa5555','sc-domain:legacy-queued.example','domain','siteOwner',true),
  ('10000000-5555-4000-8000-000000000002','55555555-5555-4555-8555-555555555555','aaaaaaaa-5555-4aaa-8aaa-aaaaaaaa5555','sc-domain:legacy-running.example','domain','siteOwner',false),
  ('10000000-5555-4000-8000-000000000003','55555555-5555-4555-8555-555555555555','aaaaaaaa-5555-4aaa-8aaa-aaaaaaaa5555','sc-domain:legacy-history.example','domain','siteOwner',false),
  ('10000000-6666-4000-8000-000000000004','66666666-6666-4666-8666-666666666666','bbbbbbbb-6666-4bbb-8bbb-bbbbbbbb6666','sc-domain:legacy-other.example','domain','siteOwner',true);

insert into public.gsc_sync_jobs (
  id,user_id,search_console_property_id,google_connection_id,sync_type,status,
  requested_start_date,requested_end_date,completed_at,
  rows_processed,daily_rows,query_rows,page_rows,query_page_rows
) values
  ('20000000-5555-4000-8000-000000000001','55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000001','aaaaaaaa-5555-4aaa-8aaa-aaaaaaaa5555','manual','queued',current_date-55,current_date,null,0,0,0,0,0),
  ('20000000-5555-4000-8000-000000000002','55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000002','aaaaaaaa-5555-4aaa-8aaa-aaaaaaaa5555','manual','running',current_date-55,current_date,null,10,1,3,3,3),
  ('20000000-5555-4000-8000-000000000003','55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000003','aaaaaaaa-5555-4aaa-8aaa-aaaaaaaa5555','initial','succeeded',current_date-55,current_date,null,4,1,1,1,1),
  ('20000000-5555-4000-8000-000000000004','55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000003','aaaaaaaa-5555-4aaa-8aaa-aaaaaaaa5555','manual','failed',current_date-55,current_date,null,0,0,0,0,0);

insert into public.gsc_daily_metrics(user_id,search_console_property_id,metric_date,clicks,impressions,ctr,position)
values('55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000003',current_date,10,100,.1,2);
insert into public.gsc_query_metrics(user_id,search_console_property_id,metric_date,query,clicks,impressions,ctr,position)
values('55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000003',current_date,'legacy query',8,80,.1,3);
insert into public.gsc_page_metrics(user_id,search_console_property_id,metric_date,page,clicks,impressions,ctr,position)
values('55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000003',current_date,'https://legacy.example/page',7,70,.1,4);
insert into public.gsc_query_page_metrics(user_id,search_console_property_id,metric_date,query,page,clicks,impressions,ctr,position)
values('55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000003',current_date,'legacy query','https://legacy.example/page',6,60,.1,5);
