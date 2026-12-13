'use strict';
const A=document.getElementById('app');
const $=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c);return e};
const img=(n,c='pic')=>$('img',{src:`img/${n}.webp`,className:c,draggable:false});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const shuffle=a=>a.map(x=>[Math.random(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
const DAY1={letter:'s',song:'song-035',abc:'abc-s',story:'story-011-s',say:['s','sun','snake'],yes:['sun','sock','snake','star'],no:['dog','cat','fish','apple','car']};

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

/* ---------- screens ---------- */
const STEPS=7;
/* next = the following part of the lesson; only test mode shows a button to jump there */
function screen(step,next,...kids){hush();release();A.textContent='';
  const home=$('button',{className:'round',textContent:'🏠',onclick:map});
  const dots=$('div',{className:'dots'},...Array.from({length:STEPS},(_,i)=>$('i',{className:i<=step?'on':''})));
  A.append($('div',{className:'top'},home,dots,testMode&&next?$('button',{className:'round skip',textContent:'⏭️',onclick:()=>next()}):$('div',{className:'round',style:'visibility:hidden'})),$('div',{className:'stage'},...kids));return A.lastChild}
const nextBtn=fn=>$('button',{className:'btn',textContent:'➡️',hidden:true,onclick:fn});

function lockScreen(){A.textContent='';const i=$('input',{type:'password',inputMode:'numeric',placeholder:'家长密码'});const m=$('div',{style:'height:24px'});
  const b=$('button',{className:'btn',textContent:'打开',onclick:async()=>{try{await unlock(i.value);map()}catch{m.textContent='密码不对，或视频还没准备好'}}});
  A.append($('div',{className:'stage'},img('fox'),i,b,m))}

function map(){hush();release();A.textContent='';const log=load();
  const gear=$('button',{className:'round',textContent:'⚙️'});let t;
  gear.onpointerdown=()=>t=setTimeout(parent,2000);gear.onpointerup=gear.onpointerleave=()=>clearTimeout(t);
  const isles=Array.from({length:50},(_,i)=>{const d=i+1,open=d===1,ok=log.days[d];
    const im=img(open?'island':'lock','');im.style.filter=open?'':'grayscale(1)';if(open)im.style.filter=`hue-rotate(${i*40}deg)`;
    return $('button',{className:'isle '+(open?(ok?'':'cur'):'lock'),onclick:open?start:null},im,$('b',{textContent:ok?'⭐'+d:d}),...(ok&&ok.prize?[img(ok.prize,'prize')]:[]))});
  A.append($('div',{className:'top'},img('fox','round'),$('div',{textContent:testMode?'测试模式':'',style:'color:#c00'}),gear),
    $('div',{className:'stage'},$('div',{className:'map'},...isles)));}

function start(){run={};ctx();
  screen(0,stepSong,img('snake'),$('button',{className:'btn',textContent:'▶️',onclick:stepSong}));say('z_mission')}

function stepVideo(step,id,intro,after){const v=$('video',{playsInline:true,preload:'auto'});v.setAttribute('playsinline','');
  const play=$('button',{className:'btn',textContent:'⏳',disabled:true});let go;
  go=nextBtn(()=>{v.pause();after.next()});screen(step,after.next,v,play,go);
  let url;media(id).then(u=>{url=u;v.src=u;play.textContent='▶️';play.disabled=false})
    .catch(()=>{play.textContent='🔁';play.disabled=false;play.onclick=()=>stepVideo(step,id,intro,after)});
  play.onclick=()=>{if(!url)return;hush();v.play();play.hidden=true};
  v.onclick=()=>v.paused?v.play():v.pause();
  v.onended=async()=>{URL.revokeObjectURL(url);if(after.end)await after.end(v);if(go.isConnected)go.hidden=false};
  if(intro)say(intro)}
const stepSong=()=>stepVideo(0,DAY1.song,'z_sing',{next:stepAbc});
const stepAbc=()=>stepVideo(1,DAY1.abc,'z_abc',{next:stepRecord,end:async v=>{v.hidden=true;v.before($('div',{className:'big',textContent:'Ss'}));await say('z_turn','e_turn','sound_s');await wait(3000)}});

/* big arm movement: the red dot draws the letter, she copies it in the air */
function stepAir(){const pts=PATH.S,c=$('canvas',{width:600,height:600}),g=c.getContext('2d');g.lineCap=g.lineJoin='round';
  const go=nextBtn(stepTrace);screen(4,stepTrace,c,go);let i=0,laps=0;say('z_air');
  const tick=()=>{if(!c.isConnected)return;if(i===0){g.clearRect(0,0,600,600);g.strokeStyle='#e6ecf5';g.lineWidth=70;g.beginPath();pts.forEach((p,n)=>n?g.lineTo(...p):g.moveTo(...p));g.stroke()}
    else{g.strokeStyle='#ff6b6b';g.lineWidth=36;g.beginPath();g.moveTo(...pts[i-1]);g.lineTo(...pts[i]);g.stroke()}
    if(++i<pts.length)setTimeout(tick,90);else{i=0;if(++laps>=2)go.hidden=false;if(laps<3)setTimeout(tick,900)}};
  setTimeout(tick,2500)}

/* write from memory: nothing to copy; the shape is compared with the letter */
function shapeOk(strokes,tpl){
  const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  /* n points evenly spaced along the pen path (pen lifts add no length) */
  const even=(ks,n=48)=>{const seg=[];for(const k of ks)for(let i=1;i<k.length;i++)if(len(k[i-1],k[i]))seg.push([k[i-1],k[i]]);
    const total=seg.reduce((t,[a,b])=>t+len(a,b),0);if(total<150)return null;const out=[];let i=0,run=0;
    for(let m=0;m<n;m++){const at=total*m/(n-1);while(i<seg.length-1&&run+len(...seg[i])<at)run+=len(...seg[i++]);
      const[a,b]=seg[i],t=Math.min(1,(at-run)/len(a,b));out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}return out};
  const u=even(strokes),v=even([tpl]);if(!u)return false;
  const box=p=>{const x=p.map(q=>q[0]),y=p.map(q=>q[1]),a=Math.min(...x),b=Math.min(...y);return[a,b,Math.max(...x)-a,Math.max(...y)-b]};
  const[,,w,h]=box(u);if(h<90||w/h<.35||w/h>1.4)return false;
  const norm=p=>{const[x,y,W,H]=box(p);return p.map(q=>[(q[0]-x)/W,(q[1]-y)/H])};
  const a=norm(u),b=norm(v);
  return[a,[...a].reverse()].some(p=>{const d=p.map((q,i)=>len(q,b[i]));return d.reduce((x,y)=>x+y)/d.length<.17&&Math.max(...d)<.4})}
/* after many tries she goes over the shadow instead: most of the letter must be covered */
const covered=(strokes,tpl)=>{const u=strokes.flat();return tpl.filter(p=>u.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<55)).length>=tpl.length*.8};
function stepWrite(){const c=$('canvas',{width:600,height:600}),g=c.getContext('2d');let strokes=[],cur=null,fails=0,passed=false;
  const base=()=>{g.clearRect(0,0,600,600);g.strokeStyle='#8795ad';g.lineWidth=4;for(const[y,d]of[[130,[]],[280,[14,14]],[490,[]]]){g.setLineDash(d);g.beginPath();g.moveTo(30,y);g.lineTo(570,y);g.stroke()}g.setLineDash([]);
    if(fails>=2){g.strokeStyle='#dde4f0';g.lineWidth=34;g.lineCap=g.lineJoin='round';g.beginPath();PATH.s.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.stroke()}};
  const pos=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*600/r.width,(e.clientY-r.top)*600/r.height]};
  c.onpointerdown=e=>{if(passed)return;c.setPointerCapture(e.pointerId);cur=[pos(e)];strokes.push(cur)};
  c.onpointermove=e=>{if(!cur)return;const p=pos(e),q=cur[cur.length-1];g.strokeStyle='#2b3a55';g.lineWidth=18;g.lineCap='round';g.beginPath();g.moveTo(...q);g.lineTo(...p);g.stroke();cur.push(p)};
  c.onpointerup=c.onpointercancel=()=>cur=null;
  const go=nextBtn(stepFind);
  const redo=$('button',{className:'round',textContent:'↺',onclick:()=>{if(passed)return;strokes=[];base()}});
  const ok=$('button',{className:'btn',textContent:'✅',onclick:async()=>{if(passed||!strokes.length)return;
    if(fails>=4?covered(strokes,PATH.s):shapeOk(strokes,PATH.s)){passed=true;mark('默写',fails<2,'s');ding(1);confetti(40);go.hidden=false;ok.hidden=true;say('z_good')}
    else{mark('默写',false,'s');ding(0);fails++;strokes=[];base();say(fails===2?'z_hint':'z_try','sound_s')}}});
  screen(4,stepFind,$('button',{className:'round',textContent:'🔊',onclick:()=>say('sound_s')}),c,$('div',{className:'row'},redo,ok,go));base();say('z_write','sound_s')}

