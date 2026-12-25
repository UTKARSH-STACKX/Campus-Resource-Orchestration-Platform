import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock3, ShieldCheck, X } from 'lucide-react';
import { api, endpoints } from '../lib/api';
import { formatDate, formatTime } from '../lib/format';
import { Button, Card, EmptyState, LoadingBlock, PageHeader, StatusBadge } from '../components/ui';

export default function FacultyApprovalsPage(){
  const qc=useQueryClient();const [error,setError]=useState('');const query=useQuery({queryKey:['approvals'],queryFn:()=>endpoints.approvals()});
  const decision=useMutation({mutationFn:({id,choice,reason}:{id:string;choice:'APPROVE'|'REJECT';reason?:string})=>api.post(`/bookings/${id}/decision`,{decision:choice,...(reason?{reason}:{})}),onSuccess:()=>{setError('');qc.invalidateQueries({queryKey:['approvals']});qc.invalidateQueries({queryKey:['bookings']});},onError:(e)=>setError((e as Error).message)});
  const reject=(id:string)=>{const reason=window.prompt('Reason for rejecting this reservation?');if(reason?.trim())decision.mutate({id,choice:'REJECT',reason:reason.trim()});};
  return <div className="page-stack"><PageHeader eyebrow="FACULTY WORKSPACE" title="Approval inbox" description="Review reservation requests for resources you manage." actions={<div className="catalogue-count"><Clock3 size={15}/>{query.data?.length??'—'} pending</div>}/>
    <div className="approval-callout"><ShieldCheck size={18}/><span>Only requests for resources assigned to you as a manager appear here. Decisions are recorded in the audit trail.</span></div>{error&&<div className="inline-error">{error}</div>}
    <Card padding={false}>{query.isLoading?<LoadingBlock/>:query.data?.length?<div className="approval-list">{query.data.map((item:any)=><div className="approval-row" key={item.id}><div className="approval-avatar">{item.userName?.split(' ').slice(0,2).map((x:string)=>x[0]).join('')}</div><div className="approval-main"><div className="approval-title-line"><strong>{item.resourceName}</strong><StatusBadge status={item.status}/></div><p>{item.userName} · {item.userEmail}</p><div className="approval-meta"><span>{formatDate(item.startsAt)}</span><span>{formatTime(item.startsAt)} – {formatTime(item.endsAt)}</span><span>{item.units} unit{item.units===1?'':'s'}</span></div>{item.purpose&&<div className="approval-purpose">“{item.purpose}”</div>}</div><div className="approval-actions"><Button size="sm" onClick={()=>decision.mutate({id:item.id,choice:'APPROVE'})} loading={decision.isPending}><Check size={14}/> Approve</Button><Button size="sm" variant="outline" onClick={()=>reject(item.id)} loading={decision.isPending}><X size={14}/> Reject</Button></div></div>)}</div>:<EmptyState icon={<ShieldCheck size={24}/>} title="All clear" description="There are no reservation requests waiting for your review."/>}</Card>
  </div>;
}
