import { AppShell } from "~/client/shared/components/terminal/AppShell";
import { TerminalPageHeader } from "~/client/shared/components/terminal/TerminalPageHeader";
import { useDictionary } from "~/client/shared/hooks/useDictionary";
import { ArtifactList } from "./ArtifactList";
import { UploadTokenCard } from "./UploadTokenCard";

export function ArtifactsScreen() {
  const dictionary = useDictionary();
  const t = dictionary.artifactsPage;

  return (
    <AppShell
      activePath="/artifacts"
      dictionary={dictionary}
      showLogout
      title={t.windowTitle}
    >
      <TerminalPageHeader heading={t.heading} subtitle={t.subtitle} />
      <ArtifactList />
      <UploadTokenCard />
    </AppShell>
  );
}
