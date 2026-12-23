'use strict';
const A=document.getElementById('app');
const $=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c);return e};
const img=(n,c='pic')=>$('img',{src:`img/${n}.webp`,className:c,draggable:false});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const shuffle=a=>a.map(x=>[Math.random(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
/* ---------- audio: one player, a new sound always stops the old one ---------- */
const player=new Audio();let gen=0,done=null;
function hush(){gen++;player.pause();if(done)done();}
function one(n){return new Promise(res=>{const t=setTimeout(fin,9000);function fin(){clearTimeout(t);done=null;res()}
  done=fin;player.onended=player.onerror=fin;player.src=n.startsWith('blob:')?n:`a/${n}.mp3`;player.play().catch(fin)})}
async function say(...list){hush();const g=gen;for(const n of list){if(g!==gen)return;await one(n)}}
let ac;function ctx(){ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume();return ac}
function ding(ok){const c=ctx();(ok?[660,880,1320]:[300,220]).forEach((f,i)=>{const o=c.createOscillator(),g=c.createGain(),t=c.currentTime+i*.09;
  o.frequency.value=f;g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+.18);o.connect(g).connect(c.destination);o.start(t);o.stop(t+.2)})}
function confetti(n=60){for(let i=0;i<n;i++){const d=$('div',{className:'conf'});d.style.cssText=`left:${Math.random()*100}vw;background:hsl(${Math.random()*360} 90% 60%);animation-delay:${Math.random()*.5}s`;document.body.append(d);setTimeout(()=>d.remove(),3000)}}

/* ---------- unlock videos (parent password, once per device) ---------- */
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)), to64=u=>btoa(String.fromCharCode(...u));
let KEY=null;
const importKey=raw=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
async function unlock(pw){const c=await(await fetch('cfg.json')).json();
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
  const kek=await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64(c.salt),iterations:c.iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);
  const raw=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(c.iv)},kek,b64(c.key)));
  localStorage.setItem('pip.key',to64(raw));KEY=await importKey(raw);navigator.storage?.persist?.()}
async function media(id){const r=await fetch(`m/${id}.bin`);if(!r.ok)throw 0;const b=new Uint8Array(await r.arrayBuffer());
  const d=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},KEY,b.slice(12));return URL.createObjectURL(new Blob([d],{type:'video/mp4'}))}

/* ---------- records (test mode is kept apart from her real results) ---------- */
let testMode=localStorage.getItem('pip.test')==='1';
const store=()=>testMode?'pip.log.test':'pip.log';
const load=()=>{try{return JSON.parse(localStorage.getItem(store()))||{days:{}}}catch{return{days:{}}}};
const save=d=>localStorage.setItem(store(),JSON.stringify(d));
let run={};
const mark=(step,ok,word)=>{const s=run[step]=run[step]||{ok:0,bad:0,words:[]};ok?s.ok++:s.bad++;if(!ok&&word&&!s.words.includes(word))s.words.push(word)};

/* microphone: open only while she is speaking. An open mic puts iPhone/iPad into call mode and the rest of the lesson goes silent */
let stream=null;
const audioMode=t=>{try{navigator.audioSession.type=t}catch{}};
function release(){if(stream){stream.getTracks().forEach(x=>x.stop());stream=null}audioMode('playback')}
async function mic(){const t=stream&&stream.getAudioTracks()[0];if(t&&t.readyState==='live'&&!t.muted)return stream;
  if(stream)stream.getTracks().forEach(x=>x.stop());
  audioMode('play-and-record');
  let err;for(let k=0;k<4;k++){try{stream=await navigator.mediaDevices.getUserMedia(k<2?{audio:true}:{audio:{}});return stream}catch(e){err=e;if(e&&e.name==='NotAllowedError')break;await wait(350*(k+1))}}
  audioMode('playback');throw err}
const rms=a=>Math.sqrt(a.reduce((n,x)=>n+x*x,0)/a.length);
/* loudness of the finished recording itself: on iPhone/iPad the live analyser can read pure silence */
async function fileLevels(blob){try{const d=await ctx().decodeAudioData(await blob.arrayBuffer()),a=d.getChannelData(0),n=Math.round(d.sampleRate*.06),o=[];
  for(let i=0;i+n<=a.length;i+=n)o.push(rms(a.subarray(i,i+n)));return o}catch{return[]}}
/* number of 60ms slices with sound; the threshold is low so a soft "sss" counts.
   The app cannot judge pronunciation, so any clear voice gets full stars and she compares with the model */
function voicedCount(levels){if(!levels.length)return 0;const floor=[...levels].sort((a,b)=>a-b)[Math.floor(levels.length*.15)];
  return levels.filter(x=>x>Math.max(.004,Math.min(floor*2.5,.008))).length}
/* her own voice is recorded very quietly on iPad: play it back turned up, as a small WAV */
async function louder(blob){try{const d=await ctx().decodeAudioData(await blob.arrayBuffer()),a=d.getChannelData(0),k=d.sampleRate>=32000?2:1,n=Math.floor(a.length/k),o=new Float32Array(n);
  for(let i=0;i<n;i++)o[i]=k>1?(a[2*i]+a[2*i+1])/2:a[i];
  const sorted=Float32Array.from(o,Math.abs).sort(),peak=sorted[Math.floor(n*.998)]||0,gain=Math.max(1,Math.min(40,.9/(peak||1)));
  const w=new DataView(new ArrayBuffer(44+n*2)),txt=(p,t)=>[...t].forEach((ch,i)=>w.setUint8(p+i,ch.charCodeAt(0))),rate=d.sampleRate/k;
  txt(0,'RIFF');w.setUint32(4,36+n*2,true);txt(8,'WAVEfmt ');w.setUint32(16,16,true);w.setUint16(20,1,true);w.setUint16(22,1,true);w.setUint32(24,rate,true);w.setUint32(28,rate*2,true);w.setUint16(32,2,true);w.setUint16(34,16,true);txt(36,'data');w.setUint32(40,n*2,true);
  for(let i=0;i<n;i++)w.setInt16(44+i*2,Math.max(-1,Math.min(1,o[i]*gain))*32767,true);
  return new Blob([w.buffer],{type:'audio/wav'})}catch{return blob}}
