import { Outlet, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ListTodo, Plus, SearchX, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { TodoErrorCode } from "~/client/modules/todos/app/services/TodoService";
import { TodoDetailDialog } from "~/client/modules/todos/components/TodoDetailDialog";
import { compareTodosByUrgency } from "~/client/modules/todos/parsers/TodoDueDate";
import {
  DEFAULT_TODO_STATUS,
  type TodoSearch,
  toTodoRouteSearch,
} from "~/client/modules/todos/parsers/TodoSearch";
import { ListEmptyState } from "~/client/shared/components/ListEmptyState";
import { AppShell } from "~/client/shared/components/terminal/AppShell";
import { TerminalPageHeader } from "~/client/shared/components/terminal/TerminalPageHeader";
import {
  Alert,
  AlertAction,
  AlertDescription,
} from "~/client/shared/components/ui/alert";
import { Button } from "~/client/shared/components/ui/button";
import { cn } from "~/client/shared/components/ui/lib/utils";
import { Skeleton } from "~/client/shared/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/client/shared/components/ui/tooltip";
import { clientErrorMessage } from "~/client/shared/error/ApiError";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import type { TodoDTO, TodoStatusDTO } from "~/contracts/http/todos/todo";
import { TodoFilters, type TodoFilterValues } from "./TodoFilters";
import { TodoRow } from "./TodoRow";

const loadingRows = ["first", "second", "third"];
const MAX_FULLY_LAID_OUT_ROWS = 200;
const lastRowHeights = new Map<string, number>();

function rememberRowHeights(list: HTMLUListElement) {
  if (list.children.length <= MAX_FULLY_LAID_OUT_ROWS) return;
  for (const row of list.querySelectorAll<HTMLElement>(":scope > li")) {
    if (!row.dataset.todoId) continue;
    const borderHeight = row.offsetHeight - row.clientHeight;
    const height = row.getBoundingClientRect().height - borderHeight;
    lastRowHeights.set(row.dataset.todoId, height);
  }
}

function getUnseenRowStyle(todo: TodoDTO) {
  const height = lastRowHeights.get(todo.id);
  if (height === undefined) return undefined;
  return { containIntrinsicSize: `auto ${height}px` };
}

function getUnseenRowHeightClassName(todo: TodoDTO): string {
  if (todo.description) return "[contain-intrinsic-size:auto_6rem]";
  if (todo.dueDate) return "[contain-intrinsic-size:auto_4rem]";
  return "[contain-intrinsic-size:auto_2.8rem]";
}

export function TodoScreen({ search }: { search: TodoSearch }) {
  const navigate = useNavigate();
  const prefs = usePrefs();
  const todos = useApp((s) => s.todos);
  const unsavedTodoStatuses = useApp((s) => s.unsavedTodoStatuses);
  const todoError = useApp((s) => s.todoError);
  const isLoading = useApp(
    (s) => s.isTodoBootstrapping && s.todos.length === 0,
  );
  const isTodoSubmitting = useApp((s) => s.isTodoSubmitting);
  const bootstrapTodos = useApp((s) => s.bootstrapTodos);
  const createTodo = useApp((s) => s.createTodo);
  const setTodoStatus = useApp((s) => s.setTodoStatus);
  const clearTodoError = useApp((s) => s.clearTodoError);
  const [createName, setCreateName] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const dictionary = getDictionary(prefs.locale);
  const t = dictionary.todoPage;
  const filters: TodoFilterValues = {
    q: search.q ?? "",
    dueDate: search.dueDate ?? "",
    due: search.due ?? "all",
    status: search.status ?? DEFAULT_TODO_STATUS,
  };
  const errorMessages: Record<TodoErrorCode, string> = {
    loading: t.errorLoading,
    saving: t.errorSaving,
    deleting: t.errorDeleting,
  };
  const todoErrorMessage = clientErrorMessage(todoError, errorMessages);

  function onChangeFilters(patch: Partial<TodoFilterValues>) {
    const next = { ...filters, ...patch };
    navigate({
      to: "/todo",
      search: toTodoRouteSearch(next),
    });
  }

  function onClearFilters() {
    navigate({ to: "/todo", search: {} });
  }

  function onOpenTodo(id: string) {
    setIsCreateOpen(false);
    navigate({ to: "/todo/$todoId", params: { todoId: id }, search });
  }

  function onOpenCreate(name = "") {
    setCreateName(name);
    setIsCreateOpen(true);
    navigate({ to: "/todo", search });
  }

  async function onCreateTodo(patch: {
    name: string;
    description: string;
    dueDate: string | null;
    status: TodoStatusDTO;
  }) {
    const todo = await createTodo(patch);
    if (!todo) return;
    setIsCreateOpen(false);
  }

  async function onToggleTodoStatus(id: string, status: TodoStatusDTO) {
    await setTodoStatus(id, status === "Completed" ? "Pending" : "Completed");
  }

  useEffect(() => {
    void bootstrapTodos(filters);
  }, [search.q, search.dueDate, search.due, search.status]);

  useLayoutEffect(() => {
    return () => {
      if (listRef.current) rememberRowHeights(listRef.current);
    };
  }, []);

  const hasActiveFilters =
    filters.q !== "" ||
    filters.dueDate !== "" ||
    filters.due !== "all" ||
    filters.status !== DEFAULT_TODO_STATUS;

  return (
    <AppShell
      title={t.windowTitle}
      activePath="/todo"
      dictionary={dictionary}
      showLogout
    >
      <TerminalPageHeader
        primaryAction={{
          icon: Plus,
          label: t.createPrompt,
          onClick: () => onOpenCreate(),
        }}
        heading={t.heading}
        subtitle={t.subtitle}
      />
      {todoErrorMessage ? (
        <Alert className="mb-4" variant="destructive">
          <AlertCircle />
          <AlertDescription>{todoErrorMessage}</AlertDescription>
          <AlertAction>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label={dictionary.common.dismiss}
                    onClick={clearTodoError}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                <X />
              </TooltipTrigger>
              <TooltipContent>{dictionary.common.dismiss}</TooltipContent>
            </Tooltip>
          </AlertAction>
        </Alert>
      ) : null}
      <div className="mb-4">
        <TodoFilters
          filters={filters}
          onChange={onChangeFilters}
          onClear={onClearFilters}
          t={t}
        />
      </div>
      <section aria-labelledby="todo-list-heading" className="space-y-2">
        <h2
          id="todo-list-heading"
          className="m-0 flex items-center gap-2 font-medium text-foreground text-sm"
        >
          {t.listLabel}
          {!isLoading && (
            <span className="font-normal text-muted-foreground">
              {todos.length}
            </span>
          )}
        </h2>
        {isLoading ? (
          <div
            aria-live="polite"
            aria-busy="true"
            className="space-y-2"
            role="status"
          >
            <span className="sr-only">{t.loading}</span>
            {loadingRows.map((row) => (
              <Skeleton
                key={row}
                className="h-14 w-full rounded-lg border border-border bg-muted/50"
              />
            ))}
          </div>
        ) : todos.length > 0 ? (
          <ul
            className="m-0 list-none divide-y divide-border overflow-hidden rounded-xl border border-border bg-card p-0"
            ref={listRef}
          >
            {[...todos].sort(compareTodosByUrgency).map((todo) => (
              <li
                className={cn(
                  todos.length > MAX_FULLY_LAID_OUT_ROWS &&
                    "[content-visibility:auto]",
                  getUnseenRowHeightClassName(todo),
                )}
                data-todo-id={todo.id}
                key={todo.id}
                style={getUnseenRowStyle(todo)}
              >
                <TodoRow
                  isUnsaved={unsavedTodoStatuses.has(todo.id)}
                  locale={prefs.locale}
                  onOpen={() => onOpenTodo(todo.id)}
                  onToggleStatus={() =>
                    onToggleTodoStatus(todo.id, todo.status)
                  }
                  t={t}
                  todo={todo}
                />
              </li>
            ))}
          </ul>
        ) : (
          <ListEmptyState
            actions={
              <>
                {hasActiveFilters && (
                  <Button
                    onClick={onClearFilters}
                    type="button"
                    variant="outline"
                  >
                    <X />
                    {t.clearFilters}
                  </Button>
                )}
                <Button onClick={() => onOpenCreate(filters.q)} type="button">
                  <Plus />
                  {filters.q
                    ? t.createNamed.replace("{name}", filters.q)
                    : t.createPrompt}
                </Button>
              </>
            }
            description={hasActiveFilters ? undefined : t.emptyAllDoneHint}
            icon={hasActiveFilters ? SearchX : ListTodo}
            title={hasActiveFilters ? t.emptyState : t.emptyAllDone}
          />
        )}
      </section>
      <TodoDetailDialog
        isSubmitting={isTodoSubmitting}
        initialName={createName}
        mode="create"
        onClose={() => setIsCreateOpen(false)}
        onSave={onCreateTodo}
        open={isCreateOpen}
        t={t}
      />
      <Outlet />
    </AppShell>
  );
}
