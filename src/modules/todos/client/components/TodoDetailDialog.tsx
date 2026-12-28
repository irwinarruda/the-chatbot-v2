import { Calendar, CheckCircle2, Circle, Trash2, Volume2 } from "lucide-react";
import { type SubmitEventHandler, useEffect, useState } from "react";
import { AudioWaveform } from "~/client/shared/components/AudioWaveform";
import { ConfirmDialog } from "~/client/shared/components/ConfirmDialog";
import { TerminalResponsiveOverlay } from "~/client/shared/components/terminal/TerminalResponsiveOverlay";
import { Button } from "~/client/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "~/client/shared/components/ui/card";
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
import type { TodoInput } from "~/modules/todos/client/app/services/TodoService";
import {
  toTodoDueDateInputValue,
  toTodoDueDateRequestValue,
} from "~/modules/todos/client/parsers/TodoDueDate";
import type { TodoDTO } from "~/modules/todos/contracts/http/todo";
import { TodoStatus } from "~/modules/todos/domain/todo-status";

export function TodoDetailDialog({
  hasLoadError = false,
  initialName = "",
  isSubmitting,
  mode = "edit",
  onClose,
  onDelete,
  onSave,
  open,
  t,
  todo,
}: {
  hasLoadError?: boolean;
  initialName?: string;
  isSubmitting: boolean;
  mode?: "create" | "edit";
  onClose: () => void;
  onDelete?: () => void;
  onSave: (input: TodoInput) => void;
  open: boolean;
  t: Dictionary["todoPage"];
  todo?: TodoDTO;
}) {
  const prefs = usePrefs();
  const isCreate = mode === "create";
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<TodoDTO["status"]>(TodoStatus.Pending);
  const source = todo?.sourceMessage;
  const modalTitle = isCreate ? t.createPrompt : (todo?.name ?? t.detailTitle);
  const submitLabel = isCreate ? t.createAction : t.saveAction;
  const statusLabel =
    status === TodoStatus.Completed ? t.statusCompleted : t.statusPending;
  const isFormShown = isCreate || Boolean(todo);

  function onOpenChange(nextOpen: boolean) {
    if (!nextOpen) onClose();
  }

  const onFormSubmit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    onSave({
      name,
      description,
      dueDate: toTodoDueDateRequestValue(dueDate),
      status,
    });
  };

  useEffect(() => {
    if (!open) return;
    if (isCreate) {
      setName(initialName);
      setDescription("");
      setDueDate("");
      return;
    }
    if (!todo) return;
    setName(todo.name);
    setDescription(todo.description);
    setDueDate(toTodoDueDateInputValue(todo.dueDate));
  }, [
    initialName,
    isCreate,
    open,
    todo?.id,
    todo?.name,
    todo?.description,
    todo?.dueDate,
  ]);

  useEffect(() => {
    if (!open) return;
    setStatus(todo?.status ?? TodoStatus.Pending);
  }, [open, todo?.id, todo?.status]);

  return (
    <TerminalResponsiveOverlay
      bodyClassName="space-y-4"
      closeLabel={t.closeAction}
      description={
        isCreate || !todo
          ? t.createDescription
          : t.createdOn.replace(
              "{date}",
              new Date(todo.createdAt).toLocaleDateString(prefs.locale, {
                month: "short",
                day: "numeric",
                year: "numeric",
              }),
            )
      }
      footer={
        isFormShown ? (
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            {!isCreate && onDelete ? (
              <ConfirmDialog
                cancelLabel={t.cancelAction}
                confirmLabel={t.deleteAction}
                description={t.deleteConfirmation}
                isDisabled={isSubmitting}
                onConfirm={onDelete}
                title={t.deleteTitle.replace("{name}", modalTitle)}
                trigger={
                  <Button
                    disabled={isSubmitting}
                    type="button"
                    variant="destructive"
                  >
                    <Trash2 />
                    {t.deleteAction}
                  </Button>
                }
              />
            ) : (
              <span className="hidden sm:block" />
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button onClick={onClose} type="button" variant="outline">
                {t.cancelAction}
              </Button>
              <Button
                disabled={isSubmitting || !name.trim()}
                form="todo-detail-form"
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
      {!isFormShown && hasLoadError && (
        <p className="m-0 py-6 text-center text-muted-foreground text-sm">
          {t.errorLoading}
        </p>
      )}
      {!isFormShown && !hasLoadError && (
        <div aria-live="polite" className="space-y-3" role="status">
          <span className="sr-only">{t.loading}</span>
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-28 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-lg" />
        </div>
      )}
      {isFormShown && (
        <form
          id="todo-detail-form"
          className="space-y-4"
          onSubmit={onFormSubmit}
        >
          <FieldGroup className="gap-4">
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_11rem]">
              <Field>
                <FieldLabel htmlFor="todo-detail-name">
                  {t.createNamePlaceholder}
                </FieldLabel>
                <Input
                  id="todo-detail-name"
                  onChange={(event) => setName(event.target.value)}
                  value={name}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="todo-detail-status">
                  {t.statusLabel}
                </FieldLabel>
                <Select
                  onValueChange={(value) => {
                    if (!value) return;
                    setStatus(value as TodoDTO["status"]);
                  }}
                  value={status}
                >
                  <SelectTrigger id="todo-detail-status" className="w-full">
                    <SelectValue>
                      {status === TodoStatus.Completed ? (
                        <CheckCircle2 className="text-success" />
                      ) : (
                        <Circle className="text-warning" />
                      )}
                      {statusLabel}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent align="start">
                    <SelectItem value={TodoStatus.Pending}>
                      <Circle className="text-warning" />
                      {t.statusPending}
                    </SelectItem>
                    <SelectItem value={TodoStatus.Completed}>
                      <CheckCircle2 className="text-success" />
                      {t.statusCompleted}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="todo-detail-description">
                {t.createDescriptionPlaceholder}
              </FieldLabel>
              <Textarea
                id="todo-detail-description"
                className="min-h-32"
                onChange={(event) => setDescription(event.target.value)}
                placeholder={t.createDescriptionPlaceholder}
                value={description}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="todo-detail-due-date">
                <Calendar className="size-3.5 text-muted-foreground" />
                {t.dueDateLabel}
              </FieldLabel>
              <Input
                id="todo-detail-due-date"
                className="md:max-w-56"
                onChange={(event) => setDueDate(event.target.value)}
                type="date"
                value={dueDate}
              />
            </Field>
          </FieldGroup>
          {!isCreate && source && (
            <Card
              className="gap-3 border-border bg-background/55 py-3 shadow-none"
              size="sm"
            >
              <CardHeader className="px-3">
                <CardTitle className="flex items-center gap-2 font-medium text-2xs text-muted-foreground uppercase tracking-wide">
                  <Volume2 className="size-3.5 text-brand-text" />
                  {t.audioLabel}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 px-3">
                {source.mediaUrl ? (
                  <AudioWaveform src={source.mediaUrl} />
                ) : null}
                {source.transcript ? (
                  <div>
                    <div className="mb-1 text-2xs text-muted-foreground uppercase tracking-wide">
                      {t.transcriptLabel}
                    </div>
                    <p className="m-0 whitespace-pre-wrap text-foreground text-sm leading-relaxed">
                      {source.transcript}
                    </p>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          )}
        </form>
      )}
    </TerminalResponsiveOverlay>
  );
}
