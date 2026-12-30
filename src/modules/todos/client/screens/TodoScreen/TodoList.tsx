import { type ReactNode, useLayoutEffect, useRef } from "react";
import { cn } from "~/client/shared/components/ui/lib/utils";
import { Skeleton } from "~/client/shared/components/ui/skeleton";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import { compareTodosByUrgency } from "~/modules/todos/client/parsers/TodoDueDate";
import type { TodoDTO } from "~/modules/todos/contracts/http/todo";
import { TodoStatus } from "~/modules/todos/domain/todo-status";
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

export function TodoList({
  emptyState,
  isLoading,
  onOpenTodo,
  t,
}: {
  emptyState: ReactNode;
  isLoading: boolean;
  onOpenTodo: (id: string) => void;
  t: Dictionary["todoPage"];
}) {
  const prefs = usePrefs();
  const todos = useApp((s) => s.todos);
  const unsavedTodoStatuses = useApp((s) => s.unsavedTodoStatuses);
  const setTodoStatus = useApp((s) => s.setTodoStatus);
  const listRef = useRef<HTMLUListElement>(null);

  function onToggleStatus({ id, status }: TodoDTO) {
    void setTodoStatus(
      id,
      status === TodoStatus.Completed
        ? TodoStatus.Pending
        : TodoStatus.Completed,
    );
  }

  useLayoutEffect(() => {
    return () => {
      if (listRef.current) rememberRowHeights(listRef.current);
    };
  }, []);

  if (isLoading) {
    return (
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
    );
  }
  if (todos.length === 0) return emptyState;

  return (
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
            onToggleStatus={() => onToggleStatus(todo)}
            t={t}
            todo={todo}
          />
        </li>
      ))}
    </ul>
  );
}
