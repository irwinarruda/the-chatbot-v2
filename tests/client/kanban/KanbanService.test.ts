import { describe, expect, test, vi } from "vitest";
import { container } from "~/client/shared/container";
import { ApiError } from "~/client/shared/error/ApiError";
import { getColumnCards } from "~/modules/kanban/client/app/entities/KanbanBoard";
import type { IKanbanRepository } from "~/modules/kanban/client/app/repositories/IKanbanRepository";
import { createKanbanService } from "~/modules/kanban/client/app/services/KanbanService";
import type {
  KanbanBoardResponseDTO,
  KanbanCardItemResponseDTO,
  KanbanCardPositionResponseDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
} from "~/modules/kanban/contracts/http/kanban";
import { createDeferred } from "~/tests/support/create-deferred";
import { createServiceStore } from "~/tests/support/create-service-store";

const colA: KanbanColumnResponseDTO = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "To Do",
  position: 0,
  createdAt: "2026-11-01T12:00:00.000Z",
  updatedAt: "2026-11-01T12:00:00.000Z",
};
const colB: KanbanColumnResponseDTO = {
  ...colA,
  id: "22222222-2222-4222-8222-222222222222",
  name: "In Progress",
  position: 1,
};
const tagUrgent: KanbanTagResponseDTO = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Urgent",
  color: "red",
  createdAt: "2026-11-01T12:00:00.000Z",
  updatedAt: "2026-11-01T12:00:00.000Z",
};
const cardOne: KanbanCardResponseDTO = {
  id: "44444444-4444-4444-8444-444444444444",
  columnId: colA.id,
  title: "Ship board",
  description: "**Details**",
  position: 0,
  tagIds: [tagUrgent.id],
  createdAt: "2026-11-01T12:00:00.000Z",
  updatedAt: "2026-11-01T12:00:00.000Z",
};
const cardTwo: KanbanCardResponseDTO = {
  ...cardOne,
  id: "66666666-6666-4666-8666-666666666666",
  title: "Review docs",
  position: 1,
};
const baseBoard: KanbanBoardResponseDTO = {
  id: "55555555-5555-4555-8555-555555555555",
  name: "Kanban",
  columns: [colA, colB],
  tags: [tagUrgent],
  cards: [cardOne, cardTwo],
  createdAt: "2026-11-01T12:00:00.000Z",
  updatedAt: "2026-11-01T12:00:00.000Z",
};

function createFakeRepository(): {
  [K in keyof IKanbanRepository]: ReturnType<
    typeof vi.fn<IKanbanRepository[K]>
  >;
} {
  return {
    getBoard: vi.fn<IKanbanRepository["getBoard"]>(async () => baseBoard),
    createColumn: vi.fn<IKanbanRepository["createColumn"]>(async () => colB),
    renameColumn: vi.fn<IKanbanRepository["renameColumn"]>(async () => colA),
    reorderColumns: vi.fn<IKanbanRepository["reorderColumns"]>(async () => [
      colB,
      colA,
    ]),
    deleteColumn: vi.fn<IKanbanRepository["deleteColumn"]>(async () => [colB]),
    createTag: vi.fn<IKanbanRepository["createTag"]>(async () => tagUrgent),
    updateTag: vi.fn<IKanbanRepository["updateTag"]>(async () => tagUrgent),
    deleteTag: vi.fn<IKanbanRepository["deleteTag"]>(async () => {}),
    createCard: vi.fn<IKanbanRepository["createCard"]>(async () => ({
      card: cardOne,
      positions: [],
    })),
    updateCard: vi.fn<IKanbanRepository["updateCard"]>(async () => ({
      card: cardOne,
      positions: [],
    })),
    moveCard: vi.fn<IKanbanRepository["moveCard"]>(async () => [
      { ...cardOne, columnId: colB.id, position: 0 },
      { ...cardTwo, columnId: colA.id, position: 0 },
    ]),
    deleteCard: vi.fn<IKanbanRepository["deleteCard"]>(async () => []),
  };
}