const soon=(p,ms,fallback)=>Promise.race([p,new Promise(r=>setTimeout(()=>r(fallback),ms))]);
async function record(ms){const s=await mic(),c=ctx();let src=null,an={fftSize:2048,getFloatTimeDomainData(){}};
  try{src=c.createMediaStreamSource(s);const node=c.createAnalyser();node.fftSize=2048;src.connect(node);an=node}catch{}
  const buf=new Float32Array(an.fftSize),levels=[],chunks=[];const rec=new MediaRecorder(s);rec.ondataavailable=e=>chunks.push(e.data);
  const stopped=new Promise(r=>rec.onstop=r);rec.start();
  for(let t=0;t<ms;t+=60){await wait(60);an.getFloatTimeDomainData(buf);levels.push(rms(buf))}
  rec.stop();await soon(stopped,3000);if(src)src.disconnect();release();
  const blob=new Blob(chunks,{type:rec.mimeType}),file=await soon(fileLevels(blob),4000,[]);
  const voiced=Math.max(voicedCount(levels),voicedCount(file));
  /* if neither way can measure anything, a real recording still earns one star so she is never stuck */
  const blind=!file.length&&!levels.some(x=>x>0);
  return{stars:blob.size<800?0:voiced>=3||blind?3:1,url:URL.createObjectURL(await soon(louder(blob),4000,blob))}}

/* ---------- course: stage 1 = s a t p i n, then a check-up day ---------- */
const DAYS={
 1:{l:'s',song:'song-035',abc:'abc-s',story:'story-011-s',yes:['sun','sock','snake','star'],hero:'snake',words:[],
    say:{mission:'z_mission',abc:'z_abc',air:'z_air',back:'z_back'},print:'Ss 字母单'},
 2:{l:'a',song:'song-011',abc:'abc-a',story:'story-002-a',yes:['apple','ant','axe','alligator'],hero:'ant',words:[],print:'Aa 字母单'},
 3:{l:'t',song:'song-036',abc:'abc-t',story:'story-004-t',yes:['tiger','tree','train','turtle'],hero:'train',words:['at','sat'],print:'Tt 字母单＋默写页 s a t'},
 4:{l:'p',song:'song-032',abc:'abc-p',story:'story-006-p',yes:['pig','pizza','panda','pencil'],hero:'pig',words:['pat','tap'],print:'Pp 字母单＋默写页 s a t p'},
 5:{l:'i',song:'song-022',abc:'abc-i',story:'story-010-i',yes:['insect','iguana','ill'],hero:'insect',words:['sit','pit'],print:'Ii 字母单（改版）＋默写页 s a t p i'},
 6:{l:'n',song:'song-027',abc:'abc-n',story:'story-008-n',yes:['nose','nest','nut','nine'],hero:'nest',words:['pin','nap','pan'],print:'Nn 字母单＋默写页 s a t p i n'}};
/* days 8-50 (course.js): letters of stage 2-4, check days 15/22/30, word families 31-50 */
Object.assign(DAYS,EXTRA,FAMS);
const TOTAL=50, ORDER=[...ALL];
const PICS=[...new Set(['sat','pat','tap','sit','pit','pin','tin','pan','nap',...PICS2])];
/* letters taught up to day d */
const LET=(d=day)=>Object.entries(DAYS).filter(([k,x])=>+k<=d&&x.l).map(([,x])=>x.l);
const SAME=[['cap','hat'],['tin','can'],['dad','man'],['dog','pet'],['lid','pot'],['sat','sit'],['tin','pin'],['cup','mug']];
const alike=(a,b)=>SAME.some(p=>p.includes(a)&&p.includes(b));
const picsNow=()=>{const k=LET();return PICS.filter(w=>[...w].every(c=>k.includes(c)))};
const DICT={3:['at','sat','at','sat'],4:['pat','tap','sap','sat','at'],5:['it','sit','pit','tip','tap','sat'],6:['in','pin','tin','nap','pan','sit'],...DICT2};
const OTHERS=['dog','cat','fish','car','apple','sun','tree','nose'];
let D=DAYS[1],day=1,flow=[],at=0;

/* ---------- screens ---------- */
/* next = the following part of the lesson; only test mode shows a button to jump there */
function screen(next,...kids){hush();release();A.textContent='';
  const home=$('button',{className:'round',textContent:'🏠',onclick:map});
  const dots=$('div',{className:'dots'},...flow.map((_,i)=>$('i',{className:i<=at?'on':''})));
  A.append($('div',{className:'top'},home,dots,testMode&&next?$('button',{className:'round skip',textContent:'⏭️',onclick:()=>next()}):$('div',{className:'round',style:'visibility:hidden'})),$('div',{className:'stage'},...kids));return A.lastChild}
const nextBtn=fn=>$('button',{className:'btn',textContent:'➡️',hidden:true,onclick:fn});
function goStep(i){at=i;if(i<flow.length)flow[i](()=>goStep(i+1));else map()}
const soundBtn=n=>$('button',{className:'round',textContent:'🔊',onclick:()=>say(n)});
const shake=b=>{b.classList.remove('no');void b.offsetWidth;b.classList.add('no')};
/* runs fn over the items one after another, then next */
const each=(items,fn,next)=>{let i=0;const one=()=>i<items.length?fn(items[i++],one,next):next();one()};

function lockScreen(){A.textContent='';const i=$('input',{type:'password',inputMode:'numeric',placeholder:'家长密码'});const m=$('div',{style:'height:24px'});
  const b=$('button',{className:'btn',textContent:'打开',onclick:async()=>{try{await unlock(i.value);map()}catch{m.textContent='密码不对，或视频还没准备好'}}});
  A.append($('div',{className:'stage'},img('fox'),i,b,m))}

/* one new day per calendar day; test mode opens everything */
const today=t=>new Date(t).toDateString()===new Date().toDateString();
/* fixed calendar: day 1 was 2026-12-13, one new day opens every morning, whatever this device has recorded */
const START=new Date(2026,11,13),dayNow=()=>{const n=new Date();return Math.floor((new Date(n.getFullYear(),n.getMonth(),n.getDate())-START)/864e5)+1};
const isOpen=(d,log)=>d<=TOTAL&&(testMode||d<=dayNow());
function map(){hush();release();A.textContent='';const log=load();
  const gear=$('button',{className:'round',textContent:'⚙️'});let t;
  gear.onpointerdown=()=>t=setTimeout(parent,2000);gear.onpointerup=gear.onpointerleave=()=>clearTimeout(t);
  const isles=Array.from({length:50},(_,i)=>{const d=i+1,open=isOpen(d,log),ok=log.days[d],waiting=!open&&d<=TOTAL&&d===dayNow()+1;
    const im=img(open?(CHECKS[d]?'star':'island'):'lock','');im.style.filter=open?(CHECKS[d]?'':`hue-rotate(${i*40}deg)`):'grayscale(1)';
    return $('button',{className:'isle '+(open?(ok||d<dayNow()?'':'cur'):'lock'),onclick:open?()=>start(d):waiting?()=>say('z_more'):null},im,$('b',{textContent:ok?'⭐'+d:d}),...(ok&&ok.prize?[img(ok.prize,'prize')]:[]))});
  A.append($('div',{className:'top'},img('fox','round'),$('div',{textContent:testMode?'测试模式':'',style:'color:#c00'}),gear),
    $('div',{className:'stage'},$('div',{className:'map'},...isles)))}

