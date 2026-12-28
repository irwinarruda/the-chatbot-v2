import { Link } from "@tanstack/react-router";
import {
  Check,
  Ellipsis,
  Globe2,
  Link2,
  LockKeyhole,
  PanelsTopLeft,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { ConfirmDialog } from "~/client/shared/components/ConfirmDialog";
import { ListEmptyState } from "~/client/shared/components/ListEmptyState";
import { Alert, AlertDescription } from "~/client/shared/components/ui/alert";
import { Button } from "~/client/shared/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/client/shared/components/ui/dropdown-menu";
import { Skeleton } from "~/client/shared/components/ui/skeleton";
import {
  type ApiError,
  clientError,
  clientErrorMessage,
} from "~/client/shared/error/ApiError";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import type { ArtifactDTO } from "~/modules/artifacts/contracts/http/artifact";
import { toArtifactUrl } from "~/modules/artifacts/contracts/http/artifact-mapper";
import { ArtifactVisibility } from "~/modules/artifacts/domain/artifact-visibility";

export function ArtifactList() {
  const prefs = usePrefs();
  const [copiedId, setCopiedId] = useState<string>();
  const [deletingArtifact, setDeletingArtifact] = useState<ArtifactDTO>();
  const artifacts = useApp((state) => state.artifacts);
  const isLoading = useApp(
    (state) => state.isArtifactsLoading && state.artifacts.length === 0,
  );
  const isSubmitting = useApp((state) => state.isArtifactSubmitting);
  const artifactError = useApp((state) => state.artifactError);
  const loadArtifacts = useApp((state) => state.loadArtifacts);
  const toggleArtifactVisibility = useApp(
    (state) => state.toggleArtifactVisibility,
  );
  const deleteArtifact = useApp((state) => state.deleteArtifact);
  const [copyError, setCopyError] = useState<"copy" | ApiError>();
  const t = getDictionary(prefs.locale).artifactsPage;
  const errorMessage = clientErrorMessage(copyError ?? artifactError, {
    loading: t.errorLoading,
    saving: t.errorSaving,
    deleting: t.errorDeleting,
    copy: t.errorCopy,
  });

  async function onShareLinkCopy(artifactId: string) {
    try {
      await navigator.clipboard.writeText(
        toArtifactUrl(artifactId, window.location.origin),
      );
      setCopiedId(artifactId);
      window.setTimeout(() => setCopiedId(undefined), 2000);
    } catch (error) {
      setCopyError(clientError(error, "copy"));
    }
  }

  async function onArtifactVisibilityToggle(artifact: ArtifactDTO) {
    setCopyError(undefined);
    await toggleArtifactVisibility(artifact);
  }

  async function onArtifactDelete(artifact: ArtifactDTO) {
    if (isSubmitting) return;
    setCopyError(undefined);
    await deleteArtifact(artifact.id);
  }

  useEffect(() => {
    void loadArtifacts();
  }, []);

  return (
    <>
      {errorMessage && (
        <Alert className="mb-4" variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}
      <h2 className="mb-2 flex items-center gap-2 font-medium text-foreground text-sm">
        {t.listLabel}
        {!isLoading && (
          <span className="font-normal text-muted-foreground">
            {artifacts.length}
          </span>
        )}
      </h2>
      {isLoading && (
        <div aria-busy="true" aria-live="polite" className="space-y-2">
          <span className="sr-only">{t.loading}</span>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}
      {artifacts.length > 0 && (
        <ul
          aria-busy={isSubmitting}
          className="m-0 list-none divide-y divide-border overflow-hidden rounded-xl border border-border bg-card p-0"
        >
          {artifacts.map((artifact) => {
            const isPublic = artifact.visibility === ArtifactVisibility.Public;
            return (
              <li
                key={artifact.id}
                className="relative flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 transition-colors hover:bg-muted/60"
              >
                <PanelsTopLeft className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <Link
                    className="block truncate font-medium text-foreground text-sm outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                    params={{ artifactId: artifact.id }}
                    to="/a/$artifactId"
                  >
                    {artifact.title}
                  </Link>
                  <p className="m-0 flex items-center gap-1.5 text-muted-foreground text-xs">
                    {isPublic ? (
                      <Globe2 className="size-3" />
                    ) : (
                      <LockKeyhole className="size-3" />
                    )}
                    <span>{isPublic ? t.publicLabel : t.privateLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>v{artifact.version}</span>
                    <span aria-hidden="true">·</span>
                    <time dateTime={artifact.updatedAt}>
                      {new Date(artifact.updatedAt).toLocaleDateString(
                        prefs.locale,
                        { month: "short", day: "numeric", year: "numeric" },
                      )}
                    </time>
                  </p>
                </div>
                <div className="relative z-10 hidden shrink-0 items-center gap-1 sm:flex">
                  {isPublic ? (
                    <Button
                      aria-label={t.copyLinkAction}
                      onClick={() => onShareLinkCopy(artifact.id)}
                      size="sm"
                      type="button"
                      variant="ghost"
                      className="text-muted-foreground"
                    >
                      {copiedId === artifact.id ? (
                        <Check className="text-success" />
                      ) : (
                        <Link2 />
                      )}
                      <span className="hidden sm:inline" aria-live="polite">
                        {copiedId === artifact.id
                          ? t.copiedAction
                          : t.copyLinkAction}
                      </span>
                      <span className="sr-only sm:hidden">
                        {t.copyLinkAction}
                      </span>
                    </Button>
                  ) : (
                    <Button
                      disabled={isSubmitting}
                      onClick={() => onArtifactVisibilityToggle(artifact)}
                      size="sm"
                      type="button"
                      variant="ghost"
                      className="text-muted-foreground"
                    >
                      <Globe2 />
                      {t.makePublicAction}
                    </Button>
                  )}
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        aria-label={t.moreActions}
                        className="relative z-10 text-muted-foreground"
                        size="icon-sm"
                        type="button"
                        variant="ghost"
                      />
                    }
                  >
                    <Ellipsis />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem
                      className="sm:hidden"
                      onClick={() => onShareLinkCopy(artifact.id)}
                    >
                      <Link2 />
                      {t.copyLinkAction}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={isSubmitting}
                      onClick={() => onArtifactVisibilityToggle(artifact)}
                    >
                      {isPublic ? <LockKeyhole /> : <Globe2 />}
                      {isPublic ? t.makePrivateAction : t.makePublicAction}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      disabled={isSubmitting}
                      onClick={() => setDeletingArtifact(artifact)}
                      variant="destructive"
                    >
                      <Trash2 />
                      {t.deleteAction}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}
      {!isLoading && artifacts.length === 0 && (
        <ListEmptyState icon={PanelsTopLeft} title={t.emptyState} />
      )}
      <ConfirmDialog
        cancelLabel={t.cancelAction}
        confirmLabel={t.deleteAction}
        description={t.deleteConfirmation}
        isDisabled={isSubmitting}
        onConfirm={() => {
          if (deletingArtifact) void onArtifactDelete(deletingArtifact);
          setDeletingArtifact(undefined);
        }}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDeletingArtifact(undefined);
        }}
        open={deletingArtifact !== undefined}
        title={t.deleteTitle.replace("{name}", deletingArtifact?.title ?? "")}
      />
    </>
  );
}
