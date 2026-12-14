/**
 * Calendar notes — repository INTERFACE (ARCHITECTURE.md §1 seam). Every method
 * is scoped by `userId`; ownership is enforced in the query `where`.
 */
export interface NoteRecord {
  id: string;
  /** UTC midnight of the note's (first) day. */
  date: Date;
  title: string;
  details: string | null;
  /** "NONE" | "MONTHLY" */
  repeat: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface NoteWrite {
  date: Date;
  title: string;
  details: string | null;
  repeat: string;
}

/** A ticked-off occurrence: the note and the day it was done for. */
export interface NoteDoneRecord {
  noteId: string;
  date: Date;
}

export interface NoteRepository {
  /** One-off notes dated in [from, to) and repeating notes that start before `to`. */
  listForRange(userId: string, from: Date, to: Date): Promise<NoteRecord[]>;
  /** Completed occurrences whose day falls in [from, to). */
  listDoneForRange(userId: string, from: Date, to: Date): Promise<NoteDoneRecord[]>;
  findOwned(userId: string, id: string): Promise<NoteRecord | null>;
  count(userId: string): Promise<number>;
  create(userId: string, data: NoteWrite): Promise<NoteRecord>;
  /**
   * Returns null when the note does not exist or belongs to someone else.
   * `clearDone` removes the note's completed occurrences in the same transaction.
   */
  update(userId: string, id: string, data: Partial<NoteWrite>, clearDone: boolean): Promise<NoteRecord | null>;
  /** Removes the note and its completed occurrences; returns rows removed (0 or 1). */
  remove(userId: string, id: string): Promise<number>;
  /** Marks (`done`) or unmarks one occurrence. Idempotent either way. */
  setDone(userId: string, noteId: string, date: Date, done: boolean): Promise<void>;
}
