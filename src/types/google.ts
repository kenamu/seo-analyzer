export type PropertyType = "domain" | "url_prefix";

export type SearchConsolePropertyDTO = {
  id: string;
  site_url: string;
  property_type: PropertyType;
  permission_level: string;
  is_selected: boolean;
  discovered_at: string;
};
