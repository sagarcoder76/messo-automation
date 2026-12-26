'use client';
import * as React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
export function Button({children,className='',variant='primary',size='default',loading=false,...props}:React.ButtonHTMLAttributes<HTMLButtonElement> & {variant?:'primary'|'secondary'|'ghost'|'danger';size?:'default'|'sm'|'icon';loading?:boolean}) { return <button className={cn('btn',`btn-${variant}`,size==='sm'&&'btn-sm',size==='icon'&&'btn-icon',className)} disabled={loading || props.disabled} {...props}>{loading && <Loader2 size={16} className="spin"/>}{children}</button>; }
export function Input({className='',...props}:React.InputHTMLAttributes<HTMLInputElement>) { return <input className={cn('input',className)} {...props}/>; }
export function Select({className='',children,...props}:React.SelectHTMLAttributes<HTMLSelectElement>) { return <select className={cn('input',className)} {...props}>{children}</select>; }
export function Textarea({className='',...props}:React.TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea className={cn('input textarea',className)} {...props}/>; }
export function Badge({children,className='',tone='purple'}:{children:React.ReactNode;className?:string;tone?:'purple'|'green'|'orange'|'gray'|'blue'}) { return <span className={cn('badge',`badge-${tone}`,className)}>{children}</span>; }
export function Modal({open,onClose,title,description,children,wide=false}:{open:boolean;onClose:()=>void;title:string;description?:string;children:React.ReactNode;wide?:boolean}) { return <Dialog.Root open={open} onOpenChange={v=>!v&&onClose()}><Dialog.Portal><Dialog.Overlay className="modal-overlay"/><Dialog.Content className={cn('modal',wide&&'modal-wide')}><div className="modal-heading"><div><Dialog.Title>{title}</Dialog.Title>{description && <Dialog.Description>{description}</Dialog.Description>}</div><Dialog.Close className="icon-button" aria-label="Close dialog"><X size={20}/></Dialog.Close></div>{children}</Dialog.Content></Dialog.Portal></Dialog.Root>; }
export function Empty({icon, title,description,action}:{icon:React.ReactNode;title:string;description:string;action?:React.ReactNode}) { return <div className="empty-state"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{description}</p>{action}</div>; }
export function Skeleton({className=''}:{className?:string}) { return <div className={cn('skeleton',className)}/>; }
export function Progress({value,className=''}:{value:number;className?:string}) { return <div className={cn('progress-track',className)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><div style={{width:`${Math.min(100,Math.max(0,value))}%`}}/></div>; }