function start(d){run={};ctx();day=d;
  if(CHECKS[d])return startCheck(d);
  D=DAYS[d];
  if(D.fam)flow=[stepReview,stepFamVideo,stepBlend,stepFamRead,stepBack,stepPrize,stepSheet,stepEgg];
  else flow=[...(d>1?[stepReview]:[]),stepMission,stepSong,stepAbc,stepRecord,stepFeed,stepAir,stepTrace,stepWrite,stepFind,
    ...(D.words.length?[stepBlend]:[]),...(D.story?[stepStory]:[]),stepBack,stepPrize,stepHunt,stepSheet,stepEgg];
  goStep(0)}

/* ---------- warm-up: earlier sounds and words, the missed ones first ---------- */
function stepReview(next){const log=load(),missed=new Set(Object.values(log.days).flatMap(x=>Object.values(x.steps||{}).flatMap(s=>s.words||[])));
  const pick=(list,n)=>shuffle(list).sort((a,b)=>missed.has(b)-missed.has(a)).slice(0,n);
  const letters=pick(LET(day-1),3).map(x=>['l',x]);
  const words=pick([...new Set(Object.entries(DAYS).filter(([k])=>+k<day).flatMap(([,x])=>x.words||[]))].filter(w=>PICS.includes(w)),2).map(w=>['w',w]);
  each([...letters,...words],([kind,x],done,end)=>kind==='l'?pickLetter(x,done,end,'过桥',x===letters[0][1]?'z_review':null):pickPic(x,done,end,'过桥'),next)}

function pickLetter(l,done,skip,label,intro,pool){const choices=shuffle([l,...shuffle((pool||LET(Math.max(day,3))).filter(x=>x!==l&&x!==TWIN[l]&&TWIN[x]!==l)).slice(0,2)]);let locked=false;
  screen(skip,soundBtn('sound_'+l),$('div',{className:'row'},...choices.map(c=>{const b=$('button',{className:'tile wide',textContent:c});
    b.onclick=async()=>{if(locked)return;if(c===l){locked=true;b.classList.add('ok');ding(1);mark(label,true);await wait(600);if(b.isConnected)done()}
      else{mark(label,false,l);ding(0);shake(b);say('sound_'+l)}};return b})));
  say(...(intro?[intro]:[]),'sound_'+l)}

/* reading: the word is shown silently, she picks its picture */
function pickPic(w,done,skip,label){const choices=shuffle([w,...shuffle(picsNow().filter(x=>x!==w&&!alike(w,x))).slice(0,2)]);let locked=false;
  screen(skip,$('div',{className:'big word',textContent:w}),$('div',{className:'row'},...choices.map(c=>{const b=$('button',{className:'balloon pick'},img(c,''));
    b.onclick=async()=>{if(locked)return;if(c===w){locked=true;ding(1);confetti(20);mark(label,true);await say('e_'+w);if(b.isConnected)done()}
      else{mark(label,false,w);ding(0);shake(b)}};return b})));say('z_read')}

function stepMission(next){screen(next,img(D.hero),$('button',{className:'btn',textContent:'▶️',onclick:next}));say(D.say?D.say.mission:'z_m_'+D.l)}

function stepVideo(next,id,intro,end){const v=$('video',{playsInline:true,preload:'auto'});v.setAttribute('playsinline','');
  const play=$('button',{className:'btn',textContent:'⏳',disabled:true});const go=nextBtn(()=>{v.pause();next()});screen(next,v,play,go);
  let url;media(id).then(u=>{url=u;v.src=u;play.textContent='▶️';play.disabled=false})
    .catch(()=>{play.textContent='🔁';play.disabled=false;play.onclick=()=>stepVideo(next,id,intro,end)});
  play.onclick=()=>{if(!url)return;hush();v.play();play.hidden=true};
  v.onclick=()=>v.paused?v.play():v.pause();
  v.onended=async()=>{URL.revokeObjectURL(url);if(end)await end(v);if(go.isConnected)go.hidden=false};
  if(intro)say(intro)}
const stepFamVideo=next=>stepVideo(next,D.video,'z_wf',async v=>{if(!v.isConnected)return;v.hidden=true;const w=$('div',{className:'row'},...D.words.map(x=>$('button',{className:'tile wide',textContent:x,onclick:()=>say('e_'+x)})));v.before(w);await say('z_wfread');for(const x of D.words){await say('e_'+x);await wait(300)}});
const stepFamRead=next=>each(D.words.filter(w=>PICS.includes(w)),(w,done,end)=>pickPic(w,done,end,'看词选图'),next);
const Ll=()=>D.l?D.l.toUpperCase()+D.l:'-'+D.fam;
const stepSong=next=>stepVideo(next,D.song,day===1?'z_sing':'z_sing2');
const stepAbc=next=>stepVideo(next,D.abc,D.say?D.say.abc:'z_abc2',async v=>{if(!v.isConnected)return;v.hidden=true;v.before($('div',{className:'big',textContent:Ll()}));await say('z_turn','e_turn','sound_'+D.l);await wait(2500)});
const stepStory=next=>stepVideo(next,D.story,'z_story');

function stepRecord(next){const items=[D.l,...D.yes.slice(0,2)],best=items.map(()=>0),mine=[];let i=0,busy=false;
  const show=()=>{const w=items[i],model=w===D.l?'sound_'+D.l:'e_'+w;
    const stars=$('div',{className:'stars'});const draw=()=>stars.textContent='★'.repeat(best[i])+'☆'.repeat(3-best[i]);draw();
    const back=$('button',{className:'round',textContent:'▶️',hidden:!mine[i],onclick:()=>!busy&&say(mine[i])});
    const go=nextBtn(()=>{i++;i<items.length?show():next()});go.hidden=!best[i];
    const m=micBtn(async r=>{mine[i]=r.url;back.hidden=false;
      if(r.stars){best[i]=Math.max(best[i],r.stars);mark('跟读录音',true);draw();ding(1);go.hidden=false;await say(r.url,model)}
      else{mark('跟读录音',false,w);ding(0);await say('z_quiet')}
      (run.stars=run.stars||[])[i]=best[i]},v=>busy=v,stars,()=>{go.hidden=false});
    const st=screen(next,w===D.l?$('div',{className:'big',textContent:D.l}):img(w),
      $('button',{className:'round',textContent:'🔊',onclick:()=>!busy&&say(model)}),m,stars,$('div',{className:'row'},back,go));
    let x0=null;st.onpointerdown=e=>x0=e.clientX;st.onpointerup=e=>{if(busy||x0===null)return;const d=e.clientX-x0;x0=null;
      if(d<-80&&best[i]&&i<items.length-1){i++;show()}else if(d>80&&i>0){i--;show()}};
    say(...(i?[model]:['z_teach','z_rec',model]))};show()}