function stepFind(){const cells=shuffle(['S','S','S','s','s','s','a','t','p','i','n','A','T','P','I','N']);let left=6;
  const go=nextBtn(stepStory);
  screen(4,stepStory,$('div',{className:'big',textContent:'Ss',style:'font-size:9vh'}),$('div',{className:'grid'},...cells.map(c=>{const b=$('button',{className:'tile',textContent:c});
    b.onclick=()=>{if(b.classList.contains('ok'))return;if(c.toLowerCase()==='s'){b.classList.add('ok');ding(1);mark('找字母',true);say('sound_s');if(!--left){confetti();go.hidden=false;say('z_good')}}
      else{mark('找字母',false,c);ding(0);b.classList.remove('no');void b.offsetWidth;b.classList.add('no')}};return b})),go);
  say('z_find')}

/* microphone: open only while she is speaking. An open mic puts iPhone/iPad into call mode and the rest of the lesson goes silent */
let stream=null;
const audioMode=t=>{try{navigator.audioSession.type=t}catch{}};
function release(){if(stream){stream.getTracks().forEach(x=>x.stop());stream=null}audioMode('playback')}
async function mic(){const t=stream&&stream.getAudioTracks()[0];if(t&&t.readyState==='live'&&!t.muted)return stream;
  if(stream)stream.getTracks().forEach(x=>x.stop());
  audioMode('play-and-record');
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:true}});return stream}
const rms=a=>Math.sqrt(a.reduce((n,x)=>n+x*x,0)/a.length);
/* loudness of the finished recording itself: on iPhone/iPad the live analyser can read pure silence */
async function fileLevels(blob){try{const d=await ctx().decodeAudioData(await blob.arrayBuffer()),a=d.getChannelData(0),n=Math.round(d.sampleRate*.06),o=[];
  for(let i=0;i+n<=a.length;i+=n)o.push(rms(a.subarray(i,i+n)));return o}catch{return[]}}
