import type { NoteRecord } from '@/repositories/note.repository';

/**
 * Calendar notes — DTO layer (ARCHITECTURE.md §8). Days cross the boundary as
 * "YYYY-MM-DD" strings; ownership fields never do.
 */
export interface NoteDTO {
  id: string;
  title: string;
  details: string | null;
  repeat: 'NONE' | 'MONTHLY';
  /** The note's day; for MONTHLY notes, the first day it repeats from. */
  startDate: string;
  createdAt: string;
  updatedAt: string;
}

/** A note as it falls in a requested month. */
export interface NoteOccurrenceDTO extends NoteDTO {
  /** The day this occurrence falls on ("YYYY-MM-DD"). */
  date: string;
  /** Whether this occurrence has been ticked off. */
  done: boolean;
}

export interface NoteDoneDTO {
  id: string;
  date: string;
  done: boolean;
}

export function toNoteDTO(note: NoteRecord): NoteDTO {
  return {
    id: note.id,
    title: note.title,
    details: note.details,
    repeat: note.repeat === 'MONTHLY' ? 'MONTHLY' : 'NONE',
    startDate: note.date.toISOString().slice(0, 10),
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  };
}
