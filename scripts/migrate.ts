import { readFileSync, readdirSync } from 'node:fs';
console.log('Apply these migrations in order in the Supabase SQL editor or run: supabase db push');
for (const file of readdirSync('supabase/migrations').filter(name => name.endsWith('.sql')).sort()) console.log(`-- ${file}\n${readFileSync(`supabase/migrations/${file}`,'utf8')}`);
