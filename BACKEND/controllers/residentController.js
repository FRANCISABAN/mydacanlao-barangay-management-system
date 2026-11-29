import * as svc from '../services/residentService.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export const list = asyncHandler(async (req, res) => res.json(await svc.listResidents(req.query)))
export const get = asyncHandler(async (req, res) => res.json(await svc.getResident({ id: req.params.id })))
export const create = asyncHandler(async (req, res) => res.status(201).json(await svc.createResident(req.body, req.user)))
export const update = asyncHandler(async (req, res) => res.json(await svc.updateResident({ id: req.params.id, ...req.body }, req.user)))
export const verify = asyncHandler(async (req, res) => res.json(await svc.verifyResident({ id: req.params.id, ...req.body }, req.user)))
export const reassign = asyncHandler(async (req, res) => res.json(await svc.reassignResident({ id: req.params.id, ...req.body }, req.user)))
export const history = asyncHandler(async (req, res) => res.json(await svc.getHistory({ id: req.params.id })))
