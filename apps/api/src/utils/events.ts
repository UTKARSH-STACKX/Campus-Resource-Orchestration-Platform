import { EventEmitter } from 'node:events';

/**
 * In-process domain events. Services emit these only AFTER the database transaction commits.
 * The real-time API also publishes committed changes through PostgreSQL LISTEN/NOTIFY.
 */
export type DomainEvents = {
  'availability:changed': { resourceId: string };
  'booking:status_changed': { bookingId: string; userId: string; status: string };
  'notification:created': { userId: string };
};

class TypedBus extends EventEmitter {
  publish<K extends keyof DomainEvents>(event: K, payload: DomainEvents[K]): void {
    this.emit(event, payload);
  }
  subscribe<K extends keyof DomainEvents>(event: K, fn: (p: DomainEvents[K]) => void): () => void {
    this.on(event, fn);
    return () => this.off(event, fn);
  }
}
export const bus = new TypedBus();
