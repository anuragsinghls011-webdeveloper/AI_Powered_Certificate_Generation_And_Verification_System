const express = require('express');
const router = express.Router();
const { getAllEvents, createEvent, deleteEvent, completeEvent, retryEventReport } = require('../controllers/eventController');
const { requirePermission } = require('../middleware/authMiddleware');

// privateBoundary in app.js already executes authenticateUser() + resolveOrganization().
router.get('/', requirePermission('events.read'), getAllEvents);
router.post('/', requirePermission('events.create'), createEvent);
const adminEventAction = [
  requirePermission('events.create'),
  (req, res, next) => ['admin', 'super_admin'].includes(req.membership?.role)
    ? next() : res.status(403).json({ error: 'Only organization admins can complete events.' })
];
router.post('/:id/complete', ...adminEventAction, completeEvent);
router.post('/:id/report-delivery/retry', ...adminEventAction, retryEventReport);
router.delete('/:id', requirePermission('events.delete'), deleteEvent);

module.exports = router;
