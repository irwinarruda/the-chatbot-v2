import type { StateCreator } from "zustand";
import { compute } from "zustand-computed-state";
import {
  applyKanbanCardMove,
  applyKanbanCardPositions,
  applyKanbanColumnReorder,
  sortKanbanColumns,
  upsertKanbanCard,
} from "~/client/modules/kanban/parsers/KanbanBoardOrder";
import { container } from "~/client/shared/container";
import { ApiError, clientError } from "~/client/shared/error/ApiError";
import { keepIfEqual } from "~/client/shared/utils/keepIfEqual";
import type {
  KanbanBoardResponseDTO,
  KanbanCardPlacementDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagColorDTO,
  KanbanTagResponseDTO,
} from "~/contracts/http/kanban/kanban";

export type KanbanErrorCode = "loading" | "saving" | "deleting" | "moving";

export interface KanbanCardCreateInput {
  columnId: string;
  title: string;
  description?: string;
  dueDate?: string;
  tagIds?: string[];
  placement?: KanbanCardPlacementDTO;
}

export interface KanbanCardUpdateInput {
  title?: string;
  description?: string;
  dueDate?: string | null;
  columnId?: string;
  tagIds?: string[];
}

export interface KanbanTagInput {
  name: string;
  color: KanbanTagColorDTO;
}

export interface KanbanService {
  kanbanBoard?: KanbanBoardResponseDTO;
  isKanbanBootstrapping: boolean;
  isKanbanStale: boolean;
  isKanbanSubmitting: boolean;
  kanbanError?: KanbanErrorCode | ApiError;
  kanbanColumns: KanbanColumnResponseDTO[];
  kanbanTags: KanbanTagResponseDTO[];
  kanbanCards: KanbanCardResponseDTO[];
  resetKanban: () => void;
  clearKanbanError: () => void;
  bootstrapKanban: () => Promise<void>;
  createKanbanColumn: (
    name: string,
  ) => Promise<KanbanColumnResponseDTO | undefined>;
  renameKanbanColumn: (
    columnId: string,
    name: string,
  ) => Promise<KanbanColumnResponseDTO | undefined>;
  reorderKanbanColumns: (columnIds: string[]) => Promise<boolean>;
  deleteKanbanColumn: (columnId: string) => Promise<boolean>;
  createKanbanTag: (
    input: KanbanTagInput,
  ) => Promise<KanbanTagResponseDTO | undefined>;
  updateKanbanTag: (
    tagId: string,
    patch: Partial<KanbanTagInput>,
  ) => Promise<KanbanTagResponseDTO | undefined>;
  deleteKanbanTag: (tagId: string) => Promise<boolean>;
  createKanbanCard: (
    input: KanbanCardCreateInput,
  ) => Promise<KanbanCardResponseDTO | undefined>;
  updateKanbanCard: (
    cardId: string,
    patch: KanbanCardUpdateInput,
  ) => Promise<KanbanCardResponseDTO | undefined>;
  moveKanbanCard: (
    cardId: string,
    columnId: string,
    position: number,
  ) => Promise<boolean>;
  deleteKanbanCard: (cardId: string) => Promise<boolean>;
}

interface KanbanCardMove {
  cardId: string;
  columnId: string;
  position: number;
}

const emptyColumns: KanbanColumnResponseDTO[] = [];
const emptyTags: KanbanTagResponseDTO[] = [];
const emptyCards: KanbanCardResponseDTO[] = [];

