import { pool, withTx } from '../../database/pool.js';
import { conflict, forbidden, notFound, unprocessable } from '../../utils/errors.js';
import { audit, notify } from '../notifications.js';
import { cancelBooking, createBooking } from '../bookings/bookings.service.js';
import type { Actor } from '../bookings/types.js';

export interface WaitlistInput {
  resourceId: string;
  startsAt: Date;
  endsAt: Date;
  units?: number;
}

export async function joinWaitlist(userId: string, input: WaitlistInput) {
  if (!(input.startsAt < input.endsAt) || input.startsAt <= new Date()) {
    throw unprocessable('Choose a future time range with an end after the start.');
  }
  const resource = (await pool.query<{
    id: string; status: string; booking_mode: 'EXCLUSIVE' | 'CAPACITY'; capacity: number;
    slot_minutes: number; min_duration_minutes: number; max_duration_minutes: number;
  }>(`SELECT id,status,booking_mode,capacity,slot_minutes,min_duration_minutes,max_duration_minutes FROM resources WHERE id=$1`, [input.resourceId])).rows[0];
  if (!resource || resource.status !== 'ACTIVE') throw notFound('Resource');

  const user = (await pool.query<{ role: 'STUDENT' | 'FACULTY' | 'ADMIN' | null; account_status: string }>(
    `SELECT role,account_status FROM users WHERE id=$1`, [userId],
  )).rows[0];
  if (!user || user.account_status !== 'ACTIVE' || !user.role) throw forbidden('Your account is not active.');
  const policyRole = user.role === 'STUDENT' ? 'STUDENT' : 'FACULTY';
  const policy = (await pool.query<{ max_advance_days: number; max_booking_minutes: number }>(
    `SELECT max_advance_days,max_booking_minutes FROM role_policies WHERE role=$1`, [policyRole],
  )).rows[0];
  if (!policy) throw unprocessable('A booking policy is not configured for your account.');

  const units = input.units ?? 1;
  const duration = (input.endsAt.getTime() - input.startsAt.getTime()) / 60_000;
  const maxDuration = Math.min(resource.max_duration_minutes, policy.max_booking_minutes);
  if (resource.booking_mode === 'EXCLUSIVE' && units !== 1) throw unprocessable('Exclusive resources must be requested as one unit.');
  if (resource.booking_mode === 'CAPACITY' && (units < 1 || units > resource.capacity)) throw unprocessable(`Units must be between 1 and ${resource.capacity}.`);
  if (duration < resource.min_duration_minutes || duration > maxDuration || duration % resource.slot_minutes !== 0) {
    throw unprocessable(`Duration must be between ${resource.min_duration_minutes} and ${maxDuration} minutes, in ${resource.slot_minutes}-minute increments.`);
  }

  const schedule = (await pool.query<{ in_future: boolean; within_advance: boolean; within_hours: boolean; aligned: boolean }>(
    `SELECT
       ($1::timestamptz > now()) AS in_future,
       ($1::timestamptz <= now() + make_interval(days => $3::int)) AS within_advance,
       EXISTS (SELECT 1 FROM resource_hours h
                WHERE h.resource_id=$4 AND NOT h.is_closed
                  AND h.weekday=extract(dow FROM ($1::timestamptz AT TIME ZONE 'Asia/Kolkata'))::int
                  AND ($1::timestamptz AT TIME ZONE 'Asia/Kolkata')::date = ($2::timestamptz AT TIME ZONE 'Asia/Kolkata')::date
                  AND ($1::timestamptz AT TIME ZONE 'Asia/Kolkata')::time >= h.opens_at
                  AND ($2::timestamptz AT TIME ZONE 'Asia/Kolkata')::time <= h.closes_at) AS within_hours,
       (floor(extract(epoch FROM ($1::timestamptz AT TIME ZONE 'Asia/Kolkata')::time)/60)::int % $5::int=0
        AND floor(extract(epoch FROM ($2::timestamptz AT TIME ZONE 'Asia/Kolkata')::time)/60)::int % $5::int=0) AS aligned`,
    [input.startsAt,input.endsAt,policy.max_advance_days,input.resourceId,resource.slot_minutes],
  )).rows[0]!;
  if (!schedule.in_future) throw unprocessable('The waitlist time must start in the future.');
  if (!schedule.within_advance) throw unprocessable(`You can join a waitlist at most ${policy.max_advance_days} days ahead.`);
  if (!schedule.within_hours) throw unprocessable('The requested time is outside the resource operating hours (same day, Asia/Kolkata).');
  if (!schedule.aligned) throw unprocessable(`Times must align to ${resource.slot_minutes}-minute boundaries.`);

  try {
    const row = await withTx(async (c) => {
      const inserted = await c.query(
        `INSERT INTO waitlist_entries (resource_id,user_id,starts_at,ends_at,units)
         VALUES ($1,$2,$3,$4,$5)
         RETURNING id,resource_id AS "resourceId",starts_at AS "startsAt",ends_at AS "endsAt",units,status,priority_score AS "priorityScore",created_at AS "createdAt"`,
        [input.resourceId, userId, input.startsAt, input.endsAt, units],
      );
      await audit(c, userId, 'WAITLIST_JOINED', 'waitlist', inserted.rows[0].id, { resourceId: input.resourceId });
      return inserted.rows[0];
    });
    return row;
  } catch (err) {
    if ((err as { code?: string }).code === '23505') throw conflict('ALREADY_WAITLISTED', 'You are already waiting for this resource and time.');
    throw err;
  }
}

