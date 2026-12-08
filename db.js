/* =====================================================================
   건설자재ON 데이터 계층 (db.js)

   화면 코드(app.js)는 저장소에 직접 손대지 않고, 모두 이 파일의 DB 객체를 거칩니다.
   지금은 "PC 테스트 모드"입니다.
     - 데이터·파일: 이 PC 브라우저의 IndexedDB에 저장 (브라우저를 껐다 켜도 남음)
     - 로그인: 테스트 계정(업체·원청·감리)을 골라서 들어감
     - 메일: 실제로 보내지 않고 '테스트 메일함'에 기록만 함
     - AI 1차 검토: 파일 이름만 보고 판정하는 흉내

   나중에 Supabase로 바꿀 때는 이 파일만 고칩니다. 아래 [Supabase] 표시가 바꿀 자리입니다.
   화면 코드가 쓰는 약속(인터페이스)은 아래와 같고, 이 모양만 지키면 app.js는 그대로 둡니다.

     DB.get(col, id)            → 문서 1개 (없으면 null)
     DB.list(col)               → 문서 배열 (각 문서에 id 포함)
     DB.put(col, id, data)      → 문서 전체 저장 (덮어쓰기)
     DB.update(col, id, part)   → 문서 일부만 고치기 (윗단계 칸만 합침)
     DB.delete(col, id)         → 문서 지우기
     DB.watch(col, cb)          → 목록이 바뀔 때마다 cb(배열) 호출, 반환값은 구독 해지 함수
     DB.watchDoc(col, id, cb)   → 문서 1개가 바뀔 때마다 cb(문서|null)
     DB.files.upload(file)      → {id, contentType, sizeBytes}
     DB.files.blob(id) / url(id)
     DB.auth.*                  → 로그인
     DB.mail.send(...)          → 메일
     DB.ai.json(prompt, opts)   → AI 검토

   [Supabase] 바꿀 때 참고
     - 표 하나로 시작하면 가장 쉽습니다:
         create table docs (col text, id text, data jsonb not null, updated_at timestamptz default now(),
                            primary key (col, id));
       get    → supabase.from('docs').select('data').eq('col',col).eq('id',id).maybeSingle()
       list   → supabase.from('docs').select('id,data').eq('col',col)
       put    → supabase.from('docs').upsert({col,id,data})
       update → get 한 뒤 {...기존, ...part}로 upsert (또는 DB 함수)
       delete → supabase.from('docs').delete().eq('col',col).eq('id',id)
       watch  → supabase.channel(...).on('postgres_changes', {table:'docs', filter:'col=eq.'+col}, ...)
     - 파일: Supabase Storage 버킷 'files' (upload / createSignedUrl)
     - 로그인: supabase.auth (이메일 로그인), 사용자 이름은 profiles 표
     - 메일·AI: Supabase Edge Function에서 보냄 (API 키를 브라우저에 두지 않기 위해)
   ===================================================================== */
