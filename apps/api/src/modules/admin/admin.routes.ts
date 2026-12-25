import { Router } from 'express';
import { z } from 'zod';
import { pool, withTx } from '../../database/pool.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { conflict, notFound, unprocessable } from '../../utils/errors.js';
import { ok, parse } from '../../utils/http.js';
import { audit, notify } from '../notifications.js';
import { createBlock, deleteBlock } from '../resources/blocks.service.js';
import { createResource, getResource, listResources, RESOURCE_TYPES, updateResource } from '../resources/resources.service.js';

export const adminRouter = Router();
adminRouter.use(authenticate, requireRole('ADMIN'));

const uuid = z.string().uuid();

// ------------------------------------------------------------------ users
adminRouter.get('/users', async (req,res) => {
  const q=parse(z.object({
    search:z.string().trim().max(100).optional(),
    role:z.enum(['STUDENT','FACULTY','ADMIN']).optional(),
    status:z.enum(['PENDING_EMAIL','PENDING_APPROVAL','ACTIVE','REJECTED','SUSPENDED']).optional(),
    page:z.coerce.number().int().min(1).default(1),
    pageSize:z.coerce.number().int().min(1).max(100).default(50),
  }),req.query);
  const args:unknown[]=[]; const filters:string[]=[];
  if(q.search){args.push(`%${q.search}%`);filters.push(`(email ILIKE $${args.length} OR full_name ILIKE $${args.length})`);}
  if(q.role){args.push(q.role);filters.push(`role=$${args.length}::user_role`);}
  if(q.status){args.push(q.status);filters.push(`account_status=$${args.length}::account_status`);}
  const where=filters.length?`WHERE ${filters.join(' AND ')}`:'';
  const rows=await pool.query(
    `SELECT id,email,full_name AS "fullName",role,requested_role AS "requestedRole",account_status AS status,
            email_verified_at AS "emailVerifiedAt",created_at AS "createdAt"
       FROM users ${where} ORDER BY created_at DESC LIMIT $${args.length+1} OFFSET $${args.length+2}`,
    [...args,q.pageSize,(q.page-1)*q.pageSize]);
  ok(req,res,{items:rows.rows,page:q.page,pageSize:q.pageSize});
});

adminRouter.get('/users/pending', async (req, res) => {
  const r = await pool.query(
    `SELECT id, email, full_name AS "fullName", requested_role AS "requestedRole", email_verified_at AS "emailVerifiedAt", created_at AS "createdAt"
       FROM users WHERE account_status = 'PENDING_APPROVAL' ORDER BY created_at`);
  ok(req, res, r.rows);
});

adminRouter.patch('/users/:userId/approve', async (req, res) => {
  const { userId } = parse(z.object({ userId: uuid }), req.params);
  // Admins can grant STUDENT or FACULTY only. ADMIN accounts are provisioned by the seed script.
  const body = parse(z.object({ role: z.enum(['STUDENT', 'FACULTY']).optional() }), req.body ?? {});
  await withTx(async (c) => {
    const u = (await c.query(`SELECT requested_role, account_status FROM users WHERE id = $1 FOR UPDATE`, [userId])).rows[0];
    if (!u) throw notFound('User');
    if (u.account_status !== 'PENDING_APPROVAL') throw conflict('INVALID_STATE', `An account in status ${u.account_status} cannot be approved.`);
    const role = body.role ?? u.requested_role;
    await c.query(`UPDATE users SET account_status='ACTIVE', role=$2, approved_by=$3, approved_at=now(), updated_at=now() WHERE id=$1`, [userId, role, req.user!.id]);
    await audit(c, req.user!.id, 'USER_APPROVED', 'user', userId, { role });
    await notify(c, userId, 'ACCOUNT_APPROVED', 'Account approved', `Your ${role.toLowerCase()} account is active.`);
  });
  ok(req, res, { id: userId, status: 'ACTIVE' });
});

adminRouter.patch('/users/:userId/reject', async (req, res) => {
  const { userId } = parse(z.object({ userId: uuid }), req.params);
  const { reason } = parse(z.object({ reason: z.string().trim().min(1).max(300) }), req.body ?? {});
  await withTx(async (c) => {
    const r = await c.query(`UPDATE users SET account_status='REJECTED', rejection_reason=$2, updated_at=now() WHERE id=$1 AND account_status='PENDING_APPROVAL' RETURNING id`, [userId, reason]);
    if (!r.rowCount) throw conflict('INVALID_STATE', 'Only pending accounts can be rejected.');
    await audit(c, req.user!.id, 'USER_REJECTED', 'user', userId, { reason });
  });
  ok(req, res, { id: userId, status: 'REJECTED' });
});

