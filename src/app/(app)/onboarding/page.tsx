'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Sparkles } from 'lucide-react';
import { api, useApp } from '@/components/providers';
import { Button, Select } from '@/components/ui';
export default function Onboarding(){const router=useRouter();const {data,refresh}=useApp();const [goal,setGoal]=useState(30);const [language,setLanguage]=useState('English');return <div className="onboarding panel"><span className="tutor-orb"><Sparkles size={35}/></span><h1>Let’s find your flow.</h1><p>A couple of small choices to make learning feel like you.</p><div className="field"><label>How much time can you give yourself each day?</label><Select value={goal} onChange={e=>setGoal(Number(e.target.value))}>{[15,30,45,60,120].map(n=><option key={n} value={n}>{n} minutes</option>)}</Select></div><div className="field"><label>Preferred learning language</label><Select value={language} onChange={e=>setLanguage(e.target.value)}>{['English','Hindi','Spanish','French','German','Japanese'].map(l=><option key={l}>{l}</option>)}</Select></div><Button onClick={async()=>{await api('profile',{method:'PATCH',body:JSON.stringify({daily_goal:goal,language})});refresh();router.push('/');}}>Let’s get started<ArrowRight size={16}/></Button></div>;}
