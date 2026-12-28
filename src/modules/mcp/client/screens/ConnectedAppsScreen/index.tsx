import { Plug, TriangleAlert, Unplug } from "lucide-react";
import { useEffect } from "react";
import { ConfirmDialog } from "~/client/shared/components/ConfirmDialog";
import { ListEmptyState } from "~/client/shared/components/ListEmptyState";
import { AppShell } from "~/client/shared/components/terminal/AppShell";
import { TerminalPageHeader } from "~/client/shared/components/terminal/TerminalPageHeader";
import { Alert, AlertDescription } from "~/client/shared/components/ui/alert";
import { Badge } from "~/client/shared/components/ui/badge";
import { Button } from "~/client/shared/components/ui/button";
import { Skeleton } from "~/client/shared/components/ui/skeleton";
import { clientErrorMessage } from "~/client/shared/error/ApiError";
import { useDictionary } from "~/client/shared/hooks/useDictionary";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { useApp } from "~/client/shared/stores/app";
import {
  isTrustedRedirectHost,
  MAX_CONNECTION_DAYS,
} from "~/modules/mcp/domain/oauth-connection";

export function ConnectedAppsScreen() {
  const dictionary = useDictionary();
  const prefs = usePrefs();
  const t = dictionary.connectedAppsPage;
  const apps = useApp((state) => state.connectedApps);
  const isRevoking = useApp((state) => state.isConnectedAppRevoking);
  const error = useApp((state) => state.connectedAppError);
  const loadConnectedApps = useApp((state) => state.loadConnectedApps);
  const revokeConnectedApp = useApp((state) => state.revokeConnectedApp);
  const errorMessage = clientErrorMessage(error, {
    loading: t.errorLoading,
    revoking: t.errorRevoking,
  });

  function formatDate(instant: string) {
    return new Date(instant).toLocaleDateString(prefs.locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  useEffect(() => {
    void loadConnectedApps();
  }, []);

  return (
    <AppShell
      activePath="/connected-apps"
      dictionary={dictionary}
      showLogout
      title={t.windowTitle}
    >
      <TerminalPageHeader
        heading={t.heading}
        subtitle={t.subtitle.replace("{days}", String(MAX_CONNECTION_DAYS))}
      />
      {errorMessage && (
        <Alert className="mb-4" variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}
      {!apps && !error && (
        <div className="space-y-2" role="status">
          <span className="sr-only">{t.loading}</span>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      )}
      {apps?.length === 0 && (
        <ListEmptyState
          description={t.emptyDescription}
          icon={Plug}
          title={t.emptyTitle}
        />
      )}
      {apps && apps.length > 0 && (
        <ul
          aria-busy={isRevoking}
          aria-label={t.heading}
          className="m-0 list-none divide-y divide-border overflow-hidden rounded-xl border border-border bg-card p-0"
        >
          {apps.map((app) => {
            const name = app.name ?? t.unknownApp;
            return (
              <li
                className="flex flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3"
                key={app.clientId}
              >
                <Plug
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="m-0 break-words font-medium text-foreground text-sm">
                    {name}
                  </p>
                  <ul className="m-0 list-none space-y-1 p-0">
                    {app.redirectHosts.map((host) => (
                      <li
                        className="flex flex-wrap items-center gap-x-2 gap-y-1 text-foreground text-sm"
                        key={host}
                      >
                        <span className="break-all">{host}</span>
                        {!isTrustedRedirectHost(host) && (
                          <Badge variant="warning">
                            <TriangleAlert aria-hidden="true" />
                            {t.untrustedHost}
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                  <p className="m-0 text-muted-foreground text-xs">
                    {t.activity
                      .replace("{connected}", formatDate(app.connectedAt))
                      .replace("{active}", formatDate(app.lastActiveAt))}
                  </p>
                </div>
                <ConfirmDialog
                  cancelLabel={t.cancelAction}
                  confirmLabel={t.revokeAction}
                  description={t.revokeDescription}
                  isDisabled={isRevoking}
                  onConfirm={() => void revokeConnectedApp(app.clientId)}
                  title={t.revokeTitle.replace("{name}", () => name)}
                  trigger={
                    <Button
                      aria-label={t.revokeLabel.replace("{name}", () => name)}
                      disabled={isRevoking}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      <Unplug />
                      {t.revokeAction}
                    </Button>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}
