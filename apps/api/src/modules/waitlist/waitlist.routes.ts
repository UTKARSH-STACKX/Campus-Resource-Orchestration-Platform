import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { ok, parse } from '../../utils/http.js';
import { joinWaitlist, leaveWaitlist, listMyWaitlist } from './waitlist.service.js';

export const waitlistRouter = Router();
waitlistRouter.use(authenticate);

waitlistRouter.get('/me', async (req, res) => {
  ok(req,res,await listMyWaitlist(req.user!.id));
});

waitlistRouter.post('/', async (req,res) => {
  const body = parse(z.object({
    resourceId:z.string().uuid(),
    startsAt:z.string().datetime({offset:true}),
    endsAt:z.string().datetime({offset:true}),
    units:z.number().int().min(1).max(10000).optional(),
  }),req.body);
  ok(req,res,await joinWaitlist(req.user!.id,{
    resourceId:body.resourceId,startsAt:new Date(body.startsAt),endsAt:new Date(body.endsAt),units:body.units,
  }),201);
});

waitlistRouter.delete('/:entryId', async (req,res) => {
  const {entryId}=parse(z.object({entryId:z.string().uuid()}),req.params);
  ok(req,res,await leaveWaitlist(req.user!.id,entryId,req.user!));
});
