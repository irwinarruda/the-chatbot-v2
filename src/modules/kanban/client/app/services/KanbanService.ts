import { compute, computeFrom } from "~/client/libs/zustand/computed";
import { container } from "~/client/shared/container";
import { ApiError, clientError } from "~/client/shared/error/ApiError";
import type { ServiceCreator } from "~/client/shared/stores/app";
import { keepIfEqual } from "~/client/shared/utils/keepIfEqual";
import {
  applyKanbanCardMove,
  applyKanbanColumnReorder,
  sortKanbanColumns,
  withKanbanCard,
  withKanbanCardPositions,
  withKanbanColumn,
  withKanbanTag,
  withoutKanbanCard,
  withoutKanbanColumn,
  withoutKanbanTag,
} from "~/modules/kanban/client/app/entities/KanbanBoard";
import type { IKanbanRepository } from "~/modules/kanban/client/app/repositories/IKanbanRepository";
import type {
  CreateKanbanCardRequestDTO,
  CreateKanbanTagRequestDTO,
  KanbanBoardResponseDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
  UpdateKanbanCardRequestDTO,
  UpdateKanbanTagRequestDTO,
} from "~/modules/kanban/contracts/http/kanban";

export const KanbanErrorCode = {
  Loading: "loading",
  Saving: "saving",
  Deleting: "deleting",
  Moving: "moving",
} as const;
export type KanbanErrorCode = ValueOf<typeof KanbanErrorCode>;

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
    input: CreateKanbanTagRequestDTO,
  ) => Promise<KanbanTagResponseDTO | undefined>;
  updateKanbanTag: (
    tagId: string,
    patch: UpdateKanbanTagRequestDTO,
  ) => Promise<KanbanTagResponseDTO | undefined>;
  deleteKanbanTag: (tagId: string) => Promise<boolean>;
  createKanbanCard: (
    input: CreateKanbanCardRequestDTO,
  ) => Promise<KanbanCardResponseDTO | undefined>;
  updateKanbanCard: (
    cardId: string,
    patch: UpdateKanbanCardRequestDTO,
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

type KanbanBoardChange = (
  board: KanbanBoardResponseDTO,
) => KanbanBoardResponseDTO;

const emptyColumns: KanbanColumnResponseDTO[] = [];
const emptyTags: KanbanTagResponseDTO[] = [];
const emptyCards: KanbanCardResponseDTO[] = [];

const initialKanbanState = {
  kanbanBoard: undefined,
  isKanbanBootstrapping: false,
  isKanbanStale: false,
  isKanbanSubmitting: false,
  kanbanError: undefined,
};

export const createKanbanService: ServiceCreator<KanbanService> = (
  set,
  get,
) => {
  let generation = 0;
  let bootstrapRequest = 0;
  let orderSequence = 0;
  let pendingSubmissions = 0;
  let pendingMoves: KanbanCardMove[] = [];
  let hasLostAnswer = false;
  let mutationQueue: Promise<unknown> = Promise.resolve();
  let confirmedBoard: KanbanBoardResponseDTO | undefined;

  function enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
    const next = mutationQueue.then(operation, operation);
    mutationQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async function mutateBoard<T>(
    errorCode: KanbanErrorCode,
    send: (repository: IKanbanRepository) => Promise<T>,
    show: (answer: T) => void | Promise<void>,
    onFailure?: (error: unknown) => void,
  ): Promise<T | undefined> {
    const requestGeneration = generation;
    pendingSubmissions += 1;
    set({ isKanbanSubmitting: true, kanbanError: undefined });
    return enqueueMutation(async () => {
      if (requestGeneration !== generation) return undefined;
      try {
        const answer = await send(container.get("IKanbanRepository"));
        if (requestGeneration !== generation) return undefined;
        await show(answer);
        return answer;
      } catch (error) {
        if (requestGeneration !== generation) return undefined;
        onFailure?.(error);
        set({ kanbanError: clientError(error, errorCode) });
        return undefined;
      } finally {
        if (requestGeneration === generation) {
          pendingSubmissions = Math.max(0, pendingSubmissions - 1);
          if (pendingSubmissions === 0) set({ isKanbanSubmitting: false });
        }
      }
    });
  }

  function changeConfirmedBoard(change: KanbanBoardChange) {
    if (confirmedBoard) confirmedBoard = change(confirmedBoard);
  }

  function changeShownBoard(change: KanbanBoardChange) {
    set((state) => {
      if (!state.kanbanBoard) return state;
      return { kanbanBoard: change(state.kanbanBoard) };
    });
  }

  function changeBoard(change: KanbanBoardChange) {
    changeConfirmedBoard(change);
    changeShownBoard(change);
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
    changeShownBoard((board) => ({ ...board, cards }));
  }

  async function changeCards(change: KanbanBoardChange) {
    changeConfirmedBoard(change);
    showConfirmedCards();
    if (hasLostAnswer) await recoverLostAnswer();
  }

  function noteLostAnswer(error: unknown) {
    if (error instanceof ApiError && error.statusCode < 500) return;
    hasLostAnswer = true;
  }

  async function recoverLostAnswer() {
    const requestGeneration = generation;
    try {
      const { cards } = await container.get("IKanbanRepository").getBoard();
      if (requestGeneration !== generation) return;
      hasLostAnswer = false;
      changeConfirmedBoard((board) => ({ ...board, cards }));
      showConfirmedCards();
    } catch {
      return;
    }
  }

  return {
    ...initialKanbanState,
    ...computeFrom(
      get,
      (state) => [state.kanbanBoard?.columns],
      ({ kanbanBoard }) => ({
        kanbanColumns: kanbanBoard
          ? sortKanbanColumns(kanbanBoard.columns)
          : emptyColumns,
      }),
    ),
    ...compute(get, ({ kanbanBoard }) => ({
      kanbanTags: kanbanBoard?.tags ?? emptyTags,
      kanbanCards: kanbanBoard?.cards ?? emptyCards,
    })),
    resetKanban() {
      generation += 1;
      bootstrapRequest += 1;
      orderSequence += 1;
      pendingSubmissions = 0;
      pendingMoves = [];
      hasLostAnswer = false;
      mutationQueue = Promise.resolve();
      confirmedBoard = undefined;
      set(initialKanbanState);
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
          board = await container.get("IKanbanRepository").getBoard();
        } while (settledQueue !== mutationQueue);
        if (request === bootstrapRequest && requestGeneration === generation) {
          const { kanbanBoard } = get();
          hasLostAnswer = false;
          confirmedBoard = keepIfEqual(kanbanBoard, board);
          set({ kanbanBoard: confirmedBoard, isKanbanStale: false });
        }
      } catch (error) {
        if (request === bootstrapRequest && requestGeneration === generation) {
          set({ kanbanError: clientError(error, KanbanErrorCode.Loading) });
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
      return mutateBoard(
        KanbanErrorCode.Saving,
        (repository) => repository.createColumn({ name: trimmed }),
        (column) => changeBoard((board) => withKanbanColumn(board, column)),
      );
    },
    async renameKanbanColumn(columnId, name) {
      const trimmed = name.trim();
      if (!trimmed) return undefined;
      return mutateBoard(
        KanbanErrorCode.Saving,
        (repository) => repository.renameColumn(columnId, { name: trimmed }),
        (column) => changeBoard((board) => withKanbanColumn(board, column)),
      );
    },
    async reorderKanbanColumns(columnIds) {
      const { kanbanBoard } = get();
      if (!kanbanBoard || columnIds.length === 0) return false;
      const requestGeneration = generation;
      const sequence = ++orderSequence;
      set({
        kanbanBoard: {
          ...kanbanBoard,
          columns: applyKanbanColumnReorder(kanbanBoard.columns, columnIds),
        },
        kanbanError: undefined,
      });
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return false;
        try {
          const columns = await container
            .get("IKanbanRepository")
            .reorderColumns({ columnIds });
          if (requestGeneration !== generation) return false;
          changeConfirmedBoard((board) => ({ ...board, columns }));
          if (sequence === orderSequence) {
            changeShownBoard((board) => ({ ...board, columns }));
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
              kanbanError: clientError(error, KanbanErrorCode.Moving),
            });
          }
          return false;
        }
      });
    },
    async deleteKanbanColumn(columnId) {
      const remainingColumns = await mutateBoard(
        KanbanErrorCode.Deleting,
        (repository) => repository.deleteColumn(columnId),
        (columns) =>
          changeBoard((board) => withoutKanbanColumn(board, columnId, columns)),
      );
      return Boolean(remainingColumns);
    },
    async createKanbanTag(input) {
      const name = input.name.trim();
      if (!name) return undefined;
      return mutateBoard(
        KanbanErrorCode.Saving,
        (repository) => repository.createTag({ name, color: input.color }),
        (tag) => changeBoard((board) => withKanbanTag(board, tag)),
      );
    },
    async updateKanbanTag(tagId, patch) {
      return mutateBoard(
        KanbanErrorCode.Saving,
        (repository) =>
          repository.updateTag(tagId, {
            name: patch.name?.trim(),
            color: patch.color,
          }),
        (tag) => changeBoard((board) => withKanbanTag(board, tag)),
      );
    },
    async deleteKanbanTag(tagId) {
      const isDeleted = await mutateBoard(
        KanbanErrorCode.Deleting,
        async (repository) => {
          await repository.deleteTag(tagId);
          return true;
        },
        () => changeBoard((board) => withoutKanbanTag(board, tagId)),
      );
      return Boolean(isDeleted);
    },
    async createKanbanCard(input) {
      const title = input.title.trim();
      if (!title) return undefined;
      const answer = await mutateBoard(
        KanbanErrorCode.Saving,
        (repository) =>
          repository.createCard({
            columnId: input.columnId,
            title,
            description: input.description,
            dueDate: input.dueDate || undefined,
            tagIds: input.tagIds,
            placement: input.placement,
          }),
        (saved) => changeCards((board) => withKanbanCard(board, saved)),
        noteLostAnswer,
      );
      return answer?.card;
    },
    async updateKanbanCard(cardId, patch) {
      const answer = await mutateBoard(
        KanbanErrorCode.Saving,
        (repository) => repository.updateCard(cardId, patch),
        (saved) => changeCards((board) => withKanbanCard(board, saved)),
        noteLostAnswer,
      );
      return answer?.card;
    },
    async moveKanbanCard(cardId, columnId, position) {
      const { kanbanBoard } = get();
      if (!kanbanBoard) return false;
      const requestGeneration = generation;
      const move: KanbanCardMove = { cardId, columnId, position };
      pendingMoves = [...pendingMoves, move];
      set({
        kanbanBoard: {
          ...kanbanBoard,
          cards: applyKanbanCardMove(
            kanbanBoard.cards,
            cardId,
            columnId,
            position,
          ),
        },
        kanbanError: undefined,
      });
      return enqueueMutation(async () => {
        if (requestGeneration !== generation) return false;
        try {
          const positions = await container
            .get("IKanbanRepository")
            .moveCard(cardId, { columnId, position });
          if (requestGeneration !== generation) return false;
          pendingMoves = pendingMoves.filter((item) => item !== move);
          await changeCards((board) =>
            withKanbanCardPositions(board, positions),
          );
          return true;
        } catch (error) {
          if (requestGeneration !== generation) return false;
          pendingMoves = pendingMoves.filter((item) => item !== move);
          noteLostAnswer(error);
          showConfirmedCards();
          set({ kanbanError: clientError(error, KanbanErrorCode.Moving) });
          return false;
        }
      });
    },
    async deleteKanbanCard(cardId) {
      const positions = await mutateBoard(
        KanbanErrorCode.Deleting,
        (repository) => repository.deleteCard(cardId),
        (changed) =>
          changeCards((board) => withoutKanbanCard(board, cardId, changed)),
        noteLostAnswer,
      );
      return Boolean(positions);
    },
  };
};
