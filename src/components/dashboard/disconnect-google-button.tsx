"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function DisconnectGoogleButton({ csrfToken }: { csrfToken: string }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleDisconnect() {
    if (
      !window.confirm(
        "Disconnect your Google account? You'll need to reconnect and choose a property again.",
      )
    ) {
      return;
    }

    setError(null);
    startTransition(async () => {
      const response = await fetch("/api/google/disconnect", {
        method: "POST",
        headers: { "x-csrf-token": csrfToken },
      });

      if (!response.ok) {
        setError("Something went wrong disconnecting your account. Please try again.");
        return;
      }

      router.push("/dashboard/settings/integrations");
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button variant="outline" disabled={isPending} onClick={handleDisconnect}>
        {isPending ? "Disconnecting..." : "Disconnect Google account"}
      </Button>
    </div>
  );
}
