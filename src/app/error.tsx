'use client';
export default function ErrorPage({reset}:{reset:()=>void}){return <div className="not-found"><span>Something went off track.</span><h1>Let’s try that again.</h1><p>Your saved progress is safe.</p><button className="btn btn-primary" onClick={reset}>Try again</button></div>;}
