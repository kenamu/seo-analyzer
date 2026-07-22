import { describe, expect, it } from "vitest";
import { derivePropertyType, mapSitesListResponse } from "@/lib/google/properties";

describe("derivePropertyType", () => {
  it("classifies sc-domain: prefixed URLs as domain properties", () => {
    expect(derivePropertyType("sc-domain:example.com")).toBe("domain");
  });

  it("classifies https URLs as url_prefix properties", () => {
    expect(derivePropertyType("https://example.com/")).toBe("url_prefix");
  });

  it("classifies http URLs as url_prefix properties", () => {
    expect(derivePropertyType("http://example.com/")).toBe("url_prefix");
  });

  it("classifies an sc-domain substring appearing mid-string as url_prefix (must be a prefix)", () => {
    expect(derivePropertyType("https://sc-domain:example.com/")).toBe("url_prefix");
  });
});

describe("mapSitesListResponse", () => {
  it("returns an empty array when siteEntry is undefined", () => {
    expect(mapSitesListResponse(undefined)).toEqual([]);
  });

  it("returns an empty array when siteEntry is empty", () => {
    expect(mapSitesListResponse([])).toEqual([]);
  });

  it("maps entries with siteUrl and permissionLevel", () => {
    const result = mapSitesListResponse([
      { siteUrl: "sc-domain:example.com", permissionLevel: "siteOwner" },
      { siteUrl: "https://blog.example.com/", permissionLevel: "siteFullUser" },
    ]);

    expect(result).toEqual([
      { siteUrl: "sc-domain:example.com", propertyType: "domain", permissionLevel: "siteOwner" },
      { siteUrl: "https://blog.example.com/", propertyType: "url_prefix", permissionLevel: "siteFullUser" },
    ]);
  });

  it("filters out entries with a missing or null siteUrl", () => {
    const result = mapSitesListResponse([
      { siteUrl: null, permissionLevel: "siteOwner" },
      { siteUrl: undefined, permissionLevel: "siteOwner" },
      { siteUrl: "https://example.com/", permissionLevel: "siteOwner" },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].siteUrl).toBe("https://example.com/");
  });

  it("defaults permissionLevel to 'unknown' when missing", () => {
    const result = mapSitesListResponse([{ siteUrl: "https://example.com/" }]);
    expect(result[0].permissionLevel).toBe("unknown");
  });
});
