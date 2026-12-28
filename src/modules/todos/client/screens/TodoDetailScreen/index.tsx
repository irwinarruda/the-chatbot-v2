import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import type { TodoInput } from "~/modules/todos/client/app/services/TodoService";
import { TodoDetailDialog } from "~/modules/todos/client/components/TodoDetailDialog";
import type { TodoSearch } from "~/modules/todos/client/parsers/TodoSearch";

export function TodoDetailScreen({
  search,
  todoId,
}: {
  search: TodoSearch;
  todoId: string;
}) {
  const navigate = useNavigate();
  const prefs = usePrefs();
  const selectedTodo = useApp((s) => s.selectedTodo);
  const hasLoadError = useApp((s) => s.hasSelectedTodoError);
  const isTodoSubmitting = useApp((s) => s.isTodoSubmitting);
  const closeTodo = useApp((state) => state.closeTodo);
  const loadTodo = useApp((s) => s.loadTodo);
  const updateTodo = useApp((s) => s.updateTodo);
  const deleteTodo = useApp((s) => s.deleteTodo);
  const dictionary = getDictionary(prefs.locale);
  const t = dictionary.todoPage;
  const todo = selectedTodo?.id === todoId ? selectedTodo : undefined;

  function onCloseDialog() {
    void navigate({ to: "/todo", search });
  }

  async function onSaveTodo(input: TodoInput) {
    if (!todo) return;
    await updateTodo(todo.id, input);
  }

  async function onDeleteTodo() {
    if (!todo) return;
    const isDeleted = await deleteTodo(todo.id);
    if (isDeleted) onCloseDialog();
  }

  useEffect(() => {
    void loadTodo(todoId);
    return closeTodo;
  }, [todoId, loadTodo, closeTodo]);

  return (
    <TodoDetailDialog
      hasLoadError={hasLoadError}
      isSubmitting={isTodoSubmitting}
      mode="edit"
      onClose={onCloseDialog}
      onDelete={onDeleteTodo}
      onSave={onSaveTodo}
      open={Boolean(todoId)}
      t={t}
      todo={todo}
    />
  );
}
