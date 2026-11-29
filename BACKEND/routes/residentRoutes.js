import { Router } from 'express'
import * as ctrl from '../controllers/residentController.js'
import { authenticate, authorize, forbid } from '../utils/authMiddleware.js'

const router = Router()
router.use(authenticate)

// Each route names the permission it needs (config/roles.js). The Secretary only has resident:view,
// so every write below answers 403 for the Secretary (1.4.1). The BHW can do all of them (2.3.1).
router.get('/', authorize('resident:view'), ctrl.list) // 2.1.3 / 2.1.2
router.post('/', authorize('resident:create'), ctrl.create) // 2.1.1 / 2.1.2
router.get('/:id', authorize('resident:view'), ctrl.get) // 2.1.3
router.get('/:id/history', authorize('resident:edit'), ctrl.history) // 2.1.3 audit trail
router.put('/:id', authorize('resident:edit'), ctrl.update) // 2.1.3
router.patch('/:id/verification', authorize('resident:verify'), ctrl.verify) // 2.1.2
router.patch('/:id/household', authorize('household:assign'), ctrl.reassign) // 2.2.3

router.delete('/:id', forbid('Resident records cannot be deleted.'))

export default router
