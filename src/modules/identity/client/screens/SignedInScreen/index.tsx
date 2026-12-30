import { Link } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import { AppShell } from "~/client/shared/components/terminal/AppShell";
import { Button } from "~/client/shared/components/ui/button";
import { useDictionary } from "~/client/shared/hooks/useDictionary";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import { AuthCard } from "~/modules/identity/client/components/AuthCard";

export function SignedInScreen({
  page,
}: {
  page: Extract<keyof Dictionary, "alreadySignedInPage" | "thankYouPage">;
}) {
  const dictionary = useDictionary();
  const t = dictionary[page];

  return (
    <AppShell
      dictionary={dictionary}
      showNavigation={false}
      title={t.windowTitle}
    >
      <AuthCard
        actions={
          <Button
            className="h-11 w-full"
            nativeButton={false}
            render={<Link to="/chat" />}
          >
            {t.openAction}
          </Button>
        }
        footnote={t.footerPrompt}
        heading={t.heading}
        icon={CircleCheck}
        iconClassName="bg-success-soft text-success"
        subtitle={t.subtitle}
      >
        {t.body}
      </AuthCard>
    </AppShell>
  );
}
