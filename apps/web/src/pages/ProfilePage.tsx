import { useAuth } from '../contexts/auth';
import { initials } from '../lib/format';
import { Card, PageHeader, StatusBadge } from '../components/ui';
import { AtSign, BadgeCheck, Building2, GraduationCap, ShieldCheck, UserRound } from 'lucide-react';

export default function ProfilePage(){
  const {user}=useAuth();
  return <div className="page-stack"><PageHeader eyebrow="ACCOUNT SETTINGS" title="Your profile" description="Your verified campus identity and account permissions."/>
    <div className="profile-grid"><Card className="profile-hero-card"><div className="profile-avatar-large">{initials(user?.fullName)}</div><h2>{user?.fullName}</h2><p>{user?.email}</p><div className="profile-role-pill"><ShieldCheck size={14}/>{user?.role}</div><div className="profile-verified"><BadgeCheck size={15}/> College email verified</div></Card>
      <Card className="profile-details"><div className="eyebrow">ACCOUNT INFORMATION</div><h3>Identity & access</h3><div className="profile-detail-row"><span><UserRound size={16}/> Full name</span><strong>{user?.fullName}</strong></div><div className="profile-detail-row"><span><AtSign size={16}/> College email</span><strong>{user?.email}</strong></div><div className="profile-detail-row"><span><GraduationCap size={16}/> Account role</span><strong>{user?.role}</strong></div><div className="profile-detail-row"><span><Building2 size={16}/> Institution</span><strong>Kamla Nehru Institute of Technology</strong></div><div className="profile-detail-row"><span><ShieldCheck size={16}/> Account status</span><StatusBadge status="ACTIVE"/></div><p className="profile-note">Your role and account status are checked by the backend on every protected request. Role changes can only be made by an authorized administrator.</p></Card></div>
  </div>;
}
