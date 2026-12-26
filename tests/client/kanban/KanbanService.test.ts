import { describe, expect, test, vi } from "vitest";
import { create } from "zustand";
import { computed } from "zustand-computed-state";
import type { KanbanRepository } from "~/client/modules/kanban/app/repositories/KanbanRepository";
import {
  createKanbanService,
  type KanbanService,
} from "~/client/modules/kanban/app/services/KanbanService";
import { container } from "~/client/shared/container";
import type {
  KanbanBoardResponseDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
} from "~/contracts/http/kanban/kanban";
import { createDeferred } from "~/tests/support/create-deferred";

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
  [K in keyof KanbanRepository]: ReturnType<typeof vi.fn<KanbanRepository[K]>>;
} {
  return {
    getBoard: vi.fn<KanbanRepository["getBoard"]>(async () => baseBoard),
    createColumn: vi.fn<KanbanRepository["createColumn"]>(async () => colB),
    renameColumn: vi.fn<KanbanRepository["renameColumn"]>(async () => colA),
    reorderColumns: vi.fn<KanbanRepository["reorderColumns"]>(async () => [
      colB,
      colA,
    ]),
    deleteColumn: vi.fn<KanbanRepository["deleteColumn"]>(async () => [colB]),
    createTag: vi.fn<KanbanRepository["createTag"]>(async () => tagUrgent),
    updateTag: vi.fn<KanbanRepository["updateTag"]>(async () => tagUrgent),
    deleteTag: vi.fn<KanbanRepository["deleteTag"]>(async () => {}),
    createCard: vi.fn<KanbanRepository["createCard"]>(async () => ({
      card: cardOne,
      cards: [cardOne, cardTwo],
    })),
    updateCard: vi.fn<KanbanRepository["updateCard"]>(async () => ({
      card: cardOne,
      cards: [cardOne, cardTwo],
    })),
    moveCard: vi.fn<KanbanRepository["moveCard"]>(async () => [
      { ...cardOne, columnId: colB.id, position: 0 },
      { ...cardTwo, columnId: colA.id, position: 0 },
    ]),
    deleteCard: vi.fn<KanbanRepository["deleteCard"]>(async () => []),
  };
}

describe("KanbanService", () => {
  test("ignores an older failed bootstrap when a newer bootstrap succeeded", async () => {
    const first = createDeferred<KanbanBoardResponseDTO>();
    const repo = createFakeRepository();
    repo.getBoard
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(baseBoard);
    container.register("KanbanRepository", repo);
    const store = create<KanbanService>()(computed(createKanbanService));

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

  test("preserves kanbanColumns array reference when unrelated state updates", async () => {
    const repo = createFakeRepository();
    container.register("KanbanRepository", repo);
    const store = create<KanbanService>()(computed(createKanbanService));
    await store.getState().bootstrapKanban();

    const initialColumnsRef = store.getState().kanbanColumns;
    store.getState().clearKanbanError();
    expect(store.getState().kanbanColumns).toBe(initialColumnsRef);
  });

  test("applies optimistic card moves and rolls back if persistence fails", async () => {
    const move = createDeferred<KanbanCardResponseDTO[]>();
    const repo = createFakeRepository();
    repo.moveCard.mockReturnValueOnce(move.promise);
    container.register("KanbanRepository", repo);
    const store = create<KanbanService>()(computed(createKanbanService));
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
    const firstMove = createDeferred<KanbanCardResponseDTO[]>();
    const secondMove = createDeferred<KanbanCardResponseDTO[]>();
    const afterFirstMove: KanbanCardResponseDTO[] = [
      { ...cardOne, columnId: colB.id, position: 0 },
      { ...cardTwo, columnId: colA.id, position: 0 },
    ];
    const repo = createFakeRepository();
    repo.moveCard
      .mockReturnValueOnce(firstMove.promise)
      .mockReturnValueOnce(secondMove.promise);
    container.register("KanbanRepository", repo);
    const store = create<KanbanService>()(computed(createKanbanService));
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

  test("strips deleted tag ids from board cards and removes deleted column cards", async () => {
    const repo = createFakeRepository();
    container.register("KanbanRepository", repo);
    const store = create<KanbanService>()(computed(createKanbanService));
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
    container.register("KanbanRepository", repo);
    const store = create<KanbanService>()(computed(createKanbanService));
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
      cards: [renamed, cardTwo],
    });
    container.register("KanbanRepository", repo);
    const store = create<KanbanService>()(computed(createKanbanService));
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
    container.register("KanbanRepository", repo);
    const store = create<KanbanService>()(computed(createKanbanService));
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
    container.register("KanbanRepository", repo);
    const store = create<KanbanService>()(computed(createKanbanService));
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
    container.register("KanbanRepository", repo);
    const store = create<KanbanService>()(computed(createKanbanService));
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
      return { card, cards: serverCards };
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
});
