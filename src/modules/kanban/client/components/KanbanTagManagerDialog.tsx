import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { type SubmitEventHandler, useState } from "react";
import { ConfirmDialog } from "~/client/shared/components/ConfirmDialog";
import { TerminalResponsiveOverlay } from "~/client/shared/components/terminal/TerminalResponsiveOverlay";
import { Button } from "~/client/shared/components/ui/button";
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "~/client/shared/components/ui/field";
import { Input } from "~/client/shared/components/ui/input";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import type {
  CreateKanbanTagRequestDTO,
  KanbanTagResponseDTO,
  UpdateKanbanTagRequestDTO,
} from "~/modules/kanban/contracts/http/kanban";
import { MAX_KANBAN_TAG_NAME_LENGTH } from "~/modules/kanban/domain/kanban-tag";
import { KanbanTagColor } from "~/modules/kanban/domain/kanban-tag-color";
import { KanbanTagChip, KanbanTagColorPicker } from "./KanbanTagChip";

export function KanbanTagManagerDialog({
  isStale,
  isSubmitting,
  onClose,
  onCreateTag,
  onDeleteTag,
  onUpdateTag,
  open,
  t,
  tags,
}: {
  isStale: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onCreateTag: (
    input: CreateKanbanTagRequestDTO,
  ) => Promise<KanbanTagResponseDTO | undefined>;
  onDeleteTag: (tagId: string) => Promise<boolean>;
  onUpdateTag: (
    tagId: string,
    patch: UpdateKanbanTagRequestDTO,
  ) => Promise<KanbanTagResponseDTO | undefined>;
  open: boolean;
  t: Dictionary["kanbanPage"];
  tags: KanbanTagResponseDTO[];
}) {
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<KanbanTagColor>(KanbanTagColor.Blue);
  const [editingTagId, setEditingTagId] = useState<string | undefined>();
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState<KanbanTagColor>(
    KanbanTagColor.Blue,
  );

  function onOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setEditingTagId(undefined);
      onClose();
    }
  }

  const onCreateSubmit: SubmitEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created = await onCreateTag({ name: trimmed, color: newColor });
    if (!created) return;
    setNewName("");
  };

  function onStartEdit(tag: KanbanTagResponseDTO) {
    setEditingTagId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color);
  }

  function onCancelEdit() {
    setEditingTagId(undefined);
  }

  async function onSaveEdit(tagId: string) {
    const trimmed = editName.trim();
    if (!trimmed) return;
    const updated = await onUpdateTag(tagId, {
      name: trimmed,
      color: editColor,
    });
    if (updated) setEditingTagId(undefined);
  }

  return (
    <TerminalResponsiveOverlay
      bodyClassName="space-y-5"
      closeLabel={t.closeAction}
      description={t.tagsManagerDescription}
      onOpenChange={onOpenChange}
      open={open}
      title={t.tagsManagerTitle}
    >
      <form className="space-y-3" onSubmit={onCreateSubmit}>
        <FieldGroup className="gap-3">
          <Field>
            <FieldLabel htmlFor="kanban-tag-create-name">
              {t.tagNameLabel}
            </FieldLabel>
            <div className="flex gap-2">
              <Input
                id="kanban-tag-create-name"
                maxLength={MAX_KANBAN_TAG_NAME_LENGTH}
                onChange={(event) => setNewName(event.target.value)}
                placeholder={t.tagNamePlaceholder}
                value={newName}
              />
              <Button disabled={isSubmitting || !newName.trim()} type="submit">
                <Plus />
                {t.tagCreateAction}
              </Button>
            </div>
          </Field>
          <Field>
            <FieldLabel>{t.tagColorLabel}</FieldLabel>
            <KanbanTagColorPicker
              label={t.tagColorLabel}
              onChange={setNewColor}
              t={t.tagColors}
              value={newColor}
            />
          </Field>
        </FieldGroup>
      </form>
      <div className="border-border border-t pt-4">
        {tags.length === 0 ? (
          <p className="m-0 py-4 text-center text-muted-foreground text-sm">
            {t.tagsEmpty}
          </p>
        ) : (
          <ul className="m-0 list-none divide-y divide-border overflow-hidden rounded-xl border border-border bg-background p-0">
            {tags.map((tag) => {
              const isEditing = editingTagId === tag.id;
              return (
                <li className="px-3 py-2.5" key={tag.id}>
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2">
                        <Input
                          aria-label={t.tagNameLabel}
                          maxLength={MAX_KANBAN_TAG_NAME_LENGTH}
                          onChange={(event) => setEditName(event.target.value)}
                          value={editName}
                        />
                        <Button
                          aria-label={t.tagSaveAction}
                          disabled={isSubmitting || !editName.trim()}
                          onClick={() => onSaveEdit(tag.id)}
                          size="icon-sm"
                          type="button"
                        >
                          <Check />
                        </Button>
                        <Button
                          aria-label={t.cancelAction}
                          onClick={onCancelEdit}
                          size="icon-sm"
                          type="button"
                          variant="ghost"
                        >
                          <X />
                        </Button>
                      </div>
                      <KanbanTagColorPicker
                        label={t.tagColorLabel}
                        onChange={setEditColor}
                        t={t.tagColors}
                        value={editColor}
                      />
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <KanbanTagChip color={tag.color} name={tag.name} />
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          aria-label={`${t.tagEditAction}: ${tag.name}`}
                          disabled={isSubmitting || isStale}
                          onClick={() => onStartEdit(tag)}
                          size="icon-sm"
                          type="button"
                          variant="ghost"
                        >
                          <Pencil />
                        </Button>
                        <ConfirmDialog
                          cancelLabel={t.cancelAction}
                          confirmLabel={t.tagDeleteAction}
                          description={t.tagDeleteConfirmation}
                          isDisabled={isSubmitting}
                          onConfirm={() => void onDeleteTag(tag.id)}
                          title={t.tagDeleteTitle.replace("{name}", tag.name)}
                          trigger={
                            <Button
                              aria-label={`${t.tagDeleteAction}: ${tag.name}`}
                              className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                              disabled={isSubmitting}
                              size="icon-sm"
                              type="button"
                              variant="ghost"
                            >
                              <Trash2 />
                            </Button>
                          }
                        />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </TerminalResponsiveOverlay>
  );
}