function micBtn(onResult,setBusy,msg,onFail){let busy=false;const m=$('button',{className:'mic',textContent:'🎤'});
  m.onclick=async()=>{if(busy)return;busy=true;setBusy(true);hush();msg.textContent='';let r=null;
    try{await Promise.race([mic(),new Promise((_,no)=>setTimeout(()=>no(new Error('话筒 8 秒没有回应')),8000))]);m.classList.add('live');r=await record(2500)}
    catch(e){release();msg.textContent='话筒没打开，请再点一次话筒';msg.style.fontSize='20px';if(onFail)onFail(e)}
    m.classList.remove('live');
    if(r&&m.isConnected){try{await onResult(r)}catch(e){}}
    busy=false;setBusy(false)};return m}

function stepFeed(next){const list=shuffle([...D.yes,...shuffle(OTHERS.filter(w=>!w.includes(D.l)&&w[0]!==TWIN[D.l]&&!D.yes.includes(w))).slice(0,4)]);let left=D.yes.length;
  const fox=img('fox');const go=nextBtn(next);
  screen(next,fox,$('div',{className:'row'},...list.map(w=>{const b=$('button',{className:'balloon'},img(w,''));b.style.width='min(21vw,17vh,150px)';
    b.onclick=()=>{if(D.yes.includes(w)){if(b.disabled)return;b.disabled=true;b.style.visibility='hidden';mark('喂皮皮',true);ding(1);say('e_'+w);
        fox.animate([{transform:'scale(1)'},{transform:'scale(1.3)'},{transform:'scale(1)'}],400);if(!--left){confetti();go.hidden=false}}
      else{mark('喂皮皮',false,w);ding(0);shake(b);say('e_'+w,'z_try')}};return b})),go);
  say('z_feed','sound_'+D.l)}

/* ---------- letter shapes: a list of pen strokes on a 600x600 board ---------- */
const arc=(cx,cy,rx,ry,a,b,n=16)=>Array.from({length:n+1},(_,i)=>{const t=(a+(b-a)*i/n)*Math.PI/180;return[cx+rx*Math.cos(t),cy+ry*Math.sin(t)]});
const LETTER={
 s:[[[388,285],[352,255],[298,245],[240,257],[218,296],[240,334],[300,357],[362,382],[384,424],[358,464],[300,478],[240,468],[208,438]]],
 S:[[[430,150],[385,108],[300,90],[215,108],[175,170],[205,240],[300,285],[395,330],[428,400],[388,470],[300,500],[212,482],[168,435]]],
 a:[arc(292,380,88,100,-35,-325,24),[[378,282],[378,478]]], A:[[[300,100],[165,490]],[[300,100],[435,490]],[[220,345],[380,345]]],
 t:[[[295,150],[295,430],[305,465],[335,478],[370,462]],[[228,282],[375,282]]], T:[[[165,110],[435,110]],[[300,110],[300,490]]],
 p:[[[232,280],[232,570]],[[232,325],...arc(318,378,88,98,-145,145,22),[232,432]]], P:[[[215,100],[215,490]],[[215,100],...arc(300,200,110,100,-90,90,14),[215,300]]],
 i:[[[300,282],[300,478]],[[300,200],[300,206]]], I:[[[200,110],[400,110]],[[300,110],[300,490]],[[200,490],[400,490]]],
 n:[[[232,280],[232,478]],[[232,345],...arc(300,345,68,65,-180,0,12),[368,478]]], N:[[[185,490],[185,110]],[[185,110],[415,490]],[[415,490],[415,110]]]};
Object.assign(LETTER,{
 c:[arc(310,385,95,100,-40,-320,24)], C:[arc(315,300,150,190,-40,-320,28)],
 k:[[[232,130],[232,490]],[[355,285],[235,410]],[[285,380],[372,490]]], K:[[[205,110],[205,490]],[[400,110],[205,320]],[[270,265],[410,490]]],
 e:[[[225,385],...arc(300,385,75,100,0,-320,26)]], E:[[[210,110],[210,490]],[[210,110],[400,110]],[[210,300],[375,300]],[[210,490],[400,490]]],
 h:[[[225,130],[225,490]],[[225,345],...arc(295,345,70,65,-180,0,12),[365,490]]], H:[[[190,110],[190,490]],[[410,110],[410,490]],[[190,300],[410,300]]],
 r:[[[240,280],[240,490]],[[240,365],[252,320],[288,290],[338,285]]], R:[[[205,110],[205,490]],[[205,110],...arc(295,205,100,95,-90,90,14),[205,300]],[[290,300],[400,490]]],
 m:[[[190,280],[190,490]],[[190,345],...arc(250,345,60,60,-180,0,10),[310,490]],[[310,345],...arc(370,345,60,60,-180,0,10),[430,490]]], M:[[[165,490],[165,110]],[[165,110],[300,350]],[[300,350],[435,110]],[[435,110],[435,490]]],
 d:[arc(292,385,88,100,-35,-325,24),[[380,130],[380,485]]], D:[[[200,110],[200,490]],[[200,110],...arc(270,300,150,190,-90,90,18),[200,490]]],
 g:[arc(292,380,88,100,-35,-325,24),[[378,282],[378,500],[360,548],[310,570],[255,552]]], G:[arc(315,300,150,190,-40,-320,28),[[335,320],[430,320],[430,430]]],
 o:[arc(300,385,85,100,-90,270,32)], O:[arc(300,300,150,190,-90,270,36)],
 u:[[[225,282],[225,420],...arc(295,420,70,70,180,0,12)],[[365,282],[365,490]]], U:[[[185,110],[185,370],...arc(300,370,115,120,180,0,16),[415,110]]],
 l:[[[300,130],[300,490]]], L:[[[210,110],[210,490],[400,490]]],
 f:[[[370,160],[340,135],[300,135],[275,165],[275,490]],[[220,282],[360,282]]], F:[[[210,110],[210,490]],[[210,110],[400,110]],[[210,290],[370,290]]],
 b:[[[232,130],[232,490]],[[232,325],...arc(318,385,88,100,-145,145,22),[232,440]]],
 B:[[[200,110],[200,490]],[[200,110],[290,110],...arc(290,200,100,90,-90,90,14),[200,290]],[[200,290],[300,290],...arc(300,390,110,100,-90,90,14),[200,490]]],
 j:[[[330,282],[330,500],[310,548],[265,568],[225,555]],[[330,200],[330,206]]], J:[[[350,110],[350,420],[330,470],[285,490],[240,475],[215,445]]],
 z:[[[225,285],[375,285],[225,490],[375,490]]], Z:[[[190,110],[410,110],[190,490],[410,490]]],
 w:[[[165,285],[225,490],[290,330],[355,490],[415,285]]], W:[[[130,110],[210,490],[300,200],[390,490],[470,110]]],
 v:[[[205,285],[300,490],[395,285]]], V:[[[170,110],[300,490],[430,110]]],
 y:[[[215,285],[300,470]],[[385,285],[300,470],[262,550],[215,570]]], Y:[[[170,110],[300,300]],[[430,110],[300,300],[300,490]]],
 x:[[[225,285],[375,490]],[[375,285],[225,490]]], X:[[[190,110],[410,490]],[[410,110],[190,490]]],
 q:[arc(292,380,88,100,-35,-325,24),[[378,282],[378,570]]], Q:[arc(300,300,150,190,-90,270,36),[[330,400],[430,500]]]});
