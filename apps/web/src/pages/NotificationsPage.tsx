import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, Check, CheckCheck, CircleDot, Info, ShieldCheck } from 'lucide-react';
import { api, endpoints } from '../lib/api';
import { formatDate, formatTime } from '../lib/format';
import { Button, Card, EmptyState, LoadingBlock, PageHeader } from '../components/ui';

export default function NotificationsPage(){
  const qc=useQueryClient();const query=useQuery({queryKey:['notifications'],queryFn:()=>endpoints.notifications()});
  const mark=useMutation({mutationFn:(id:string)=>api.patch(`/notifications/${id}/read`,{}),onSuccess:()=>qc.invalidateQueries({queryKey:['notifications']})});
  const all=useMutation({mutationFn:()=>api.post('/notifications/read-all',{}),onSuccess:()=>qc.invalidateQueries({queryKey:['notifications']})});
  const items=query.data?.items||[];
  return <div className="page-stack"><PageHeader eyebrow="CAMPUS UPDATES" title="Notifications" description="Booking updates, account approvals and important resource activity." actions={<Button variant="outline" size="sm" onClick={()=>all.mutate()} loading={all.isPending}><CheckCheck size={15}/> Mark all read</Button>}/>
    <div className="notification-summary"><div className="notification-summary-icon"><BellRing size={19}/></div><div><strong>{query.data?.unreadCount??0} unread updates</strong><span>You're all caught up when there are no unread notifications.</span></div></div>
    <Card padding={false} className="notification-card">{query.isLoading?<LoadingBlock/>:items.length?<div className="notification-list">{items.map((item)=><div className={`notification-row ${!item.readAt?'unread':''}`} key={item.id}><div className="notification-icon"><NotificationIcon type={item.type}/></div><div className="notification-content"><div className="notification-title-line"><strong>{item.title}</strong>{!item.readAt&&<span className="unread-dot"/>}</div><p>{item.body}</p><span className="notification-time">{formatDate(item.createdAt)} · {formatTime(item.createdAt)}</span></div>{!item.readAt&&<button className="mark-read" onClick={()=>mark.mutate(item.id)} aria-label="Mark notification as read"><Check size={16}/></button>}</div>)}</div>:<EmptyState icon={<Bell size={24}/>} title="No notifications yet" description="We’ll let you know when a booking changes, an account is approved or a waitlist offer is ready."/>}</Card>
  </div>;
}
function NotificationIcon({type}:{type:string}){if(type.includes('ACCOUNT'))return <ShieldCheck size={18}/>;if(type.includes('WAITLIST'))return <BellRing size={18}/>;if(type.includes('BOOKING'))return <CircleDot size={18}/>;return <Info size={18}/>}
