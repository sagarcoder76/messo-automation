import { NextRequest, NextResponse } from 'next/server';
import { appOrigin, claimGuestWorkspace, publicAuthClient, saveRemoteSession } from '@/lib/auth';
import { seedWorkspace } from '@/lib/seed';

export async function GET(request:NextRequest) {
  const origin=appOrigin(request.nextUrl.origin);
  const params=request.nextUrl.searchParams, code=params.get('code'), tokenHash=params.get('token_hash'), type=params.get('type');
  const recovery=params.get('next')==='/reset-password' || type==='recovery';
  if ((!code&&!tokenHash)||!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return NextResponse.redirect(new URL('/login',origin));
  const client=await publicAuthClient();
  const flowId=params.get('sb_flow_id');
  const result=code ? await client.auth.exchangeCodeForSession(code,flowId?{flowId}:undefined) : await client.auth.verifyOtp({token_hash:tokenHash!,type:(['signup','email','invite','recovery','magiclink','email_change'].includes(type||'')?type:'email') as 'signup'|'email'|'invite'|'recovery'|'magiclink'|'email_change'});
  if(result.error||!result.data.session) return NextResponse.redirect(new URL('/login?error=verification',origin));
  await saveRemoteSession(result.data.session,!recovery);
  if(!recovery&&result.data.user) { await claimGuestWorkspace(result.data.user.id); await seedWorkspace(result.data.user.id); }
  return NextResponse.redirect(new URL(recovery?'/reset-password':'/',origin));
}
