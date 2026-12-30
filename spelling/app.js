(function(){
"use strict";
var $=function(id){return document.getElementById(id)};
function all(sel,root){return Array.prototype.slice.call((root||document).querySelectorAll(sel))}
function el(tag,cls,text,parent){
  var e=document.createElement(tag);
  if(cls)e.className=cls;
  if(text!=null)e.textContent=text;
  if(parent)parent.appendChild(e);
  return e;
}
window.SOUNDS={};
var LISTS=window.LISTS||[], FOCUS=window.FOCUS||{};
var li=0, view="", L=null;          // which list, which screen, and the list itself
var VIEWS=["home","study","listen","practice","test"];

// ---- things remembered on this device: last list, and where each child stopped ----
var saved={};
try{saved=JSON.parse(localStorage.getItem("spelling-progress"))||{}}catch(e){}
function keep(kind,data){
  if(data)saved[kind+L.n]=data;else delete saved[kind+L.n];
  try{localStorage.setItem("spelling-progress",JSON.stringify(saved))}catch(e){}
}
function kept(kind){
  var d=saved[kind+L.n];
  // Ignore anything that does not fit the list, in case a list changes later.
  if(!d||!d.order||!d.order.length||d.order.some(function(n){return !L.words[n]})||!(d.i>=0)||d.i>d.order.length)return null;
  return d;
}

// ==== SOUND ==================================================================
// One <audio> element for everything. iPhones only let an element play after a
// tap, and an <audio> element is still heard when the phone is set to silent.
var au=new Audio(), run=0;
au.preload="auto";
var asked={}, blobs={}, raw={};
// Each list's sounds are in one file, audio/list-07.js. Get it once, then every tap is instant.
function need(pack,cb){
  if(window.SOUNDS[pack]){cb(true);return}
  if(asked[pack]){asked[pack].push(cb);return}
  var q=asked[pack]=[cb],e=document.createElement("script");
  function end(){asked[pack]=null;var ok=!!window.SOUNDS[pack];q.forEach(function(f){f(ok)})}
  e.onload=end;e.onerror=function(){e.parentNode.removeChild(e);end()};
  e.src="audio/"+pack+".js";document.body.appendChild(e);
}
function needAll(packs,cb){
  var left=packs.length,ok=true;
  packs.forEach(function(p){need(p,function(good){ok=ok&&good;if(!--left)cb(ok)})});
}
function packOf(name){return name.split("/")[0]}
function listPack(){return "list-"+(L.n<10?"0":"")+L.n}
function bytes(name){
  var s=atob(window.SOUNDS[packOf(name)][name]),n=s.length,u=new Uint8Array(n);
  while(n--)u[n]=s.charCodeAt(n);
  return u;
}
function clip(name){
  if(!blobs[name])blobs[name]=URL.createObjectURL(new Blob([bytes(name)],{type:"audio/mpeg"}));
  return blobs[name];
}
// A tiny silent sound, played inside the tap, so an iPhone lets the page
// play the real sound a moment later if the list is still loading.
var QUIET="data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==";
function unlock(){au.src=QUIET;var p=au.play();if(p&&p.catch)p.catch(function(){})}
function trouble(on){$("msg").hidden=!on}
function hush(){run++;au.onended=au.onerror=null;au.pause();awake(false)}
function playUrl(url,rate,done,fail){
  var me=run,tries=0;
  au.onended=function(){if(me===run)done()};
  // Safari sometimes trips on a long sound the first time, then plays it. Try a few times before giving up.
  function bad(turn,e){
    if(me!==run||turn!==tries||(e&&e.name==="AbortError"))return;
    if(++tries>4||(e&&e.name==="NotAllowedError")){tries=99;fail();return}
    setTimeout(function(){if(me===run)load()},120*tries);
  }
  function load(){
    var turn=tries;
    au.onerror=function(){bad(turn)};
    au.src=url;
    au.preservesPitch=au.webkitPreservesPitch=au.mozPreservesPitch=true;
    au.defaultPlaybackRate=au.playbackRate=rate||1;
    var p=au.play();
    if(p&&p.catch)p.catch(function(e){bad(turn,e)});
  }
  load();
}
// Play sounds one after another. A step is {s:"list-07/next-word", on:function(){}, off:function(){}}
// or {quiet:seconds}. A new say() or hush() stops the one before.
function say(steps,done,rate){
  hush();trouble(false);
  var me=run,i=0,packs=[];
  steps.forEach(function(st){var p=st.s?packOf(st.s):"prompts";if(packs.indexOf(p)<0)packs.push(p)});
  function fail(){if(me===run){hush();trouble(true);if(done)done(false)}}
  function next(){
    if(me!==run)return;
    if(i>=steps.length){if(done)done(true);return}
    var st=steps[i++];
    if(st.on)st.on();
    playUrl(st.s?clip(st.s):quietUrl(st.quiet),rate,function(){
      if(st.off)st.off();
      setTimeout(next,i<steps.length&&!st.quiet?(st.gap||450):0);
    },fail);
  }
  if(packs.every(function(p){return window.SOUNDS[p]}))next();
  else{unlock();needAll(packs,function(ok){if(me!==run)return;if(ok)next();else fail()})}
}

// ---- joining clips into one long track, for Listen ----
// Every clip is the same kind of MP3, so its frames can go end to end. One long
// track keeps playing when the phone locks, which separate clips may not.
var FRAME=1152/44100;
function frames(name){
  if(raw[name])return raw[name];
  var u=bytes(name),p=0,out=[],first=true;
  if(u[0]===73&&u[1]===68&&u[2]===51)p=10+((u[6]&127)<<21|(u[7]&127)<<14|(u[8]&127)<<7|(u[9]&127));
  while(p+4<=u.length&&u[p]===255&&(u[p+1]&224)===224){
    var n=208+((u[p+2]>>1)&1),f=u.subarray(p,p+n);
    if(f.length<n)break;
    var tag=first&&(f[21]===88||f[21]===73);     // "Xing" or "Info": a label, not sound
    if(!tag)out.push(f);
    first=false;p+=n;
  }
  return raw[name]=out;
}
function quietFrames(sec){
  var q=frames("prompts/quiet").slice(2,51),out=[],n=Math.max(1,Math.round(sec/FRAME));
  for(var i=0;i<n;i++)out.push(q[i%q.length]);
  return out;
}
// Join the frames into one solid block first. Safari can fail on a sound made of thousands of pieces.
function joined(list){
  var size=0,at=0,u;
  list.forEach(function(f){size+=f.length});
  u=new Uint8Array(size);
  list.forEach(function(f){u.set(f,at);at+=f.length});
  return URL.createObjectURL(new Blob([u],{type:"audio/mpeg"}));
}
function quietUrl(sec){
  var k="quiet"+sec;
  if(!blobs[k])blobs[k]=joined(quietFrames(sec));
  return blobs[k];
}

// ---- keep the screen on during Listen and the paper test ----
var lock=null,wantLock=false;
function awake(on){
  wantLock=on;
  if(!on){if(lock){lock.release().catch(function(){});lock=null}return}
  if(!navigator.wakeLock||lock)return;
  navigator.wakeLock.request("screen").then(function(w){
    if(!wantLock){w.release().catch(function(){});return}
    lock=w;w.addEventListener("release",function(){if(lock===w)lock=null});
  }).catch(function(){});
}
document.addEventListener("visibilitychange",function(){if(!document.hidden&&wantLock)awake(true)});

// ==== THE FOUR-LINE PAPER ====================================================
// Width of each letter in Lexend Regular, in hundredths of the font size.
var ADV={a:63,b:63,c:54,d:63,e:59,f:39,g:65,h:60,i:28,j:26,k:57,l:25,m:92,n:60,o:62,p:63,q:63,r:40,s:48,t:38,u:60,v:57,w:80,x:56,y:58,z:48,"'":20,
  A:70,B:68,C:68,D:75,E:61,F:60,G:77,H:76,I:48,J:64,K:73,L:60,M:86,N:79,O:78,P:63,Q:78,R:70,S:62,T:58,U:74,V:72,W:100,X:68,Y:66,Z:66};
var PAD=12, TOP=84, H=112, SLOT=88;
function paper(box){
  box.classList.add("lines");
  [TOP-74,TOP-53,TOP,TOP+23].forEach(function(y,i){el("i",i===2?"b":"",null,box).style.top=(y/H*100)+"%"});
  return el("div","word",null,box);
}
// cells: [{ch, tag, cls, label, fn}]. full = how many units wide the paper is.
// even = every letter gets the same space, so an empty space gives nothing away.
function write(word,cells,full,even){
  var total=0,cols=[];
  word.textContent="";
  if(!cells.length)cells=[{ch:"",blank:true}];
  var nodes=cells.map(function(c){
    var a=even?SLOT:c.blank?SLOT:(ADV[c.ch]||62)+PAD,NS="http://www.w3.org/2000/svg";
    var b=el(c.tag||"span",c.cls,null,word),s=document.createElementNS(NS,"svg"),t=document.createElementNS(NS,"text");
    total+=a;cols.push("minmax(0,"+a+"fr)");
    s.setAttribute("viewBox","0 0 "+a+" "+H);s.setAttribute("aria-hidden","true");
    t.setAttribute("x",even?a/2:PAD/2);t.setAttribute("y",TOP);
    if(even)t.setAttribute("text-anchor","middle");
    t.textContent=c.ch||"";
    s.appendChild(t);b.appendChild(s);
    if(c.label)b.setAttribute("aria-label",c.label);
    if(c.fn)b.onclick=function(){c.fn(b)};
    return b;
  });
  word.style.gridTemplateColumns=cols.join(" ");
  word.style.width=Math.min(100,total/full*100)+"%";
  return nodes;
}
function letters(w){return w.split("").map(function(ch){return {ch:ch}})}
// Light up each letter as it is spoken.
var raf=0;
function follow(nodes,times,offset,showOnly){
  cancelAnimationFrame(raf);
  (function tick(){
    var t=au.currentTime-(offset||0);
    nodes.forEach(function(n,i){
      n.classList.toggle("on",t>=times[i][0]-.03&&t<times[i][1]+.12);
      if(showOnly)n.classList.toggle("hide",t<times[i][0]-.03);
    });
    raf=requestAnimationFrame(tick);
  })();
}
function unfollow(nodes){cancelAnimationFrame(raf);(nodes||[]).forEach(function(n){n.classList.remove("on","hide")})}

// ==== MOVING BETWEEN SCREENS =================================================
function hashFor(v){return "#list-"+L.n+(v==="home"?"":"-"+v)}
function go(v,opt){
  hush();cancelAnimationFrame(raf);trouble(false);
  view=v;
  VIEWS.forEach(function(n){$("v-"+n).hidden=n!==v});
  document.title=(v==="home"?"":v.charAt(0).toUpperCase()+v.slice(1)+": ")+"Grade 2 Spelling List "+L.n;
  if(location.hash!==hashFor(v))location.hash=hashFor(v);
  window.scrollTo(0,0);
  ({home:home,study:study,listen:listen,practice:practice,test:test})[v](opt||{});
}
function chooseList(n){
  li=n;L=LISTS[n];
  all(".pick").forEach(function(p){p.value=n});
  all(".kind").forEach(function(k){k.textContent=L.focus});
  all(".listname").forEach(function(k){k.textContent="List "+L.n});
  $("print").href="print/spelling-"+listPack()+".pdf";
  $("print").setAttribute("aria-label","Print a worksheet for List "+L.n);
  about(L.n);
  need(listPack(),function(){need("prompts",function(){need("letters",function(){})})});
  try{localStorage.setItem("spelling-list",L.n)}catch(e){}
}
function readHash(){
  var m=/^#list-(\d+)(?:-([a-z]+))?$/.exec(location.hash),out={list:-1,view:"home"};
  if(m){
    LISTS.forEach(function(x,i){if(x.n===+m[1])out.list=i});
    if(VIEWS.indexOf(m[2])>0)out.view=m[2];
  }
  return out;
}

// ==== HOME ===================================================================
function home(){
  [["listen","Keep going: word "],["practice","Keep going: word "],["test","Keep going: word "]].forEach(function(x){
    var d=kept(x[0]),n=$("go-"+x[0]).querySelector(".more"),t="";
    if(d&&d.done)t=x[0]==="listen"?"":"Last time: "+(d.order.length-d.miss.length)+" of "+d.order.length;
    else if(d&&d.i>0)t=x[1]+(d.i+1)+" of "+d.order.length;
    if(x[0]==="test"&&d&&d.done&&d.how==="paper")t=d.miss.length?t:"";
    n.textContent=t;n.hidden=!t;
  });
}

// ==== STUDY ==================================================================
var wi=0,slow=false,studyWord=paper($("s-paper")),studyLetters=[];
var ORDER=["word","meaning","sentence","spell","word"];
function cur(){return L.words[wi]}
function studyIdle(){
  unfollow(studyLetters);all("#v-study .say.on").forEach(function(e){e.classList.remove("on")});
  $("alltext").textContent="Play all";$("allicon").setAttribute("d","M6 3.5v17L20 12z");
}
function studyStop(){hush();studyIdle()}
function studyPlay(parts){
  studyStop();
  say(parts.map(function(k){return {s:cur().f+"-"+k,
    on:function(){$("b-"+k).classList.add("on");if(k==="spell")follow(studyLetters,cur().t)},
    off:function(){$("b-"+k).classList.remove("on");if(k==="spell")unfollow(studyLetters)}}}),studyIdle,slow?.7:1);
}
function studyShow(i,speak){
  studyStop();trouble(false);
  wi=(i+L.words.length)%L.words.length;
  var w=cur();
  studyLetters=write(studyWord,w.w.split("").map(function(ch){
    return {ch:ch,tag:"button",label:ch==="'"?"apostrophe":"Letter "+ch.toUpperCase(),fn:function(b){
      studyStop();
      say([{s:"letters/"+(ch==="'"?"apostrophe":ch.toLowerCase()),on:function(){b.classList.add("on")}}],studyIdle,slow?.7:1);
    }};
  }),420);
  $("meaning").textContent=w.m;$("sentence").textContent=w.s;
  all("#words button").forEach(function(b,n){if(n===wi)b.setAttribute("aria-current","true");else b.removeAttribute("aria-current")});
  if(speak)studyPlay(["word"]);
}
function study(){
  var ul=$("words");ul.textContent="";
  L.words.forEach(function(w,i){
    el("button","",w.w,el("li","",null,ul)).onclick=function(){
      studyShow(i,true);
      var top=$("stage").getBoundingClientRect().top;
      if(top<0)window.scrollTo(0,Math.max(0,window.pageYOffset+top));
    };
  });
  studyShow(0,false);
}
["word","meaning","sentence","spell"].forEach(function(k){$("b-"+k).onclick=function(){studyPlay([k])}});
$("all").onclick=function(){
  if($("alltext").textContent==="Stop"){studyStop();return}
  studyPlay(ORDER);$("alltext").textContent="Stop";$("allicon").setAttribute("d","M5 5h14v14H5z");
};
$("back").onclick=function(){studyShow(wi-1,true)};
$("next").onclick=function(){studyShow(wi+1,true)};
$("slow").onclick=function(){
  slow=!slow;this.setAttribute("aria-pressed",slow);
  au.defaultPlaybackRate=au.playbackRate=slow?.7:1;
};

// ==== LISTEN =================================================================
var listenWord=paper($("l-paper")),track=null,lw=0,quietMode="normal",shownWord=-1,listenNodes=[],now="";
try{quietMode=localStorage.getItem("spelling-quiet")||"normal"}catch(e){}
function turnTime(w){return quietMode==="off"?0:quietMode==="long"?4+1.6*w.length:2+w.length}
function setListenButton(playing){
  $("l-play").setAttribute("aria-label",playing?"Pause":"Play");
  $("l-playtext").textContent=playing?"Pause":"Play";
  $("l-icon").setAttribute("d",playing?"M5 4h5v16H5zM14 4h5v16h-5z":"M6 3.5v17L20 12z");
}
function status(text,big){
  if(now===text)return;now=text;
  $("l-status").textContent=text;$("l-status").className="status"+(big?" loud":"");
}
function buildTrack(from){
  var parts=[],segs=[],n=0;
  function add(f,kind,i){segs.push({a:n*FRAME,b:(n+f.length)*FRAME,kind:kind,i:i});parts=parts.concat(f);n+=f.length}
  function q(s,i){add(quietFrames(s),"gap",i)}
  if(turnTime("a")){add(frames("prompts/listen"),"intro",from);q(.9,from)}
  for(var i=from;i<L.words.length;i++){
    var w=L.words[i],s=turnTime(w.w);
    add(frames(w.f+"-word"),"word",i);q(.5,i);
    add(frames(w.f+"-sentence"),"sentence",i);q(.6,i);
    if(s){add(frames(w.f+"-ask"),"turn",i);add(quietFrames(s),"turn",i)}     // "Spell cake." Then time to try.
    else{add(frames(w.f+"-word"),"word",i);q(.5,i)}
    add(frames(w.f+"-spell"),"spell",i);q(.5,i);
    add(frames(w.f+"-word"),"after",i);q(1.3,i);
  }
  add(frames("prompts/done"),"done",L.words.length-1);
  return {url:joined(parts),segs:segs};
}
function listenPaint(){
  if(view!=="listen"||!track)return;
  var t=au.currentTime,s=null;
  for(var k=0;k<track.segs.length;k++)if(t>=track.segs[k].a&&t<track.segs[k].b){s=track.segs[k];break}
  if(!s)return;
  if(s.i!==lw||shownWord!==s.i)listenAt(s.i);
  var w=L.words[s.i],bar=0;
  if(s.kind==="spell"){
    var tt=t-s.a;
    listenNodes.forEach(function(n,i){n.classList.toggle("hide",tt<w.t[i][0]);n.classList.toggle("on",tt>=w.t[i][0]&&tt<w.t[i][1]+.12)});
    status("Check your spelling");
  }else{
    var after=s.kind==="after"||s.kind==="done"||(s.kind==="gap"&&k>0&&(track.segs[k-1].kind==="spell"||track.segs[k-1].kind==="after"));
    listenNodes.forEach(function(n){n.classList.toggle("hide",!after);n.classList.remove("on")});
    if(s.kind==="turn"){
      status("Your turn! Spell it out loud.",true);
      var quiet=track.segs[k+1].kind==="turn"?null:s;
      bar=quiet?1-(t-s.a)/(s.b-s.a):1;
    }
    else if(s.kind==="done")status("Great work! You finished the list.",true);
    else if(!after)status("Listen");
  }
  $("l-bar").style.transform="scaleX("+bar+")";
}
var paintId=0;
function paintLoop(){cancelAnimationFrame(paintId);(function f(){listenPaint();if(!au.paused&&view==="listen")paintId=requestAnimationFrame(f)})()}
function listenAt(i){
  lw=shownWord=i;
  $("l-count").textContent="Word "+(i+1)+" of "+L.words.length;
  listenNodes=write(listenWord,letters(L.words[i].w),420);
  listenNodes.forEach(function(n){n.classList.add("hide")});
  keep("listen",{order:L.words.map(function(w,n){return n}),i:i,miss:[]});
  if("mediaSession" in navigator&&window.MediaMetadata&&track){
    try{navigator.mediaSession.metadata=new MediaMetadata({title:"Spelling List "+L.n,artist:"Word "+(i+1)+" of "+L.words.length})}catch(e){}
  }
}
function listenDrop(){if(track){URL.revokeObjectURL(track.url);track=null}}
function listenFrom(i){
  hush();trouble(false);listenDrop();now="";
  i=Math.max(0,Math.min(L.words.length-1,i));listenAt(i);
  var me=run;
  function begin(){
    track=buildTrack(i);listenAt(i);setListenButton(true);awake(true);
    playUrl(track.url,1,function(){
      setListenButton(false);awake(false);listenDrop();
      keep("listen",null);lw=0;$("l-bar").style.transform="scaleX(0)";
      status("Great work! You finished the list.",true);
    },function(){listenDrop();setListenButton(false);status("Tap Play to start");trouble(true)});
    paintLoop();
  }
  if(window.SOUNDS[listPack()]&&window.SOUNDS.prompts){begin();return}
  status("Loading the sounds");unlock();
  needAll([listPack(),"prompts"],function(ok){if(me!==run)return;if(ok)begin();else{trouble(true);status("Tap Play to start")}});
}
function listenPause(){au.pause();setListenButton(false);awake(false)}
function listenResume(){
  if(!track){listenFrom(lw);return}
  var p=au.play();if(p&&p.catch)p.catch(function(){});
  setListenButton(true);awake(true);paintLoop();
}
function listen(){
  var d=kept("listen");
  listenDrop();now="";shownWord=-1;
  listenAt(d&&!d.done?Math.min(d.i,L.words.length-1):0);
  setListenButton(false);$("l-bar").style.transform="scaleX(0)";
  status("Tap Play to start");
  all("#l-quiet button").forEach(function(b){b.setAttribute("aria-pressed",b.value===quietMode)});
}
au.addEventListener("timeupdate",function(){if(view==="listen"&&track)listenPaint()});
au.addEventListener("pause",function(){if(view==="listen"&&track&&!au.ended)setListenButton(false)});
$("l-play").onclick=function(){if(track&&!au.paused)listenPause();else listenResume()};
$("l-back").onclick=function(){listenFrom(lw-1)};
$("l-next").onclick=function(){listenFrom(lw+1)};
all("#l-quiet button").forEach(function(b){b.onclick=function(){
  var playing=track&&!au.paused;
  quietMode=b.value;try{localStorage.setItem("spelling-quiet",quietMode)}catch(e){}
  all("#l-quiet button").forEach(function(x){x.setAttribute("aria-pressed",x===b)});
  if(playing)listenFrom(lw);else{hush();listenDrop();setListenButton(false)}
}});
if("mediaSession" in navigator){
  [["play",function(){if(view==="listen")listenResume()}],["pause",function(){if(view==="listen")listenPause()}],
   ["previoustrack",function(){if(view==="listen")listenFrom(lw-1)}],["nexttrack",function(){if(view==="listen")listenFrom(lw+1)}]
  ].forEach(function(h){try{navigator.mediaSession.setActionHandler(h[0],h[1])}catch(e){}});
}

// ==== SHARED BY PRACTICE AND TEST ============================================
function dictation(w){return [{s:w.f+"-word",gap:600},{s:w.f+"-sentence",gap:700},{s:w.f+"-word"}]}
function shuffle(a){
  a=a.slice();
  for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=a[i];a[i]=a[j];a[j]=t}
  return a;
}
function everyWord(){return L.words.map(function(w,i){return i})}
// A plain screen with a heading and some big buttons.
function menu(box,title,text,buttons){
  box.textContent="";
  var m=el("div","menu",null,box);
  el("h2","",title,m);if(text)el("p","",text,m);
  buttons.forEach(function(b){
    var n=el("button",b.main?"big main":"big",null,m);
    el("span","",b.text,n);if(b.note)el("small","",b.note,n);
    n.onclick=b.fn;
  });
}
// Tap a word in the results to hear it, hear it spelled, and hear it again.
function hearRow(w,btn){
  all(".result .on").forEach(function(x){x.classList.remove("on")});
  btn.classList.add("on");
  say([{s:w.f+"-word"},{s:w.f+"-spell"},{s:w.f+"-word"}],function(){btn.classList.remove("on")});
}
var SPEAKER='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l6 5V4L7 9zM16 8a5 5 0 0 1 0 8zM16 3.5v2.2a7 7 0 0 1 0 12.6v2.2a9 9 0 0 0 0-17z"/></svg>';
function results(box,d,again,fresh){
  box.textContent="";
  var r=el("div","result",null,box),right=d.order.length-d.miss.length,all14=!d.miss.length;
  if(d.how!=="paper"){
    el("p","score",right+" of "+d.order.length,r);
    el("h2","",all14?"You spelled every word!":"Words to practice",r);
  }else{
    el("h2","","Check your paper",r);
    el("p","","Tap a word to hear it spelled. Tap the box if you missed it.",r);
  }
  var ul=el("ul","rows",null,r),go=null;
  d.order.forEach(function(n,k){
    var missed=d.miss.indexOf(n)>=0,w=L.words[n];
    if(d.how!=="paper"&&!missed)return;
    var row=el("li","",null,ul),b=el("button","hear",null,row);
    b.innerHTML=SPEAKER;
    var t=el("span","",(d.how==="paper"?(k+1)+". ":"")+w.w,b);
    if(d.how==="screen"){
      el("small","",d.ans[n]?"You wrote: "+d.ans[n]:"You skipped this one",t);
      if(d.ans[n]&&d.ans[n].toLowerCase()===w.w.toLowerCase())el("small","","Almost! Months start with a capital letter.",t);
    }
    b.onclick=function(){hearRow(w,b)};
    if(d.how==="paper"){
      var c=el("button","miss","Missed",row);c.setAttribute("aria-pressed",missed);
      c.setAttribute("aria-label","I missed "+w.w);
      c.onclick=function(){
        var at=d.miss.indexOf(n);if(at<0)d.miss.push(n);else d.miss.splice(at,1);
        c.setAttribute("aria-pressed",at<0);go.disabled=!d.miss.length;keep("test",d);
      };
    }
  });
  if(!all14||d.how==="paper"){
    go=el("button","big main","Practice the words you missed",r);
    go.disabled=!d.miss.length;go.onclick=function(){again(d.order.filter(function(n){return d.miss.indexOf(n)>=0}))};
  }
  el("button","big","Start again with all "+L.words.length+" words",r).onclick=fresh;
}

// ==== PRACTICE ===============================================================
var pd=null,slots=[],tiles=[],pword="",pstate="",pw=null,pNodes=[];
function practice(opt){
  var d=kept("practice");
  if(opt.only){practiceBegin(opt.only,"missed");return}
  if(d&&d.done){practiceDone(true);return}
  if(d&&d.i>0){
    menu($("p-body"),"Welcome back","You stopped at word "+(d.i+1)+" of "+d.order.length+".",[
      {text:"Keep going",main:true,fn:function(){pd=d;practiceLayout();practiceWord("practice")}},
      {text:"Start again",fn:function(){practiceBegin(everyWord(),"practice")}}]);
    $("p-count").textContent="";
    return;
  }
  practiceBegin(everyWord(),"practice");
}
function practiceBegin(order,intro){pd={order:order,i:0,miss:[]};practiceLayout();practiceWord(intro)}
function practiceLayout(){
  var b=$("p-body");b.textContent="";
  var s=el("div","split",null,b),a=el("div","",null,s),c=el("div","",null,s);
  pw=paper(el("div","",null,el("div","paper",null,a)));
  el("p","status","",a).id="p-status";
  var row=el("div","row two",null,a),h=el("button","say","",row);
  h.innerHTML=SPEAKER;el("span","","Hear it again",h);h.onclick=practiceSpeak;
  var g=el("button","say","Help me",row);g.id="p-help";g.onclick=practiceHelp;
  el("div","tiles",null,c).id="p-tiles";
}
function practiceNow(){return L.words[pd.order[pd.i]]}
function practiceSpeak(){
  if(pstate!=="try")practiceReset();
  say(dictation(practiceNow()));
}
function practiceWord(intro){
  var w=practiceNow().w,mix,n=0;
  pword=w;
  do{mix=shuffle(w.split(""))}while(mix.join("")===w&&++n<20);
  tiles=mix.map(function(ch){return {ch:ch,used:false}});
  $("p-count").textContent="Word "+(pd.i+1)+" of "+pd.order.length;
  practiceReset();
  if(!intro)keep("practice",pd);
  say((intro?[{s:"prompts/"+intro,gap:700}]:[]).concat(dictation(practiceNow())));
}
function practiceReset(){
  cancelAnimationFrame(raf);
  slots=pword.split("").map(function(){return null});
  tiles.forEach(function(t){t.used=false});pstate="try";practicePaint();
}
function practicePaint(){
  var nextSlot=slots.indexOf(null);
  pNodes=write(pw,slots.map(function(t,i){
    return t?{ch:t.ch,tag:"button",label:"Take back "+t.ch,fn:function(){
        if(pstate!=="try")return;t.used=false;slots[i]=null;practicePaint();
      }}:{ch:"",cls:"slot"+(i===nextSlot?" next":""),label:"empty"};
  }),Math.max(5,pword.length)*SLOT,true);
  var box=$("p-tiles");box.textContent="";
  tiles.forEach(function(t){
    var b=el("button","tile"+(t.used?" used":""),t.ch,box);b.disabled=t.used;
    b.onclick=function(){practicePut(t)};
  });
  $("p-status").textContent=nextSlot>0||slots[0]?"Tap a letter to take it back.":"Tap the letters in order.";
  $("p-help").disabled=false;
}
function practicePut(t){
  if(pstate!=="try"||t.used)return;
  var at=slots.indexOf(null);if(at<0)return;
  t.used=true;slots[at]=t;practicePaint();
  if(slots.indexOf(null)<0)practiceCheck();
}
function missedNow(){var n=pd.order[pd.i];if(pd.miss.indexOf(n)<0)pd.miss.push(n)}
function practiceHelp(){
  if(pstate!=="try"){practiceReset();return}
  missedNow();
  for(var i=0;i<slots.length&&slots[i]&&slots[i].ch===pword[i];i++);
  if(i>=slots.length)return;
  for(var k=i;k<slots.length;k++)if(slots[k]){slots[k].used=false;slots[k]=null}
  var t=tiles.filter(function(x){return !x.used&&x.ch===pword[i]})[0];
  t.used=true;slots[i]=t;practicePaint();
  if(slots.indexOf(null)<0)practiceCheck();
  else say([{s:"letters/"+(t.ch==="'"?"apostrophe":t.ch.toLowerCase())}]);
}
function spellAloud(first,after){
  var w=practiceNow();
  say([{s:"prompts/"+first,gap:first==="ding"?150:500},{s:w.f+"-spell",
    on:function(){if(first==="again")practiceAnswer();follow(pNodes,w.t)},off:function(){unfollow(pNodes)}},{s:w.f+"-word"}],after);
}
function practiceAnswer(){pNodes=write(pw,letters(pword),Math.max(5,pword.length)*SLOT,true)}
function practiceCheck(){
  var good=slots.map(function(t){return t.ch}).join("")===pword,box=$("p-tiles"),last=pd.i>=pd.order.length-1;
  $("p-help").disabled=true;box.textContent="";
  if(good){
    pstate="right";
    pNodes.forEach(function(n){n.classList.add("right")});
    $("p-status").textContent="Yes, that's right!";
    var n=el("button","big main",last?"Finish":"Next word",box);
    n.onclick=function(){
      pd.i++;
      if(pd.i>=pd.order.length)practiceDone(false);else practiceWord();
    };
    spellAloud("ding");
  }else{
    pstate="wrong";missedNow();
    pNodes.forEach(function(n,i){if(slots[i].ch!==pword[i])n.classList.add("wrong")});
    $("p-status").textContent="Good try. Listen to the spelling.";
    el("button","big main","Try it again",box).onclick=function(){hush();practiceReset()};
    spellAloud("again",function(ok){if(ok&&pstate==="wrong")practiceReset()});
  }
}
function practiceDone(back){
  var d=back?kept("practice"):pd;
  d.done=true;d.i=d.order.length;pd=d;keep("practice",d);
  $("p-count").textContent="";
  results($("p-body"),d,function(only){practiceBegin(only,"missed")},function(){practiceBegin(everyWord(),"practice")});
  if(!back)say([{s:"prompts/done"}]);
}

// ==== TEST ===================================================================
var td=null,typed="",tw=null,auto=false,capital=false;
function test(){
  var d=kept("test");
  if(d&&d.done){testDone(d,true);return}
  $("t-count").textContent="";
  var b=[];
  if(d&&d.i>0)b.push({text:"Keep going",note:"Word "+(d.i+1)+" of "+d.order.length+(d.how==="paper"?", on paper":", on the screen"),main:true,fn:function(){td=d;testLayout();testWord(true)}});
  b.push({text:"On the screen",note:"Tap the letters to spell each word.",main:!b.length,fn:function(){testBegin("screen")}});
  b.push({text:"On paper",note:"Write each word with a pen or pencil.",main:b[0].text!=="Keep going",fn:function(){testBegin("paper")}});
  menu($("t-body"),"Spelling test","You will hear the word, a sentence, and the word again.",b);
}
function testBegin(how){td={how:how,order:shuffle(everyWord()),i:0,ans:{},miss:[]};testLayout();testWord(true)}
function testLayout(){
  var b=$("t-body");b.textContent="";
  var s=el("div",td.how==="screen"?"split":"split one",null,b),a=el("div","",null,s),c;
  if(td.how==="screen"){
    tw=paper(el("div","",null,el("div","paper",null,a)));
  }else{
    var p=el("div","paper number",null,a);el("strong","",null,p).id="t-number";el("p","","Write the word on your paper.",p);
    el("div","bar",null,p).innerHTML='<i id="t-bar"></i>';
  }
  var row=el("div","row "+(td.how==="screen"?"three":"two"),null,a),h=el("button","say","",row);
  h.innerHTML=SPEAKER;el("span","",td.how==="screen"?"Again":"Hear it again",h);h.onclick=function(){testSpeak(false)};
  h.setAttribute("aria-label","Hear it again");
  if(td.how==="screen"){
    el("button","say","Undo",row).onclick=function(){typed=typed.slice(0,-1);testPaint()};
    var n=el("button","say go","Skip",row);n.id="t-next";n.onclick=testNext;
    c=el("div","keys",null,s);
    "abcdefghijklmnopqrstuvwxyz".split("").forEach(function(ch){
      el("button","key letter",ch,c).onclick=function(){testType(capital?ch.toUpperCase():ch)};
    });
    var k=el("button","key cap","ABC",c);k.id="t-cap";k.setAttribute("aria-label","Capital letter");
    k.onclick=function(){testCapital(!capital)};
  }else{
    el("button","say go","Next word",row).onclick=testNext;
    var t=el("button","say wide","Go to the next word by itself",a);
    t.setAttribute("aria-pressed",auto);
    t.onclick=function(){auto=!auto;t.setAttribute("aria-pressed",auto);testSpeak(false)};
  }
}
function testNow(){return L.words[td.order[td.i]]}
function testWord(intro){
  typed="";keep("test",td);
  $("t-count").textContent="Word "+(td.i+1)+" of "+td.order.length;
  if(td.how==="screen"){testPaint();testCapital(false)}else $("t-number").textContent=td.i+1;
  testSpeak(intro);
}
function testSpeak(intro){
  var steps=(intro?[{s:"prompts/"+(td.how==="screen"?"test":"paper"),gap:800}]:[]).concat(dictation(testNow())),bar=$("t-bar");
  cancelAnimationFrame(raf);
  if(td.how==="paper"){
    bar.style.transform="scaleX(0)";
    if(auto){
      var secs=4+testNow().w.length*1.5;
      steps.push({quiet:secs,on:function(){(function f(){bar.style.transform="scaleX("+Math.max(0,1-au.currentTime/secs)+")";raf=requestAnimationFrame(f)})()}});
    }
  }
  say(steps,function(ok){cancelAnimationFrame(raf);if(ok&&auto&&td.how==="paper"&&view==="test"&&!td.done)testNext()});
  if(td.how==="paper")awake(true);
}
// The capital key works for one letter, then turns itself off.
function testCapital(on){
  capital=on;
  $("t-cap").setAttribute("aria-pressed",on);
  all("#t-body .letter").forEach(function(k){k.textContent=on?k.textContent.toUpperCase():k.textContent.toLowerCase()});
}
function testType(ch){if(typed.length<12){typed+=ch;testPaint()}if(capital)testCapital(false)}
// June needs its capital J. An extra capital on another word is not counted as a mistake.
function spelledRight(wrote,w){
  return wrote.toLowerCase()===w.toLowerCase()&&(w[0]===w[0].toLowerCase()||wrote[0]===w[0]);
}
function testPaint(){
  // The paper is always the same width, so it never shows how long the word is.
  write(tw,letters(typed).concat([{ch:"",cls:"caret"}]),640);
  $("t-next").textContent=!typed?"Skip":td.i>=td.order.length-1?"Finish":"Next";
}
function testNext(){
  var n=td.order[td.i];
  if(td.how==="screen"){
    td.ans[n]=typed;
    if(!spelledRight(typed,L.words[n].w))td.miss.push(n);
  }
  td.i++;
  if(td.i>=td.order.length)testDone(td,false);else testWord(false);
}
function testDone(d,back){
  hush();td=d;d.done=true;d.i=d.order.length;keep("test",d);
  $("t-count").textContent="";
  results($("t-body"),d,function(only){go("practice",{only:only})},function(){keep("test",null);test()});
  window.scrollTo(0,0);
  if(!back)say([{s:"prompts/done"}]);
}

// ==== THE ? CARD AND THE PARENTS CARD ========================================
// Turns 字ㄗˋ into the character with its zhuyin stacked on the right, tone mark beside it.
function about(n){
  var f=FOCUS[n],zh=$("zh");
  all(".focus").forEach(function(b){b.disabled=!f;b.lastElementChild.hidden=!f});
  zh.textContent="";if(!f)return;
  $("en").textContent=f.en;
  var re=/([\u4e00-\u9fff])([\u3105-\u3129\u02ca\u02c7\u02cb\u02d9]*)|([A-Za-z]+)|([\u3000-\u303f\uff00-\uffef])/g,m,last=null;
  while((m=re.exec(f.zh))){
    if(m[4]){el("span","p",m[4],last||zh);continue}    // keep , and . with the word before
    last=el("span","k",null,zh);
    if(m[3]){el("span","en",m[3],last)}
    else{
      var z=el("span","z",null,last);el("span","",m[1],z);
      var y=el("span","y",null,z);y.setAttribute("aria-hidden","true");
      m[2].split("").forEach(function(c){
        if(c==="\u02d9")el("i","dot",c,y);
        else if("\u02ca\u02c7\u02cb".indexOf(c)>=0)el("span","t",c,y.lastElementChild);
        else el("i","",c,y);
      });
    }
    zh.appendChild(document.createTextNode("\u200b"));   // a line may break here
  }
}
var openCard=null,cameFrom=null;
function showCard(id,from){
  if(view==="study")studyStop();
  openCard=$(id);cameFrom=from;openCard.hidden=false;
  try{openCard.querySelector(".close").focus({preventScroll:true})}catch(e){}
  openCard.scrollTop=0;
}
function closeCard(){if(!openCard)return;openCard.hidden=true;openCard=null;if(cameFrom)cameFrom.focus()}
all(".cover").forEach(function(c){
  c.onclick=function(e){if(e.target===c)closeCard()};
  c.querySelector(".close").onclick=closeCard;
});
all(".focus").forEach(function(b){b.onclick=function(){showCard("about",b)}});
$("parents-open").onclick=function(){showCard("parents",this)};

// ==== START ==================================================================
if(!LISTS.length){$("msg").textContent="No word lists have been added yet.";trouble(true);return}
all(".pick").forEach(function(p){
  LISTS.forEach(function(x,i){var o=el("option","","List "+x.n,p);o.value=i});
  p.onchange=function(){chooseList(+this.value);go(view)};
});
VIEWS.slice(1).forEach(function(v){$("go-"+v).onclick=function(){go(v)}});
all(".home").forEach(function(b){b.onclick=function(){go("home")}});
document.addEventListener("keydown",function(e){
  if(openCard){
    if(e.key==="Escape")closeCard();
    if(e.key==="Tab"){e.preventDefault();openCard.querySelector(".close").focus()}
    return;
  }
  if(e.altKey||e.ctrlKey||e.metaKey||/SELECT/.test(e.target.tagName))return;
  if(view==="study"){
    if(e.key==="ArrowRight")studyShow(wi+1,true);
    if(e.key==="ArrowLeft")studyShow(wi-1,true);
  }
  if(view==="test"&&td&&!td.done&&td.how==="screen"&&$("t-next")){
    if(/^[a-zA-Z]$/.test(e.key))testType(capital?e.key.toUpperCase():e.key);
    else if(e.key==="Backspace"){e.preventDefault();typed=typed.slice(0,-1);testPaint()}
    else if(e.key==="Enter"&&typed&&!/BUTTON/.test(e.target.tagName))testNext();
  }
});
window.addEventListener("hashchange",function(){
  if(location.hash===hashFor(view))return;
  var h=readHash();if(h.list<0)return;
  if(h.list!==li)chooseList(h.list);
  go(h.view);
});
// Open the list in the link, or else the list used last time.
var first=readHash(),was=0;
if(first.list<0){
  try{was=+localStorage.getItem("spelling-list")}catch(e){}
  LISTS.forEach(function(x,i){if(x.n===was)first.list=i});
}
chooseList(Math.max(0,first.list));
go(first.view);

// Save the page on the phone, so a list opened at home still works in the car.
if("serviceWorker" in navigator&&/(github\.io|localhost)$/.test(location.hostname)){
  window.addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){})});
}
})();
