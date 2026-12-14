import { Prisma } from '@prisma/client';
import { prisma } from '@/config/prisma';
import type { NoteDoneRecord, NoteRecord, NoteRepository, NoteWrite } from '@/repositories/note.repository';

const SELECT = {
  id: true,
  date: true,
  title: true,
  details: true,
  repeat: true,
  createdAt: true,
  updatedAt: true,
} as const;

class PrismaNoteRepository implements NoteRepository {
  async listForRange(userId: string, from: Date, to: Date): Promise<NoteRecord[]> {
    return prisma.calendarNote.findMany({
      where: {
        userId,
        OR: [
          { repeat: 'NONE', date: { gte: from, lt: to } },
          { repeat: 'MONTHLY', date: { lt: to } },
        ],
      },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      select: SELECT,
    });
  }

  async listDoneForRange(userId: string, from: Date, to: Date): Promise<NoteDoneRecord[]> {
    return prisma.calendarNoteDone.findMany({
      where: { userId, date: { gte: from, lt: to } },
      select: { noteId: true, date: true },
    });
  }

  async findOwned(userId: string, id: string): Promise<NoteRecord | null> {
    return prisma.calendarNote.findFirst({ where: { id, userId }, select: SELECT });
  }

  async count(userId: string): Promise<number> {
    return prisma.calendarNote.count({ where: { userId } });
  }

  async create(userId: string, data: NoteWrite): Promise<NoteRecord> {
    return prisma.calendarNote.create({ data: { userId, ...data }, select: SELECT });
  }

  async update(userId: string, id: string, data: Partial<NoteWrite>, clearDone: boolean): Promise<NoteRecord | null> {
    return prisma.$transaction(async (tx) => {
      const result = await tx.calendarNote.updateMany({ where: { id, userId }, data });
      if (result.count === 0) return null;
      if (clearDone) await tx.calendarNoteDone.deleteMany({ where: { noteId: id, userId } });
      return tx.calendarNote.findFirst({ where: { id, userId }, select: SELECT });
    });
  }

  async remove(userId: string, id: string): Promise<number> {
    return prisma.$transaction(async (tx) => {
      // The note relation is NoAction, so completions go first.
      await tx.calendarNoteDone.deleteMany({ where: { noteId: id, userId } });
      const result = await tx.calendarNote.deleteMany({ where: { id, userId } });
      return result.count;
    });
  }

  async setDone(userId: string, noteId: string, date: Date, done: boolean): Promise<void> {
    if (!done) {
      await prisma.calendarNoteDone.deleteMany({ where: { noteId, date, userId } });
      return;
    }
    try {
      await prisma.calendarNoteDone.create({ data: { noteId, userId, date } });
    } catch (err) {
      // Already done (double tap, retry): the end state is what was asked for.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return;
      throw err;
    }
  }
}

export const noteRepository: NoteRepository = new PrismaNoteRepository();