describe("KanbanService", () => {
  test("ignores an older failed bootstrap when a newer bootstrap succeeded", async () => {
    const first = createDeferred<KanbanBoardResponseDTO>();
    const repo = createFakeRepository();
    repo.getBoard
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(baseBoard);
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);

    const firstLoad = store.getState().bootstrapKanban();
    await store.getState().bootstrapKanban();
    first.reject(new Error("stale failure"));
    await firstLoad;

    expect(store.getState().kanbanBoard?.id).toBe(baseBoard.id);
    expect(store.getState().kanbanColumns).toHaveLength(2);
    expect(store.getState().kanbanCards).toHaveLength(2);
    expect(store.getState().kanbanError).toBeUndefined();
    expect(store.getState().isKanbanBootstrapping).toBe(false);
  });

  test("stays submitting while a change waits behind a card move", async () => {
    const move = createDeferred<KanbanCardPositionResponseDTO[]>();
    const rename = createDeferred<KanbanColumnResponseDTO>();
    const repo = createFakeRepository();
    repo.moveCard.mockReturnValueOnce(move.promise);
    repo.renameColumn.mockReturnValueOnce(rename.promise);
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();

    const moving = store.getState().moveKanbanCard(cardOne.id, colB.id, 0);
    const renaming = store.getState().renameKanbanColumn(colA.id, "Later");
    expect(store.getState().isKanbanSubmitting).toBe(true);

    move.resolve([]);
    await moving;
    expect(store.getState().isKanbanSubmitting).toBe(true);

    rename.resolve({ ...colA, name: "Later" });
    await renaming;
    expect(store.getState().isKanbanSubmitting).toBe(false);
  });

  test("preserves kanbanColumns array reference when unrelated state updates", async () => {
    const repo = createFakeRepository();
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();

    const initialColumnsRef = store.getState().kanbanColumns;
    store.getState().clearKanbanError();
    expect(store.getState().kanbanColumns).toBe(initialColumnsRef);
  });

  test("keeps the kanbanColumns array when only a card changes", async () => {
    const repo = createFakeRepository();
    repo.updateCard.mockResolvedValueOnce({
      card: { ...cardOne, title: "Ship it" },
      positions: [],
    });
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();
    const { kanbanColumns } = store.getState();

    await store.getState().updateKanbanCard(cardOne.id, { title: "Ship it" });

    expect(store.getState().kanbanCards[0].title).toBe("Ship it");
    expect(store.getState().kanbanColumns).toBe(kanbanColumns);
  });

  test("applies optimistic card moves and rolls back if persistence fails", async () => {
    const move = createDeferred<KanbanCardPositionResponseDTO[]>();
    const repo = createFakeRepository();
    repo.moveCard.mockReturnValueOnce(move.promise);
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();

    const pendingMove = store.getState().moveKanbanCard(cardOne.id, colB.id, 0);
    expect(
      store.getState().kanbanCards.find((card) => card.id === cardOne.id)
        ?.columnId,
    ).toBe(colB.id);

    move.reject(new Error("network down"));
    const result = await pendingMove;

    expect(result).toBe(false);
    expect(
      store.getState().kanbanCards.find((card) => card.id === cardOne.id)
        ?.columnId,
    ).toBe(colA.id);
    expect(store.getState().kanbanError).toBe("moving");
  });

  test("preserves an earlier succeeded move when a queued follow-up move fails", async () => {
    const firstMove = createDeferred<KanbanCardPositionResponseDTO[]>();
    const secondMove = createDeferred<KanbanCardPositionResponseDTO[]>();
    const afterFirstMove: KanbanCardPositionResponseDTO[] = [
      { ...cardOne, columnId: colB.id, position: 0 },
      { ...cardTwo, columnId: colA.id, position: 0 },
    ];
    const repo = createFakeRepository();
    repo.moveCard
      .mockReturnValueOnce(firstMove.promise)
      .mockReturnValueOnce(secondMove.promise);
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();

    const firstPromise = store
      .getState()
      .moveKanbanCard(cardOne.id, colB.id, 0);
    const secondPromise = store
      .getState()
      .moveKanbanCard(cardTwo.id, colB.id, 1);

    await Promise.resolve();
    expect(repo.moveCard).toHaveBeenCalledTimes(1);

    firstMove.resolve(afterFirstMove);
    await firstPromise;
    await Promise.resolve();
    expect(repo.moveCard).toHaveBeenCalledTimes(2);

    secondMove.reject(new Error("second move failed"));
    const secondResult = await secondPromise;

    expect(secondResult).toBe(false);
    expect(
      store.getState().kanbanCards.find((card) => card.id === cardOne.id)
        ?.columnId,
    ).toBe(colB.id);
    expect(
      store.getState().kanbanCards.find((card) => card.id === cardTwo.id)
        ?.columnId,
    ).toBe(colA.id);
    expect(store.getState().kanbanError).toBe("moving");
  });

  test("merges an autosaved card without touching the other cards", async () => {
    const repo = createFakeRepository();
    const saved = { ...cardOne, description: "Edited" };
    repo.updateCard.mockResolvedValueOnce({ card: saved, positions: [] });
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();

    await store
      .getState()
      .updateKanbanCard(cardOne.id, { description: "Edited" });

    expect(store.getState().kanbanCards[0]).toEqual(saved);
    expect(store.getState().kanbanCards[1]).toBe(cardTwo);
  });

  test("shifts the cards below a card created at the top and closes the gap it leaves when deleted", async () => {
    const created = {
      ...cardOne,
      id: "99999999-9999-4999-8999-999999999999",
      title: "On top",
      position: 0,
    };
    const repo = createFakeRepository();
    repo.createCard.mockResolvedValueOnce({
      card: created,
      positions: [created, cardOne, cardTwo].map(({ id }, position) => ({
        id,
        columnId: colA.id,
        position,
      })),
    });
    repo.deleteCard.mockResolvedValueOnce(
      [cardOne, cardTwo].map(({ id }, position) => ({
        id,
        columnId: colA.id,
        position,
      })),
    );
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();
    const orderedIds = () =>
      getColumnCards(store.getState().kanbanCards, colA.id).map(
        (card) => card.id,
      );

    await store.getState().createKanbanCard({
      columnId: colA.id,
      title: "On top",
      placement: "top",
    });
    expect(orderedIds()).toEqual([created.id, cardOne.id, cardTwo.id]);

    await store.getState().deleteKanbanCard(created.id);
    expect(store.getState().kanbanCards).toEqual([cardOne, cardTwo]);
  });

  test("keeps a pending move on screen when an earlier autosave answers", async () => {
    const autosave = createDeferred<KanbanCardItemResponseDTO>();
    const move = createDeferred<KanbanCardPositionResponseDTO[]>();
    const repo = createFakeRepository();
    repo.updateCard.mockReturnValueOnce(autosave.promise);
    repo.moveCard.mockReturnValueOnce(move.promise);
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();
    const cardOnScreen = () =>
      store.getState().kanbanCards.find((card) => card.id === cardOne.id);

    const pendingSave = store
      .getState()
      .updateKanbanCard(cardOne.id, { title: "Edited" });
    const pendingMove = store.getState().moveKanbanCard(cardOne.id, colB.id, 0);
    autosave.resolve({ card: { ...cardOne, title: "Edited" }, positions: [] });
    await pendingSave;

    expect(cardOnScreen()).toMatchObject({
      title: "Edited",
      columnId: colB.id,
      position: 0,
    });

    move.reject(new Error("network down"));
    await pendingMove;

    expect(cardOnScreen()).toMatchObject({
      title: "Edited",
      columnId: colA.id,
      position: 0,
    });
    expect(store.getState().kanbanError).toBe("moving");
  });

  test("takes back only the failed move while a later one is pending", async () => {
    const firstMove = createDeferred<KanbanCardPositionResponseDTO[]>();
    const secondMove = createDeferred<KanbanCardPositionResponseDTO[]>();
    const repo = createFakeRepository();
    repo.moveCard
      .mockReturnValueOnce(firstMove.promise)
      .mockReturnValueOnce(secondMove.promise);
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();
    const columnOnScreen = (cardId: string) =>
      store.getState().kanbanCards.find((card) => card.id === cardId)?.columnId;

    const first = store.getState().moveKanbanCard(cardOne.id, colB.id, 0);
    const second = store.getState().moveKanbanCard(cardTwo.id, colB.id, 0);
    firstMove.reject(new Error("network down"));
    await first;

    expect(columnOnScreen(cardOne.id)).toBe(colA.id);
    expect(columnOnScreen(cardTwo.id)).toBe(colB.id);
    expect(store.getState().kanbanError).toBe("moving");

    repo.getBoard.mockResolvedValueOnce({
      ...baseBoard,
      cards: [cardOne, { ...cardTwo, columnId: colB.id, position: 0 }],
    });
    secondMove.resolve([
      { id: cardOne.id, columnId: colA.id, position: 0 },
      { id: cardTwo.id, columnId: colB.id, position: 0 },
    ]);
    await second;

    expect(columnOnScreen(cardOne.id)).toBe(colA.id);
    expect(columnOnScreen(cardTwo.id)).toBe(colB.id);
  });

  test("finds a move the server saved without answering on the next successful write", async () => {
    const saved = { ...cardTwo, title: "Edited" };
    const waitingMove = createDeferred<KanbanCardPositionResponseDTO[]>();
    const repo = createFakeRepository();
    repo.moveCard
      .mockRejectedValueOnce(new Error("network down"))
      .mockReturnValueOnce(waitingMove.promise);
    repo.updateCard.mockResolvedValueOnce({ card: saved, positions: [] });
    repo.getBoard.mockResolvedValueOnce(baseBoard).mockResolvedValueOnce({
      ...baseBoard,
      cards: [{ ...cardOne, columnId: colB.id, position: 0 }, saved],
    });
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();
    const columnOnScreen = (cardId: string) =>
      store.getState().kanbanCards.find((card) => card.id === cardId)?.columnId;

    await store.getState().moveKanbanCard(cardOne.id, colB.id, 0);
    expect(columnOnScreen(cardOne.id)).toBe(colA.id);

    const save = store
      .getState()
      .updateKanbanCard(cardTwo.id, { title: "Edited" });
    void store.getState().moveKanbanCard(cardTwo.id, colB.id, 1);
    await save;

    expect(repo.getBoard).toHaveBeenCalledTimes(2);
    expect(columnOnScreen(cardOne.id)).toBe(colB.id);
    expect(columnOnScreen(cardTwo.id)).toBe(colB.id);
  });

  test("shows a card whose creation was saved without an answer when it is added again", async () => {
    const hidden = { ...cardOne, id: "77777777-7777-4777-8777-777777777777" };
    const added = { ...cardOne, id: "88888888-8888-4888-8888-888888888888" };
    const repo = createFakeRepository();
    repo.createCard
      .mockRejectedValueOnce(new ApiError("Gateway timeout", 504))
      .mockResolvedValueOnce({ card: added, positions: [] });
    repo.getBoard.mockResolvedValueOnce(baseBoard).mockResolvedValueOnce({
      ...baseBoard,
      cards: [...baseBoard.cards, hidden, added],
    });
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();

    const input = { columnId: colA.id, title: "Ship board" };
    await store.getState().createKanbanCard(input);
    await store.getState().createKanbanCard(input);

    expect(store.getState().kanbanCards.map((card) => card.id)).toEqual([
      cardOne.id,
      cardTwo.id,
      hidden.id,
      added.id,
    ]);
  });

  test("keeps a write successful when the board cannot be read after a lost answer and reads it on the next one", async () => {
    const repo = createFakeRepository();
    repo.deleteCard.mockRejectedValueOnce(new Error("network down"));
    repo.getBoard
      .mockResolvedValueOnce(baseBoard)
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce({ ...baseBoard, cards: [cardOne] });
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();
    await store.getState().deleteKanbanCard(cardTwo.id);

    const patch = { title: cardOne.title };
    const saved = await store.getState().updateKanbanCard(cardOne.id, patch);
    expect(saved).toEqual(cardOne);
    expect(store.getState().kanbanError).toBeUndefined();
    expect(store.getState().kanbanCards).toHaveLength(2);

    await store.getState().updateKanbanCard(cardOne.id, patch);
    expect(store.getState().kanbanCards).toEqual([cardOne]);

    await store.getState().updateKanbanCard(cardOne.id, patch);
    expect(repo.getBoard).toHaveBeenCalledTimes(3);
  });

  test("does not read the board again after successful or rejected writes", async () => {
    const repo = createFakeRepository();
    repo.updateCard.mockRejectedValueOnce(new ApiError("Invalid title", 400));
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();

    await store.getState().updateKanbanCard(cardOne.id, { title: "" });
    await store.getState().updateKanbanCard(cardOne.id, { title: "Edited" });
    await store.getState().moveKanbanCard(cardOne.id, colB.id, 0);

    expect(repo.getBoard).toHaveBeenCalledTimes(1);
  });

  test("strips deleted tag ids from board cards and removes deleted column cards", async () => {
    const repo = createFakeRepository();
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();

    await store.getState().deleteKanbanTag(tagUrgent.id);
    expect(store.getState().kanbanTags).toEqual([]);
    expect(store.getState().kanbanCards[0].tagIds).toEqual([]);

    await store.getState().deleteKanbanColumn(colA.id);
    expect(store.getState().kanbanColumns.map((col) => col.id)).toEqual([
      colB.id,
    ]);
    expect(store.getState().kanbanCards).toEqual([]);
  });

  test("rolls back optimistic column reorder when the server rejects", async () => {
    const reorder = createDeferred<KanbanColumnResponseDTO[]>();
    const repo = createFakeRepository();
    repo.reorderColumns.mockReturnValueOnce(reorder.promise);
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();

    const pending = store.getState().reorderKanbanColumns([colB.id, colA.id]);
    expect(store.getState().kanbanColumns.map((col) => col.id)).toEqual([
      colB.id,
      colA.id,
    ]);

    reorder.reject(new Error("conflict"));
    await pending;

    expect(store.getState().kanbanColumns.map((col) => col.id)).toEqual([
      colA.id,
      colB.id,
    ]);
    expect(store.getState().kanbanError).toBe("moving");
  });

  test("keeps the board while it is fetched again and never drops an edit made meanwhile", async () => {
    const beforeEdit = createDeferred<KanbanBoardResponseDTO>();
    const renamed = { ...cardOne, title: "Renamed" };
    const repo = createFakeRepository();
    repo.getBoard
      .mockResolvedValueOnce(baseBoard)
      .mockReturnValueOnce(beforeEdit.promise)
      .mockResolvedValueOnce({ ...baseBoard, cards: [renamed, cardTwo] });
    repo.updateCard.mockResolvedValueOnce({
      card: renamed,
      positions: [],
    });
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();

    const refresh = store.getState().bootstrapKanban();
    expect(store.getState().kanbanCards).toEqual([cardOne, cardTwo]);
    await vi.waitFor(() => expect(repo.getBoard).toHaveBeenCalledTimes(2));
    await store.getState().updateKanbanCard(cardOne.id, { title: "Renamed" });
    const titles: Array<string | undefined> = [];
    store.subscribe((state) => titles.push(state.kanbanCards[0]?.title));
    beforeEdit.resolve(baseBoard);
    await refresh;

    expect(repo.getBoard).toHaveBeenCalledTimes(3);
    expect(new Set(titles)).toEqual(new Set(["Renamed"]));
    expect(store.getState().isKanbanBootstrapping).toBe(false);
  });

  test("marks the kept board as stale until a refresh succeeds", async () => {
    const repo = createFakeRepository();
    repo.getBoard
      .mockResolvedValueOnce(baseBoard)
      .mockRejectedValueOnce(new Error("Offline"));
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();
    expect(store.getState().isKanbanStale).toBe(false);
    await store.getState().bootstrapKanban();
    expect(store.getState()).toMatchObject({
      kanbanBoard: baseBoard,
      isKanbanStale: true,
      kanbanError: "loading",
    });
    await store.getState().bootstrapKanban();
    expect(store.getState().isKanbanStale).toBe(false);
  });

  test("does not redraw the board when fetching it again brings the same data", async () => {
    const repo = createFakeRepository();
    repo.getBoard.mockImplementation(async () => structuredClone(baseBoard));
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();
    const { kanbanBoard } = store.getState();
    await store.getState().bootstrapKanban();
    expect(store.getState().kanbanBoard).toBe(kanbanBoard);
  });

  test("keeps a second edit queued while the first one is still being saved during a refresh", async () => {
    const firstSaved = createDeferred<undefined>();
    const secondSaved = createDeferred<undefined>();
    const boardArrives = createDeferred<undefined>();
    let serverCards = [cardOne, cardTwo];
    const repo = createFakeRepository();
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();
    repo.getBoard.mockImplementation(async () => {
      const board = { ...baseBoard, cards: serverCards };
      await boardArrives.promise;
      return board;
    });
    repo.updateCard.mockImplementation(async (cardId, patch) => {
      await (cardId === cardOne.id ? firstSaved : secondSaved).promise;
      serverCards = serverCards.map((card) =>
        card.id === cardId ? { ...card, title: patch.title ?? "" } : card,
      );
      const card = serverCards.find((item) => item.id === cardId) ?? cardOne;
      return { card, positions: [] };
    });

    const first = store
      .getState()
      .updateKanbanCard(cardOne.id, { title: "First edit" });
    const refresh = store.getState().bootstrapKanban();
    const second = store
      .getState()
      .updateKanbanCard(cardTwo.id, { title: "Second edit" });
    firstSaved.resolve(undefined);
    await first;
    await new Promise((resolve) => setTimeout(resolve, 0));
    secondSaved.resolve(undefined);
    await second;
    boardArrives.resolve(undefined);
    await refresh;

    expect(store.getState().kanbanCards.map((card) => card.title)).toEqual([
      "First edit",
      "Second edit",
    ]);
    expect(store.getState().isKanbanStale).toBe(false);
  });

  test("does not read the board once more for a lost answer that a refresh already covered", async () => {
    const repo = createFakeRepository();
    repo.updateCard.mockRejectedValueOnce(new Error("Connection lost"));
    container.register("IKanbanRepository", repo);
    const store = createServiceStore(createKanbanService);
    await store.getState().bootstrapKanban();
    await store.getState().updateKanbanCard(cardOne.id, { title: "Lost" });
    await store.getState().bootstrapKanban();
    await store.getState().updateKanbanCard(cardOne.id, { title: "Saved" });
    expect(repo.getBoard).toHaveBeenCalledTimes(2);
  });
});
