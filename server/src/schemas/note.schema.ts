import { z } from 'zod';

/**
 * Calendar notes — Zod validation layer (ARCHITECTURE.md §8). A note is pinned
 * to a calendar day; MONTHLY notes repeat on that day-of-month. Dates are bare
 * "YYYY-MM-DD" days (the app's wall-clock model), never timestamps.
 */
export const NOTE_REPEATS = ['NONE', 'MONTHLY'] as const;

const Day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date')
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number) as [number, number, number];
    const date = new Date(Date.UTC(y, m - 1, d));
    return y >= 2000 && y <= 2100 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  }, 'Invalid date');

const Title = z.string().trim().min(1, 'Enter a title').max(120);
const Details = z.string().trim().max(1000);

export const CreateNoteSchema = z.object({
  date: Day,
  title: Title,
  details: Details.optional(),
  repeat: z.enum(NOTE_REPEATS).default('NONE'),
}).strict();
export type CreateNoteInput = z.infer<typeof CreateNoteSchema>;

export const UpdateNoteSchema = z.object({
  id: z.string().cuid(),
  date: Day.optional(),
  title: Title.optional(),
  details: Details.nullable().optional(),
  repeat: z.enum(NOTE_REPEATS).optional(),
}).strict();
export type UpdateNoteInput = z.infer<typeof UpdateNoteSchema>;

export const DeleteNoteSchema = z.object({
  id: z.string().cuid(),
}).strict();
export type DeleteNoteInput = z.infer<typeof DeleteNoteSchema>;

/** Notes falling in one calendar month; `month` is 0-based (0 = January). */
export const ListNotesSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(0).max(11),
}).strict();
export type ListNotesInput = z.infer<typeof ListNotesSchema>;

/** Tick or untick one occurrence of a note (for MONTHLY notes, one month). */
export const SetNoteDoneSchema = z.object({
  id: z.string().cuid(),
  date: Day,
  done: z.boolean(),
}).strict();
export type SetNoteDoneInput = z.infer<typeof SetNoteDoneSchema>;
