import type { Metadata } from 'next';
import '@fontsource-variable/inter';
import 'katex/dist/katex.min.css';
import './globals.css';
import './features.css';
import { Providers } from '@/components/providers';
export const metadata:Metadata={title:{default:'EasyFlow — Learn smarter. Flow easier.',template:'%s | EasyFlow'},description:'Stop watching. Start learning. Transform YouTube content and your own materials into personalized courses, quizzes and study plans.',applicationName:'EasyFlow',manifest:'/manifest.webmanifest',icons:{icon:'/icon.svg'},openGraph:{title:'EasyFlow — Learn smarter. Flow easier.',description:'Turn hours of content into a personalized learning journey.'}};
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en" suppressHydrationWarning><body><Providers>{children}</Providers></body></html>; }
