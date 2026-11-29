import {
  Calendar,
  Check,
  Eye,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  type KeyboardEvent,
  type SubmitEventHandler,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  getLocalDateStringOffset,
  toKanbanDueDateInputValue,
  toKanbanDueDateRequestValue,
} from "~/client/modules/kanban/parsers/KanbanDueDate";
import { toggleMarkdownChecklistItem } from "~/client/modules/kanban/parsers/KanbanMarkdown";
import { ConfirmDialog } from "~/client/shared/components/ConfirmDialog";
import { TerminalResponsiveOverlay } from "~/client/shared/components/terminal/TerminalResponsiveOverlay";
import { Button } from "~/client/shared/components/ui/button";
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "~/client/shared/components/ui/field";
import { Input } from "~/client/shared/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/client/shared/components/ui/select";
import { Skeleton } from "~/client/shared/components/ui/skeleton";
import { Textarea } from "~/client/shared/components/ui/textarea";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import type {
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
} from "~/contracts/http/kanban/kanban";
import {
  MAX_KANBAN_CARD_DESCRIPTION_LENGTH,
  MAX_KANBAN_CARD_TITLE_LENGTH,
} from "~/domain/kanban/kanban-card";
import {
  KanbanTagColor,
  type KanbanTagColor as KanbanTagColorType,
} from "~/domain/kanban/kanban-tag-color";
import { KanbanDueBadge } from "./KanbanDueBadge";
import { KanbanMarkdownViewer } from "./KanbanMarkdownViewer";
import { KanbanTagChip, KanbanTagColorPicker } from "./KanbanTagChip";

export interface KanbanCardFormValues {
  title: string;
  description: string;
  dueDate: string | null;
  columnId: string;
  tagIds: string[];
}

interface InitialFormSnapshot {
  title: string;
  description: string;
  dueDate: string;
  columnId: string;
  tagIds: string[];
}

