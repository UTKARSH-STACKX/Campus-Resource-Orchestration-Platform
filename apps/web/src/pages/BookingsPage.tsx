import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, CalendarDays, Check, CheckCircle2, Clock3, Filter, MoreHorizontal, Search, XCircle } from 'lucide-react';
import { api, endpoints } from '../lib/api';
import { formatDate, formatTime, titleCase } from '../lib/format';
import type { Booking } from '../lib/types';
import { Button, Card, EmptyState, LoadingBlock, PageHeader, StatusBadge } from '../components/ui';

const tabs=[{id:'upcoming',label:'Upcoming'},{id:'past',label:'Past'},{id:'cancelled',label:'Cancelled'},{id:'expired',label:'Expired'},{id:'all',label:'All bookings'}];
export default function BookingsPage(){
  const [tab,setTab]=useState('upcoming');const [search,setSearch]=useState('');const [alert,setAlert]=useState('');const [error,setError]=useState('');const qc=useQueryClient();
  const query=useQuery({queryKey:['bookings',tab],queryFn:()=>endpoints.myBookings(tab)});
  const action=useMutation({mutationFn:async({id,type}:{id:string;type:'confirm'|'cancel'|'check-in'})=>api.post(`/bookings/${id}/${type}`,type==='cancel'?{reason:'Cancelled by user'}:{}),onSuccess:()=>{setAlert('Booking updated successfully.');setError('');qc.invalidateQueries({queryKey:['bookings']});qc.invalidateQueries({queryKey:['availability']});},onError:(e)=>{setError((e as Error).message);setAlert('');}});
  const items=useMemo(()=>query.data?.items.filter((b)=>`${b.resourceName||''} ${b.purpose||''} ${b.status}`.toLowerCase().includes(search.toLowerCase()))||[],[query.data,search]);
  return <div className="page-stack">
    <PageHeader eyebrow="RESERVATION CENTRE" title="My bookings" description="Keep track of every reservation, confirmation and check-in." actions={<Link to="/resources" className="button button-primary"><CalendarDays size={16}/> New booking</Link>}/>
    <div className="stat-strip"><div><span className="stat-strip-icon mint"><CalendarDays size={17}/></span><strong>{query.data?.items.filter(b=>['PENDING_APPROVAL','PENDING_CONFIRMATION','CONFIRMED','CHECKED_IN'].includes(b.status)).length??'—'}</strong><small>Active requests</small></div><div><span className="stat-strip-icon blue"><CheckCircle2 size={17}/></span><strong>{query.data?.items.filter(b=>['CONFIRMED','CHECKED_IN'].includes(b.status)).length??'—'}</strong><small>Confirmed</small></div><div><span className="stat-strip-icon amber"><Clock3 size={17}/></span><strong>{query.data?.items.filter(b=>['PENDING_APPROVAL','PENDING_CONFIRMATION'].includes(b.status)).length??'—'}</strong><small>Awaiting action</small></div></div>
    <Card padding={false} className="booking-table-card"><div className="table-toolbar"><div className="tab-list">{tabs.map((t)=><button key={t.id} className={tab===t.id?'active':''} onClick={()=>setTab(t.id)}>{t.label}</button>)}</div><label className="table-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search bookings"/></label></div>
      {alert&&<div className="inline-success"><CheckCircle2 size={15}/>{alert}<button onClick={()=>setAlert('')}><XCircle size={14}/></button></div>}{error&&<div className="inline-error">{error}<button onClick={()=>setError('')}>Dismiss</button></div>}
      {query.isLoading?<LoadingBlock/>:items.length?<div className="table-scroll"><table className="data-table"><thead><tr><th>Resource</th><th>Date & time</th><th>Purpose</th><th>Status</th><th>Booking ID</th><th>Actions</th></tr></thead><tbody>{items.map((b:Booking)=><tr key={b.id}><td><div className="table-primary">{b.resourceName||'Campus resource'}</div><div className="table-secondary">{b.units} {b.units===1?'unit':'units'}</div></td><td><div className="table-primary">{formatDate(b.startsAt)}</div><div className="table-secondary">{formatTime(b.startsAt)} – {formatTime(b.endsAt)}</div></td><td><span className="table-secondary">{b.purpose||'—'}</span></td><td><StatusBadge status={b.status}/></td><td><code className="id-code">{b.id.slice(0,8)}</code></td><td><BookingActions booking={b} busy={action.isPending} onAction={(type)=>action.mutate({id:b.id,type})}/></td></tr>)}</tbody></table></div>:<EmptyState icon={<CalendarDays size={24}/>} title="No bookings in this view" description={tab==='upcoming'?'You haven’t reserved anything yet. Find a resource and book a time that works.':'No bookings match this tab or search.'} action={<Link to="/resources" className="button button-secondary button-sm">Browse resources</Link>}/>}
      <div className="table-footer"><span>Showing {items.length} booking{items.length===1?'':'s'}</span><span>Times shown in Asia/Kolkata</span></div>
    </Card>
  </div>;
}
function BookingActions({booking,busy,onAction}:{booking:Booking;busy:boolean;onAction:(type:'confirm'|'cancel'|'check-in')=>void}){
  const canConfirm=booking.status==='PENDING_CONFIRMATION';const canCancel=['PENDING_CONFIRMATION','PENDING_APPROVAL','CONFIRMED'].includes(booking.status);const canCheck=booking.status==='CONFIRMED';
  if(!canConfirm&&!canCancel&&!canCheck)return <span className="table-secondary">No actions</span>;
  return <div className="table-actions">{canConfirm&&<Button size="sm" onClick={()=>onAction('confirm')} loading={busy}><Check size={13}/> Confirm</Button>}{canCheck&&<Button size="sm" variant="secondary" onClick={()=>onAction('check-in')} loading={busy}>Check in</Button>}{canCancel&&<Button size="sm" variant="ghost" onClick={()=>onAction('cancel')} loading={busy}>Cancel</Button>}</div>;
}
