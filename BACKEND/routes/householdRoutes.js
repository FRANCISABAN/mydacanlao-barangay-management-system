import { Router } from 'express'
import * as ctrl from '../controllers/householdController.js'
import { authenticate, authorize, forbid } from '../utils/authMiddleware.js'

const router = Router()
router.use(authenticate)

router.get('/', authorize('household:view'), ctrl.list) // 2.2.3 / 2.2.2
router.post('/', authorize('household:create'), ctrl.create) // 2.2.1 / 2.2.2 (BHW only)
router.get('/:id', authorize('household:view'), ctrl.get) // 2.2.3
router.get('/:id/members', authorize('household:view'), ctrl.members) // 2.2.3
router.put('/:id', authorize('household:edit'), ctrl.update) // 2.2.3 (BHW and Secretary)

router.delete('/:id', forbid('Household records cannot be deleted.'))

export default router
