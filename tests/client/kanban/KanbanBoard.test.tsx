import { act, fireEvent, render, screen } from "@testing-library/react";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { KanbanBoard } from "~/modules/kanban/client/screens/KanbanScreen/KanbanBoard";
import type { KanbanCardResponseDTO } from "~/modules/kanban/contracts/http/kanban";

const t = getDictionary("en").kanbanPage;
const columnId = "22222222-2222-4222-8222-222222222222";
const timestamps = {
  createdAt: "2026-11-01T12:00:00.000Z",
  updatedAt: "2026-11-01T12:00:00.000Z",
};
const cardHeight = 100;

function makeCard(title: string, position: number): KanbanCardResponseDTO {
  return {
    id: `card-${position}`,
    columnId,
    title,
    description: "",
    position,
    tagIds: [],
    ...timestamps,
  };
}

function stubLayout(titles: string[]) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const text = this.textContent ?? "";
      const shown = titles.filter((title) => text.includes(title));
      if (shown.length !== 1) return new DOMRect(0, 0, 300, 1000);
      const top = titles.indexOf(shown[0]) * cardHeight;
      return new DOMRect(0, top, 300, cardHeight);
    },
  );
}

test("saves a dragged card beside the card it was dropped on when the filter clears during the drag", async () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  const allCards = ["Pay rent", "Buy milk", "Call bank", "Pay taxes"].map(
    makeCard,
  );
  const filteredCards = [allCards[0], allCards[3]];
  const onMoveCard = vi.fn().mockResolvedValue(true);
  const board = (
    visibleCards: KanbanCardResponseDTO[],
    hasActiveFilters: boolean,
  ) => (
    <KanbanBoard
      allCards={allCards}
      columns={[{ id: columnId, name: "To Do", position: 0, ...timestamps }]}
      hasActiveFilters={hasActiveFilters}
      isAddColumnOpen={false}
      isStale={false}
      isSubmitting={false}
      locale="en"
      now={new Date("2026-11-01T12:00:00.000Z")}
      onCreateCard={vi.fn()}
      onCreateColumn={vi.fn()}
      onDeleteColumn={vi.fn()}
      onMoveCard={onMoveCard}
      onOpenCard={vi.fn()}
      onRenameColumn={vi.fn()}
      onReorderColumns={vi.fn()}
      onSetAddColumnOpen={vi.fn()}
      t={t}
      tags={[]}
      visibleCards={visibleCards}
    />
  );
  stubLayout(["Pay rent", "Pay taxes"]);
  const { rerender } = render(board(filteredCards, true));
  const settle = () => act(() => new Promise((done) => setTimeout(done, 20)));

  fireEvent.mouseDown(screen.getByRole("button", { name: "Pay rent" }), {
    button: 0,
    clientX: 50,
    clientY: 50,
  });
  fireEvent.mouseMove(document, { clientX: 50, clientY: 60 });
  await settle();
  rerender(board(allCards, false));
  fireEvent.mouseMove(document, { clientX: 50, clientY: 150 });
  await settle();
  fireEvent.mouseUp(document, { clientX: 50, clientY: 150 });
  await settle();

  expect(onMoveCard).toHaveBeenCalledWith("card-0", columnId, 3);
});
