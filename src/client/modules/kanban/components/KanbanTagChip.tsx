import { Check, X } from "lucide-react";
import { cn } from "~/client/shared/components/ui/lib/utils";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import {
  KANBAN_TAG_COLORS,
  type KanbanTagColor,
} from "~/domain/kanban/kanban-tag-color";

const tagPillStyles: Record<KanbanTagColor, string> = {
  neutral: "border-border bg-card text-foreground",
  blue: "border-info/45 bg-card text-foreground",
  green: "border-success/45 bg-card text-foreground",
  amber: "border-tag-amber/45 bg-card text-foreground",
  red: "border-destructive/45 bg-card text-foreground",
  teal: "border-hint/45 bg-card text-foreground",
  purple: "border-tag-purple/45 bg-card text-foreground",
};

const tagSwatchStyles: Record<KanbanTagColor, string> = {
  neutral: "bg-muted-foreground",
  blue: "bg-info",
  green: "bg-success",
  amber: "bg-tag-amber",
  red: "bg-destructive",
  teal: "bg-hint",
  purple: "bg-tag-purple",
};

export function KanbanTagChip({
  color,
  isSelected,
  name,
  onClick,
  onRemove,
  removeLabel,
  size = "sm",
}: {
  color: KanbanTagColor;
  isSelected?: boolean;
  name: string;
  onClick?: () => void;
  onRemove?: () => void;
  removeLabel?: string;
  size?: "xs" | "sm";
}) {
  const baseClassName = cn(
    "inline-flex max-w-full items-center gap-1.5 rounded-md border font-medium text-xs leading-tight transition-all",
    size === "xs" ? "px-1.5 py-0.5" : "px-2 py-0.5",
    tagPillStyles[color],
  );
  const dot = (
    <span
      aria-hidden="true"
      className={cn(
        "shrink-0 rounded-full",
        size === "xs" ? "size-2" : "size-2.5",
        tagSwatchStyles[color],
      )}
    />
  );

  if (onClick) {
    return (
      <button
        aria-pressed={isSelected}
        className={cn(
          baseClassName,
          "h-11 pointer-fine:h-7 shrink-0 cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          isSelected
            ? "border-brand bg-brand-soft text-brand-text ring-1 ring-brand/45"
            : "hover:border-brand/50 hover:bg-muted",
        )}
        onClick={onClick}
        type="button"
      >
        {dot}
        <span className="truncate">{name}</span>
        {isSelected && <Check className="size-3 shrink-0" aria-hidden="true" />}
      </button>
    );
  }

  return (
    <span className={baseClassName}>
      {dot}
      <span className="truncate">{name}</span>
      {onRemove && (
        <button
          aria-label={removeLabel ?? name}
          className="relative -mr-0.5 inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm outline-none after:absolute after:-inset-2.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring pointer-fine:after:inset-0"
          onClick={onRemove}
          type="button"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

export function KanbanTagColorPicker({
  label,
  onChange,
  t,
  value,
}: {
  label: string;
  onChange: (color: KanbanTagColor) => void;
  t: Dictionary["kanbanPage"]["tagColors"];
  value: KanbanTagColor;
}) {
  return (
    <fieldset
      aria-label={label}
      className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0"
    >
      {KANBAN_TAG_COLORS.map((color) => {
        const isSelected = value === color;
        return (
          <button
            aria-label={t[color]}
            aria-pressed={isSelected}
            className={cn(
              "inline-flex size-11 pointer-fine:size-7 cursor-pointer items-center justify-center rounded-md border bg-background outline-none transition-all focus-visible:ring-3 focus-visible:ring-ring/50",
              isSelected
                ? "border-brand ring-2 ring-brand/45"
                : "border-border hover:border-muted-foreground/60",
            )}
            key={color}
            onClick={() => onChange(color)}
            title={t[color]}
            type="button"
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-4 items-center justify-center rounded-full",
                tagSwatchStyles[color],
              )}
            >
              {isSelected && (
                <span className="size-1.5 rounded-full bg-background" />
              )}
            </span>
          </button>
        );
      })}
    </fieldset>
  );
}