export async function listMyWaitlist(userId: string) {
  const r = await pool.query(
    `SELECT w.id,w.resource_id AS "resourceId",r.name AS "resourceName",r.type AS "resourceType",
            w.starts_at AS "startsAt",w.ends_at AS "endsAt",w.units,w.status,
            w.priority_score AS "priorityScore",w.created_at AS "createdAt",
            w.offered_booking_id AS "offeredBookingId",b.status AS "bookingStatus",b.expires_at AS "offerExpiresAt"
       FROM waitlist_entries w JOIN resources r ON r.id=w.resource_id
       LEFT JOIN bookings b ON b.id=w.offered_booking_id
      WHERE w.user_id=$1 ORDER BY w.created_at DESC`, [userId]);
  return r.rows;
}

export async function leaveWaitlist(userId: string, entryId: string, actor: Actor) {
  const entry = (await pool.query<{ id: string; status: string; offered_booking_id: string | null }>(
    `SELECT id,status,offered_booking_id FROM waitlist_entries WHERE id=$1 AND user_id=$2`, [entryId,userId])).rows[0];
  if (!entry) throw notFound('Waitlist entry');
  if (entry.status === 'ACCEPTED') throw conflict('ALREADY_ACCEPTED', 'This waitlist offer has already been accepted. Manage its booking instead.');
  if (entry.status === 'OFFERED' && entry.offered_booking_id) {
    try { await cancelBooking(entry.offered_booking_id, actor, 'Waitlist offer declined'); } catch (err) {
      // A booking that has already expired or changed status does not prevent leaving the queue.
      if (!['INVALID_STATE','NOT_FOUND'].includes((err as { code?: string }).code ?? '')) throw err;
    }
  }
  await withTx(async (c) => {
    await c.query(`UPDATE waitlist_entries SET status='CANCELLED' WHERE id=$1 AND user_id=$2 AND status IN ('WAITING','OFFERED')`, [entryId,userId]);
    await audit(c, userId, 'WAITLIST_LEFT', 'waitlist', entryId);
  });
  return { id: entryId, status: 'CANCELLED' };
}

/**
 * Promote eligible entries by creating a real, short-lived booking hold using the same
 * PostgreSQL concurrency controls as a direct booking. A deterministic idempotency key makes
 * concurrent worker runs safe. The first eligible queue member who can actually claim the slot
 * receives the offer; the database remains the authority for availability.
 */