/* number of 60ms slices with sound; the threshold is low so a soft "sss" counts */
function voicedCount(levels){if(!levels.length)return 0;const floor=[...levels].sort((a,b)=>a-b)[Math.floor(levels.length*.15)];
  return levels.filter(x=>x>Math.max(.004,Math.min(floor*2.5,.008))).length}
async function record(ms){const s=await mic(),c=ctx();const src=c.createMediaStreamSource(s),an=c.createAnalyser();an.fftSize=2048;src.connect(an);
  const buf=new Float32Array(an.fftSize),levels=[],chunks=[];const rec=new MediaRecorder(s);rec.ondataavailable=e=>chunks.push(e.data);
  const stopped=new Promise(r=>rec.onstop=r);rec.start();
  for(let t=0;t<ms;t+=60){await wait(60);an.getFloatTimeDomainData(buf);levels.push(rms(buf))}
  rec.stop();await stopped;src.disconnect();release();
  const blob=new Blob(chunks,{type:rec.mimeType}),file=await fileLevels(blob);
  const voiced=Math.max(voicedCount(levels),voicedCount(file));
  /* if neither way can measure anything, a real recording still earns one star so she is never stuck */
  const blind=!file.length&&!levels.some(x=>x>0);
  return{stars:blob.size<800?0:voiced>=14?3:voiced>=8?2:voiced>=3?1:blind?1:0,url:URL.createObjectURL(blob)}}

