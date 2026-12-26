'use client';
import { Bell, CheckCheck } from 'lucide-react';
import { api, useApp } from '@/components/providers';
import { Button } from '@/components/ui';
export default function NotificationsPage(){const {data,refresh,toast}=useApp();return <div><div className="page-heading"><div><h1 className="page-title">Notifications</h1><p className="page-subtitle">The little updates that keep you in flow.</p></div><Button variant="secondary" onClick={async()=>{await api('notifications',{method:'PATCH'});refresh();toast('All notifications marked as read');}}><CheckCheck size={16}/>Mark all read</Button></div><div className="panel">{data?.notifications.map(n=><div className="list-row" key={n.id}><span className="stat-icon stat-purple"><Bell size={18}/></span><div><strong>{n.title}</strong><p>{n.body}</p></div><div className="spacer"/>{!n.read&&<span className="tiny-dot"/>}</div>)}{!data?.notifications.length&&<p className="muted">You’re all caught up.</p>}</div></div>;}