/* smooth the two S shapes so they look handwritten */
for(const k of ['s','S']){const p=LETTER[k][0],o=[];for(let i=0;i<p.length-1;i++){const a=p[i-1]||p[i],b=p[i],c=p[i+1],d=p[i+2]||c;
  for(let t=0;t<1;t+=.25)o.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)))}
  o.push(p[p.length-1]);LETTER[k]=[o]}
const board=()=>{const c=$('canvas',{width:600,height:600}),g=c.getContext('2d');g.lineCap=g.lineJoin='round';return[c,g]};
const line=(g,pts,color,width)=>{g.strokeStyle=color;g.lineWidth=width;g.beginPath();pts.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.stroke()};
const boardPos=(c,e)=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*600/r.width,(e.clientY-r.top)*600/r.height]};
const densify=(k,step=6)=>{const o=[k[0]];for(let i=1;i<k.length;i++){const n=Math.ceil(Math.hypot(k[i][0]-k[i-1][0],k[i][1]-k[i-1][1])/step)||1;
  for(let t=1;t<=n;t++)o.push([0,1].map(j=>k[i-1][j]+(k[i][j]-k[i-1][j])*t/n))}return o};

/* big arm movement: the red line draws the letter, she copies it in the air */
function stepAir(next){const strokes=LETTER[D.l.toUpperCase()].map(k=>densify(k,18)),[c,g]=board(),go=nextBtn(next);screen(next,c,go);
  let s=0,i=1,laps=0;say(D.say?D.say.air:'z_air2');
  const bg=()=>{g.clearRect(0,0,600,600);strokes.forEach(k=>line(g,k,'#e6ecf5',70))};
  const tick=()=>{if(!c.isConnected)return;if(s===0&&i===1)bg();line(g,[strokes[s][i-1],strokes[s][i]],'#ff6b6b',36);
    if(++i>=strokes[s].length){i=1;if(++s===strokes.length){s=0;if(++laps>=2)go.hidden=false;if(laps<3)setTimeout(tick,900);return}}setTimeout(tick,80)};
  bg();setTimeout(tick,2500)}

/* trace capital then small letter; dots must be passed in order, so scribbling does not count */
function stepTrace(next){each([D.l.toUpperCase(),D.l],(ch,done)=>{const strokes=LETTER[ch],dense=strokes.map(k=>densify(k,8)),all=dense.flat(),[c,g]=board();
  let s=0,n=0,off=0,total=0,last=null,finished=false;const go=nextBtn(done);
  const base=()=>{g.clearRect(0,0,600,600);strokes.forEach(k=>line(g,k,'#e6ecf5',70));g.setLineDash([4,22]);strokes.forEach(k=>line(g,k,'#8795ad',7));g.setLineDash([]);dot()};
  const dot=()=>{g.fillStyle='#2ecc71';g.beginPath();g.arc(...strokes[s][0],20,0,7);g.fill()};
  const reset=()=>{s=n=off=total=0;finished=false;base()};
  const feed=p=>{if(finished)return;total++;if(!all.some(d=>Math.hypot(d[0]-p[0],d[1]-p[1])<55))off++;
    while(n<dense[s].length&&Math.hypot(dense[s][n][0]-p[0],dense[s][n][1]-p[1])<45)n++;
    if(n>=dense[s].length*.95){n=0;if(++s<dense.length){dot();return}finished=true;s=0;
      if(off/total<.35){mark('描红',true);ding(1);confetti(30);go.hidden=false;say('z_good')}else{mark('描红',false,ch);ding(0);say('z_try');setTimeout(reset,600)}}};
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);last=boardPos(c,e);feed(last)};
  c.onpointermove=e=>{if(!last||finished)return;const p=boardPos(c,e),m=Math.ceil(Math.hypot(p[0]-last[0],p[1]-last[1])/15)||1,from=last;line(g,[from,p],'#ff6b6b',30);last=p;
    for(let i=1;i<=m;i++)feed([from[0]+(p[0]-from[0])*i/m,from[1]+(p[1]-from[1])*i/m])};
  c.onpointerup=c.onpointercancel=()=>last=null;
  screen(next,c,$('div',{className:'row'},$('button',{className:'round',textContent:'↺',onclick:()=>{reset();go.hidden=true}}),go));base();
  say(...(ch===D.l?[]:['z_trace']),'sound_'+D.l)},next)}

/* ---------- writing from memory: the shape is compared with the letter ---------- */
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function sOk(strokes,tpl){
  const even=(ks,n=48)=>{const seg=[];for(const k of ks)for(let i=1;i<k.length;i++)if(dist(k[i-1],k[i]))seg.push([k[i-1],k[i]]);
    const total=seg.reduce((t,[a,b])=>t+dist(a,b),0);if(total<150)return null;const out=[];let i=0,r=0;
    for(let m=0;m<n;m++){const x=total*m/(n-1);while(i<seg.length-1&&r+dist(...seg[i])<x)r+=dist(...seg[i++]);
      const[a,b]=seg[i],t=Math.min(1,(x-r)/dist(a,b));out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}return out};
  const u=even(strokes),v=even([tpl]);if(!u)return false;
  const box=p=>{const x=p.map(q=>q[0]),y=p.map(q=>q[1]),a=Math.min(...x),b=Math.min(...y);return[a,b,Math.max(...x)-a,Math.max(...y)-b]};
  const[,,w,h]=box(u);if(h<90||w/h<.35||w/h>1.4)return false;
  const norm=p=>{const[x,y,W,H]=box(p);return p.map(q=>[(q[0]-x)/W,(q[1]-y)/H])};
  const a=norm(u),b=norm(v);
  return[a,[...a].reverse()].some(p=>{const d=p.map((q,i)=>dist(q,b[i]));return d.reduce((x,y)=>x+y)/d.length<.17&&Math.max(...d)<.4})}