adminRouter.patch('/users/:userId/suspend', async (req, res) => {
  const { userId } = parse(z.object({ userId: uuid }), req.params);
  if (userId === req.user!.id) throw unprocessable('You cannot suspend your own account.');
  await withTx(async (c) => {
    const r = await c.query(`UPDATE users SET account_status='SUSPENDED', updated_at=now() WHERE id=$1 AND role <> 'ADMIN' RETURNING id`, [userId]);
    if (!r.rowCount) throw notFound('User');
    // End every active session immediately.
    await c.query(`UPDATE refresh_sessions SET revoked_at = now() WHERE user_id=$1 AND revoked_at IS NULL`, [userId]);
    await audit(c, req.user!.id, 'USER_SUSPENDED', 'user', userId);
  });
  ok(req, res, { id: userId, status: 'SUSPENDED' });
});

// -------------------------------------------------------------- resources
const resourceBody = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(RESOURCE_TYPES),
  description: z.string().trim().max(2000).optional(),
  building: z.string().trim().max(100).optional(),
  room: z.string().trim().max(100).optional(),
  capacity: z.number().int().min(1).max(10000),
  bookingMode: z.enum(['EXCLUSIVE', 'CAPACITY']),
  slotMinutes: z.number().int().refine((n) => [15, 30, 60, 120].includes(n), 'slotMinutes must be 15, 30, 60 or 120').optional(),
  requiresApproval: z.boolean().optional(),
  minDurationMinutes: z.number().int().min(5).max(1440).optional(),
  maxDurationMinutes: z.number().int().min(5).max(1440).optional(),
  features: z.array(z.object({ name: z.string().trim().min(1).max(80), value: z.string().trim().max(200).optional() })).max(50).optional(),
  hours: z.array(z.object({ weekday: z.number().int().min(0).max(6), opensAt: z.string().regex(/^\d{2}:\d{2}$/), closesAt: z.string().regex(/^\d{2}:\d{2}$/), isClosed: z.boolean().optional() })).max(7).optional(),
});

adminRouter.get('/resources', async (req, res) => {
  const q = parse(z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(50) }), req.query);
  ok(req, res, await listResources({ ...q, includeInactive: true }));
});

adminRouter.post('/resources', async (req, res) => {
  ok(req, res, await createResource(parse(resourceBody, req.body), req.user!.id), 201);
});

adminRouter.get('/resources/:resourceId', async (req, res) => {
  ok(req, res, await getResource(parse(z.object({ resourceId: uuid }), req.params).resourceId, true));
});

adminRouter.patch('/resources/:resourceId', async (req, res) => {
  const patch = parse(resourceBody.pick({ name: true, description: true, building: true, room: true, capacity: true, slotMinutes: true, requiresApproval: true, minDurationMinutes: true, maxDurationMinutes: true, bookingMode: true }).partial().extend({ status: z.enum(['ACTIVE', 'DISABLED', 'MAINTENANCE', 'ARCHIVED']).optional() }), req.body);
  ok(req, res, await updateResource(parse(z.object({ resourceId: uuid }), req.params).resourceId, patch, req.user!.id));
});

adminRouter.get('/resources/:resourceId/managers', async (req,res) => {
  const {resourceId}=parse(z.object({resourceId:uuid}),req.params);
  const rows=await pool.query(
    `SELECT u.id,u.full_name AS "fullName",u.email
       FROM resource_managers rm JOIN users u ON u.id=rm.user_id
      WHERE rm.resource_id=$1 AND u.account_status='ACTIVE' ORDER BY u.full_name`,[resourceId]);
  ok(req,res,rows.rows);
});

adminRouter.get('/resources/:resourceId/blocks', async (req,res) => {
  const {resourceId}=parse(z.object({resourceId:uuid}),req.params);
  const rows=await pool.query(
    `SELECT id,starts_at AS "startsAt",ends_at AS "endsAt",reason,created_at AS "createdAt"
       FROM resource_blocks WHERE resource_id=$1 AND ends_at > now() ORDER BY starts_at LIMIT 100`,[resourceId]);
  ok(req,res,rows.rows);
});

adminRouter.post('/resources/:resourceId/blocks', async (req, res) => {
  const { resourceId } = parse(z.object({ resourceId: uuid }), req.params);
  const b = parse(z.object({
    startsAt: z.string().datetime({ offset: true }), endsAt: z.string().datetime({ offset: true }),
    reason: z.string().trim().min(1).max(300), conflictPolicy: z.enum(['REJECT', 'CANCEL_AFFECTED']).default('REJECT'),
  }), req.body);
  ok(req, res, await createBlock({ resourceId, startsAt: new Date(b.startsAt), endsAt: new Date(b.endsAt), reason: b.reason, actorId: req.user!.id, conflictPolicy: b.conflictPolicy }), 201);
});

