import { Outlet, useNavigate } from "@tanstack/react-router";
import { ListTodo, Plus, SearchX, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorAlert } from "~/client/shared/components/ErrorAlert";
import { ListEmptyState } from "~/client/shared/components/ListEmptyState";
import { AppShell } from "~/client/shared/components/terminal/AppShell";
import { TerminalPageHeader } from "~/client/shared/components/terminal/TerminalPageHeader";
import { Button } from "~/client/shared/components/ui/button";
import { clientErrorMessage } from "~/client/shared/error/ApiError";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import type {
  TodoErrorCode,
  TodoInput,
} from "~/modules/todos/client/app/services/TodoService";
import { TodoDetailDialog } from "~/modules/todos/client/components/TodoDetailDialog";
import {
  areTodoFiltersEqual,
  DEFAULT_TODO_FILTERS,
  type TodoFilterValues,
  type TodoSearch,
  toTodoRouteSearch,
} from "~/modules/todos/client/parsers/TodoSearch";
import { TodoFilters } from "./TodoFilters";
import { TodoList } from "./TodoList";

export function TodoScreen({ search }: { search: TodoSearch }) {
  const navigate = useNavigate();
  const prefs = usePrefs();
  const todoCount = useApp((s) => s.todos.length);
  const todoError = useApp((s) => s.todoError);
  const isLoading = useApp(
    (s) => s.isTodoBootstrapping && s.todos.length === 0,
  );
  const isTodoSubmitting = useApp((s) => s.isTodoSubmitting);
  const bootstrapTodos = useApp((s) => s.bootstrapTodos);
  const createTodo = useApp((s) => s.createTodo);
  const clearTodoError = useApp((s) => s.clearTodoError);
  const [createName, setCreateName] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const dictionary = getDictionary(prefs.locale);
  const t = dictionary.todoPage;
  const filters: TodoFilterValues = {
    q: search.q ?? DEFAULT_TODO_FILTERS.q,
    dueDate: search.dueDate ?? DEFAULT_TODO_FILTERS.dueDate,
    due: search.due ?? DEFAULT_TODO_FILTERS.due,
    status: search.status ?? DEFAULT_TODO_FILTERS.status,
  };
  const hasActiveFilters = !areTodoFiltersEqual(filters, DEFAULT_TODO_FILTERS);
  const errorMessages: Record<TodoErrorCode, string> = {
    loading: t.errorLoading,
    saving: t.errorSaving,
    deleting: t.errorDeleting,
  };
  const todoErrorMessage = clientErrorMessage(todoError, errorMessages);

  function onChangeFilters(patch: Partial<TodoFilterValues>) {
    const next = { ...filters, ...patch };
    void navigate({
      to: "/todo",
      search: toTodoRouteSearch(next),
    });
  }

  function onClearFilters() {
    void navigate({ to: "/todo", search: {} });
  }

  function onOpenTodo(id: string) {
    setIsCreateOpen(false);
    void navigate({ to: "/todo/$todoId", params: { todoId: id }, search });
  }

  function onOpenCreate(name = "") {
    setCreateName(name);
    setIsCreateOpen(true);
    void navigate({ to: "/todo", search });
  }

  async function onCreateTodo(input: TodoInput) {
    const todo = await createTodo(input);
    if (!todo) return;
    setIsCreateOpen(false);
  }

  useEffect(() => {
    void bootstrapTodos(filters);
  }, [search.q, search.dueDate, search.due, search.status]);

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
      <ErrorAlert
        className="mb-4"
        message={todoErrorMessage}
        onDismiss={clearTodoError}
      />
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
              {todoCount}
            </span>
          )}
        </h2>
        <TodoList
          emptyState={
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
          }
          isLoading={isLoading}
          onOpenTodo={onOpenTodo}
          t={t}
        />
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
