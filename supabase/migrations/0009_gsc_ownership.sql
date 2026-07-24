-- Ownership groundwork for Phase 2's gsc_* tables: every gsc_* row will
-- composite-FK to search_console_properties (id, user_id), the same pattern
-- 0008 established for google_connections, so a metric/job row physically
-- cannot reference another user's property.
alter table public.search_console_properties
  add constraint search_console_properties_id_user_id_key unique (id, user_id);

-- Also covers the composite FK added in 0008 (search_console_properties ->
-- google_connections), flagged by the security advisor as unindexed.
create index search_console_properties_connection_owner_idx
  on public.search_console_properties (google_connection_id, user_id);
