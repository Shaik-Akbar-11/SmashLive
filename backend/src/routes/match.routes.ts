import express from 'express';
import jwt from 'jsonwebtoken';
import { matchController } from '../controllers/match.controller';
import { protect } from '../middlewares/auth.middleware';
import { matchOwner, matchAdmin } from '../middlewares/owner.middleware';
import { User } from '../models/User';
import { config } from '../config';

const router = express.Router();

// Optional auth — sets req.user if token present, never blocks
const optionalProtect = async (req: any, _res: any, next: any) => {
  try {
    const auth = req.headers.authorization;
    if (auth?.startsWith('Bearer ')) {
      const token = auth.split(' ')[1];
      const decoded: any = jwt.verify(token, config.jwtSecret);
      req.user = await User.findById(decoded.id).select('-password');
    }
  } catch {}
  next();
};

// ── Public ────────────────────────────────────────────────────────────────────
router.get('/',    matchController.getAll);
router.get('/:id', matchController.getById);
router.post('/',   optionalProtect, matchController.create);

// ── Scoring (creator + assigned scorer + referee/admin) ───────────────────────
router.post('/:id/start',          protect, matchOwner, matchController.start);
router.post('/:id/score',          protect, matchOwner, matchController.scorePoint);
router.post('/:id/undo',           protect, matchOwner, matchController.undoPoint);
router.post('/:id/correct-score',  protect, matchOwner, matchController.correctScore);

// ── Penalty / fault (scorer + referee/admin) ──────────────────────────────────
router.post('/:id/penalty',        protect, matchOwner, matchController.addPenalty);
router.get('/:id/penalties',       matchController.getPenalties);

// ── Scorer management (creator + referee/admin only) ──────────────────────────
router.post('/:id/transfer-scorer', protect, matchAdmin, matchController.transferScorer);

// ── Break management (scorer + referee/admin) ─────────────────────────────────
router.post('/:id/break/start',    protect, matchOwner, matchController.startBreak);
router.post('/:id/break/end',      protect, matchOwner, matchController.endBreak);

// ── Court & ends (creator + referee/admin) ────────────────────────────────────
router.post('/:id/court',          protect, matchAdmin, matchController.changeCourt);
router.post('/:id/change-ends',    protect, matchAdmin, matchController.changeEnds);

// ── Match management (creator + referee/admin) ────────────────────────────────
router.post('/:id/end',            protect, matchAdmin, matchController.endMatch);
router.post('/:id/abandon',        protect, matchAdmin, matchController.abandonMatch);
router.post('/:id/walkover',       protect, matchAdmin, matchController.declareWalkover);
router.post('/:id/retire',         protect, matchAdmin, matchController.recordRetirement);
router.post('/:id/disqualify',     protect, matchAdmin, matchController.recordDisqualification);
router.patch('/:id/settings',      protect, matchAdmin, matchController.updateSettings);

// ── Audit log ─────────────────────────────────────────────────────────────────
router.get('/:id/audit',           matchController.getAuditLog);

// ── Delete ────────────────────────────────────────────────────────────────────
router.delete('/:id', protect, matchAdmin, async (req: any, res) => {
  try {
    const { Match } = await import('../models/Match');
    const match = await Match.findByIdAndDelete(req.params.id);
    if (!match) return res.status(404).json({ message: 'Match not found' });
    res.json({ message: 'Match deleted' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
