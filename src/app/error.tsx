"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/i18n/i18n-provider";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-destructive/15 text-danger">
        <TriangleAlert className="size-7" />
      </div>
      <div>
        <h1 className="font-heading text-2xl font-semibold">{t("page.error.title")}</h1>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          {error.message || t("page.error.short")}
        </p>
      </div>
      <Button onClick={reset}>{t("common.tryAgain")}</Button>
    </div>
  );
}
