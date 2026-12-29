import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTranslation } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getTranslation();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Compass className="size-7" />
      </div>
      <div>
        <h1 className="font-heading text-2xl font-semibold">{t("page.notFound.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("page.notFound.body")}
        </p>
      </div>
      <Button asChild>
        <Link href="/">{t("page.notFound.back")}</Link>
      </Button>
    </div>
  );
}
