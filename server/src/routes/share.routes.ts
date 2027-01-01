import { Router } from 'express';
import {
  acceptShareInvite,
  cancelShareInvite,
  createShareInvite,
  leaveShare,
  previewShareInvite,
  removeShareViewer,
  shareAccess,
  shareCounts,
  sharedAccounts,
  sharedMonth,
} from '@/controllers/share.controller';

/** Account sharing — URL wiring. Controllers hold the policy. */
export const shareRoutes = Router();

// Owner
shareRoutes.post('/access', shareAccess);
shareRoutes.post('/counts', shareCounts);
shareRoutes.post('/invite', createShareInvite);
shareRoutes.post('/cancel-invite', cancelShareInvite);
shareRoutes.post('/remove', removeShareViewer);
// Viewer
shareRoutes.post('/preview', previewShareInvite);
shareRoutes.post('/accept', acceptShareInvite);
shareRoutes.post('/leave', leaveShare);
shareRoutes.post('/accounts', sharedAccounts);
shareRoutes.post('/month', sharedMonth);
