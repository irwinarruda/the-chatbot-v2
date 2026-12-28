import { Link } from "@tanstack/react-router";
import {
  Check,
  Kanban,
  ListTodo,
  NotebookPen,
  PanelsTopLeft,
  ReceiptText,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { useEffect } from "react";
import { AppShell } from "~/client/shared/components/terminal/AppShell";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "~/client/shared/components/ui/alert";
import { Button } from "~/client/shared/components/ui/button";
import { Skeleton } from "~/client/shared/components/ui/skeleton";
import { useDictionary } from "~/client/shared/hooks/useDictionary";
import { useApp } from "~/client/shared/stores/app";
import { AuthCard } from "~/modules/identity/client/components/AuthCard";
import type { OAuthConsentDecision } from "~/modules/mcp/contracts/http/oauth";
import { isTrustedRedirectHost } from "~/modules/mcp/domain/oauth-connection";

const AccessItems = [
  { key: "accessCashFlow", icon: Wallet },
  { key: "accessBills", icon: ReceiptText },
  { key: "accessNotes", icon: NotebookPen },
  { key: "accessTodos", icon: ListTodo },
  { key: "accessKanban", icon: Kanban },
  { key: "accessArtifacts", icon: PanelsTopLeft },
] as const;

export function OAuthConsentScreen({
  authorizationQuery,
}: {
  authorizationQuery: string;
}) {
  const dictionary = useDictionary();
  const t = dictionary.oauthConsentPage;
  const prompt = useApp((state) => state.consentPrompt);
  const redirectUrl = useApp((state) => state.consentRedirectUrl);
  const isLoading = useApp((state) => state.isConsentLoading);
  const isDeciding = useApp((state) => state.isConsentDeciding);
  const error = useApp((state) => state.consentError);
  const loadConsent = useApp((state) => state.loadConsent);
  const decideConsent = useApp((state) => state.decideConsent);
  const resetConsent = useApp((state) => state.resetConsent);
  const isHostTrusted = prompt && isTrustedRedirectHost(prompt.redirectHost);

  useEffect(() => {
    void loadConsent(authorizationQuery);
    return resetConsent;
  }, [authorizationQuery]);

  useEffect(() => {
    if (redirectUrl) window.location.replace(redirectUrl);
  }, [redirectUrl]);

  function onDecide(decision: OAuthConsentDecision) {
    return () => void decideConsent(authorizationQuery, decision);
  }

  return (
    <AppShell
      dictionary={dictionary}
      showNavigation={false}
      title={t.windowTitle}
    >
      {isLoading && (
        <AuthCard heading={t.heading} icon={ShieldCheck}>
          <div role="status" className="space-y-2">
            <span className="sr-only">{t.loadingLabel}</span>
            <Skeleton className="mx-auto h-4 w-5/6" />
            <Skeleton className="mx-auto h-4 w-2/3" />
            <Skeleton className="mx-auto mt-4 h-24 w-full" />
          </div>
        </AuthCard>
      )}
      {!isLoading && !prompt && (
        <AuthCard
          actions={
            <Button
              className="h-11 w-full"
              nativeButton={false}
              render={<Link to="/" />}
              variant="ghost"
            >
              {t.homeAction}
            </Button>
          }
          heading={t.errorHeading}
          icon={ShieldAlert}
          iconClassName="bg-warning-soft text-warning"
        >
          {t.errorLoading}
        </AuthCard>
      )}
      {!isLoading && prompt && (
        <AuthCard
          actions={
            <>
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{t.errorDeciding}</AlertDescription>
                </Alert>
              )}
              <Button
                className="h-11 w-full"
                disabled={isDeciding}
                onClick={onDecide("approve")}
                type="button"
                variant={isHostTrusted ? "default" : "destructive"}
              >
                {redirectUrl ? t.redirectingAction : t.allowAction}
              </Button>
              <Button
                className="h-11 w-full"
                disabled={isDeciding}
                onClick={onDecide("deny")}
                type="button"
                variant="ghost"
              >
                {t.denyAction}
              </Button>
            </>
          }
          heading={t.heading}
          icon={ShieldCheck}
        >
          <dl className="m-0 grid gap-3 rounded-xl border border-border bg-background p-3 text-left">
            {[
              [t.appLabel, prompt.clientName ?? t.unknownClient],
              [t.hostLabel, prompt.redirectHost],
              [t.accountLabel, prompt.userEmail],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground text-xs">{label}</dt>
                <dd className="wrap-anywhere m-0 font-semibold text-base text-foreground">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {!isHostTrusted && (
            <Alert className="mt-3" variant="warning">
              <TriangleAlert />
              <AlertTitle>{t.untrustedHostTitle}</AlertTitle>
              <AlertDescription>{t.untrustedHostDescription}</AlertDescription>
            </Alert>
          )}
          <p className="m-0 mt-4 text-left">{t.intro}</p>
          <ul className="m-0 mt-2 grid list-none gap-2 rounded-xl border border-border bg-background p-3 text-left">
            {AccessItems.map(({ key, icon: Icon }) => (
              <li
                className="flex items-center gap-3 text-foreground text-sm"
                key={key}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-text">
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">{t[key]}</span>
                <Check
                  className="size-4 shrink-0 text-success"
                  aria-hidden="true"
                />
              </li>
            ))}
          </ul>
        </AuthCard>
      )}
    </AppShell>
  );
}