(function(){
'use strict';
const DB_NAME='jajae-on-test', DB_VER=1;
const rnd=()=>Math.random().toString(36).slice(2,8).toUpperCase();
const clone=v=>v==null?v:structuredClone(v);

/* ---------- IndexedDB 기본 ---------- */
let _db=null;
function open(){
  if(_db)return _db;
  _db=new Promise((res,rej)=>{
    const r=indexedDB.open(DB_NAME,DB_VER);
    r.onupgradeneeded=()=>{const d=r.result;
      if(!d.objectStoreNames.contains('docs')){const s=d.createObjectStore('docs',{keyPath:['col','id']});s.createIndex('col','col')}
      if(!d.objectStoreNames.contains('files'))d.createObjectStore('files',{keyPath:'id'})};
    r.onsuccess=()=>res(r.result);
    r.onerror=()=>rej(r.error||new Error('IndexedDB를 열 수 없습니다'));
  });
  return _db;
}
async function tx(store,mode,fn){
  const d=await open();
  return new Promise((res,rej)=>{
    const t=d.transaction(store,mode),s=t.objectStore(store);let out;
    const r=fn(s);if(r&&'onsuccess' in r)r.onsuccess=()=>{out=r.result};
    t.oncomplete=()=>res(out);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||{code:'quota_exceeded'});
  });
}

/* ---------- 바뀜 알림 (같은 탭 + 다른 탭) ---------- */
const subs=new Map();  // col → Set(cb)
const pending=new Set();let timer=null;
let bc=null;try{bc=new BroadcastChannel('jajae-on')}catch(e){}
if(bc)bc.onmessage=e=>{if(e.data?.col)changed(e.data.col,true)};
function changed(col,fromOther){
  if(!fromOther&&bc)try{bc.postMessage({col})}catch(e){}
  pending.add(col);if(timer)return;
  timer=setTimeout(async()=>{timer=null;const cols=[...pending];pending.clear();
    for(const c of cols){const set=subs.get(c);if(!set||!set.size)continue;const L=await list(c);for(const cb of set)try{cb(clone(L))}catch(e){console.error(e)}}},0);
}

/* ---------- 문서 ---------- */
// [Supabase] 아래 다섯 함수(get/list/put/update/delete)를 supabase 호출로 바꿉니다.
async function get(col,id){const r=await tx('docs','readonly',s=>s.get([col,String(id)]));return r?{...r.data,id:r.id}:null}
async function list(col){const L=await tx('docs','readonly',s=>s.index('col').getAll(col));return(L||[]).map(r=>({...r.data,id:r.id}))}
async function put(col,id,data){const d={...clone(data)};delete d.id;await tx('docs','readwrite',s=>s.put({col,id:String(id),data:d,at:Date.now()}));changed(col)}
async function update(col,id,part){
  const d=await open();
  await new Promise((res,rej)=>{const t=d.transaction('docs','readwrite'),s=t.objectStore('docs'),r=s.get([col,String(id)]);
    r.onsuccess=()=>{const cur=r.result?.data||{},p={...clone(part)};delete p.id;s.put({col,id:String(id),data:{...cur,...p},at:Date.now()})};
    t.oncomplete=res;t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||{code:'quota_exceeded'})});
  changed(col);
}
async function del(col,id){await tx('docs','readwrite',s=>s.delete([col,String(id)]));changed(col)}
function watch(col,cb){
  let set=subs.get(col);if(!set){set=new Set();subs.set(col,set)}set.add(cb);
  list(col).then(L=>{if(set.has(cb))cb(L)}).catch(e=>console.error(e));
  return()=>set.delete(cb);
}
function watchDoc(col,id,cb){return watch(col,L=>cb(L.find(x=>x.id===String(id))||null))}

/* ---------- 파일 (서류 PDF, 사진, 도장, 로고) ---------- */
// [Supabase] Storage 버킷으로 바꿉니다. url()은 createSignedUrl 결과를 돌려주면 됩니다.
const urls=new Map();
const files={
  async upload(file,opt={}){
    const id='F'+Date.now().toString(36).toUpperCase()+rnd(),type=opt.type||file.type||'application/octet-stream';
    const blob=file instanceof Blob?file:new Blob([file],{type});
    await tx('files','readwrite',s=>s.put({id,blob,name:file.name||'',type,size:blob.size,at:Date.now()}));
    return{id,contentType:type,sizeBytes:blob.size};
  },
  async blob(id){const r=await tx('files','readonly',s=>s.get(String(id)));if(!r)throw new Error('파일 없음');return r.blob},
  async url(id){if(urls.has(id))return urls.get(id);const p=files.blob(id).then(b=>URL.createObjectURL(b));urls.set(id,p);p.catch(()=>urls.delete(id));return p},
};

