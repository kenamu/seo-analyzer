"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { SearchConsolePropertyDTO } from "@/types/google";

export function PropertySelectionList({
  properties,
  csrfToken,
}: {
  properties: SearchConsolePropertyDTO[];
  csrfToken: string;
}) {
  const [selectedId, setSelectedId] = useState<string>(
    properties.find((p) => p.is_selected)?.id ?? "",
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  if (properties.length === 0) {
    return (
      <Alert>
        <AlertDescription>
          No Search Console properties were found for this Google account. Verify a site in{" "}
          <a
            href="https://search.google.com/search-console"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Search Console
          </a>{" "}
          with this account, then reconnect from your integration settings.
        </AlertDescription>
      </Alert>
    );
  }

  function handleContinue() {
    if (!selectedId) return;
    setError(null);

    startTransition(async () => {
      const response = await fetch("/api/google/properties", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({ propertyId: selectedId }),
      });

      if (!response.ok) {
        setError("Something went wrong selecting that property. Please try again.");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <RadioGroup value={selectedId} onValueChange={setSelectedId}>
        <div className="space-y-2">
          {properties.map((property) => (
            <Label
              key={property.id}
              htmlFor={property.id}
              className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border p-4 has-data-checked:border-foreground"
            >
              <div className="flex items-center gap-3">
                <RadioGroupItem id={property.id} value={property.id} />
                <div className="flex flex-col gap-1">
                  <span className="font-medium">{property.site_url}</span>
                  <span className="text-xs text-muted-foreground">
                    Permission: {property.permission_level}
                  </span>
                </div>
              </div>
              <Badge variant={property.property_type === "domain" ? "default" : "secondary"}>
                {property.property_type === "domain" ? "Domain" : "URL prefix"}
              </Badge>
            </Label>
          ))}
        </div>
      </RadioGroup>

      <Button className="w-full" disabled={!selectedId || isPending} onClick={handleContinue}>
        {isPending ? "Saving..." : "Continue"}
      </Button>
    </div>
  );
}
