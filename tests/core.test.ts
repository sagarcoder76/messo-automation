import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseYouTube, parseTimestamp, parseTranscript, formatDuration } from '../src/lib/utils';
import { checkAnswer, reviewCard } from '../src/lib/srs';
import { localCourse } from '../src/lib/ai';
import { hashPassword, verifyPassword } from '../src/lib/auth';

test('validates YouTube URLs and rejects other hosts',()=>{assert.equal(parseYouTube('https://www.youtube.com/watch?v=rfscVS0vtbk')?.id,'rfscVS0vtbk');assert.equal(parseYouTube('https://youtu.be/rfscVS0vtbk')?.id,'rfscVS0vtbk');assert.equal(parseYouTube('https://youtube.com/playlist?list=PL1234567890')?.type,'playlist');assert.equal(parseYouTube('https://evil.com/watch?v=rfscVS0vtbk'),null);assert.equal(parseYouTube('not a url'),null);});
test('parses only explicitly supplied timestamps',()=>{assert.equal(parseTimestamp('01:23'),83);assert.equal(parseTimestamp('01:02:03'),3723);assert.equal(parseTimestamp('invalid'),null);const transcript=parseTranscript('00:00:01 --> 00:00:05\nHello world\n00:00:06 --> 00:00:10\nSecond line');assert.equal(transcript.segments.length,2);assert.equal(transcript.segments[0].start,1);assert.equal(transcript.segments[0].end,5);});
test('formats learning time',()=>{assert.equal(formatDuration(45),'45 min');assert.equal(formatDuration(90),'1h 30m');});
test('scores answers and schedules spaced repetition',()=>{assert.equal(checkAnswer('True','true','true-false'),true);assert.equal(checkAnswer('False','true','true-false'),false);const card={interval:1,ease:2.5,repetitions:0};assert.equal(reviewCard(card,'good').interval,1);assert.equal(reviewCard({...card,repetitions:1},'good').interval,6);assert.equal(reviewCard({...card,repetitions:3,interval:10},'again').repetitions,0);});
test('local course generation is grounded in supplied material',()=>{const text='# Variables\nVariables name values in Python. They can store strings and numbers.\n# Functions\nFunctions organize reusable code. Use def to define them.';const result=localCourse(text,'Python', {level:'beginner',objectives:''});assert.equal(result.modules.length,2);assert.ok(result.modules[0].lessons[0].content.includes('Variables name values'));assert.equal(result.modules[0].lessons[0].start_seconds,null);});
test('passwords use salted hashes',()=>{const hash=hashPassword('a secure password');assert.notEqual(hash,'a secure password');assert.equal(verifyPassword('a secure password',hash),true);assert.equal(verifyPassword('wrong',hash),false);});
