import { Router } from 'express'
import * as ctrl from '../controllers/dashboardController.js'
import { authenticate, authorize } from '../utils/authMiddleware.js'

const router = Router()
router.get('/summary', authenticate, authorize('cert:view'), ctrl.summary) // 1.4.1 Secretary

export const bhwRouter = Router()
bhwRouter.get('/summary', authenticate, authorize('summary:view'), ctrl.bhwSummary) // 2.3.1 BHW

export default router