/* other letters: every stroke of the letter must be there, and little else (any stroke order) */
function letterOk(strokes,ch){if(!strokes.length)return false;if(ch==='s')return sOk(strokes,LETTER.s[0]);
  const u=strokes.map(k=>densify(k)).flat(),tk=LETTER[ch].map(k=>densify(k));
  const fit=p=>{const x=p.map(q=>q[0]),y=p.map(q=>q[1]),a=Math.min(...x),b=Math.max(...x),c=Math.min(...y),d=Math.max(...y),m=Math.max(b-a,d-c)||1;
    return{size:m,f:q=>[(q[0]-(a+b)/2)/m,(q[1]-(c+d)/2)/m]}};
  const U=fit(u),T=fit(tk.flat());if(U.size<90)return false;const un=u.map(U.f),tn=tk.map(k=>k.map(T.f)),ta=tn.flat();
  const near=(p,set)=>set.some(q=>dist(p,q)<.12);
  return tn.every(k=>k.filter(p=>near(p,un)).length>=k.length*.7)&&ta.filter(p=>near(p,un)).length>=ta.length*.85&&un.filter(p=>near(p,ta)).length>=un.length*.85}
/* after many tries she goes over the shadow instead: most of the letter must be covered */
const covered=(strokes,ch)=>{const u=strokes.map(k=>densify(k)).flat(),t=LETTER[ch].map(k=>densify(k)).flat();return t.filter(p=>u.some(q=>dist(p,q)<55)).length>=t.length*.8};

/* one letter written from memory. o.test: two tries, no hints, never blocks */
function writeLetter(ch,o){const[c,g]=board();let strokes=[],cur=null,fails=0,passed=false;
  const base=()=>{g.clearRect(0,0,600,600);for(const[y,d]of[[130,[]],[280,[14,14]],[490,[]]]){g.setLineDash(d);line(g,[[30,y],[570,y]],'#8795ad',4)}g.setLineDash([]);
    if(!o.test&&fails>=2)LETTER[ch].forEach(k=>line(g,k,'#dde4f0',34))};
  c.onpointerdown=e=>{if(passed)return;c.setPointerCapture(e.pointerId);cur=[boardPos(c,e)];strokes.push(cur);line(g,[cur[0],cur[0]],'#2b3a55',18)};
  c.onpointermove=e=>{if(!cur)return;const p=boardPos(c,e);line(g,[cur[cur.length-1],p],'#2b3a55',18);cur.push(p)};
  c.onpointerup=c.onpointercancel=()=>cur=null;
  const redo=$('button',{className:'round',textContent:'↺',onclick:()=>{if(passed)return;strokes=[];base()}});
  const ok=$('button',{className:'btn',textContent:'✅',onclick:async()=>{if(passed||!strokes.length)return;
    const good=!o.test&&fails>=4?covered(strokes,ch):letterOk(strokes,ch);
    if(o.test){if(good||++fails>=2){passed=true;o.result(good);await wait(300);if(c.isConnected)o.done()}else{strokes=[];base();say(o.sound)}return}
    if(good){passed=true;o.result(fails<2);ding(1);confetti(30);ok.hidden=true;await wait(900);if(c.isConnected)o.done()}
    else{o.result(false);ding(0);fails++;strokes=[];base();say(fails===2?'z_hint':'z_try',o.sound)}}});
  screen(o.skip,soundBtn(o.sound),...(o.boxes?[o.boxes]:[]),c,$('div',{className:'row'},redo,ok));base();if(o.intro)say(o.intro,o.sound);else say(o.sound)}
function stepWrite(next){writeLetter(D.l,{sound:'sound_'+D.l,intro:'z_write',skip:next,done:next,result:ok=>mark('默写',ok,D.l)})}

function stepFind(next){const U=D.l.toUpperCase(),pool=LET(Math.max(day,7)),others=shuffle(pool.concat(pool.map(x=>x.toUpperCase())).filter(x=>x.toLowerCase()!==D.l)).slice(0,10);
  const cells=shuffle([U,U,U,D.l,D.l,D.l,...others]);let left=6;const go=nextBtn(next);
  screen(next,$('div',{className:'big',textContent:Ll(),style:'font-size:9vh'}),$('div',{className:'grid'},...cells.map(c=>{const b=$('button',{className:'tile',textContent:c});
    b.onclick=()=>{if(b.classList.contains('ok'))return;if(c.toLowerCase()===D.l){b.classList.add('ok');ding(1);mark('找字母',true);say('sound_'+D.l);if(!--left){confetti();go.hidden=false;say('z_good')}}
      else{mark('找字母',false,c);ding(0);shake(b)}};return b})),go);
  say('z_find')}

/* ---------- blending: hear it join, say it, read it, spell it, write it ---------- */
function stepBlend(next){const jobs=D.words.flatMap(w=>[['hear',w],...(PICS.includes(w)?[['read',w]]:[]),['spell',w]]);
  jobs.push(['write',D.words[D.words.length-1]]);
  each(jobs,([kind,w],done)=>kind==='hear'?blendWord(w,done,next):kind==='read'?pickPic(w,done,next,'看词选图'):kind==='spell'?spellWord(w,done,next,'拼词'):writeWord(w,done,next,'默写单词'),next)}
function blendWord(w,done,skip){const tiles=[...w].map(ch=>$('button',{className:'tile wide',textContent:ch,onclick:()=>say('one_'+ch)}));let busy=false,turn=0;
  const light=(i)=>tiles.forEach((t,k)=>t.classList.toggle('ok',i<0||k===i));
  const demo=async()=>{if(busy)return;const me=++turn;for(const gap of [600,80]){for(let i=0;i<w.length;i++){if(me!==turn||!tiles[0].isConnected)return;light(i);await say('one_'+w[i]);await wait(gap)}}
    if(me!==turn||!tiles[0].isConnected)return;light(-1);await say('e_'+w)};
  const go=nextBtn(done),stars=$('div',{className:'stars'});
  const m=micBtn(async r=>{if(r.stars){stars.textContent='★'.repeat(r.stars)+'☆'.repeat(3-r.stars);mark('拼读',true);ding(1);go.hidden=false;await say(r.url,'e_'+w)}else{mark('拼读',false,w);ding(0);await say('z_quiet')}},v=>{busy=v;if(v)turn++},stars);
  screen(skip,$('div',{className:'row'},...tiles),$('button',{className:'round',textContent:'🔊',onclick:demo}),m,stars,go);
  say('z_blend').then(()=>{if(tiles[0].isConnected&&!busy&&turn===0)demo().then(()=>{if(tiles[0].isConnected&&!busy)say('z_blendsay')})})}