adminRouter.delete('/resources/:resourceId/blocks/:blockId', async (req, res) => {
  const p = parse(z.object({ resourceId: uuid, blockId: uuid }), req.params);
  await deleteBlock(p.resourceId, p.blockId, req.user!.id);
  res.status(204).end();
});

adminRouter.post('/resources/:resourceId/managers', async (req, res) => {
  const { resourceId } = parse(z.object({ resourceId: uuid }), req.params);
  const { userId } = parse(z.object({ userId: uuid }), req.body);
  await withTx(async (c) => {
    const u = (await c.query(`SELECT role FROM users WHERE id=$1 AND account_status='ACTIVE'`, [userId])).rows[0];
    if (!u || u.role !== 'FACULTY') throw unprocessable('Only active faculty accounts can be resource managers.');
    await c.query(`INSERT INTO resource_managers (resource_id, user_id, granted_by) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [resourceId, userId, req.user!.id]);
    await audit(c, req.user!.id, 'MANAGER_GRANTED', 'resource', resourceId, { userId });
  });
  ok(req, res, { resourceId, userId }, 201);
});

adminRouter.delete('/resources/:resourceId/managers/:userId', async (req, res) => {
  const p = parse(z.object({ resourceId: uuid, userId: uuid }), req.params);
  await withTx(async (c) => {
    await c.query(`DELETE FROM resource_managers WHERE resource_id=$1 AND user_id=$2`, [p.resourceId, p.userId]);
    await audit(c, req.user!.id, 'MANAGER_REVOKED', 'resource', p.resourceId, { userId: p.userId });
  });
  res.status(204).end();
});

// ---------------------------------------------------------------- bookings
adminRouter.get('/bookings', async (req, res) => {
  const q = parse(z.object({
    resourceId: uuid.optional(), status: z.string().optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(50),
  }), req.query);
  const args: unknown[] = []; const where: string[] = [];
  if (q.resourceId) { args.push(q.resourceId); where.push(`b.resource_id = $${args.length}`); }
  if (q.status) { args.push(q.status.split(',')); where.push(`b.status = ANY($${args.length}::booking_status[])`); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const r = await pool.query(
    `SELECT b.id, b.status, b.starts_at AS "startsAt", b.ends_at AS "endsAt", b.units, b.purpose, r.name AS "resourceName", u.full_name AS "userName", u.email AS "userEmail"
       FROM bookings b JOIN resources r ON r.id=b.resource_id JOIN users u ON u.id=b.user_id ${w}
      ORDER BY b.starts_at DESC LIMIT $${args.length + 1} OFFSET $${args.length + 2}`, [...args, q.pageSize, (q.page - 1) * q.pageSize]);
  ok(req, res, { items: r.rows, page: q.page, pageSize: q.pageSize });
});

adminRouter.get('/analytics', async (req,res) => {
  const {days}=parse(z.object({days:z.coerce.number().int().min(7).max(90).default(30)}),req.query);
  const summary=await pool.query(
    `SELECT
       count(*)::int AS "totalBookings",
       count(*) FILTER (WHERE status IN ('PENDING_APPROVAL','PENDING_CONFIRMATION'))::int AS "pendingBookings",
       count(*) FILTER (WHERE status IN ('CONFIRMED','CHECKED_IN','COMPLETED'))::int AS "confirmedBookings",
       count(*) FILTER (WHERE status IN ('CANCELLED','REJECTED'))::int AS "cancelledBookings",
       count(*) FILTER (WHERE status='NO_SHOW')::int AS "noShows",
       round(100.0 * count(*) FILTER (WHERE status='NO_SHOW') / NULLIF(count(*) FILTER (WHERE status IN ('COMPLETED','NO_SHOW')),0),1) AS "noShowRate",
       round(100.0 * count(*) FILTER (WHERE status IN ('CANCELLED','REJECTED')) / NULLIF(count(*),0),1) AS "cancellationRate"
       FROM bookings WHERE created_at >= now() - make_interval(days => $1::int)`,[days]);
  const active=await pool.query(`SELECT count(*)::int AS count FROM resources WHERE status='ACTIVE'`);
  const trend=await pool.query(
    `WITH dates AS (SELECT generate_series(((now() AT TIME ZONE 'Asia/Kolkata')::date - ($1::int-1)),(now() AT TIME ZONE 'Asia/Kolkata')::date,interval '1 day')::date AS day)
     SELECT d.day::text AS date,count(b.id)::int AS bookings
       FROM dates d LEFT JOIN bookings b ON (b.created_at AT TIME ZONE 'Asia/Kolkata')::date=d.day
      GROUP BY d.day ORDER BY d.day`,[days]);
  const resourceStats=await pool.query(
    `WITH dates AS (SELECT generate_series(((now() AT TIME ZONE 'Asia/Kolkata')::date - ($1::int-1)),(now() AT TIME ZONE 'Asia/Kolkata')::date,interval '1 day')::date AS day),
     bounds AS (SELECT ((now() AT TIME ZONE 'Asia/Kolkata')::date - ($1::int-1))::timestamp AT TIME ZONE 'Asia/Kolkata' AS starts_at, (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata') AS ends_at),
     opened AS (
       SELECT r.id,
         COALESCE(sum(CASE WHEN h.is_closed THEN 0 ELSE
           (extract(epoch FROM (h.closes_at-h.opens_at))/3600) *
           (SELECT count(*) FROM dates d WHERE extract(dow FROM d.day)::int=h.weekday) *
           CASE WHEN r.booking_mode='CAPACITY' THEN r.capacity ELSE 1 END END),0) AS available_hours
       FROM resources r LEFT JOIN resource_hours h ON h.resource_id=r.id WHERE r.status='ACTIVE' GROUP BY r.id
     ),
     used AS (
       SELECT b.resource_id,
         sum(greatest(0,extract(epoch FROM (least(b.ends_at,bounds.ends_at) - greatest(b.starts_at,bounds.starts_at)))/3600) *
           CASE WHEN b.booking_mode='CAPACITY' THEN b.units ELSE 1 END) AS booked_hours,
         count(*)::int AS booking_count
       FROM bookings b CROSS JOIN bounds WHERE b.status IN ('CONFIRMED','CHECKED_IN','COMPLETED')
         AND b.ends_at >= bounds.starts_at AND b.starts_at < bounds.ends_at
       GROUP BY b.resource_id
     )
     SELECT r.id,r.name,r.type,r.booking_mode AS "bookingMode",r.capacity,
       round(COALESCE(u.booked_hours,0)::numeric,1) AS "bookedHours",
       round(o.available_hours::numeric,1) AS "availableHours",
       round((100.0*COALESCE(u.booked_hours,0)/NULLIF(o.available_hours,0))::numeric,1) AS "utilizationPercent",
       COALESCE(u.booking_count,0) AS "bookingCount"
     FROM resources r JOIN opened o ON o.id=r.id LEFT JOIN used u ON u.resource_id=r.id
     WHERE r.status='ACTIVE' ORDER BY "utilizationPercent" DESC NULLS LAST,r.name`,[days]);
  const peak=await pool.query(
    `SELECT extract(hour FROM starts_at AT TIME ZONE 'Asia/Kolkata')::int AS hour,count(*)::int AS bookings
       FROM bookings WHERE created_at >= now()-make_interval(days => $1::int)
       GROUP BY hour ORDER BY bookings DESC,hour LIMIT 6`,[days]);
  const s=summary.rows[0]??{};
  ok(req,res,{
    periodDays:days,
    summary:{...s,activeResources:active.rows[0]?.count??0,noShowRate:s.noShowRate??0,cancellationRate:s.cancellationRate??0},
    bookingTrend:trend.rows,
    resourceUtilization:resourceStats.rows,
    peakHours:peak.rows,
  });
});

adminRouter.get('/audit-logs', async (req, res) => {
  const q = parse(z.object({ entityType: z.string().max(50).optional(), entityId: z.string().max(100).optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(200).default(50) }), req.query);
  const args: unknown[] = []; const where: string[] = [];
  if (q.entityType) { args.push(q.entityType); where.push(`entity_type = $${args.length}`); }
  if (q.entityId) { args.push(q.entityId); where.push(`entity_id = $${args.length}`); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const r = await pool.query(
    `SELECT id, actor_user_id AS "actorUserId", action, entity_type AS "entityType", entity_id AS "entityId", metadata_json AS metadata, created_at AS "createdAt"
       FROM audit_logs ${w} ORDER BY created_at DESC, id DESC LIMIT $${args.length + 1} OFFSET $${args.length + 2}`, [...args, q.pageSize, (q.page - 1) * q.pageSize]);
  ok(req, res, { items: r.rows, page: q.page, pageSize: q.pageSize });
});
