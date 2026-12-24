import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, LoaderCircle } from 'lucide-react'
import { supabase } from '../../services/supabase'
import { useAuth } from './AuthContext'

function message(error: string) {
  if (/invalid login credentials/i.test(error)) return 'Email or password is incorrect.'
  return error
}
function Shell({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  return <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10"><section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9"><Link to="/" className="mb-8 flex items-center gap-2 font-semibold text-indigo-700"><BookOpen size={21}/> SRIT LearnHub</Link><h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1><p className="mt-2 text-sm text-slate-600">{subtitle}</p>{children}</section></main>
}
const input = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'

export function LoginPage() {
  const navigate = useNavigate(); const { refreshProfile } = useAuth(); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (authError) { setError(message(authError.message)); setBusy(false); return }
    try {
      const profile = await refreshProfile()
      if (!profile || profile.id !== data.user.id) { setError('Your account profile could not be loaded. Contact support if this continues.'); setBusy(false); return }
      if (!profile.is_active) { await supabase.auth.signOut(); setError('This account is inactive. Contact your administrator.'); setBusy(false); return }
      if (profile.role === 'faculty') navigate(profile.faculty_verified ? '/faculty/dashboard' : '/faculty/pending', { replace: true })
      else if (profile.role === 'student') navigate('/student/dashboard', { replace: true })
      else if (profile.role === 'admin') navigate('/admin/dashboard', { replace: true })
      else if (profile.role === 'hod') navigate('/hod/dashboard', { replace: true })
      else if (profile.role === 'coordinator') navigate('/coordinator/dashboard', { replace: true })
      else { setError('Your account role is invalid. Contact support.'); setBusy(false) }
    } catch { setError('Could not load your account profile. Please try again.'); setBusy(false) }
  }
  return <Shell title="Welcome back" subtitle="Log in to continue to your learning space."><form onSubmit={submit} className="mt-7 space-y-4"><label className="block text-sm font-medium text-slate-700">Email<input className={input} type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="block text-sm font-medium text-slate-700">Password<input className={input} type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{error&&<p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}<button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">{busy?<><LoaderCircle className="animate-spin" size={18}/> Logging in…</>:'Log in'}</button></form><p className="mt-6 text-center text-sm text-slate-500">Accounts are provided by your SRIT administrator.</p></Shell>
}

export function SetPasswordPage() {
  const navigate=useNavigate();const [password,setPassword]=useState('');const [confirm,setConfirm]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [ready,setReady]=useState(false)
  useEffect(()=>{let active=true;void supabase.auth.getSession().then(({data})=>{if(!active)return;setReady(Boolean(data.session));if(!data.session)setError('This setup link is invalid or expired. Ask your administrator to send a new setup email.')});return()=>{active=false}},[])
  const submit=async(event:FormEvent)=>{event.preventDefault();setError('');if(password!==confirm){setError('Passwords do not match.');return}setBusy(true);const {error:passwordError}=await supabase.auth.updateUser({password});if(passwordError){setError(passwordError.message);setBusy(false);return}const {data:{user}}=await supabase.auth.getUser();if(user){const {data:profile}=await supabase.from('profiles').select('role,faculty_verified,is_active').eq('id',user.id).maybeSingle();if(profile?.is_active){if(profile.role==='admin')navigate('/admin/dashboard',{replace:true});else if(profile.role==='hod')navigate('/hod/dashboard',{replace:true});else if(profile.role==='coordinator')navigate('/coordinator/dashboard',{replace:true});else if(profile.role==='faculty')navigate(profile.faculty_verified?'/faculty/dashboard':'/faculty/pending',{replace:true});else navigate('/student/dashboard',{replace:true});return}}navigate('/login',{replace:true})}
  return <Shell title="Set your password" subtitle="Choose a password to finish setting up your SRIT LearnHub account."><form onSubmit={submit} className="mt-7 space-y-4"><label className="block text-sm font-medium text-slate-700">New password<input required minLength={10} autoComplete="new-password" type="password" className={input} value={password} onChange={e=>setPassword(e.target.value)}/><span className="mt-1 block text-xs font-normal text-slate-500">Use at least 10 characters.</span></label><label className="block text-sm font-medium text-slate-700">Confirm password<input required minLength={10} autoComplete="new-password" type="password" className={input} value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>{error&&<p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}<button disabled={busy||!ready} className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">{busy?'Saving password…':'Save password'}</button></form></Shell>
}

