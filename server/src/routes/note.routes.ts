import { Router } from 'express';
import { createNote, deleteNote, listNotes, setNoteDone, updateNote } from '@/controllers/note.controller';

/** Calendar notes — URL wiring. */
export const noteRoutes = Router();

noteRoutes.post('/list', listNotes);
noteRoutes.post('/create', createNote);
noteRoutes.post('/update', updateNote);
noteRoutes.post('/delete', deleteNote);
noteRoutes.post('/done', setNoteDone);
