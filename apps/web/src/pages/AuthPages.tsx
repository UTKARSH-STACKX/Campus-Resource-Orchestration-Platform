import { useState, type FormEvent } from 'react';
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarClock, CalendarDays, CheckCircle2, Eye, EyeOff, Fingerprint, GraduationCap, LockKeyhole, Mail, Moon, ShieldCheck, Sparkles, Sun, UsersRound } from 'lucide-react';
import { endpoints, ApiError } from '../lib/api';
import { useAuth } from '../contexts/auth';
import { Button } from '../components/ui';
import { useTheme } from '../contexts/theme';

export function AuthLayout() {
  const {theme,toggle}=useTheme();
  return <div className="auth-layout">
    <section className="auth-visual">
      <div className="auth-visual-top"><div className="brand-mark"><span/><span/><span/><span/></div><strong>Campus<span>Atlas</span></strong><span className="auth-campus-tag">KNIT RESOURCE HUB</span></div>
      <div className="auth-visual-content">
        <div className="auth-kicker"><Sparkles size={14}/> A smarter way to share campus resources</div>
        <h1>Everything on campus.<br/><em>In sync.</em></h1>
        <p>One place to discover spaces, reserve equipment, and keep your campus moving.</p>
        <div className="auth-feature-list"><div><span><ShieldCheck size={17}/></span><div><strong>Built for your campus</strong><small>Access restricted to verified KNIT accounts.</small></div></div><div><span><CalendarClock size={17}/></span><div><strong>Booking without conflicts</strong><small>Availability protected by a reliable booking engine.</small></div></div><div><span><UsersRound size={17}/></span><div><strong>Made for everyone at KNIT</strong><small>Separate experiences for students, faculty and admins.</small></div></div></div>
      </div>
      <div className="auth-visual-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-core"><div className="art-core-grid"><i/><i/><i/><i/></div></div><div className="art-chip chip-one"><span className="online-dot"/> Resource availability <strong>Live</strong></div><div className="art-chip chip-two"><CalendarDays size={17}/> <span>Bookings, simplified</span></div></div>
      <div className="auth-visual-footer"><span>EST. FOR KNIT SULTANPUR</span><span>SECURE CAMPUS ACCESS · 01</span></div>
    </section>
    <section className="auth-pane"><div className="auth-pane-top"><span>KNIT Sultanpur</span><div className="auth-pane-tools"><button className="icon-button" onClick={toggle} aria-label={`Switch to ${theme==='dark'?'light':'dark'} mode`}>{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}</button><span><span className="online-dot"/> Campus workspace</span></div></div><div className="auth-pane-content"><Outlet/></div><div className="auth-pane-footer">By continuing, you agree to use this platform in line with campus resource policies.</div></section>
  </div>;
}

