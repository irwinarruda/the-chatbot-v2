import { compute, computeFrom } from "~/client/libs/zustand/computed";
import { container } from "~/client/shared/container";
import { ApiError, clientError } from "~/client/shared/error/ApiError";
import type { ServiceCreator, SetOwn } from "~/client/shared/stores/app";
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

export type KanbanService = {
  kanbanBoard?: KanbanBoardResponseDTO;
  isKanbanBootstrapping: boolean;
  isKanbanStale: boolean;
  isKanbanSubmitting: boolean;
  kanbanError?: KanbanErrorCode | ApiError;
  kanbanColumns: KanbanColumnResponseDTO[];
  kanbanTags: KanbanTagResponseDTO[];
  kanbanCards: KanbanCardResponseDTO[];
  resetKanban(): void;
  clearKanbanError(): void;
  bootstrapKanban(): Promise<void>;
  createKanbanColumn(
    name: string,
  ): Promise<KanbanColumnResponseDTO | undefined>;
  renameKanbanColumn(
    columnId: string,
    name: string,
  ): Promise<KanbanColumnResponseDTO | undefined>;
  reorderKanbanColumns(columnIds: string[]): Promise<boolean>;
  deleteKanbanColumn(columnId: string): Promise<boolean>;
  createKanbanTag(
    input: CreateKanbanTagRequestDTO,
  ): Promise<KanbanTagResponseDTO | undefined>;
  updateKanbanTag(
    tagId: string,
    patch: UpdateKanbanTagRequestDTO,
  ): Promise<KanbanTagResponseDTO | undefined>;
  deleteKanbanTag(tagId: string): Promise<boolean>;
  createKanbanCard(
    input: CreateKanbanCardRequestDTO,
  ): Promise<KanbanCardResponseDTO | undefined>;
  updateKanbanCard(
    cardId: string,
    patch: UpdateKanbanCardRequestDTO,
  ): Promise<KanbanCardResponseDTO | undefined>;
  moveKanbanCard(
    cardId: string,
    columnId: string,
    position: number,
  ): Promise<boolean>;
  deleteKanbanCard(cardId: string): Promise<boolean>;
};

type KanbanCardMove = {
  cardId: string;
  columnId: string;
  position: number;
};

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

type KanbanSync = {
  generation: number;
  bootstrap: number;
  order: number;
  pendingSubmissions: number;
  pendingMoves: KanbanCardMove[];
  hasLostAnswer: boolean;
  mutationQueue: Promise<unknown>;
  confirmedBoard?: KanbanBoardResponseDTO;
};