export function KanbanCardDetailDialog({
  card,
  columns,
  defaultColumnId,
  isLoading = false,
  isSubmitting,
  mode = "edit",
  onClose,
  onCreateTag,
  onDelete,
  onSave,
  open,
  t,
  tags,
}: {
  card?: KanbanCardResponseDTO;
  columns: KanbanColumnResponseDTO[];
  defaultColumnId?: string;
  isLoading?: boolean;
  isSubmitting: boolean;
  mode?: "create" | "edit";
  onClose: () => void;
  onCreateTag: (input: {
    name: string;
    color: KanbanTagColorType;
  }) => Promise<KanbanTagResponseDTO | undefined>;
  onDelete?: () => void;
  onSave: (values: KanbanCardFormValues) => void;
  open: boolean;
  t: Dictionary["kanbanPage"];
  tags: KanbanTagResponseDTO[];
}) {
  const prefs = usePrefs();
  const isCreate = mode === "create";
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [columnId, setColumnId] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [isEditingDescription, setIsEditingDescription] = useState(isCreate);
  const [isTagPickerOpen, setIsTagPickerOpen] = useState(false);
  const [isDiscardConfirmOpen, setIsDiscardConfirmOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState<KanbanTagColorType>(
    KanbanTagColor.Blue,
  );
  const [initialSnapshot, setInitialSnapshot] = useState<InitialFormSnapshot>({
    title: "",
    description: "",
    dueDate: "",
    columnId: "",
    tagIds: [],
  });
  const latestCardRef = useRef(card);
  const latestColumnsRef = useRef(columns);
  const latestDefaultColumnIdRef = useRef(defaultColumnId);
  latestCardRef.current = card;
  latestColumnsRef.current = columns;
  latestDefaultColumnIdRef.current = defaultColumnId;

  const now = new Date();
  const showForm = isCreate || Boolean(card);
  const modalTitle = isCreate
    ? t.cardCreateTitle
    : (card?.title ?? t.cardDetailTitle);
  const submitLabel = isCreate ? t.cardCreateAction : t.cardSaveAction;
  const selectedColumn = columns.find((column) => column.id === columnId);
  const tagsById = new Map(tags.map((tag) => [tag.id, tag]));
  const attachedTags = selectedTagIds
    .map((id) => tagsById.get(id))
    .filter((tag): tag is KanbanTagResponseDTO => Boolean(tag));
  const previewDueDate = dueDate ? `${dueDate}T12:00:00.000Z` : undefined;
  const cardId = card?.id;
  const isDirty =
    showForm &&
    (title !== initialSnapshot.title ||
      description !== initialSnapshot.description ||
      dueDate !== initialSnapshot.dueDate ||
      columnId !== initialSnapshot.columnId ||
      !haveSameItems(selectedTagIds, initialSnapshot.tagIds));

  function onRequestClose() {
    if (isDirty) {
      setIsDiscardConfirmOpen(true);
      return;
    }
    onClose();
  }

  function onConfirmDiscard() {
    setIsDiscardConfirmOpen(false);
    onClose();
  }

  function onOpenChange(nextOpen: boolean) {
    if (!nextOpen) onRequestClose();
  }

  function onToggleTag(tagId: string) {
    setSelectedTagIds((current) =>
      current.includes(tagId)
        ? current.filter((id) => id !== tagId)
        : [...current, tagId],
    );
  }

  async function onInlineCreateTag() {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    const created = await onCreateTag({ name: trimmed, color: newTagColor });
    if (!created) return;
    setNewTagName("");
    setSelectedTagIds((current) =>
      current.includes(created.id) ? current : [...current, created.id],
    );
  }

  function onSetQuickDueDate(daysOffset: number) {
    setDueDate(getLocalDateStringOffset(daysOffset, new Date()));
  }

  function onToggleChecklistItem(checkboxIndex: number) {
    setDescription((current) =>
      toggleMarkdownChecklistItem(current, checkboxIndex),
    );
  }

  function submitCurrentValues() {
    if (isSubmitting || !title.trim() || !columnId) return;
    onSave({
      title,
      description,
      dueDate: toKanbanDueDateRequestValue(dueDate),
      columnId,
      tagIds: selectedTagIds,
    });
  }

  const onFormSubmit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    submitCurrentValues();
  };

  function onFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      submitCurrentValues();
    }
  }

  useEffect(() => {
    if (!open) {
      setIsDiscardConfirmOpen(false);
      return;
    }
    setIsTagPickerOpen(false);
    setIsDiscardConfirmOpen(false);
    setNewTagName("");
    if (isCreate) {
      const nextColumnId =
        latestDefaultColumnIdRef.current ??
        latestColumnsRef.current[0]?.id ??
        "";
      setTitle("");
      setDescription("");
      setDueDate("");
      setColumnId(nextColumnId);
      setSelectedTagIds([]);
      setInitialSnapshot({
        title: "",
        description: "",
        dueDate: "",
        columnId: nextColumnId,
        tagIds: [],
      });
      setIsEditingDescription(true);
      return;
    }
    const currentCard = latestCardRef.current;
    if (!currentCard) return;
    const nextDueDate = toKanbanDueDateInputValue(currentCard.dueDate);
    setTitle(currentCard.title);
    setDescription(currentCard.description);
    setDueDate(nextDueDate);
    setColumnId(currentCard.columnId);
    setSelectedTagIds(currentCard.tagIds);
    setInitialSnapshot({
      title: currentCard.title,
      description: currentCard.description,
      dueDate: nextDueDate,
      columnId: currentCard.columnId,
      tagIds: currentCard.tagIds,
    });
    setIsEditingDescription(!currentCard.description.trim());
  }, [open, cardId, isCreate]);

  useEffect(() => {
    if (!open || !isCreate || columnId) return;
    const fallbackColumnId = defaultColumnId ?? columns[0]?.id;
    if (!fallbackColumnId) return;
    setColumnId(fallbackColumnId);
    setInitialSnapshot((current) =>
      current.columnId ? current : { ...current, columnId: fallbackColumnId },
    );
  }, [open, isCreate, columnId, defaultColumnId, columns]);

  return (
    <>
      <TerminalResponsiveOverlay
        bodyClassName="space-y-4"
        closeLabel={t.closeAction}
        description={
          isCreate || !card
            ? t.cardCreateDescription
            : t.cardCreatedOn.replace(
                "{date}",
                new Date(card.createdAt).toLocaleDateString(prefs.locale, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                }),
              )
        }
        footer={
          showForm ? (
            <div className="flex w-full items-center justify-between gap-2">
              {!isCreate && onDelete ? (
                <ConfirmDialog
                  cancelLabel={t.cancelAction}
                  confirmLabel={t.cardDeleteAction}
                  description={t.cardDeleteConfirmation}
                  isDisabled={isSubmitting}
                  onConfirm={onDelete}
                  title={t.cardDeleteTitle.replace("{title}", modalTitle)}
                  trigger={
                    <Button
                      aria-label={t.cardDeleteAction}
                      className="max-sm:px-3"
                      disabled={isSubmitting}
                      type="button"
                      variant="destructive"
                    >
                      <Trash2 />
                      <span className="hidden sm:inline">
                        {t.cardDeleteAction}
                      </span>
                    </Button>
                  }
                />
              ) : (
                <span className="hidden sm:block" />
              )}
              <div className="ml-auto flex items-center gap-2">
                <Button
                  onClick={onRequestClose}
                  type="button"
                  variant="outline"
                >
                  {t.cancelAction}
                </Button>
                <Button
                  disabled={isSubmitting || !title.trim() || !columnId}
                  form="kanban-card-detail-form"
                  type="submit"
                >
                  {submitLabel}
                </Button>
              </div>
            </div>
          ) : undefined
        }
        onOpenChange={onOpenChange}
        open={open}
        title={modalTitle}
      >
        {isLoading ? (
          <div aria-live="polite" className="space-y-3" role="status">
            <span className="sr-only">{t.loading}</span>
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-32 w-full rounded-lg" />
          </div>
        ) : !showForm ? (
          <p className="m-0 py-6 text-center text-muted-foreground text-sm">
            {t.cardNotFound}
          </p>
        ) : (
          <form
            className="space-y-4"
            id="kanban-card-detail-form"
            onKeyDown={onFormKeyDown}
            onSubmit={onFormSubmit}
          >
            <FieldGroup className="gap-4">
              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_12rem]">
                <Field>
                  <FieldLabel htmlFor="kanban-card-title">
                    {t.cardTitleLabel}
                  </FieldLabel>
                  <Input
                    id="kanban-card-title"
                    maxLength={MAX_KANBAN_CARD_TITLE_LENGTH}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={t.cardTitlePlaceholder}
                    value={title}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="kanban-card-column">
                    {t.cardColumnLabel}
                  </FieldLabel>
                  <Select
                    onValueChange={(value) => {
                      if (value) setColumnId(value);
                    }}
                    value={columnId}
                  >
                    <SelectTrigger className="w-full" id="kanban-card-column">
                      <SelectValue>{selectedColumn?.name ?? ""}</SelectValue>
                    </SelectTrigger>
                    <SelectContent align="start">
                      {columns.map((column) => (
                        <SelectItem key={column.id} value={column.id}>
                          {column.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Field>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel>
                    <Tag className="size-3.5 text-muted-foreground" />
                    {t.cardTagsLabel}
                  </FieldLabel>
                  <Button
                    aria-expanded={isTagPickerOpen}
                    onClick={() => setIsTagPickerOpen((current) => !current)}
                    size="xs"
                    type="button"
                    variant="outline"
                  >
                    <Plus />
                    {t.cardAddTag}
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {attachedTags.length === 0 ? (
                    <span className="text-muted-foreground text-xs">
                      {t.cardNoTags}
                    </span>
                  ) : (
                    attachedTags.map((tag) => (
                      <KanbanTagChip
                        color={tag.color}
                        key={tag.id}
                        name={tag.name}
                        onRemove={() => onToggleTag(tag.id)}
                        removeLabel={t.removeTagAction.replace(
                          "{name}",
                          tag.name,
                        )}
                      />
                    ))
                  )}
                </div>
                {isTagPickerOpen && (
                  <div className="mt-2 space-y-3 rounded-lg border border-border bg-background p-3">
                    {tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {tags.map((tag) => {
                          const isAttached = selectedTagIds.includes(tag.id);
                          return (
                            <KanbanTagChip
                              color={tag.color}
                              isSelected={isAttached}
                              key={tag.id}
                              name={tag.name}
                              onClick={() => onToggleTag(tag.id)}
                            />
                          );
                        })}
                      </div>
                    )}
                    <div className="space-y-2 border-border border-t pt-2.5">
                      <div className="flex gap-2">
                        <Input
                          aria-label={t.tagNameLabel}
                          maxLength={40}
                          onChange={(event) =>
                            setNewTagName(event.target.value)
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              void onInlineCreateTag();
                            }
                          }}
                          placeholder={t.tagNamePlaceholder}
                          value={newTagName}
                        />
                        <Button
                          disabled={isSubmitting || !newTagName.trim()}
                          onClick={() => void onInlineCreateTag()}
                          size="sm"
                          type="button"
                          variant="secondary"
                        >
                          <Check />
                          {t.tagCreateAction}
                        </Button>
                      </div>
                      <KanbanTagColorPicker
                        label={t.tagColorLabel}
                        onChange={setNewTagColor}
                        t={t.tagColors}
                        value={newTagColor}
                      />
                    </div>
                  </div>
                )}
              </Field>
              <Field>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <FieldLabel htmlFor="kanban-card-due-date">
                    <Calendar className="size-3.5 text-muted-foreground" />
                    {t.cardDueDateLabel}
                  </FieldLabel>
                  {previewDueDate && (
                    <KanbanDueBadge
                      dueDate={previewDueDate}
                      locale={prefs.locale}
                      now={now}
                      t={t}
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="w-full sm:w-48"
                    id="kanban-card-due-date"
                    onChange={(event) => setDueDate(event.target.value)}
                    type="date"
                    value={dueDate}
                  />
                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      onClick={() => onSetQuickDueDate(0)}
                      size="xs"
                      type="button"
                      variant="outline"
                    >
                      {t.dueQuickToday}
                    </Button>
                    <Button
                      onClick={() => onSetQuickDueDate(1)}
                      size="xs"
                      type="button"
                      variant="outline"
                    >
                      {t.dueQuickTomorrow}
                    </Button>
                    <Button
                      onClick={() => onSetQuickDueDate(3)}
                      size="xs"
                      type="button"
                      variant="outline"
                    >
                      {t.dueQuickThreeDays}
                    </Button>
                    <Button
                      onClick={() => onSetQuickDueDate(7)}
                      size="xs"
                      type="button"
                      variant="outline"
                    >
                      {t.dueQuickNextWeek}
                    </Button>
                    {dueDate && (
                      <Button
                        aria-label={t.dueClear}
                        onClick={() => setDueDate("")}
                        size="xs"
                        type="button"
                        variant="ghost"
                      >
                        <X />
                        {t.dueClear}
                      </Button>
                    )}
                  </div>
                </div>
              </Field>
              <Field>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="kanban-card-description">
                    {t.cardDescriptionLabel}
                  </FieldLabel>
                  <Button
                    onClick={() =>
                      setIsEditingDescription((current) => !current)
                    }
                    size="xs"
                    type="button"
                    variant="outline"
                  >
                    {isEditingDescription ? (
                      <>
                        <Eye />
                        {t.cardPreviewDescription}
                      </>
                    ) : (
                      <>
                        <Pencil />
                        {t.cardEditDescription}
                      </>
                    )}
                  </Button>
                </div>
                {isEditingDescription ? (
                  <div className="space-y-1.5">
                    <Textarea
                      className="min-h-40 font-sans"
                      id="kanban-card-description"
                      maxLength={MAX_KANBAN_CARD_DESCRIPTION_LENGTH}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder={t.cardDescriptionPlaceholder}
                      value={description}
                    />
                    <p className="m-0 text-muted-foreground text-xs">
                      {t.cardMarkdownHint}
                    </p>
                  </div>
                ) : (
                  <div className="relative rounded-lg border border-border bg-background p-3.5 transition-colors hover:border-brand/40">
                    <button
                      aria-label={t.cardEditDescriptionArea}
                      className="absolute inset-0 cursor-text rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => setIsEditingDescription(true)}
                      type="button"
                    />
                    <div className="pointer-events-none relative z-10 [&_a]:pointer-events-auto [&_input]:pointer-events-auto">
                      <KanbanMarkdownViewer
                        emptyLabel={t.cardDescriptionEmpty}
                        markdown={description}
                        onToggleCheckbox={onToggleChecklistItem}
                        opensInNewTabLabel={t.opensInNewTab}
                      />
                    </div>
                  </div>
                )}
              </Field>
            </FieldGroup>
          </form>
        )}
      </TerminalResponsiveOverlay>
      <ConfirmDialog
        cancelLabel={t.keepEditingAction}
        confirmLabel={t.discardAction}
        description={t.discardChangesDescription}
        isDestructive={false}
        onConfirm={onConfirmDiscard}
        onOpenChange={setIsDiscardConfirmOpen}
        open={isDiscardConfirmOpen}
        title={t.discardChangesTitle}
      />
    </>
  );
}

function haveSameItems(first: string[], second: string[]): boolean {
  if (first.length !== second.length) return false;
  const firstSorted = [...first].sort();
  const secondSorted = [...second].sort();
  return firstSorted.every((item, index) => item === secondSorted[index]);
}
