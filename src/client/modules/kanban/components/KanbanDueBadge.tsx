import { AlertCircle, Calendar, CalendarClock, Clock } from "lucide-react";
import {
  getKanbanDueStatus,
  KanbanDueUrgency,
} from "~/client/modules/kanban/parsers/KanbanDueDate";
import { Badge } from "~/client/shared/components/ui/badge";
import { cn } from "~/client/shared/components/ui/lib/utils";
import type { Dictionary, Locale } from "~/client/shared/i18n/dictionary";

const dueDateFormatOptions: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
};
const dueDateFormatters = {
  "pt-BR": new Intl.DateTimeFormat("pt-BR", dueDateFormatOptions),
  "en-US": new Intl.DateTimeFormat("en-US", dueDateFormatOptions),
};

const urgencyAccentClasses: Record<KanbanDueUrgency, string> = {
  [KanbanDueUrgency.Overdue]: "border-l-2 border-l-destructive",
  [KanbanDueUrgency.Today]: "border-l-2 border-l-warning",
  [KanbanDueUrgency.Tomorrow]: "border-l-2 border-l-warning",
  [KanbanDueUrgency.Soon]: "border-l-2 border-l-warning/60",
  [KanbanDueUrgency.Upcoming]: "",
};

export function getKanbanCardDueAccentClass(
  dueDate?: string,
  now: Date = new Date(),
): string {
  if (!dueDate) return "";
  const { urgency } = getKanbanDueStatus(dueDate, now);
  return urgencyAccentClasses[urgency];
}

export function KanbanDueBadge({
  dueDate,
  locale,
  now,
  t,
}: {
  dueDate: string;
  locale: Locale;
  now?: Date;
  t: Dictionary["kanbanPage"];
}) {
  const referenceNow = now ?? new Date();
  const { urgency, daysUntil } = getKanbanDueStatus(dueDate, referenceNow);
  const dateLocale = locale === "pt-BR" ? "pt-BR" : "en-US";
  const formattedDate = dueDateFormatters[dateLocale].format(new Date(dueDate));
  const label = getDueLabel(urgency, daysUntil, formattedDate, t);
  const variant = getDueVariant(urgency);

  return (
    <Badge
      className={cn(
        "h-auto gap-1 px-1.5 py-0.5 text-xs leading-tight",
        urgency === KanbanDueUrgency.Upcoming &&
          "border-border bg-muted text-muted-foreground",
      )}
      variant={variant}
    >
      {urgency === KanbanDueUrgency.Overdue && (
        <AlertCircle aria-hidden="true" className="size-3 shrink-0" />
      )}
      {(urgency === KanbanDueUrgency.Today ||
        urgency === KanbanDueUrgency.Tomorrow) && (
        <Clock aria-hidden="true" className="size-3 shrink-0" />
      )}
      {urgency === KanbanDueUrgency.Soon && (
        <CalendarClock aria-hidden="true" className="size-3 shrink-0" />
      )}
      {urgency === KanbanDueUrgency.Upcoming && (
        <Calendar aria-hidden="true" className="size-3 shrink-0" />
      )}
      <time dateTime={dueDate}>{label}</time>
    </Badge>
  );
}

function getDueLabel(
  urgency: KanbanDueUrgency,
  daysUntil: number,
  formattedDate: string,
  t: Dictionary["kanbanPage"],
): string {
  if (urgency === KanbanDueUrgency.Overdue) {
    return t.dueOverdue.replace("{date}", formattedDate);
  }
  if (urgency === KanbanDueUrgency.Today) return t.dueToday;
  if (urgency === KanbanDueUrgency.Tomorrow) return t.dueTomorrow;
  if (urgency === KanbanDueUrgency.Soon) {
    return t.dueInDays.replace("{days}", String(daysUntil));
  }
  return formattedDate;
}

function getDueVariant(
  urgency: KanbanDueUrgency,
): "destructive" | "warning" | "outline" {
  if (urgency === KanbanDueUrgency.Overdue) return "destructive";
  if (
    urgency === KanbanDueUrgency.Today ||
    urgency === KanbanDueUrgency.Tomorrow ||
    urgency === KanbanDueUrgency.Soon
  ) {
    return "warning";
  }
  return "outline";
}
