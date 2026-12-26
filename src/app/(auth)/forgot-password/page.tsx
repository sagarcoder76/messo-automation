'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/components/providers';
import { Button, Input } from '@/components/ui';
export default function ForgotPassword(){const [email,setEmail]=useState('');const [message,setMessage]=useState('');const [error,setError]=useState('');return <div className="auth-card"><span className="auth-eyebrow">LET’S GET YOU BACK IN</span><h1>Forgot your password?</h1><p>We’ll send a secure reset link to your email.</p><form onSubmit={async e=>{e.preventDefault();setError('');try{await api('auth/forgot',{method:'POST',body:JSON.stringify({email})});setMessage('If an account exists, a reset link has been sent.');}catch(e){setError((e as Error).message);}}}><div className="field"><label>Email address</label><Input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></div>{error&&<div className="error-box">{error}</div>}{message&&<div className="info-box">{message}</div>}<Button type="submit" className="full-width">Send reset link</Button></form><p className="auth-bottom"><Link href="/login">Back to sign in</Link></p></div>;}
