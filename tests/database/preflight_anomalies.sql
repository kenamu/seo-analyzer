\set ON_ERROR_STOP on
insert into public.gsc_daily_metrics(user_id,search_console_property_id,metric_date,clicks,impressions,ctr,position)
values ('55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000003',current_date-1,-1,10,.1,1);
insert into public.gsc_query_metrics(user_id,search_console_property_id,metric_date,query,clicks,impressions,ctr,position)
values ('55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000003',current_date-2,'bad ctr',1,10,2,1);
insert into public.gsc_page_metrics(user_id,search_console_property_id,metric_date,page,clicks,impressions,ctr,position)
values ('55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000003',current_date-3,'https://invalid.example',1,10,.1,-1);
insert into public.gsc_query_page_metrics(user_id,search_console_property_id,metric_date,query,page,clicks,impressions,ctr,position)
values ('55555555-5555-4555-8555-555555555555','10000000-5555-4000-8000-000000000003',current_date-4,'   ','https://invalid.example',1,10,.1,1);
update public.gsc_sync_jobs
set requested_start_date=current_date, requested_end_date=current_date-1, rows_processed=-1
where id='20000000-5555-4000-8000-000000000004';
