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

export interface NoteRepository {
  /** One-off notes dated in [from, to) and repeating notes that start before `to`. */
  listForRange(userId: string, from: Date, to: Date): Promise<NoteRecord[]>;
  count(userId: string): Promise<number>;
  create(userId: string, data: NoteWrite): Promise<NoteRecord>;
  /** Returns null when the note does not exist or belongs to someone else. */
  update(userId: string, id: string, data: Partial<NoteWrite>): Promise<NoteRecord | null>;
  /** Returns the number of rows removed (0 or 1). */
  remove(userId: string, id: string): Promise<number>;
}
