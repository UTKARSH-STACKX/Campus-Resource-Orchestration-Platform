import { Router } from 'express';
import { listenerPool, pool } from '../database/pool.js';
import { authenticate } from '../middleware/auth.js';

export const realtimeRouter = Router();

/**
 * Authenticated Server-Sent Events stream backed by PostgreSQL LISTEN/NOTIFY.
 * It works across API and worker processes without an extra Redis or Socket.IO service.
 */
realtimeRouter.get('/stream', authenticate, async (req, res) => {
  const listener = await listenerPool.connect();
  let closed = false;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  const userId = req.user!.id;
  const role = req.user!.role;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (heartbeat) clearInterval(heartbeat);
    listener.removeListener('notification', onNotification);
    listener.removeListener('error', onError);
    void listener.query('UNLISTEN campus_events').catch(() => undefined).finally(() => listener.release());
  };

  const send = (event: string, data: unknown) => {
    if (!closed && !res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const onNotification = async (message: { channel?: string; payload?: string }) => {
    if (message.channel !== 'campus_events' || !message.payload) return;
    try {
      const item = JSON.parse(message.payload) as { event?: string; data?: Record<string, unknown> };
      if (!item.event || !item.data) return;
      if (item.event === 'availability:changed') {
        send(item.event, item.data);
        return;
      }
      if (item.event === 'notification:created') {
        if (item.data.userId === userId) send(item.event, item.data);
        return;
      }
      if (item.event === 'booking:status_changed') {
        if (item.data.userId === userId || role === 'ADMIN') {
          send(item.event, item.data);
          return;
        }
        if (role === 'FACULTY' && typeof item.data.resourceId === 'string') {
          const manager = await pool.query(
            `SELECT 1 FROM resource_managers WHERE resource_id=$1 AND user_id=$2`,
            [item.data.resourceId, userId],
          );
          if (manager.rowCount) send(item.event, item.data);
        }
      }
    } catch {
      // Ignore malformed or obsolete notifications without interrupting the stream.
    }
  };

  const onError = () => cleanup();
  listener.on('notification', onNotification);
  listener.on('error', onError);
  try {
    await listener.query('LISTEN campus_events');
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    send('ready', { connected: true, at: new Date().toISOString() });
  } catch (error) {
    cleanup();
    throw error;
  }

  heartbeat = setInterval(() => {
    if (!closed && !res.writableEnded) res.write(`: heartbeat ${Date.now()}\n\n`);
  }, 20_000);
  res.on('close', cleanup);
  res.on('error', cleanup);
});