function spellWord(w,done,skip,label,o={}){const extra=shuffle(LET(Math.max(day,3)).filter(x=>!w.includes(x)&&!w.includes(TWIN[x]))).slice(0,2),slots=[...w].map(()=>$('div',{className:'slot'}));let n=0,wrong=0;
  const tiles=shuffle([...w,...extra]).map(ch=>{const b=$('button',{className:'tile wide',textContent:ch});
    b.onclick=async()=>{if(b.disabled||n>=w.length)return;const good=ch===w[n];
      if(!good&&!o.test){mark(label,false,w);ding(0);shake(b);say('e_'+w);return}
      if(!good)wrong++;slots[n++].textContent=ch;b.disabled=true;b.style.opacity=.25;
      if(n===w.length){if(o.test)o.result(!wrong);else{mark(label,true);ding(1);confetti(25);await say('e_'+w)}await wait(400);if(b.isConnected)done()}};return b});
  screen(skip,soundBtn('e_'+w),$('div',{className:'row'},...slots),$('div',{className:'row'},...tiles));say(...(o.intro===null?[]:[o.intro||'z_spell']),'e_'+w)}
function writeWord(w,done,skip,label){let i=0;const slots=[...w].map(()=>$('div',{className:'slot small'}));
  const one=()=>{slots.forEach((s,k)=>s.classList.toggle('cur',k===i));
    writeLetter(w[i],{sound:'e_'+w,intro:i?null:'z_writeword',boxes:$('div',{className:'row'},...slots),skip,result:ok=>mark(label,ok,w),
      done:()=>{slots[i].textContent=w[i];i++;i<w.length?one():done()}})};one()}

/* ---------- reward ---------- */
/* score email: FormSubmit (free form-to-email); sent when a lesson is finished, or on opening the app after 21:02 if today's report is still unsent */
const MAIL='https://formsubmit.co/ajax/rootslab@muse.ai';
function reportText(){const log=load(),t=dayNow();let td=t;const ent=Object.entries(log.days).filter(([,v])=>v.at&&new Date(v.at).toDateString()===new Date().toDateString()).sort((p,q)=>new Date(q[1].at)-new Date(p[1].at));if(ent.length)td=+ent[0][0];const x=log.days[td];const name=d=>CHECKS[d]?`第${d}天（阶段检测）`:`第${d}天`;
  const lines=[`日期：${new Date().toLocaleDateString()}　今天应学：${name(t)}　本次查看：${name(td)}`];
  if(!x||!x.at)lines.push('今天还没有学习。');
  else if(x.test){lines.push('阶段检测结果：');for(const[k,p]of Object.entries(x.test))lines.push(`${k}：${p.ok}/${p.n}　错：${p.wrong.join(' ')||'无'}`)}
  else{lines.push(`已学完。星星：${(x.steps.stars||[]).join('/')||'-'}`);for(const[k,p]of Object.entries(x.steps).filter(([k])=>k!=='stars'))lines.push(`${k}：${p.ok}对 ${p.bad}错${p.words&&p.words.length?'　错的：'+p.words.join(' '):''}`)}
  const missed=[];for(let d=1;d<t;d++)if(!log.days[d]||!log.days[d].at)missed.push(d);
  if(missed.length)lines.push('还没学的天：'+missed.join('、'));
  return lines.join('\n')}
async function sendReport(force){try{if(testMode)return;const k=new Date().toDateString(),sent=JSON.parse(localStorage.getItem('pip.sent')||'{}');
  const x=load().days[dayNow()],done=x&&x.at;if(!force&&sent.k===k&&sent.done===!!done)return;
  const r=await fetch(MAIL,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({_subject:'Pip小狐狸 成绩 '+new Date().toLocaleDateString(),_captcha:'false',message:reportText()})});
  if(r.ok)localStorage.setItem('pip.sent',JSON.stringify({k,done:!!done}))}catch(e){}}
const lateCheck=()=>{const n=new Date();if(n.getHours()*60+n.getMinutes()>=21*60+2)sendReport()};
function stepBack(next){const log=load();log.days[day]={at:log.days[day]?.at||new Date().toISOString(),steps:run,prize:log.days[day]?.prize,sheet:log.days[day]?.sheet};save(log);setTimeout(()=>sendReport(true),500);
  const h=img(D.hero);h.style.animation='bob .8s infinite';screen(next,h,$('button',{className:'btn',textContent:'➡️',onclick:next}));confetti(80);say(D.say?D.say.back:'z_back2',...(D.l?['sound_'+D.l]:[]))}
const edit=fn=>{const log=load();if(log.days[day]){fn(log.days[day]);save(log)}};
const PRIZES=['palm','flower','house'];
function stepPrize(next){screen(next,img('island'),$('div',{className:'row'},...PRIZES.map(n=>$('button',{className:'balloon',onclick:()=>{edit(x=>x.prize=n);ding(1);confetti(30);next()}},img(n,'')))));say('z_pick')}
function stepHunt(next){screen(next,img('glass'),$('button',{className:'btn',textContent:'找到啦 ✅',onclick:next}));say('z_hunt','sound_'+D.l)}
/* printed page; from day 3 the app also reads the dictation words for it */
function stepSheet(next){const words=DICT[day]||[];let i=-1;
  const done=()=>{edit(x=>x.sheet=true);next()};
  const show=()=>{if(i<0){screen(next,img('memo'),$('div',{className:'big',textContent:Ll(),style:'font-size:14vh'}),$('button',{className:'btn',textContent:'写完啦 ✅',onclick:()=>{if(words.length){i=0;show()}else done()}}));say('z_sheet')}
    else{screen(next,img('memo'),$('div',{className:'big',textContent:String(i+1),style:'font-size:14vh'}),soundBtn('e_'+words[i]),$('button',{className:'btn',textContent:'➡️',onclick:()=>{++i<words.length?show():done()}}));say(...(i?[]:['z_dict']),'e_'+words[i])}};show()}
function stepEgg(next){const e=img('egg');screen(next,e);say('z_done');
  e.onclick=async()=>{e.onclick=null;e.src='img/chick.webp';confetti(120);ding(1);await say('z_good');setTimeout(()=>{if(e.isConnected)map()},1200)}}

