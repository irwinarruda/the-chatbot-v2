import { z } from "zod";
import { defineEndpoint } from "~/shared/contracts/http/endpoint";
import {
  CreateNoteRequestDTO,
  NoteItemResponseDTO,
  NotesResponseDTO,
  RefineNoteRequestDTO,
  RefineNoteResponseDTO,
  SaveNoteRequestDTO,
} from "./note";

const params = z.object({ noteId: z.uuid() });

export const noteEndpoints = {
  list: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/notes",
    query: z.object({ q: z.string().optional() }),
    result: NotesResponseDTO,
  }),
  create: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/notes",
    body: CreateNoteRequestDTO,
    result: NoteItemResponseDTO,
  }),
  refine: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/notes/refine",
    body: RefineNoteRequestDTO,
    result: RefineNoteResponseDTO,
  }),
  get: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/notes/$noteId",
    params,
    result: NoteItemResponseDTO,
  }),
  update: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/notes/$noteId",
    params,
    body: SaveNoteRequestDTO,
    result: NoteItemResponseDTO,
  }),
  delete: defineEndpoint({
    method: "DELETE",
    path: "/api/v1/web/notes/$noteId",
    params,
  }),
};
