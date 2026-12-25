import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { LoaderCircle, Search } from 'lucide-react';
import { titleCase } from '../lib/format';

export function Button({ children, variant = 'primary', size = 'md', loading = false, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  return <button {...props} className={`button button-${variant} button-${size} ${className}`} disabled={loading || props.disabled}>{loading && <LoaderCircle size={16} className="spin" />}{children}</button>;
}
export function Card({ children, className = '', padding = true }: { children: ReactNode; className?: string; padding?: boolean }) {
  return <section className={`surface-card ${padding ? 'card-padding' : ''} ${className}`}>{children}</section>;
}
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return <div className="page-header"><div><div className="eyebrow">{eyebrow || 'CAMPUS WORKSPACE'}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="page-actions">{actions}</div>}</div>;
}
export function StatusBadge({ status }: { status: string }) {
  const kind = status.includes('CONFIRMED') || status === 'ACTIVE' || status === 'ACCEPTED' || status === 'CHECKED_IN' || status === 'COMPLETED' ? 'success' : status.includes('PENDING') || status === 'WAITING' || status === 'OFFERED' ? 'warning' : status === 'NO_SHOW' || status === 'REJECTED' || status === 'SUSPENDED' || status === 'EXPIRED' ? 'danger' : 'neutral';
  return <span className={`status-badge ${kind}`}><i />{titleCase(status)}</span>;
}
export function StatCard({ label, value, note, icon, accent = 'green' }: { label: string; value: string | number; note?: string; icon: ReactNode; accent?: 'green' | 'blue' | 'orange' | 'purple' }) {
  return <Card className="stat-card"><div className={`stat-icon ${accent}`}>{icon}</div><div className="stat-label">{label}</div><div className="stat-value">{value}</div>{note && <div className="stat-note">{note}</div>}</Card>;
}
export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{description}</p>{action}</div>;
}
export function SearchBox({ value, onChange, placeholder = 'Search resources...' }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <label className="search-box"><Search size={17}/><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}/>{value && <button type="button" onClick={() => onChange('')}>Clear</button>}</label>;
}
export function LoadingBlock({ label = 'Loading workspace' }: { label?: string }) {
  return <div className="loading-block"><LoaderCircle size={24} className="spin"/><span>{label}</span></div>;
}
export function ErrorPanel({ title = 'Unable to load this section', message, onRetry }: { title?: string; message: string; onRetry?: () => void }) {
  return <div className="error-panel"><div><strong>{title}</strong><p>{message}</p>{onRetry && <Button size="sm" variant="outline" onClick={onRetry}>Try again</Button>}</div></div>;
}
