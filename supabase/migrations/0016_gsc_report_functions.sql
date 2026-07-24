-- Aggregated, paginated, sortable, searchable query/page reports for the
-- current 28-day period. security definer, execute granted to service_role
-- only; filtering by user_id AND search_console_property_id together means
-- ownership is enforced by construction (a mismatched property_id yields zero
-- rows, not another user's data) rather than needing a separate check.
create or replace function public.gsc_query_report(
  p_user_id uuid,
  p_property_id uuid,
  p_start_date date,
  p_end_date date,
  p_search text,
  p_sort text,
  p_direction text,
  p_page int,
  p_page_size int
)
returns table (
  query text,
  clicks bigint,
  impressions bigint,
  ctr double precision,
  "position" double precision,
  total_count bigint
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  return query
  select
    q.query,
    sum(q.clicks)::bigint as clicks,
    sum(q.impressions)::bigint as impressions,
    case when sum(q.impressions) = 0 then 0::double precision
         else sum(q.clicks) / sum(q.impressions) end as ctr,
    case when sum(q.impressions) = 0 then 0::double precision
         else sum(q.position * q.impressions) / sum(q.impressions) end as "position",
    count(*) over ()::bigint as total_count
  from public.gsc_query_metrics q
  where q.user_id = p_user_id
    and q.search_console_property_id = p_property_id
    and q.search_type = 'web'
    and q.metric_date between p_start_date and p_end_date
    and (p_search is null or btrim(p_search) = '' or q.query ilike '%' || p_search || '%')
  group by q.query
  order by
    case when p_sort = 'clicks' and p_direction = 'asc' then sum(q.clicks) end asc,
    case when p_sort = 'clicks' and p_direction = 'desc' then sum(q.clicks) end desc,
    case when p_sort = 'impressions' and p_direction = 'asc' then sum(q.impressions) end asc,
    case when p_sort = 'impressions' and p_direction = 'desc' then sum(q.impressions) end desc,
    case when p_sort = 'ctr' and p_direction = 'asc'
      then (case when sum(q.impressions) = 0 then 0 else sum(q.clicks) / sum(q.impressions) end) end asc,
    case when p_sort = 'ctr' and p_direction = 'desc'
      then (case when sum(q.impressions) = 0 then 0 else sum(q.clicks) / sum(q.impressions) end) end desc,
    case when p_sort = 'position' and p_direction = 'asc'
      then (case when sum(q.impressions) = 0 then 0 else sum(q.position * q.impressions) / sum(q.impressions) end) end asc,
    case when p_sort = 'position' and p_direction = 'desc'
      then (case when sum(q.impressions) = 0 then 0 else sum(q.position * q.impressions) / sum(q.impressions) end) end desc,
    sum(q.clicks) desc
  limit p_page_size offset (p_page - 1) * p_page_size;
end;
$$;

create or replace function public.gsc_page_report(
  p_user_id uuid,
  p_property_id uuid,
  p_start_date date,
  p_end_date date,
  p_search text,
  p_sort text,
  p_direction text,
  p_page int,
  p_page_size int
)
returns table (
  page text,
  clicks bigint,
  impressions bigint,
  ctr double precision,
  "position" double precision,
  total_count bigint
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  return query
  select
    pg.page,
    sum(pg.clicks)::bigint as clicks,
    sum(pg.impressions)::bigint as impressions,
    case when sum(pg.impressions) = 0 then 0::double precision
         else sum(pg.clicks) / sum(pg.impressions) end as ctr,
    case when sum(pg.impressions) = 0 then 0::double precision
         else sum(pg.position * pg.impressions) / sum(pg.impressions) end as "position",
    count(*) over ()::bigint as total_count
  from public.gsc_page_metrics pg
  where pg.user_id = p_user_id
    and pg.search_console_property_id = p_property_id
    and pg.search_type = 'web'
    and pg.metric_date between p_start_date and p_end_date
    and (p_search is null or btrim(p_search) = '' or pg.page ilike '%' || p_search || '%')
  group by pg.page
  order by
    case when p_sort = 'clicks' and p_direction = 'asc' then sum(pg.clicks) end asc,
    case when p_sort = 'clicks' and p_direction = 'desc' then sum(pg.clicks) end desc,
    case when p_sort = 'impressions' and p_direction = 'asc' then sum(pg.impressions) end asc,
    case when p_sort = 'impressions' and p_direction = 'desc' then sum(pg.impressions) end desc,
    case when p_sort = 'ctr' and p_direction = 'asc'
      then (case when sum(pg.impressions) = 0 then 0 else sum(pg.clicks) / sum(pg.impressions) end) end asc,
    case when p_sort = 'ctr' and p_direction = 'desc'
      then (case when sum(pg.impressions) = 0 then 0 else sum(pg.clicks) / sum(pg.impressions) end) end desc,
    case when p_sort = 'position' and p_direction = 'asc'
      then (case when sum(pg.impressions) = 0 then 0 else sum(pg.position * pg.impressions) / sum(pg.impressions) end) end asc,
    case when p_sort = 'position' and p_direction = 'desc'
      then (case when sum(pg.impressions) = 0 then 0 else sum(pg.position * pg.impressions) / sum(pg.impressions) end) end desc,
    sum(pg.clicks) desc
  limit p_page_size offset (p_page - 1) * p_page_size;
end;
$$;

revoke all on function public.gsc_query_report(uuid, uuid, date, date, text, text, text, int, int)
  from public, authenticated, anon;
grant execute on function public.gsc_query_report(uuid, uuid, date, date, text, text, text, int, int)
  to service_role;

revoke all on function public.gsc_page_report(uuid, uuid, date, date, text, text, text, int, int)
  from public, authenticated, anon;
grant execute on function public.gsc_page_report(uuid, uuid, date, date, text, text, text, int, int)
  to service_role;
