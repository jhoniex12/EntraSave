import { defineRoute } from '@/utils/define-route';
import { noteService } from '@/services/note.service';
import { CreateNoteSchema, DeleteNoteSchema, ListNotesSchema, SetNoteDoneSchema, UpdateNoteSchema } from '@/schemas/note.schema';

/**
 * Calendar notes — controllers (docs/ARCHITECTURE.md §8). Owner-scoped via
 * ctx.userId. Audit records carry the note id only, never its text.
 */
export const listNotes = defineRoute({
  name: 'note.list',
  permission: 'notes.read',
  rateLimit: 'note.read',
  schema: ListNotesSchema,
  handler: ({ ctx, input }) => noteService.listMonth(ctx, input.year, input.month),
  audit: false,
});

export const createNote = defineRoute({
  name: 'note.create',
  permission: 'notes.write',
  rateLimit: 'note.write',
  schema: CreateNoteSchema,
  handler: ({ ctx, input }) => noteService.create(ctx, input),
  audit: ({ output }) => ({ action: 'note.create', resourceType: 'note', resourceId: output.id }),
});

export const updateNote = defineRoute({
  name: 'note.update',
  permission: 'notes.write',
  rateLimit: 'note.write',
  schema: UpdateNoteSchema,
  handler: ({ ctx, input }) => noteService.update(ctx, input),
  audit: ({ output }) => ({ action: 'note.update', resourceType: 'note', resourceId: output.id }),
});

export const deleteNote = defineRoute({
  name: 'note.delete',
  permission: 'notes.write',
  rateLimit: 'note.write',
  schema: DeleteNoteSchema,
  handler: ({ ctx, input }) => noteService.remove(ctx, input.id),
  audit: ({ input }) => ({ action: 'note.delete', resourceType: 'note', resourceId: input.id }),
});

export const setNoteDone = defineRoute({
  name: 'note.done',
  permission: 'notes.write',
  rateLimit: 'note.write',
  schema: SetNoteDoneSchema,
  handler: ({ ctx, input }) => noteService.setDone(ctx, input),
  audit: ({ input }) => ({ action: 'note.done', resourceType: 'note', resourceId: input.id, metadata: { done: input.done } }),
});
