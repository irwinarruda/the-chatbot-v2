export const TodoDueFilter = {
  All: "all",
  WithDueDate: "with_due_date",
  WithoutDueDate: "without_due_date",
} as const;
export type TodoDueFilter = ValueOf<typeof TodoDueFilter>;
