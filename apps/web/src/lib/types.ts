export type Role = 'STUDENT' | 'FACULTY' | 'ADMIN';
export type BookingStatus = 'PENDING_APPROVAL' | 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'NO_SHOW' | 'REJECTED';
export type ResourceType = 'COMPUTER_LAB' | 'CLASSROOM' | 'SEMINAR_HALL' | 'PROJECTOR' | 'GPU_WORKSTATION' | 'SPORTS_FACILITY' | 'STUDY_ROOM' | 'EVENT_EQUIPMENT' | 'OTHER';
export interface User { id: string; email: string; fullName: string; role: Role }
export interface Resource {
  id: string; name: string; type: ResourceType; description: string; building: string; room: string;
  capacity: number; bookingMode: 'EXCLUSIVE' | 'CAPACITY'; slotMinutes: number; status: string;
  requiresApproval: boolean; minDurationMinutes: number; maxDurationMinutes: number;
  features?: { name: string; value?: string }[];
}
export interface Booking {
  id: string; resourceId: string; userId: string; startsAt: string; endsAt: string; units: number;
  status: BookingStatus; purpose: string; source?: string; expiresAt: string | null; confirmedAt?: string | null;
  checkedInAt?: string | null; createdAt: string; resourceName?: string;
}
export interface ApiPage<T> { items: T[]; page: number; pageSize: number; total?: number }
export interface Notification { id: string; type: string; title: string; body: string; readAt: string | null; createdAt: string }