function stepRecord(){const items=DAY1.say,best=items.map(()=>0),mine=[];let i=0,busy=false;
  const show=()=>{const w=items[i],model=w==='s'?'sound_s':'e_'+w;
    const stars=$('div',{className:'stars'});const draw=()=>stars.textContent='★'.repeat(best[i])+'☆'.repeat(3-best[i]);draw();
    const back=$('button',{className:'round',textContent:'▶️',hidden:!mine[i],onclick:()=>!busy&&say(mine[i])});
    const go=nextBtn(()=>{i++;i<items.length?show():stepFeed()});go.hidden=!best[i];
    const m=$('button',{className:'mic',textContent:'🎤'});
    m.onclick=async()=>{if(busy)return;busy=true;hush();
      try{await mic();m.classList.add('live');const r=await record(2500);m.classList.remove('live');if(!m.isConnected)return;mine[i]=r.url;back.hidden=false;
        if(r.stars){best[i]=Math.max(best[i],r.stars);mark('跟读录音',true);draw();ding(1);go.hidden=false;await say(r.url)}
        else{mark('跟读录音',false,w);ding(0);await say('z_quiet')}
      }catch(e){release();m.classList.remove('live');stars.textContent='请让家长允许话筒';}
      busy=false;(run.stars=run.stars||[])[i]=best[i]};
    const st=screen(2,stepFeed,w==='s'?$('div',{className:'big',textContent:'s'}):img(w),
      $('button',{className:'round',textContent:'🔊',onclick:()=>!busy&&say(model)}),m,stars,$('div',{className:'row'},back,go));
    let x0=null;st.onpointerdown=e=>x0=e.clientX;st.onpointerup=e=>{if(busy||x0===null)return;const d=e.clientX-x0;x0=null;
      if(d<-80&&best[i]&&i<items.length-1){i++;show()}else if(d>80&&i>0){i--;show()}};
    say(...(i?[model]:['z_teach','z_rec',model]))};show()}

function stepFeed(){const list=shuffle([...DAY1.yes,...shuffle(DAY1.no).slice(0,4)]);let left=DAY1.yes.length;
  const fox=img('fox');const go=nextBtn(stepAir);
  screen(3,stepAir,fox,$('div',{className:'row'},...list.map(w=>{const b=$('button',{className:'balloon'},img(w,''));b.style.width='min(21vw,17vh,150px)';
    b.onclick=()=>{if(DAY1.yes.includes(w)){if(b.disabled)return;b.disabled=true;b.style.visibility='hidden';mark('喂皮皮',true);ding(1);say('e_'+w);
        fox.animate([{transform:'scale(1)'},{transform:'scale(1.3)'},{transform:'scale(1)'}],400);if(!--left){confetti();go.hidden=false}}
      else{mark('喂皮皮',false,w);ding(0);b.classList.remove('no');void b.offsetWidth;b.classList.add('no');say('e_'+w,'z_try')}};return b})),go);
  say('z_feed','sound_s')}

const PATH={S:[[430,150],[385,108],[300,90],[215,108],[175,170],[205,240],[300,285],[395,330],[428,400],[388,470],[300,500],[212,482],[168,435]],
  s:[[388,285],[352,255],[298,245],[240,257],[218,296],[240,334],[300,357],[362,382],[384,424],[358,464],[300,478],[240,468],[208,438]]};
/* smooth the letter outline so it looks handwritten, not angular */
for(const k in PATH){const p=PATH[k],o=[];for(let i=0;i<p.length-1;i++){const a=p[i-1]||p[i],b=p[i],c=p[i+1],d=p[i+2]||c;
  for(let t=0;t<1;t+=.25)o.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)))}
  o.push(p[p.length-1]);PATH[k]=o}
