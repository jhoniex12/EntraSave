import { prisma } from '@/config/prisma';
import type { NoteRecord, NoteRepository, NoteWrite } from '@/repositories/note.repository';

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

  async count(userId: string): Promise<number> {
    return prisma.calendarNote.count({ where: { userId } });
  }

  async create(userId: string, data: NoteWrite): Promise<NoteRecord> {
    return prisma.calendarNote.create({ data: { userId, ...data }, select: SELECT });
  }

  async update(userId: string, id: string, data: Partial<NoteWrite>): Promise<NoteRecord | null> {
    const result = await prisma.calendarNote.updateMany({ where: { id, userId }, data });
    if (result.count === 0) return null;
    return prisma.calendarNote.findFirst({ where: { id, userId }, select: SELECT });
  }

  async remove(userId: string, id: string): Promise<number> {
    const result = await prisma.calendarNote.deleteMany({ where: { id, userId } });
    return result.count;
  }
}

export const noteRepository: NoteRepository = new PrismaNoteRepository();
