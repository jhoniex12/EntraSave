import type { AuthContext } from '@/utils/auth-context';
import { NotFoundError, ValidationError } from '@/utils/app-error';
import { noteRepository } from '@/repositories/note.prisma';
import type { NoteRepository, NoteWrite } from '@/repositories/note.repository';
import { toNoteDTO, type NoteDTO, type NoteOccurrenceDTO } from '@/dto/note.dto';
import type { CreateNoteInput, UpdateNoteInput } from '@/schemas/note.schema';

/** Upper bound on notes per user, so one account cannot grow without limit. */
const MAX_NOTES = 2_000;

/**
 * Calendar notes and reminders. A note sits on one day; a MONTHLY note repeats
 * on the same day-of-month from its start date onward, falling on the last day
 * of shorter months (a note on the 31st shows on 30 April and 28/29 February).
 */
export class NoteService {
  constructor(private readonly repo: NoteRepository) {}

  /** Every note occurrence in one calendar month, ordered by day. */
  async listMonth(ctx: AuthContext, year: number, month: number): Promise<NoteOccurrenceDTO[]> {
    const from = new Date(Date.UTC(year, month, 1));
    const to = new Date(Date.UTC(year, month + 1, 1));
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const notes = await this.repo.listForRange(ctx.userId, from, to);
    return notes
      .map((note) => {
        const day = note.repeat === 'MONTHLY' ? Math.min(note.date.getUTCDate(), lastDay) : note.date.getUTCDate();
        return { ...toNoteDTO(note), date: dayKey(year, month, day) };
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
    const data: Partial<NoteWrite> = {};
    if (input.date !== undefined) data.date = parseDay(input.date);
    if (input.title !== undefined) data.title = input.title;
    if (input.details !== undefined) data.details = input.details || null;
    if (input.repeat !== undefined) data.repeat = input.repeat;
    const note = await this.repo.update(ctx.userId, input.id, data);
    if (!note) throw new NotFoundError('Note not found');
    return toNoteDTO(note);
  }

  async remove(ctx: AuthContext, id: string): Promise<{ id: string }> {
    if ((await this.repo.remove(ctx.userId, id)) === 0) throw new NotFoundError('Note not found');
    return { id };
  }
}

function parseDay(value: string): Date {
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

function dayKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const noteService = new NoteService(noteRepository);
