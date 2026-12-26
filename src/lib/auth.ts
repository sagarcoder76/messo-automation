import { cookies } from 'next/headers';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { all, featureEnabled, insert, one, remove, supabase, update } from './db';
import { seedWorkspace } from './seed';
import { uid } from './utils';
import type { User } from './types';

export function hashPassword(password: string) { const salt = randomBytes(16).toString('hex'); return `${salt}:${scryptSync(password,salt,64).toString('hex')}`; }
export function verifyPassword(password: string, hash: string) { const [salt,key] = hash.split(':'); if (!salt || !key) return false; const actual = scryptSync(password,salt,64); const expected = Buffer.from(key,'hex'); return actual.length === expected.length && timingSafeEqual(actual,expected); }
const cookieOptions = { httpOnly:true, sameSite:'lax' as const, secure:process.env.VERCEL === '1' || (process.env.NODE_ENV==='production' && process.env.APP_URL?.startsWith('https://')), path:'/' };
const guestLocks = globalThis as unknown as { easyflowGuestLocks?: Map<string,Promise<User>> };
export function appOrigin(fallback='http://localhost:3000') { try { const candidate=new URL(fallback); if(process.env.VERCEL==='1' && candidate.protocol==='https:' && ['easyflow-snowy.vercel.app','easyflow-learner-d1fc.vercel.app'].includes(candidate.hostname)) return candidate.origin; } catch {} return process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : fallback); }
export async function publicAuthClient() {
  const jar=await cookies();
  const key=(name:string)=>`ef_auth_${name.replace(/[^a-zA-Z0-9_-]/g,'_')}`;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'easyflow-auth',storage:{getItem:async(name)=>jar.get(key(name))?.value ?? null,setItem:async(name,value)=>{if(name.endsWith('-code-verifier')) jar.set(key(name),value,{...cookieOptions,maxAge:600});},removeItem:async(name)=>{jar.delete(key(name));}}}});
}
export async function saveRemoteSession(session:{access_token:string;refresh_token?:string},remember=true) { const jar=await cookies(); jar.set('ef_session',session.access_token,{...cookieOptions,maxAge:remember?60*60*24*7:3600}); if(remember&&session.refresh_token) jar.set('ef_refresh',session.refresh_token,{...cookieOptions,maxAge:60*60*24*7}); }
function guestId(token:string) { const hash=createHash('sha256').update(token).digest('hex'); if (!supabase) { if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return token; return `${hash.slice(0,8)}-${hash.slice(8,12)}-${hash.slice(12,16)}-${hash.slice(16,20)}-${hash.slice(20,32)}`; } return `${hash.slice(0,8)}-${hash.slice(8,12)}-4${hash.slice(13,16)}-${'89ab'[parseInt(hash[16],16)%4]}${hash.slice(17,20)}-${hash.slice(20,32)}`; }
async function remoteGuest(token:string):Promise<User> {
  const id=guestId(token), email=`guest-${id}@example.com`, legacyEmail=`guest-${id}@guests.easyflow.invalid`;
  let user=await one('users',{id,role:'guest'});
  if (!user) {
    const existing=await one('users',{id});
    if (existing && existing.email!==email && existing.email!==legacyEmail) throw new Error('Unable to create a guest workspace. Please try again.');
    if (!existing) { const {error}=await supabase!.auth.admin.createUser({id,email,password:randomBytes(32).toString('base64url'),email_confirm:true,user_metadata:{name:'Learner',easyflow_guest:true},app_metadata:{easyflow_guest:true}}); if (error) { const retry=await one('users',{id}); if (!retry || (retry.email!==email && retry.email!==legacyEmail)) throw new Error('Unable to create a guest workspace. Please try again.'); } }
    user=await one('users',{id});
    if (user && user.role!=='guest' && (user.email===email || user.email===legacyEmail)) user=await update('users',{id},{role:'guest',email:null});
    if (!user) { user=await insert('users',{id,name:'Learner',role:'guest'}); await insert('profiles',{id,name:'Learner'}); }
  }
  if (!user || user.role!=='guest') throw new Error('Unable to create a guest workspace. Please try again.');
  await seedWorkspace(id);
  return {id:user.id,name:user.name,email:null,role:'guest',...await one('profiles',{id})};
}
export async function claimGuestWorkspace(userId:string) {
  if (!supabase) return;
  const token=(await cookies()).get('ef_guest')?.value;
  if (!token) return;
  const guest=guestId(token);
  if (guest===userId) return;
  const owner=await one('users',{id:guest,role:'guest'});
  if (!owner) return;
  const owned=await all('courses',{user_id:userId});
  if (!owned.length) {
    const tables=['courses','source_videos','transcripts','modules','lessons','lesson_progress','study_plans','study_sessions','quizzes','quiz_questions','quiz_attempts','quiz_answers','notes','bookmarks','flashcards','revision_sessions','tutor_conversations','tutor_messages','learning_activity','notifications','certificates','generation_jobs','ai_usage','feedback','exam_plans'];
    for (const table of tables) await update(table,{user_id:guest},{user_id:userId});
    const profile=await one('profiles',{id:guest});
    if (profile) { const target=await one('profiles',{id:userId}); await update('profiles',{id:userId},{timezone:profile.timezone || 'UTC',daily_goal:profile.daily_goal || 30,language:profile.language || 'English',theme:profile.theme || 'light',...(target?.name && target.name!=='Learner'?{}:{name:profile.name || 'Learner'})}); }
    await supabase.auth.admin.deleteUser(guest);
  }
  (await cookies()).delete('ef_guest');
}
export async function getIdentity(): Promise<User> {
  const jar=await cookies(), session=jar.get('ef_session')?.value;
  if (session) {
    if (supabase) { let {data}=await supabase.auth.getUser(session); if (!data.user && jar.get('ef_refresh')?.value) { const refreshed=await supabase.auth.refreshSession({refresh_token:jar.get('ef_refresh')!.value}); if (refreshed.data.session) { await saveRemoteSession(refreshed.data.session); data=refreshed.data; } } if (data.user) { const profile=await one('profiles',{id:data.user.id}); let user=await one('users',{id:data.user.id}); if(process.env.ADMIN_EMAIL?.toLowerCase()===data.user.email?.toLowerCase()&&data.user.email_confirmed_at&&user?.role!=='admin') user=await update('users',{id:data.user.id},{role:'admin'}); return {id:data.user.id,name:profile?.name || user?.name || 'Learner',email:data.user.email || null,role:user?.role || 'user',...profile}; } }
    else { const stored=await one('sessions',{token:session}); if (stored && new Date(stored.expires_at).getTime()>Date.now()) { const user=await one('users',{id:stored.user_id}); if (user) { const profile=await one('profiles',{id:user.id}); return {...profile,id:user.id,name:profile?.name || user.name,email:user.email,role:user.role}; } } }
  }
  if(process.env.ALLOW_GUEST==='0'||!(await featureEnabled('allow_guest'))) throw new Error('Guest workspaces are disabled. Please sign in.');
  let token=jar.get('ef_guest')?.value;
  if (!token) { token=randomBytes(32).toString('hex'); jar.set('ef_guest',token,{...cookieOptions,maxAge:60*60*24*365}); }
  const id=guestId(token);
  if (supabase) { const locks=guestLocks.easyflowGuestLocks ||= new Map(); let pending=locks.get(id); if (!pending) { pending=remoteGuest(token).finally(()=>locks.delete(id)); locks.set(id,pending); } return pending; }
  let user=await one('users',{id});
  if (!user) { user=await insert('users',{id,name:'Learner',role:'guest'}); await insert('profiles',{id,name:'Learner'}); await seedWorkspace(id); }
  return {id:user.id,name:user.name,email:user.email,role:user.role,...await one('profiles',{id})};
}
export async function requireUser() { const user = await getIdentity(); if (user.role==='guest') throw new Error('Please sign in to use this feature.'); return user; }
export async function requireAdmin() { const user = await requireUser(); if (user.role!=='admin') throw new Error('Administrator access required.'); return user; }
export async function signIn(email: string, password: string) { if (supabase) { const client=await publicAuthClient(); const { data,error } = await client.auth.signInWithPassword({email,password}); if (error) throw new Error(error.message); if (data.session) { await saveRemoteSession(data.session); await claimGuestWorkspace(data.user!.id); await seedWorkspace(data.user!.id); } return data.user; } const user = await one('users',{email:email.toLowerCase()}); if (!user?.password_hash || !verifyPassword(password,user.password_hash)) throw new Error('Email or password is incorrect.'); await createSession(user.id); return user; }
export async function register(email: string, password: string, name: string, origin?:string) { if (supabase) { const client=await publicAuthClient(); const { data,error } = await client.auth.signUp({email,password,options:{data:{name},emailRedirectTo:`${appOrigin(origin)}/auth/callback`}}); if (error) throw new Error(error.message); if (data.session) { await saveRemoteSession(data.session); await claimGuestWorkspace(data.user!.id); await seedWorkspace(data.user!.id); } return { user:data.user,verification:!data.session }; } const normalized = email.toLowerCase(); if (await one('users',{email:normalized})) throw new Error('An account with this email already exists.'); const current = await getIdentity(); const role = process.env.ADMIN_EMAIL?.toLowerCase()===normalized ? 'admin' : 'user'; const user = current.role==='guest' ? await update('users',{id:current.id},{email:normalized,name,password_hash:hashPassword(password),role}) : await insert('users',{id:uid(),email:normalized,name,password_hash:hashPassword(password),role}); await update('profiles',{id:user.id},{name}); await createSession(user.id); (await cookies()).delete('ef_guest'); return {user,verification:false}; }
async function createSession(userId: string) { const token = randomBytes(48).toString('hex'); await insert('sessions',{id:uid(),user_id:userId,token,expires_at:new Date(Date.now()+7*24*60*60*1000).toISOString()}); (await cookies()).set('ef_session',token,{...cookieOptions,maxAge:60*60*24*7}); }
export async function signOut() { const jar = await cookies(); const token = jar.get('ef_session')?.value; if (token && !supabase) await remove('sessions',{token}); if (token && supabase) await supabase.auth.admin.signOut(token,'local').catch(()=>{}); jar.delete('ef_session'); jar.delete('ef_refresh'); jar.delete('ef_guest'); }
export function getPublicUser(user: User) { return {id:user.id,name:user.name,email:user.email,role:user.role,timezone:user.timezone || 'UTC',daily_goal:user.daily_goal || 30,language:user.language || 'English',theme:user.theme || 'light'}; }
export function validateOrigin(request: Request) { const origin = request.headers.get('origin'); if (!origin) return; const host = request.headers.get('x-forwarded-host') || request.headers.get('host'); if (host && new URL(origin).host !== host && !new URL(origin).hostname.endsWith('.e2b.app')) throw new Error('Cross-origin request rejected.'); }
export async function requestReset(email: string, origin?:string) { if (supabase) { const client=await publicAuthClient(); const {error} = await client.auth.resetPasswordForEmail(email,{redirectTo:`${appOrigin(origin)}/auth/callback?next=/reset-password`}); if (error) throw new Error(error.message); return; } if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) throw new Error('Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM, or use Supabase authentication.'); const user = await one('users',{email:email.toLowerCase()}); if (!user) return; const token = randomBytes(32).toString('hex'); await insert('reset_tokens',{token,user_id:user.id,expires_at:Date.now()+3600000}); const response = await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.EMAIL_FROM,to:email,subject:'Reset your EasyFlow password',html:`<p>Reset your EasyFlow password:</p><a href="${appOrigin()}/reset-password?token=${token}">Reset password</a><p>This link expires in one hour.</p>`})}); if (!response.ok) throw new Error('Unable to send reset email. Please try again.'); }
export async function resetPassword(token: string,password: string) { const record = await one('reset_tokens',{token}); if (!record || record.expires_at < Date.now()) throw new Error('Reset link is invalid or expired.'); await update('users',{id:record.user_id},{password_hash:hashPassword(password)}); await remove('reset_tokens',{token}); await remove('sessions',{user_id:record.user_id}); }
