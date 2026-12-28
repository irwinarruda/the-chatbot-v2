import { Send, Trash2 } from "lucide-react";
import { Button } from "~/client/shared/components/ui/button";
import { Card, CardContent } from "~/client/shared/components/ui/card";
import { useDictionary } from "~/client/shared/hooks/useDictionary";
import { useApp } from "~/client/shared/stores/app";
import { formatClock } from "~/client/shared/utils/formatClock";

export function RecordingBar() {
  const { chatPage: t } = useDictionary();
  const recordingDuration = useApp((s) => s.recordingDuration);
  const stopRecording = useApp((s) => s.stopRecording);

  return (
    <Card
      size="sm"
      className="mx-auto w-full max-w-2xl gap-0 rounded-xl border-destructive-line bg-background/90 py-0 shadow-scrim/10 shadow-sm"
    >
      <CardContent className="flex flex-wrap items-center gap-2.5 px-3 py-3">
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full bg-destructive motion-safe:animate-blink"
        />
        <span
          role="timer"
          aria-live="off"
          className="min-w-32 flex-1 font-mono text-destructive text-sm tabular-nums"
        >
          {t.recording} {formatClock(recordingDuration)}
        </span>
        <Button
          type="button"
          onClick={() => stopRecording(false)}
          variant="outline"
          className="rounded-lg border-border bg-transparent font-mono text-muted-foreground text-sm shadow-none hover:border-destructive-line hover:bg-destructive-soft hover:text-destructive"
        >
          <Trash2 className="size-3.5" />
          {t.cancelRecording}
        </Button>
        <Button
          type="button"
          onClick={() => stopRecording(true)}
          variant="destructive"
          className="rounded-lg border border-destructive-line font-mono text-sm shadow-none hover:border-destructive"
        >
          <Send className="size-3.5" />
          {t.sendRecording}
        </Button>
      </CardContent>
    </Card>
  );
}
