import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowRight, ArrowUpRight, BookOpen, CalendarClock, CalendarDays, CheckCircle2, Clock3, Compass, GraduationCap, Monitor, Package, Plus, ShieldCheck, Sparkles, Users, Zap } from 'lucide-react';
import { endpoints } from '../lib/api';
import { useAuth } from '../contexts/auth';
import { formatDate, formatTime, titleCase } from '../lib/format';
import type { Booking, Resource } from '../lib/types';
import { Card, EmptyState, LoadingBlock, PageHeader, StatCard, StatusBadge } from '../components/ui';
import AdminPage from './AdminPage';

function activityBars(items: { date: string; bookings: number }[]) {
  const max = Math.max(1, ...items.map((item) => item.bookings));
  return <div className="mini-chart"><div className="mini-chart-bars">{items.slice(-7).map((item) => <div className="mini-bar-group" key={item.date}><div className="mini-bar-track"><div className="mini-bar-fill" style={{ height: `${Math.max(4, item.bookings / max * 100)}%` }}/></div><span>{new Date(`${item.date}T12:00:00`).toLocaleDateString('en-IN',{weekday:'short'}).slice(0,2)}</span></div>)}</div></div>;
}

export default function DashboardPage() {
  const { user } = useAuth();
  if (user?.role === 'ADMIN') return <AdminPage section="overview" embedded/>;
  const bookingsQ = useQuery({ queryKey:['bookings','upcoming'], queryFn:()=>endpoints.myBookings('upcoming') });
  const resourcesQ = useQuery({ queryKey:['resources','featured'], queryFn:()=>endpoints.resources('?page=1&pageSize=6') });
  const notificationQ = useQuery({ queryKey:['notifications'], queryFn:()=>endpoints.notifications() });
  const bookings = bookingsQ.data?.items || [];
  const resources = resourcesQ.data?.items || [];
  const upcoming = useMemo(()=>bookings.filter((b)=>new Date(b.endsAt)>new Date()).slice(0,3),[bookings]);
  const greeting = new Date().getHours()<12?'Good morning':new Date().getHours()<17?'Good afternoon':'Good evening';
  if(bookingsQ.isLoading || resourcesQ.isLoading) return <LoadingBlock label="Loading your campus overview"/>;
  return <div className="page-stack">
    <PageHeader eyebrow="YOUR CAMPUS, IN SYNC" title="Overview" description="A clear view of your resources, reservations and what’s coming up." actions={<Link className="button button-primary" to="/resources"><Compass size={16}/> Explore resources <ArrowRight size={15}/></Link>}/>
    <section className="welcome-banner">
      <div className="welcome-copy"><div className="welcome-chip"><Sparkles size={13}/> Your campus workspace</div><h2>{greeting}, {user?.fullName?.split(' ')[0] || 'there'}.</h2><p>Find the space you need, reserve it in a few clicks, and keep your plans moving.</p><div className="welcome-actions"><Link to="/resources" className="button button-light">Find a resource <ArrowUpRight size={15}/></Link><Link to="/bookings" className="text-link-light">View my bookings <ArrowRight size={14}/></Link></div></div>
      <div className="welcome-art" aria-hidden="true"><div className="welcome-art-circle circle-a"/><div className="welcome-art-circle circle-b"/><div className="welcome-art-core"><div className="art-grid-dots">{Array.from({length:16},(_,i)=><i key={i}/>)}</div></div><div className="float-tag float-tag-a"><CheckCircle2 size={14}/> No double bookings</div><div className="float-tag float-tag-b"><Zap size={14}/> Live availability</div></div>
    </section>
    <div className="stat-grid four">
      <StatCard label="Active reservations" value={bookings.length} note="Your upcoming bookings" icon={<CalendarDays size={18}/>} accent="green"/>
      <StatCard label="Available resources" value={resourcesQ.data?.total ?? resources.length} note="Across campus" icon={<Package size={18}/>} accent="blue"/>
      <StatCard label="Unread notifications" value={notificationQ.data?.unreadCount ?? 0} note="Stay up to date" icon={<Zap size={18}/>} accent="orange"/>
      <StatCard label="Account status" value="Verified" note="KNIT account active" icon={<ShieldCheck size={18}/>} accent="purple"/>
    </div>
    <div className="dashboard-grid">
      <Card className="dashboard-panel"><div className="panel-heading"><div><div className="eyebrow">YOUR SCHEDULE</div><h3>Upcoming bookings</h3><p>Reservations you have coming up.</p></div><Link className="subtle-link" to="/bookings">All bookings <ArrowRight size={14}/></Link></div>
        {upcoming.length ? <div className="booking-list">{upcoming.map((booking:Booking)=><div className="booking-row" key={booking.id}><div className="booking-date-block"><strong>{new Date(booking.startsAt).toLocaleDateString('en-IN',{day:'2-digit'})}</strong><span>{new Date(booking.startsAt).toLocaleDateString('en-IN',{month:'short'})}</span></div><div className="booking-row-main"><strong>{booking.resourceName || 'Campus resource'}</strong><span><Clock3 size={13}/>{formatTime(booking.startsAt)} – {formatTime(booking.endsAt)}</span></div><StatusBadge status={booking.status}/><Link to="/bookings" className="row-arrow" aria-label="View booking"><ArrowUpRight size={16}/></Link></div>)}</div> : <EmptyState icon={<CalendarClock size={24}/>} title="Nothing on your calendar yet" description="Your confirmed and pending reservations will appear here." action={<Link to="/resources" className="button button-secondary button-sm">Browse resources</Link>}/>}
      </Card>
      <Card className="dashboard-panel"><div className="panel-heading"><div><div className="eyebrow">QUICK ACCESS</div><h3>Find your next space</h3><p>Popular campus resource types.</p></div><Link className="subtle-link" to="/resources">Browse all <ArrowRight size={14}/></Link></div>
        <div className="quick-category-grid">{[
          {name:'Computer labs',type:'COMPUTER_LAB',icon:<Monitor size={18}/>,tone:'mint'},
          {name:'Classrooms',type:'CLASSROOM',icon:<GraduationCapIcon/>,tone:'blue'},
          {name:'Seminar halls',type:'SEMINAR_HALL',icon:<Users size={18}/>,tone:'orange'},
          {name:'Study rooms',type:'STUDY_ROOM',icon:<BookIcon/>,tone:'purple'},
        ].map((item)=><Link className="quick-category" key={item.type} to={`/resources?type=${item.type}`}><span className={`quick-category-icon ${item.tone}`}>{item.icon}</span><span><strong>{item.name}</strong><small>Explore availability</small></span><ArrowUpRight size={15}/></Link>)}</div>
      </Card>
    </div>
    <Card className="resource-preview-panel"><div className="panel-heading"><div><div className="eyebrow">DISCOVER</div><h3>Resources worth a look</h3><p>Explore available spaces and equipment across KNIT.</p></div><Link className="subtle-link" to="/resources">View catalogue <ArrowRight size={14}/></Link></div>
      <div className="resource-mini-grid">{resources.slice(0,3).map((resource:Resource,index)=><Link to={`/resources/${resource.id}`} className="resource-mini-card" key={resource.id}><div className={`resource-art-block art-${index+1}`}><ResourceGlyph type={resource.type}/><span>{titleCase(resource.type)}</span></div><div className="resource-mini-info"><strong>{resource.name}</strong><span>{resource.building || 'Campus'}{resource.room ? ` · ${resource.room}`:''}</span><div><span>{resource.capacity} capacity</span><span className="tiny-dot"/><span>{titleCase(resource.bookingMode)}</span></div></div></Link>)}</div>
    </Card>
    <div className="dashboard-footnote"><div className="footnote-icon"><ShieldCheck size={15}/></div><span>Bookings are protected by the campus reservation engine. Availability is confirmed by the server before a reservation is created.</span><Link to="/resources">Learn more <ArrowRight size={13}/></Link></div>
  </div>;
}
function ResourceGlyph({type}:{type:string}) { if(type==='COMPUTER_LAB'||type==='GPU_WORKSTATION') return <Monitor size={27}/>; if(type==='SPORTS_FACILITY') return <ActivityIcon/>; if(type==='SEMINAR_HALL'||type==='CLASSROOM') return <Users size={27}/>; return <Package size={27}/>; }
function GraduationCapIcon(){return <GraduationCap size={18}/>}
function BookIcon(){return <BookOpen size={18}/>}
function ActivityIcon(){return <Activity size={27}/>}