export async function promoteWaitlist(limit = 50): Promise<number> {
  // Close stale requests so old queue entries do not remain active forever.
  await withTx(async (c) => {
    const expired = await c.query<{ id: string; user_id: string }>(
      `WITH due AS (
         SELECT id FROM waitlist_entries WHERE status='WAITING' AND starts_at <= now()
          ORDER BY starts_at LIMIT $1 FOR UPDATE SKIP LOCKED
       )
       UPDATE waitlist_entries w SET status='EXPIRED' FROM due
        WHERE w.id=due.id RETURNING w.id,w.user_id`, [limit]);
    for (const entry of expired.rows) {
      await notify(c, entry.user_id, 'WAITLIST_EXPIRED', 'Waitlist request expired', 'The requested time has passed before a slot became available.');
      await audit(c, null, 'WAITLIST_EXPIRED', 'waitlist', entry.id);
    }
  });
  const candidates = await pool.query<{
    id: string; user_id: string; role: 'STUDENT' | 'FACULTY' | 'ADMIN'; resource_id: string; starts_at: Date; ends_at: Date; units: number;
  }>(
    `SELECT w.id,w.user_id,u.role,w.resource_id,w.starts_at,w.ends_at,w.units
       FROM waitlist_entries w JOIN resources r ON r.id=w.resource_id JOIN users u ON u.id=w.user_id
      WHERE w.status='WAITING' AND w.starts_at > now() AND r.status='ACTIVE'
        AND u.account_status='ACTIVE' AND u.role IN ('STUDENT','FACULTY','ADMIN')
      ORDER BY (w.priority_score - CASE WHEN EXISTS (
        SELECT 1 FROM user_penalties p WHERE p.user_id=w.user_id AND p.type='WAITLIST_DEPRIORITIZED'
          AND p.waived_at IS NULL AND (p.expires_at IS NULL OR p.expires_at > now())
      ) THEN 1000 ELSE 0 END) DESC, w.created_at ASC, w.id ASC
      LIMIT $1`, [limit]);
  let promoted = 0;
  for (const item of candidates.rows) {
    const stillWaiting = await pool.query(`SELECT 1 FROM waitlist_entries WHERE id=$1 AND status='WAITING'`, [item.id]);
    if (!stillWaiting.rowCount) continue;
    try {
      const result = await createBooking({
        userId: item.user_id,
        resourceId: item.resource_id,
        startsAt: new Date(item.starts_at),
        endsAt: new Date(item.ends_at),
        units: item.units,
        purpose: 'Waitlist offer',
        idempotencyKey: `waitlist-${item.id}`,
        source: 'WAITLIST_OFFER',
      });
      const updated = await withTx(async (c) => {
        const changed = await c.query(
          `UPDATE waitlist_entries SET status='OFFERED',offered_booking_id=$2
            WHERE id=$1 AND status='WAITING' RETURNING id`, [item.id,result.body.id]);
        if (changed.rowCount) {
          const expiryText = result.body.expiresAt ? ` Confirm before ${result.body.expiresAt}.` : '';
          await notify(c,item.user_id,'WAITLIST_OFFER','A resource slot is available',`A slot you were waiting for is available. Open My Waitlist to review the booking offer.${expiryText}`);
          await audit(c,null,'WAITLIST_OFFERED','waitlist',item.id,{bookingId:result.body.id});
        }
        return Boolean(changed.rowCount);
      });
      if (updated) {
        promoted++;
      } else {
        // Another worker may have created this same idempotent offer. Keep it when it is linked
        // to the queue entry; otherwise release the hold if the user left the queue concurrently.
        const current = (await pool.query<{ status: string; offered_booking_id: string | null }>(
          `SELECT status,offered_booking_id FROM waitlist_entries WHERE id=$1`, [item.id])).rows[0];
        if (!(current?.status === 'OFFERED' && current.offered_booking_id === result.body.id)) {
          await cancelBooking(result.body.id, { id: item.user_id, role: item.role }, 'Waitlist entry was no longer active');
        }
      }
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      if (!['BOOKING_CONFLICT','SLOT_UNAVAILABLE','QUOTA_EXCEEDED','VALIDATION_ERROR','RESOURCE_UNAVAILABLE','BUSY'].includes(code)) {
        // A single malformed or unavailable queue item should not stop other resources.
        continue;
      }
    }
  }
  return promoted;
}