export function AuthScreen({ screen }: { screen: 'login' | 'register' | 'verify' | 'forgot' | 'reset' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const { signIn } = useAuth();
  const [fullName,setFullName]=useState('');
  const [email,setEmail]=useState(params.get('email') || '');
  const [password,setPassword]=useState('');
  const [confirmPassword,setConfirmPassword]=useState('');
  const [role,setRole]=useState<'STUDENT'|'FACULTY'>('STUDENT');
  const [code,setCode]=useState('');
  const [showPassword,setShowPassword]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');

  const cleanEmail = email.trim().toLowerCase();

  const submit = async (event:FormEvent) => {
    event.preventDefault(); setError(''); setSuccess('');
    if (!cleanEmail.endsWith('@knit.ac.in') || cleanEmail.slice(0,-'@knit.ac.in'.length).includes('@')) { setError('Use your official college email ending in @knit.ac.in.'); return; }
    if (screen==='register' && password.length<10) {setError('Your password must be at least 10 characters.');return;}
    if (screen==='register' && password!==confirmPassword) {setError('The passwords do not match.');return;}
    if ((screen==='verify' || screen==='reset') && !/^\d{6}$/.test(code)) {setError('Enter the 6-digit code sent to your email.');return;}
    if (screen==='reset' && password.length<10) {setError('Your new password must be at least 10 characters.');return;}
    setBusy(true);
    try {
      if (screen==='login') {
        const user=await signIn(cleanEmail,password);
        navigate((location.state as any)?.from || '/dashboard',{replace:true});
        return;
      }
      if (screen==='register') {
        await endpoints.register(fullName.trim(),cleanEmail,password,role);
        navigate(`/verify-email?email=${encodeURIComponent(cleanEmail)}`,{replace:true});
        return;
      }
      if (screen==='verify') {
        const result=await endpoints.verifyEmail(cleanEmail,code);
        setSuccess(result.message || 'Email verified. Your account is waiting for administrator approval.');
        return;
      }
      if (screen==='forgot') {
        const result=await endpoints.forgotPassword(cleanEmail);
        setSuccess(result.message || 'If the account exists, a password reset code has been sent.'); return;
      }
      if (screen==='reset') {
        const result=await endpoints.resetPassword(cleanEmail,code,password);
        setSuccess(result.message); return;
      }
    } catch (e) {
      const err=e as ApiError;
      setError(err.message || 'Unable to complete this request.');
      if (err.code==='PENDING_APPROVAL') { setError(''); setSuccess('Your email is verified. An administrator still needs to approve your account.'); }
      if (err.code==='EMAIL_NOT_VERIFIED') { setError(''); setSuccess('Your email has not been verified yet. Use the verification code sent to your inbox.'); }
    } finally {setBusy(false);}
  };

  const resend = async () => {setError('');setSuccess('');setBusy(true);try{const r=await endpoints.resendVerification(cleanEmail);setSuccess(r.message);}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
  const backLink = screen==='register' ? <Link to="/login">Sign in</Link> : <Link to="/register">Create account</Link>;

  if (screen==='verify' && success) return <div className="auth-success"><div className="success-seal"><CheckCircle2 size={26}/></div><div className="eyebrow">EMAIL VERIFIED</div><h2>You're almost there.</h2><p>Your college email is verified. Your account is now waiting for administrator approval. You'll be able to sign in once it's approved.</p><div className="verification-summary"><span>Account email</span><strong>{email}</strong><span>Next step</span><strong>Administrator approval</strong></div><Button className="w-full" onClick={()=>navigate('/login')}>Back to sign in <ArrowRight size={16}/></Button></div>;
  if (screen==='reset' && success) return <div className="auth-success"><div className="success-seal"><CheckCircle2 size={26}/></div><div className="eyebrow">PASSWORD UPDATED</div><h2>You're good to go.</h2><p>{success}</p><Button className="w-full" onClick={()=>navigate('/login')}>Return to sign in <ArrowRight size={16}/></Button></div>;

  const title = screen==='login'?'Welcome back':screen==='register'?'Create your campus account':screen==='verify'?'Verify your email':screen==='forgot'?'Reset your password':'Choose a new password';
  const description = screen==='login'?'Sign in to manage your campus resources.':screen==='register'?'Join the KNIT campus resource workspace.':screen==='verify'?'Enter the 6-digit code sent to your KNIT email.':screen==='forgot'?'We’ll send a reset code to your college inbox.':'Enter the code and choose a new password.';
  return <div className="auth-card-wrap">
    <div className="auth-card-heading"><div className="auth-card-icon"><Fingerprint size={19}/></div><div className="eyebrow">CAMPUS RESOURCE PLATFORM</div><h2>{title}</h2><p>{description}</p></div>
    <form onSubmit={submit} className="auth-form">
      {screen==='register' && <label className="form-field"><span>Full name</span><div className="field-wrap"><UsersRound size={17}/><input value={fullName} onChange={e=>setFullName(e.target.value)} placeholder="Your name as per college records" required maxLength={120}/></div></label>}
      {screen!=='reset' && <label className="form-field"><span>College email</span><div className="field-wrap"><Mail size={17}/><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@knit.ac.in" required autoComplete="email"/><span className="domain-chip">@knit.ac.in</span></div>{screen!=='login' && <small>Only official KNIT email addresses are accepted.</small>}</label>}
      {screen==='register' && <div className="form-field"><span>Account type</span><div className="role-picker"><button type="button" className={role==='STUDENT'?'selected':''} onClick={()=>setRole('STUDENT')}><GraduationCap size={17}/> Student</button><button type="button" className={role==='FACULTY'?'selected':''} onClick={()=>setRole('FACULTY')}><ShieldCheck size={17}/> Faculty</button></div><small>Your requested role will be reviewed by an administrator.</small></div>}
      {(screen==='login'||screen==='register'||screen==='reset') && <label className="form-field"><span>{screen==='reset'?'New password':'Password'}</span><div className="field-wrap"><LockKeyhole size={17}/><input type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder={screen==='login'?'Enter your password':'At least 10 characters'} required minLength={screen==='login'?1:10} autoComplete={screen==='login'?'current-password':'new-password'}/><button type="button" className="field-action" onClick={()=>setShowPassword(v=>!v)} aria-label="Toggle password visibility">{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></div></label>}
      {screen==='register' && <label className="form-field"><span>Confirm password</span><div className="field-wrap"><LockKeyhole size={17}/><input type={showPassword?'text':'password'} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Enter password again" required minLength={10}/></div></label>}
      {(screen==='verify'||screen==='reset') && <label className="form-field"><span>6-digit verification code</span><div className="field-wrap otp-field"><Fingerprint size={17}/><input value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} inputMode="numeric" placeholder="000000" maxLength={6} required/></div><small>The code expires after 10 minutes.</small></label>}
      {error && <div className="form-alert error"><AlertIcon/>{error}</div>}
      {success && <div className="form-alert success"><CheckCircle2 size={16}/>{success}</div>}
      {screen==='login' && <div className="form-row-between"><span className="secure-caption"><ShieldCheck size={13}/> Secure access</span><Link to="/forgot-password">Forgot password?</Link></div>}
      <Button type="submit" className="w-full" size="lg" loading={busy}>{screen==='login'?'Sign in':screen==='register'?'Create account':screen==='verify'?'Verify email':screen==='forgot'?'Send reset code':'Update password'} <ArrowRight size={16}/></Button>
      {screen==='verify' && <button type="button" className="resend-link" disabled={busy} onClick={resend}>Didn't receive a code? Resend verification</button>}
      {screen==='forgot' && success && <Button type="button" variant="outline" className="w-full" onClick={()=>navigate(`/reset-password?email=${encodeURIComponent(cleanEmail)}`)}>Enter reset code <ArrowRight size={15}/></Button>}
    </form>
    <div className="auth-switch">{screen==='login'?'New to Campus Atlas?':screen==='register'?'Already have an account?':screen==='verify'?'Already verified?':screen==='forgot'?'Remembered your password?':'Back to sign in'} {screen==='login'?<Link to="/register">Create an account</Link>:screen==='register'||screen==='verify'||screen==='forgot'||screen==='reset'?<Link to="/login">Sign in</Link>:backLink}</div>
    <div className="auth-domain-note"><ShieldCheck size={14}/> Access is limited to verified <strong>@knit.ac.in</strong> accounts.</div>
  </div>;
}
function AlertIcon(){return <span className="alert-mark">!</span>}

export default function AuthPages(){return <Outlet/>;}
