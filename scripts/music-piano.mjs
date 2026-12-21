import {fileURLToPath} from 'node:url';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const nylon = process.argv.includes("--nylon");
const spec=JSON.parse(await readFile(new URL(nylon ? '../lib/music/nylon.json' : '../lib/music/upright.json',import.meta.url),'utf8'));
const folder=new URL('../public/music/',import.meta.url);
await mkdir(folder,{recursive:true});
if (nylon) {
  const archive = new URL('nylon.7z',folder);
  const valid = bytes => createHash('sha256').update(bytes).digest('hex') === spec.sha256;
  let bytes = await readFile(archive).catch(() => Buffer.alloc(0));
  if (!valid(bytes)) {
    bytes = execFileSync('curl',['--disable','-fsSL','--retry','2','--max-time','60',spec.source],{maxBuffer:8000000});
    if (!valid(bytes)) throw Error('Wrong FreePats archive checksum');
    await writeFile(archive,bytes);
  }
  for (const {name} of spec.samples) {
    const flac = execFileSync('tar',['-xOf',fileURLToPath(archive),'SpanishClassicalGuitar-SFZ+FLAC-20190618/samples/'+name]);
    await writeFile(new URL(name,folder),flac);
  }
} else for (const sample of spec.samples) {
  const file=new URL(sample.name,folder);
  const valid=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')===sample.blob;
  if(valid(await readFile(file).catch(()=>Buffer.alloc(0)))) continue;
  const bytes=execFileSync('curl',['--disable','-fsSL','--retry','2','--max-time','60',spec.source+sample.name],{maxBuffer:5000000});
  if(!valid(bytes)) throw Error('Wrong Git blob: '+sample.name);
  await writeFile(file,bytes);
  console.log(sample.name);
}

// A single gapless stereo WAV avoids a request for every key.
const rate = 24000;
const chunks = [];
for (const {name} of spec.samples) {
  const pcm = execFileSync('ffmpeg', ['-v','error','-i',fileURLToPath(new URL(name,folder)),'-af','apad','-t',String(spec.seconds),'-ar',String(rate),'-ac','2','-f','s16le','pipe:1'],
    {maxBuffer:500000});
  if (pcm.length !== rate * 4 * spec.seconds) throw Error('Short note: '+name);
  let peak = 0;
  for (let i=0;i<pcm.length;i+=2) peak=Math.max(peak,Math.abs(pcm.readInt16LE(i)));
  if (!peak) throw Error('Silent note: '+name);
  if (nylon) {
    let start = 0;
    while (start < pcm.length && Math.abs(pcm.readInt16LE(start)) < peak * 0.05) start += 2;
    const trim = Math.max(0, Math.floor(start / 4) - 48) * 4;
    pcm.copyWithin(0,trim);
    pcm.fill(0,pcm.length-trim);
  }
  for (let i=0;i<pcm.length;i+=2) pcm.writeInt16LE(Math.round(pcm.readInt16LE(i)*26000/peak),i);
  chunks.push(pcm);
}
const wav = execFileSync('ffmpeg',['-v','error','-f','s16le','-ar',String(rate),'-ac','2','-i','pipe:0','-f','wav','pipe:1'],
  {input:Buffer.concat(chunks),maxBuffer:5000000});
wav.writeUInt32LE(wav.length-8,4);
const data = wav.indexOf('data');
wav.writeUInt32LE(wav.length-data-8,data+4);
await writeFile(new URL(nylon ? 'nylon-v1.wav' : 'upright-v1.wav',folder),wav);
