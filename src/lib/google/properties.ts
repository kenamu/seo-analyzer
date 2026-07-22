export type PropertyType = "domain" | "url_prefix";

/** Search Console domain properties use the `sc-domain:` siteUrl prefix; everything else is a URL-prefix property. */
export function derivePropertyType(siteUrl: string): PropertyType {
  return siteUrl.startsWith("sc-domain:") ? "domain" : "url_prefix";
}

export type DiscoveredProperty = {
  siteUrl: string;
  propertyType: PropertyType;
  permissionLevel: string;
};

export function mapSitesListResponse(
  siteEntry: { siteUrl?: string | null; permissionLevel?: string | null }[] | undefined,
): DiscoveredProperty[] {
  if (!siteEntry) return [];

  return siteEntry
    .filter((entry): entry is { siteUrl: string; permissionLevel?: string | null } =>
      Boolean(entry.siteUrl),
    )
    .map((entry) => ({
      siteUrl: entry.siteUrl,
      propertyType: derivePropertyType(entry.siteUrl),
      permissionLevel: entry.permissionLevel ?? "unknown",
    }));
}
