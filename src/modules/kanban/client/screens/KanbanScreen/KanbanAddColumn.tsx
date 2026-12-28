import { Plus, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Button } from "~/client/shared/components/ui/button";
import { Input } from "~/client/shared/components/ui/input";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import { MAX_KANBAN_COLUMN_NAME_LENGTH } from "~/modules/kanban/domain/kanban-column";

export function KanbanAddColumn({
  isOpen,
  isSubmitting,
  onCreateColumn,
  onSetOpen,
  t,
}: {
  isOpen: boolean;
  isSubmitting: boolean;
  onCreateColumn: (name: string) => Promise<boolean>;
  onSetOpen: (open: boolean) => void;
  t: Dictionary["kanbanPage"];
}) {
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function onClose() {
    setName("");
    onSetOpen(false);
  }

  async function onSubmit() {
    const trimmed = name.trim();
    if (!trimmed || isSubmitting) return;
    const isCreated = await onCreateColumn(trimmed);
    if (isCreated) onClose();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      void onSubmit();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  }

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  return (
    <div className="w-72 shrink-0 snap-start">
      {isOpen ? (
        <div className="space-y-2 rounded-xl border border-brand/45 bg-card p-3">
          <Input
            aria-label={t.addColumnPlaceholder}
            maxLength={MAX_KANBAN_COLUMN_NAME_LENGTH}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t.addColumnPlaceholder}
            ref={inputRef}
            value={name}
          />
          <div className="flex items-center gap-1.5">
            <Button
              disabled={isSubmitting || !name.trim()}
              onClick={() => void onSubmit()}
              size="sm"
              type="button"
            >
              {t.addColumnConfirm}
            </Button>
            <Button
              aria-label={t.cancelAction}
              onClick={onClose}
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <X />
            </Button>
          </div>
        </div>
      ) : (
        <Button
          className="h-11 w-full justify-start rounded-xl border border-border border-dashed bg-card px-3.5 text-muted-foreground hover:border-brand/40 hover:bg-muted hover:text-foreground"
          onClick={() => onSetOpen(true)}
          type="button"
          variant="ghost"
        >
          <Plus />
          {t.addColumnAction}
        </Button>
      )}
    </div>
  );
}