export const createKanbanService: StateCreator<KanbanService> = (set, get) => {
  let generation = 0;
  let bootstrapRequest = 0;
  let orderSequence = 0;
  let pendingSubmissions = 0;
  let pendingMoves: KanbanCardMove[] = [];
  let hasLostAnswer = false;
  let mutationQueue: Promise<unknown> = Promise.resolve();
  let confirmedBoard: KanbanBoardResponseDTO | undefined;
  let cachedColumnsSource: KanbanColumnResponseDTO[] | undefined;
  let cachedSortedColumns: KanbanColumnResponseDTO[] = emptyColumns;

  function beginSubmission() {
    pendingSubmissions += 1;
    set({ isKanbanSubmitting: true, kanbanError: undefined });
  }

  function endSubmission(requestGeneration: number) {
    if (requestGeneration !== generation) return;
    pendingSubmissions = Math.max(0, pendingSubmissions - 1);
    if (pendingSubmissions === 0) {
      set({ isKanbanSubmitting: false });
    }
  }

  function enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
    const next = mutationQueue.then(operation, operation);
    mutationQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  function commitBoard(board: KanbanBoardResponseDTO) {
    confirmedBoard = board;
    set({ kanbanBoard: board });
  }

  function patchConfirmedBoard(
    updater: (board: KanbanBoardResponseDTO) => KanbanBoardResponseDTO,
  ) {
    if (!confirmedBoard) return;
    confirmedBoard = updater(confirmedBoard);
  }

  function replayPendingMoves(cards: KanbanCardResponseDTO[]) {
    return pendingMoves.reduce(
      (moved, move) =>
        applyKanbanCardMove(moved, move.cardId, move.columnId, move.position),
      cards,
    );
  }

  function showConfirmedCards() {
    if (!confirmedBoard) return;
    const cards = replayPendingMoves(confirmedBoard.cards);
    set((state) =>
      state.kanbanBoard
        ? { kanbanBoard: { ...state.kanbanBoard, cards } }
        : state,
    );
  }

  function noteLostAnswer(error: unknown) {
    if (error instanceof ApiError && error.statusCode < 500) return;
    hasLostAnswer = true;
  }

  async function recoverLostAnswer(requestGeneration: number) {
    try {
      const { cards } = await container.get("KanbanRepository").getBoard();
      if (requestGeneration !== generation) return;
      hasLostAnswer = false;
      patchConfirmedBoard((board) => ({ ...board, cards }));
      showConfirmedCards();
    } catch {
      return;
    }
  }

  async function commitCards(
    requestGeneration: number,
    updater: (cards: KanbanCardResponseDTO[]) => KanbanCardResponseDTO[],
  ) {
    patchConfirmedBoard((board) => ({ ...board, cards: updater(board.cards) }));
    showConfirmedCards();
    if (hasLostAnswer) await recoverLostAnswer(requestGeneration);
  }

  return {
    kanbanBoard: undefined,
    isKanbanBootstrapping: false,
    isKanbanStale: false,
    isKanbanSubmitting: false,
    kanbanError: undefined,
    ...compute("kanban", get, (state) => {
      const sourceColumns = state.kanbanBoard?.columns;
      if (sourceColumns !== cachedColumnsSource) {
        cachedColumnsSource = sourceColumns;
        cachedSortedColumns = sourceColumns
          ? sortKanbanColumns(sourceColumns)
          : emptyColumns;
      }
      return {
        kanbanColumns: cachedSortedColumns,
        kanbanTags: state.kanbanBoard?.tags ?? emptyTags,
        kanbanCards: state.kanbanBoard?.cards ?? emptyCards,
      };
    }),
    resetKanban() {
      generation += 1;
      bootstrapRequest += 1;
      orderSequence += 1;
      pendingSubmissions = 0;
      pendingMoves = [];
      hasLostAnswer = false;
      mutationQueue = Promise.resolve();
      confirmedBoard = undefined;
      cachedColumnsSource = undefined;
      cachedSortedColumns = emptyColumns;
      set({
        kanbanBoard: undefined,
        isKanbanBootstrapping: false,
        isKanbanStale: false,
        isKanbanSubmitting: false,
        kanbanError: undefined,
      });
    },
    clearKanbanError() {
      set({ kanbanError: undefined });
    },
    async bootstrapKanban() {
      const request = ++bootstrapRequest;
      const requestGeneration = generation;
      set({
        isKanbanBootstrapping: true,
        isKanbanStale: true,
        kanbanError: undefined,
      });
      try {
        let board: KanbanBoardResponseDTO;
        let settledQueue: Promise<unknown>;
        do {
          do {
            settledQueue = mutationQueue;
            await settledQueue;
            if (requestGeneration !== generation) return;
          } while (settledQueue !== mutationQueue);
          board = await container.get("KanbanRepository").getBoard();
        } while (settledQueue !== mutationQueue);
        if (request === bootstrapRequest && requestGeneration === generation) {
          const { kanbanBoard } = get();
          hasLostAnswer = false;
          commitBoard(keepIfEqual(kanbanBoard, board));
          set({ isKanbanStale: false });
        }
      } catch (error) {
        if (request === bootstrapRequest && requestGeneration === generation) {
          set({ kanbanError: clientError(error, "loading") });
        }
      } finally {
        if (request === bootstrapRequest && requestGeneration === generation) {
          set({ isKanbanBootstrapping: false });
        }
      }
    },
    async createKanbanColumn(name) {
      const trimmed = name.trim();
      if (!trimmed) return undefined;
      const requestGeneration = generation;
      beginSubmission();
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return undefined;
        try {
          const column = await container
            .get("KanbanRepository")
            .createColumn({ name: trimmed });
          if (requestGeneration !== generation) return undefined;
          const addColumn = (
            board: KanbanBoardResponseDTO,
          ): KanbanBoardResponseDTO => ({
            ...board,
            columns: sortKanbanColumns([
              ...board.columns.filter((item) => item.id !== column.id),
              column,
            ]),
          });
          patchConfirmedBoard(addColumn);
          set((state) =>
            state.kanbanBoard
              ? { kanbanBoard: addColumn(state.kanbanBoard) }
              : state,
          );
          return column;
        } catch (error) {
          if (requestGeneration !== generation) return undefined;
          set({ kanbanError: clientError(error, "saving") });
          return undefined;
        } finally {
          endSubmission(requestGeneration);
        }
      });
    },
    async renameKanbanColumn(columnId, name) {
      const trimmed = name.trim();
      if (!trimmed) return undefined;
      const requestGeneration = generation;
      beginSubmission();
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return undefined;
        try {
          const column = await container
            .get("KanbanRepository")
            .renameColumn(columnId, { name: trimmed });
          if (requestGeneration !== generation) return undefined;
          const replaceColumn = (
            board: KanbanBoardResponseDTO,
          ): KanbanBoardResponseDTO => ({
            ...board,
            columns: board.columns.map((item) =>
              item.id === column.id ? column : item,
            ),
          });
          patchConfirmedBoard(replaceColumn);
          set((state) =>
            state.kanbanBoard
              ? { kanbanBoard: replaceColumn(state.kanbanBoard) }
              : state,
          );
          return column;
        } catch (error) {
          if (requestGeneration !== generation) return undefined;
          set({ kanbanError: clientError(error, "saving") });
          return undefined;
        } finally {
          endSubmission(requestGeneration);
        }
      });
    },
    async reorderKanbanColumns(columnIds) {
      const { kanbanBoard } = get();
      if (!kanbanBoard || columnIds.length === 0) return false;
      const requestGeneration = generation;
      const sequence = ++orderSequence;
      const optimisticBoard: KanbanBoardResponseDTO = {
        ...kanbanBoard,
        columns: applyKanbanColumnReorder(kanbanBoard.columns, columnIds),
      };
      set({ kanbanBoard: optimisticBoard, kanbanError: undefined });
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return false;
        try {
          const columns = await container
            .get("KanbanRepository")
            .reorderColumns({ columnIds });
          if (requestGeneration !== generation) return false;
          const sorted = sortKanbanColumns(columns);
          patchConfirmedBoard((board) => ({ ...board, columns: sorted }));
          if (sequence === orderSequence) {
            set((state) =>
              state.kanbanBoard
                ? { kanbanBoard: { ...state.kanbanBoard, columns: sorted } }
                : state,
            );
          }
          return true;
        } catch (error) {
          if (requestGeneration !== generation) return false;
          if (sequence === orderSequence) {
            set({
              kanbanBoard: confirmedBoard
                ? {
                    ...confirmedBoard,
                    cards: replayPendingMoves(confirmedBoard.cards),
                  }
                : kanbanBoard,
              kanbanError: clientError(error, "moving"),
            });
          }
          return false;
        }
      });
    },
    async deleteKanbanColumn(columnId) {
      const requestGeneration = generation;
      beginSubmission();
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return false;
        try {
          const columns = await container
            .get("KanbanRepository")
            .deleteColumn(columnId);
          if (requestGeneration !== generation) return false;
          const sorted = sortKanbanColumns(columns);
          const removeColumn = (
            board: KanbanBoardResponseDTO,
          ): KanbanBoardResponseDTO => ({
            ...board,
            columns: sorted,
            cards: board.cards.filter((card) => card.columnId !== columnId),
          });
          patchConfirmedBoard(removeColumn);
          set((state) =>
            state.kanbanBoard
              ? { kanbanBoard: removeColumn(state.kanbanBoard) }
              : state,
          );
          return true;
        } catch (error) {
          if (requestGeneration !== generation) return false;
          set({ kanbanError: clientError(error, "deleting") });
          return false;
        } finally {
          endSubmission(requestGeneration);
        }
      });
    },
    async createKanbanTag(input) {
      const name = input.name.trim();
      if (!name) return undefined;
      const requestGeneration = generation;
      beginSubmission();
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return undefined;
        try {
          const tag = await container
            .get("KanbanRepository")
            .createTag({ name, color: input.color });
          if (requestGeneration !== generation) return undefined;
          const addTag = (
            board: KanbanBoardResponseDTO,
          ): KanbanBoardResponseDTO => ({
            ...board,
            tags: [...board.tags, tag].sort((first, second) =>
              first.name.localeCompare(second.name, undefined, {
                sensitivity: "base",
              }),
            ),
          });
          patchConfirmedBoard(addTag);
          set((state) =>
            state.kanbanBoard
              ? { kanbanBoard: addTag(state.kanbanBoard) }
              : state,
          );
          return tag;
        } catch (error) {
          if (requestGeneration !== generation) return undefined;
          set({ kanbanError: clientError(error, "saving") });
          return undefined;
        } finally {
          endSubmission(requestGeneration);
        }
      });
    },
    async updateKanbanTag(tagId, patch) {
      const requestGeneration = generation;
      beginSubmission();
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return undefined;
        try {
          const tag = await container.get("KanbanRepository").updateTag(tagId, {
            name: patch.name?.trim(),
            color: patch.color,
          });
          if (requestGeneration !== generation) return undefined;
          const replaceTag = (
            board: KanbanBoardResponseDTO,
          ): KanbanBoardResponseDTO => ({
            ...board,
            tags: board.tags
              .map((item) => (item.id === tag.id ? tag : item))
              .sort((first, second) =>
                first.name.localeCompare(second.name, undefined, {
                  sensitivity: "base",
                }),
              ),
          });
          patchConfirmedBoard(replaceTag);
          set((state) =>
            state.kanbanBoard
              ? { kanbanBoard: replaceTag(state.kanbanBoard) }
              : state,
          );
          return tag;
        } catch (error) {
          if (requestGeneration !== generation) return undefined;
          set({ kanbanError: clientError(error, "saving") });
          return undefined;
        } finally {
          endSubmission(requestGeneration);
        }
      });
    },
    async deleteKanbanTag(tagId) {
      const requestGeneration = generation;
      beginSubmission();
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return false;
        try {
          await container.get("KanbanRepository").deleteTag(tagId);
          if (requestGeneration !== generation) return false;
          const removeTag = (
            board: KanbanBoardResponseDTO,
          ): KanbanBoardResponseDTO => ({
            ...board,
            tags: board.tags.filter((tag) => tag.id !== tagId),
            cards: board.cards.map((card) => ({
              ...card,
              tagIds: card.tagIds.filter((id) => id !== tagId),
            })),
          });
          patchConfirmedBoard(removeTag);
          set((state) =>
            state.kanbanBoard
              ? { kanbanBoard: removeTag(state.kanbanBoard) }
              : state,
          );
          return true;
        } catch (error) {
          if (requestGeneration !== generation) return false;
          set({ kanbanError: clientError(error, "deleting") });
          return false;
        } finally {
          endSubmission(requestGeneration);
        }
      });
    },
    async createKanbanCard(input) {
      const title = input.title.trim();
      if (!title) return undefined;
      const requestGeneration = generation;
      beginSubmission();
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return undefined;
        try {
          const result = await container.get("KanbanRepository").createCard({
            columnId: input.columnId,
            title,
            description: input.description,
            dueDate: input.dueDate ? input.dueDate : undefined,
            tagIds: input.tagIds,
            placement: input.placement,
          });
          if (requestGeneration !== generation) return undefined;
          await commitCards(requestGeneration, (cards) =>
            applyKanbanCardPositions(
              upsertKanbanCard(cards, result.card),
              result.positions,
            ),
          );
          return result.card;
        } catch (error) {
          if (requestGeneration !== generation) return undefined;
          noteLostAnswer(error);
          set({ kanbanError: clientError(error, "saving") });
          return undefined;
        } finally {
          endSubmission(requestGeneration);
        }
      });
    },
    async updateKanbanCard(cardId, patch) {
      const requestGeneration = generation;
      beginSubmission();
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return undefined;
        try {
          const result = await container
            .get("KanbanRepository")
            .updateCard(cardId, patch);
          if (requestGeneration !== generation) return undefined;
          await commitCards(requestGeneration, (cards) =>
            applyKanbanCardPositions(
              upsertKanbanCard(cards, result.card),
              result.positions,
            ),
          );
          return result.card;
        } catch (error) {
          if (requestGeneration !== generation) return undefined;
          noteLostAnswer(error);
          set({ kanbanError: clientError(error, "saving") });
          return undefined;
        } finally {
          endSubmission(requestGeneration);
        }
      });
    },
    async moveKanbanCard(cardId, columnId, position) {
      const { kanbanBoard } = get();
      if (!kanbanBoard) return false;
      const requestGeneration = generation;
      const move: KanbanCardMove = { cardId, columnId, position };
      pendingMoves = [...pendingMoves, move];
      const optimisticBoard: KanbanBoardResponseDTO = {
        ...kanbanBoard,
        cards: applyKanbanCardMove(
          kanbanBoard.cards,
          cardId,
          columnId,
          position,
        ),
      };
      set({ kanbanBoard: optimisticBoard, kanbanError: undefined });
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return false;
        try {
          const positions = await container
            .get("KanbanRepository")
            .moveCard(cardId, { columnId, position });
          if (requestGeneration !== generation) return false;
          pendingMoves = pendingMoves.filter((item) => item !== move);
          await commitCards(requestGeneration, (cards) =>
            applyKanbanCardPositions(cards, positions),
          );
          return true;
        } catch (error) {
          if (requestGeneration !== generation) return false;
          pendingMoves = pendingMoves.filter((item) => item !== move);
          noteLostAnswer(error);
          showConfirmedCards();
          set({ kanbanError: clientError(error, "moving") });
          return false;
        }
      });
    },
    async deleteKanbanCard(cardId) {
      const requestGeneration = generation;
      beginSubmission();
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return false;
        try {
          const positions = await container
            .get("KanbanRepository")
            .deleteCard(cardId);
          if (requestGeneration !== generation) return false;
          await commitCards(requestGeneration, (cards) =>
            applyKanbanCardPositions(
              cards.filter((card) => card.id !== cardId),
              positions,
            ),
          );
          return true;
        } catch (error) {
          if (requestGeneration !== generation) return false;
          noteLostAnswer(error);
          set({ kanbanError: clientError(error, "deleting") });
          return false;
        } finally {
          endSubmission(requestGeneration);
        }
      });
    },
  };
};
