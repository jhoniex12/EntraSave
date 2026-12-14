import type { AuthContext } from '@/utils/auth-context';
import { NotFoundError, ValidationError } from '@/utils/app-error';
import { noteRepository } from '@/repositories/note.prisma';
import type { NoteRecord, NoteRepository, NoteWrite } from '@/repositories/note.repository';
import { toNoteDTO, type NoteDTO, type NoteDoneDTO, type NoteOccurrenceDTO } from '@/dto/note.dto';
import type { CreateNoteInput, SetNoteDoneInput, UpdateNoteInput } from '@/schemas/note.schema';

/** Upper bound on notes per user, so one account cannot grow without limit. */
const MAX_NOTES = 2_000;

/**
 * Calendar notes and reminders. A note sits on one day; a MONTHLY note repeats
 * on the same day-of-month from its start date onward, falling on the last day
 * of shorter months (a note on the 31st shows on 30 April and 28/29 February).
 * Each occurrence can be ticked off on its own, so completing this month's
 * reminder leaves next month's open.
 */
export class NoteService {
  constructor(private readonly repo: NoteRepository) {}

  /** Every note occurrence in one calendar month, ordered by day. */
  async listMonth(ctx: AuthContext, year: number, month: number): Promise<NoteOccurrenceDTO[]> {
    const from = new Date(Date.UTC(year, month, 1));
    const to = new Date(Date.UTC(year, month + 1, 1));
    const [notes, done] = await Promise.all([
      this.repo.listForRange(ctx.userId, from, to),
      this.repo.listDoneForRange(ctx.userId, from, to),
    ]);
    const doneKeys = new Set(done.map((row) => `${row.noteId}|${isoDay(row.date)}`));
    return notes
      .map((note) => {
        const date = occurrenceIn(note, year, month);
        return { ...toNoteDTO(note), date, done: doneKeys.has(`${note.id}|${date}`) };
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  async create(ctx: AuthContext, input: CreateNoteInput): Promise<NoteDTO> {
    if ((await this.repo.count(ctx.userId)) >= MAX_NOTES) {
      throw new ValidationError({ title: [`You can keep up to ${MAX_NOTES} notes. Delete some to add more.`] });
    }
    const note = await this.repo.create(ctx.userId, {
      date: parseDay(input.date),
      title: input.title,
      details: input.details || null,
      repeat: input.repeat,
    });
    return toNoteDTO(note);
  }

  async update(ctx: AuthContext, input: UpdateNoteInput): Promise<NoteDTO> {
    const existing = await this.repo.findOwned(ctx.userId, input.id);
    if (!existing) throw new NotFoundError('Note not found');
    const data: Partial<NoteWrite> = {};
    if (input.date !== undefined) data.date = parseDay(input.date);
    if (input.title !== undefined) data.title = input.title;
    if (input.details !== undefined) data.details = input.details || null;
    if (input.repeat !== undefined) data.repeat = input.repeat;
    // Moving the note or changing how it repeats changes which days it falls
    // on, so ticks recorded for the old days no longer apply.
    const moved = (data.date !== undefined && data.date.getTime() !== existing.date.getTime())
      || (data.repeat !== undefined && data.repeat !== existing.repeat);
    const note = await this.repo.update(ctx.userId, input.id, data, moved);
    if (!note) throw new NotFoundError('Note not found');
    return toNoteDTO(note);
  }

  async remove(ctx: AuthContext, id: string): Promise<{ id: string }> {
    if ((await this.repo.remove(ctx.userId, id)) === 0) throw new NotFoundError('Note not found');
    return { id };
  }

  /** Tick or untick one occurrence; the day must be one the note falls on. */
  async setDone(ctx: AuthContext, input: SetNoteDoneInput): Promise<NoteDoneDTO> {
    const note = await this.repo.findOwned(ctx.userId, input.id);
    if (!note) throw new NotFoundError('Note not found');
    const [y, m] = input.date.split('-').map(Number) as [number, number];
    const isOccurrence = note.repeat === 'MONTHLY'
      ? input.date >= isoDay(note.date) && occurrenceIn(note, y, m - 1) === input.date
      : input.date === isoDay(note.date);
    if (!isOccurrence) throw new ValidationError({ date: ['This note does not fall on that day'] });
    await this.repo.setDone(ctx.userId, note.id, parseDay(input.date), input.done);
    return { id: note.id, date: input.date, done: input.done };
  }
}

/** The day ("YYYY-MM-DD") a note falls on in the given month. */
function occurrenceIn(note: NoteRecord, year: number, month: number): string {
  if (note.repeat !== 'MONTHLY') return isoDay(note.date);
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return dayKey(year, month, Math.min(note.date.getUTCDate(), lastDay));
}

function parseDay(value: string): Date {
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function dayKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const noteService = new NoteService(noteRepository);
