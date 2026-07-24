create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations(version text primary key, statements text[] not null default '{}', name text);
insert into supabase_migrations.schema_migrations(version,name) values ('0019','durable_gsc_sync') on conflict (version) do nothing;
