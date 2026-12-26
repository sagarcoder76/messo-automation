import { all, one } from '../src/lib/db';
import { processJob } from '../src/lib/jobs';
console.log('EasyFlow generation worker started');
setInterval(async()=>{try{const jobs=await all('generation_jobs',{status:'queued'});for(const job of jobs)await processJob(job.id);}catch(error){console.error(error);}},2000);