function stepTrace(){const which=['S','s'];let k=0;
  const show=()=>{const ch=which[k],pts=PATH[ch],c=$('canvas',{width:600,height:600}),g=c.getContext('2d');g.lineCap=g.lineJoin='round';
    const dense=[];for(let i=1;i<pts.length;i++)for(let t=0;t<1;t+=.2)dense.push([pts[i-1][0]+(pts[i][0]-pts[i-1][0])*t,pts[i-1][1]+(pts[i][1]-pts[i-1][1])*t]);
    const path=()=>{g.beginPath();pts.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p))};
    const base=()=>{g.clearRect(0,0,600,600);path();g.strokeStyle='#e6ecf5';g.lineWidth=70;g.stroke();path();g.setLineDash([4,22]);g.strokeStyle='#8795ad';g.lineWidth=7;g.stroke();g.setLineDash([]);
      g.fillStyle='#2ecc71';g.beginPath();g.arc(...pts[0],20,0,7);g.fill()};
    /* dots must be passed in order, so scribbling does not count */
    let at=0,off=0,all=0,last=null,finished=false;const go=nextBtn(()=>{++k<which.length?show():stepWrite()});
    const pos=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*600/r.width,(e.clientY-r.top)*600/r.height]};
    const feed=p=>{if(finished)return;all++;if(!dense.some(d=>Math.hypot(d[0]-p[0],d[1]-p[1])<55))off++;
      while(at<dense.length&&Math.hypot(dense[at][0]-p[0],dense[at][1]-p[1])<45)at++;
      if(at>=dense.length*.95){finished=true;if(off/all<.3){mark('描红',true);ding(1);confetti(30);go.hidden=false;say('z_good')}else again()}};
    const again=()=>{mark('描红',false,ch);ding(0);say('z_try');setTimeout(()=>{base();at=off=all=0;finished=false},600)};
    c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);last=pos(e);feed(last)};
    c.onpointermove=e=>{if(!last||finished)return;const p=pos(e),n=Math.ceil(Math.hypot(p[0]-last[0],p[1]-last[1])/15)||1,from=last;
      g.strokeStyle='#ff6b6b';g.lineWidth=30;g.beginPath();g.moveTo(...from);g.lineTo(...p);g.stroke();last=p;
      for(let i=1;i<=n;i++)feed([from[0]+(p[0]-from[0])*i/n,from[1]+(p[1]-from[1])*i/n])};
    c.onpointerup=c.onpointercancel=()=>last=null;
    const redo=$('button',{className:'round',textContent:'↺',onclick:()=>{base();at=off=all=0;finished=false;go.hidden=true}});
    screen(4,stepWrite,c,$('div',{className:'row'},redo,go));base();say(...(k?[]:['z_trace']),'sound_s')};show()}

const stepStory=()=>stepVideo(5,DAY1.story,'z_story',{next:finish});
const PRIZES=['palm','flower','house'];
function finish(){const log=load();log.days[1]={at:new Date().toISOString(),steps:run};save(log);
  const snake=img('snake');snake.style.animation='bob .8s infinite';
  screen(6,pick,snake,$('button',{className:'btn',textContent:'➡️',onclick:pick}));confetti(80);say('z_back','sound_s')}
function pick(){screen(6,hunt,img('island'),$('div',{className:'row'},...PRIZES.map(n=>{const b=$('button',{className:'balloon'},img(n,''));
    b.onclick=()=>{const log=load();log.days[1].prize=n;save(log);ding(1);confetti(30);hunt()};return b})));say('z_pick')}
function hunt(){screen(6,sheet,img('glass'),$('button',{className:'btn',textContent:'找到啦 ✅',onclick:sheet}));say('z_hunt')}
function sheet(){screen(6,egg,img('memo'),$('div',{className:'big',textContent:'Ss',style:'font-size:14vh'}),
    $('button',{className:'btn',textContent:'写完啦 ✅',onclick:()=>{const log=load();log.days[1].sheet=true;save(log);egg()}}));say('z_sheet')}
function egg(){const e=img('egg');screen(6,map,e);say('z_done');
  e.onclick=async()=>{e.onclick=null;e.src='img/chick.webp';confetti(120);ding(1);await say('z_good');setTimeout(map,1500)}}

function parent(){hush();A.textContent='';const log=load(),d=log.days[1];
  const rows=d?Object.entries(d.steps).filter(([k])=>k!=='stars').map(([k,s])=>$('tr',{},$('td',{textContent:k}),$('td',{textContent:Math.round(100*s.ok/(s.ok+s.bad))+'%'}),$('td',{textContent:s.words.join(' ')}))):[];
  A.append($('div',{className:'stage'},
    $('div',{textContent:d?`第1天完成 ${new Date(d.at).toLocaleString()}　星星 ${(d.steps.stars||[]).join('/')}`:'第1天还没完成'}),
    $('table',{},...rows),
    $('div',{textContent:'配套打印：Letter Ss（字母单第19页）'+(d&&d.sheet?'　✅已写':''),style:'font-size:20px'}),
    $('button',{className:'btn',textContent:testMode?'退出测试模式':'进入测试模式',onclick:()=>{testMode=!testMode;localStorage.setItem('pip.test',testMode?'1':'0');parent()}}),
    $('button',{className:'btn',textContent:testMode?'清除测试记录':'重置她的进度',onclick:e=>{if(e.target.dataset.sure){localStorage.removeItem(store());parent()}else{e.target.dataset.sure=1;e.target.textContent='再点一次确认'}}}),
    $('button',{className:'btn',textContent:'返回',onclick:map})))}

(async()=>{const k=localStorage.getItem('pip.key');if(k){KEY=await importKey(b64(k));map()}else lockScreen()})();
