import {
  AlertCircle,
  Calendar,
  Check,
  Eye,
  LoaderCircle,
  Pencil,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  type KeyboardEvent,
  type SubmitEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { ConfirmDialog } from "~/client/shared/components/ConfirmDialog";
import { TerminalResponsiveOverlay } from "~/client/shared/components/terminal/TerminalResponsiveOverlay";
import { Button } from "~/client/shared/components/ui/button";
import {
  Field,
  FieldError,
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
import {
  getLocalDateStringOffset,
  isKanbanDueDateValid,
  toKanbanDueDateInputValue,
  toKanbanDueDateRequestValue,
} from "~/modules/kanban/client/parsers/KanbanDueDate";
import { toggleMarkdownChecklistItem } from "~/modules/kanban/client/parsers/KanbanMarkdown";
import type {
  CreateKanbanTagRequestDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
} from "~/modules/kanban/contracts/http/kanban";
import {
  MAX_KANBAN_CARD_DESCRIPTION_LENGTH,
  MAX_KANBAN_CARD_TITLE_LENGTH,
} from "~/modules/kanban/domain/kanban-card";
import { calendarDate } from "~/shared/domain/calendar-date";
import { KanbanDueBadge } from "./KanbanDueBadge";
import { KanbanMarkdownViewer } from "./KanbanMarkdownViewer";
import { KanbanTagChip } from "./KanbanTagChip";
import { KanbanTagPicker } from "./KanbanTagPicker";

export type KanbanCardFormValues = {
  title: string;
  description: string;
  dueDate: string | null;
  columnId: string;
  tagIds: string[];
};

type KanbanCardDraft = {
  title: string;
  description: string;
  dueDate: string;
  columnId: string;
  tagIds: string[];
};

const AUTOSAVE_DELAY_MS = 600;

const emptyDraft: KanbanCardDraft = {
  title: "",
  description: "",
  dueDate: "",
  columnId: "",
  tagIds: [],
};

export function KanbanCardDetailDialog({
  card,
  columns,
  defaultColumnId,
  hasLoadError = false,
  isCreate = false,
  isLoading = false,
  isSubmitting,
  onClose,
  onCreate,
  onCreateTag,
  onDelete,
  onUpdate,
  open,
  t,
  tags,
}: {
  card?: KanbanCardResponseDTO;
  columns: KanbanColumnResponseDTO[];
  defaultColumnId?: string;
  hasLoadError?: boolean;
  isLoading?: boolean;
  isSubmitting: boolean;
  isCreate?: boolean;
  onClose: () => void;
  onCreate?: (values: KanbanCardFormValues) => void;
  onCreateTag: (
    input: CreateKanbanTagRequestDTO,
  ) => Promise<KanbanTagResponseDTO | undefined>;
  onDelete?: () => void;
  onUpdate?: (patch: Partial<KanbanCardFormValues>) => Promise<boolean>;
  open: boolean;
  t: Dictionary["kanbanPage"];
  tags: KanbanTagResponseDTO[];
}) {
  const prefs = usePrefs();
  const [draft, setDraft] = useState(emptyDraft);
  const [savedDraft, setSavedDraft] = useState(emptyDraft);
  const [isSaving, setIsSaving] = useState(false);
  const [hasSaveFailed, setHasSaveFailed] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(isCreate);
  const [isDiscardConfirmOpen, setIsDiscardConfirmOpen] = useState(false);
  const draftRef = useRef(emptyDraft);
  const savedDraftRef = useRef(emptyDraft);
  const saveQueueRef = useRef(Promise.resolve(true));
  const latestOnUpdateRef = useRef(onUpdate);
  const latestCardRef = useRef(card);
  const latestColumnsRef = useRef(columns);
  const latestDefaultColumnIdRef = useRef(defaultColumnId);
  latestOnUpdateRef.current = onUpdate;
  latestCardRef.current = card;
  latestColumnsRef.current = columns;
  latestDefaultColumnIdRef.current = defaultColumnId;

  const now = new Date();
  const isFormShown = isCreate || Boolean(card);
  const modalTitle = isCreate
    ? t.cardCreateTitle
    : (card?.title ?? t.cardDetailTitle);
  const selectedColumn = columns.find((column) => column.id === draft.columnId);
  const tagsById = new Map(tags.map((tag) => [tag.id, tag]));
  const attachedTags = draft.tagIds
    .map((id) => tagsById.get(id))
    .filter((tag): tag is KanbanTagResponseDTO => Boolean(tag));
  const isDueDateValid = isKanbanDueDateValid(draft.dueDate);
  const previewDueDate = isDueDateValid
    ? calendarDate(draft.dueDate || undefined)?.toISOString()
    : undefined;
  const cardId = card?.id;
  const isDirty =
    isFormShown && getKanbanCardDraftChanges(draft, savedDraft) !== undefined;
  const canCreate =
    !isSubmitting &&
    isDueDateValid &&
    draft.title.trim() !== "" &&
    draft.columnId !== "";
  const saveStatus = getSaveStatus(isSaving, hasSaveFailed, isDirty);

  function onDraftChange(patch: Partial<KanbanCardDraft>) {
    draftRef.current = { ...draftRef.current, ...patch };
    setDraft(draftRef.current);
    setHasSaveFailed(false);
  }

  function resetDraft(next: KanbanCardDraft) {
    draftRef.current = next;
    savedDraftRef.current = next;
    setDraft(next);
    setSavedDraft(next);
    setHasSaveFailed(false);
  }

  async function saveLatestDraft() {
    try {
      const saved = savedDraftRef.current;
      const changes = getKanbanCardDraftChanges(draftRef.current, saved);
      if (!changes) return true;
      setIsSaving(true);
      const onLatestUpdate = latestOnUpdateRef.current;
      let isSaved = false;
      if (onLatestUpdate) {
        isSaved = await onLatestUpdate(
          changes.dueDate === undefined
            ? changes
            : {
                ...changes,
                dueDate: toKanbanDueDateRequestValue(changes.dueDate),
              },
        );
      }
      if (isSaved) {
        savedDraftRef.current = { ...saved, ...changes };
        setSavedDraft(savedDraftRef.current);
      }
      setHasSaveFailed(!isSaved);
      return isSaved;
    } finally {
      setIsSaving(false);
    }
  }

  function saveDraft() {
    saveQueueRef.current = saveQueueRef.current.then(saveLatestDraft);
    return saveQueueRef.current;
  }

  async function onRequestClose() {
    const isSaved = isCreate ? !isDirty : await saveDraft();
    if (isSaved && isDueDateValid) onClose();
    else setIsDiscardConfirmOpen(true);
  }

  function onConfirmDiscard() {
    resetDraft(savedDraftRef.current);
    setIsDiscardConfirmOpen(false);
    onClose();
  }

  function onConfirmDelete() {
    resetDraft(savedDraftRef.current);
    if (onDelete) onDelete();
  }

  function onOpenChange(nextOpen: boolean) {
    if (!nextOpen) void onRequestClose();
  }

  function onToggleTag(tagId: string) {
    const { tagIds } = draftRef.current;
    onDraftChange({
      tagIds: tagIds.includes(tagId)
        ? tagIds.filter((id) => id !== tagId)
        : [...tagIds, tagId],
    });
  }

  function onTitleBlur() {
    if (isCreate || draftRef.current.title.trim()) return;
    onDraftChange({ title: savedDraftRef.current.title });
  }

  function onSetQuickDueDate(daysOffset: number) {
    onDraftChange({
      dueDate: getLocalDateStringOffset(daysOffset, new Date()),
    });
  }

  function onToggleChecklistItem(checkboxIndex: number) {
    onDraftChange({
      description: toggleMarkdownChecklistItem(
        draftRef.current.description,
        checkboxIndex,
      ),
    });
  }

  function createFromDraft() {
    if (!canCreate || !onCreate) return;
    onCreate({
      title: draft.title,
      description: draft.description,
      dueDate: toKanbanDueDateRequestValue(draft.dueDate),
      columnId: draft.columnId,
      tagIds: draft.tagIds,
    });
  }

  function onFormSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isCreate) createFromDraft();
    else void saveDraft();
  }

  function onFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      if (isCreate) createFromDraft();
      else void onRequestClose();
    }
  }

  useEffect(() => {
    if (!open) {
      setIsDiscardConfirmOpen(false);
      return;
    }
    setIsDiscardConfirmOpen(false);
    if (isCreate) {
      resetDraft({
        ...emptyDraft,
        columnId:
          latestDefaultColumnIdRef.current ??
          latestColumnsRef.current[0]?.id ??
          "",
      });
      setIsEditingDescription(true);
      return;
    }
    const currentCard = latestCardRef.current;
    if (!currentCard) return;
    resetDraft({
      title: currentCard.title,
      description: currentCard.description,
      dueDate: toKanbanDueDateInputValue(currentCard.dueDate),
      columnId: currentCard.columnId,
      tagIds: currentCard.tagIds,
    });
    setIsEditingDescription(!currentCard.description.trim());
  }, [open, cardId, isCreate]);

  useEffect(() => {
    if (!open || !isCreate || draft.columnId) return;
    const fallbackColumnId = defaultColumnId ?? columns[0]?.id;
    if (!fallbackColumnId) return;
    onDraftChange({ columnId: fallbackColumnId });
    if (savedDraftRef.current.columnId) return;
    savedDraftRef.current = {
      ...savedDraftRef.current,
      columnId: fallbackColumnId,
    };
    setSavedDraft(savedDraftRef.current);
  }, [open, isCreate, draft.columnId, defaultColumnId, columns]);

  useEffect(() => {
    if (isCreate || !isDirty || isSaving || hasSaveFailed) return;
    const timeout = window.setTimeout(
      () => void saveDraft(),
      AUTOSAVE_DELAY_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [isCreate, isDirty, isSaving, hasSaveFailed, draft]);

  useEffect(() => {
    if (isCreate) return;
    return () => {
      saveQueueRef.current = saveQueueRef.current.then(
        (wasLastSaveAccepted) => wasLastSaveAccepted && saveLatestDraft(),
      );
    };
  }, [isCreate]);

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
          isFormShown ? (
            <div className="flex w-full items-center justify-between gap-2">
              {!isCreate && Boolean(onDelete) && (
                <ConfirmDialog
                  cancelLabel={t.cancelAction}
                  confirmLabel={t.cardDeleteAction}
                  description={t.cardDeleteConfirmation}
                  isDisabled={isSubmitting}
                  onConfirm={onConfirmDelete}
                  title={t.cardDeleteTitle.replace("{title}", modalTitle)}
                  trigger={
                    <Button
                      aria-label={t.cardDeleteAction}
                      className="max-sm:px-3"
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
              )}
              {isCreate ? (
                <div className="ml-auto flex items-center gap-2">
                  <Button
                    onClick={() => void onRequestClose()}
                    type="button"
                    variant="outline"
                  >
                    {t.cancelAction}
                  </Button>
                  <Button
                    disabled={!canCreate}
                    form="kanban-card-detail-form"
                    type="submit"
                  >
                    {t.cardCreateAction}
                  </Button>
                </div>
              ) : (
                <div
                  aria-live="polite"
                  className="ml-auto flex min-h-11 pointer-fine:min-h-8 items-center gap-2 text-muted-foreground text-xs"
                  role="status"
                >
                  {saveStatus === "saving" && (
                    <>
                      <LoaderCircle
                        aria-hidden="true"
                        className="size-3.5 motion-safe:animate-spin"
                      />
                      {t.cardSaving}
                    </>
                  )}
                  {saveStatus === "saved" && isDueDateValid && (
                    <>
                      <Check aria-hidden="true" className="size-3.5" />
                      {t.cardSaved}
                    </>
                  )}
                  {saveStatus === "failed" && (
                    <>
                      <span className="flex items-center gap-1.5 text-destructive">
                        <AlertCircle aria-hidden="true" className="size-3.5" />
                        {t.cardSaveFailed}
                      </span>
                      <Button
                        onClick={() => void saveDraft()}
                        size="xs"
                        type="button"
                        variant="outline"
                      >
                        {t.cardSaveRetry}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : undefined
        }
        onOpenChange={onOpenChange}
        open={open}
        title={modalTitle}
      >
        {isLoading && (
          <div aria-live="polite" className="space-y-3" role="status">
            <span className="sr-only">{t.loading}</span>
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-32 w-full rounded-lg" />
          </div>
        )}
        {!isLoading && !isFormShown && (
          <p className="m-0 py-6 text-center text-muted-foreground text-sm">
            {hasLoadError ? t.errorLoading : t.cardNotFound}
          </p>
        )}
        {!isLoading && isFormShown && (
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
                    onBlur={onTitleBlur}
                    onChange={(event) =>
                      onDraftChange({ title: event.target.value })
                    }
                    placeholder={t.cardTitlePlaceholder}
                    value={draft.title}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="kanban-card-column">
                    {t.cardColumnLabel}
                  </FieldLabel>
                  <Select
                    onValueChange={(value) => {
                      if (value) onDraftChange({ columnId: value });
                    }}
                    value={draft.columnId}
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
                <FieldLabel>
                  <Tag className="size-3.5 text-muted-foreground" />
                  {t.cardTagsLabel}
                </FieldLabel>
                <div className="flex flex-wrap items-center gap-1.5">
                  {attachedTags.map((tag) => (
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
                  ))}
                  <KanbanTagPicker
                    onCreateTag={onCreateTag}
                    onToggleTag={onToggleTag}
                    selectedTagIds={draft.tagIds}
                    t={t}
                    tags={tags}
                  />
                </div>
              </Field>
              <Field data-invalid={!isDueDateValid}>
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
                    aria-describedby={
                      isDueDateValid ? undefined : "kanban-card-due-date-error"
                    }
                    aria-invalid={!isDueDateValid}
                    className="w-full sm:w-48"
                    id="kanban-card-due-date"
                    onChange={(event) =>
                      onDraftChange({ dueDate: event.target.value })
                    }
                    type="date"
                    value={draft.dueDate}
                  />
                  <div className="flex flex-wrap items-center gap-1 text-foreground">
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
                    {draft.dueDate && (
                      <Button
                        aria-label={t.dueClear}
                        onClick={() => onDraftChange({ dueDate: "" })}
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
                {!isDueDateValid && (
                  <FieldError
                    className="text-xs"
                    id="kanban-card-due-date-error"
                  >
                    {t.cardDueDateInvalid}
                  </FieldError>
                )}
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
                      onChange={(event) =>
                        onDraftChange({ description: event.target.value })
                      }
                      placeholder={t.cardDescriptionPlaceholder}
                      value={draft.description}
                    />
                    <p className="m-0 text-muted-foreground text-xs">
                      {isCreate
                        ? `${t.cardMarkdownHint} ${t.cardCreateShortcutHint}`
                        : t.cardMarkdownHint}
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
                        markdown={draft.description}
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

function getKanbanCardDraftChanges(
  draft: KanbanCardDraft,
  saved: KanbanCardDraft,
) {
  const changes: Partial<KanbanCardDraft> = {};
  if (draft.title.trim() && draft.title !== saved.title) {
    changes.title = draft.title;
  }
  if (draft.description !== saved.description) {
    changes.description = draft.description;
  }
  if (isKanbanDueDateValid(draft.dueDate) && draft.dueDate !== saved.dueDate) {
    changes.dueDate = draft.dueDate;
  }
  if (draft.columnId !== saved.columnId) changes.columnId = draft.columnId;
  if (!haveSameItems(draft.tagIds, saved.tagIds)) {
    changes.tagIds = draft.tagIds;
  }
  return Object.keys(changes).length > 0 ? changes : undefined;
}

function getSaveStatus(
  isSaving: boolean,
  hasSaveFailed: boolean,
  isDirty: boolean,
) {
  if (isSaving) return "saving";
  if (hasSaveFailed) return "failed";
  return isDirty ? "saving" : "saved";
}

function haveSameItems(first: string[], second: string[]): boolean {
  if (first.length !== second.length) return false;
  const firstSorted = [...first].sort();
  const secondSorted = [...second].sort();
  return firstSorted.every((item, index) => item === secondSorted[index]);
}