/* ---------- 로그인 (테스트용 계정) ---------- */
// [Supabase Auth] 실제 서비스에서는 이 부분을 supabase.auth 로그인으로 바꿉니다.
//   accounts()·addAccount()는 없어지고, current()는 supabase.auth.getUser() 결과와
//   profiles 표(이름·역할·소속 업체)를 합쳐서 돌려주면 됩니다.
//   역할 권한(어느 메뉴를 보는지)은 지금처럼 cfg.members에 두거나 profiles 표로 옮깁니다.
const BUILTIN=[
  {id:'t-admin',name:'본사 관리자',group:'원청',role:'admin',owner:true,desc:'작업공간 만들기·관리'},
  {id:'t-wq',name:'김품질',group:'원청',role:'writer',desc:'품질 담당'},
  {id:'t-wc',name:'박공사',group:'원청',role:'writer',desc:'공사 담당'},
  {id:'t-qa',name:'이팀장',group:'원청',role:'qa',desc:'내부결재 검토'},
  {id:'t-pm',name:'최소장',group:'원청',role:'pm',desc:'내부결재 승인'},
  {id:'t-v1',name:'우진내장 담당',group:'업체',role:'vendor',vendor:'우진내장',desc:'협력사 1'},
  {id:'t-v2',name:'동해레미콘 담당',group:'업체',role:'vendor',vendor:'동해레미콘',desc:'협력사 2'},
  {id:'t-v3',name:'청명유리 담당',group:'업체',role:'vendor',vendor:'청명유리',desc:'협력사 3'},
  {id:'t-s1',name:'정감리',group:'감리',role:'sup',desc:'담당감리원'},
  {id:'t-s2',name:'한책임',group:'감리',role:'sup',desc:'책임감리원'},
];
const GROUP_OF={admin:'원청',writer:'원청',qa:'원청',pm:'원청',vendor:'업체',sup:'감리'};
const COLORS={원청:'#ff5a1f',업체:'#2f63f0',감리:'#0b8f9b'};
const avatar=a=>{const c=COLORS[a.group]||'#6b6e76',ch=String(a.name||'?').trim().charAt(0)||'?';
  return'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="32" fill="${c}"/><text x="32" y="42" font-size="28" text-anchor="middle" fill="#fff" font-family="sans-serif">${ch.replace(/[<&>]/g,'')}</text></svg>`)};
const SKEY='jo_session';
async function accounts(){const extra=await list('accounts');return[...BUILTIN,...extra.map(a=>({...a,group:GROUP_OF[a.role]||'원청'}))].map(a=>({...a,avatarUrl:avatar(a)}))}
const auth={
  test:true,
  accounts,
  async current(){
    let id=null;try{id=sessionStorage.getItem(SKEY)||localStorage.getItem(SKEY)}catch(e){}
    if(!id)return null;const a=(await accounts()).find(x=>x.id===id);return a||null;
  },
  // 탭마다 다른 계정으로 들어갈 수 있게 sessionStorage에 두고, 새 탭의 기본값은 localStorage에 둡니다.
  async signIn(id){try{sessionStorage.setItem(SKEY,id);localStorage.setItem(SKEY,id)}catch(e){}},
  async signOut(){try{sessionStorage.removeItem(SKEY);localStorage.removeItem(SKEY)}catch(e){}},
  async addAccount({name,role,vendor}){const id='t-x'+rnd();await put('accounts',id,{name:String(name).slice(0,30),role,vendor:String(vendor||'').slice(0,60),desc:'추가한 테스트 계정',at:Date.now()});return id},
  async profiles(ids){const all=await accounts(),me=await auth.current(),out={};
    for(const id of ids){const a=all.find(x=>x.id===id);out[id]=a?{name:a.name,avatarUrl:a.avatarUrl,isMe:me?.id===id}:{name:'사용자',avatarUrl:avatar({name:'?'}),isMe:false}}return out},
};

/* ---------- 메일 (지금은 흉내) ---------- */
// [Supabase] Edge Function(예: Resend, SendGrid)으로 실제 발송하도록 바꿉니다.
const mail={
  test:true,
  async send({to,subject,body,attachment}){
    const id='M'+Date.now().toString(36).toUpperCase()+rnd(),me=await auth.current();
    await put('outbox',id,{to:[].concat(to||[]),subject:String(subject||''),body:String(body||''),attachment:attachment?{name:attachment.name,size:attachment.size||0}:null,at:Date.now(),by:me?.id||'',byName:me?.name||''});
    return{ok:true,simulated:true,attached:!!attachment};
  },
};

/* ---------- AI 1차 검토 (지금은 흉내) ---------- */
// [Supabase] Edge Function에서 Claude API를 불러 prompt와 이미지를 보내고 JSON을 받아오도록 바꿉니다.
//   그때는 opts.kind / opts.ctx 없이 prompt만으로 동작하고, test는 false가 됩니다.
const KW={'사업자등록증':['사업자'],'납세증명서':['납세','완납','국세','지방세'],'공장등록증':['공장'],'KS·인증서':['KS','인증'],'시험성적서':['시험','성적'],'납품실적증명':['납품','실적'],'제품사양·카탈로그':['사양','카탈로그','catalog','spec']};
const kwOf=k=>KW[k]||[...new Set([...String(k).split(/[·\s,()/]+/).filter(t=>t.length>=2),String(k).slice(0,2)])];
const hit=(names,k)=>names.find(n=>kwOf(k).some(w=>n.toLowerCase().includes(w.toLowerCase())))||'';
const ai={
  test:true,
  async limits(){return{images:{maxCount:0,maxInputBytes:0}}},
  async json(prompt,opts={}){
    await new Promise(r=>setTimeout(r,500));
    const c=opts.ctx||{},names=(c.files||[]).map(String);
    const NOTE='테스트용 AI: 파일 이름만 보고 판정했습니다. 실제 내용은 서버 연결 뒤 Claude가 읽습니다.';
    if(opts.kind==='sub'){
      const items=(c.checklist||[]).map(x=>{const f=hit(names,x.k);return{k:x.k,status:f?'적합':'누락',file:f,note:f?'파일 이름으로 제출 확인 (내용은 미확인)':'이 서류로 보이는 파일이 없습니다. 파일 이름에 서류명을 넣어 올려 주세요'}});
      const ok=items.filter(x=>x.status==='적합').length;
      return{items,tests:[],summary:`${NOTE} 체크리스트 ${items.length}개 중 ${ok}개 서류를 찾았습니다.`,verdict:ok===items.length&&items.length?'적합':'보완필요'};
    }
    if(opts.kind==='inv'){const has=names.length>0,bad=names.some(n=>/부적합|불일치/.test(n));
      /* 테스트: 파일 이름에 '부적합'이나 '불일치'가 들어 있으면 부적합으로 판정 (원청 알림 확인용) */
      if(bad)return{extracted:{site:'',vendor:'',maker:'',items:[]},checks:['현장명 일치','승인 자재 일치','승인 업체 일치','규격 일치','수량 확인','반입일 확인'].map((k,i)=>({k,status:i===3?'부적합':'적합',note:i===3?'테스트: 파일 이름에 부적합 표시가 있어 규격 불일치로 판정':'테스트'})),verdict:'부적합',summary:`${NOTE} 송장 ${names.length}건. 규격이 승인 내용과 다릅니다.`};
      return{extracted:{site:'',vendor:'',maker:'',items:[]},checks:['현장명 일치','승인 자재 일치','승인 업체 일치','규격 일치','수량 확인','반입일 확인'].map(k=>({k,status:has?'적합':'확인필요',note:has?'테스트: 송장 파일이 올라온 것만 확인':'송장 파일이 없습니다'})),verdict:has?'적합':'확인필요',summary:`${NOTE} 송장 ${names.length}건.`};
    }
    if(opts.kind==='pack'){const n=c.photos||0;
      return{checks:['포장 파손','젖음·오염','제품 표시','적재·결속','하역 방법'].map(k=>({k,status:n?'적합':'확인필요',note:n?'테스트: 사진이 올라온 것만 확인':'사진이 없습니다'})),verdict:n?'적합':'확인필요',summary:`${NOTE} 사진 ${n}장.`};
    }
    return{};
  },
};

/* ---------- 백업·복원·초기화 ---------- */
const COLS=['cfg','vendors','contracts','items','subs','mats','supv','stamps','joins','feedback','accounts','outbox'];
async function exportAll(){const out={exportedAt:new Date().toISOString(),format:'jajae-on-1'};for(const c of COLS)out[c]=await list(c);return out}
async function importAll(json){
  // Claude 아티팩트에서 받은 백업(cfg가 객체 하나)과 이 파일 형식(cfg가 배열) 둘 다 받습니다.
  let n=0;
  if(json.cfg&&!Array.isArray(json.cfg)){await put('cfg','main',json.cfg);n++}
  for(const c of COLS){const L=json[c];if(!Array.isArray(L))continue;for(const d of L){if(!d||d.id==null)continue;await put(c,d.id,d);n++}}
  return n;
}
async function resetAll(){const d=await open();await new Promise((res,rej)=>{const t=d.transaction(['docs','files'],'readwrite');t.objectStore('docs').clear();t.objectStore('files').clear();t.oncomplete=res;t.onerror=()=>rej(t.error)});for(const c of COLS)changed(c)}

window.DB={mode:'local-test',get,list,put,update,delete:del,watch,watchDoc,files,auth,mail,ai,exportAll,importAll,resetAll};
})();