/* ---------- check-up days (7, 15, 22, 30): scored, no hints ---------- */
let check;
function startCheck(d){check={parts:{},rec:[],d};day=d;
  const keys=Object.keys(CHECKS).map(Number).sort((a,b)=>a-b),prev=keys[keys.indexOf(d)-1]||0,pick=(l,n)=>shuffle(l).slice(0,n);
  const all=LET(d),fresh=Object.entries(DAYS).filter(([k,x])=>+k>prev&&+k<d&&x.l).map(([,x])=>x.l),old=all.filter(x=>!fresh.includes(x));
  const letters=shuffle([...fresh,...pick(old,fresh.length>=6?0:3)]);
  const sw=[...new Set(Object.entries(DAYS).filter(([k,x])=>+k>prev&&+k<d&&x.words).flatMap(([,x])=>x.words))];
  const oldw=[...new Set(Object.entries(DAYS).filter(([k,x])=>+k<=prev&&x.words).flatMap(([,x])=>x.words))].filter(w=>PICS.includes(w));
  const readW=d===7?['sat','tap','pat','pin','pit','nap']:[...pick(sw.filter(w=>PICS.includes(w)),5),...pick(oldw,1)];
  const spellW=d===7?['at','sat','pin','tap','nap']:pick(sw,5), sayW=d===7?['sat','pin','tap']:pick(sw,3);
  const score=(part,item)=>ok=>{const p=check.parts[part]=check.parts[part]||{ok:0,n:0,wrong:[]};p.n++;ok?p.ok++:p.wrong.push(item)};
  const intro=next=>{screen(next,img('fox'),$('button',{className:'btn',textContent:'▶️',onclick:next}));say('z_test')};
  const sounds=next=>each(letters,(l,done)=>{let first=true;const choices=shuffle([l,...shuffle(all.filter(x=>x!==l&&x!==TWIN[l]&&TWIN[x]!==l)).slice(0,3)]);
    screen(next,soundBtn('sound_'+l),$('div',{className:'row'},...choices.map(c=>$('button',{className:'tile wide',textContent:c,onclick:()=>{if(!first)return;first=false;score('听音认字母',l)(c===l);done()}}))));say(...(l&&check.parts['听音认字母']?[]:['z_t_letter']),'sound_'+l)},next);
  const read=next=>each(readW,(w,done)=>{let first=true;const choices=shuffle([w,...shuffle(picsNow().filter(x=>x!==w&&!alike(w,x)&&!(d===7&&w[0]==='s'&&x[0]==='s'))).slice(0,3)]);
    screen(next,$('div',{className:'big word',textContent:w}),$('div',{className:'row'},...choices.map(c=>$('button',{className:'balloon pick',onclick:()=>{if(!first)return;first=false;score('自己读词',w)(c===w);done()}},img(c,'')))));if(!check.parts['自己读词'])say('z_read')},next);
  const spell=next=>each(spellW,(w,done)=>spellWord(w,done,next,'',{test:true,result:score('听词拼写',w),intro:check.parts['听词拼写']?null:'z_t_spell'}),next);
  const write=next=>each(shuffle(d===7?letters:fresh.slice(0,7)),(l,done)=>writeLetter(l,{test:true,sound:'sound_'+l,intro:check.parts['默写字母']?null:'z_t_write',skip:next,done,result:score('默写字母',l)}),next);
  const aloud=next=>each(sayW,(w,done)=>{const go=nextBtn(done),msg=$('div',{className:'stars'});
    const m=micBtn(async r=>{if(!r.stars){await say('z_quiet');return}const data=await new Promise(async res=>{const f=new FileReader();f.onload=()=>res(f.result);f.readAsDataURL(await(await fetch(r.url)).blob())});
      check.rec=check.rec.filter(x=>x.w!==w).concat({w,data});msg.textContent='★';go.hidden=false},()=>{},msg);
    screen(next,$('div',{className:'big word',textContent:w}),m,msg,go);say('z_t_say')},next);
  const end=next=>{const log=load();log.days[d]={at:new Date().toISOString(),steps:{},test:check.parts,rec:check.rec};
    try{save(log)}catch{log.days[d].rec=[];save(log)};setTimeout(()=>sendReport(true),500)
    const e=img('egg');screen(next,e);confetti(120);say('z_testdone');e.onclick=()=>{e.src='img/chick.webp';ding(1);setTimeout(map,1500)}};
  flow=[intro,sounds,read,spell,write,aloud,end].filter((f,i)=>!(f===sounds&&!letters.length)&&!(f===read&&!readW.length)&&!(f===spell&&!spellW.length)&&!(f===aloud&&!sayW.length));goStep(0)}

/* ---------- parent corner ---------- */
function parent(){hush();A.textContent='';const log=load();
  const row=(...c)=>$('tr',{},...c.map(t=>$('td',{textContent:t})));
  const blocks=[];
  Object.keys(CHECKS).forEach((c,ci)=>{const t=log.days[c];
  if(t&&t.test){const p=t.test,rate=k=>p[k]?p[k].ok/p[k].n:0;
    const pass=rate('听音认字母')>=.8&&rate('自己读词')>=.8&&rate('听词拼写')>=.6;
    blocks.push($('b',{textContent:`第${ci+1}阶段检测（第${c}天） ${new Date(t.at).toLocaleDateString()}：${pass?'通过':'先巩固，再往后学'}`}),
      $('table',{},...Object.entries(p).map(([k,s])=>row(k,`${s.ok}/${s.n}`,s.wrong.join(' ')))),
      $('div',{className:'row'},...(t.rec||[]).map(r=>$('button',{className:'btn small',textContent:'▶️ '+r.w,onclick:()=>{hush();new Audio(r.data).play()}}))),
      $('div',{textContent:'请截图这一页发给 Claude',style:'font-size:16px'}))}});
  for(let d=1;d<=TOTAL;d++){const x=log.days[d];if(!x||CHECKS[d])continue;
    blocks.push($('b',{textContent:`第${d}天 ${new Date(x.at).toLocaleDateString()}　星星 ${(x.steps.stars||[]).join('/')}`}),
      $('table',{},...Object.entries(x.steps).filter(([k])=>k!=='stars').map(([k,s])=>row(k,Math.round(100*s.ok/(s.ok+s.bad))+'%',s.words.join(' ')))))}
  A.append($('div',{className:'stage scroll'},
    $('b',{textContent:'配套打印（每天一组）'}),$('table',{},...Object.entries(DAYS).map(([d,x])=>row(`第${d}天`,x.print,log.days[d]?.sheet?'✅':''))),
    ...(blocks.length?blocks:[$('div',{textContent:'还没有学习记录'})]),
    $('button',{className:'btn small',textContent:testMode?'退出测试模式':'进入测试模式',onclick:()=>{testMode=!testMode;localStorage.setItem('pip.test',testMode?'1':'0');parent()}}),
    $('button',{className:'btn small',textContent:testMode?'清除测试记录':'重置她的进度',onclick:e=>{if(e.target.dataset.sure){localStorage.removeItem(store());parent()}else{e.target.dataset.sure=1;e.target.textContent='再点一次确认'}}}),
    $('button',{className:'btn small',textContent:'返回',onclick:map})))}

function wechatScreen(){A.textContent='';
  A.append($('div',{className:'stage'},img('fox'),$('div',{className:'notice',textContent:'微信里录不了音。请点右上角「···」，选「在 Safari 中打开」。'}),
    $('button',{className:'btn small',textContent:'复制网址',onclick:e=>navigator.clipboard.writeText(location.href).then(()=>e.target.textContent='已复制，去 Safari 粘贴')})))}

(async()=>{if(/MicroMessenger/i.test(navigator.userAgent))return wechatScreen();const k=localStorage.getItem('pip.key');if(k){KEY=await importKey(b64(k));map();lateCheck()}else lockScreen()})();