export const createKanbanService: ServiceCreator<KanbanService> = (
  set,
  get,
) => {
  const sync: KanbanSync = {
    generation: 0,
    bootstrap: 0,
    order: 0,
    pendingSubmissions: 0,
    pendingMoves: [],
    hasLostAnswer: false,
    mutationQueue: Promise.resolve(),
  };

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
      sync.generation += 1;
      sync.bootstrap += 1;
      sync.order += 1;
      sync.pendingSubmissions = 0;
      sync.pendingMoves = [];
      sync.hasLostAnswer = false;
      sync.mutationQueue = Promise.resolve();
      sync.confirmedBoard = undefined;
      set(initialKanbanState);
    },
    clearKanbanError() {
      set({ kanbanError: undefined });
    },
    async bootstrapKanban() {
      const request = ++sync.bootstrap;
      const requestGeneration = sync.generation;
      try {
        set({
          isKanbanBootstrapping: true,
          isKanbanStale: true,
          kanbanError: undefined,
        });
        let board: KanbanBoardResponseDTO;
        let settledQueue: Promise<unknown>;
        do {
          do {
            settledQueue = sync.mutationQueue;
            await settledQueue;
            if (requestGeneration !== sync.generation) return;
          } while (settledQueue !== sync.mutationQueue);
          board = await container.get("IKanbanRepository").getBoard();
        } while (settledQueue !== sync.mutationQueue);
        if (
          request === sync.bootstrap &&
          requestGeneration === sync.generation
        ) {
          const { kanbanBoard } = get();
          sync.hasLostAnswer = false;
          sync.confirmedBoard = keepIfEqual(kanbanBoard, board);
          set({ kanbanBoard: sync.confirmedBoard, isKanbanStale: false });
        }
      } catch (error) {
        if (
          request === sync.bootstrap &&
          requestGeneration === sync.generation
        ) {
          set({ kanbanError: clientError(error, KanbanErrorCode.Loading) });
        }
      } finally {
        if (
          request === sync.bootstrap &&
          requestGeneration === sync.generation
        ) {
          set({ isKanbanBootstrapping: false });
        }
      }
    },
    async createKanbanColumn(name) {
      const trimmed = name.trim();
      if (!trimmed) return undefined;
      return _mutateBoard(
        set,
        sync,
        KanbanErrorCode.Saving,
        (repository) => repository.createColumn({ name: trimmed }),
        (column) =>
          _changeBoard(set, sync, (board) => withKanbanColumn(board, column)),
      );
    },
    async renameKanbanColumn(columnId, name) {
      const trimmed = name.trim();
      if (!trimmed) return undefined;
      return _mutateBoard(
        set,
        sync,
        KanbanErrorCode.Saving,
        (repository) => repository.renameColumn(columnId, { name: trimmed }),
        (column) =>
          _changeBoard(set, sync, (board) => withKanbanColumn(board, column)),
      );
    },
    async reorderKanbanColumns(columnIds) {
      const { kanbanBoard } = get();
      if (!kanbanBoard || columnIds.length === 0) return false;
      const requestGeneration = sync.generation;
      const sequence = ++sync.order;
      set({
        kanbanBoard: {
          ...kanbanBoard,
          columns: applyKanbanColumnReorder(kanbanBoard.columns, columnIds),
        },
        kanbanError: undefined,
      });
      return _enqueueMutation(sync, async () => {
        if (requestGeneration !== sync.generation) return false;
        try {
          const columns = await container
            .get("IKanbanRepository")
            .reorderColumns({ columnIds });
          if (requestGeneration !== sync.generation) return false;
          _changeConfirmedBoard(sync, (board) => ({ ...board, columns }));
          if (sequence === sync.order) {
            _changeShownBoard(set, (board) => ({ ...board, columns }));
          }
          return true;
        } catch (error) {
          if (requestGeneration !== sync.generation) return false;
          if (sequence === sync.order) {
            set({
              kanbanBoard: sync.confirmedBoard
                ? {
                    ...sync.confirmedBoard,
                    cards: _replayPendingMoves(sync, sync.confirmedBoard.cards),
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
      const remainingColumns = await _mutateBoard(
        set,
        sync,
        KanbanErrorCode.Deleting,
        (repository) => repository.deleteColumn(columnId),
        (columns) =>
          _changeBoard(set, sync, (board) =>
            withoutKanbanColumn(board, columnId, columns),
          ),
      );
      return Boolean(remainingColumns);
    },
    async createKanbanTag(input) {
      const name = input.name.trim();
      if (!name) return undefined;
      return _mutateBoard(
        set,
        sync,
        KanbanErrorCode.Saving,
        (repository) => repository.createTag({ name, color: input.color }),
        (tag) => _changeBoard(set, sync, (board) => withKanbanTag(board, tag)),
      );
    },
    async updateKanbanTag(tagId, patch) {
      return _mutateBoard(
        set,
        sync,
        KanbanErrorCode.Saving,
        (repository) =>
          repository.updateTag(tagId, {
            name: patch.name?.trim(),
            color: patch.color,
          }),
        (tag) => _changeBoard(set, sync, (board) => withKanbanTag(board, tag)),
      );
    },
    async deleteKanbanTag(tagId) {
      const isDeleted = await _mutateBoard(
        set,
        sync,
        KanbanErrorCode.Deleting,
        async (repository) => {
          await repository.deleteTag(tagId);
          return true;
        },
        () =>
          _changeBoard(set, sync, (board) => withoutKanbanTag(board, tagId)),
      );
      return Boolean(isDeleted);
    },
    async createKanbanCard(input) {
      const title = input.title.trim();
      if (!title) return undefined;
      const answer = await _mutateBoard(
        set,
        sync,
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
        (saved) =>
          _changeCards(set, sync, (board) => withKanbanCard(board, saved)),
        (error) => _noteLostAnswer(sync, error),
      );
      return answer?.card;
    },
    async updateKanbanCard(cardId, patch) {
      const answer = await _mutateBoard(
        set,
        sync,
        KanbanErrorCode.Saving,
        (repository) => repository.updateCard(cardId, patch),
        (saved) =>
          _changeCards(set, sync, (board) => withKanbanCard(board, saved)),
        (error) => _noteLostAnswer(sync, error),
      );
      return answer?.card;
    },
    async moveKanbanCard(cardId, columnId, position) {
      const { kanbanBoard } = get();
      if (!kanbanBoard) return false;
      const requestGeneration = sync.generation;
      const move: KanbanCardMove = { cardId, columnId, position };
      sync.pendingMoves = [...sync.pendingMoves, move];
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
      return _enqueueMutation(sync, async () => {
        if (requestGeneration !== sync.generation) return false;
        try {
          const positions = await container
            .get("IKanbanRepository")
            .moveCard(cardId, { columnId, position });
          if (requestGeneration !== sync.generation) return false;
          sync.pendingMoves = sync.pendingMoves.filter((item) => item !== move);
          await _changeCards(set, sync, (board) =>
            withKanbanCardPositions(board, positions),
          );
          return true;
        } catch (error) {
          if (requestGeneration !== sync.generation) return false;
          sync.pendingMoves = sync.pendingMoves.filter((item) => item !== move);
          _noteLostAnswer(sync, error);
          _showConfirmedCards(set, sync);
          set({ kanbanError: clientError(error, KanbanErrorCode.Moving) });
          return false;
        }
      });
    },
    async deleteKanbanCard(cardId) {
      const positions = await _mutateBoard(
        set,
        sync,
        KanbanErrorCode.Deleting,
        (repository) => repository.deleteCard(cardId),
        (changed) =>
          _changeCards(set, sync, (board) =>
            withoutKanbanCard(board, cardId, changed),
          ),
        (error) => _noteLostAnswer(sync, error),
      );
      return Boolean(positions);
    },
  };
};

async function _mutateBoard<T>(
  set: SetOwn<KanbanService>,
  sync: KanbanSync,
  errorCode: KanbanErrorCode,
  send: (repository: IKanbanRepository) => Promise<T>,
  show: (answer: T) => void | Promise<void>,
  onFailure?: (error: unknown) => void,
): Promise<T | undefined> {
  const requestGeneration = sync.generation;
  sync.pendingSubmissions += 1;
  try {
    set({ isKanbanSubmitting: true, kanbanError: undefined });
    return await _enqueueMutation(sync, async () => {
      if (requestGeneration !== sync.generation) return undefined;
      try {
        const answer = await send(container.get("IKanbanRepository"));
        if (requestGeneration !== sync.generation) return undefined;
        await show(answer);
        return answer;
      } catch (error) {
        if (requestGeneration !== sync.generation) return undefined;
        if (onFailure) onFailure(error);
        set({ kanbanError: clientError(error, errorCode) });
        return undefined;
      }
    });
  } finally {
    if (requestGeneration === sync.generation) {
      sync.pendingSubmissions = Math.max(0, sync.pendingSubmissions - 1);
      if (sync.pendingSubmissions === 0) set({ isKanbanSubmitting: false });
    }
  }
}

function _enqueueMutation<T>(
  sync: KanbanSync,
  operation: () => Promise<T>,
): Promise<T> {
  const next = sync.mutationQueue.then(operation, operation);
  sync.mutationQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function _changeBoard(
  set: SetOwn<KanbanService>,
  sync: KanbanSync,
  change: KanbanBoardChange,
) {
  _changeConfirmedBoard(sync, change);
  _changeShownBoard(set, change);
}

async function _changeCards(
  set: SetOwn<KanbanService>,
  sync: KanbanSync,
  change: KanbanBoardChange,
) {
  _changeConfirmedBoard(sync, change);
  _showConfirmedCards(set, sync);
  if (sync.hasLostAnswer) await _recoverLostAnswer(set, sync);
}

function _changeConfirmedBoard(sync: KanbanSync, change: KanbanBoardChange) {
  if (sync.confirmedBoard) sync.confirmedBoard = change(sync.confirmedBoard);
}

function _showConfirmedCards(set: SetOwn<KanbanService>, sync: KanbanSync) {
  if (!sync.confirmedBoard) return;
  const cards = _replayPendingMoves(sync, sync.confirmedBoard.cards);
  _changeShownBoard(set, (board) => ({ ...board, cards }));
}

function _replayPendingMoves(sync: KanbanSync, cards: KanbanCardResponseDTO[]) {
  return sync.pendingMoves.reduce(
    (moved, move) =>
      applyKanbanCardMove(moved, move.cardId, move.columnId, move.position),
    cards,
  );
}

function _noteLostAnswer(sync: KanbanSync, error: unknown) {
  if (error instanceof ApiError && error.statusCode < 500) return;
  sync.hasLostAnswer = true;
}

async function _recoverLostAnswer(
  set: SetOwn<KanbanService>,
  sync: KanbanSync,
) {
  const requestGeneration = sync.generation;
  try {
    const { cards } = await container.get("IKanbanRepository").getBoard();
    if (requestGeneration !== sync.generation) return;
    sync.hasLostAnswer = false;
    _changeConfirmedBoard(sync, (board) => ({ ...board, cards }));
    _showConfirmedCards(set, sync);
  } catch {
    return;
  }
}

function _changeShownBoard(
  set: SetOwn<KanbanService>,
  change: KanbanBoardChange,
) {
  set((state) => {
    if (!state.kanbanBoard) return {};
    return { kanbanBoard: change(state.kanbanBoard) };
  });
}
