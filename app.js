{
const $=q=>document.querySelector(q);
const $$=q=>[...document.querySelectorAll(q)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const str=(v,n)=>String(v??'').slice(0,n);
const p2=n=>String(n).padStart(2,'0');
const T=()=>Date.now();
const fd=ms=>{const d=new Date(ms);return`${d.getMonth()+1}.${p2(d.getDate())}`};
const fy=ms=>{const d=new Date(ms);return`${d.getFullYear()}.${p2(d.getMonth()+1)}.${p2(d.getDate())}`};
const ft=ms=>{const d=new Date(ms);return`${fd(ms)} ${p2(d.getHours())}:${p2(d.getMinutes())}`};
const today=()=>{const d=new Date();return`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`};
const rid=()=>Math.random().toString(36).slice(2,6).toUpperCase();
const newId=p=>{const d=new Date();return`${p}-${String(d.getFullYear()).slice(2)}${p2(d.getMonth()+1)}${p2(d.getDate())}-${rid()}`};
const safeName=s=>String(s).replace(/[^\p{L}\p{N} ._-]/gu,'').replace(/\s+/g,' ').trim().slice(0,90)||'file';

/* ---------- 저장소 연결 (모든 저장은 db.js의 DB를 거칩니다) ---------- */
const docRef=(col,id)=>({get:()=>DB.get(col,id),set:d=>DB.put(col,id,d),update:d=>DB.update(col,id,d),delete:()=>DB.delete(col,id)});
/* 저장된 사진·도장·로고: <img data-fid="파일id">로 그리면 아래에서 실제 주소를 채웁니다 */
const fileImg=(el,id)=>DB.files.url(id).then(u=>{if(!el.dataset.fid||el.dataset.fid===id)el.src=u}).catch(()=>{});
new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes){if(n.nodeType!==1)continue;const L=n.matches('img[data-fid]')?[n]:[];L.push(...n.querySelectorAll('img[data-fid]'));for(const el of L)if(!el.getAttribute('src'))fileImg(el,el.dataset.fid)}}).observe(document.documentElement,{childList:true,subtree:true});
async function dlSave({filename,data}){const type=/\.html?$/i.test(filename)?'text/html;charset=utf-8':/\.json$/i.test(filename)?'application/json':/\.csv$/i.test(filename)?'text/csv;charset=utf-8':'';const b=data instanceof Blob?data:new Blob([data],type?{type}:{});const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}

/* ---------- 기준 정보 ---------- */
const ROLE={admin:'본사 관리자',writer:'작성(품질·공사)',qa:'품질팀장',pm:'현장소장',sup:'감리',vendor:'협력업체'};
/* 상태 색은 신호등 4가지만 씁니다: tr 빨강(부적합·보완) / ty 노랑(입력 대기) / tg 초록(진행 중·그 밖의 구분) / tb 파랑(적합·승인·완료) */
const ST={req:['서류 제출 대기','ty'],ai:['승인요청 (AI 검토)','tg'],review:['원청 작성자 검토','tg'],fix:['부적합·보완 요청','tr'],qa:['품질팀장 검토','tg'],pm:['현장소장 승인','tg'],ready:['원청 승인 (감리 제출 대기)','tg'],sup:['감리 검토 대기','tg'],done:['감리 승인','tb'],cond:['감리 조건부 승인','tb']};
const STEPS=['계약·자재 등록','업체 제출','AI 1차 검토','원청 작성','품질팀장 검토','현장소장 승인','감리 결재'];
const SIDX={req:1,ai:2,review:3,fix:3,qa:4,pm:5,ready:6,sup:6,done:7,cond:7};
/* 반입검수 흐름: 반입 예정(노랑) → 반입일 송장 검증(초록, 하역·포장 사진) → 검수요청(원청→감리) → 원청·감리 합동 검수 → 검수승인 → 승인(감리→원청) */
const IST={plan:['반입 예정','ty'],inv:['송장 검증','tg'],req:['검수요청','tg'],pass:['검수승인','tg'],ok:['승인','tb'],ng:['부적합','tr']};
const ISTEPS=[['plan','반입 예정'],['inv','송장 검증'],['req','검수요청 (원청→감리)'],['pass','합동 검수 · 검수승인'],['ok','승인 (감리→원청)']];
const IIDX={plan:0,inv:1,req:2,pass:3,ok:4,ng:-1};
/* 반입 예정일이 되면 송장 검증으로. 옛 단계(하역·포장, 원청 단독 규격 확인)는 송장 검증으로 합침 */
const normQ=q=>{if(q.stage==='pack'||q.stage==='spec')q.stage='inv';if(q.stage==='plan'&&q.date&&q.date<=today())q.stage='inv';return q};
const normM=m=>{if(Array.isArray(m.reqs))m.reqs=m.reqs.map(q=>normQ({...q}));return m};
const tmrw=()=>{const d=new Date();d.setDate(d.getDate()+1);return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const SITE_URL=location.href.split('#')[0];
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AIC={'적합':'tb','보완':'tr','누락':'tr','확인필요':'ty','부적합':'tr'};
/* 시범 운영: 수송동 아크로 현장, 협력사 3곳, 2027년 2월 시작 (협력사 이름은 db.js 테스트 계정과 같게) */
const PILOT={site:'수송동 아크로',vendors:['우진내장','동해레미콘','청명유리'],start:'2027년 2월'};
const DEF_TRADES=['가설공사','토공사','철근콘크리트공사','철골공사','조적공사','미장공사','방수공사','단열공사','타일공사','석공사','목공사','금속공사','창호공사','유리공사','지붕·홈통공사','수장공사','도장공사','주방가구공사','기계설비공사','전기공사','정보통신공사','소방공사','조경공사','부대토목공사'];
const DEF_CHK=[{k:'사업자등록증',d:'상호·대표자가 제출 업체와 같은지'},{k:'납세증명서',d:'국세·지방세 완납, 발급일 기준 유효기간 이내'},{k:'공장등록증',d:'제조업체인 경우 공장 소재지·품목 확인'},{k:'KS·인증서',d:'인증 유효기간, 인증 품목과 규격 일치'},{k:'시험성적서',d:'공인시험기관 발행, 설계·시방 기준 충족, 시험일 6개월 이내'},{k:'납품실적증명',d:'최근 3년 유사 현장 납품 실적'},{k:'제품사양·카탈로그',d:'설계 규격·품번과 일치'}];
const PDFJS='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFW='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const JSZIP='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
const MIME={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif'};

const digits=v=>String(v||'').replace(/\D/g,'');
const fmtBiz=v=>{const d=digits(v).slice(0,10);return d.length<4?d:d.length<6?d.slice(0,3)+'-'+d.slice(3):d.slice(0,3)+'-'+d.slice(3,5)+'-'+d.slice(5)};
const bizOK=v=>{const d=digits(v);if(d.length!==10)return false;const k=[1,3,7,1,3,7,1,3,5];let t=0;for(let i=0;i<9;i++)t+=k[i]*+d[i];t+=Math.floor(5*+d[8]/10);return(10-t%10)%10===+d[9]};
const fmtTel=v=>{const d=digits(v).slice(0,11),a=d.startsWith('02')?2:3;if(d.length<=a)return d;const r=d.slice(a);if(r.length<=3)return d.slice(0,a)+'-'+r;const m=r.length===8?4:3;return d.slice(0,a)+'-'+r.slice(0,m)+'-'+r.slice(m)};
const HELP={'c-vname':'처음 계약하는 업체면 이름만 적으면 함께 등록됩니다. 이미 등록된 업체는 목록에서 고릅니다','n-loc':'감리원이 검수하러 올 위치입니다. 요청서의 검수 위치 칸에 들어갑니다','sv-pn':'계약서상 정식 공사명입니다. 모든 감리 제출 서류의 공사명 칸에 들어갑니다','sv-an':'서류의 발신자와 서명란에 들어갑니다','sv-at':'예: 현장소장, 현장대리인','sv-co':'감리(건설사업관리) 회사 이름입니다','sv-tel':'숫자만 치면 하이픈이 들어갑니다','c-email':'협력업체에서 정보를 입력할 담당자의 메일입니다. 계약 완료 때 안내 메일이 이 주소로 갑니다','i-find':'업체명 일부나 사업자등록번호로 찾습니다','i-kind':'자재 이름만 적습니다. 예: 레미콘, 이형철근','i-due':'달력에서 고릅니다. 첫 반입 예정일입니다','i-sd':'설계도서·시방서에 적힌 기준 규격입니다','i-si':'실제로 반입할 제품의 규격입니다. AI가 설계 기준과 비교합니다','i-mk':'제조·공급하는 회사입니다. 자재업체가 같으면 서류를 한 번에 냅니다','i-mc':'자재업체 쪽 담당자 이름입니다','i-mp':'숫자만 치면 하이픈이 들어갑니다','su-co':'회사 정식 명칭을 적습니다. 예: 한빛건설','su-sites':'현장 이름을 한 줄에 하나씩 적습니다. 시범 운영이면 한 곳만 적어도 됩니다','su-tr':'쉼표(,)로 구분합니다. 나중에 관리 화면에서 넣고 뺄 수 있습니다',
'j-vendor':'협력업체 탭에 등록된 업체명과 똑같이 적어야 우리 회사로 연결됩니다','j-note':'예: 품질담당 010-1234-5678. 관리자가 승인할 때 참고합니다',
'f-mat':'자재 이름만 적습니다. 예: 레미콘, 이형철근','f-spec':'설계도서의 규격·품번을 적습니다. 예: 25-24-150, SD500 D13','f-vendor':'자재를 납품하는 업체명입니다','f-due':'달력에서 고릅니다. 모르면 비워 둡니다','f-std':'AI가 시험성적서 값과 비교할 기준입니다. 예: 압축강도 24MPa 이상, KS F 4009',
'c-find':'숫자만 쳐도 하이픈(-)이 자동으로 들어갑니다. 업체명 일부로도 찾을 수 있습니다','c-name':'계약서 제목을 짧게 적습니다. 예: 골조 레미콘 납품','c-date':'달력에서 고릅니다','c-dl':'업체가 공급원 승인서류를 내야 하는 날입니다. 요청 메일에 함께 적힙니다','c-std':'선택 사항입니다. 적으면 AI 검토에 쓰입니다. 예: 압축강도 24MPa 이상',
'nv-name':'사업자등록증에 적힌 상호를 적습니다',
'v-name':'사업자등록증에 적힌 상호를 적습니다','v-biz':'숫자 10자리만 치면 하이픈(-)이 자동으로 들어가고, 번호가 맞는지 확인합니다','v-memo':'선택 사항입니다. 예: 공장 위치, 납품 조건',
'm-co':'화면 위쪽과 메일에 쓰이는 회사 이름입니다','m-site':'새 현장 이름을 적고 넣기를 누릅니다','m-trade':'예: 승강기공사. 이미 있는 공종은 넣을 수 없습니다','ck-k':'AI가 확인할 서류 이름입니다. 예: 품질관리계획서','ck-d':'AI가 판정할 때 볼 기준입니다. 예: 현장명·품목 일치',
'memo':'적은 내용은 이력에 남고, 보완 요청이면 업체 화면에 그대로 보입니다','refile':'PDF·사진·ZIP을 여러 개 고를 수 있습니다. 한글(HWP)·엑셀은 PDF로 바꿔 올립니다','r-std':'원청이 적어 두면 AI가 시험값과 비교합니다','replyfile':'감리 회신 공문을 PDF나 사진으로 올립니다',
'q-date':'달력에서 고릅니다','q-qty':'숫자와 단위를 함께 적습니다. 예: 120 m³, 24 ton','q-note':'예: 로트 번호, 차량번호 12가3456','q-file':'송장이나 시험성적서가 있으면 올립니다',
'n-mat':'승인자재 대장에 있는 자재만 고를 수 있습니다','n-date':'달력에서 고릅니다','n-qty':'숫자와 단위를 함께 적습니다. 예: 120 m³','n-note':'예: 로트 번호, 차량번호 12가3456',
'rq':'자재명, 업체명, 현장, 요청번호 일부를 적으면 바로 걸러집니다','rq2':'자재명, 업체명, 규격 일부를 적습니다','mq':'자재명이나 업체명 일부를 적습니다','ilq':'자재, 업체, 메모 일부를 적습니다'};
function addHelp(root){for(const [id,t] of Object.entries(HELP)){const e=root.querySelector('#'+CSS.escape(id));if(!e||e.dataset.h||e.type==='hidden')continue;e.dataset.h=1;const h=document.createElement('small');h.className='help';h.textContent=t;(e.closest('.drop,.cam')||e).after(h)}}

/* ---------- 상태 ---------- */
const A={stamps:[],supv:[],sf:null,fb:[],items:[],itf:null,ivid:'',iq:'',cf:null,vf:null,rstage:'',vq:'',vendors:[],vsel:'',mcp:null,contracts:[],db:null,user:null,assets:null,sample:null,dl:null,me:null,uid:null,owner:false,cfg:undefined,subs:[],mats:[],joins:[],myJoin:undefined,site:'all',rf:'act',q:'',trade:'all',mf:'all',mq:'',files:[],skipped:[],refiles:[],sheet:null,sheetVer:'',memo:{},painted:'',jedit:false,conf:'',err:'',busy:'',fold:{}};
A.rf='act';try{A.site=localStorage.getItem('jo_site')||'all'}catch(e){}

const mem=()=>{if(A.owner)return{...(A.cfg?.members?.[A.uid]||{}),role:'admin',sites:[]};return A.cfg?.members?.[A.uid]||null};
const R=()=>mem()?.role;
const siteOK=id=>{const m=mem();return!!m&&(!m.sites?.length||m.sites.includes(id))};
const mySites=()=>(A.cfg?.sites||[]).filter(s=>siteOK(s.id));
const sname=id=>(A.cfg?.sites||[]).find(s=>s.id===id)?.name||'삭제된 현장';
const inSite=x=>siteOK(x.site)&&(A.site==='all'||x.site===A.site);
const vis=()=>{const m=mem();if(!m)return[];return A.subs.filter(s=>inSite(s)&&(m.role!=='vendor'||s.vendor===m.vendor)&&(m.role!=='sup'||['sup','done','cond'].includes(s.stage)))};
const visM=()=>{const m=mem();if(!m)return[];return A.mats.filter(x=>inSite(x)&&(m.role!=='vendor'||x.vendor===m.vendor))};
const trades=()=>A.cfg?.trades?.length?A.cfg.trades:DEF_TRADES;
function canAct(s){const m=mem();if(!m)return false;const r=m.role,ad=r==='admin',own=r==='vendor'&&s.vendor===m.vendor;
 switch(s.stage){case'req':return ad||r==='writer'||own;case'ai':return ad||r==='writer'||own;case'review':case'ready':return ad||r==='writer';case'fix':return ad||r==='writer'||own;case'qa':return ad||r==='qa';case'pm':return ad||r==='pm';case'sup':return s.supMode==='offline'?(ad||r==='writer'):(ad||r==='sup')}return false}
const reqs=m=>Array.isArray(m.reqs)?m.reqs:[];
const isW=()=>['admin','writer','qa','pm'].includes(R());
const isOwnV=m=>R()==='vendor'&&m.vendor===mem()?.vendor;
/* 송장 검증: 원청·해당 업체 / 합동 검수(검수요청 단계): 원청·감리 / 최종 승인(검수승인 단계): 감리 (감리 회신 방식이면 원청 작성자도) */
function canInsp(m,q){const r=R();if(q.stage==='inv')return isW()||isOwnV(m);if(q.stage==='req')return isW()||r==='sup';if(q.stage==='pass')return r==='admin'||r==='sup'||(r==='writer'&&q.supMode!=='online');return false}
const todoSubs=()=>vis().filter(canAct);
const todoInsp=()=>{const o=[];for(const m of visM())for(const q of reqs(m))if(canInsp(m,q))o.push([m,q]);return o};
const canRec=()=>['admin','writer','qa','pm','vendor'].includes(R());
const canSubmit=()=>['admin','writer','vendor'].includes(R());
/* cv: 색 변수 묶음 (노랑은 글자색을 진하게 따로 씀) · tpill: 라벨은 부르는 쪽에서 esc 처리 */
const cv=c=>`--c:var(--${c});--ci:var(--${c}i,var(--${c}));--cf:var(--${c}f,#fff)`;
const tpill=(l,c)=>`<span class="pill" style="${cv(c)}">${l}</span>`;
const aic=v=>v==='적합'?'tb':['부적합','보완','누락'].includes(v)?'tr':'ty';
const tlegend=()=>`<span class="tleg"><span style="--c:var(--tr)">부적합·보완</span><span style="--c:var(--ty)">입력·반입 대기</span><span style="--c:var(--tg)">진행 중</span><span style="--c:var(--tb)">적합·승인·완료</span></span>`;
const pill=st=>ST[st]?tpill(ST[st][0],ST[st][1]):'';
const ipill=st=>IST[st]?tpill(IST[st][0],IST[st][1]):'';
const nm=uid=>uid?`<span class="nm" data-uid="${esc(uid)}">사용자</span>`:'';
async function names(){if(!A.user)return;const els=$$('[data-uid]');if(!els.length)return;const ids=[...new Set(els.map(e=>e.dataset.uid))];let ps;try{ps=await A.user.profiles(ids)}catch(e){return}
 for(const e of els){const p=ps[e.dataset.uid];if(!p)continue;if(e.tagName==='IMG')e.src=p.avatarUrl;else e.textContent=p.name||(p.isMe?'나':'사용자')}}
let tt;const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2800)};
const dbErr=e=>e?.code==='invalid_argument'?'저장 권한이 없습니다. 공유 설정에서 편집(기여자 이상) 권한이 필요합니다':e?.code==='quota_exceeded'?'저장 공간 한도에 도달했습니다':e?.code==='resource_exhausted'?'요청이 많습니다. 잠시 후 다시 시도해 주세요':'저장하지 못했습니다. 다시 시도해 주세요';
const aiErr=e=>({not_granted:'Claude 사용을 허용해야 AI 검토가 진행됩니다',sampling_disabled:'이 계정에서는 AI 검토를 쓸 수 없습니다',rate_limited:'AI 사용 한도에 걸렸습니다. 잠시 후 다시 시도해 주세요',invalid_json:'AI 응답을 해석하지 못했습니다. 다시 시도해 주세요',prompt_too_large:'서류 분량이 너무 많습니다. 파일 수를 줄여 주세요',image_rejected:'이미지를 읽지 못했습니다',session_expired:'다시 로그인해 주세요',no_sample:'이 화면에서는 AI 검토를 쓸 수 없습니다'})[e?.code]||'AI 검토 중 오류가 났습니다. 다시 시도해 주세요';
const H=(act,text,note)=>({at:T(),uid:A.uid||'',role:R()||'',act,text,note:note||''});
function conn(t,c){const e=$('#conn');e.textContent=t;e.style.setProperty('--c',`var(--${c})`)}

/* ---------- 렌더 ---------- */
function paint(html,key){const ae=document.activeElement,id=ae&&ae.id,ss=ae&&ae.selectionStart,SPS='#view .split .tw,#view .sp-form',keep=A.painted===key?$$(SPS).map(e=>e.scrollTop):null;$('#view').innerHTML=html;A.painted=key;addHelp($('#view'));fitSplit();requestAnimationFrame(()=>fitSplit());if(keep)$$(SPS).forEach((e,i)=>{if(keep[i])e.scrollTop=keep[i]});
 if(id){const e=document.getElementById(id);if(e&&e!==document.body){e.focus();try{if(ss!=null)e.setSelectionRange(ss,ss)}catch(x){}}}names()}
const center=(t,l)=>`<div class="center card"><h1>${t}</h1><p class="lead">${l}</p></div>`;
/* 위 목록(고정) · 아래 작성창(스크롤) 구역 (2026-12-08). 넓은 화면에서 높이를 창에 맞추고 두 구역이 따로 스크롤. 목록은 접어서 작성창을 크게 봄 */
const spBtn=k=>{const s=!!(A.spShut||{})[k];return`<button class="btn sm sp-tg" data-act="sptg" data-v="${k}" aria-expanded="${!s}">${s?'목록 펼치기':'목록 접기'}</button>`};
const split=(k,top,form)=>form?`<div class="split${(A.spShut||{})[k]?' shut':''}"><div class="sp-top">${top}</div><div class="sp-form">${form}</div></div>`:top;
function fitSplit(){const e=$('#view .split');if(!e)return;const top=e.querySelector('.sp-top');if(top)top.style.maxHeight='';const on=innerWidth>900&&innerHeight>=560;e.classList.toggle('fit',on);if(!on)return;const tb=e.querySelector('.sp-top .tbar');if(tb)e.style.setProperty('--tbh',tb.offsetHeight+'px');const H=Math.max(380,innerHeight-(e.getBoundingClientRect().top+scrollY)-16);e.style.setProperty('--sph',H+'px');
 /* 위 목록 높이를 줄 경계에 맞춥니다: 화면 높이의 42% 안에서 마지막으로 다 보이는 줄까지. 글이 줄 중간에서 잘리지 않게 */
 const tw=top&&!e.classList.contains('shut')&&top.querySelector('.tw'),rows=tw?[...tw.querySelectorAll('tbody tr')]:[];if(!rows.length)return;
 const cap=H*.42,ext=tw.offsetHeight-tw.clientHeight;if(!e._ro&&window.ResizeObserver){const tbl=tw.querySelector('table');if(tbl){e._ro=new ResizeObserver(()=>requestAnimationFrame(fitSplit));e._ro.observe(tbl)}}
 if(tw.scrollHeight+ext<=cap){top.style.maxHeight='none';return}
 const y0=tw.getBoundingClientRect().top-tw.scrollTop,bs=rows.map(r=>r.getBoundingClientRect().bottom-y0);let k=bs.filter(b=>b<=cap).length;if(k<2&&bs.length>1&&bs[1]<=H*.5)k=2;
 top.style.maxHeight=Math.ceil(bs[Math.max(1,k)-1]+ext-tw.clientTop)+'px'}
addEventListener('resize',()=>fitSplit());document.fonts?.ready.then(()=>fitSplit());addEventListener('load',()=>fitSplit());
const VIEWS={supv:supvView,vendors:venView,contracts:conView,dashboard:dash,items:itemView,approvals:reqView,submit:submitView,register:regView,istat:matView,inspect:inspView,ilog:ilogView,manage:manage};
const ALIAS={requests:'approvals',materials:'istat'};
const isWon=()=>['admin','writer','qa','pm','sup'].includes(R());
const NAVR={writer:['dashboard','contracts','vendors','supv','items','approvals','submit','register','istat','inspect','ilog'],qa:['approvals','dashboard','inspect','register','istat','ilog','supv'],pm:['approvals','dashboard','inspect','register','istat','ilog','supv'],sup:['approvals','inspect','supv'],vendor:['dashboard','approvals','items','submit','register','istat','inspect','ilog','vendors']};
const navAllowed=v=>{const r=R();if(!r)return false;if(v==='manage')return A.owner;const L=NAVR[r];return!L||L.includes(v)};
const defView=()=>(NAVR[R()]||['dashboard'])[0];
const navOK=v=>navAllowed(v)&&navOK0(v);
const navOK0=v=>v==='supv'?R()!=='vendor':['vendors','contracts','items'].includes(v)?R()!=='sup':v==='manage'?A.owner:v==='submit'?canSubmit():true;
setInterval(()=>{let ch=false;for(const m of A.mats||[])for(const q of reqs(m))if(q.stage==='plan'&&q.date&&q.date<=today()){q.stage='inv';ch=true}if(ch){A.painted='';render()}},300000);
function render(){
 top();
 if(A.err&&!A.cfg)return paint(center('연결할 수 없습니다',esc(A.err)),'err');
 if(A.login)return loginView();
 if(A.cfg===undefined)return paint('<p class="lead">불러오는 중입니다.</p>','load');
 if(A.cfg===null)return A.owner?setup():A.painted==='wait'?null:paint(center('아직 준비 중인 작업공간입니다','본사 관리자가 회사와 현장 정보를 등록하면 사용할 수 있습니다. 테스트 중이면 <b>계정 바꾸기</b>를 눌러 <b>본사 관리자</b>로 들어가 작업공간을 먼저 만드세요.')+'<div class="center" style="margin-top:12px"><button class="btn pri" data-act="logout">계정 바꾸기</button></div>','wait');
 if(!mem())return DB.auth.test&&A.acct&&A.acct.role!=='admin'?paint('<p class="lead">계정을 준비하는 중입니다.</p>','prep'):join();
 const h0=location.hash.slice(1),h=ALIAS[h0]||h0,v=VIEWS[h]&&navOK(h)?h:defView();
 $$('#nav a').forEach(a=>a.setAttribute('aria-current',a.dataset.v===v?'page':'false'));
 VIEWS[v]();
 refreshSheet();
}
function top(){
 $('#coname').textContent=A.cfg?.company||'건설자재ON';
 const m=mem(),ss=m?mySites():[];
 if(A.site!=='all'&&!ss.some(s=>s.id===A.site))A.site='all';
 $('#site').innerHTML=`<option value="all">전체 현장${ss.length?` · ${ss.length}곳`:''}</option>`+ss.map(s=>`<option value="${esc(s.id)}" ${s.id===A.site?'selected':''}>${esc(s.name)}</option>`).join('');
 $('#sitef').hidden=!m||!A.cfg;$('#nav').hidden=!m||!A.cfg;
 $('#bdg').textContent=m?(todoSubs().length||''):'';{const b2=$('#bdg2');if(b2){b2.textContent=m?(todoInsp().length||''):'';b2.classList.toggle('red',!!(m&&isW()&&visM().some(x=>reqs(x).some(qAlarm))))}}
 {const da=$('[data-v=dashboard]'),lb=R()==='vendor'?'우리 회사 대시보드':'전사 대시보드';if(da&&da.lastChild.textContent!==lb)da.lastChild.textContent=lb}$('[data-v=manage]').hidden=!A.owner;$('[data-v=contracts]').hidden=!m||R()==='sup';$('[data-v=vendors]').hidden=!m||R()==='sup';$('[data-v=supv]').hidden=!m||R()==='vendor';{const lg=$('#colog'),id=A.cfg?.logo?.id;if(lg){lg.hidden=!id;if(id&&lg.dataset.id!==id){lg.dataset.id=id;fileImg(lg,id)}}}$('[data-v=items]').hidden=!m||R()==='sup';$('[data-v=submit]').hidden=!canSubmit();$$('#nav a').forEach(a=>{if(m&&!navOK(a.dataset.v))a.hidden=true});$$('#nav .ng-h').forEach(g=>{g.hidden=!g.nextElementSibling||[...g.parentElement.querySelectorAll(`a[data-g="${g.dataset.g}"]`)].every(a=>a.hidden)});
 {const wh=A.me?`<img src="${esc(A.me.avatarUrl)}" alt=""><div style="flex:1"><b>${esc(A.me.name||'나')}</b><small>${esc(m?ROLE[m.role]+(m.vendor?' · '+m.vendor:''):'승인 대기')}</small></div><button class="btn sm" data-act="logout" title="다른 계정으로 들어가기">계정 바꾸기</button>`:'';if($('#whome').dataset.h!==wh){$('#whome').dataset.h=wh;$('#whome').innerHTML=wh}}
 $('#obbtn').hidden=!A.me||!A.mcp?.test;
}

/* ---------- 초기 설정 / 사용 신청 ---------- */
function setup(){if(A.painted==='setup')return;paint(`<div class="center"><h1>회사 작업공간 만들기</h1><p class="lead" style="margin-bottom:18px">처음 한 번만 설정합니다. 현장과 공종은 나중에 관리 화면에서 넣고 뺄 수 있습니다.</p>
<div class="hint" style="margin-bottom:14px"><b>시범 운영</b> ${esc(PILOT.site)} 현장 · 협력사 ${PILOT.vendors.length}곳(${esc(PILOT.vendors.join(', '))}) · ${esc(PILOT.start)} 시작. 협력사 3곳은 로그인 화면에 테스트 계정이 있습니다</div>
<div class="card"><div class="fg">
<div class="w"><label for="su-co">건설사 이름</label><input id="su-co" placeholder="예: 한빛건설"></div>
<div class="w"><label for="su-sites">현장 (한 줄에 하나)</label><textarea id="su-sites" rows="3" placeholder="예: ${esc(PILOT.site)}">${esc(PILOT.site)}</textarea></div>
<div class="w"><label for="su-tr">공종 (주택 기본 공종, 쉼표로 구분해 고치기)</label><textarea id="su-tr" rows="4">${DEF_TRADES.join(', ')}</textarea></div>
<label class="w" style="display:flex;gap:10px;align-items:center;color:var(--ink);font-size:15px;font-weight:400"><input type="checkbox" id="su-demo" checked> 예시 데이터(협력사 3곳의 계약·승인·검수)를 함께 넣어 화면 살펴보기 (관리에서 한 번에 지울 수 있음)</label>
</div><div class="btns"><button class="btn pri" data-act="setup">작업공간 만들기</button></div></div></div>`,'setup')}
async function doSetup(b){
 const co=$('#su-co').value.trim(),sl=$('#su-sites').value.split('\n').map(s=>s.trim()).filter(Boolean),tr=$('#su-tr').value.split(/[,\n]/).map(s=>s.trim()).filter(Boolean);
 if(!co)return toast('건설사 이름을 적어 주세요');if(!sl.length)return toast('현장을 하나 이상 적어 주세요');
 b.disabled=true;const cfg={company:co,sites:sl.map(n=>({id:'s'+rid()+rid(),name:n})),trades:[...new Set(tr)],checklist:DEF_CHK,members:{},createdAt:T()};
 try{await docRef('cfg','main').set(cfg);if($('#su-demo').checked){toast('예시 데이터를 넣는 중입니다');await seedDemo(cfg)}toast('작업공간을 만들었습니다');A.painted=''}catch(e){b.disabled=false;toast(dbErr(e))}
}
function join(){
 if(!A.uid)return paint(center('사용자를 확인할 수 없습니다','로그인 화면에서 계정을 골라 들어와 주세요.'),'nouid');
 const j=A.myJoin;if(j===undefined)return paint('<p class="lead">불러오는 중입니다.</p>','jl');
 const key='join'+(j?'p':'n')+(A.jedit?'e':'');if(A.painted===key)return;
 if(j&&!A.jedit)return paint(`<div class="center"><h1>사용 신청을 보냈습니다</h1><p class="lead" style="margin-bottom:18px">${esc(A.cfg.company)} 관리자가 승인하면 바로 사용할 수 있습니다.</p><div class="card"><div class="meta"><div><span>역할</span>${esc(ROLE[j.role]||'')}</div><div><span>소속 업체</span>${esc(j.vendor||'-')}</div><div style="grid-column:1/-1"><span>현장</span>${j.sites?.length?j.sites.map(id=>esc(sname(id))).join(', '):'전체 현장'}</div></div><button class="btn" data-act="jedit">신청 내용 고치기</button></div></div>`,key);
 const v=j||{role:'vendor',sites:[],vendor:'',note:''};
 paint(`<div class="center"><h1>${esc(A.cfg.company)} 건설자재ON 사용 신청</h1><p class="lead" style="margin-bottom:18px">역할과 현장을 고르면 관리자가 확인한 뒤 권한을 줍니다.</p><div class="card"><div class="fg">
 <div class="w"><span class="lb">역할</span><div class="seg2">${['vendor','writer','qa','pm','sup','admin'].map(r=>`<label><input type="radio" name="jrole" value="${r}" ${v.role===r?'checked':''}>${ROLE[r]}</label>`).join('')}</div></div>
 <div class="w"><span class="lb">현장 (본사 관리자는 비워 두면 전체)</span><div class="sitebox">${A.cfg.sites.map(s=>`<label><input type="checkbox" class="jsite" value="${esc(s.id)}" ${v.sites?.includes(s.id)?'checked':''}>${esc(s.name)}</label>`).join('')}</div></div>
 <div><label for="j-vendor">소속 업체명 (협력업체·감리단 필수)</label><input id="j-vendor" value="${esc(v.vendor)}" placeholder="예: 동해레미콘"></div>
 <div><label for="j-note">연락처·메모</label><input id="j-note" value="${esc(v.note)}" placeholder="예: 품질담당 010-0000-0000"></div>
 </div><div class="btns"><button class="btn pri" data-act="join">사용 신청</button></div></div></div>`,key);
}
async function doJoin(b){const role=$('input[name=jrole]:checked')?.value,sites=$$('.jsite:checked').map(x=>x.value),vendor=$('#j-vendor').value.trim(),note=$('#j-note').value.trim();
 if(!role)return toast('역할을 골라 주세요');if(role!=='admin'&&!sites.length)return toast('현장을 하나 이상 골라 주세요');if(['vendor','sup'].includes(role)&&!vendor)return toast('소속 업체명을 적어 주세요');
 b.disabled=true;try{await docRef('joins',A.uid).set({role,sites,vendor,note,at:T()});A.jedit=false;A.painted='';toast('사용 신청을 보냈습니다')}catch(e){b.disabled=false;toast(dbErr(e))}}

/* ---------- 대시보드 ---------- */
/* 업체 대시보드: 계약 → 자재 등록 → 서류 제출 → 공급원 승인 → 반입 → 검수 순서로 우리 회사 건수와 할 일을 보여 줌 */
function venDash(){
 const m=mem(),V=m.vendor||'',subs=vis(),mats=visM();
 const cs=A.contracts.filter(c=>inSite(c)&&c.status==='done'&&c.vendor===V);
 const its=A.items.filter(i=>i.vendor===V&&inSite(i));
 const need=[];for(const c of cs)for(const t of (c.trades||[c.trade]).filter(Boolean))if(!its.some(i=>i.contractId===c.id&&i.trade===t))need.push({c,t});
 const S=st=>subs.filter(s=>st.includes(s.stage)),sReq=S(['req']),sFix=S(['fix']),sWip=S(['ai','review','qa','pm','ready','sup']),sFin=S(['done','cond']);
 const Q=[];for(const x of mats)for(const q of reqs(x))Q.push([x,q]);const qs=st=>Q.filter(([,q])=>st.includes(q.stage));
 const toPlan=mats.filter(x=>canStart(x)&&!reqs(x).some(q=>['plan','inv'].includes(q.stage))),qPlan=qs(['plan']),qInv=qs(['inv']),qJoint=qs(['req','pass']),qOk=qs(['ok']),qNg=qs(['ng']);
 const todoN=need.length+sReq.length+sFix.length+qInv.length,over=sReq.filter(s=>s.deadline&&s.deadline<today()).length;
 const step=(l,n,c,go,t)=>`<button class="s2${c==='tr'?' bad sep':''}" data-act="go" data-v="${go}" title="${esc(t)}" style="--c:var(--${c})"><span class="sl">${l}</span><b>${n}</b><small class="st">${t}</small></button>`;
 const li=(act,v,a,b,p,c)=>`<li><button data-act="${act}" data-v="${esc(v)}"><span>${a} <small>${b}</small></span>${p}<small>${c}</small></button></li>`;
 const todo=[...sFix.map(s=>li('open',s.id,esc(s.mat||s.maker||'자재'),esc(s.maker||''),pill('fix'),`${esc(sname(s.site))} · ${esc(s.trade)}${s.fixNote?' · '+esc(s.fixNote.slice(0,50)):''}`)),
  ...need.map(({c,t})=>li('go','#items',esc(t)+' 자재 등록',esc(c.name||''),tpill('자재 등록 필요','ty'),`${esc(sname(c.site))} · 기한 ${esc(c.deadline||'-')}`)),
  ...sReq.sort((a,b)=>(a.deadline||'9').localeCompare(b.deadline||'9')).map(s=>{const o=s.deadline&&s.deadline<today();return li('open',s.id,esc(s.mat||s.maker||'자재'),esc(s.maker||''),pill('req'),`${esc(sname(s.site))} · ${esc(s.trade)} · <span style="color:var(--${o?'tr':'mut'})">기한 ${esc(s.deadline||'-')}${o?' 지남':''}</span>`)}),
  ...qInv.map(([x,q])=>li('openq',x.id+'|'+q.id,esc(x.name)+' 송장·사진 올리기',esc(q.qty||''),qpill(q),`${esc(sname(x.site))} · 반입 ${esc(q.date||'')}`))];
 const wip=[...sWip.map(s=>li('open',s.id,esc(s.mat||s.maker||'자재'),esc(s.maker||''),pill(s.stage),`${esc(sname(s.site))} · ${esc(s.trade)}`)),...qJoint.map(([x,q])=>li('openq',x.id+'|'+q.id,esc(x.name)+' 검수',esc(q.qty||''),ipill(q.stage),`${esc(sname(x.site))} · 반입 ${esc(q.date||'')}`))];
 paint(`<div class="ph"><div><h1>${esc(V||'우리 회사')} 할 일</h1><p class="lead">계약 → 자재 등록 → 서류 제출 → 공급원 승인 → 자재 반입 → 검수 순서입니다 · ${fy(T())} 현재</p></div>${sReq.length+sFix.length?'<a class="btn pri" href="#submit">서류 제출하기</a>':need.length?'<a class="btn pri" href="#items">자재 등록하기</a>':''}</div>
 <div class="kpis">
  <div class="k hot"><span style="--c:var(--ty)">지금 해야 할 일</span><b>${todoN}</b><small>${over?`제출 기한 지남 ${over}건`:'자재 등록 · 서류 제출 · 보완 · 송장'}</small></div>
  <div class="k"><span style="--c:var(--tg)">공급원 승인 대기</span><b>${sWip.length}</b><small>원청·감리 검토 중</small></div>
  <div class="k"><span style="--c:var(--ty)">자재 반입 대기</span><b>${toPlan.length+qPlan.length}</b><small>반입 계획 전 ${toPlan.length} · 반입 예정 ${qPlan.length}</small></div>
  <div class="k"><span style="--c:var(--tg)">검수 대기</span><b>${qInv.length+qJoint.length}</b><small>송장 검증 ${qInv.length} · 합동 검수 ${qJoint.length}</small></div>
  <div class="k"><span style="--c:var(--tb)">승인 자재</span><b>${mats.length}</b><small>검수 완료 ${qOk.length}건</small></div>
 </div>
 <div class="flow">
  <div class="grp"><div class="gh"><span class="tag0">1</span><h2>공급원 승인 단계</h2><span class="tot">계약 ${cs.length}건 · 등록 자재 ${its.length}종 · 칸을 누르면 해당 화면으로 갑니다</span></div><div class="steps2" style="--n:5">
   ${step('자재 등록 필요',need.length,'ty','#items','계약 공종 중 자재를 아직 넣지 않은 곳')}${step('서류 제출 대기',sReq.length,'ty','#submit','자재업체별로 승인서류를 올릴 건')}${step('원청·감리 검토 중',sWip.length,'tg','#approvals','AI 검토 → 원청 결재 → 감리 결재')}${step('승인 완료',sFin.length,'tb','#register','감리 승인 (조건부 포함)')}${step('보완 필요',sFix.length,'tr','#submit','보완 서류를 다시 올릴 건')}</div></div>
  <div class="grp"><div class="gh"><span class="tag0">2</span><h2>반입 검수 단계</h2><span class="tot">승인 자재 ${mats.length}종</span></div><div class="steps2" style="--n:5">
   ${step('반입 계획 전',toPlan.length,'ty','#istat','승인됐고 반입 계획을 아직 넣지 않은 자재')}${step('반입 예정',qPlan.length,'ty','#inspect','반입일이 되면 송장 검증으로 넘어감')}${step('검수 진행 중',qInv.length+qJoint.length,'tg','#inspect','송장 검증 → 원청·감리 합동 검수')}${step('검수 완료',qOk.length,'tb','#ilog','감리 승인')}${step('부적합',qNg.length,'tr','#ilog','검수 부적합')}</div></div>
 </div>
 <div class="mlegend" style="margin-top:14px">${tlegend()}</div>
 ${!cs.length?`<div class="card"><h2>시작하기</h2><p class="note">원청이 계약을 완료하면 계약 공종이 생기고, 자재 등록 메뉴에서 자재를 넣을 수 있습니다.</p></div>`:''}
 <div class="g2">
  <div class="card"><div class="ch"><h2>지금 해야 할 일</h2><span class="note" style="margin:0">${todo.length}건</span></div>${todo.length?`<ul class="todo">${todo.join('')}</ul>`:'<p class="note">지금 할 일이 없습니다</p>'}</div>
  <div class="card"><div class="ch"><h2>원청·감리 처리 중</h2><span class="note" style="margin:0">${wip.length}건</span></div>${wip.length?`<ul class="todo">${wip.slice(0,8).join('')}</ul>${wip.length>8?'<a class="lk" href="#approvals">모두 보기</a>':''}`:'<p class="note">기다리는 건이 없습니다</p>'}</div>
 </div>`,'vdash');
}
function dash(){
 if(R()==='vendor')return venDash();
 const subs=vis(),mats=visM(),allQ=mats.flatMap(m=>reqs(m).map(q=>({...q,m})));
 const c=(...st)=>subs.filter(s=>st.includes(s.stage)).length,ci=st=>allQ.filter(q=>q.stage===st).length;
 const G1=G1of(subs);
 const G2=G2of(mats);
 const t1=subs.length,t2=allQ.length,nbad=subs.filter(s=>g1(s).bad).length;
 const ap=mats.filter(m=>m.appr==='승인').length,cd=mats.filter(m=>m.appr==='조건부').length;
 const fin=subs.filter(s=>s.doneAt&&s.createdAt),avg=fin.length?(fin.reduce((t,s)=>t+(s.doneAt-s.createdAt),0)/fin.length/864e5):null;
 const ng=ci('ng'),ngRate=t2?ng/t2*100:0,mine=todoSubs().length+todoInsp().length;
 const where=A.site==='all'?`${A.cfg.company} 전체 ${mySites().length}개 현장`:sname(A.site);
 const title=t1+t2===0?'아직 접수된 승인 요청이 없습니다':`감리 검토 대기 ${c('sup')}건, 검수 부적합 ${ng}건`;
 const sd=mySites().filter(s=>A.site==='all'||s.id===A.site).map(s=>{const m=mats.filter(x=>x.site===s.id),q=m.flatMap(reqs);return{id:s.id,n:s.name,a:m.filter(x=>x.appr==='승인').length,c:m.filter(x=>x.appr==='조건부').length,p:subs.filter(x=>x.site===s.id&&!['done','cond'].includes(x.stage)).length,r:q.length,g:q.filter(x=>x.stage==='ng').length}});
 const smx=Math.max(1,...sd.map(x=>x.a+x.c));
 const td={};for(const m of mats)td[m.trade]=(td[m.trade]||0)+1;const tdat=Object.entries(td).sort((a,b)=>b[1]-a[1]).slice(0,10),tmx=Math.max(1,...tdat.map(x=>x[1]));
 const tl=[...todoSubs().map(s=>({t:'s',id:s.id,a:s.mat,b:s.vendor,st:spill(s),c:`${sname(s.site)} · ${s.no||s.id}`,at:s.updatedAt||0})),...todoInsp().map(([m,q])=>({t:'q',id:m.id+'|'+q.id,a:m.name+' 검수',b:q.qty||'',st:qpill(q),c:`${sname(m.site)} · ${q.date||''}`,at:q.alarm?9e15:(q.at||0)}))].sort((a,b)=>b.at-a.at).slice(0,7);
 const alarms=isW()?allQ.filter(qAlarm):[];
 paint(`<div class="ph"><div><h1>${esc(title)}</h1><p class="lead">${esc(where)} · ${fy(T())} 현재</p></div>${canSubmit()?'<a class="btn pri" href="#submit">새 승인 요청</a>':''}</div>
 ${alarms.length?`<div class="alarm"><b>송장 부적합 알림 ${alarms.length}건</b> AI가 업체 송장이 승인 내용과 다르다고 판정했습니다. <a href="#inspect">자재검수에서 확인</a></div>`:''}
 <div class="kpis">
  <div class="k hot"><span style="--c:var(--ty)">내 처리 대기</span><b>${mine}</b><small>${esc(ROLE[R()])} 기준</small></div>
  <div class="k"><span style="--c:var(--tb)">승인 자재</span><b>${ap}</b><small>조건부 ${cd}품목 별도</small></div>
  <div class="k"><span style="--c:var(--tg)">반입 검수 요청</span><b>${t2}</b><small>누적 건수</small></div>
  <div class="k"><span style="--c:var(--tr)">검수 부적합률</span><b>${ngRate.toFixed(1)}%</b><small>${ng}건 / ${t2}건</small></div>
  <div class="k"><span style="--c:var(--mut)">평균 승인 소요</span><b>${avg==null?'-':avg.toFixed(1)+'일'}</b><small>제출부터 감리 승인까지</small></div>
 </div>
 <div class="flow">
  <div class="grp"><div class="gh"><span class="tag0">1</span><h2>공급원 승인 단계</h2><span class="tot">전체 <b>${t1}</b>건 · 부적합·보완 <b style="color:var(--tr)">${nbad}</b>건 · 제출 기한 지남 <b style="color:var(--tr)">${subs.filter(s=>s.stage==='req'&&s.deadline&&s.deadline<today()).length}</b>건</span></div>${stepRow(G1,'st')}${waitBox(W1of(subs),1)}</div>
  <div class="grp"><div class="gh"><span class="tag0">2</span><h2>반입검수 단계</h2><span class="tot">반입 예정 <b>${ci('plan')}</b>건 · 송장 검증 <b>${ci('inv')}</b>건 · 감리 처리 대기 <b>${ci('req')+ci('pass')}</b>건</span></div>${stepRow(G2,'ist')}${waitBox(W2of(mats),2)}</div>
 </div>
 ${t1+t2===0?`<div class="card"><h2>시작하기</h2><p class="note">계약 현황에서 계약을 완료하고, 협력업체 계정이 자재를 등록해 승인서류를 올리면 이곳이 채워집니다. 관리 화면에서 예시 데이터를 넣으면 바로 살펴볼 수 있습니다.</p></div>`:''}
 <div class="g2">
  <div class="card"><div class="ch"><div><h2>현장별 현황</h2><p class="note" style="margin:2px 0 0">행을 누르면 그 현장만 봅니다</p></div><div class="leg"><span style="--c:var(--tb)">승인</span><span style="--c:var(--tb2)">조건부</span></div></div>
   <div class="srow h"><span>현장</span><span>승인 품목</span><span class="r">진행</span><span class="r">검수</span><span class="r">부적합</span><span class="r">부적합률</span></div>
   ${sd.map(x=>`<button class="srow" data-act="site" data-v="${esc(x.id)}"><span>${esc(x.n)}</span><span class="sb" title="승인 ${x.a}, 조건부 ${x.c}"><i style="width:${x.a/smx*100}%;background:var(--tb)"></i><i style="width:${x.c/smx*100}%;background:var(--tb2)"></i></span><span class="r num" data-l="진행">${x.p}</span><span class="r num" data-l="검수">${x.r}</span><span class="r num" data-l="부적합" style="color:${x.g?'var(--ng)':'inherit'}">${x.g}</span><span class="r num" data-l="부적합률">${x.r?(x.g/x.r*100).toFixed(1):'0.0'}%</span></button>`).join('')}
   <div style="margin-top:20px;border-top:1px solid var(--line);padding-top:8px">${fold('d-trade',`<h3>공종별 승인 품목</h3><span class="fnote">${Object.keys(td).length}개 공종 · ${mats.length}품목</span>`,
   tdat.length?`<div class="fun">${tdat.map(([t,n])=>`<div class="fr" style="--c:var(--ink)"><span style="font-size:13px">${esc(t)}</span><div class="bt"><i style="width:${n/tmx*100}%"></i></div><b>${n}</b></div>`).join('')}</div>`:'<p class="note">승인된 자재가 아직 없습니다</p>')}</div>
  </div>
  <div class="card"><div class="ch"><h2>내 처리 대기</h2><span class="note" style="margin:0">${mine}건</span></div>
   ${tl.length?`<ul class="todo">${tl.map(x=>`<li><button data-act="${x.t==='s'?'open':'openq'}" data-v="${esc(x.id)}"><span>${esc(x.a)} <small>${esc(x.b)}</small></span>${x.st}<small>${esc(x.c)}</small></button></li>`).join('')}</ul>`:'<p class="note">처리할 건이 없습니다</p>'}
  </div>
 </div>`,'dash');
}

/* ---------- 승인 요청 목록 ---------- */
function reqView(){
 if(R()==='vendor')return venReqView();
 const subs=vis(),mine=todoSubs().length,act=subs.filter(s=>!['done','cond'].includes(s.stage)).length,fin=subs.length-act;
 const seg=[['mine','내 처리 대기',mine],['act','진행 중',act],['fin','완료',fin],['all','전체',subs.length]];
 const stLab=A.rstage==='bad'?'모든 단계의 부적합·보완':A.rstage?(G1of(subs).find(g=>g.k===A.rstage.replace('!',''))?.l||'')+(A.rstage.endsWith('!')?' · 부적합·보완만':''):'';
 paint(`<div class="ph"><div><h1>공급원승인 현황</h1><p class="lead">서류 요청부터 감리 승인까지 모든 업체의 진행 상황입니다</p></div><div class="rowx">${(()=>{const n=isW()&&A.dl?vis().filter(s=>['ready','sup'].includes(s.stage)).length:0;return n?`<button class="btn" data-act="bulkreq" title="원청 결재를 마치고 감리 승인 전인 건을 한 문서로 내려받아 인쇄합니다">감리 보고용 양식 일괄 (${n}건)</button>`:''})()}${isW()&&A.dl&&vis().some(s=>s.ai)?'<button class="btn" data-act="aixlall" title="AI 1차 검토를 마친 건을 한 엑셀 파일에 건마다 시트 하나로 내려받습니다">AI 검토결과 엑셀</button>':''}${canSubmit()?'<a class="btn pri" href="#submit">서류 제출</a>':''}</div></div>
 ${pipe1()}
 <div class="tw"><div class="tbar"><div class="seg" role="tablist">${seg.map(x=>`<button role="tab" data-act="rf" data-v="${x[0]}" aria-selected="${!A.rstage&&A.rf===x[0]}">${x[1]} <b>${x[2]}</b></button>`).join('')}</div>
  ${stLab?`<span class="ftag">단계: ${esc(stLab)}<button data-act="rclear" aria-label="단계 필터 지우기">×</button></span>`:''}
  <input id="rq" type="search" placeholder="자재, 업체, 현장, 요청번호 찾기" value="${esc(A.q)}" aria-label="찾기"></div>
 <table class="tbl stack"><thead><tr><th>요청번호</th><th>자재</th><th>공급업체</th><th>현장 · 공종</th><th>차수</th><th>AI 1차 검토</th><th>상태</th><th class="r">갱신</th></tr></thead><tbody id="rtb"></tbody></table></div>`,'req');
 rtb();
}
function rtb(){const q=A.q.trim().toLowerCase(),mine=new Set(todoSubs().map(s=>s.id));
 const stg=A.rstage||null,rows=vis().filter(x=>(stg?(stg==='bad'?!!g1(x).bad:stIn(x,stg)):A.rf==='all'||(A.rf==='act'?!['done','cond'].includes(x.stage):A.rf==='fin'?['done','cond'].includes(x.stage):A.rf==='mine'?mine.has(x.id):x.stage===A.rf))&&(!q||[x.no,x.mat,x.vendor,sname(x.site),x.trade,x.spec].join(' ').toLowerCase().includes(q))).sort((a,b)=>(g1(b).bad?1:0)-(g1(a).bad?1:0)||(b.updatedAt||0)-(a.updatedAt||0));
 $('#rtb').innerHTML=rows.length?rows.map(x=>{const it=x.ai?.items||[],ok=it.filter(a=>a.status==='적합').length;
  return`<tr class="ck" data-act="open" data-v="${esc(x.id)}"><td class="id">${esc(x.no||x.id)}</td><td><b style="font-weight:500">${esc(x.mat)}</b>${x.spec?`<br><small style="color:var(--mut)">${esc(x.spec)}</small>`:''}</td><td>${esc(x.vendor)}</td><td>${esc(sname(x.site))}<br><small style="color:var(--mut)">${esc(x.trade)}</small></td><td class="num">${x.rev||1}차</td><td>${x.stage==='req'?`<span style="color:var(--${x.deadline&&x.deadline<today()?'ng':'mut'})">기한 ${esc(x.deadline||'-')}</span>`:x.ai?`<span class="sc" style="--c:var(--${x.ai.verdict==='적합'?'tb':'tr'})"><span class="bt"><i style="width:${it.length?ok/it.length*100:0}%"></i></span><span class="num">${ok}/${it.length}</span></span>`:'<span style="color:var(--mut)">검토 전</span>'}</td><td>${spill(x)}</td><td class="r num">${x.updatedAt?fd(x.updatedAt):''}</td></tr>`}).join(''):`<tr><td colspan="8" class="empty">조건에 맞는 요청이 없습니다</td></tr>`}

/* ---------- 파일 처리 ---------- */
const LIB={};const load=src=>LIB[src]||(LIB[src]=new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>{delete LIB[src];rej(new Error('lib'))};document.head.append(s)}));
const ext=n=>(String(n).split('.').pop()||'').toLowerCase();
async function expand(list,into){for(const f of list){const e=ext(f.name);
 if(e==='zip'){try{await load(JSZIP);const z=await window.JSZip.loadAsync(f);for(const [p,ent] of Object.entries(z.files)){if(ent.dir)continue;const n=p.split('/').pop();if(!n||n.startsWith('.'))continue;const ee=ext(n);if(MIME[ee])into.push(new File([await ent.async('blob')],n,{type:MIME[ee]}));else A.skipped.push(n)}}catch(x){A.skipped.push(f.name+' (압축 해제 실패)')}}
 else if(MIME[e])into.push(f.type?f:new File([f],f.name,{type:MIME[e]}));else A.skipped.push(f.name)}}
async function uploadAll(files,rev,kind,step){const out=[];for(const f of files){step&&step(`${f.name} 저장`);const r=await A.assets.upload(f,{type:MIME[ext(f.name)]||f.type});out.push({id:r.id,name:f.name,type:r.contentType,size:r.sizeBytes,rev,kind:kind||'doc'})}return out}
async function pdfLib(){await load(PDFJS);await load(PDFW);const L=window.pdfjsLib;L.GlobalWorkerOptions.workerSrc=PDFW;return L}
async function pdfRead(blob){const L=await pdfLib();const doc=await L.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;let text='';const n=Math.min(doc.numPages,10);
 for(let i=1;i<=n;i++){const p=await doc.getPage(i);const c=await p.getTextContent();text+=` [${i}쪽] `+c.items.map(t=>t.str).join(' ')}
 text=text.replace(/\s+/g,' ').trim();let img=null;
 if(text.replace(/\[\d+쪽\]|\s/g,'').length<80){const p=await doc.getPage(1),v0=p.getViewport({scale:1}),v=p.getViewport({scale:Math.min(2,1500/v0.width)}),cv=document.createElement('canvas');cv.width=v.width;cv.height=v.height;await p.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;img=await new Promise(r=>cv.toBlob(r,'image/jpeg',.85))}
 return{text,pages:doc.numPages,img}}

/* ---------- AI 1차 검토 ---------- */
async function runAI(id,step=()=>{}){
 if(!A.sample)throw{code:'no_sample'};
 const ref=docRef('subs',id),s=(await ref.get());
 const lim=await A.sample.limits().catch(()=>null),maxImg=lim?.images?.maxCount||0,maxB=lim?.images?.maxInputBytes||2e7;
 const docs=(s.files||[]).filter(f=>f.kind!=='reply'),texts=[],imgs=[],imgNames=[];
 for(const f of docs){step(`${f.name} 읽는 중`);if(A.sample.test){texts.push(`### ${f.name}`);continue}try{const b=await DB.files.blob(f.id);
  if(f.type==='application/pdf'){const r=await pdfRead(b);if(r.img){texts.push(`### ${f.name} (${f.rev||1}차 제출, ${r.pages}쪽): 스캔 문서${imgs.length<maxImg?', 첫 쪽 이미지 첨부':', 이미지 한도 초과로 내용 확인 불가'}`);if(imgs.length<maxImg){imgs.push(r.img);imgNames.push(f.name)}}else texts.push(`### ${f.name} (${f.rev||1}차 제출, ${r.pages}쪽)\n${r.text.slice(0,7000)}`)}
  else if(f.type.startsWith('image/')){if(imgs.length<maxImg&&b.size<=maxB){imgs.push(b);imgNames.push(f.name);texts.push(`### ${f.name}: 이미지 첨부`)}else texts.push(`### ${f.name}: 이미지 (첨부 한도 초과로 내용 확인 불가)`)}
 }catch(e){texts.push(`### ${f.name}: 파일을 읽지 못함`)}}
 const chk=(A.cfg.checklist||DEF_CHK);
 let body=texts.join('\n\n');if(body.length>200000)body=body.slice(0,200000);
 const prompt=`당신은 한국 건설현장 원청사 품질관리 담당자로서 협력업체가 제출한 자재공급원 승인서류를 1차 검토합니다. 오늘 날짜는 ${today()}입니다.

[자재 정보]
현장: ${sname(s.site)}
공종: ${s.trade}
협력업체: ${s.vendor}
자재업체(제조·공급사): ${s.maker||s.vendor}
${s.items?.length?`자재 목록:
${s.items.map(i=>`- ${i.kind}: 설계·시방 기준 규격 ${i.specDesign||'미기재'} / 반입자재 규격 ${i.specIn||'미기재'}`).join('\n')}
(반입자재 규격이 설계·시방 기준 규격을 충족하는지도 판정할 것)`:`자재명: ${s.mat}
규격·품번: ${s.spec||'미기재'}
설계·시방 기준: ${s.std||'미기재 (일반적인 KS 기준으로 판단하고 그렇게 밝힐 것)'}`}

[필수 서류 체크리스트]
${chk.map((c,i)=>`${i+1}. ${c.k}: ${c.d||''}`).join('\n')}

[제출 서류에서 읽은 내용]
${body||'(읽을 수 있는 텍스트 없음)'}
${imgNames.length?`\n[첨부 이미지 순서]\n${imgNames.map((n,i)=>`${i+1}) ${n}`).join('\n')}`:''}

[할 일]
체크리스트 항목마다 제출 여부와 적합성을 판정합니다. 유효기간, 발급일, 상호·대표자 일치, 인증 품목 일치를 확인하고, 시험성적서는 시험값을 설계·시방 기준과 비교하며 시험일이 6개월을 넘으면 지적합니다. 근거가 없으면 추측하지 말고 "확인필요"로 둡니다. 보완 의견은 협력업체가 바로 고칠 수 있게 구체적으로 씁니다.

[회신 형식] 아래 JSON 하나만 회신합니다.
{"items":[{"k":"체크리스트 항목명 그대로","status":"적합|보완|누락|확인필요","file":"근거 파일명 또는 빈 문자열","note":"근거 또는 보완할 내용 한 문장"}],"tests":[{"item":"시험항목","spec":"기준값","result":"시험값","status":"적합|부적합|확인필요"}],"summary":"종합 의견 두세 문장","verdict":"적합|보완필요"}`;
 step(A.sample.test?'테스트용 AI가 서류 이름을 확인하는 중':'Claude가 서류를 검토하는 중');
 const r=await A.sample.json(prompt,{...(imgs.length?{images:imgs}:{}),kind:'sub',ctx:{checklist:chk,files:docs.map(f=>f.name)}});
 const S4=['적합','보완','누락','확인필요'],it=Array.isArray(r?.items)?r.items:[];
 const ai={items:it.slice(0,30).map(x=>({k:str(x?.k,60),status:S4.includes(x?.status)?x.status:'확인필요',file:str(x?.file,120),note:str(x?.note,300)})),tests:(Array.isArray(r?.tests)?r.tests:[]).slice(0,30).map(t=>({item:str(t?.item,80),spec:str(t?.spec,80),result:str(t?.result,80),status:['적합','부적합','확인필요'].includes(t?.status)?t.status:'확인필요'})),summary:str(r?.summary,800),verdict:r?.verdict==='적합'?'적합':'보완필요',at:T(),by:A.uid,nfiles:docs.length};
 const cur=(await ref.get()),ok=ai.items.filter(x=>x.status==='적합').length;
 await ref.update({ai,stage:cur.stage==='ai'?'review':cur.stage,updatedAt:T(),hist:[...(cur.hist||[]),H('ai',`AI 1차 검토 완료: ${ai.verdict} (적합 ${ok}/${ai.items.length})`)]});
 return ai;
}
function aiCard(ai){if(!ai)return'';const it=ai.items||[],ok=it.filter(a=>a.status==='적합').length;
 return`<div class="score"><b style="color:var(--${ai.verdict==='적합'?'tb':'tr'})">${ok}/${it.length}</b><span>${esc(ai.verdict)} · ${ai.at?ft(ai.at):''}</span></div>${ai.summary?`<p style="margin:0 0 10px;font-size:15px">${esc(ai.summary)}</p>`:''}
 <ul class="chk">${it.map(a=>`<li style="${cv(AIC[a.status]||'ty')}"><span class="m">${a.status==='적합'?'✓':'!'}</span><span>${esc(a.k)}</span><span class="t"><b>${esc(a.status)}</b>${esc(a.note)}${a.file?`<small>${esc(a.file)}</small>`:''}</span></li>`).join('')}</ul>
 ${ai.tests?.length?`<div class="tw" style="margin-top:12px"><table class="tbl"><thead><tr><th>시험항목</th><th>기준</th><th>시험값</th><th>판정</th></tr></thead><tbody>${ai.tests.map(t=>`<tr><td>${esc(t.item)}</td><td>${esc(t.spec)}</td><td>${esc(t.result)}</td><td><span class="pill" style="${cv(AIC[t.status]||'ty')}">${esc(t.status)}</span></td></tr>`).join('')}</tbody></table></div>`:''}
 <p class="note" style="margin-top:10px">AI 1차 검토는 참고용입니다. 최종 판단은 원청 검토와 감리 결재로 합니다.</p>`}

/* ---------- 서류 제출 ---------- */
function submitView(){
 if(!canSubmit())return paint(center('제출 권한이 없습니다','협력업체 또는 원청 작성자만 서류를 올릴 수 있습니다.'),'nosub');
 const m=mem(),vend=m.role==='vendor';if(!vend)return submitViewW();
 const L=vis().filter(s=>['req','fix'].includes(s.stage)),done=vis().filter(s=>!['req','fix'].includes(s.stage)&&s.items?.length);
 /* 업체 화면: 공종별로 묶은 표. 한 줄 = 자재업체 한 곳의 제출 건. 보완 요청이 먼저, 그다음 기한 순 */
 const tOrd=t=>{const i=trades().indexOf(t);return i<0?999:i};
 const rows=L.sort((a,b)=>tOrd(a.trade)-tOrd(b.trade)||String(a.trade).localeCompare(String(b.trade),'ko')||(a.stage==='fix'?0:1)-(b.stage==='fix'?0:1)||(a.deadline||'9').localeCompare(b.deadline||'9'));
 const nfix=rows.filter(s=>s.stage==='fix').length,over=rows.filter(s=>s.stage==='req'&&s.deadline&&s.deadline<today()).length;
 const tr=(s,i)=>{const o=s.stage==='req'&&s.deadline&&s.deadline<today(),gh=i===0||rows[i-1].trade!==s.trade?`<tr class="tgrp"><td colspan="6">${esc(s.trade)} <small>${rows.filter(x=>x.trade===s.trade).length}건</small></td></tr>`:'';
  return gh+`<tr class="ck" data-act="open" data-v="${esc(s.id)}"><td data-l="자재업체"><b style="font-weight:500">${esc(s.maker||s.mat)}</b>${s.makerContact?`<br><small style="color:var(--mut)">${esc(s.makerContact)} ${esc(s.makerPhone||'')}</small>`:''}</td>
  <td data-l="자재 · 규격">${(s.items?.length?s.items:[{kind:s.mat,specIn:s.spec}]).map(i=>`${esc(i.kind||'')}${i.specIn?` <small style="color:var(--mut)">${esc(i.specIn)}</small>`:''}`).join('<br>')}</td>
  <td data-l="현장">${esc(sname(s.site))}</td>
  <td data-l="상태">${pill(s.stage)}${s.stage==='fix'&&s.fixNote?`<br><small style="color:var(--tr)">${esc(s.fixNote)}</small>`:''}</td>
  <td class="r num" data-l="기한" style="color:var(--${o?'tr':'ink'})">${esc(s.deadline||'-')}${o?' 지남':''}</td>
  <td class="r">${canAct(s)?`<span class="btn sm pri">${s.stage==='fix'?'보완 서류 올리기':'서류 올리기'}</span>`:''}</td></tr>`};
 paint(`<div class="ph"><div><h1>승인서류 제출 <small class="note" style="font-size:15px">업체 화면</small></h1><p class="lead">공종별로 자재업체마다 한 줄씩 제출합니다. 줄을 누르면 서류를 올리는 창이 열립니다</p></div><a class="btn" href="#items">자재 등록으로</a></div>
 ${A.assets?'':'<div class="warn" style="margin-bottom:14px">이 계정에는 파일 저장 권한이 없습니다. 관리자에게 공유 권한(직원은 기여자, 외부 업체는 편집자)을 요청해 주세요.</div>'}
 ${rows.length?`<div class="tw"><div class="tbar"><h2 class="tbh">제출할 서류 <small class="note">${rows.length}건${nfix?` · 보완 필요 ${nfix}건`:''}${over?` · 기한 지남 ${over}건`:''}</small></h2></div>
 <table class="tbl stack"><thead><tr><th>자재업체</th><th>자재 · 규격</th><th>현장</th><th>상태</th><th class="r">기한</th><th></th></tr></thead><tbody>${rows.map(tr).join('')}</tbody></table></div>`
 :`<div class="card empty"><b>제출할 건이 없습니다</b><p class="note">자재 등록 메뉴에서 공종별 자재를 입력하면 자재업체 단위로 제출 건이 생깁니다</p></div>`}
 ${done.length?`<div style="margin-top:22px">${fold('sv-done',`<h3>제출 완료 <small>${done.length}건 · 진행 상황은 공급원승인 현황에서 봅니다</small></h3>`,`<div class="tw"><table class="tbl stack"><thead><tr><th>공종</th><th>자재업체</th><th>자재</th><th>상태</th></tr></thead><tbody>${done.map(s=>`<tr class="ck" data-act="open" data-v="${esc(s.id)}"><td data-l="공종">${esc(s.trade)}</td><td data-l="자재업체">${esc(s.maker||'')}</td><td data-l="자재">${esc(s.mat)}</td><td data-l="상태">${pill(s.stage)}</td></tr>`).join('')}</tbody></table></div>`)}</div>`:''}`,'submit');
}
/* 원청용 서류 제출 화면: 업체별 제출 대기·기한 지남·보완 요청을 보고, 제출 요청 메일을 다시 보내거나 대신 올립니다 */
function submitViewW(){
 const all=vis(),L=all.filter(s=>['req','fix'].includes(s.stage)),over=L.filter(s=>s.stage==='req'&&s.deadline&&s.deadline<today()),fix=L.filter(s=>s.stage==='fix'),sent=all.filter(s=>!['req','fix'].includes(s.stage));
 /* 위 숫자 칸 = 거르기. A.sbF: ''(전체) · wait(제출 대기) · fix(보완 요청) · done(제출 완료). 같은 칸을 다시 누르면 전체 */
 const F=A.sbF||'',FL={wait:'업체 제출 대기',fix:'보완 요청 중',done:'제출 완료'};
 const LL=F==='done'?[]:F?L.filter(s=>F==='wait'?s.stage==='req':s.stage==='fix'):L;
 const kb=(k,c,l,n,sub,hot)=>`<button type="button" class="k${hot?' hot':''}" data-act="sbf" data-v="${k}" aria-pressed="${F===k}" title="누르면 아래 목록에 이 건만 보입니다" style="--c:var(--${c})"><span>${l}</span><b>${n}</b><small>${sub}</small></button>`;
 const doneT=list=>`<div class="tw"><table class="tbl stack"><thead><tr><th>협력업체</th><th>공종</th><th>자재업체</th><th>자재</th><th>상태</th><th class="r">갱신</th></tr></thead><tbody>${list.map(s=>`<tr class="ck" data-act="open" data-v="${esc(s.id)}"><td>${esc(s.vendor)}</td><td>${esc(s.trade)}</td><td>${esc(s.maker||'-')}</td><td>${esc(s.mat)}</td><td>${pill(s.stage)}</td><td class="r num">${s.updatedAt?fd(s.updatedAt):''}</td></tr>`).join('')}</tbody></table></div>`;
 const sentS=sent.sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
 const byV={};for(const s of LL)(byV[s.vendor]=byV[s.vendor]||[]).push(s);const vs=Object.keys(byV).sort((a,b)=>a.localeCompare(b,'ko'));
 paint(`<div class="ph"><div><h1>승인서류 제출 현황 <small class="note" style="font-size:15px">원청 화면</small></h1><p class="lead">업체가 공종·자재업체별로 내야 할 서류의 제출 상태입니다. 기한이 지난 건은 빨간색으로 보입니다. 업체에게서 서류를 따로 받았다면 원청이 대신 올릴 수 있습니다</p></div><a class="btn" href="#approvals">공급원승인 현황으로</a></div>
 <div class="kpis">${kb('wait','ty','업체 제출 대기',L.length-fix.length,`기한 지남 ${over.length}건`,1)}${kb('fix','tr','보완 요청 중',fix.length,'업체 재제출 대기')}${kb('done','tb','제출 완료',sent.length,'AI 1차 검토 이후 단계')}</div>
 <div id="sbl">${F?`<div class="sbfbar"><span><b>${FL[F]}</b> 건만 보는 중</span><button class="btn sm" data-act="sbf" data-v="">전체 보기</button></div>`:''}
 ${F==='done'?(sent.length?`<div class="card"><h2 style="margin:0 0 10px">제출 완료 <small class="note">${sent.length}건 · 진행 상황은 공급원승인 현황에서 봅니다</small></h2>${doneT(sentS)}</div>`:'<div class="card empty"><b>제출 완료된 건이 없습니다</b></div>'):vs.length?vs.map(v=>{const rows=byV[v].sort((a,b)=>(a.deadline||'9').localeCompare(b.deadline||'9')),n=new Set(mailable(A.vendors.find(x=>x.name===v)).map(x=>x.email)).size,last=Math.max(0,...rows.map(s=>s.remindAt||0));
  return`<div class="card vgroup"><div class="ch"><div><h2>${esc(v)} <small class="note">${rows.length}건</small></h2><p class="note" style="margin:2px 0 0">메일 받을 담당자 ${n}명${last?` · 마지막 요청 메일 ${esc(ft(last))}`:''}</p></div>${A.mcp&&isW()?`<button class="btn sm" data-act="remind" data-v="${esc(v)}">제출 요청 메일 다시 보내기</button>`:''}</div>
  <div class="tw" style="box-shadow:none"><table class="tbl stack"><thead><tr><th>공종</th><th>자재업체</th><th>자재</th><th>구분</th><th class="r">기한</th><th></th></tr></thead><tbody>${rows.map(s=>{const o=s.stage==='req'&&s.deadline&&s.deadline<today();return`<tr class="ck" data-act="open" data-v="${esc(s.id)}"><td>${esc(s.trade)}</td><td>${esc(s.maker||'-')}</td><td>${esc(s.mat)}</td><td>${pill(s.stage)}${s.stage==='fix'&&s.fixNote?`<br><small class="note">${esc(s.fixNote.slice(0,40))}</small>`:''}</td><td class="r num" style="color:var(--${o?'ng':'ink'})">${esc(s.deadline||'-')}${o?' 지남':''}</td><td class="r">${canAct(s)?'<span class="btn sm">대신 올리기</span>':''}</td></tr>`}).join('')}</tbody></table></div></div>`}).join('')
 :F?`<div class="card empty"><b>${FL[F]} 건이 없습니다</b></div>`:'<div class="card empty"><b>업체가 낼 서류가 없습니다</b><p class="note">계약을 완료하고 업체가 자재를 등록하면 공종·자재업체별 제출 건이 여기에 생깁니다</p></div>'}
 ${!F&&sent.length?`<div style="margin-top:22px">${fold('sw-done',`<h3>제출 완료 <small>${sent.length}건 · 진행 상황은 공급원승인 현황에서 봅니다</small></h3>`,doneT(sentS.slice(0,40)))}</div>`:''}</div>`,'submit');
}
async function remindVendor(vname,b){const vv=A.vendors.find(x=>x.name===vname),L=vis().filter(s=>s.vendor===vname&&['req','fix'].includes(s.stage));if(!L.length)return;
 const cs=[...new Set(L.map(s=>s.contractId).filter(Boolean))].map(id=>A.contracts.find(c=>c.id===id)).filter(Boolean);
 const to=[...new Set([...mailable(vv).map(x=>x.email),...cs.map(c=>c.email).filter(e=>EMAIL.test(e||''))])];
 if(!to.length)return toast('메일 받을 담당자가 없습니다. 업체정보·담당자에서 이메일을 넣어 주세요');
 b.disabled=true;
 try{await A.mcp.send({to,subject:`[${A.cfg.company}] 자재공급원 승인서류 제출 요청 (${L.length}건)`,body:`${vname} 담당자님께,\n\n아래 자재공급원 승인서류 제출을 요청드립니다.\n\n${L.map(s=>`- ${sname(s.site)} · ${s.trade} · 자재업체 ${s.maker||'-'} (${s.mat}) · ${s.stage==='fix'?'보완 요청: '+(s.fixNote||''):'기한 '+(s.deadline||'-')}`).join('\n')}\n\n건설자재ON의 승인서류 제출 메뉴에서 올려 주세요.\n${SITE_URL}#submit\n\n${A.cfg.company}`});
  for(const s of L)await docRef('subs',s.id).update({remindAt:T(),hist:[...(s.hist||[]),H('remind',`제출 요청 메일 발송 (${to.length}명)`)]});
  toast(`${to.length}명에게 제출 요청 메일을 보냈습니다`+MAILNOTE())}catch(e){toast(mailErr(e))}b.disabled=false}
function flist(){const e=$('#flist');if(!e)return;e.innerHTML=A.files.map((f,i)=>`<li><span>${esc(f.name)}</span><span class="rowx"><em>${(f.size/1024/1024).toFixed(1)}MB</em><button class="x2 lk" data-act="rmf" data-v="${i}" aria-label="빼기" style="text-decoration:none;color:var(--mut);min-width:32px;min-height:32px">×</button></span></li>`).join('')+(A.skipped.length?`<li style="color:var(--ng)"><span>저장하지 않는 파일: ${esc(A.skipped.join(', '))}</span></li>`:'')}
async function doSubmit(b){
 const site=$('#f-site').value,trade=$('#f-trade').value,mat=$('#f-mat').value.trim(),vendor=$('#f-vendor').value.trim();
 if(!site)return toast('현장을 골라 주세요');if(!mat)return toast('자재명을 적어 주세요');if(!vendor)return toast('공급업체를 적어 주세요');if(!A.files.length)return toast('제출 서류를 올려 주세요');
 b.disabled=true;const out=$('#aiout'),lines=[];const step=t=>{lines.push(t);out.innerHTML=`<h2>처리 중</h2><p class="note">${esc(mat)} · ${esc(vendor)}</p><ul class="prog">${lines.map((l,i)=>`<li class="${i<lines.length-1?'d':''}">${esc(l)}</li>`).join('')}</ul>`};
 const id=newId('MS');
 try{const files=await uploadAll(A.files,1,'doc',step);step('승인 요청 등록');
  await docRef('subs',id).set({no:id,site,trade,mat,spec:$('#f-spec').value.trim(),vendor,std:$('#f-std').value.trim(),due:$('#f-due').value,files,stage:'ai',rev:1,ai:null,line:{},supMode:'',cond:'',createdAt:T(),updatedAt:T(),by:A.uid,hist:[H('submit',`승인 요청서와 서류 ${files.length}건 제출`)]});
  A.files=[];A.skipped=[];
 }catch(e){b.disabled=false;out.innerHTML=`<h2>제출하지 못했습니다</h2><p class="note">${esc(e?.code?dbErr(e):'파일 저장 중 오류가 났습니다')}</p>`;return}
 try{const ai=await runAI(id,step);out.innerHTML=`<h2>AI 1차 검토 결과</h2><p class="note">${esc(id)} · 원청 검토로 넘어갔습니다</p>${aiCard(ai)}<div class="btns"><button class="btn pri" data-act="open" data-v="${esc(id)}">상세 보기</button><button class="btn" data-act="again">새로 제출</button></div>`}
 catch(e){out.innerHTML=`<h2>접수는 끝났습니다</h2><p class="note">${esc(aiErr(e))}. 요청 상세에서 AI 검토를 다시 실행할 수 있습니다.</p><div class="btns"><button class="btn pri" data-act="open" data-v="${esc(id)}">상세 보기</button><button class="btn" data-act="again">새로 제출</button></div>`}
}

/* ---------- 승인 요청 상세 ---------- */
function openSub(id){A.sheet={t:'s',id};A.sheetVer='';refreshSheet(true)}
function openMat(id){A.sheet={t:'m',id};A.sheetVer='';refreshSheet(true)}
function closeSheet(){A.sheet=null;A.refiles=[];$('#sheet').hidden=true;$('#scrim').hidden=true}
function refreshSheet(force){if(!A.sheet)return;
 if(A.sheet.t==='s'){const s=A.subs.find(x=>x.id===A.sheet.id);if(!s)return;const v=String(s.updatedAt)+R()+(A.sample?1:0)+A.busy;if(!force&&v===A.sheetVer)return;A.sheetVer=v;subSheet(s)}
 else if(A.sheet.t==='p'){const S=A.sheet,v='p'+visM().filter(x=>x.vendor===S.v).reduce((a,x)=>a+(x.updatedAt||0),0)+R();if(!force&&v===A.sheetVer)return;A.sheetVer=v;planSheet(S.v)}
 else{const S=A.sheet,m=A.mats.find(x=>x.id===S.id);if(!m)return;const q=S.t==='q'?reqs(m).find(x=>x.id===S.q):null;if(S.t==='q'&&!q)return closeSheet();const v=S.t+String(m.updatedAt)+R()+A.busy;if(!force&&v===A.sheetVer)return;A.sheetVer=v;if(q)inspSheet(m,q);else matSheet(m)}
 addHelp($('#sheet'));$('#sheet').hidden=false;$('#scrim').hidden=false;names()}
const memoBox=(id,label,ph)=>`<label for="memo" class="lb">${label}</label><textarea id="memo" data-k="${esc(id)}" placeholder="${ph||''}">${esc(A.memo[id]||'')}</textarea>`;
function subSheet(s){
 const k=SIDX[s.stage],m=mem(),act=canAct(s),own=m.role==='vendor'&&s.vendor===m.vendor;let box='';
 const wait=(w)=>`<div class="hint">지금은 <b>${w}</b> 차례입니다.</div>`;
 const busy=A.busy?`<div class="hint">${esc(A.busy)}</div>`:'';
 if(A.busy)box=busy;
 else if(s.stage==='req'){const over=s.deadline&&s.deadline<today();box=act?`<div class="${over?'warn':'hint'}" style="margin-bottom:12px">계약 완료로 공급원 승인서류가 요청되었습니다. 제출 기한 <b>${esc(s.deadline||'-')}</b>${over?' (기한 지남)':''}</div><span class="lb">승인 서류 (PDF, 이미지, ZIP)</span><input id="refile" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.zip"><ul class="files">${A.refiles.map(f=>`<li><span>${esc(f.name)}</span></li>`).join('')}</ul><div class="fg" style="margin-top:12px"><div class="w"><label for="r-std">설계·시방 기준 (원청 입력, 선택)</label><input id="r-std" value="${esc(s.std||'')}"></div></div><div class="btns"><button class="btn pri" data-act="do" data-v="resub" ${A.assets?'':'disabled'}>서류 제출하고 AI 1차 검토 받기</button></div>`:`<div class="${over?'warn':'hint'}">협력업체 서류 제출을 기다리는 중입니다. 제출 기한 <b>${esc(s.deadline||'-')}</b>${over?' (기한 지남)':''}</div>`}
 else if(s.stage==='ai')box=act?`<p class="note">AI 1차 검토가 아직 끝나지 않았습니다.</p><div class="btns">${A.sample?`<button class="btn pri" data-act="do" data-v="runai">AI 1차 검토 실행</button>`:''}${m.role!=='vendor'?`<button class="btn" data-act="do" data-v="skipai">AI 없이 원청 검토로</button>`:''}</div>`:wait('AI 1차 검토');
 else if(s.stage==='review')box=act?`${memoBox(s.id,'검토 의견 (보완 요청 시 필수)','예: 시험성적서를 최근 6개월 이내 발급본으로 다시 제출')}<div class="btns"><button class="btn ng" data-act="do" data-v="fix">보완 요청</button>${A.sample?'<button class="btn" data-act="do" data-v="runai">AI 다시 검토</button>':''}<button class="btn pri" data-act="do" data-v="up">내부 결재 상신</button></div><p class="note" style="margin-top:8px">상신하면 품질팀장 검토 → 현장소장 승인 순으로 넘어갑니다.</p>`:wait('원청 작성자(품질·공사) 검토');
 else if(s.stage==='fix')box=act?`${s.fixNote?`<div class="warn" style="margin-bottom:12px"><b>보완 요청 내용</b><br>${esc(s.fixNote)}</div>`:''}<span class="lb">보완 서류 (PDF, 이미지, ZIP)</span><input id="refile" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.zip"><ul class="files">${A.refiles.map(f=>`<li><span>${esc(f.name)}</span></li>`).join('')}</ul><div class="btns"><button class="btn pri" data-act="do" data-v="resub" ${A.assets?'':'disabled'}>보완 서류 제출하고 재승인 요청</button></div>`:`${s.fixNote?`<div class="warn" style="margin-bottom:10px">${esc(s.fixNote)}</div>`:''}${wait('협력업체 보완')}`;
 else if(s.stage==='qa')box=act?`${memoBox(s.id,'검토 의견 (반려 시 필수)')}<div class="btns"><button class="btn ng" data-act="do" data-v="back">반려</button><button class="btn pri" data-act="do" data-v="qaok">검토 완료</button></div>`:wait('품질팀장 검토');
 else if(s.stage==='pm')box=act?`${memoBox(s.id,'의견 (반려 시 필수)')}<div class="btns"><button class="btn ng" data-act="do" data-v="back">반려</button><button class="btn pri" data-act="do" data-v="pmok">승인</button></div>`:wait('현장소장 승인');
 else if(s.stage==='ready')box=act?`<p style="margin:0 0 6px">내부 결재가 끝났습니다. 감리 제출 방식을 고릅니다.</p><p class="note">감리단이 이 사이트를 쓰면 온라인으로, 아니면 승인요청서를 내려받아 공문·메일로 제출하고 회신 결과만 등록합니다.</p><div class="btns"><button class="btn pri" data-act="do" data-v="supon">감리에 온라인 결재 요청</button><button class="btn" data-act="do" data-v="supoff">오프라인 제출로 처리</button>${A.dl?`<button class="btn" data-act="dlreq" data-v="${esc(s.id)}">감리 보고용 양식</button>`:''}</div>`:wait('원청 작성자의 감리 제출');
 else if(s.stage==='sup')box=act?`${s.supMode==='offline'?'<p class="note">오프라인으로 제출한 건입니다. 감리 회신을 받으면 결과와 회신 문서를 등록합니다.</p><span class="lb">감리 회신 문서 (선택)</span><input id="replyfile" type="file" accept=".pdf,.png,.jpg,.jpeg" style="margin-bottom:12px">':''}${memoBox(s.id,'감리 의견 (조건부 승인·반려 시 필수)','예: 반입 시 공인시험 추가 실시')}<div class="btns"><button class="btn ng" data-act="do" data-v="rej">반려</button><button class="btn" data-act="do" data-v="cond">조건부 승인</button><button class="btn pri" data-act="do" data-v="done">승인</button></div>`:wait(s.supMode==='offline'?'감리 회신 등록(원청)':'감리 결재');
 else box=`<div class="hint">감리 ${s.stage==='cond'?'조건부 ':''}승인까지 끝났습니다. 승인 자재 대장에 등록되어 반입검수를 요청할 수 있습니다.${s.cond?`<br><b>조건:</b> ${esc(s.cond)}`:''}</div>${canRec()?`<div class="btns"><button class="btn" data-act="tomat" data-v="${esc(s.id)}">대장에서 보기</button></div>`:''}`;
 const L=s.line||{},stamp=(x,t)=>x?`<i class="stamp">${t}</i><small>${nm(x.uid)}</small><small class="num">${fd(x.at)}</small>`:`<i class="stamp e">대기</i>`;
 const supD=['done','cond'].includes(s.stage);
 const docs=(s.files||[]);
 $('#sheet').innerHTML=`<div class="sh"><div><span class="id">${esc(s.no||s.id)} · ${s.rev||1}차 제출</span><h2 style="font-size:24px;margin-top:4px">${esc(s.mat)}</h2><div style="margin-top:6px">${pill(s.stage)}</div></div><button class="x" data-act="close" aria-label="닫기">×</button></div>
 <div class="meta"><div><span>현장</span>${esc(sname(s.site))}</div><div><span>공종</span>${esc(s.trade)}</div><div><span>공급업체</span>${esc(s.vendor)}</div><div><span>규격·품번</span>${esc(s.spec||'-')}</div><div><span>제출일</span>${s.createdAt?fy(s.createdAt):''}</div><div><span>반입 예정</span>${esc(s.due||'-')}</div>${s.std?`<div style="grid-column:1/-1"><span>설계·시방 기준</span>${esc(s.std)}</div>`:''}</div>
 ${s.items?.length?`<div class="tw" style="box-shadow:none;margin-bottom:8px"><table class="tbl stack"><thead><tr><th>자재종류</th><th>설계·시방 기준 규격</th><th>반입자재 규격</th><th class="r">반입 예정</th></tr></thead><tbody>${s.items.map(i=>`<tr><td><b style="font-weight:500">${esc(i.kind)}</b></td><td>${esc(i.specDesign||'-')}</td><td>${esc(i.specIn||'-')}</td><td class="r num">${esc(i.due||'-')}</td></tr>`).join('')}</tbody></table></div><p class="note">자재업체 ${esc(s.maker||'-')} · 담당 ${esc(s.makerContact||'-')} ${esc(s.makerPhone||'')}</p>`:''}
 <div class="steps" style="--n:7">${STEPS.map((n,i)=>`<div class="${i<k?'d':''} ${i===k?'c'+(s.stage==='fix'?' f':''):''}"><i></i>${i===3&&s.stage==='fix'?'보완 요청':n}</div>`).join('')}</div>
 <h2 style="margin-bottom:10px">처리</h2>${box}
 <div class="sec"><div class="ch" style="margin-bottom:10px"><h2>결재</h2>${A.dl&&['qa','pm','ready','sup','done','cond'].includes(s.stage)?`${s.supMail?`<small class="note" style="margin:0">감리 메일 ${s.supMail.ok?'발송 '+esc(ft(s.supMail.at))+(s.supMail.att?' (첨부)':''):'실패'}</small>`:''}${['sup','done','cond'].includes(s.stage)&&isW()&&A.mcp?`<button class="btn sm" data-act="do" data-v="supmail">감리에 메일 ${s.supMail?.ok?'다시 ':''}보내기</button>`:''}<span class="rowx"><button class="btn sm pri" data-act="dlreq" data-v="${esc(s.id)}">감리 보고용 양식 (인쇄)</button><button class="btn sm" data-act="subzip" data-v="${esc(s.id)}">서류 일괄 ZIP</button></span>`:''}</div>
  <div class="line"><div><span>작성</span>${stamp(L.writer,'상신')}</div><div><span>검토</span>${stamp(L.qa,'검토')}</div><div><span>승인</span>${stamp(L.pm,'승인')}</div><div class="ext"><span>감리${s.supMode==='offline'?' (오프라인)':''}</span>${supD?`<i class="stamp">${s.stage==='cond'?'조건부':'승인'}</i><small class="num">${s.doneAt?fd(s.doneAt):''}</small>`:s.stage==='sup'?'<i class="stamp e">검토 중</i>':'<i class="stamp e">대기</i>'}</div></div></div>
 <div class="sec">${s.ai?fold('ai-'+s.id+'-'+s.stage,`<h2>AI 1차 검토 결과</h2><span class="fnote">적합 ${(s.ai.items||[]).filter(a=>a.status==='적합').length}/${(s.ai.items||[]).length} · ${esc(s.ai.verdict)}</span>`,(A.dl?`<div class="rowx" style="margin-bottom:8px"><button class="btn sm" data-act="aixl" data-v="${esc(s.id)}">AI 검토결과 엑셀 내려받기</button></div>`:'')+aiCard(s.ai),{open:['review','fix'].includes(s.stage)}):'<h2 style="margin-bottom:10px">AI 1차 검토 결과</h2><p class="note">아직 검토 전입니다</p>'}</div>
 <div class="sec">${fold('docs-'+s.id,`<h2>제출 서류</h2><span class="fnote">${docs.length}건</span>`,`<ul class="files">${docs.map(f=>`<li><button class="lk" data-act="getf" data-v="${esc(f.id)}" data-n="${esc(f.name)}">${esc(f.name)}</button><em>${f.kind==='reply'?'감리 회신':(f.rev||1)+'차'} · ${((f.size||0)/1024/1024).toFixed(1)}MB</em></li>`).join('')}</ul>${A.dl?'':'<p class="note">이 화면에서는 파일 내려받기를 쓸 수 없습니다</p>'}`,{open:docs.length<=4})}</div>
 <div class="sec">${fold('hist-'+s.id,`<h2>이력</h2><span class="fnote">${(s.hist||[]).length}건</span>`,`<ul class="hist">${[...(s.hist||[])].reverse().map(h=>`<li><span>${ft(h.at)}</span><div><b>${esc(ROLE[h.role]||'')}</b> ${nm(h.uid)} · ${esc(h.text)}${h.note?`<br><small>${esc(h.note)}</small>`:''}</div></li>`).join('')}</ul>`)}</div>
 ${R()==='admin'?`<div class="sec"><button class="btn ng sm" data-act="delsub" data-v="${esc(s.id)}">${A.conf==='del'+s.id?'한 번 더 누르면 삭제됩니다':'이 요청 삭제'}</button></div>`:''}`;
}
async function act(v,btn){
 const id=A.sheet?.id,memo=(A.memo[id]||'').trim(),ref=docRef('subs',id);
 const need=t=>{if(!memo){toast(t);return true}return false};
 if(['fix','back','rej'].includes(v)&&need('사유를 적어 주세요'))return;if(v==='cond'&&need('승인 조건을 적어 주세요'))return;
 btn.disabled=true;
 const go=async(fn,msg)=>{const cur=(await ref.get());const p=fn(cur);p.updatedAt=T();p.hist=[...(cur.hist||[]),p._h];delete p._h;await ref.update(p);delete A.memo[id];if(msg)toast(msg);return{...cur,...p}};
 try{
  if(v==='supmail'){await mailSub(id);btn.disabled=false;return}
  if(v==='runai'){A.busy='AI가 서류를 검토하는 중입니다';refreshSheet(true);try{await runAI(id,t=>{A.busy=t;refreshSheet(true)});toast('AI 1차 검토를 마쳤습니다')}catch(e){toast(aiErr(e))}A.busy='';refreshSheet(true);return}
  if(v==='skipai')await go(c=>({stage:'review',_h:H('skipai','AI 검토 없이 원청 검토로 넘김')}),'원청 검토로 넘겼습니다');
  if(v==='fix')await go(c=>({stage:'fix',fixFrom:'ai',fixNote:memo,_h:H('fix','보완 요청',memo)}),'협력업체에 보완을 요청했습니다');
  if(v==='up')await go(c=>({stage:'qa',line:{writer:{uid:A.uid,at:T()}},_h:H('up','내부 결재 상신',memo)}),'품질팀장에게 상신했습니다');
  if(v==='qaok')await go(c=>({stage:'pm',line:{...c.line,qa:{uid:A.uid,at:T()}},_h:H('qa','검토 완료',memo)}),'현장소장에게 넘겼습니다');
  if(v==='pmok')await go(c=>({stage:'ready',line:{...c.line,pm:{uid:A.uid,at:T()}},_h:H('pm','현장소장 승인',memo)}),'내부 결재가 끝났습니다');
  if(v==='back')await go(c=>({stage:'review',line:{},_h:H('back','반려 (작성자에게 돌려보냄)',memo)}),'작성자에게 돌려보냈습니다');
  if(v==='supon')await go(c=>({stage:'sup',supMode:'online',supAt:T(),_h:H('supon','감리에 온라인 결재 요청')}),'감리에 결재를 요청했습니다');
  if(v==='supon'||v==='supoff'){if(svRecip((A.subs.find(x=>x.id===id)||{}).site,'mailSub').length&&A.mcp)await mailSub(id);else if(A.mcp)toast('감리단·현장 정보에 감리원 이메일을 넣으면 메일이 자동으로 갑니다')}
  if(v==='supoff')await go(c=>({stage:'sup',supMode:'offline',supAt:T(),_h:H('supoff','감리 오프라인 제출 (공문·메일)')}),'오프라인 제출로 기록했습니다. 승인요청서를 내려받아 제출해 주세요');
  if(['done','cond','rej'].includes(v)){
   const rf=$('#replyfile')?.files?.[0];let extra=[];if(rf&&A.assets){A.busy='회신 문서 저장 중';refreshSheet(true);const fs=[];await expand([rf],fs);extra=await uploadAll(fs,0,'reply');A.busy=''}
   const label=v==='done'?'감리 승인':v==='cond'?'감리 조건부 승인':'감리 반려';
   const s=await go(c=>({stage:v==='rej'?'fix':v,...(v==='rej'?{fixNote:'감리 반려: '+memo,fixFrom:'sup',line:{}}:{doneAt:T(),supBy:A.uid,supRole:R(),cond:v==='cond'?memo:''}),files:[...(c.files||[]),...extra],_h:H(v,(c.supMode==='offline'?'(오프라인 회신 등록) ':'')+label,memo)}),label+' 처리했습니다');
   if(v!=='rej')await upsertMat({...s,id},v==='cond'?'조건부':'승인');
  }
  if(v==='resub'){if(!A.refiles.length){btn.disabled=false;return toast('제출할 서류를 골라 주세요')}
   A.busy='서류 저장 중';refreshSheet(true);const cur=(await ref.get()),first=cur.stage==='req',rev=first?1:(cur.rev||1)+1,std=$('#r-std')?.value.trim();
   const fs=await uploadAll(A.refiles,rev,'doc',t=>{A.busy=t;refreshSheet(true)});A.refiles=[];
   await go(c=>({stage:'ai',rev,line:{},fixNote:'',...(std!=null&&std!==undefined?{std}:{}),files:[...(c.files||[]),...fs],_h:H('resub',first?`승인 서류 ${fs.length}건 제출`:`${rev}차 보완 서류 ${fs.length}건 제출, 재승인 요청`)}),first?'서류를 제출했습니다':'재승인을 요청했습니다');
   if(A.sample){A.busy='AI가 보완 서류를 다시 검토하는 중';refreshSheet(true);try{await runAI(id,t=>{A.busy=t;refreshSheet(true)})}catch(e){toast(aiErr(e))}}A.busy=''}
 }catch(e){A.busy='';toast(dbErr(e))}
 btn.disabled=false;refreshSheet(true);
}
async function upsertMat(s,appr){if(s.items?.length){for(const it of s.items){const ref=docRef('mats',it.id),ex=A.mats.some(m=>m.id===it.id),base={site:s.site,trade:s.trade,name:it.kind,spec:it.specIn||'',specDesign:it.specDesign||'',vendor:s.vendor,maker:s.maker||'',due:it.due||'',appr,cond:appr==='조건부'?(s.cond||''):'',approvedAt:T(),subId:s.id,updatedAt:T()};if(ex)await ref.update(base);else await ref.set({...base,reqs:[],createdAt:T()})}return}const ex=A.mats.find(m=>m.site===s.site&&m.name===s.mat&&m.vendor===s.vendor);
 const base={site:s.site,trade:s.trade,name:s.mat,spec:s.spec||'',vendor:s.vendor,appr,cond:appr==='조건부'?(s.cond||''):'',approvedAt:T(),subId:s.id,updatedAt:T()};
 if(ex)await docRef('mats',ex.id).update(base);else await docRef('mats',s.id).set({...base,reqs:[],createdAt:T()})}

/* ---------- 자재검수: 반입 가능 자재(자재검수현황) · 반입 계획 등록 ---------- */
const canStart=m=>isW()||isOwnV(m);
function matView(){
 const q=(A.mq||'').trim().toLowerCase();
 const ms=visM().filter(m=>!q||(m.name+m.vendor+(m.maker||'')+(m.spec||'')).toLowerCase().includes(q));
 const byV={};for(const m of ms){(byV[m.vendor]=byV[m.vendor]||{});(byV[m.vendor][m.trade]=byV[m.vendor][m.trade]||[]).push(m)}
 const tOrd=t=>{const i=trades().indexOf(t);return i<0?999:i};
 const last=m=>{const r=reqs(m);return r[r.length-1]};
 const vk=Object.keys(byV).sort((a,b)=>a.localeCompare(b,'ko'));
 const vbar=v=>{const L=Object.values(byV[v]).flat();return`<div class="rowx vbar">${L.some(canStart)?`<button class="btn sm pri" data-act="planv" data-v="${esc(v)}">+ 반입 계획 등록</button>`:''}${A.dl?`<button class="btn sm" data-act="pzip" data-v="${esc(v)}">이 업체 송장·사진 전체 ZIP</button>`:''}</div>`};
 const lg=`<div class="mlegend">${tlegend()}${vk.length>1?foldAll('mv-'):''}</div>`;
 /* 업체마다 접어 두고 제목 줄에 공종과 상태 개수만 보여 줌. 업체가 하나뿐이거나 찾는 중이면 열어 둠 */
 const vsum=L=>{const n=st=>L.filter(m=>{const r=reqs(m);return st==='in'?r.some(q=>q.stage==='inv'):st==='plan'?!r.some(q=>q.stage==='inv')&&r.some(q=>q.stage==='plan'):!r.some(q=>['inv','plan'].includes(q.stage))}).length;
  return[['in','송장 검증','var(--tg)'],['plan','반입 예정','var(--ty)'],['acc','반입 계획 전','var(--line)']].map(([k,l,c])=>{const x=n(k);return x?`<span class="vst" style="--c:${c}">${l} ${x}</span>`:''}).join('')};
 paint(`<div class="ph"><div><h1>자재검수현황 <small class="note" style="font-size:15px">반입 가능 자재</small></h1><p class="lead">${R()==='vendor'?'우리 회사가 승인받은 자재가 공종별로 자동으로 들어옵니다. ':'감리 승인(조건부 포함)을 받은 자재가 업체별·공종별로 자동으로 들어옵니다. '}이 목록에 있는 자재만 현장반입이 가능합니다. 행을 누르면 반입 계획 등록 창이 열리고, 송장·사진은 업체별·공종별로 한꺼번에 내려받습니다.</p></div>${A.dl?'<button class="btn" data-act="xlmat">엑셀 내려받기</button>':''}</div>
 ${pipe2()}
 <div class="bar"><input id="mq" type="search" placeholder="자재, 업체, 자재업체, 규격으로 찾기" value="${esc(A.mq||'')}"></div>${lg}
 ${vk.length?vk.map(v=>{const ts=Object.keys(byV[v]).sort((a,b)=>tOrd(a)-tOrd(b)),L=Object.values(byV[v]).flat();return`<div class="card vgroup">${fold('mv-'+v+(q?'-q':''),`<h2>${esc(v)} <small class="note">${L.length}종</small></h2><span class="fnote">${ts.map(esc).join(' · ')}</span>${vsum(L)}`,
  vbar(v)+ts.map(t=>`<h4 class="tg">${esc(t)}${A.dl?`<button class="lk" data-act="pzip" data-v="${esc(v)}" data-t="${esc(t)}">이 공종 송장·사진 ZIP</button>`:''}</h4><div class="tw" style="box-shadow:none"><table class="tbl stack"><thead><tr><th>자재</th><th>승인 규격</th><th>자재업체</th>${A.site==='all'?'<th>현장</th>':''}<th>승인</th><th class="r">반입</th><th>최근 검수</th><th class="r">상태</th></tr></thead><tbody>
  ${byV[v][t].map(m=>{const l=last(m);return`<tr class="ck" data-act="openm" data-v="${esc(m.id)}"><td><b style="font-weight:500">${esc(m.name)}</b>${m.cond?`<br><small style="color:var(--mut)">조건: ${esc(m.cond)}</small>`:''}</td><td>${esc(m.spec||'-')}</td><td>${esc(m.maker||m.vendor)}</td>${A.site==='all'?`<td>${esc(sname(m.site))}</td>`:''}<td>${tpill(m.appr==='조건부'?'조건부 승인':'승인','tb')}</td><td class="r num">${reqs(m).length}건</td><td>${l?ipill(l.stage):'<span class="note" style="margin:0">반입 전</span>'}</td><td class="r">${mbtn(m)}</td></tr>`}).join('')}
  </tbody></table></div>`).join(''),{open:!!q||vk.length===1})}</div>`}).join(''):'<div class="card empty"><b>반입 가능한 자재가 없습니다</b><p class="note">공급원 승인에서 감리 승인이 끝난 자재가 여기에 자동으로 들어옵니다</p></div>'}`,'mat');
}
function mtb(){matView()}
/* 노랑: 반입 예정 · 초록: 송장 검증 중 · 반입 등록은 상태색 없는 버튼 */
function mbtn(m){const rs=reqs(m),pl=rs.filter(q=>q.stage==='plan').sort((a,b)=>a.date.localeCompare(b.date)),iv=rs.filter(q=>q.stage==='inv');
 if(iv.length)return`<span class="mst g">송장 검증 ${esc(md(iv[0].date))}${iv[0].qty?' · '+esc(iv[0].qty):''}</span>`;
 if(pl.length)return`<span class="mst plan">반입 예정 ${esc(md(pl[0].date))}${pl[0].qty?' · '+esc(pl[0].qty):''}${pl.length>1?` 외 ${pl.length-1}건`:''}</span>`;
 return canStart(m)?'<span class="btn sm">반입 등록</span>':'<span class="mst">승인</span>'}
const md=d=>{const x=String(d||'').split('-');return x.length===3?`${+x[1]}/${+x[2]}`:d};

/* ---------- 검수 카드 ---------- */
function aiMini(ai,label){if(!ai)return'';const c=aic(ai.verdict);
 return`<div class="aimini"><div class="rowx"><b>${label}</b>${tpill('AI '+esc(ai.verdict),c)}<small class="note" style="margin:0">${ai.at?ft(ai.at):''}</small></div>${ai.summary?`<p style="margin:6px 0">${esc(ai.summary)}</p>`:''}
 <ul class="chk">${(ai.checks||[]).map(x=>`<li style="${cv(AIC[x.status]||'ty')}"><span class="m">${x.status==='적합'?'✓':'!'}</span><span>${esc(x.k)}</span><span class="t"><b>${esc(x.status)}</b>${esc(x.note)}</span></li>`).join('')}</ul>
 ${ai.extracted?.items?.length?`<p class="note" style="margin:8px 0 0">송장에서 읽은 내용: ${esc(ai.extracted.items.map(i=>[i.name,i.spec,i.qty].filter(Boolean).join(' ')).join(' / '))}${ai.extracted.site?' · 현장 '+esc(ai.extracted.site):''}</p>`:''}</div>`}
const fileList=(L)=>(L||[]).length?`<ul class="files">${L.map(f=>`<li><button class="lk" data-act="getf" data-v="${esc(f.id)}" data-n="${esc(f.name)}">${esc(f.name)}</button><em>${f.at?ft(f.at):''}</em></li>`).join('')}</ul>`:'';
const capThumbs=(L)=>(L||[]).length?`<div class="thumbs">${L.map(p=>`<figure class="thc"><button class="th" data-act="photo" data-v="${esc(p.id)}" aria-label="사진 크게 보기"><img data-fid="${esc(p.id)}" alt="" loading="lazy"></button>${p.cap?`<figcaption>${esc(p.cap)}</figcaption>`:''}</figure>`).join('')}</div>`:'';
function icard(m,q,full){
 const k=IIDX[q.stage]??0,can=canInsp(m,q),w=isW(),sup=R()==='sup',busy=A.ibusy===q.id,ng=q.stage==='ng';
 const B=(a,l,cls='')=>`<button class="btn sm ${cls}" data-act="ix" data-v="${a}" data-m="${esc(m.id)}" data-q="${esc(q.id)}" ${busy?'disabled':''}>${l}</button>`;
 const up=(st,lab)=>st==='inv'?`<label class="cam"><input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" multiple hidden data-up="inv|${esc(m.id)}|${esc(q.id)}"><span class="btn sm">${lab}</span></label>`:`<label class="cam"><input type="file" accept="image/*" capture="environment" multiple hidden data-up="${st}|${esc(m.id)}|${esc(q.id)}"><span class="btn sm dk">카메라로 찍기</span></label><label class="cam"><input type="file" accept="image/*" multiple hidden data-up="${st}|${esc(m.id)}|${esc(q.id)}"><span class="btn sm">사진 파일 올리기</span></label>`;
 const NEXT={inv:w?(q.alarm?'AI가 송장이 승인 내용과 다르다고 판정했습니다. 송장을 확인하고 부적합 처리하거나, 문제없으면 감리에 검수요청을 보냅니다':q.vreqAt?'업체 송장이 적합해 검수 요청이 왔습니다. 확인 뒤 감리에 검수요청을 보냅니다':'업체가 송장과 하역·포장 사진을 올리는 것이 원칙입니다. 업체 대신 원청이 올릴 수도 있습니다'):(q.alarm?'송장이 승인 내용과 다릅니다. 맞는 송장을 다시 올려 주세요. 원청에 알림이 갔습니다':q.vreqAt?'송장이 적합해 원청에 검수 요청이 갔습니다. 원청이 감리에 검수요청을 보냅니다':'반입일에 송장과 하역·포장 사진을 올립니다. 송장을 올리면 AI가 바로 확인하고, 적합하면 원청에 검수 요청이 자동으로 갑니다'),
  req:'원청과 감리가 함께 포장을 풀어 규격을 확인하고, 사진을 찍어 올린 뒤 합동 검수 결과를 등록합니다',
  pass:sup?'합동 검수가 끝났습니다. 승인하면 원청에 통보됩니다':'감리 회신을 받으면 승인 회신을 등록합니다'};
 const memo=`<input class="qmemo" data-q="${esc(q.id)}" value="${esc((A.qm||{})[q.id]||'')}" placeholder="의견 (부적합이면 사유 필수)">`;
 const legacy=q.photos?.length?`<div class="isec"><h4>검수 사진</h4>${thumbs(q)}</div>`:'';
 /* 이미 지나간 단계(송장 검증, 합동 검수)는 접어 두고 제목 줄에 요약만 보여 줌. 지금 단계와 승인 단계는 펼친 채로 둠 */
 const cur=ng?(q.ngAt??0):k,isx=(i,title,body)=>i<Math.min(cur,3)?fold('q'+q.id+'-'+i,`<h4>${title}</h4>`,body,{cls:'isec'}):`<div class="isec"><h4>${title}</h4>${body}</div>`;
 let h=`<div class="card icard"><div class="rowx" style="justify-content:space-between"><div><b>${esc(m.name)}</b> <small class="note">${esc(m.spec||'')}</small><br><small class="note">${esc(m.vendor)}${m.maker&&m.maker!==m.vendor?' · 자재업체 '+esc(m.maker):''} · ${esc(sname(m.site))} · ${esc(q.date||'')} 반입 ${esc(q.qty||'')}</small></div>${qpill(q)}</div>
 <div class="steps" style="--n:5">${ISTEPS.map((s,i)=>`<div class="${i<k||q.stage==='ok'?'d':''} ${i===k?(q.stage==='plan'?'c pl':'c'):''}${ng&&i===(q.ngAt??0)?' c f':''}"><i></i>${s[1]}</div>`).join('')}</div>
 ${can&&NEXT[q.stage]?`<div class="nextstep"><b>지금 할 일</b> ${esc(NEXT[q.stage])}</div>`:''}${needInv(q)?`<div class="alarm sm late"><b>송장 후입력 필요</b>관리자 승인으로 송장 없이 검수로 넘긴 건입니다. 송장(거래명세서)을 받으면 바로 올려 주세요${w||isOwnV(m)?`<div class="rowx" style="margin-top:6px">${up('inv','송장 올리기')}</div>`:''}</div>`:''}${q.stage!=='inv'&&qAlarm(q)?`<div class="alarm sm"><b>송장 부적합 알림</b>나중에 올린 송장이 승인 내용과 다르다고 AI가 판정했습니다${w?`<div class="rowx" style="margin-top:6px">${B('alarmoff','확인함 (알림 끄기)')}</div>`:''}</div>`:''}${q.note?`<p class="note" style="margin:0 0 8px">${esc(q.note)}</p>`:''}${busy?`<div class="hint">${esc(A.ibmsg||'처리 중')}</div>`:''}`;
 // 반입 계획 (노랑)
 if(q.stage==='plan'){const cp=isW()||isOwnV(m);h+=`<div class="isec plansec"><h4>반입 계획</h4><div class="meta" style="margin:0"><div><span>반입 예정일</span><b>${esc(q.date)}</b></div><div><span>반입 수량</span><b>${esc(q.qty||'-')}</b></div>${q.loc?`<div><span>검수 위치</span>${esc(q.loc)}</div>`:''}</div><p class="note" style="margin:8px 0 0">반입일(${esc(md(q.date))})이 되면 자동으로 송장 검증 단계로 넘어갑니다</p>${cp?`<div class="rowx" style="margin-top:8px">${B('plancancel',A.conf==='pc'+q.id?'한 번 더 누르면 취소':'계획 취소','ng')}</div>`:''}</div>`}
 // 반입일 송장 검증 (초록) + 하역·포장 사진
 if(k>=1||ng&&((q.invFiles||[]).length||(q.packPhotos||[]).length)){h+=isx(1,`반입일 송장 검증 <small class="note">송장 ${(q.invFiles||[]).length}건 · 하역·포장 사진 ${(q.packPhotos||[]).length}장${q.invAI?' · 송장 AI '+esc(q.invAI.verdict):''}${q.packAI?' · 포장 AI '+esc(q.packAI.verdict):''}</small>`,`${q.stage==='inv'&&q.alarm?`<div class="alarm sm"><b>송장 부적합 알림</b>${esc(ft(q.alarm.at))} · 원청에 알림이 갔습니다</div>`:q.stage==='inv'&&q.vreqAt?`<div class="okline">송장 적합 → 원청에 검수 요청 · ${esc(ft(q.vreqAt))}</div>`:''}${fileList(q.invFiles)}${capThumbs(q.packPhotos)}${aiMini(q.invAI,'송장 AI 검증')}${aiMini(q.packAI,'하역·포장 AI 검증')}
 ${q.stage==='inv'&&can?`<div class="upgrid"><div><span class="lb">① 송장 (PDF·사진)</span><div class="rowx">${up('inv',q.invFiles?.length?'송장 더 올리기':'송장 올리기')}</div></div><div><span class="lb">② 하역·포장 사진</span><div class="rowx">${up('pack')}</div></div></div>
  ${(q.invFiles?.length||q.packPhotos?.length)&&(A.sample||isOwnV(m))?`<div class="rowx" style="margin-top:8px">${A.sample?B('allai',q.invAI||q.packAI?'AI 다시 검증':'AI 검증 (송장 + 하역·포장)'):''}${!w&&isOwnV(m)&&q.invFiles?.length&&!q.vreqAt&&!q.alarm?B('vreq','원청에 검수 요청','pri'):''}</div>`:''}<small class="help">송장은 규격별 수량이 보이게, 사진은 하역 장면·포장 상태·제품 표시(라벨·KS 마크)가 보이게 올립니다. AI가 승인 자재·업체·현장과 포장 상태를 함께 확인합니다</small>
  ${w?`<div class="rowx" style="margin-top:10px">${memo}</div><div class="rowx" style="margin-top:8px">${B('ng','부적합','ng')}${q.invFiles?.length?B('toreq','감리에 검수요청 보내기 (원청→감리)','pri'):R()==='admin'?B('toreqlate','송장 후입력으로 검수요청 (관리자)','pri'):''}${A.dl&&q.invFiles?.length?B('form','감리 보고용 양식 미리 받기'):''}</div>${q.invFiles?.length?'':`<small class="help">송장이 있어야 감리에 검수요청을 보낼 수 있습니다.${R()==='admin'?' 관리자는 송장을 나중에 넣기로 하고 먼저 검수로 넘길 수 있습니다':' 송장을 받기 어려우면 관리자에게 송장 후입력 승인을 요청합니다'}</small>`}`:''}`:''}`)}
 // 검수요청 → 원청·감리 합동 검수 (규격 확인 사진)
 if(k>=2||ng&&q.reqAt){h+=isx(2,`검수요청 · 원청·감리 합동 검수 <small class="note">${q.reqAt?esc(ft(q.reqAt))+' 요청':''}${q.docNo?' · '+esc(q.docNo):''} · 규격 확인 사진 ${(q.specPhotos||[]).length}장</small>`,`
 <div class="rowx">${A.dl?B('form','감리 보고용 양식 (인쇄)')+B('pkg','검수요청서 묶음 내려받기 (ZIP)'):''}${w&&A.mcp?B('mail',q.mail?.ok?'감리에 메일 다시 보내기':'감리에 메일 보내기'):''}</div>${q.mail?`<small class="note">감리 메일 ${q.mail.ok?'발송 '+esc(ft(q.mail.at))+(q.mail.att?' · ZIP 첨부':''):'실패'}</small>`:''}
 ${capThumbs(q.specPhotos)}
 ${q.stage==='req'&&can?`<input class="spcap" data-q="${esc(q.id)}" value="${esc((A.scap||{})[q.id]||'')}" placeholder="사진 설명 (예: 두께 측정 9.5T, 철근 직경 D13 확인)" style="margin-top:8px"><div class="rowx" style="margin-top:8px">${up('spec')}</div><small class="help">설명을 먼저 적고 사진을 찍거나 올리면 사진 아래에 그 설명이 붙어 사진대지에 들어갑니다. 휴대폰은 '카메라로 찍기', 이미 찍어 둔 사진은 '사진 파일 올리기'를 씁니다</small>
  <div class="rowx" style="margin-top:10px">${memo}</div><div class="rowx" style="margin-top:8px">${B('ng','부적합','ng')}${B('joint','합동 검수 적합 → 검수승인','pri')}</div>`:''}
 ${q.passAt?`<p class="note" style="margin:8px 0 0">합동 검수 적합 ${esc(ft(q.passAt))} · 등록 ${nm(q.passBy)}</p>`:''}
 ${(q.packPhotos||[]).length+(q.specPhotos||[]).length&&A.dl?`<div class="rowx" style="margin-top:8px">${B('sheet','사진대지 내려받기')}</div>`:''}`)}
 // 승인 (감리→원청)
 if(k>=3||ng&&q.passAt){h+=`<div class="isec"><h4>승인 (감리→원청) <small class="note">${q.supMode==='online'?'감리가 사이트에서 승인':'원청이 감리 회신을 등록'}</small></h4>
 ${q.stage==='ok'?`<p class="note" style="margin:0">${q.okRole==='sup'?'감리 승인':'감리 승인 회신 등록'} ${q.okAt?esc(ft(q.okAt)):''} · ${nm(q.okBy)} · 원청에 통보됨</p>`:q.stage==='pass'&&!can?`<p class="note" style="margin:0">감리 승인을 기다리는 중입니다</p>`:''}
 ${q.stage==='pass'&&can?`<div class="rowx" style="margin-top:6px">${memo}</div><div class="rowx" style="margin-top:8px">${B('ng','부적합','ng')}${B('ok',sup?'승인 (원청에 통보)':'감리 승인 회신 등록','pri')}</div>`:''}</div>`}
 h+=legacy;
 if(full)h+=fold('qh'+q.id,`<span class="fnote">이력 ${(q.hist||[]).length}건</span>`,`<ul class="hist">${[...(q.hist||[])].reverse().map(x=>`<li><span>${ft(x.at)}</span><div><b>${esc(ROLE[x.role]||'')}</b> ${nm(x.uid)} · ${esc(x.text)}${x.note?`<br><small>${esc(x.note)}</small>`:''}</div></li>`).join('')}</ul>`,{cls:'isec'});
 return h+'</div>';
}
/* fk가 있으면(자재 상세 창) 제목 줄만 보이게 접을 수 있게 만듦: fk={k:키, open:처음에 열지} */
function newInForm(list,fixed,fk){const ms=list.filter(canStart);if(!ms.length)return'';
 const body=`<p class="note">승인된 자재만 고를 수 있습니다. 반입일 최소 하루 전에 일자와 수량을 입력하면 '반입 예정'(노랑)으로 바뀌고, 반입일이 되면 송장 검증 단계(초록)로 넘어갑니다</p><div class="fg">
 ${fixed?`<input type="hidden" id="n-mat" value="${esc(fixed.id)}">`:`<div class="w"><label for="n-mat">승인 자재</label><select id="n-mat">${ms.map(m=>`<option value="${esc(m.id)}">${esc(m.name)} ${esc(m.spec||'')} · ${esc(m.maker||m.vendor)}${A.site==='all'?' · '+esc(sname(m.site)):''}</option>`).join('')}</select></div>`}
 <div><label for="n-date">반입 예정일</label><input id="n-date" type="date" min="${tmrw()}" value="${tmrw()}"></div>
 <div><label for="n-qty">반입 수량</label><input id="n-qty" placeholder="예: 1 ton, 120 m³"></div>
 <div class="w"><label for="n-loc">검수 위치</label><input id="n-loc" placeholder="예: 109동 옆 자재 야적장"></div>
 <div class="w"><label for="n-note">메모</label><input id="n-note" placeholder="예: 차량 2대, 오전 9시 도착"></div>
 </div><div class="btns"><button class="btn pri" data-act="nin" style="flex:1">반입 계획 등록</button></div>`;
 return`<div class="card plancard">${fk?fold(fk.k,'<h2>반입 계획 등록</h2>',body,{open:fk.open}):'<h2>반입 계획 등록</h2>'+body}</div>`}
/* 자재검수현황에서 행을 누르면 뜨는 창: 반입 계획 등록이 맨 위, 승인 정보는 접어 둠, 아래에 이 자재의 반입 기록 */
function matSheet(m){
 const rs=[...reqs(m)].reverse(),cs=canStart(m);
 const meta=`<div class="meta" style="margin:0"><div><span>협력업체</span>${esc(m.vendor)}</div><div><span>자재업체</span>${esc(m.maker||m.vendor)}</div><div><span>승인 규격 (반입자재)</span>${esc(m.spec||'-')}</div><div><span>설계·시방 기준</span>${esc(m.specDesign||'-')}</div><div><span>승인일</span>${m.approvedAt?fy(m.approvedAt):''}</div><div><span>승인 요청</span>${m.subId&&A.subs.some(s=>s.id===m.subId)?`<button class="lk" data-act="open" data-v="${esc(m.subId)}">${esc(m.subId)}</button>`:'-'}</div>${m.cond?`<div style="grid-column:1/-1"><span>승인 조건</span>${esc(m.cond)}</div>`:''}</div>`;
 $('#sheet').innerHTML=`<div class="sh"><div><span class="id">${esc(sname(m.site))} · ${esc(m.trade)} · ${esc(m.vendor)}</span><h2 style="font-size:22px;margin-top:4px">${esc(m.name)} <small class="note">${esc(m.spec||'')}</small></h2><div style="margin-top:6px">${tpill(m.appr==='조건부'?'감리 조건부 승인':'감리 승인','tb')}</div></div><button class="x" data-act="close" aria-label="닫기">×</button></div>
 ${cs?newInForm([m],m):'<p class="note">반입 계획은 원청 또는 이 자재의 협력업체가 등록합니다</p>'}
 <div style="margin-top:14px">${fold('mi-'+m.id,'<h4>승인 정보</h4>',meta)}</div>
 <h3>반입 검수 기록 <small>${rs.length}건 · 누르면 검수 기록 창이 열립니다</small></h3>${rs.length?`<ul class="todo">${rs.map(q=>`<li><button data-act="openq" data-v="${esc(m.id)}|${esc(q.id)}"><span>${esc(q.date||'')} 반입 <small>${esc(q.qty||'')}</small></span>${qpill(q)}<small>송장 ${(q.invFiles||[]).length} · 하역·포장 ${(q.packPhotos||[]).length} · 검수 사진 ${(q.specPhotos||[]).length+(q.photos||[]).length}</small></button></li>`).join('')}</ul>`:'<p class="note">아직 반입 기록이 없습니다</p>'}`;
}
/* 업체 단위 반입 계획 창: 자재검수현황의 업체 묶음에서 '+ 반입 계획 등록' */
function planSheet(v){
 const L=visM().filter(m=>m.vendor===v),ps=[];for(const m of L)for(const q of reqs(m))if(q.stage==='plan')ps.push([m,q]);ps.sort((a,b)=>a[1].date.localeCompare(b[1].date));
 $('#sheet').innerHTML=`<div class="sh"><div><span class="id">반입 계획 등록</span><h2 style="font-size:22px;margin-top:4px">${esc(v)}</h2><p class="note" style="margin:4px 0 0">승인 자재를 고르고 반입 예정일과 수량을 넣습니다. 반입일이 되면 자재검수의 송장 검증 단계로 넘어갑니다</p></div><button class="x" data-act="close" aria-label="닫기">×</button></div>
 ${newInForm(L)||'<p class="note">이 업체에서 반입 계획을 등록할 수 있는 승인 자재가 없습니다</p>'}
 <h3>이 업체의 반입 예정 <small>${ps.length}건</small></h3>${ps.length?`<ul class="todo">${ps.map(([m,q])=>`<li><button data-act="openq" data-v="${esc(m.id)}|${esc(q.id)}"><span>${esc(md(q.date))} · ${esc(m.name)} <small>${esc(q.qty||'')}</small></span>${qpill(q)}<small>${esc(m.trade)}${q.loc?' · '+esc(q.loc):''}</small></button></li>`).join('')}</ul>`:'<p class="note">등록된 반입 예정이 없습니다</p>'}`;
}
/* 자재검수 행을 누르면 뜨는 창: 그 반입 건의 검수 기록 입력 (휴대폰에서는 화면 전체) */
function inspSheet(m,q){
 $('#sheet').innerHTML=`<div class="sh"><div><span class="id">${esc(sname(m.site))} · ${esc(m.trade)} · ${esc(m.vendor)}</span><h2 style="font-size:22px;margin-top:4px">${esc(m.name)} 검수 기록</h2><p class="note" style="margin:4px 0 0">반입 ${esc(q.date||'')}${q.qty?' · '+esc(q.qty):''}${q.loc?' · '+esc(q.loc):''}</p></div><button class="x" data-act="close" aria-label="닫기">×</button></div>
 ${icard(m,q,true)}
 <p class="note" style="margin-top:12px"><button class="lk" data-act="openm" data-v="${esc(m.id)}">이 자재의 반입 계획·다른 반입 기록 보기</button></p>`;
}
/* 검수 상태 표시: 송장 부적합 알림은 빨강, 송장 적합으로 원청에 검수 요청된 건은 초록 */
/* 송장 후입력: 관리자가 송장 없이 검수로 넘긴 건. 송장이 올라올 때까지 노랑으로 표시 */
const needInv=q=>!!q.invLate&&!(q.invFiles||[]).length&&q.stage!=='ng';
const qAlarm=q=>!!q.alarm&&q.stage!=='ng'&&(q.stage==='inv'||!!q.invLate);
const qpill=q=>(q.stage==='inv'&&q.alarm?tpill('송장 부적합','tr'):q.stage==='inv'&&q.vreqAt?tpill('원청 검수 요청','tg'):ipill(q.stage))+(q.stage!=='inv'&&qAlarm(q)?' '+tpill('송장 부적합','tr'):'')+(needInv(q)?' '+tpill('송장 후입력','ty'):'');
const qnext=(m,q)=>(needInv(q)?'<b style="color:var(--tr)">송장 후입력 필요</b> · ':'')+qnext0(m,q),qnext0=(m,q)=>{const w=isW();switch(q.stage){
 case'plan':return`반입일 ${md(q.date)}에 송장 검증으로 넘어감`;
 case'inv':return q.alarm?`<b style="color:var(--tr)">송장 부적합 · ${w?'원청 확인 필요':'맞는 송장 다시 올리기'}</b>`:q.vreqAt?(w?'<b>감리에 검수요청 보내기</b>':'원청 확인 중'):(q.invFiles||[]).length?(q.invAI?'AI '+esc(q.invAI.verdict)+(w?' · 원청 확인':''):'송장 AI 검증 대기'):(isOwnV(m)?'<b>송장·하역 사진 올리기</b>':'업체 송장·하역 사진 등록 대기');
 case'req':return R()==='sup'||w?'<b>원청·감리 합동 검수 · 규격 사진</b>':'원청·감리 합동 검수 중';
 case'pass':return R()==='sup'?'<b>감리 승인</b>':'감리 승인 대기';
 case'ok':return'검수 완료';case'ng':return'<span style="color:var(--tr)">검수 부적합</span>'}return''};
function inspView(){
 const ms=visM(),rows=[];for(const m of ms)for(const q of reqs(m))rows.push([m,q]);
 const ACT=['inv','req','pass'],alarms=isW()?rows.filter(([,q])=>qAlarm(q)):[];
 const N={todo:rows.filter(([m,q])=>canInsp(m,q)).length,act:rows.filter(([,q])=>ACT.includes(q.stage)).length,plan:rows.filter(([,q])=>q.stage==='plan').length,fin:rows.filter(([,q])=>['ok','ng'].includes(q.stage)).length};
 const f=A.inf||(N.todo?'todo':'act'),qq=(A.inq||'').trim().toLowerCase(),ord={inv:0,req:1,pass:2};
 const L=rows.filter(([m,q])=>(f==='todo'?canInsp(m,q):f==='act'?ACT.includes(q.stage):f==='plan'?q.stage==='plan':['ok','ng'].includes(q.stage))&&(!qq||[m.name,m.vendor,m.trade,m.maker,m.spec,q.qty,q.note,q.date].join(' ').toLowerCase().includes(qq)))
  .sort((a,b)=>f==='plan'?a[1].date.localeCompare(b[1].date):f==='fin'?(b[1].date||'').localeCompare(a[1].date||''):((b[1].alarm?1:0)-(a[1].alarm?1:0))||(canInsp(b[0],b[1])-canInsp(a[0],a[1]))||(ord[a[1].stage]-ord[b[1].stage])||(a[1].date||'').localeCompare(b[1].date||''));
 const seg=[['todo','내 할 일',N.todo],['act','진행 중',N.act],['plan','반입 예정',N.plan],['fin','완료·부적합',N.fin]];
 const ph=q=>`송장 ${(q.invFiles||[]).length}<br><small style="color:var(--mut)">하역 ${(q.packPhotos||[]).length} · 검수 ${(q.specPhotos||[]).length+(q.photos||[]).length}</small>`;
 paint(`<div class="ph"><div><h1>자재검수</h1><p class="lead">반입된 자재의 검수 기록을 입력합니다. 행을 누르면 기록 입력 창이 열리고, 휴대폰에서는 그 창에서 바로 사진을 찍어 올립니다. 반입 계획은 자재검수현황에서 등록합니다</p></div><div class="rowx">${(()=>{const n=isW()&&A.dl?rows.filter(([,q])=>['req','pass'].includes(q.stage)).length:0;return n?`<button class="btn" data-act="bulkinsp" title="감리 승인 전인 검수요청 건을 거래명세서·사진대지까지 한 문서로 내려받아 인쇄합니다">감리 보고용 검수요청서 일괄 (${n}건)</button>`:''})()}<a class="btn" href="#istat">자재검수현황 · 반입 계획</a></div></div>
 ${A.assets?'':'<div class="warn" style="margin-bottom:14px">이 계정에는 사진·파일 저장 권한이 없습니다. 공유 권한(직원은 기여자, 외부는 편집자)을 확인해 주세요.</div>'}
 ${alarms.length?`<div class="alarm"><b>송장 부적합 알림 ${alarms.length}건</b> AI가 업체 송장이 승인 내용과 다르다고 판정했습니다. 행을 눌러 송장을 확인하고, 감리에 검수요청을 보내거나 부적합 처리합니다
  <ul>${alarms.map(([m,q])=>`<li><button class="lk" data-act="openq" data-v="${esc(m.id)}|${esc(q.id)}">${esc(m.vendor)} · ${esc(m.name)} · 반입 ${esc(q.date||'')}</button></li>`).join('')}</ul></div>`:''}
 <div class="tw"><div class="tbar"><div class="seg" role="tablist">${seg.map(x=>`<button role="tab" data-act="inf" data-v="${x[0]}" aria-selected="${f===x[0]}">${x[1]} <b>${x[2]}</b></button>`).join('')}</div><input id="inq" type="search" placeholder="자재, 업체, 공종, 수량 찾기" value="${esc(A.inq||'')}" aria-label="찾기"></div>
 <table class="tbl stack"><thead><tr><th class="r">반입일</th><th>협력업체 · 공종</th><th>자재</th><th>수량</th><th>송장 · 사진</th><th>단계</th><th>지금 할 일</th><th></th></tr></thead><tbody>
 ${L.length?L.map(([m,q])=>`<tr class="ck${qAlarm(q)?' alarmrow':''}" data-act="openq" data-v="${esc(m.id)}|${esc(q.id)}"><td class="r num" data-l="반입일">${esc(q.date||'')}</td><td data-l="협력업체 · 공종">${esc(m.vendor)}<br><small style="color:var(--mut)">${esc(m.trade)}</small></td><td data-l="자재"><b style="font-weight:500">${esc(m.name)}</b>${m.spec?`<br><small style="color:var(--mut)">${esc(m.spec)}</small>`:''}</td><td data-l="수량">${esc(q.qty||'-')}</td><td data-l="송장 · 사진">${ph(q)}</td><td data-l="단계">${qpill(q)}</td><td data-l="지금 할 일">${qnext(m,q)}</td><td class="r"><span class="btn sm${canInsp(m,q)?' pri':''}">${canInsp(m,q)?'기록 입력':'보기'}</span></td></tr>`).join(''):`<tr><td colspan="8" class="empty">${f==='todo'?'지금 할 검수가 없습니다':'해당하는 검수가 없습니다'}</td></tr>`}
 </tbody></table></div>`,'insp');
}
/* 송장·사진 한꺼번에 내려받기: 업체 전체 또는 업체의 한 공종. 폴더 = 공종/반입일_자재/송장·하역포장·검수사진 */
async function dlPhotoZip(v,t){const L=visM().filter(m=>m.vendor===v&&(!t||m.trade===t)),e=[];
 toast('송장·사진을 모으는 중입니다');
 try{for(const m of L)for(const q of reqs(m)){const d=`${safeName(m.trade)}/${safeName(`${q.date||'날짜없음'}_${m.name}${q.qty?'_'+q.qty:''}`)}/`;
   e.push(...await blobEntries(q.invFiles,d+'송장/'),...await blobEntries(q.packPhotos,d+'하역포장사진/'),...await blobEntries([...(q.specPhotos||[]),...(q.photos||[])],d+'검수사진/'))}
  if(!e.length)return toast('내려받을 송장·사진이 없습니다');
  await zipSave(`${v}${t?' '+t:''} 송장·사진 ${today()}`,e)}catch(x){toast('묶음 파일을 만들지 못했습니다')}}

/* ---------- 검수 처리 ---------- */
async function qUpdate(mid,qid,fn){const ref=docRef('mats',mid),cur=(await ref.get()),list=[...(cur.reqs||[])],i=list.findIndex(x=>x.id===qid);if(i<0)throw new Error('gone');const q=normQ({...list[i]});fn(q);list[i]=q;await ref.update({reqs:list,updatedAt:T()});return q}
function ibusy(qid,msg){A.ibusy=qid;A.ibmsg=msg;rerenderI()}
function rerenderI(){if(A.sheet&&A.sheet.t!=='s')refreshSheet(true);if(A.painted==='insp'){A.painted='';inspView()}}
async function newIn(b){const mid=$('#n-mat')?.value;if(!mid)return;const m=A.mats.find(x=>x.id===mid);if(!m||!canStart(m))return toast('승인된 자재만 반입 계획을 등록할 수 있습니다');
 const date=$('#n-date').value,qty=$('#n-qty').value.trim();if(!date)return toast('반입 예정일을 골라 주세요');if(date<tmrw())return toast('반입 계획은 반입일 최소 하루 전에 등록합니다. 내일 이후 날짜를 골라 주세요');if(!qty)return toast('반입 수량을 적어 주세요');b.disabled=true;
 try{const qid='Q'+rid()+rid(),ref=docRef('mats',mid),cur=(await ref.get());
  await ref.update({reqs:[...(cur.reqs||[]),{id:qid,date,loc:($('#n-loc')?.value||'').trim(),qty,note:$('#n-note').value.trim(),stage:'plan',invFiles:[],packPhotos:[],specPhotos:[],supMode:A.cfg.inspSup||'offline',at:T(),by:A.uid,hist:[H('plan',`반입 계획 등록 (${date}, ${qty})`)]}],updatedAt:T()});
  toast(`반입 예정으로 등록했습니다 (${md(date)} · ${qty})`);b.disabled=false;rerenderI();
 }catch(e){b.disabled=false;toast(e?.code?dbErr(e):'저장하지 못했습니다')}}
async function upStage(st,mid,qid,files){if(!A.assets)return toast('파일 저장 권한이 없습니다');ibusy(qid,'올리는 중입니다');
 try{let add;if(st==='inv'){const fs=[];A.skipped=[];await expand(files,fs);add=(await uploadAll(fs,0,'inv')).map(f=>({...f,at:T()}))}else{const cap=((A.scap||{})[qid]||'').trim();add=(await upPhotos(files)).map((p,i)=>({...p,cap:cap?(files.length>1?`${cap} (${i+1})`:cap):(st==='pack'?'하역·포장 상태':'규격 확인')}))}
  if(add.length){const key=st==='inv'?'invFiles':st==='pack'?'packPhotos':'specPhotos';await qUpdate(mid,qid,q=>{q[key]=[...(q[key]||[]),...add];q.hist=[...(q.hist||[]),H(st,`${st==='inv'?'송장':'사진'} ${add.length}건 등록`)]});toast(`${add.length}건을 올렸습니다`);if(st==='inv'&&A.sample){ibusy('','');return runIAI('invai',mid,qid)}}
 }catch(e){toast(e?.code?dbErr(e):'올리지 못했습니다')}ibusy('','')}
async function ixAct(v,mid,qid,btn){
 const m=A.mats.find(x=>x.id===mid),q=reqs(m||{}).find(x=>x.id===qid);if(!m||!q)return;const memo=((A.qm||{})[qid]||'').trim();
 if(v==='invai'||v==='packai')return runIAI(v,mid,qid);
 if(v==='allai'){if((q.invFiles||[]).length)await runIAI('invai',mid,qid);if((q.packPhotos||[]).length)await runIAI('packai',mid,qid);else toast('하역·포장 사진도 올리면 함께 검증합니다');return}
 if(v==='plancancel'){if(A.conf!=='pc'+qid){A.conf='pc'+qid;return rerenderI()}A.conf='';try{const ref=docRef('mats',mid),cur=(await ref.get());await ref.update({reqs:(cur.reqs||[]).filter(x=>x.id!==qid),updatedAt:T()});toast('반입 계획을 취소했습니다')}catch(e){toast(dbErr(e))}return rerenderI()}
 if(v==='sheet'){toast('사진대지를 만드는 중입니다');return save(safeName(`${m.name} ${q.date} 사진대지`)+'.html',await photoSheetHTML(m,q))}
 if(v==='pkg')return dlInspPkg(m,q);if(v==='form')return dlInspForm(m,q);if(v==='mail')return mailInsp(mid,qid);
 if(v==='ng'&&!memo)return toast('부적합 사유를 적어 주세요');
 btn.disabled=true;
 try{if(v==='vreq'){await qUpdate(mid,qid,x=>{x.vreqAt=T();x.vreqBy=A.uid;x.hist=[...(x.hist||[]),H('vreq','원청에 검수 요청 (업체)')]});toast('원청에 검수 요청을 보냈습니다')}
  if(v==='alarmoff'){await qUpdate(mid,qid,x=>{x.alarm=null;x.hist=[...(x.hist||[]),H('alarm','송장 부적합 알림 확인 (원청)',memo)]});toast('알림을 껐습니다')}
  if(v==='toreq'||v==='toreqlate'){const late=v==='toreqlate'&&!(q.invFiles||[]).length;
   if(!(q.invFiles||[]).length){if(v!=='toreqlate'){btn.disabled=false;return toast('송장이 있어야 검수요청을 보낼 수 있습니다. 관리자는 송장 후입력으로 넘길 수 있습니다')}if(R()!=='admin'){btn.disabled=false;return toast('관리자만 송장 후입력으로 넘길 수 있습니다')}if(!confirmOnce('trl'+qid,'송장 없이 검수로 넘깁니다. 송장은 나중에 꼭 올려야 합니다. 한 번 더 누르세요')){btn.disabled=false;return}}
   const yr=new Date().getFullYear(),seq=A.mats.filter(x=>x.site===m.site).flatMap(reqs).filter(x=>x.docNo&&x.docNo.includes(`${yr}-`)).length+1,docNo=`검수요청 제 ${yr}-${String(seq).padStart(3,'0')} 호`;
   await qUpdate(mid,qid,x=>{x.stage='req';x.alarm=null;x.reqAt=T();x.reqBy=A.uid;x.docNo=x.docNo||docNo;x.supMode=A.cfg.inspSup||'offline';if(late)x.invLate={at:T(),by:A.uid};x.hist=[...(x.hist||[]),H('req',`${late?'송장 후입력 (관리자 승인) · ':''}검수요청 (원청→감리): 자재검수요청서 제출 (${x.docNo})`,memo)]});toast('감리에 검수요청을 보냈습니다. 합동 검수 단계로 넘어갑니다');
   if(A.mcp&&svRecip(m.site,'mailInsp').length){btn.disabled=false;await mailInsp(mid,qid);return}else if(A.mcp)toast('감리단·현장 정보에 감리원 이메일을 넣으면 요청서가 메일로 자동 발송됩니다')}
  if(v==='joint'){if(!(q.specPhotos||[]).length&&!confirmOnce('joint'+qid,'규격 확인 사진이 없습니다. 그래도 등록하려면 한 번 더 누르세요')){btn.disabled=false;return}
   await qUpdate(mid,qid,x=>{x.stage='pass';x.passAt=T();x.passBy=A.uid;x.passRole=R();x.hist=[...(x.hist||[]),H('pass','원청·감리 합동 검수 적합 (검수승인)',memo)]});toast(R()==='sup'?'검수승인으로 넘겼습니다. 이어서 승인할 수 있습니다':'검수승인으로 넘겼습니다. 감리 승인을 기다립니다')}
  if(v==='ok'){await qUpdate(mid,qid,x=>{x.stage='ok';x.okAt=T();x.okBy=A.uid;x.okRole=R();x.hist=[...(x.hist||[]),H('ok',(R()==='sup'?'감리 승인 (원청에 통보)':'감리 승인 회신 등록'),memo)]});toast(R()==='sup'?'승인했습니다. 원청 화면에 바로 반영됩니다':'감리 승인 회신을 등록했습니다')}
  if(v==='ng'){await qUpdate(mid,qid,x=>{x.ngAt=IIDX[x.stage]??0;x.stage='ng';x.alarm=null;x.hist=[...(x.hist||[]),H('ng','검수 부적합',memo)]});toast('부적합 처리했습니다')}
  if(A.qm)delete A.qm[qid];
 }catch(e){toast(dbErr(e))}btn.disabled=false;rerenderI()}
const _co={};function confirmOnce(k,msg){if(_co[k])return true;_co[k]=1;toast(msg);setTimeout(()=>delete _co[k],6000);return false}

/* ---------- 검수 AI ---------- */
async function gather(files,maxImg,maxB){const texts=[],imgs=[],names=[];
 for(const f of files){try{const b=await DB.files.blob(f.id);
  if((f.type||b.type)==='application/pdf'){const r=await pdfRead(b);if(r.img){if(imgs.length<maxImg){imgs.push(r.img);names.push(f.name)}texts.push(`### ${f.name}: 스캔 문서 (이미지 첨부)`)}else texts.push(`### ${f.name}\n${r.text.slice(0,6000)}`)}
  else if(imgs.length<maxImg&&b.size<=maxB){imgs.push(b);names.push(f.name)}}catch(e){texts.push(`### ${f.name}: 읽지 못함`)}}
 return{texts,imgs,names}}
const V3=['적합','부적합','확인필요'];
const normAI=r=>({checks:(Array.isArray(r?.checks)?r.checks:[]).slice(0,20).map(x=>({k:str(x?.k,60),status:V3.includes(x?.status)?x.status:'확인필요',note:str(x?.note,300)})),verdict:V3.includes(r?.verdict)?r.verdict:'확인필요',summary:str(r?.summary,600),extracted:r?.extracted&&typeof r.extracted==='object'?{site:str(r.extracted.site,80),vendor:str(r.extracted.vendor,80),maker:str(r.extracted.maker,80),items:(Array.isArray(r.extracted.items)?r.extracted.items:[]).slice(0,20).map(i=>({name:str(i?.name,80),spec:str(i?.spec,80),qty:str(i?.qty,40)}))}:null,at:T(),by:A.uid});
async function runIAI(v,mid,qid){if(!A.sample)return toast(aiErr({code:'no_sample'}));
 /* 방금 올린 송장도 보도록 저장소에서 새로 읽음 (화면 목록은 조금 늦게 바뀜) */
 const m0=A.mats.find(x=>x.id===mid),fr=await docRef('mats',mid).get().catch(()=>null),m=fr?{...(m0||{}),...fr,id:mid}:m0,q=m&&reqs(m).find(x=>x.id===qid);if(!q)return toast('검수 기록을 찾지 못했습니다');
 const lim=await A.sample.limits().catch(()=>null),maxImg=lim?.images?.maxCount||0,maxB=lim?.images?.maxInputBytes||2e7;
 ibusy(qid,'AI가 '+(v==='invai'?'송장을':'포장 사진을')+' 확인하는 중입니다');
 try{let prompt,g;
  const info=`[승인 정보]\n반입 현장: ${sname(m.site)}\n공종: ${m.trade}\n승인 협력업체: ${m.vendor}\n승인 자재업체(제조·공급사): ${m.maker||m.vendor}\n승인 자재: ${m.name}\n승인 규격(반입자재 규격): ${m.spec||'미기재'}\n설계·시방 기준 규격: ${m.specDesign||'미기재'}\n공급원 승인 상태: 감리 ${m.appr}${m.cond?' (조건: '+m.cond+')':''}\n입력된 반입일: ${q.date}\n입력된 반입 수량: ${q.qty||'미기재'}`;
  const tg=L=>({texts:[],imgs:[],names:(L||[]).map(f=>f.name)});/* 테스트용 AI는 파일을 읽지 않음 */
  if(v==='invai'){g=A.sample.test?tg(q.invFiles):await gather(q.invFiles||[],maxImg,maxB);
   prompt=`당신은 한국 건설현장 원청사 품질관리 담당자입니다. 협력업체가 자재를 반입하며 올린 송장(거래명세서·납품서)을 승인 정보와 대조합니다. 오늘은 ${today()}입니다.\n\n${info}\n\n[송장에서 읽은 내용]\n${g.texts.join('\n\n')||'(텍스트 없음, 첨부 이미지 참고)'}\n${g.names.length?`\n[첨부 이미지 순서]\n${g.names.map((n,i)=>`${i+1}) ${n}`).join('\n')}`:''}\n\n[확인할 것]\n1. 납품처(현장명)가 승인 반입 현장과 같은가\n2. 품목이 승인 자재와 같은가\n3. 공급자가 승인 협력업체 또는 승인 자재업체와 같은가\n4. 규격이 승인 규격과 같은가 (규격별로)\n5. 규격별 수량이 읽히는가, 입력된 반입 수량과 맞는가\n6. 날짜가 입력된 반입일과 맞는가\n읽을 수 없거나 근거가 없으면 추측하지 말고 "확인필요"로 둡니다. 하나라도 승인과 다르면 verdict는 "부적합"입니다.\n\n[회신 형식] JSON 하나만:\n{"extracted":{"site":"송장의 납품처","vendor":"송장의 공급자","maker":"제조사","items":[{"name":"품목","spec":"규격","qty":"수량과 단위"}]},"checks":[{"k":"현장명 일치|승인 자재 일치|승인 업체 일치|규격 일치|수량 확인|반입일 확인","status":"적합|부적합|확인필요","note":"근거 한 문장"}],"verdict":"적합|부적합|확인필요","summary":"두 문장 이내 종합 의견"}`}
  else{const ph=(q.packPhotos||[]).slice(-Math.max(1,maxImg));g=A.sample.test?tg(q.packPhotos):await gather(ph,maxImg,maxB);
   if(!A.sample.test&&!g.imgs.length)throw{code:'image_rejected'};
   prompt=`당신은 한국 건설현장 자재 반입 검수 담당자입니다. 첨부한 하역·포장 상태 사진 ${g.imgs.length}장을 보고 포장 단계 적합 여부를 판정합니다.\n\n${info}\n\n[사진 순서]\n${g.names.map((n,i)=>`${i+1}) ${(ph.find(p=>p.name===n)||{}).cap||n}`).join('\n')}\n\n[확인할 것]\n1. 포장 파손·찢김·변형이 없는가\n2. 젖음·오염·녹이 없는가\n3. 제품 표시(품명, 규격, 제조사, KS 마크·로트)가 보이고 승인 자재와 같은가\n4. 적재·결속 상태가 안전한가\n5. 하역 방법이 자재를 손상시키지 않는가\n사진으로 판단할 수 없는 항목은 "확인필요"로 둡니다.\n\n[회신 형식] JSON 하나만:\n{"checks":[{"k":"포장 파손|젖음·오염|제품 표시|적재·결속|하역 방법","status":"적합|부적합|확인필요","note":"근거 한 문장"}],"verdict":"적합|부적합|확인필요","summary":"두 문장 이내 종합 의견"}`}
  const r=await A.sample.json(prompt,{...(g.imgs.length?{images:g.imgs}:{}),kind:v==='invai'?'inv':'pack',ctx:{files:g.names,photos:(q.packPhotos||[]).length}}),ai=normAI(r);
  const iv=v==='invai',bad=iv&&ai.verdict==='부적합',good=iv&&ai.verdict==='적합';
  await qUpdate(mid,qid,x=>{if(iv){x.invAI=ai;if(bad){x.alarm={at:T(),by:A.uid,text:'송장 AI 검증 부적합'};x.vreqAt=null}else if(good){x.alarm=null;if(!x.vreqAt){x.vreqAt=T();x.vreqBy=A.uid}}}else{x.packAI=ai}x.hist=[...(x.hist||[]),H(v,`${iv?'송장':'하역·포장'} AI 검증: ${ai.verdict}${bad?' → 원청에 알림':good?' → 원청에 검수 요청':''}`)]});
  toast(bad?'송장이 승인 내용과 다릅니다. 원청에 알림을 보냈습니다':good?'송장 적합: 원청에 검수 요청을 보냈습니다':`${iv?'송장':'하역·포장'} AI 검증 결과: ${ai.verdict}`);
 }catch(e){toast(aiErr(e))}ibusy('','')}

/* ---------- 사진대지 · 자재검수요청서 (표준 양식) ---------- */
const toDataURL=b=>new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.onerror=()=>r('');fr.readAsDataURL(b)});
const DOCCSS=`td.st{position:relative}.stamp-img{height:14mm;max-width:28mm;vertical-align:middle;object-fit:contain}body{font:13px/1.55 "Malgun Gothic","맑은 고딕",sans-serif;color:#111;margin:0}@page{size:A4;margin:12mm}.pg{width:186mm;margin:0 auto 8mm;page-break-after:always}.pg:last-child{page-break-after:auto}.lh{display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #111;padding-bottom:3mm;margin-bottom:4mm}.lh img{max-height:12mm;max-width:50mm}.lh span{font-size:12px;color:#444}h1{text-align:center;font-size:21px;letter-spacing:.35em;margin:2mm 0 5mm}table{width:100%;border-collapse:collapse;margin:0 0 4mm}th,td{border:1px solid #333;padding:5px 7px;vertical-align:middle}th{background:#f1f1f1;font-weight:600;white-space:nowrap}.c{text-align:center}.sm{font-size:11px;color:#444}.sign td{height:16mm;text-align:center}.box{display:inline-block;margin-right:10px}.lead2{margin:5mm 0 3mm}`;
const ck=(on,l)=>`<span class="box">${on?'■':'□'} ${l}</span>`;
async function letterHead(){const u=await logoURL();return`<div class="lh">${u?`<img src="${esc(u)}" alt="">`:`<b>${esc(A.cfg.company)}</b>`}<span>발행 ${esc(fy(T()))}</span></div>`}
/* ---------- 감리 보고용 양식 (2026-12-08 사용자 양식): 인쇄하거나 PDF로 저장해서 감리에 오프라인으로 보고 ----------
   화면에서 열면 A4 미리보기와 '인쇄하기' 단추가 나오고, 인쇄할 때는 단추가 빠집니다 */
const FORMCSS=`@media screen{html{background:#e7e7e7}body{padding:0 0 12mm}.pg{background:#fff;padding:12mm;box-shadow:0 1px 8px rgba(0,0,0,.18)}}
.pbar{position:sticky;top:0;z-index:5;display:flex;gap:8px 16px;align-items:center;justify-content:center;flex-wrap:wrap;background:#111;color:#fff;padding:10px 14px;margin:0 0 8mm;font-size:13px}.pbar span{opacity:.8}.pbar button{font:inherit;font-weight:700;padding:7px 18px;border:0;border-radius:8px;background:#fff;color:#111;cursor:pointer}
@media print{.pbar{display:none}}
.fm h1.ft{font-size:22px;letter-spacing:.32em;text-align:center;margin:0 0 4mm;font-weight:700}
.fx{table-layout:fixed;margin:0}.fx th,.fx td{height:10mm;padding:4px 8px}.fx th{background:none;font-weight:500;text-align:center;letter-spacing:.12em;white-space:normal}
.fx td.tall{height:25mm;vertical-align:top}.fx td.mid{height:18mm;vertical-align:top}.fx .sgn td{height:23mm;vertical-align:middle}
.fx .sgn p{margin:0 0 3mm}.fx .dt{text-align:center;letter-spacing:.05em}
.att{display:inline-block;margin:1px 14px 1px 0;white-space:nowrap}.jd span{display:inline-block;margin-right:16mm}
.gap{height:7mm}.hd2{display:flex;justify-content:space-between;align-items:flex-end;margin:0 0 4mm;line-height:1.8}
.ld{margin:0 0 3mm;text-align:center}.att2{margin:3mm 0 2mm}
.sg2{width:auto;margin:0 0 0 auto}.sg2 td{border:0;height:10mm;padding:0 0 0 8mm;letter-spacing:.1em}.sg2 td.st{min-width:46mm;text-align:right}
.cut{border-top:1.5px dashed #555;margin:4mm 0}
.fx th.tt{font-size:19px;letter-spacing:.3em;height:12mm;font-weight:700}
.warnp{color:#b42318;font-weight:700}.sub{font-size:11px;color:#444;margin:-3mm 0 3mm;text-align:center}
.ap td,.ap th{text-align:center}.ap td{height:22mm}
.ph{border:1px solid #333;margin-bottom:4mm}.ph .im{height:98mm;display:flex;align-items:center;justify-content:center;background:#fafafa;overflow:hidden}.ph img{max-width:100%;max-height:100%}.ph table{margin:0}.ph table th,.ph table td{border-width:1px 0 0 1px}.ph table tr>*:first-child{border-left:0}
.invim{border:1px solid #333;height:222mm;display:flex;align-items:center;justify-content:center;overflow:hidden}.invim img{max-width:100%;max-height:100%}`;
const docShell=(title,body)=>`<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${DOCCSS}${FORMCSS}</style></head><body><div class="pbar"><b>${esc(title)}</b><span>A4 세로로 인쇄됩니다 · PDF로 저장하려면 인쇄 창의 대상에서 'PDF로 저장'을 고릅니다</span><button type="button" onclick="window.print()">인쇄하기</button></div>${body}</body></html>`;
const bx=on=>on?'■':'□';
const dline=t=>{if(!t)return`${new Date(T()).getFullYear()} 년　　　월　　　일`;const d=new Date(t);return`${d.getFullYear()} 년　${d.getMonth()+1} 월　${d.getDate()} 일`};
const DBLANK='20　　 년　　　월　　　일';
const qUnit=s=>{const x=String(s||'').match(/[\d.,]+\s*(.*)$/);return x?x[1]:''},qNum=s=>{const x=String(s||'').match(/[\d.,]+/);return x?x[0]:String(s||'')};
/* PDF 송장은 앞 몇 쪽을 그림으로 바꿔 인쇄 문서에 넣음 */
async function pdfPageURLs(blob,max){const L=await pdfLib();const doc=await L.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise,out=[];
 for(let i=1;i<=Math.min(doc.numPages,max);i++){const p=await doc.getPage(i),v0=p.getViewport({scale:1}),v=p.getViewport({scale:Math.min(2,1400/v0.width)}),cv=document.createElement('canvas');cv.width=v.width;cv.height=v.height;await p.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;out.push(cv.toDataURL('image/jpeg',.85))}return out}
async function photoPages(m,q,lh){
 const ph=[...(q.packPhotos||[]).map(p=>({...p,st:'하역·포장'})),...(q.specPhotos||[]).map(p=>({...p,st:'규격 확인'})),...(q.photos||[]).map(p=>({...p,st:'검수'}))];
 const urls=await Promise.all(ph.map(p=>DB.files.blob(p.id).then(toDataURL).catch(()=>'')));
 const pages=[];for(let i=0;i<Math.max(1,ph.length);i+=2)pages.push(ph.slice(i,i+2).map((p,j)=>({p,u:urls[i+j],n:i+j+1})));
 return pages.map((pg,pi)=>`<div class="pg">${lh}<h1>사 진 대 지</h1><table><tr><th>공 사 명</th><td colspan="3">${esc(projName(m.site))}</td></tr><tr><th>공 종</th><td>${esc(m.trade)}</td><th>자 재</th><td>${esc(m.name)} ${esc(m.spec||'')}</td></tr></table>
 ${pg.map(({p,u,n})=>`<div class="ph"><div class="im">${u?`<img src="${esc(u)}" alt="">`:'사진을 불러오지 못함'}</div><table><tr><th style="width:14%">번 호</th><td style="width:12%" class="c">${n}</td><th style="width:14%">구 분</th><td>${esc(p.st)}</td><th style="width:14%">일 자</th><td class="c">${p.at?esc(fy(p.at)):esc(q.date)}</td></tr><tr><th>내 용</th><td colspan="5">${esc(p.cap||'')} · ${esc(m.vendor)}${q.loc?' · '+esc(q.loc):''}</td></tr></table></div>`).join('')||'<p>등록된 사진이 없습니다</p>'}
 <p class="c sm">- ${pi+1} / ${pages.length} -</p></div>`).join('')}
async function photoSheetHTML(m,q){return docShell(`사진대지 ${m.name} ${q.date}`,await photoPages(m,q,await letterHead()))}
/* 1쪽: 자재검수요청서 + 검수 검토결과 통보서 (사용자 양식) */
async function inspFormPage(m,q){
 const sv=supvOf(m.site)||{},chief=chiefOf(m.site);
 const stReq=q.reqBy?await stampTag(myStamp(q.reqBy)?.fid,'시공자'):'',stAg=q.reqAt?await stampTag(sv.agentStamp,'현장대리인'):'';
 const okSt=q.stage==='ok'&&q.okRole==='sup'?myStamp(q.okBy):null,stOk=okSt?await stampTag(okSt.fid,'감리원'):'';
 const res=q.stage==='ok'?'적합':q.stage==='ng'?'부적합':'',lastNote=a=>(q.hist||[]).filter(h=>h.act===a).slice(-1)[0]?.note||'';
 const opinion=q.stage==='ok'?lastNote('ok'):q.stage==='ng'?lastNote('ng'):'';
 const recv=chief?.name?`책임감리원 ${chief.name}`:(sv.company?`${sv.company} 감리단`:'감리단');
 const rd=q.reqAt?new Date(q.reqAt):null,dots=rd?`${rd.getFullYear()}.　${rd.getMonth()+1}.　${rd.getDate()}.`:'20　　.　　.　　.';
 const late=needInv(q)?'<br><span class="warnp">※ 거래명세서(송장) 후입력: 관리자 승인으로 먼저 검수요청</span>':'';
 const cg='<colgroup><col style="width:20%"><col><col style="width:13%"><col style="width:24%"></colgroup>';
 return`<div class="pg fm"><h1 class="ft">자 재 검 수 요 청 서</h1>
 <div class="hd2"><div>번　　호 : ${esc(q.docNo||'')}<br>받　　음 : ${esc(recv)}</div><div>${dots}</div></div>
 <p class="ld">다음과 같이 반입자재에 대하여 검수요청 하오니 검수후 승인하여 주시기 바랍니다.</p>
 <table class="fx">${cg}
 <tr><th>공　　종</th><td colspan="3">${esc(m.trade)}</td></tr>
 <tr><th>자 재 명</th><td colspan="3">${esc(m.name)}${m.maker?`　<span class="sm">(제조회사: ${esc(m.maker)})</span>`:''}</td></tr>
 <tr><th>규　　격</th><td colspan="3">${esc(m.spec||'')}</td></tr>
 <tr><th>수　　량</th><td>${esc(qNum(q.qty))}</td><th>단　위</th><td class="c">${esc(qUnit(q.qty))}</td></tr>
 <tr><th>검사요구일시</th><td colspan="3">${esc(q.date||'')}${q.loc?'　· '+esc(q.loc):''}</td></tr></table>
 <p class="att2">붙　　임 : 1. 자재검사부　2. 거래명세서　3. 사진대지${late}</p>
 <table class="sg2"><tr><td>시 공 자 점 검</td><td class="st">${stReq||'(인)'}</td></tr><tr><td>현 장 대 리 인</td><td class="st">${esc(sv.agentName||'')}　${stAg||'(인)'}</td></tr></table>
 <div class="cut"></div>
 <table class="fx">${cg}
 <tr><th colspan="4" class="tt">검수 검토결과 통보서</th></tr>
 <tr><th>문 서 번 호</th><td></td><th>수　신</th><td class="c">현 장 대 리 인</td></tr>
 <tr><th>검 토 의 견</th><td colspan="3" class="tall">${esc(opinion)}</td></tr>
 <tr><th>판　　정</th><td colspan="3" class="jd"><span>적합${bx(res==='적합')}</span><span>조건부적합${bx(false)}</span><span>부적합${bx(res==='부적합')}</span></td></tr>
 <tr><th>특 기 사 항</th><td colspan="3" class="mid"></td></tr>
 <tr class="sgn"><td colspan="2" class="c"><p>상기자재에 대한 검토를 통보합니다.</p><p class="dt">${q.stage==='ok'&&q.okAt?dline(q.okAt):DBLANK}</p></td><td colspan="2" class="c">감 리 원 :　　　　　${stOk||'(인)'}</td></tr></table></div>`}
/* 붙임 1: 자재검사부 (AI 보조 결과를 옮기고, 빈칸은 현장에서 적음) */
function inspCheckPage(m,q,lh){
 const sec=(t,ai)=>(ai?.checks||[]).map(x=>`<tr><td class="c">${t}</td><td>${esc(x.k)}</td><td>${esc(x.note||'')}</td><td class="c">${esc(x.status||'')}</td></tr>`).join('');
 const rows=sec('송장 대조',q.invAI)+sec('하역·포장',q.packAI)+(q.specPhotos||[]).map(p=>`<tr><td class="c">규격 확인</td><td>${esc(p.cap||'규격 확인')}</td><td>사진대지 참조</td><td class="c"></td></tr>`).join('');
 const n=(rows.match(/<tr>/g)||[]).length,blank='<tr><td>&nbsp;</td><td></td><td></td><td></td></tr>'.repeat(Math.max(3,10-n));
 return`<div class="pg">${lh}<h1 style="font-size:19px">자 재 검 사 부</h1><p class="sub">붙임 1</p>
 <table><colgroup><col style="width:17%"><col><col style="width:17%"><col></colgroup>
 <tr><th>공 사 명</th><td colspan="3">${esc(projName(m.site))}</td></tr>
 <tr><th>공　　종</th><td>${esc(m.trade)}</td><th>협력업체</th><td>${esc(m.vendor)}</td></tr>
 <tr><th>자 재 명</th><td>${esc(m.name)}</td><th>제조회사</th><td>${esc(m.maker||m.vendor)}</td></tr>
 <tr><th>승인 규격</th><td>${esc(m.spec||'-')}</td><th>설계·시방 기준</th><td>${esc(m.specDesign||'-')}</td></tr>
 <tr><th>반 입 일</th><td>${esc(q.date||'')}</td><th>반입 수량</th><td>${esc(q.qty||'')}</td></tr>
 <tr><th>공급원 승인</th><td colspan="3">감리 ${esc(m.appr||'승인')}${m.approvedAt?' · '+esc(fy(m.approvedAt)):''}${m.subId?' · '+esc(m.subId):''}${m.cond?' · 조건: '+esc(m.cond):''}</td></tr>
 <tr><th>거래명세서</th><td colspan="3">${(q.invFiles||[]).length?`${q.invFiles.length}건 · ${esc(q.invFiles.map(f=>f.name).join(', '))}`:needInv(q)?'<span class="warnp">미입력 (관리자 승인으로 송장 후입력)</span>':'없음'}</td></tr></table>
 <table><colgroup><col style="width:14%"><col style="width:26%"><col><col style="width:13%"></colgroup>
 <tr><th class="c">구 분</th><th class="c">검 사 항 목</th><th class="c">확 인 내 용</th><th class="c">판 정</th></tr>${rows}${blank}</table>
 <table class="sign"><tr><th>시공자 점검</th><td>(인)</td><th>감리원 확인</th><td>(인)</td></tr></table>
 <p class="sm">송장 대조·하역·포장 항목은 AI 보조 결과를 옮긴 것입니다. 빈칸은 현장에서 직접 적습니다. 최종 판정은 감리원 검수로 합니다.</p></div>`}
/* 붙임 2: 거래명세서 (송장 사진·PDF를 쪽마다 넣음) */
async function invoicePages(m,q,lh){const fs=q.invFiles||[],isImg=f=>/^image\//.test(f.type||'')||/\.(png|jpe?g|webp|gif)$/i.test(f.name||'');
 const head=`<h1 style="font-size:19px">거 래 명 세 서</h1><p class="sub">붙임 2 · ${esc(m.name)} · 반입 ${esc(q.date||'')}</p>`,pages=[],bad=[];
 for(const f of fs){try{const b=await DB.files.blob(f.id);const us=isImg(f)?[await toDataURL(b)]:(f.type||b.type)==='application/pdf'?await pdfPageURLs(b,4):[];if(!us.filter(Boolean).length){bad.push(f);continue}us.forEach((u,i)=>pages.push({f,u,i,n:us.length}))}catch(e){bad.push(f)}}
 let h=pages.map(x=>`<div class="pg">${lh}${head}<div class="invim"><img src="${esc(x.u)}" alt=""></div><p class="c sm">${esc(x.f.name)}${x.n>1?` (${x.i+1}/${x.n}쪽)`:''}</p></div>`).join('');
 if(bad.length||!fs.length)h+=`<div class="pg">${lh}${head}${fs.length?`<p>아래 송장은 이 문서에 넣지 못했습니다. 묶음 ZIP의 '3_송장' 폴더에서 열어 함께 인쇄해 주세요.</p><table><tr><th style="width:10%">번호</th><th>파일 이름</th></tr>${bad.map((f,i)=>`<tr><td class="c">${i+1}</td><td>${esc(f.name)}</td></tr>`).join('')}</table>`:needInv(q)?'<p class="warnp">거래명세서(송장)가 아직 없습니다. 관리자 승인으로 송장 후입력 처리한 건입니다. 송장을 받으면 사이트에 올리고 다시 내려받습니다.</p>':'<p>등록된 거래명세서(송장)가 없습니다.</p>'}</div>`;
 return h}
async function inspPages(m,q,all){const lh=await letterHead();return(await inspFormPage(m,q))+inspCheckPage(m,q,lh)+(all?(await invoicePages(m,q,lh))+(await photoPages(m,q,lh)):'')}
/* 묶음 ZIP용(요청서 + 자재검사부)과 인쇄용(요청서 + 자재검사부 + 거래명세서 + 사진대지) */
async function inspReqHTML(m,q){return docShell(`자재검수요청서 ${m.name} ${q.date}`,await inspPages(m,q,false))}
async function dlInspForm(m,q){toast('감리 보고용 자재검수요청서를 만드는 중입니다');try{await save(safeName(`${m.name} ${q.date} 자재검수요청서 (감리 보고용)`)+'.html',docShell(`감리 보고용 자재검수요청서 · ${m.name} ${q.date}`,await inspPages(m,q,true)))}catch(x){toast('양식을 만들지 못했습니다')}}
async function dlBulkInsp(){const L=[];for(const m of visM())for(const q of reqs(m))if(['req','pass'].includes(q.stage))L.push([m,q]);
 if(!L.length)return toast('감리 승인 전인 검수요청 건이 없습니다');toast(`${L.length}건의 자재검수요청서를 만드는 중입니다`);
 try{let b='';for(const [m,q] of L.sort((a,b)=>(a[1].date||'').localeCompare(b[1].date||'')))b+=await inspPages(m,q,true);await save(safeName(`${A.cfg.company} 감리 보고용 자재검수요청서 ${L.length}건 ${today()}`)+'.html',docShell(`감리 보고용 자재검수요청서 ${L.length}건`,b))}catch(x){toast('양식을 만들지 못했습니다')}}

async function buildInspZip(m,q){await load(JSZIP);const z=new window.JSZip();
 for(const [p,d] of [['1_자재검수요청서.html',await inspReqHTML(m,q)],['2_사진대지.html',await photoSheetHTML(m,q)],...await blobEntries(q.invFiles,'3_송장/'),...await blobEntries(q.packPhotos,'4_하역포장사진/'),...await blobEntries(q.specPhotos,'5_규격확인사진/')])z.file(p,d);
 return z.generateAsync({type:'blob'})}
async function buildSubZip(s){await load(JSZIP);const z=new window.JSZip();
 for(const [p,d] of [['0_자재공급원승인요청서.html',await reqDocHTML(s)],...await blobEntries((s.files||[]).filter(f=>f.kind!=='reply'),'1_제출서류/'),...await blobEntries((s.files||[]).filter(f=>f.kind==='reply'),'2_감리회신/')])z.file(p,d);
 return z.generateAsync({type:'blob'})}
async function zipSave(name,entries){await load(JSZIP);const z=new window.JSZip();for(const [p,d] of entries)z.file(p,d);const b=await z.generateAsync({type:'blob'});await save(safeName(name)+'.zip',b)}
async function blobEntries(files,dir){const out=[],seen={};for(const f of files||[]){try{const b=await DB.files.blob(f.id);const base=safeName(f.name);seen[base]=(seen[base]||0)+1;const n=seen[base]>1?base.replace(/(\.\w+)?$/,`_${seen[base]}$1`):base;out.push([dir+n,b])}catch(e){}}return out}
async function dlInspPkg(m,q){toast('검수요청서 묶음을 만드는 중입니다');try{await save(safeName(`${m.name} ${q.date} 자재검수요청서`)+'.zip',await buildInspZip(m,q))}catch(x){toast('묶음 파일을 만들지 못했습니다')}}

/* ---------- 감리단·현장 정보 ---------- */
const SVT=['책임감리원','분야별 감리원','보조감리원'];
const svBlank=()=>({name:'',title:'분야별 감리원',field:'',email:'',phone:'',mailSub:true,mailInsp:true});
const supvOf=site=>A.supv.find(x=>x.id===site)||null;
const svFrom=site=>{const d=supvOf(site)||{};return{site,projectName:d.projectName||'',agentName:d.agentName||'',agentTitle:d.agentTitle||'현장대리인',company:d.company||'',tel:d.tel||'',members:(d.members?.length?d.members:[svBlank()]).map(m=>({...svBlank(),...m}))}};
const canSv=()=>['admin','writer','qa','pm','sup'].includes(R());
/* 감리단·현장 정보: 위에는 현장별 입력 현황 행, 아래는 고른 현장의 작성창 */
function supvView(){
 const ss=mySites();if(!ss.length)return paint(center('현장이 없습니다','관리 화면에서 현장을 먼저 넣어 주세요.'),'sv');
 const site=A.sf?.site&&ss.some(s=>s.id===A.sf.site)?A.sf.site:(A.site!=='all'&&ss.some(s=>s.id===A.site)?A.site:ss[0].id);
 if(!A.sf||A.sf.site!==site)A.sf=svFrom(site);const f=A.sf,ro=canSv()?'':'readonly';
 const srow=s=>{const x=supvOf(s.id),ms=(x?.members||[]).filter(m=>m.name||m.email),ml=ms.filter(m=>(m.mailSub!==false||m.mailInsp!==false)&&EMAIL.test(m.email||'')).length,ok=!!(x?.projectName&&x?.agentName&&ms.length);
  return`<tr class="ck${s.id===site?' on':''}" data-act="svsite" data-v="${esc(s.id)}"><td data-l="현장"><b style="font-weight:500">${esc(s.name)}</b></td><td data-l="공사명">${esc(x?.projectName||'-')}</td><td data-l="현장대리인">${esc(x?.agentName||'-')}${x?.agentTitle?` <small style="color:var(--mut)">${esc(x.agentTitle)}</small>`:''}</td><td data-l="감리회사">${esc(x?.company||'-')}</td><td class="r num" data-l="감리원">${ms.length}명</td><td class="r num" data-l="메일 받는 감리원">${ml}명</td><td data-l="입력">${tpill(ok?'입력됨':'입력 전',ok?'tb':'ty')}</td></tr>`};
 paint(`<div class="ph"><div><h1>감리단·현장 정보</h1><p class="lead">현장별 공사명, 현장대리인, 감리원 연락처를 넣습니다. 감리 제출 서류에 이름이 들어가고, 체크한 감리원에게 메일이 자동으로 갑니다</p></div></div>
 ${split('sv',`<div class="tw"><div class="tbar"><h2 class="tbh">현장 목록 <small class="note">${ss.length}곳 · 행을 누르면 아래 작성창에 열립니다</small></h2>${spBtn('sv')}</div>
 <table class="tbl stack"><thead><tr><th>현장</th><th>공사명</th><th>현장대리인</th><th>감리회사</th><th class="r">감리원</th><th class="r">메일 받는 감리원</th><th>입력</th></tr></thead><tbody>${ss.map(srow).join('')}</tbody></table></div>`,`<div class="card wform" id="sv-form"><div class="ch"><div><span class="wtag">작성창</span><h2>${esc(sname(site))}</h2>${ro?'<p class="note" style="margin:2px 0 0">이 화면을 고칠 권한이 없습니다. 볼 수만 있습니다</p>':''}</div></div>
 <h4 class="wsec">현장 정보</h4><div class="fg">
  <div class="w"><label for="sv-pn">공사명</label><input id="sv-pn" value="${esc(f.projectName)}" ${ro} placeholder="예: 여의도 OO 오피스 신축공사"></div>
  <div><label for="sv-an">현장대리인</label><input id="sv-an" value="${esc(f.agentName)}" ${ro} placeholder="예: 최현우"></div>
  <div><label for="sv-at">직책</label><input id="sv-at" value="${esc(f.agentTitle)}" ${ro} placeholder="예: 현장소장"></div>
  <div class="w"><span class="lb">현장대리인 도장</span><div class="rowx">${supvOf(f.site)?.agentStamp?`<img class="stamp-prev" data-fid="${esc(supvOf(f.site).agentStamp)}" alt="현장대리인 도장">`:'<span class="note" style="margin:0">없음</span>'}${ro?'':`<label class="cam"><input id="ag-f" type="file" accept="image/png,image/jpeg,image/webp" hidden><span class="btn sm">${supvOf(f.site)?.agentStamp?'도장 바꾸기':'도장 올리기'}</span></label>`}</div><small class="help">자재검수요청서를 감리에 제출할 때 현장대리인 서명란에 찍힙니다. 현장대리인 본인 확인 후 올려 주세요</small></div>
 </div>
 <h4 class="wsec">감리단</h4><div class="fg">
  <div><label for="sv-co">감리회사</label><input id="sv-co" value="${esc(f.company)}" ${ro} placeholder="예: OO건축사사무소"></div>
  <div><label for="sv-tel">감리단 사무실 전화</label><input id="sv-tel" data-fmt="tel" inputmode="numeric" value="${esc(f.tel)}" ${ro} placeholder="숫자만"></div>
 </div>
 <h4 class="wsec">감리원</h4><div class="rows">${f.members.map((m,i)=>`<div class="crow">
  <input id="svm-${i}-name" data-srow="${i}|name" value="${esc(m.name)}" placeholder="이름" aria-label="이름" ${ro}>
  <select id="svm-${i}-title" data-srow="${i}|title" aria-label="직책" ${ro?'disabled':''}>${SVT.map(t=>`<option ${m.title===t?'selected':''}>${t}</option>`).join('')}</select>
  <input id="svm-${i}-email" data-srow="${i}|email" type="email" inputmode="email" value="${esc(m.email)}" placeholder="이메일" aria-label="이메일" class="${m.email&&!EMAIL.test(m.email)?'bad':''}" ${ro}>
  <input id="svm-${i}-phone" data-srow="${i}|phone" data-fmt="tel" inputmode="numeric" value="${esc(m.phone)}" placeholder="휴대폰 (숫자만)" aria-label="휴대폰" ${ro}>
  <input id="svm-${i}-field" data-srow="${i}|field" value="${esc(m.field)}" placeholder="담당 분야 (예: 건축, 기계, 전기)" aria-label="담당 분야" style="grid-column:1/-1" ${ro}>
  <label class="mk"><input type="checkbox" data-srow="${i}|mailSub" ${m.mailSub!==false?'checked':''} ${ro?'disabled':''}>공급원 승인 메일 받기</label>
  <label class="mk"><input type="checkbox" data-srow="${i}|mailInsp" ${m.mailInsp!==false?'checked':''} ${ro?'disabled':''}>자재검수요청 메일 받기</label>
  ${ro?'':`<button class="x2" data-act="svdel" data-v="${i}" aria-label="이 감리원 빼기">×</button>`}</div>`).join('')}</div>
  ${ro?'':'<button class="btn sm" data-act="svadd">+ 감리원 추가</button>'}
  <small class="help">체크한 감리원에게 감리 결재 요청(공급원 승인)과 자재검수요청서가 첨부 파일과 함께 메일로 갑니다. 책임감리원 이름은 서류의 수신자·결재란에 들어갑니다</small>
  ${ro?'':'<div class="btns"><button class="btn pri" data-act="svsave" style="flex:1">저장</button></div>'}
 </div>
 <div class="card" style="margin-top:16px"><h2>내 서명(도장)</h2><p class="note">올려 두면 내가 처리한 결재와 검수 서류의 서명란에 자동으로 찍힙니다. 현장과 관계없이 내 계정에 하나만 둡니다</p>
  <div class="rowx">${myStamp(A.uid)?.fid?`<img class="stamp-prev" data-fid="${esc(myStamp(A.uid).fid)}" alt="내 서명">`:'<span class="note" style="margin:0">아직 서명이 없습니다</span>'}
  ${R()==='sup'?`<select id="st-t" aria-label="감리 직책" style="width:auto"><option ${myStamp(A.uid)?.title!=='책임감리원'?'selected':''}>담당감리원</option><option ${myStamp(A.uid)?.title==='책임감리원'?'selected':''}>책임감리원</option></select>`:''}
  <label class="cam"><input id="st-f" type="file" accept="image/png,image/jpeg,image/webp" hidden><span class="btn sm">${myStamp(A.uid)?.fid?'서명 바꾸기':'서명 올리기'}</span></label></div>
  <small class="help">배경이 투명한 PNG 도장·서명 이미지가 가장 깔끔합니다. ${R()==='sup'?'감리원은 직책에 맞는 칸(담당감리원·책임감리원)에 찍힙니다. 사이트에서 직접 승인한 건에만 찍힙니다':'공급원 승인요청서의 작성·검토·승인 칸과 자재검수요청서의 담당자 칸에 쓰입니다'}</small></div>`)}`,'sv');
}
async function supvSave(b){const f=A.sf,ms=f.members.filter(m=>m.name||m.email||m.phone).map(m=>({...m,name:str(m.name.trim(),40),email:str(m.email.trim(),120),phone:fmtTel(m.phone),field:str(m.field.trim(),40)}));
 if(ms.some(m=>m.email&&!EMAIL.test(m.email)))return toast('이메일 형식을 확인해 주세요');b.disabled=true;
 try{A.sfDirty=false;await docRef('supv',f.site).set({site:f.site,projectName:str(f.projectName.trim(),120),agentName:str(f.agentName.trim(),40),agentTitle:str(f.agentTitle.trim(),40),company:str(f.company.trim(),80),tel:fmtTel(f.tel),members:ms.slice(0,20),updatedAt:T(),by:A.uid,...(supvOf(f.site)?.agentStamp?{agentStamp:supvOf(f.site).agentStamp}:{})});toast('저장했습니다')}catch(e){toast(dbErr(e))}b.disabled=false}
const svRecip=(site,kind)=>[...new Set((supvOf(site)?.members||[]).filter(m=>m[kind]!==false&&EMAIL.test(m.email||'')).map(m=>m.email))];
const chiefOf=site=>(supvOf(site)?.members||[]).find(m=>m.title==='책임감리원')||null;
const projName=site=>supvOf(site)?.projectName||sname(site);

/* ---------- 메일 발송 (첨부 포함, 테스트 모드는 흉내) ---------- */
const mailErr=e=>e?.code==='no_mcp'?'메일 기능에 연결하지 못했습니다':'메일을 보내지 못했습니다. 다시 시도해 주세요';
/* 메일은 db.js의 DB.mail로 보냅니다. 테스트 모드에서는 실제 발송 없이 '테스트 메일함'에 기록됩니다 */
const MAILNOTE=()=>A.mcp?.test?' (테스트: 실제 발송 없이 테스트 메일함에 기록)':'';
async function gmailSend(to,subject,body,file){
 if(!A.mcp)throw{code:'no_mcp'};
 const r=await A.mcp.send({to,subject,body,attachment:file?{name:file.name,size:file.blob?.size||0}:null});return!!r?.attached}
async function mailInsp(mid,qid){
 let m=A.mats.find(x=>x.id===mid);try{const d=await docRef('mats',mid).get();if(d)m={...d,id:mid}}catch(e){}const q=reqs(m||{}).find(x=>x.id===qid);if(!m||!q)return;
 const to=svRecip(m.site,'mailInsp');if(!to.length)return toast('메일 받을 감리원이 없습니다. 감리단·현장 정보에서 이메일을 넣어 주세요');
 if(!A.mcp)return toast(mailErr({code:'no_mcp'}));toast('감리원에게 메일을 보내는 중입니다');
 try{let blob=null;try{blob=await buildInspZip(m,q)}catch(x){}const name=safeName(`${m.name} ${q.date} 자재검수요청서`)+'.zip';
  const att=await gmailSend(to,`[${A.cfg.company}] ${projName(m.site)} 자재검수 요청 (${m.trade} · ${m.name} · ${q.date} 반입)`,
`${supvOf(m.site)?.company||'감리단'} 감리원님께,

${projName(m.site)} 현장에 반입된 자재의 검수를 요청드립니다.

- 문서번호: ${q.docNo||'-'}
- 공종: ${m.trade}
- 자재: ${m.name} (${m.spec||'-'})
- 협력업체 / 제조회사: ${m.vendor} / ${m.maker||m.vendor}
- 반입일 · 수량: ${q.date} · ${q.qty||'-'}
- 검수 위치: ${q.loc||'-'}
- 송장 검증(AI 보조): ${q.invAI?.verdict||'-'} / 하역·포장 확인(AI 보조): ${q.packAI?.verdict||'-'}

첨부: 자재검수요청서, 사진대지, 송장, 하역·포장 및 규격 확인 사진

검수 결과는 건설자재ON에서 승인하시거나 회신해 주시면 원청이 등록합니다.
${SITE_URL}

${A.cfg.company} ${sname(m.site)} ${supvOf(m.site)?.agentTitle||'현장대리인'} ${supvOf(m.site)?.agentName||''}`,blob?{blob,name,type:'application/zip'}:null);
  await qUpdate(mid,qid,x=>{x.mail={at:T(),ok:true,to,att};x.hist=[...(x.hist||[]),H('mail',`감리원 ${to.length}명에게 검수요청 메일 발송${att?' (ZIP 첨부)':''}`)]});toast(`감리원 ${to.length}명에게 메일을 보냈습니다${att?' (첨부 포함)':''}`+MAILNOTE())}
 catch(e){toast(mailErr(e));try{await qUpdate(mid,qid,x=>{x.mail={at:T(),ok:false,to,err:str(e?.code||'error',40)}})}catch(x){}}rerenderI()}
async function mailSub(id){
 let s=A.subs.find(x=>x.id===id);try{const d=await docRef('subs',id).get();if(d)s={...d,id}}catch(e){}if(!s)return;const to=svRecip(s.site,'mailSub');if(!to.length)return toast('메일 받을 감리원이 없습니다. 감리단·현장 정보에서 이메일을 넣어 주세요');
 if(!A.mcp)return toast(mailErr({code:'no_mcp'}));toast('감리원에게 메일을 보내는 중입니다');
 try{let blob=null;try{blob=await buildSubZip(s)}catch(x){}const name=safeName(`${s.vendor} ${s.trade} ${s.maker||s.mat} 공급원 승인서류`)+'.zip';
  const att=await gmailSend(to,`[${A.cfg.company}] ${projName(s.site)} 자재공급원 승인 요청 (${s.trade} · ${s.maker||s.mat})`,
`${supvOf(s.site)?.company||'감리단'} 감리원님께,

${projName(s.site)} 현장 자재공급원 승인을 요청드립니다. 원청 내부 결재(작성, 검토, 승인)를 마쳤습니다.

- 요청번호: ${s.no||s.id}
- 공종: ${s.trade}
- 협력업체 / 자재업체: ${s.vendor} / ${s.maker||s.vendor}
- 자재: ${(s.items?.length?s.items.map(i=>`${i.kind} ${i.specIn||''}`):[s.mat]).join(', ')}
- AI 1차 검토: ${s.ai?.verdict||'-'}

첨부: 자재공급원 승인요청서와 제출서류 일체

${s.supMode==='online'?'건설자재ON에서 승인·조건부 승인·반려를 눌러 주시면 됩니다.':'검토 후 회신 공문을 보내 주시면 원청이 결과를 등록합니다.'}
${SITE_URL}

${A.cfg.company} ${sname(s.site)} ${supvOf(s.site)?.agentTitle||'현장대리인'} ${supvOf(s.site)?.agentName||''}`,blob?{blob,name,type:'application/zip'}:null);
  await docRef('subs',id).update({supMail:{at:T(),ok:true,to,att},updatedAt:T()});toast(`감리원 ${to.length}명에게 메일을 보냈습니다${att?' (첨부 포함)':''}`+MAILNOTE())}
 catch(e){toast(mailErr(e));try{await docRef('subs',id).update({supMail:{at:T(),ok:false,to,err:str(e?.code||'error',40)},updatedAt:T()})}catch(x){}}}

/* ---------- 서명(도장) ---------- */
const _st={};
async function stampURL(id){if(!id)return'';if(_st[id]!==undefined)return _st[id];try{_st[id]=await toDataURL(await DB.files.blob(id))}catch(e){_st[id]=''}return _st[id]}
const myStamp=uid=>A.stamps.find(x=>x.id===uid)||null;
async function stampTag(id,alt){const u=await stampURL(id);return u?`<img class="stamp-img" src="${esc(u)}" alt="${esc(alt||'서명')}">`:''}
async function upStampFile(f){if(!A.assets){toast('파일 저장 권한이 없습니다');return null}if(!/^image\/(png|jpeg|webp)$/.test(f.type)){toast('PNG나 JPG 이미지를 올려 주세요. 배경이 투명한 PNG가 가장 깔끔합니다');return null}if(f.size>2e6){toast('2MB 이하 이미지를 올려 주세요');return null}
 try{const r=await A.assets.upload(f,{type:f.type});return r.id}catch(e){toast('서명 이미지를 저장하지 못했습니다');return null}}
async function saveMyStamp(f){const id=await upStampFile(f);if(!id)return;try{await docRef('stamps',A.uid).set({fid:id,title:$('#st-t')?.value||myStamp(A.uid)?.title||'',role:R()||'',at:T()});toast('내 서명을 저장했습니다')}catch(e){toast(dbErr(e))}}
async function saveAgentStamp(f){const id=await upStampFile(f);if(!id)return;const site=A.sf?.site;if(!site)return;try{const ref=docRef('supv',site),d=await ref.get();if(d)await ref.update({agentStamp:id,updatedAt:T()});else await ref.set({site,agentStamp:id,members:[],updatedAt:T()});toast('현장대리인 도장을 저장했습니다')}catch(e){toast(dbErr(e))}}

/* ---------- 로고 ---------- */
let _logo={id:'',u:''};
async function logoURL(){const id=A.cfg?.logo?.id;if(!id)return'';if(_logo.id===id)return _logo.u;try{const u=await toDataURL(await DB.files.blob(id));_logo={id,u};return u}catch(e){return''}}
async function logoUp(f){if(!A.assets)return toast('파일 저장 권한이 없습니다');if(!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type))return toast('PNG, JPG, SVG 이미지를 올려 주세요');
 try{toast('로고를 올리는 중입니다');const r=await A.assets.upload(f,{type:f.type});await saveCfg(c=>{c.logo={id:r.id,name:f.name};return c},'로고를 저장했습니다')}catch(e){toast('로고를 저장하지 못했습니다')}}

/* ---------- 계약 ---------- */
const canCon=()=>['admin','writer','pm','qa'].includes(R());
const blankCt=()=>({name:'',title:'',email:'',phone:'',mail:true});
const cfInit=()=>{const ss=mySites();return{site:A.site!=='all'&&ss.some(s=>s.id===A.site)?A.site:(ss[0]?.id||''),trades:[],vname:'',email:'',name:'',date:today(),deadline:'',mail:true,edit:''}};
const vendMatch=q=>{const t=String(q||'').trim().toLowerCase(),d=digits(q);if(!t)return[];return A.vendors.filter(v=>(d.length>=3&&digits(v.bizNo).includes(d))||v.name.toLowerCase().includes(t)).slice(0,6)};
const mailable=v=>(v?.contacts||[]).filter(c=>c.mail!==false&&EMAIL.test(c.email||''));
function rowArr(pre){return pre==='vc'?A.vf.contacts:null}
/* 계약 현황: 위에는 계약 목록(행마다 끝에 안내 메일 버튼), 아래는 작성창 */
function conView(){
 const m=mem(),vend=m.role==='vendor';if(!A.cf)A.cf=cfInit();const f=A.cf,ss=mySites();
 const cs=A.contracts.filter(c=>inSite(c)&&(!vend||c.vendor===m.vendor)).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
 const nd=cs.filter(c=>c.status==='done').length,mut=t=>`<small style="color:var(--mut)">${t}</small>`;
 const row=c=>{const done=c.status==='done',its=A.items.filter(i=>i.contractId===c.id),sb=A.subs.filter(x=>x.contractId===c.id),sent=sb.filter(x=>x.stage!=='req').length,over=done&&c.deadline&&c.deadline<today()&&sent<sb.length;
  const mail=!done?mut('계약 완료 때 보냄'):c.mail?(c.mail.ok?mut(esc(ft(c.mail.at))+' 보냄'):'<small style="color:var(--tr)">보내지 못함</small>'):mut('보내지 않음');
  const btn=!canCon()?'':!done?`<button class="btn sm" data-act="cedit" data-v="${esc(c.id)}">이어서 쓰기</button>`:A.mcp?`<button class="btn sm${c.mail?.ok?'':' pri'}" data-act="cmail" data-v="${esc(c.id)}">${c.mail?.ok?'안내 메일 다시 보내기':'안내 메일 보내기'}</button>`:'';
  return`<tr${f.edit===c.id?' class="on"':''}><td data-l="협력업체"><b style="font-weight:500">${esc(c.vendor)}</b></td><td data-l="계약명 · 현장">${esc(c.name||'계약')}<br>${mut(esc(sname(c.site)))}</td><td data-l="계약 공종">${esc((c.trades||[c.trade]).filter(Boolean).join(', '))}</td><td data-l="진행">${done?`자재 ${its.length}종<br>${mut(`서류 제출 ${sent}/${sb.length}건`)}`:'-'}</td><td class="r num" data-l="기한" style="color:var(--${over?'tr':'ink'})">${esc(c.deadline||'-')}</td><td data-l="상태">${done?tpill('계약 완료','tb'):tpill('임시 저장','ty')}</td><td data-l="안내 메일">${mail}</td><td class="r">${btn}</td></tr>`};
 const form=canCon()?`<div class="card wform" id="c-form"><div class="ch"><div><span class="wtag">작성창</span><h2>${f.edit?'계약 이어서 쓰기':'새 계약 쓰기'}</h2><p class="note" style="margin:2px 0 0">원청은 계약 정보와 공종만 입력합니다. 업체 정보와 자재는 업체가 직접 입력합니다</p></div>${f.edit?'<button class="btn sm" data-act="cnew">새 계약으로 바꾸기</button>':''}</div>
  <div class="fg">
  <div class="w">${ss.length>1?`<label for="c-site">현장</label><select id="c-site">${ss.map(s=>`<option value="${esc(s.id)}" ${f.site===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select>`:`<span class="lb">현장</span><div class="fixed">${esc(sname(f.site))}</div>`}</div>
  <div><label for="c-vname">업체명</label><input id="c-vname" list="c-vl" value="${esc(f.vname)}" placeholder="예: 동해레미콘" autocomplete="off"><datalist id="c-vl">${A.vendors.map(v=>`<option value="${esc(v.name)}">`).join('')}</datalist></div>
  <div><label for="c-email">업체 담당자 이메일</label><input id="c-email" type="email" inputmode="email" value="${esc(f.email)}" placeholder="예: kim@company.co.kr"></div>
  <div class="w"><label for="c-name">계약명</label><input id="c-name" value="${esc(f.name)}" placeholder="예: 골조 공사"></div>
  <div><label for="c-date">계약일</label><input id="c-date" type="date" value="${esc(f.date)}"></div>
  <div><label for="c-dl">자재 등록·서류 제출 기한</label><input id="c-dl" type="date" value="${esc(f.deadline)}"></div>
  <div class="w"><span class="lb">계약 공종 <b id="c-tn" style="color:var(--accink)">${f.trades.length?f.trades.length+'개 선택: '+esc(f.trades.join(', ')):''}</b></span><div class="tscroll" role="group" aria-label="계약 공종">${trades().map(t=>`<label><input type="checkbox" class="ctr" value="${esc(t)}" ${f.trades.includes(t)?'checked':''}>${esc(t)}</label>`).join('')}</div></div>
  </div>
  <label class="mk" style="margin-top:14px"><input type="checkbox" id="c-mail" ${f.mail&&A.mcp?'checked':''} ${A.mcp?'':'disabled'}>계약 완료 때 업체에 입력 안내 메일 보내기${A.mcp?.test?' (테스트: 실제로 보내지 않고 테스트 메일함에 기록)':''}</label>
  <div class="btns"><button class="btn" data-act="csave">임시 저장</button><button class="btn pri" data-act="cdone" style="flex:1">계약 완료, 업체에 입력 요청</button></div></div>`:'';
 paint(`<div class="ph"><div><h1>계약 현황</h1><p class="lead">위에는 계약 목록, 아래는 작성창입니다. 계약을 완료하면 업체 담당자에게 입력 안내 메일이 갑니다</p></div>${canCon()?'<button class="btn pri" data-act="cgo">+ 새 계약 쓰기</button>':''}</div>
 ${split('con',`<div class="tw"><div class="tbar"><h2 class="tbh">계약 목록 <small class="note">${cs.length}건 · 계약 완료 ${nd}건</small></h2>${form?spBtn('con'):''}</div>
 <table class="tbl stack"><thead><tr><th>협력업체</th><th>계약명 · 현장</th><th>계약 공종</th><th>진행</th><th class="r">기한</th><th>상태</th><th>안내 메일</th><th></th></tr></thead><tbody>${cs.length?cs.map(row).join(''):`<tr><td colspan="8" class="empty">등록된 계약이 없습니다${canCon()?'. 아래 작성창에서 계약을 등록합니다':''}</td></tr>`}</tbody></table></div>`,form)}`,'con');
}
function cSug(){}
async function conSave(a,b){
 const f=A.cf,vname=f.vname.trim();
 if(!f.site)return toast('현장이 없습니다');if(!vname)return toast('업체명을 적어 주세요');if(!f.trades.length)return toast('계약 공종을 하나 이상 골라 주세요');if(a==='cdone'&&!f.deadline)return toast('제출 기한을 달력에서 골라 주세요');
 if(f.email&&!EMAIL.test(f.email))return toast('담당자 이메일 형식을 확인해 주세요');
 b.disabled=true;let v=A.vendors.find(x=>x.name===vname);
 try{if(!v){const vid='V'+rid()+rid();v={id:vid,name:vname,bizNo:'',trades:[],contacts:[],memo:''};await docRef('vendors',vid).set({name:vname,bizNo:'',trades:[],contacts:[],memo:'',createdAt:T(),updatedAt:T(),by:A.uid})}
  const cts=[...(v.contacts||[])];if(f.email&&!cts.some(c=>c.email===f.email))cts.push({trade:f.trades[0],name:'',title:'',email:f.email,phone:'',mail:true});
  v={...v,contacts:cts};await docRef('vendors',v.id).update({contacts:cts,trades:[...new Set([...(v.trades||[]),...f.trades])],updatedAt:T()});
 }catch(e){b.disabled=false;return toast(dbErr(e))}
 const id=f.edit&&A.contracts.some(c=>c.id===f.edit)?f.edit:newId('CT'),ref=docRef('contracts',id);
 const base={site:f.site,trades:[...f.trades],trade:f.trades[0],vendor:v.name,vendorId:v.id,name:f.name.trim(),date:f.date,deadline:f.deadline,email:f.email,status:a==='cdone'?'done':'draft',updatedAt:T(),by:A.uid,...(a==='cdone'?{doneAt:T()}:{})};
 try{const ex=await ref.get();if(ex)await ref.update(base);else await ref.set({...base,createdAt:T()});
  const mail=a==='cdone'&&f.mail&&A.mcp;A.cf=null;A.painted='';conView();toast(a==='cdone'?`${v.name} 계약을 완료했습니다`:'임시 저장했습니다');if(mail)await sendMail(id,v,base)
 }catch(e){toast(dbErr(e))}b.disabled=false}
async function sendMail(cid,vv,cc){
 const c=cc||A.contracts.find(x=>x.id===cid)||(await docRef('contracts',cid).get());if(!c)return;
 const v=vv||A.vendors.find(x=>x.id===c.vendorId)||A.vendors.find(x=>x.name===c.vendor),to=[...new Set([...(c.email&&EMAIL.test(c.email)?[c.email]:[]),...mailable(v).map(x=>x.email)])];
 const ref=docRef('contracts',cid);
 if(!to.length){toast('안내 메일 받을 이메일이 없습니다. 계약에 담당자 이메일을 넣어 주세요');try{await ref.update({mail:{at:T(),ok:false,to:[],err:'이메일 없음'}})}catch(e){}return}
 if(!A.mcp)return toast(mailErr({code:'no_mcp'}));
 const tr=(c.trades||[c.trade]).filter(Boolean),chk=(A.cfg.checklist||DEF_CHK).map(x=>`   - ${x.k}`).join('\n');
 const body=`${c.vendor} 담당자님께,

${A.cfg.company} ${sname(c.site)} 현장 ${c.name||''} 계약이 완료되어 자재공급원 승인 절차를 안내드립니다.

[계약 공종]
${tr.map(t=>'- '+t).join('\n')}

[입력·제출 기한] ${c.deadline||'-'}

[진행 순서]
1. 아래 링크로 건설자재ON에 접속합니다. 로그인하면 자재 등록 화면이 바로 열립니다 (처음이면 사용 신청을 합니다. 역할: 협력업체, 업체명: ${c.vendor})
2. 자재 등록 화면에서 공종별로 자재를 입력합니다 (자재종류, 설계·시방 기준 규격, 반입자재 규격, 자재업체, 자재업체 담당자, 반입 예정일)
3. 승인서류 제출 메뉴에서 공종·자재업체별로 아래 서류를 올립니다
${chk}
4. 기본 정보 › 업체정보·담당자 메뉴에서 회사 정보와 공종별 담당자를 확인합니다

${SITE_URL}#items

${A.cfg.company} ${sname(c.site)} 현장 드림`;
 toast('메일을 보내는 중입니다');
 try{await A.mcp.send({to,subject:`[${A.cfg.company}] ${sname(c.site)} 자재공급원 승인 입력 요청 (기한 ${c.deadline||'-'})`,body});
  await ref.update({mail:{at:T(),ok:true,to,by:A.uid}});toast(`${to.length}명에게 안내 메일을 보냈습니다`+MAILNOTE())}
 catch(e){const m=mailErr(e);
  toast(m);try{await ref.update({mail:{at:T(),ok:false,to,err:str(e?.code||'error',40)}})}catch(x){}}}

/* ---------- 자재 등록 ---------- */
const itBlank=()=>({kind:'',specDesign:'',specIn:'',maker:'',makerContact:'',makerPhone:'',due:''});
function itemView(){
 const m=mem(),vend=m.role==='vendor';
 const vsel=vend?A.vendors.find(v=>v.name===m.vendor):A.vendors.find(v=>v.id===A.ivid);
 const cs=vsel?A.contracts.filter(c=>inSite(c)&&c.status==='done'&&(c.vendorId===vsel.id||c.vendor===vsel.name)):[];
 const tr=[];for(const c of cs)for(const t of (c.trades||[c.trade]).filter(Boolean))tr.push({t,c});
 const its=vsel?A.items.filter(i=>(i.vendorId===vsel.id||i.vendor===vsel.name)&&inSite(i)):[];
 const makers=[...new Set(A.items.map(i=>i.maker).filter(Boolean))];
 const f=A.itf,subOf=i=>A.subs.find(s=>s.id===i.subId);A._itv={v:vsel,tr};
 const sec=({t,c})=>{const L=its.filter(i=>i.trade===t&&i.contractId===c.id),open=f&&f.trade===t&&f.contractId===c.id;
  const mk=[...new Set(L.map(i=>i.maker))];
  return`<div class="card tcard"><div class="ch"><div><h2>${esc(t)}</h2><p class="note" style="margin:2px 0 0">${esc(sname(c.site))} · ${esc(c.name||'')} · 기한 ${esc(c.deadline||'-')} · 자재 ${L.length}종, 자재업체 ${mk.length}곳 → 서류 제출 ${mk.length}건</p></div>${open?'':`<button class="btn sm pri" data-act="iadd" data-v="${esc(c.id)}|${esc(t)}">+ 자재 추가</button>`}</div>
  ${L.length?`<div class="tw" style="box-shadow:none"><table class="tbl stack"><thead><tr><th>자재종류</th><th>설계·시방 기준 규격</th><th>반입자재 규격</th><th>자재업체 · 담당</th><th class="r">반입 예정</th><th>서류</th><th></th></tr></thead><tbody>${L.map(i=>{const sb=subOf(i),lock=sb&&!['req','fix'].includes(sb.stage);return`<tr><td><b style="font-weight:500">${esc(i.kind)}</b></td><td>${esc(i.specDesign||'-')}</td><td>${esc(i.specIn||'-')}</td><td>${esc(i.maker)}<br><small class="note">${esc(i.makerContact||'')} ${esc(i.makerPhone||'')}</small></td><td class="r num">${esc(i.due||'-')}</td><td>${sb?pill(sb.stage):''}</td><td class="r">${lock?'':`<span class="rowx" style="justify-content:flex-end"><button class="btn sm" data-act="iedit" data-v="${esc(i.id)}">고치기</button><button class="btn sm ng" data-act="idel" data-v="${esc(i.id)}">${A.conf==='i'+i.id?'한 번 더':'빼기'}</button></span>`}</td></tr>`}).join('')}</tbody></table></div>`:open?'':'<p class="note">아직 등록한 자재가 없습니다</p>'}
  ${open?`<div class="vbox iform"><h4>${f.id?'자재 고치기':'자재 추가'}</h4><div class="fg">
   <div><label for="i-kind">자재종류</label><input id="i-kind" value="${esc(f.kind)}" placeholder="예: 레미콘"></div>
   <div><label for="i-due">반입 예정일</label><input id="i-due" type="date" value="${esc(f.due)}"></div>
   <div><label for="i-sd">설계·시방 기준 규격</label><input id="i-sd" value="${esc(f.specDesign)}" placeholder="예: 25-24-150, KS F 4009"></div>
   <div><label for="i-si">반입자재 규격</label><input id="i-si" value="${esc(f.specIn)}" placeholder="예: 25-24-150"></div>
   <label class="mk w"><input type="checkbox" id="i-same" ${f.same?'checked':''}>자재업체가 협력업체(${esc(vsel?.name||'')})와 같음 · 직접 제조·납품</label>
   <div class="w"><label for="i-mk">자재업체</label><input id="i-mk" list="i-mkl" value="${esc(f.maker)}" placeholder="예: 동해레미콘" autocomplete="off"><datalist id="i-mkl">${makers.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></div>
   <div><label for="i-mc">자재업체 담당자명</label><input id="i-mc" value="${esc(f.makerContact)}" placeholder="예: 김민수"></div>
   <div><label for="i-mp">자재업체 담당자 전화번호</label><input id="i-mp" data-fmt="tel" type="tel" inputmode="numeric" value="${esc(f.makerPhone)}" placeholder="숫자만 (예: 01012345678)"></div>
  </div><div class="btns"><button class="btn" data-act="icancel">취소</button><button class="btn" data-act="isave" data-v="more">저장하고 하나 더</button><button class="btn pri" data-act="isave" style="flex:1">${f.id?'고친 내용 저장':'자재 저장'}</button></div></div>`:''}
  </div>`};
 paint(`<div class="ph"><div><h1>자재 등록</h1><p class="lead">계약 공종별로 반입할 자재를 입력합니다. 같은 공종 안에서 자재업체마다 승인서류 제출 건이 하나씩 자동으로 만들어집니다</p></div>${vsel?'<a class="btn" href="#submit">승인서류 제출로</a>':''}</div>
 ${vend?'':`<div class="card" style="margin-bottom:16px"><label for="i-find" class="lb">협력업체</label><input id="i-find" type="search" value="${esc(A.iq||(vsel?vsel.name:''))}" placeholder="업체명 또는 사업자등록번호" autocomplete="off"><div id="i-sug"></div></div>`}
 ${vsel&&tr.length&&A.dl?`<div class="card xlcard"><div><h2>엑셀로 한꺼번에 등록</h2><p class="note" style="margin:2px 0 0">양식을 내려받아 채운 뒤 올리면 미리보기에서 확인하고 등록합니다</p></div><span class="rowx"><button class="btn sm" data-act="xlt">양식 내려받기</button><label class="cam"><input id="i-xl" type="file" accept=".xlsx,.xls" hidden><span class="btn sm pri">엑셀 올리기</span></label></span></div>`:''}
 ${A.xl&&vsel&&A.xl.vid===vsel.id?xlPreview():''}
 ${!vsel?(vend?center('업체 정보가 없습니다','업체정보·담당자 메뉴에서 회사 정보를 먼저 저장해 주세요.'):'<div class="card empty">협력업체를 찾아 고르면 계약 공종이 나옵니다</div>')
  :tr.length?`<div class="flow">${tr.map(sec).join('')}</div>`:center('완료된 계약이 없습니다',vend?'원청이 계약을 완료하면 계약 공종이 여기에 나옵니다.':'계약 현황에서 이 업체의 계약을 먼저 완료해 주세요.')}`,'itm');
 iSug();
}
function iSug(){const e=$('#i-sug');if(!e)return;const q=A.iq||'';const ms=vendMatch(q).filter(v=>v.id!==A.ivid);e.innerHTML=q.trim()&&ms.length?`<ul class="sug">${ms.map(v=>`<li><button data-act="ipick" data-v="${esc(v.id)}"><b>${esc(v.name)}</b><span>${esc(v.bizNo||'')} · 계약 ${A.contracts.filter(c=>c.vendorId===v.id||c.vendor===v.name).length}건</span></button></li>`).join('')}</ul>`:''}
async function addItem(c,f){
 const v=A.vendors.find(x=>x.id===c.vendorId)||A.vendors.find(x=>x.name===c.vendor);
 const id=f.id||'I'+rid()+rid()+rid(),data={site:c.site,contractId:c.id,vendorId:v?.id||'',vendor:c.vendor,trade:f.trade,kind:f.kind.trim().slice(0,80),specDesign:(f.specDesign||'').trim().slice(0,120),specIn:(f.specIn||'').trim().slice(0,120),maker:(f.maker||'').trim().slice(0,80)||c.vendor,makerContact:(f.makerContact||'').trim().slice(0,40),makerPhone:fmtTel(f.makerPhone||''),due:f.due||'',updatedAt:T()};
 const prev=A.items.find(i=>i.id===id);
 let sid=prev&&prev.maker===data.maker?prev.subId:'';const sb=sid&&A.subs.find(x=>x.id===sid);if(sb&&!['req','fix'].includes(sb.stage))sid='';
 if(!sid){const g=A.subs.find(x=>x.site===data.site&&x.contractId===c.id&&x.trade===data.trade&&x.maker===data.maker&&['req','fix'].includes(x.stage))||(A._newSubs||[]).find(x=>x.site===data.site&&x.contractId===c.id&&x.trade===data.trade&&x.maker===data.maker);sid=g?.id||''}
 if(prev&&prev.subId&&prev.subId!==sid)await regroup(prev.subId,id,null);
 if(!sid){sid=newId('MS');(A._newSubs=A._newSubs||[]).push({id:sid,site:data.site,contractId:c.id,trade:data.trade,maker:data.maker});await docRef('subs',sid).set({no:sid,site:data.site,trade:data.trade,vendor:data.vendor,maker:data.maker,makerContact:data.makerContact,makerPhone:data.makerPhone,mat:'',spec:'',std:'',items:[],due:'',deadline:c.deadline||'',contractId:c.id,files:[],stage:'req',rev:1,ai:null,line:{},supMode:'',cond:'',createdAt:T(),updatedAt:T(),by:A.uid,hist:[H('req',`자재 등록으로 서류 제출 건 생성 (${data.trade} · ${data.maker})`)]})}
 data.subId=sid;if(prev)await docRef('items',id).update(data);else await docRef('items',id).set({...data,createdAt:T(),by:A.uid});
 await regroup(sid,id,{id,...data});return data}
async function itemSave(more,b){
 const f=A.itf;if(!f.kind.trim())return toast('자재종류를 적어 주세요');if(!f.maker.trim())return toast('자재업체를 적어 주세요');
 const c=A.contracts.find(x=>x.id===f.contractId);if(!c)return;b.disabled=true;
 try{const data=await addItem(c,f);toast(f.id?'고쳤습니다':'자재를 저장했습니다');A.itf=more?{...itBlank(),trade:f.trade,contractId:f.contractId,maker:data.maker,makerContact:data.makerContact,makerPhone:data.makerPhone,carry:true,same:f.same}:null;A.painted='';itemView()}catch(e){toast(dbErr(e))}b.disabled=false}
async function regroup(sid,itemId,item){const ref=docRef('subs',sid),sn=await ref.get();if(!sn)return;const s=sn;
 const L=(s.items||[]).filter(i=>i.id!==itemId);if(item)L.push({id:item.id,kind:item.kind,specDesign:item.specDesign,specIn:item.specIn,due:item.due});
 if(!L.length&&s.stage==='req'){await ref.delete();return}
 const dues=L.map(i=>i.due).filter(Boolean).sort();
 await ref.update({items:L,mat:L.map(i=>i.kind).join(', '),spec:L.map(i=>i.specIn).filter(Boolean).join(', '),std:L.map(i=>`${i.kind} ${i.specDesign||''}`.trim()).join(', '),due:dues[0]||'',...(item?{maker:item.maker,makerContact:item.makerContact,makerPhone:item.makerPhone}:{}),updatedAt:T()})}
async function itemDel(id){const i=A.items.find(x=>x.id===id);if(!i)return;try{if(i.subId)await regroup(i.subId,id,null);await docRef('items',id).delete();toast('뺐습니다')}catch(e){toast(dbErr(e))}}
/* ---------- 펼치기·접기 (공통) ----------
   내용이 많은 부분은 접어 두고 제목 줄을 눌렀을 때만 엽니다. 화면 전체 스크롤은 그대로입니다.
   연 상태는 A.fold에 기억해서 데이터가 바뀌어 화면을 다시 그려도 유지되고, 새로고침하면 다시 접힙니다.
   fold(키, 제목 HTML, 내용 HTML, {open: 처음에 열어 둘지, cls: 덧붙일 클래스}) */
const isOpen=(k,def)=>k in A.fold?A.fold[k]:!!def;
const fold=(k,head,body,o={})=>`<details class="fold${o.cls?' '+o.cls:''}" data-fold="${esc(k)}"${isOpen(k,o.open)?' open':''}><summary><span class="fh">${head}</span><span class="fz" aria-hidden="true"></span></summary><div class="fb">${body}</div></details>`;
const foldAll=pre=>`<span class="foldall"><button class="lk" data-act="foldall" data-v="${esc(pre)}" data-o="1">모두 펼치기</button><button class="lk" data-act="foldall" data-v="${esc(pre)}" data-o="0">모두 접기</button></span>`;
/* 위 목록에서 행을 고르면 아래 작성창으로 내려가고, 새로 쓰기면 첫 칸에 커서를 둡니다 */
const goForm=(id,fsel)=>setTimeout(()=>{const e=document.getElementById(id);if(!e)return;e.scrollIntoView({behavior:'smooth',block:'start'});if(fsel)e.querySelector(fsel)?.focus({preventScroll:true})},0);
document.addEventListener('toggle',e=>{const d=e.target;if(d&&d.tagName==='DETAILS'&&d.dataset.fold)A.fold[d.dataset.fold]=d.open},true);
/* ---------- 공급원승인: 공통 조각 ---------- */
/* 대시보드 공급원 승인 단계 (결정 사항): 승인요청 / 원청검토대기 / 승인 / 감리검토대기 / 감리승인 / 부적합. 서류 제출 대기(req)는 단계 줄 밖에서 따로 셉니다 */
/* 공급원 승인 단계 (2026-12-08 사용자 결정): 서류 제출 대기 > AI 1차 검토 > 원청(회사명) 검토 대기 > 감리 검토 대기 > 감리 승인.
   부적합·보완은 따로 칸을 두지 않고, 생긴 단계 안에서 빨간색으로 셉니다.
   - AI 1차 검토: AI가 부적합·보완으로 본 건(원청 확인 전) + 그 결과로 업체에 보완을 요청한 건
   - 원청 검토 대기: AI 적합(또는 AI 없이 넘긴) 뒤 작성·검토·승인 중인 건. 품질팀장·현장소장 반려는 빨강
   - 감리 검토 대기: 감리 결재 중. 감리 반려(업체 보완)는 빨강 */
const fixFrom=s=>s.fixFrom||([...(s.hist||[])].reverse().find(h=>h.act==='fix'||h.act==='rej')?.act==='rej'?'sup':'ai');
function g1(s){switch(s.stage){case'req':return{k:'req'};case'ai':return{k:'ai'};
 case'fix':return fixFrom(s)==='sup'?{k:'sup',bad:'감리 반려 · 업체 보완 중'}:{k:'ai',bad:'보완 요청 · 업체 보완 중'};
 case'review':return s.ai&&s.ai.verdict!=='적합'&&(s.hist||[]).slice(-1)[0]?.act!=='back'?{k:'ai',bad:'AI 부적합 · 원청 확인 필요'}:(s.hist||[]).slice(-1)[0]?.act==='back'?{k:'dl',bad:'내부 반려 · 다시 작성'}:{k:'dl'};
 case'qa':case'pm':case'ready':return{k:'dl'};case'sup':return{k:'sup'};case'done':case'cond':return{k:'fin'}}return{k:'etc'}}
const G1DEF=()=>[['req','서류 제출 대기','ty','업체가 승인서류를 올릴 차례'],['ai','AI 1차 검토','tg','업체 제출 → AI 1차 검토 → 원청 확인. AI 부적합과 업체 보완 요청 건은 빨간색으로 셉니다'],['dl',(A.cfg?.company||'원청')+' 검토 대기','tg','AI 1차 검토 적합 → 작성 → 품질팀장 검토 → 현장소장 승인 → 감리 제출. 내부 반려는 빨간색'],['sup','감리 검토 대기','tg','감리 결재 중. 감리 반려(업체 보완)는 빨간색'],['fin','감리 승인','tb','감리 승인 (조건부 포함)']];
const G1of=subs=>G1DEF().map(([k,l,c,t])=>{const L=subs.filter(s=>g1(s).k===k);return{k,l,c,t,n:L.length,bad:L.filter(s=>g1(s).bad).length}});
/* 단계 거르기 키: 'ai' = 그 단계 전체, 'ai!' = 그 단계의 부적합·보완만 */
const stIn=(s,key)=>{const only=key.endsWith('!'),g=g1(s);return g.k===(only?key.slice(0,-1):key)&&(!only||!!g.bad)};
const spill=s=>{const g=g1(s);return g.bad?tpill(g.bad,'tr'):pill(s.stage)};
/* 대시보드 반입검수 단계 (결정 사항): 검수요청 / 검수승인 / 부적합 / 승인 */
const G2of=mats=>{const q=mats.flatMap(reqs),c=st=>q.filter(x=>x.stage===st).length;return[['검수요청',['req'],'tg','원청 → 감리 검수요청 · 합동 검수 대기'],['검수승인',['pass'],'tg','원청·감리 합동 검수 적합 · 감리 승인 대기'],['부적합',['ng'],'tr','검수 부적합'],['승인',['ok'],'tb','감리 승인 · 원청에 통보']].map(x=>({l:x[0],k:x[1],c:x[2],t:x[3],n:c(x[1][0])}))};
const stepRow=(G,key,act)=>{const mx=Math.max(1,...G.map(x=>x.n));return`<div class="steps2" style="--n:${G.length}">${G.map(x=>{const v=x.k.join?x.k.join(','):x.k;return`<button class="s2 ${x.c==='tr'?'bad sep':''}${x.bad?' hasbad':''}" title="${esc(x.t||'')}" aria-pressed="${act!=null&&(act===v||act===v+'!')}" data-act="${key}" data-v="${v}" style="--c:var(--${x.c})"><span class="sl">${esc(x.l)}</span><b>${x.n}</b>${x.bad?`<span class="s2b">부적합·보완 ${x.bad}</span>`:''}<span class="pb"><i style="width:${x.n/mx*100}%"></i></span></button>`}).join('')}</div>`};
const pipe1=()=>`<div class="grp" style="margin-bottom:16px"><div class="gh" style="margin-bottom:12px"><h2>단계별 현황</h2><span class="tot">칸을 누르면 그 단계만 봅니다 · 빨간 글씨는 그 단계에서 생긴 부적합·보완${(()=>{const n=vis().filter(s=>g1(s).bad).length;return n?` · <button class="lk" data-act="st" data-v="bad"><b style="color:var(--tr)">${n}</b>건만 보기</button>`:''})()}</span></div>${stepRow(G1of(vis()),'st',A.rstage)}${waitBox(W1of(vis()),1)}</div>`;
const pipe2=()=>`<div class="grp" style="margin-bottom:16px">${stepRow(G2of(visM()),'ist')}</div>`;
/* 단계별 대기 업체·공종: 업체 하나에 공종이 여러 개일 수 있어 업체별로 묶고 공종을 이어 씀. 끝난 단계(감리 승인, 검수 승인)는 빼고, 업체는 단계마다 4곳까지만 보여 줌 */
const W1of=subs=>G1of(subs).filter(g=>g.k!=='fin').map(g=>({...g,its:subs.filter(s=>g1(s).k===g.k).map(s=>({v:s.vendor,t:s.trade}))}));
const W2of=mats=>G2of(mats).filter(g=>g.k[0]!=='ok').map(g=>({...g,its:mats.flatMap(m=>reqs(m).filter(q=>q.stage===g.k[0]).map(()=>({v:m.vendor,t:m.trade})))}));
/* 처음에는 접혀 있고 제목 줄에 대기 업체 수와 건수만 보입니다. 누르면 단계별 목록이 열립니다 (대시보드와 공급원승인 현황이 같은 상태를 씀) */
function waitBox(W,grp){const L=W.filter(g=>g.its.length),MAXV=4;
 if(!L.length)return'';
 const nv=new Set(L.flatMap(g=>g.its.map(x=>x.v||'업체 미지정'))).size,ni=L.reduce((a,g)=>a+g.its.length,0);
 return`<div class="wait">${fold('wait'+grp,`<span class="wh">단계별 대기 업체 · 공종</span><span class="wn">${nv}곳 · ${ni}건</span>`,`<div class="wgrid">${L.map(g=>{const by=new Map();
  for(const x of g.its){const v=x.v||'업체 미지정',t=x.t||'공종 미지정';if(!by.has(v))by.set(v,new Map());by.get(v).set(t,(by.get(v).get(t)||0)+1)}
  const tot=m=>[...m.values()].reduce((a,b)=>a+b,0),vs=[...by].sort((a,b)=>tot(b[1])-tot(a[1])||a[0].localeCompare(b[0],'ko')),st=g.k.join?g.k.join(','):g.k;
  return`<div class="wr"><span class="wl" style="--c:var(--${g.c})">${esc(g.l)} <b>${g.its.length}</b></span><span class="wc">${vs.slice(0,MAXV).map(([v,m])=>`<button class="wv" data-act="wv" data-g="${grp}" data-st="${st}" data-v="${esc(v)}" title="${esc(v)} 건만 목록에서 봅니다"><b>${esc(v)}</b>${[...m].map(([t,n])=>esc(t)+(n>1?` <i>${n}</i>`:'')).join(' · ')}</button>`).join('')}${vs.length>MAXV?`<button class="wv more" data-act="${grp===1?'st':'ist'}" data-v="${st}">외 ${vs.length-MAXV}곳</button>`:''}</span></div>`}).join('')}</div>`)}</div>`}
/* 업체 공급원승인 현황: 지금 해야 할 일(노랑) / 진행 중(초록) / 완료(파랑) 세 칸. 위 숫자 칸과 아래 목록이 같은 열·같은 색 */
function venReqView(){
 const m=mem(),subs=vis(),c=st=>subs.filter(s=>st.includes(s.stage)),upd=(a,b)=>(b.updatedAt||0)-(a.updatedAt||0);
 const todo=c(['fix','req']).sort((a,b)=>(a.stage==='fix'?0:1)-(b.stage==='fix'?0:1)||(a.deadline||'9').localeCompare(b.deadline||'9')),wip=c(['ai','review','qa','pm','ready','sup']).sort(upd),fin=c(['done','cond']).sort(upd);
 const over=todo.filter(s=>s.stage==='req'&&s.deadline&&s.deadline<today()).length,nfix=todo.filter(s=>s.stage==='fix').length,MAXF=6;
 const card=s=>{const o=s.stage==='req'&&s.deadline&&s.deadline<today();return`<li><button data-act="open" data-v="${esc(s.id)}"><span><b style="font-weight:500">${esc(s.mat||s.maker||'자재')}</b> <small>${esc(s.maker||'')}</small></span>${pill(s.stage)}<small>${esc(sname(s.site))} · ${esc(s.trade)}${s.stage==='req'?` · <span style="color:var(--${o?'tr':'mut'})">기한 ${esc(s.deadline||'-')}${o?' 지남':''}</span>`:''}${s.stage==='fix'&&s.fixNote?` · <span style="color:var(--tr)">${esc(s.fixNote.slice(0,60))}</span>`:''}</small></button></li>`};
 const ul=L=>`<ul class="todo">${L.map(card).join('')}</ul>`;
 const col=(c,lab,n,sub,note,list,empty,foldKey)=>`<div class="vcol" style="--c:var(--${c})"><div class="k"><span>${lab}</span><b>${n}</b><small>${sub}</small></div><div class="card vlist"><h3>${lab} <small class="note">${n}건</small></h3><p class="note">${note}</p>${!list.length?`<p class="note">${empty}</p>`:foldKey&&list.length>MAXF?ul(list.slice(0,MAXF))+fold(foldKey,`<span class="fnote">나머지 ${list.length-MAXF}건</span>`,ul(list.slice(MAXF))):ul(list)}</div></div>`;
 paint(`<div class="ph"><div><h1>${esc(m.vendor||'우리 회사')} 공급원승인 현황</h1><p class="lead">요청받은 자재의 서류 제출과 승인 진행 상황입니다. 왼쪽부터 지금 해야 할 일 → 진행 중 → 완료 순서입니다</p></div><a class="btn pri" href="#submit">서류 제출하기</a></div>
 <div class="mlegend">${tlegend()}</div>
 <div class="v3">
  ${col('ty','지금 해야 할 일',todo.length,`제출 ${todo.length-nfix} · 보완 필요 ${nfix}${over?` · 기한 지남 ${over}`:''}`,'제출하거나 보완할 서류입니다. 눌러서 올립니다',todo,'지금 할 일이 없습니다')}
  ${col('tg','진행 중',wip.length,'원청·감리 검토 중','AI 검토 → 원청 결재 → 감리 결재 순으로 진행됩니다',wip,'진행 중인 건이 없습니다')}
  ${col('tb','완료',fin.length,`조건부 승인 ${fin.filter(s=>s.stage==='cond').length}건 포함`,'감리 승인을 받은 자재입니다. 승인자재 대장에도 들어갑니다',fin,'아직 없습니다','vr-fin')}
 </div>`,'vreq');
}
function subList(){const e=$('#sublist');if(!e)return;const m=mem(),vend=m.role==='vendor';
 const L=vis().filter(s=>['req','fix'].includes(s.stage)).sort((a,b)=>(a.deadline||'9').localeCompare(b.deadline||'9'));
 e.innerHTML=`<div class="card"><div class="ch"><div><h2>${vend?'제출할 서류':'업체 제출 대기'} <small class="note">${L.length}건</small></h2><p class="note" style="margin:2px 0 0">${vend?'계약 완료로 요청됐거나 보완 요청을 받은 자재입니다. 눌러서 서류를 올립니다':'서류 요청(계약 완료)과 보완 요청 뒤 업체 제출을 기다리는 건입니다'}</p></div></div>
 ${L.length?`<div class="tw" style="box-shadow:none"><table class="tbl stack"><thead><tr><th>자재</th>${vend?'':'<th>업체</th>'}<th>현장 · 공종</th><th>구분</th><th class="r">기한</th><th></th></tr></thead><tbody>${L.map(s=>{const over=s.deadline&&s.deadline<today();return`<tr class="ck" data-act="open" data-v="${esc(s.id)}"><td><b style="font-weight:500">${esc(s.mat)}</b> <small style="color:var(--mut)">${esc(s.spec||'')}</small></td>${vend?'':`<td>${esc(s.vendor)}</td>`}<td>${esc(sname(s.site))} · ${esc(s.trade)}</td><td>${pill(s.stage)}</td><td class="r num" style="color:var(--${over&&s.stage==='req'?'ng':'ink'})">${esc(s.deadline||'-')}</td><td class="r">${canAct(s)?'<span class="btn sm pri">서류 올리기</span>':''}</td></tr>`}).join('')}</tbody></table></div>`:'<p class="note">대기 중인 건이 없습니다</p>'}</div>`}
/* ---------- 자재검수: 사진 · 검수대장 ---------- */
const ALLOWIMG=['image/jpeg','image/png','image/webp','image/gif'];
async function shrink(f){try{const bm=await createImageBitmap(f);const sc=Math.min(1,1600/Math.max(bm.width,bm.height)),cv=document.createElement('canvas');cv.width=Math.round(bm.width*sc);cv.height=Math.round(bm.height*sc);cv.getContext('2d').drawImage(bm,0,0,cv.width,cv.height);const b=await new Promise(r=>cv.toBlob(r,'image/jpeg',.82));return new File([b],(f.name||'photo').replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'})}catch(e){return ALLOWIMG.includes(f.type)?f:null}}
async function upPhotos(files){const out=[];for(const f of files){const g=await shrink(f);if(!g){toast('읽을 수 없는 사진 형식입니다 (JPG·PNG로 찍어 주세요)');continue}const r=await A.assets.upload(g,{type:g.type||'image/jpeg'});out.push({id:r.id,name:g.name,at:T(),uid:A.uid})}return out}
const thumbs=q=>(q.photos||[]).length?`<div class="thumbs">${q.photos.map(p=>`<button class="th" data-act="photo" data-v="${esc(p.id)}" aria-label="사진 크게 보기"><img data-fid="${esc(p.id)}" alt="검수 사진" loading="lazy"></button>`).join('')}</div>`:'';
function showPhoto(id){let lb=$('#lb');if(!lb){lb=document.createElement('div');lb.id='lb';lb.className='lightbox';lb.dataset.act='lbclose';document.body.append(lb)}lb.innerHTML=`<img data-fid="${esc(id)}" alt="검수 사진"><button class="x" data-act="lbclose" aria-label="닫기">×</button>`;lb.hidden=false}
/* ---------- 엑셀·ZIP 내보내기 ---------- */
const XLSXJS='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
async function xlsxSave(name,sheets){try{await load(XLSXJS)}catch(e){return toast('엑셀 기능을 불러오지 못했습니다')}const X=window.XLSX,wb=X.utils.book_new();
 for(const [sn,rows,w] of sheets){const ws=X.utils.aoa_to_sheet(rows);ws['!cols']=(w||rows[0].map(()=>16)).map(x=>({wch:x}));X.utils.book_append_sheet(wb,ws,sn.slice(0,30))}
 await save(safeName(name)+'.xlsx',new Blob([X.write(wb,{type:'array',bookType:'xlsx'})]))}
async function dlReg(){const ms=regRows();await xlsxSave(`${A.cfg.company} 승인자재 대장 ${today()}`,[['승인자재 대장',[['현장','공종','협력업체','자재업체','자재','반입자재 규격','설계·시방 기준','승인구분','승인조건','승인일','요청번호'],...ms.map(m=>[sname(m.site),m.trade,m.vendor,m.maker||m.vendor,m.name,m.spec||'',m.specDesign||'',m.appr,m.cond||'',m.approvedAt?fy(m.approvedAt):'',m.subId||''])],[16,14,14,14,16,16,18,8,20,11,18]]])}
async function dlMatXl(){await xlsxSave(`${A.cfg.company} 반입 가능 자재 ${today()}`,[['반입 가능 자재',[['협력업체','공종','자재','승인 규격','자재업체','현장','승인','반입 건수','최근 검수'],...visM().map(m=>{const r=reqs(m),l=r[r.length-1];return[m.vendor,m.trade,m.name,m.spec||'',m.maker||m.vendor,sname(m.site),m.appr,r.length,l?IST[l.stage]?.[0]||l.stage:'반입 전']})],[14,14,16,16,14,16,8,9,14]]])}
async function dlLog(){const rows=[['반입일','현장','공종','협력업체','자재업체','자재','승인 규격','반입 수량','단계','송장 AI','포장 AI','송장','포장 사진','규격 사진','검수요청일','합동 검수일','승인일','최근 처리']];
 for(const m of visM())for(const r of reqs(m)){const h=(r.hist||[]).slice(-1)[0]||{};rows.push([r.date,sname(m.site),m.trade,m.vendor,m.maker||m.vendor,m.name,m.spec||'',r.qty||'',IST[r.stage]?.[0]||r.stage,r.invAI?.verdict||'',r.packAI?.verdict||'',(r.invFiles||[]).length,(r.packPhotos||[]).length,(r.specPhotos||[]).length+(r.photos||[]).length,r.reqAt?fy(r.reqAt):'',r.passAt?fy(r.passAt):'',r.okAt?fy(r.okAt):'',(h.text||'')+(h.note?': '+h.note:'')])}
 await xlsxSave(`${A.cfg.company} 검수대장 ${today()}`,[['검수대장',rows,[11,16,14,14,14,14,14,10,14,8,8,6,8,8,11,11,11,30]]])}
function ilogView(){
 const ms=visM(),all=A.site==='all',f=A.ilf||'all',q=(A.ilq||'').toLowerCase();
 const rows=[];for(const m of ms)for(const r of reqs(m))rows.push([m,r]);
 const L=rows.filter(([m,r])=>(f==='all'||r.stage===f)&&(!q||(m.name+m.vendor+(m.maker||'')+(r.note||'')+(r.qty||'')).toLowerCase().includes(q))).sort((a,b)=>(b[1].date||'').localeCompare(a[1].date||'')||(b[1].at||0)-(a[1].at||0));
 const seg=[['all','전체',rows.length],...['plan','inv','req','pass','ok','ng'].map(k=>[k,IST[k][0],rows.filter(r=>r[1].stage===k).length])];
 paint(`<div class="ph"><div><h1>검수대장</h1><p class="lead">반입 검수 기록 전체입니다. 행을 누르면 송장·사진·AI 결과와 이력을 봅니다</p></div>${A.dl?'<button class="btn" data-act="xllog">엑셀 내려받기</button>':''}</div>
 <div class="tw"><div class="tbar"><div class="seg">${seg.map(x=>`<button data-act="ilf" data-v="${x[0]}" aria-selected="${f===x[0]}">${x[1]} <b>${x[2]}</b></button>`).join('')}</div><input id="ilq" type="search" placeholder="자재, 업체, 메모 찾기" value="${esc(A.ilq||'')}"></div>
 <table class="tbl stack"><thead><tr><th class="r">반입일</th>${all?'<th>현장</th>':''}<th>공종</th><th>자재</th><th>협력업체 · 자재업체</th><th>수량</th><th>송장 AI</th><th>포장 AI</th><th class="r">사진</th><th>단계</th></tr></thead><tbody>
 ${L.length?L.map(([m,r])=>`<tr class="ck" data-act="openq" data-v="${esc(m.id)}|${esc(r.id)}"><td class="r num">${esc(r.date||'')}</td>${all?`<td>${esc(sname(m.site))}</td>`:''}<td>${esc(m.trade)}</td><td><b style="font-weight:500">${esc(m.name)}</b> <small class="note">${esc(m.spec||'')}</small></td><td>${esc(m.vendor)}${m.maker&&m.maker!==m.vendor?`<br><small class="note">${esc(m.maker)}</small>`:''}</td><td>${esc(r.qty||'')}</td><td>${r.invAI?`${tpill(esc(r.invAI.verdict),aic(r.invAI.verdict))}`:''}</td><td>${r.packAI?`${tpill(esc(r.packAI.verdict),aic(r.packAI.verdict))}`:''}</td><td class="r num">${(r.packPhotos||[]).length+(r.specPhotos||[]).length+(r.photos||[]).length}</td><td>${qpill(r)}</td></tr>`).join(''):`<tr><td colspan="10" class="empty">검수 기록이 없습니다</td></tr>`}
 </tbody></table></div>`,'ilog');
}
async function dlSubZip(id){const s=A.subs.find(x=>x.id===id);if(!s)return;toast('서류 묶음을 만드는 중입니다');
 try{await zipSave(`${s.vendor} ${s.trade} ${s.maker||s.mat} 공급원 승인서류`,[['0_자재공급원승인요청서.html',await reqDocHTML(s)],...await blobEntries((s.files||[]).filter(f=>f.kind!=='reply'),'1_제출서류/'),...await blobEntries((s.files||[]).filter(f=>f.kind==='reply'),'2_감리회신/')])}catch(e){toast('묶음 파일을 만들지 못했습니다')}}
async function dlVendorZip(vname){const L=vis().filter(s=>s.vendor===vname&&['done','cond'].includes(s.stage));if(!L.length)return toast('이 업체의 승인 완료 서류가 없습니다');toast(`${L.length}건의 서류를 모으는 중입니다`);
 try{const e=[];for(const s of L){const d=safeName(`${s.trade}_${s.maker||s.mat}_${s.no||s.id}`)+'/';e.push([d+'0_승인요청서.html',await reqDocHTML(s)]);e.push(...await blobEntries(s.files,d))}await zipSave(`${vname} 공급원 승인서류 일체 ${today()}`,e)}catch(x){toast('묶음 파일을 만들지 못했습니다')}}

/* ---------- 승인자재 대장 ---------- */
function regRows(){const q=(A.rq2||'').toLowerCase();return visM().filter(m=>(A.trade==='all'||m.trade===A.trade)&&(!A.rgv||m.vendor===A.rgv)&&(!q||(m.name+m.vendor+(m.maker||'')+(m.spec||'')).toLowerCase().includes(q))).sort((a,b)=>a.vendor.localeCompare(b.vendor,'ko')||trades().indexOf(a.trade)-trades().indexOf(b.trade)||(b.approvedAt||0)-(a.approvedAt||0))}
function regView(){
 const ms=visM(),all=A.site==='all',rows=regRows(),vend=R()==='vendor',vs=[...new Set(ms.map(m=>m.vendor))].sort((a,b)=>a.localeCompare(b,'ko'));
 const tc={};for(const m of ms)tc[m.trade]=(tc[m.trade]||0)+1;
 paint(`<div class="ph"><div><h1>${vend?'공종별 승인자재 대장':'승인자재 대장'}</h1><p class="lead">${vend?'우리 회사가 감리 승인(조건부 포함)을 받은 자재를 공종별로 모았습니다. 엑셀 대장과 승인서류 묶음을 내려받을 수 있습니다':'감리 승인(조건부 포함)을 받은 공급원 자재 목록입니다. 엑셀 대장과 업체별 승인서류 묶음을 내려받을 수 있습니다'}</p></div>${A.dl?`<div class="rowx"><button class="btn" data-act="xlreg">엑셀 내려받기</button>${A.rgv||vend?`<button class="btn pri" data-act="vzip">${vend?'우리 회사':'이 업체'} 승인서류 ZIP</button>`:''}</div>`:''}</div>
 <div class="tw"><div class="tbar">${vend?'':`<select id="rg-v" aria-label="협력업체" style="flex:0 1 14em"><option value="">모든 협력업체</option>${vs.map(v=>`<option ${A.rgv===v?'selected':''}>${esc(v)}</option>`).join('')}</select>`}<select id="rg-t" aria-label="공종" style="flex:0 1 12em"><option value="all">모든 공종</option>${Object.keys(tc).map(t=>`<option ${A.trade===t?'selected':''}>${esc(t)}</option>`).join('')}</select><input id="rq2" type="search" placeholder="자재, 업체, 규격 찾기" value="${esc(A.rq2||'')}"></div>
 <table class="tbl stack"><thead><tr>${vend?'':'<th>협력업체</th>'}<th>공종</th><th>자재</th><th>반입자재 규격</th><th>자재업체</th>${all?'<th>현장</th>':''}<th>승인</th><th class="r">승인일</th><th></th></tr></thead><tbody>
 ${rows.length?rows.map((m,i)=>{const has=A.subs.some(s=>s.id===m.subId),gh=vend&&(i===0||rows[i-1].trade!==m.trade)?`<tr class="tgrp"><td colspan="9">${esc(m.trade)} <small>${rows.filter(x=>x.trade===m.trade).length}품목</small></td></tr>`:'';return gh+`<tr class="ck" data-act="${has?'open':'openm'}" data-v="${esc(has?m.subId:m.id)}">${vend?'':`<td data-l="협력업체">${esc(m.vendor)}</td>`}<td data-l="공종">${esc(m.trade)}</td><td><b style="font-weight:500">${esc(m.name)}</b>${m.cond?`<br><small style="color:var(--mut)">조건: ${esc(m.cond)}</small>`:''}</td><td>${esc(m.spec||'')}</td><td>${esc(m.maker||m.vendor)}</td>${all?`<td>${esc(sname(m.site))}</td>`:''}<td>${tpill(m.appr==='조건부'?'조건부 승인':'승인','tb')}</td><td class="r num">${m.approvedAt?fy(m.approvedAt):''}</td><td class="r">${has&&A.dl?`<button class="btn sm" data-act="subzip" data-v="${esc(m.subId)}">서류 ZIP</button>`:''}</td></tr>`}).join(''):`<tr><td colspan="9" class="empty">승인된 자재가 없습니다</td></tr>`}
 </tbody></table></div>`,'reg');}

/* ---------- 자재 엑셀 일괄 등록 ---------- */
const XLH=['공종','자재종류','설계·시방 기준 규격','반입자재 규격','자재업체','자재업체 담당자명','담당자 전화번호','반입 예정일'];
async function xlTemplate(v,tr){await xlsxSave(`${v.name} 자재 등록 양식`,[['자재목록',[XLH,[tr[0]||'철근콘크리트공사','레미콘','25-24-150, KS F 4009','25-24-150','동해레미콘','김민수','010-1234-5678','2026-12-28'],[tr[0]||'철근콘크리트공사','레미콘','25-30-150','25-30-150','','','','']],[16,14,22,16,16,14,16,14]],['계약 공종',[['계약 공종 (자재목록의 공종 칸에 그대로 적기)'],...tr.map(t=>[t])],[40]],['작성 안내',[['작성 안내'],['1. 첫 줄(제목 줄)은 지우지 않습니다. 예시 줄은 지우고 씁니다'],['2. 공종은 계약 공종 시트에 있는 이름을 그대로 적습니다'],['3. 자재업체를 비워 두면 협력업체(우리 회사)가 직접 납품하는 것으로 봅니다'],['4. 담당자와 전화번호를 비워 두면 같은 자재업체의 앞 줄 값을 씁니다'],['5. 반입 예정일은 2026-12-28 형식으로 적습니다']],[70]]])}
function xlDate(v){if(v instanceof Date&&!isNaN(v))return`${v.getFullYear()}-${p2(v.getMonth()+1)}-${p2(v.getDate())}`;if(typeof v==='number'){const d=new Date(Math.round((v-25569)*864e5));return`${d.getUTCFullYear()}-${p2(d.getUTCMonth()+1)}-${p2(d.getUTCDate())}`}const m=String(v||'').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);return m?`${m[1]}-${p2(m[2])}-${p2(m[3])}`:''}
async function xlRead(file,v,tr){try{await load(XLSXJS)}catch(e){return toast('엑셀 기능을 불러오지 못했습니다')}
 try{const X=window.XLSX,wb=X.read(await file.arrayBuffer(),{type:'array',cellDates:true}),ws=wb.Sheets[wb.SheetNames[0]],rows=X.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
  let hi=rows.findIndex(r=>r.some(c=>String(c).includes('자재종류')));if(hi<0)hi=-1;const head=hi>=0?rows[hi].map(c=>String(c).trim()):XLH,col=k=>head.findIndex(h=>h.replace(/\s/g,'')===k.replace(/\s/g,''));
  const ci=XLH.map(col),get=(r,i)=>ci[i]>=0?r[ci[i]]:'';const trs=tr.map(x=>x.t),out=[];let lastMk={};
  for(const r of rows.slice(hi+1)){if(!r.some(c=>String(c).trim()))continue;const trade=String(get(r,0)).trim(),kind=String(get(r,1)).trim();let maker=String(get(r,4)).trim()||v.name;
   let mc=String(get(r,5)).trim(),mp=fmtTel(String(get(r,6)));if(!mc&&lastMk[maker]){mc=lastMk[maker].mc;mp=mp||lastMk[maker].mp}if(mc)lastMk[maker]={mc,mp};
   if(maker===v.name&&!mc){const c0=(v.contacts||[])[0];if(c0){mc=c0.name;mp=mp||c0.phone||''}}
   const err=!trade?'공종 없음':!trs.includes(trade)?'계약 공종이 아님':!kind?'자재종류 없음':'';
   out.push({trade,kind,specDesign:String(get(r,2)).trim(),specIn:String(get(r,3)).trim(),maker,makerContact:mc,makerPhone:mp,due:xlDate(get(r,7)),err})}
  A.xl={vid:v.id,rows:out};if(!out.length)toast('읽을 줄이 없습니다. 양식의 제목 줄을 확인해 주세요');itemView()}catch(e){toast('엑셀 파일을 읽지 못했습니다')}}
function xlPreview(){const x=A.xl;if(!x)return'';const ok=x.rows.filter(r=>!r.err).length,bad=x.rows.length-ok;
 return`<div class="card" style="margin-bottom:16px"><div class="ch"><div><h2>엑셀 미리보기 <small class="note">${x.rows.length}줄 · 등록 가능 ${ok} · 오류 ${bad}</small></h2><p class="note" style="margin:2px 0 0">오류 줄은 빼고 등록합니다. 고치려면 엑셀을 고쳐 다시 올리세요</p></div><span class="rowx"><button class="btn sm" data-act="xlclear">취소</button><button class="btn sm pri" data-act="xlgo" ${ok?'':'disabled'}>${ok}건 등록</button></span></div>
 <div class="tw" style="box-shadow:none"><table class="tbl stack"><thead><tr><th>공종</th><th>자재종류</th><th>설계·시방 기준</th><th>반입 규격</th><th>자재업체</th><th>담당</th><th>반입 예정</th><th>확인</th></tr></thead><tbody>${x.rows.map(r=>`<tr style="${r.err?'background:color-mix(in srgb,var(--ng) 6%,transparent)':''}"><td>${esc(r.trade)}</td><td>${esc(r.kind)}</td><td>${esc(r.specDesign)}</td><td>${esc(r.specIn)}</td><td>${esc(r.maker)}</td><td>${esc(r.makerContact)} ${esc(r.makerPhone)}</td><td>${esc(r.due)}</td><td>${r.err?`<span style="color:var(--ng)">${esc(r.err)}</span>`:'<span style="color:var(--tb)">등록 가능</span>'}</td></tr>`).join('')}</tbody></table></div></div>`}
async function xlGo(b,tr){const L=A.xl.rows.filter(r=>!r.err);b.disabled=true;let n=0;
 for(const r of L){const c=tr.find(x=>x.t===r.trade)?.c;if(!c)continue;try{await addItem(c,{...r,id:''});n++;if(n%5===0)toast(`${n}/${L.length}건 등록 중`)}catch(e){toast(dbErr(e));break}}
 A.xl=null;A.painted='';toast(`${n}건을 등록했습니다`);itemView()}

/* ---------- 의견·오류 보내기, 백업 ---------- */
function fbSheet(){A.sheet={t:'f'};$('#sheet').innerHTML=`<div class="sh"><div><h2 style="font-size:22px">의견·오류 보내기</h2><p class="note" style="margin:4px 0 0">불편한 점, 오류, 바라는 기능을 적어 주세요. 관리자 화면에 모입니다</p></div><button class="x" data-act="close" aria-label="닫기">×</button></div>
 <div class="fg" style="margin-top:16px"><div class="w"><label for="fb-t">내용</label><textarea id="fb-t" rows="5" placeholder="예: 자재검수에서 사진을 올리면 화면이 멈춥니다 (아이폰, 사파리)"></textarea><small class="help">어느 화면에서 무엇을 했을 때 어떻게 됐는지 적으면 빨리 고칠 수 있습니다</small></div>
 <div class="w"><span class="lb">화면 캡처 (선택)</span><input id="fb-img" type="file" accept="image/*"></div></div><div class="btns"><button class="btn pri" data-act="fbsend" style="flex:1">보내기</button></div>`;
 $('#sheet').hidden=false;$('#scrim').hidden=false}
async function fbSend(b){const t=$('#fb-t').value.trim();if(!t)return toast('내용을 적어 주세요');b.disabled=true;
 try{let img=null;const f=$('#fb-img').files[0];if(f&&A.assets){const u=await upPhotos([f]);img=u[0]||null}
  await docRef('feedback','F'+rid()+rid()).set({text:str(t,2000),page:location.hash.slice(1)||'dashboard',img,role:R()||'',uid:A.uid||'',at:T(),status:'new'});closeSheet();toast('보냈습니다. 고맙습니다')}catch(e){b.disabled=false;toast(dbErr(e))}}
async function backup(){toast('백업 파일을 만드는 중입니다');try{const out=await DB.exportAll();out.company=A.cfg.company;
 await save(safeName(`${A.cfg.company} 건설자재ON 백업 ${today()}`)+'.json',JSON.stringify(out,null,1))}catch(e){toast('백업 파일을 만들지 못했습니다')}}
async function restore(f){try{const j=JSON.parse(await f.text());if(!j||typeof j!=='object')throw 0;toast('백업 파일을 불러오는 중입니다');const n=await DB.importAll(j);toast(`${n}건을 불러왔습니다`);A.painted='';render()}catch(e){toast('백업 파일을 읽지 못했습니다. 건설자재ON 백업(JSON) 파일인지 확인해 주세요')}}

/* ---------- 테스트 메일함 ---------- */
function outboxSheet(){A.sheet={t:'o'};const L=(A.outbox||[]).slice().sort((a,b)=>b.at-a.at).slice(0,60);
 $('#sheet').innerHTML=`<div class="sh"><div><h2 style="font-size:22px">테스트 메일함</h2><p class="note" style="margin:4px 0 0">테스트 모드라 메일을 실제로 보내지 않고 여기에 기록합니다. 실제 서비스에서는 이 내용이 받는 사람에게 메일로 갑니다</p></div><button class="x" data-act="close" aria-label="닫기">×</button></div>
 ${L.length?L.map(m=>`<details class="isec"><summary><b style="font-weight:500">${esc(m.subject)}</b><br><small class="note">${ft(m.at)} · 받는 사람 ${esc((m.to||[]).join(', '))}${m.byName?' · 보낸 계정 '+esc(m.byName):''}${m.attachment?' · 첨부 '+esc(m.attachment.name):''}</small></summary><pre class="mailbody">${esc(m.body)}</pre></details>`).join(''):'<p class="note" style="margin-top:16px">아직 기록된 메일이 없습니다</p>'}`;
 $('#sheet').hidden=false;$('#scrim').hidden=false}

/* ---------- 테스트 로그인 ----------
   [Supabase Auth] 실제 서비스로 바꿀 때 이 화면은 이메일 로그인 화면으로 바뀝니다. 계정 목록은 db.js의 DB.auth가 줍니다. */
async function loginView(){
 if(A.painted==='login')return;A.painted='login';
 let L=[];try{L=await DB.auth.accounts()}catch(e){}
 const G=[['원청','계약 입력, 내부 결재(작성 → 검토 → 승인), 반입검수'],['업체','업체정보·담당자, 자재 등록, 승인서류 제출, 송장·사진 등록'],['감리','외부 결재(공급원 승인), 합동 검수, 검수 승인']];
 const card=([g,d])=>`<div class="card"><h2>${g}</h2><p class="note">${d}</p><div class="accl">${L.filter(a=>a.group===g).map(a=>`<button class="acc" data-act="login" data-v="${esc(a.id)}"><img src="${esc(a.avatarUrl)}" alt=""><span><b>${esc(a.name)}</b><small>${esc(ROLE[a.role]||'')}${a.vendor?' · '+esc(a.vendor):''}${a.desc&&a.desc!==ROLE[a.role]?' · '+esc(a.desc):''}</small></span></button>`).join('')}</div></div>`;
 paint(`<div class="ph"><div><h1>테스트 로그인</h1><p class="lead">PC에서 시험해 보는 화면입니다. 들어갈 계정을 고르세요. 계정마다 보이는 메뉴가 다릅니다. 입력한 내용은 이 PC의 브라우저에 저장되어 껐다 켜도 남습니다.</p></div></div>
 <div class="hint" style="margin-bottom:16px">처음이면 <b>원청 › 본사 관리자</b>로 들어가 작업공간(회사·현장·공종)을 만드세요. '예시 데이터'를 체크하면 화면을 바로 살펴볼 수 있습니다. 브라우저 탭을 여러 개 열면 탭마다 다른 계정으로 들어갈 수 있습니다.</div>
 <div class="g3">${G.map(card).join('')}</div>
 <details class="card" style="margin-top:16px"><summary><b>테스트 계정 추가</b> <small class="note">다른 협력업체나 담당자로 시험할 때</small></summary><div class="fg" style="margin-top:12px">
  <div><label for="na-name">이름</label><input id="na-name" placeholder="예: 홍길동"></div>
  <div><label for="na-role">역할</label><select id="na-role">${['vendor','writer','qa','pm','sup'].map(r=>`<option value="${r}">${ROLE[r]}</option>`).join('')}</select></div>
  <div class="w"><label for="na-vendor">소속 업체명 (협력업체는 필수, 계약한 업체명과 똑같이)</label><input id="na-vendor" placeholder="예: 동해레미콘"></div>
 </div><div class="btns"><button class="btn" data-act="addacct">계정 만들기</button></div></details>
 <p class="note" style="margin-top:16px">실제 서비스로 바꾸면 이 화면은 이메일 로그인(Supabase)으로 바뀝니다.</p>`,'login');
}
async function addAcct(b){const name=$('#na-name').value.trim(),role=$('#na-role').value,vendor=$('#na-vendor').value.trim();if(!name)return toast('이름을 적어 주세요');if(role==='vendor'&&!vendor)return toast('협력업체 계정은 소속 업체명이 필요합니다');
 b.disabled=true;try{await DB.auth.addAccount({name,role,vendor});toast('계정을 만들었습니다. 목록에서 골라 들어가세요');A.painted='';render()}catch(e){b.disabled=false;toast(dbErr(e))}}
async function signIn(id){await DB.auth.signIn(id);const h=location.hash.slice(1);try{history.replaceState(null,'',location.pathname+location.search+(VIEWS[ALIAS[h]||h]?'#'+h:''))}catch(e){}location.reload()}
async function signOut(){await DB.auth.signOut();try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}location.reload()}
/* [테스트 모드] 테스트 계정은 사용 신청·승인 없이 바로 쓰도록 사용자 목록에 자동 등록합니다. Supabase로 바꿀 때 지웁니다 */
async function ensureMember(){if(!DB.auth.test||!A.cfg||A.owner||!A.acct||A.cfg.members?.[A.uid]||A._ens)return;A._ens=true;
 await saveCfg(c=>{c.members={...(c.members||{}),[A.uid]:{role:A.acct.role,sites:[],vendor:A.acct.vendor||'',note:'테스트 계정',since:T()}};return c});A._ens=false}

/* ---------- 협력업체 ---------- */
const canVen=v=>{const r=R();return['admin','writer','qa','pm'].includes(r)||(r==='vendor'&&v&&v.name===mem().vendor)};
const vTrades=v=>{const s=new Set();for(const c of A.contracts)if(v&&(c.vendorId===v.id||c.vendor===v.name))for(const t of (c.trades||[c.trade]).filter(Boolean))s.add(t);return[...s].sort((a,b)=>trades().indexOf(a)-trades().indexOf(b))};
const vfFrom=v=>{const tr=vTrades(v),cs=(v?.contacts||[]).map(c=>({...blankCt(),...c})),rows=[];
 for(const t of tr){const mine=cs.filter(c=>c.trade===t);if(mine.length)rows.push(...mine);else rows.push({...blankCt(),trade:t})}
 for(const c of cs)if(!tr.includes(c.trade))rows.push({...c,trade:c.trade||'공통'});
 if(!rows.length)rows.push({...blankCt(),trade:'공통'});
 return{id:v?.id||'',name:v?.name||'',bizNo:v?.bizNo||'',trades:tr,contacts:rows,memo:v?.memo||''}};
/* 업체정보·담당자: 원청은 위에 업체 행, 아래에 고른 업체의 작성창. 업체 계정은 자기 회사 작성창만 */
function venView(){
 const m=mem(),vend=m.role==='vendor';
 const all=A.vendors.filter(v=>!vend||v.name===m.vendor).sort((a,b)=>a.name.localeCompare(b.name,'ko'));
 if(vend&&!A.vf){const own=all[0];A.vf=vfFrom(own||{name:m.vendor});A.vsel=own?.id||'new'}
 if(!A.vf&&A.vsel&&A.vsel!=='new'){const s=A.vendors.find(v=>v.id===A.vsel);if(s)A.vf=vfFrom(s)}
 const f=A.vf,sel=f&&f.id?A.vendors.find(v=>v.id===f.id):null,editable=f&&(sel?canVen(sel):(!vend||f.name===m.vendor)),ro=editable?'':'readonly';
 const accts=f?Object.entries(A.cfg.members||{}).filter(([id,x])=>x.role==='vendor'&&f.name&&x.vendor===f.name):[];
 const pend=f?A.joins.filter(j=>j.role==='vendor'&&f.name&&(j.vendor||'').trim()===f.name):[];
 const bizState=!f||digits(f.bizNo).length<10?'':bizOK(f.bizNo)?'<span class="ok-ng ok">올바른 번호</span>':'<span class="ok-ng ng">번호가 맞지 않음</span>';
 const form=f?`<div class="card wform" id="v-form"><div class="ch"><div><span class="wtag">작성창</span><h2>${sel?esc(sel.name):'업체 정보'}</h2>${editable?'':'<p class="note" style="margin:2px 0 0">이 업체 정보를 고칠 권한이 없습니다</p>'}</div></div>
   <div class="fg">
    <div><label for="v-name">업체명</label><input id="v-name" value="${esc(f.name)}" ${vend||!editable||sel?'readonly':''}></div>
    <div><label for="v-biz">사업자등록번호 ${bizState}</label><input id="v-biz" data-fmt="biz" inputmode="numeric" value="${esc(f.bizNo)}" ${ro} placeholder="숫자 10자리"></div>
   </div>
   <h4 class="wsec">공종별 담당자</h4>
   <div class="tw" style="box-shadow:none"><table class="tbl ctab stack"><thead><tr><th style="width:20%">공종</th><th>담당자</th><th>연락처</th><th>이메일</th><th class="c" style="width:4.5em">메일</th>${editable?'<th style="width:3em"></th>':''}</tr></thead><tbody>
   ${f.contacts.map((c,i)=>{const t=c.trade||'공통',first=i===0||(f.contacts[i-1].trade||'공통')!==t,last=i===f.contacts.length-1||(f.contacts[i+1].trade||'공통')!==t,cnt=f.contacts.filter(x=>(x.trade||'공통')===t).length;return`<tr class="${first?'':'sub'}"><td>${first?`<b style="font-weight:500">${esc(t)}</b>`:'<span class="note" style="margin:0">ㄴ 추가 담당자</span>'}</td>
    <td><input id="vc-${i}-name" data-row="vc|${i}|name" value="${esc(c.name)}" placeholder="이름" aria-label="${esc(c.trade)} 담당자" ${ro}></td>
    <td><input id="vc-${i}-phone" data-row="vc|${i}|phone" data-fmt="tel" type="tel" inputmode="numeric" value="${esc(c.phone)}" placeholder="010-0000-0000" aria-label="${esc(c.trade)} 연락처" ${ro}></td>
    <td><input id="vc-${i}-email" data-row="vc|${i}|email" type="email" inputmode="email" value="${esc(c.email)}" placeholder="name@company.co.kr" aria-label="${esc(c.trade)} 이메일" class="${c.email&&!EMAIL.test(c.email)?'bad':''}" ${ro}></td>
    <td class="c"><input type="checkbox" data-row="vc|${i}|mail" ${c.mail!==false?'checked':''} ${ro?'disabled':''} aria-label="${esc(c.trade)} 요청 메일 받기"></td>${editable?`<td class="c">${cnt>1?`<button class="x" data-act="rowdel" data-v="vc|${i}" aria-label="${esc(t)} 담당자 줄 빼기" title="이 줄 빼기">×</button>`:''}</td>`:''}</tr>${editable&&last?`<tr class="addrow"><td colspan="6"><button class="lk" data-act="vcadd" data-v="${esc(t)}">+ ${esc(t)} 담당자 추가</button></td></tr>`:''}`}).join('')}
   </tbody></table></div>
   <small class="help">공종은 원청이 계약에서 정한 것이라 고칠 수 없습니다. 계약 공종이 여러 개면 줄이 아래로 이어지고, 한 공종에 담당자가 여럿이면 '+ 담당자 추가'로 줄을 늘립니다. '메일'에 체크한 담당자에게 서류 요청 메일이 갑니다</small>
   ${editable?'<div class="btns"><button class="btn pri" data-act="vsave" style="flex:1">저장</button></div>':''}
   ${sel&&!vend?`<div class="sec"><h2>사이트 계정</h2><p class="note">사용 신청 때 이 업체명을 똑같이 적은 담당자가 나옵니다${A.owner?'':'. 승인은 작업공간 관리자가 합니다'}</p>
    ${accts.map(([id])=>`<div class="mrow" style="grid-template-columns:minmax(0,1fr) auto auto"><span><img class="av" data-uid="${esc(id)}" alt="">${nm(id)}</span>${tpill('사용 중','tb')}${A.owner?`<button class="btn sm ng" data-act="vmdel" data-v="${esc(id)}">${A.conf==='vm'+id?'한 번 더':'연결 끊기'}</button>`:'<span></span>'}</div>`).join('')}
    ${pend.map(j=>`<div class="mrow" style="grid-template-columns:minmax(0,1fr) auto auto"><span><img class="av" data-uid="${esc(j.id)}" alt="">${nm(j.id)}${j.note?`<br><small class="note">${esc(j.note)}</small>`:''}</span>${tpill('승인 대기','ty')}<span class="rowx"><button class="btn sm ng" data-act="vjno" data-v="${esc(j.id)}">거절</button><button class="btn sm pri" data-act="vjok" data-v="${esc(j.id)}">승인</button></span></div>`).join('')}
    ${!accts.length&&!pend.length?'<p class="note">연결된 계정이 없습니다</p>':''}</div>`:''}
  </div>`:'<div class="card wform empty" id="v-form"><span class="wtag">작성창</span><br>위 목록에서 업체를 고르면 여기에 업체 정보와 공종별 담당자가 나옵니다</div>';
 paint(`<div class="ph"><div><h1>업체정보·담당자</h1><p class="lead">${vend?'회사 정보와 공종별 담당자를 입력합니다':'위에는 업체 목록, 아래는 고른 업체의 작성창입니다. 담당자는 업체가 직접 입력합니다'}</p></div></div>
 ${vend?form:split('ven',`<div class="tw"><div class="tbar"><h2 class="tbh">업체 목록 <small class="note">${all.length}곳</small></h2><input id="v-find" type="search" value="${esc(A.vq)}" placeholder="업체명 또는 사업자등록번호로 찾기" autocomplete="off" aria-label="업체 찾기">${spBtn('ven')}</div>
 <table class="tbl stack"><thead><tr><th>업체명</th><th>사업자등록번호</th><th>계약 공종</th><th class="r">담당자</th><th>사이트 계정</th><th>입력</th></tr></thead><tbody id="vlist"></tbody></table></div>`,form)}`,'ven');
 vList();
}
function vList(){const e=$('#vlist');if(!e)return;const q=A.vq||'';
 const all=A.vendors.slice().sort((a,b)=>a.name.localeCompare(b.name,'ko')),list=q.trim()?vendMatch(q):all;
 e.innerHTML=list.length?list.map(v=>{const w=A.joins.filter(j=>j.role==='vendor'&&j.vendor===v.name).length,n=(v.contacts||[]).filter(c=>c.name||c.email).length,ac=Object.values(A.cfg.members||{}).filter(x=>x.role==='vendor'&&x.vendor===v.name).length;
  return`<tr class="ck${v.id===A.vf?.id?' on':''}" data-act="vsel" data-v="${esc(v.id)}"><td data-l="업체명"><b style="font-weight:500">${esc(v.name)}</b></td><td class="num" data-l="사업자등록번호">${esc(v.bizNo||'-')}</td><td data-l="계약 공종">${esc(vTrades(v).join(', ')||'계약 없음')}</td><td class="r num" data-l="담당자">${n}명</td><td data-l="사이트 계정">${ac?`사용 ${ac}명 `:''}${w?tpill('신청 '+w+'건','ty'):''}${!ac&&!w?'<span style="color:var(--mut)">없음</span>':''}</td><td data-l="입력">${tpill(n?'입력됨':'입력 전',n?'tb':'ty')}</td></tr>`}).join(''):'<tr><td colspan="6" class="empty">찾는 업체가 없습니다. 업체는 계약 현황에서 계약할 때 등록됩니다</td></tr>'}
async function venSave(b){
 const f=A.vf,name=f.name.trim();if(!name)return toast('업체명을 적어 주세요');
 if(digits(f.bizNo)&&!bizOK(f.bizNo))return toast('사업자등록번호가 맞지 않습니다');
 const contacts=f.contacts.filter(c=>c.name||c.email||c.phone).map(c=>({trade:c.trade||'공통',name:str((c.name||'').trim(),40),title:str((c.title||'').trim(),40),email:str((c.email||'').trim(),120),phone:fmtTel(c.phone||''),mail:c.mail!==false}));
 const bad=contacts.filter(c=>c.email&&!EMAIL.test(c.email));if(bad.length)return toast('이메일 형식을 확인해 주세요: '+bad.map(c=>c.email).join(', '));
 if(A.vendors.some(v=>v.id!==f.id&&(v.name===name||(digits(f.bizNo)&&digits(v.bizNo)===digits(f.bizNo)))))return toast('이미 등록된 업체명 또는 사업자등록번호입니다');
 b.disabled=true;const id=f.id||'V'+rid()+rid(),data={name,bizNo:fmtBiz(f.bizNo),contacts:contacts.slice(0,40),memo:str((f.memo||'').trim(),300),updatedAt:T()};
 try{if(f.id)await docRef('vendors',id).update(data);else await docRef('vendors',id).set({...data,trades:[],createdAt:T(),by:A.uid});A.vsel=id;A.vf=null;A.painted='';toast('저장했습니다')}catch(e){toast(dbErr(e))}b.disabled=false}
async function vJoin(uid,ok,b){const j=A.joins.find(x=>x.id===uid);if(!j)return;b.disabled=true;
 if(ok)await saveCfg(c=>{c.members={...(c.members||{}),[uid]:{role:'vendor',sites:j.sites||[],vendor:j.vendor||'',note:j.note||'',since:T()}};return c},'계정을 승인했습니다');
 try{await docRef('joins',uid).delete();if(!ok)toast('거절했습니다')}catch(e){toast(dbErr(e))}}

/* ---------- 관리 ---------- */
function manage(){
 if(!A.owner)return paint(center('관리 권한이 없습니다','작업공간을 만든 관리자만 설정을 바꿀 수 있습니다.'),'nom');
 const c=A.cfg,mems=Object.entries(c.members||{}),demo=A.subs.some(s=>s.demo)||A.mats.some(m=>m.demo)||A.contracts.some(c=>c.demo)||A.vendors.some(v=>v.demo);
 const roleSel=(id,r)=>`<select data-mrole="${esc(id)}">${Object.keys(ROLE).map(k=>`<option value="${k}" ${k===r?'selected':''}>${ROLE[k]}</option>`).join('')}</select>`;
 paint(`<div class="ph"><div><h1>관리</h1><p class="lead">현장, 공종, 검토 기준, 사용자 권한을 정합니다. 바꾼 내용은 모든 사용자에게 바로 반영됩니다</p></div></div>
 <div class="g2" style="margin-top:0">
 <div>
  <div class="card"><h2>사용 신청 <small class="note">${A.joins.length}건</small></h2><p class="note">승인하면 신청한 역할과 현장으로 바로 쓸 수 있습니다</p>
   ${A.joins.length?A.joins.map(j=>`<div class="mrow"><span><img class="av" data-uid="${esc(j.id)}" alt="">${nm(j.id)}</span><span>${esc(ROLE[j.role]||'')}${j.vendor?`<br><small class="note">${esc(j.vendor)}</small>`:''}</span><span style="font-size:14px">${j.sites?.length?j.sites.map(x=>esc(sname(x))).join(', '):'전체 현장'}${j.note?`<br><small class="note">${esc(j.note)}</small>`:''}</span><span class="rowx"><button class="btn sm ng" data-act="jno" data-v="${esc(j.id)}">거절</button><button class="btn sm pri" data-act="jok" data-v="${esc(j.id)}">승인</button></span></div>`).join(''):'<p class="note">대기 중인 신청이 없습니다</p>'}
  </div>
  <div class="card">${fold('mg-mem',`<h2>사용자와 권한 <small class="note">${mems.length}명</small></h2>`,`<p class="note">역할을 바꾸거나 현장을 고친 뒤 저장합니다. 관리자 본인은 자동으로 본사 관리자입니다</p>
   ${mems.map(([id,m])=>`<div class="mrow" style="grid-template-columns:minmax(10em,1fr) minmax(10em,1fr) auto"><span><img class="av" data-uid="${esc(id)}" alt="">${nm(id)}</span>${roleSel(id,m.role)}<span class="rowx"><button class="btn sm" data-act="msave" data-v="${esc(id)}">저장</button><button class="btn sm ng" data-act="mdel" data-v="${esc(id)}">${A.conf==='m'+id?'한 번 더':'빼기'}</button></span>
    <div style="grid-column:1/-1"><input data-mvendor="${esc(id)}" value="${esc(m.vendor||'')}" placeholder="소속 업체명 (협력업체·감리단)" style="margin-bottom:8px"><div class="sitebox">${c.sites.map(s=>`<label><input type="checkbox" data-msite="${esc(id)}" value="${esc(s.id)}" ${m.sites?.includes(s.id)?'checked':''}>${esc(s.name)}</label>`).join('')}</div></div></div>`).join('')||'<p class="note">아직 승인된 사용자가 없습니다</p>'}`)}
  </div>
  <div class="card">${fold('mg-fb',`<h2>의견·오류 <small class="note">새 의견 ${A.fb.filter(x=>x.status!=='done').length}건</small></h2>`,`<p class="note">사용자가 왼쪽 메뉴 아래 '의견·오류 보내기'로 보낸 내용입니다. 이 목록을 개발 담당(또는 Claude)에게 보여 주면 고칠 수 있습니다</p>
   ${A.fb.length?A.fb.slice().sort((a,b)=>b.at-a.at).slice(0,30).map(x=>`<div class="mrow" style="grid-template-columns:minmax(0,1fr) auto"><div><b style="font-weight:500">${esc(x.text)}</b><br><small class="note">${ft(x.at)} · ${esc(ROLE[x.role]||'')} ${nm(x.uid)} · ${esc(x.page)}</small>${x.img?`<div class="thumbs"><button class="th" data-act="photo" data-v="${esc(x.img.id)}"><img data-fid="${esc(x.img.id)}" alt=""></button></div>`:''}</div><button class="btn sm" data-act="fbdone" data-v="${esc(x.id)}" data-s="${x.status==='done'?'new':'done'}">${x.status==='done'?'처리됨 ✓':'처리 완료'}</button></div>`).join(''):'<p class="note">아직 받은 의견이 없습니다</p>'}`,{open:A.fb.some(x=>x.status!=='done')})}
  </div>
  <div class="card">${fold('mg-chk',`<h2>AI 검토 체크리스트 <small class="note">${(c.checklist||DEF_CHK).length}개</small></h2>`,`<p class="note">AI가 서류마다 이 기준으로 판정합니다</p>
   ${(c.checklist||DEF_CHK).map((x,i)=>`<div class="mrow" style="grid-template-columns:minmax(8em,.6fr) minmax(0,1.4fr) auto"><b style="font-weight:500">${esc(x.k)}</b><span style="font-size:14px;color:var(--mut)">${esc(x.d)}</span><button class="btn sm ng" data-act="chkdel" data-v="${i}">빼기</button></div>`).join('')}
   <div class="fg" style="margin-top:12px"><div><label for="ck-k">서류명</label><input id="ck-k" placeholder="예: 품질관리계획서"></div><div><label for="ck-d">판정 기준</label><input id="ck-d" placeholder="예: 현장명·품목 일치"></div></div><div class="btns"><button class="btn" data-act="chkadd">체크리스트에 넣기</button></div>`)}
  </div>
 </div>
 <div>
  <div class="card"><h2>회사 로고</h2><p class="note">사진대지, 자재검수요청서, 승인요청서 머리에 들어갑니다. 가로로 긴 PNG를 권장합니다</p><div class="rowx">${c.logo?.id?`<img data-fid="${esc(c.logo.id)}" alt="회사 로고" style="max-height:48px;max-width:200px;border:1px solid var(--line);border-radius:8px;padding:4px;background:#fff">`:'<span class="note" style="margin:0">아직 로고가 없습니다</span>'}<label class="cam"><input id="logo-f" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden><span class="btn sm">${c.logo?.id?'로고 바꾸기':'로고 올리기'}</span></label></div></div>
  <div class="card"><h2>회사</h2><div class="bar" style="margin:12px 0 0"><input id="m-co" value="${esc(c.company)}"><button class="btn" data-act="coname">이름 저장</button></div></div>
  <div class="card"><h2>현장 <small class="note">${c.sites.length}곳</small></h2><p class="note">요청이 있는 현장은 뺄 수 없습니다</p><div class="rowx">${c.sites.map(s=>`<span class="tag">${esc(s.name)}<button data-act="sdel" data-v="${esc(s.id)}" aria-label="${esc(s.name)} 빼기">×</button></span>`).join('')}</div>
   <div class="bar" style="margin:12px 0 0"><input id="m-site" placeholder="새 현장 이름"><button class="btn" data-act="sadd">넣기</button></div></div>
  <div class="card">${fold('mg-trade',`<h2>공종 <small class="note">${trades().length}개</small></h2>`,`<p class="note">주택 기본 공종이 들어 있습니다. 필요한 대로 넣고 빼세요</p><div class="rowx">${trades().map((t,i)=>`<span class="tag">${esc(t)}<button data-act="tdel" data-v="${i}" aria-label="${esc(t)} 빼기">×</button></span>`).join('')}</div>
   <div class="bar" style="margin:12px 0 0"><input id="m-trade" placeholder="새 공종 (예: 승강기공사)"><button class="btn" data-act="tadd">넣기</button><button class="btn" data-act="treset">주택 기본으로 되돌리기</button></div>`)}</div>
  <div class="card"><h2>반입검수 감리 확인 방식</h2><p class="note">검수 후 감리 승인을 감리가 직접 누를지, 원청이 감리 회신을 받아 등록할지 정합니다</p><div class="seg2"><label><input type="radio" name="isup" value="online" ${c.inspSup==='online'?'checked':''}>감리가 직접 승인</label><label><input type="radio" name="isup" value="offline" ${c.inspSup!=='online'?'checked':''}>원청이 회신 등록</label></div></div>
  <div class="card">${fold('mg-login','<h2>로그인 (테스트 모드)</h2>',`<p style="font-size:14px;margin:0">지금은 로그인 화면에서 테스트 계정(원청·업체·감리)을 골라 들어옵니다. 테스트 계정은 처음 들어올 때 위 '사용자와 권한'에 자동으로 등록되고, 역할과 현장은 여기서 바꿀 수 있습니다. 실제 서비스로 바꾸면 이메일 로그인(Supabase)과 사용 신청·승인으로 바뀝니다.</p>`)}</div>
  <div class="card"><h2>데이터 백업</h2><p class="note">업체·계약·자재·승인·검수 기록 전체를 JSON 파일 하나로 내려받습니다. 큰 수정 전이나 한 달에 한 번 받아 두세요. 올린 PDF·사진 파일은 백업 파일에 들어가지 않습니다</p><div class="btns"><button class="btn" data-act="backup">전체 데이터 백업 내려받기</button><label class="cam"><input id="restore-f" type="file" accept=".json,application/json" hidden><span class="btn">백업 파일 불러오기</span></label></div></div>
  ${DB.auth.test?`<div class="card"><h2>테스트 데이터 초기화</h2><p class="note">이 PC 브라우저에 저장된 테스트 데이터(작업공간, 업체, 서류, 사진, 추가한 계정)를 모두 지우고 처음 상태로 돌아갑니다. 되돌릴 수 없으니 필요하면 먼저 백업을 받아 두세요</p><div class="btns"><button class="btn ng" data-act="reset">이 PC의 테스트 데이터 모두 지우기</button></div></div>`:''}
  <div class="card"><h2>예시 데이터</h2><p class="note">화면을 살펴보는 용도입니다. 실제 운영 전에 지워 주세요</p><div class="btns">${demo?`<button class="btn ng" data-act="undemo">예시 데이터 모두 지우기</button>`:`<button class="btn" data-act="demo">예시 데이터 넣기</button>`}</div></div>
 </div></div>`,'manage');
}
async function saveCfg(fn,msg){try{const cur=(await docRef('cfg','main').get());const nx=fn(structuredClone(cur));if(!nx)return;await docRef('cfg','main').set(nx);if(msg)toast(msg)}catch(e){toast(dbErr(e))}}

/* ---------- 내보내기 ---------- */
async function save(name,data){if(!A.dl)return toast('이 화면에서는 내려받기를 쓸 수 없습니다');try{await A.dl.save({filename:name,data})}catch(e){if(e?.code!=='declined')toast('내려받지 못했습니다')}}
async function getFile(id,name){try{const b=await DB.files.blob(id);const e=ext(name);await save(safeName(name.replace(/\.[^.]+$/,''))+'.'+(MIME[e]?e:'pdf'),b)}catch(e){toast('파일을 불러오지 못했습니다')}}
async function dlReq(id){const s=A.subs.find(x=>x.id===id);if(!s)return;await save(safeName(`${s.no||s.id} ${s.mat} 자재공급원 승인요청서`)+'.html',await reqDocHTML(s))}
/* 자재공급원 승인요청서 + 자재공급원승인 검토결과서 (사용자 양식, 2026-12-08). 2쪽은 붙임: 자재승인목록표 · 제출 서류 · 원청 결재 · AI 1차 검토 */
const ATT=[['사업자등록증',/사업자/],['공장등록증',/공장/],['납세증명서',/납세|완납|국세|지방세/],['인증서 및 시험성적서',/인증|성적|시험|KS/i],['지명원',/지명원|회사소개|업체현황/],['카다로그',/카[다탈달타]로그|catalog/i],['납품실적',/납품|실적/]];
const subDocNo=s=>{if(s.docNo)return s.docNo;const L=A.subs.filter(x=>x.site===s.site&&x.trade===s.trade).sort((a,b)=>(a.createdAt||0)-(b.createdAt||0)||String(a.id).localeCompare(String(b.id)));return`${A.cfg.company}-${s.trade}-자승-${p2(Math.max(1,L.findIndex(x=>x.id===s.id)+1))}호`};
const subItems=s=>s.items?.length?s.items:[{kind:s.mat,specIn:s.spec,specDesign:s.std,due:s.due}];
async function reqFormPage(s){
 const sv=supvOf(s.site)||{},chief=chiefOf(s.site),its=subItems(s);
 const files=(s.files||[]).filter(f=>f.kind!=='reply'),has=re=>files.some(f=>re.test(f.name||''))||(s.ai?.items||[]).some(x=>re.test(x.k||'')&&x.status==='적합');
 const kt=[s.std,s.spec,...its.flatMap(i=>[i.specDesign,i.specIn])].filter(Boolean).join(' '),ks=/KS/i.test(kt)?1:kt.trim()?0:-1;
 const inAp=['ready','sup','done','cond'].includes(s.stage),stAg=inAp?await stampTag(sv.agentStamp,'현장대리인'):'';
 const fin=['done','cond'].includes(s.stage),supSt=fin&&s.supRole==='sup'?myStamp(s.supBy):null,stS=supSt?await stampTag(supSt.fid,'감리원'):'',chiefSlot=!!supSt&&supSt.title==='책임감리원';
 const etc=[s.std?`설계·시방 기준: ${s.std}`:'',`협력업체: ${s.vendor}`,s.due?`반입 예정: ${s.due}`:'',`요청번호: ${s.no||s.id} (${s.rev||1}차 제출)`].filter(Boolean);
 const cg='<colgroup><col style="width:16%"><col style="width:34%"><col style="width:15%"><col></colgroup>';
 return`<div class="pg fm"><h1 class="ft">자재공급원 승인요청서</h1>
 <table class="fx">${cg}
 <tr><th>문 서 번 호</th><td>${esc(subDocNo(s))}</td><th>공 사 명</th><td>${esc(projName(s.site))}</td></tr>
 <tr><th>수　　　신</th><td>책임건설사업관리기술인</td><th>공　　종</th><td>■ ${esc(s.trade)}</td></tr>
 <tr><th>품　　　명</th><td>${esc(its.length>1?`${its[0].kind||s.mat} 외 ${its.length-1}종`:(its[0].kind||s.mat))}</td><th>규　　격</th><td>${esc(its.length>1?'자재승인목록표 참조':(its[0].specIn||s.spec||''))}</td></tr>
 <tr><th>제조회사명</th><td>${esc(s.maker||s.vendor||'')}</td><th>KS 여부</th><td>${bx(ks===1)}KS　　${bx(ks===0)}비KS</td></tr>
 <tr><th>첨　　　부</th><td colspan="3">${ATT.map(([l,re])=>`<span class="att">${l}${bx(has(re))}</span>`).join('')}</td></tr>
 <tr><th>특 기 사 항</th><td colspan="3" class="mid">${etc.map(esc).join('<br>')}</td></tr>
 <tr class="sgn"><td colspan="2"><p>상기 자재에 대한 검토를 요청하오니 결과를<br>통보하여 주시기 바랍니다.</p><p class="dt">${dline(s.supAt||(inAp?s.line?.pm?.at:0))}</p></td><td colspan="2" class="c">현장대리인　${esc(sv.agentName||'')}　${stAg||'(인)'}</td></tr></table>
 <div class="gap"></div><h1 class="ft">자재공급원승인 검토결과서</h1>
 <table class="fx">${cg}
 <tr><th>문 서 번 호</th><td class="c">　　　　-자승-　　　호</td><th>수　　신</th><td>${esc(A.cfg.company)} 현장대리인</td></tr>
 <tr><th>검 토 의 견</th><td colspan="3" class="tall">${s.stage==='cond'&&s.cond?'승인 조건: '+esc(s.cond):''}</td></tr>
 <tr><th>판　　정</th><td colspan="3" class="jd"><span>적합${bx(s.stage==='done')}</span><span>조건부적합${bx(s.stage==='cond')}</span><span>부적합${bx(false)}</span></td></tr>
 <tr><th>특 기 사 항</th><td colspan="3" class="mid"></td></tr>
 <tr class="sgn"><td colspan="2"><p>상기 요청에 대한 검토를 통보합니다.</p><p class="dt">${fin&&s.doneAt?dline(s.doneAt):DBLANK}</p></td><td colspan="2" class="c"><p>건설사업관리기술자　　　${!chiefSlot&&stS?stS:'(인)'}</p><p style="margin:0">책임건설사업관리기술자　${esc(chief?.name||'')}　${chiefSlot&&stS?stS:'(인)'}</p></td></tr></table></div>`}
async function reqAttachPage(s){const lhd=await letterHead(),L=s.line||{},its=subItems(s);
 const sW=L.writer?await stampTag(myStamp(L.writer.uid)?.fid):'',sQ=L.qa?await stampTag(myStamp(L.qa.uid)?.fid):'',sP=L.pm?await stampTag(myStamp(L.pm.uid)?.fid):'';
 const ids=[L.writer?.uid,L.qa?.uid,L.pm?.uid].filter(Boolean);let ps={};try{if(ids.length&&A.user)ps=await A.user.profiles(ids)}catch(e){}
 const n=x=>x?esc(ps[x.uid]?.name||''):'',d=x=>x?fy(x.at):'',files=(s.files||[]).filter(f=>f.kind!=='reply');
 return`<div class="pg">${lhd}<h1 style="font-size:19px">자재승인목록표</h1><p class="sub">붙임 · ${esc(subDocNo(s))}</p>
 <table><tr><th class="c" style="width:7%">번호</th><th class="c">품 명</th><th class="c">설계·시방 기준</th><th class="c">반입자재 규격</th><th class="c">제조회사</th><th class="c" style="width:13%">반입 예정</th></tr>${its.map((i,k)=>`<tr><td class="c">${k+1}</td><td>${esc(i.kind||s.mat)}</td><td>${esc(i.specDesign||s.std||'-')}</td><td>${esc(i.specIn||s.spec||'-')}</td><td>${esc(s.maker||s.vendor||'')}</td><td class="c">${esc(i.due||s.due||'-')}</td></tr>`).join('')}</table>
 <h2 style="font-size:14px;margin:5mm 0 2mm">제출 서류</h2><table><tr><th class="c" style="width:8%">번호</th><th>서류명</th><th class="c" style="width:12%">차수</th></tr>${files.map((f,i)=>`<tr><td class="c">${i+1}</td><td>${esc(f.name)}</td><td class="c">${f.rev||1}차</td></tr>`).join('')||'<tr><td colspan="3">제출 서류 없음</td></tr>'}</table>
 <h2 style="font-size:14px;margin:5mm 0 2mm">원청 내부 결재</h2><table class="ap"><tr><th>작성</th><th>검토</th><th>승인</th></tr><tr><td>${sW}${n(L.writer)}<br><small>${d(L.writer)}</small></td><td>${sQ}${n(L.qa)}<br><small>${d(L.qa)}</small></td><td>${sP}${n(L.pm)}<br><small>${d(L.pm)}</small></td></tr></table>
 ${s.ai?`<h2 style="font-size:14px;margin:5mm 0 2mm">원청 1차 검토 결과 (AI 보조)</h2><table><tr><th>항목</th><th class="c" style="width:12%">판정</th><th>의견</th></tr>${(s.ai.items||[]).map(a=>`<tr><td>${esc(a.k)}</td><td class="c">${esc(a.status)}</td><td>${esc(a.note)}</td></tr>`).join('')}</table>${s.ai.tests?.length?`<table><tr><th>시험항목</th><th>기준</th><th>시험값</th><th>판정</th></tr>${s.ai.tests.map(t=>`<tr><td>${esc(t.item)}</td><td>${esc(t.spec)}</td><td>${esc(t.result)}</td><td>${esc(t.status)}</td></tr>`).join('')}</table>`:''}<p class="sm">${esc(s.ai.summary||'')}</p>`:''}</div>`}
async function reqPages(s){return(await reqFormPage(s))+(await reqAttachPage(s))}
async function reqDocHTML(s){return docShell(`자재공급원 승인요청서 ${s.no||s.id} ${s.mat}`,await reqPages(s))}
async function dlBulkReq(){const L=vis().filter(s=>['ready','sup'].includes(s.stage));if(!L.length)return toast('감리 제출 전·감리 검토 중인 건이 없습니다');
 toast(`${L.length}건의 승인요청서를 만드는 중입니다`);try{let b='';for(const s of L.sort((a,b)=>String(a.trade).localeCompare(String(b.trade),'ko')))b+=await reqPages(s);await save(safeName(`${A.cfg.company} 감리 보고용 자재공급원 승인요청서 ${L.length}건 ${today()}`)+'.html',docShell(`감리 보고용 자재공급원 승인요청서 ${L.length}건`,b))}catch(x){toast('양식을 만들지 못했습니다')}}

/* ---------- 공급원 승인서류 AI 검토결과 엑셀 (2026-12-08): 기존 '자재공급원 승인서류 검토' 보고서와 같은 모양
   A 항목 · B 검토결과 · C 비고, 1행 제목(하늘색), 종합판정·보완·최종의견(노랑·굵게), 검토항목 머리(연두) 아래로 틀 고정, 가로 인쇄 ---------- */
const xe=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');
const XW=[30,88,38],CIRC='①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const xLines=(t,w)=>String(t||'').split('\n').reduce((a,p)=>a+Math.max(1,Math.ceil([...p].reduce((n,ch)=>n+(ch.codePointAt(0)>0x2E80?2:1),0)/(w*1.05))),0)||1;
function aiReport(s){const a=s.ai||{},its=subItems(s),fine=x=>['적합','기준 충족'].includes(x);
 const sup=[...(a.items||[]).filter(x=>x.status&&x.status!=='적합').map(x=>`${x.k}: ${x.note||x.status}`),...(a.tests||[]).filter(t=>t.status&&!fine(t.status)).map(t=>`${t.item} 시험 ${t.status}${t.spec?` (기준 ${t.spec}${t.result?' / 결과 '+t.result:''})`:''}`)];
 const dz=its.map(i=>i.specDesign).filter(Boolean),iz=its.map(i=>i.specIn).filter(Boolean);
 return{name:`${s.trade||''} ${s.maker||s.mat||''}`.trim(),
  header:[['업체명',s.maker||s.vendor||'',`협력업체 ${s.vendor||''} · 공종 ${s.trade||''} · 현장 ${sname(s.site)}`],['자재명',its.map(i=>i.kind||s.mat).join(', '),`요청번호 ${s.no||s.id} · ${s.rev||1}차 제출`],['종합판정',a.verdict||'','AI 1차 검토 · 제출된 자료에서 확인되는 범위 기준']],
  items:(a.items||[]).map(x=>[x.k||'',`${x.status||''}${x.note?' · '+x.note:''}`,x.file||'']),
  tests:(a.tests||[]).map(t=>[t.item||'',`${t.spec||'-'} / ${t.result||'-'}`,t.status||'']),
  spec:[dz.length||s.std?['설계·시방 기준',(dz.length?dz:[s.std]).join(', '),'']:null,iz.length||s.spec?['반입자재 규격',(iz.length?iz:[s.spec]).join(', '),'']:null].filter(Boolean),
  sup,opinion:[a.summary,s.fixNote&&s.stage==='fix'?'보완 요청: '+s.fixNote:''].filter(Boolean).join('\n')}}
function aiSheetXML(r){let n=0,frz=6;const rows=[];
 const row=(v,st,minH=0,fixH=0)=>{n++;const ln=Math.max(...v.map((x,i)=>xLines(x,XW[i]))),h=fixH||Math.max(minH,ln>1?Math.min(409,15*ln+6):0);
  rows.push(`<row r="${n}"${h?` ht="${h}" customHeight="1"`:''}>${v.map((x,i)=>`<c r="${'ABC'[i]}${n}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xe(x)}</t></is></c>`).join('')}</row>`)};
 row(['자재공급원 승인서류 검토','',''],4,0,28);r.header.forEach((h,i)=>row(h,i===2?2:1));n++;
 row(['검토항목','검토결과','비고'],3);frz=n;(r.items.length?r.items:[['검토 항목 없음','','']]).forEach(x=>row(x,1));n++;
 if(r.tests.length){row(['시험항목','인증기준 / 시험결과','판정'],1);r.tests.forEach(x=>row(x,1));n++}
 if(r.spec.length){r.spec.forEach(x=>row(x,1));n++}
 row(['보완/추가 확인사항',r.sup.length?r.sup.map((x,i)=>`${CIRC[i]||'·'} ${x}`).join(' '):'없음',''],2,75);
 row(['최종 검토의견',r.opinion||'',''],2,105);
 return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="${frz}" topLeftCell="A${frz+1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${frz+1}" sqref="A${frz+1}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${XW.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData><mergeCells count="1"><mergeCell ref="A1:C1"/></mergeCells><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`}
const XSTY=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="16"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2F0D9"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9EAF7"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left','right','top','bottom'].map(k=>`<${k} style="thin"><color rgb="FFB7B7B7"/></${k}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
/* 건마다 시트 하나. 시트 이름은 '공종 자재업체' (엑셀 규칙: 31자 이내, 겹치지 않게) */
async function aiXlsx(list){await load(JSZIP);const z=new window.JSZip(),used={},NS='http://schemas.openxmlformats.org';
 const names=list.map(r=>{const b=(r.name||'검토').replace(/[\\/?*\[\]:]/g,' ').trim().slice(0,27)||'검토';let x=b,k=2;while(used[x])x=`${b.slice(0,25)}(${k++})`;used[x]=1;return x});
 z.file('[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${list.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
 z.file('_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
 z.file('xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${names.map((x,i)=>`<sheet name="${xe(x)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`);
 z.file('xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS}/package/2006/relationships">${names.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${names.length+1}" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
 z.file('xl/styles.xml',XSTY);list.forEach((r,i)=>z.file(`xl/worksheets/sheet${i+1}.xml`,aiSheetXML(r)));
 return z.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}
async function dlAiXl(id){const s=A.subs.find(x=>x.id===id);if(!s?.ai)return toast('AI 검토 결과가 없습니다');try{await save(safeName(`${s.trade} ${s.maker||s.mat} 자재공급원 승인서류 검토 (AI)`)+'.xlsx',await aiXlsx([aiReport(s)]))}catch(x){toast('엑셀을 만들지 못했습니다')}}
async function dlAiXlAll(){const L=vis().filter(s=>s.ai).sort((a,b)=>String(a.trade).localeCompare(String(b.trade),'ko'));if(!L.length)return toast('AI 검토 결과가 있는 건이 없습니다');
 try{await save(safeName(`${A.cfg.company} 자재공급원 승인서류 AI 검토 ${L.length}건 ${today()}`)+'.xlsx',await aiXlsx(L.map(aiReport)))}catch(x){toast('엑셀을 만들지 못했습니다')}}
async function dlCsv(){const q=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return'"'+s.replace(/"/g,'""')+'"'};const cnt=(m,s)=>reqs(m).filter(x=>x.stage===s).length;
 const rows=[['현장','공종','자재','규격','공급업체','승인구분','승인조건','승인일','검수요청','검수승인','승인','부적합','요청번호'],...visM().map(m=>[sname(m.site),m.trade,m.name,m.spec,m.vendor,m.appr,m.cond,m.approvedAt?fy(m.approvedAt):'',cnt(m,'req'),cnt(m,'pass'),cnt(m,'ok'),cnt(m,'ng'),m.subId])];
 await save(safeName(`${A.cfg.company} 승인 자재 대장 ${today()}`)+'.csv','﻿'+rows.map(r=>r.map(q).join(',')).join('\r\n'))}

/* ---------- 예시 데이터 ---------- */
async function seedDemo(cfg){const S=cfg.sites.map(s=>s.id),day=864e5,site=S[0];
 /* [시범 운영] 협력사 3곳 기준 예시. 협력사 이름은 테스트 계정(db.js)과 같습니다 */
 const dstr=n=>{const d=new Date(T()+n*day);return`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`};
 const dls=dstr(7),ct={name:'예시 담당자',title:'품질과장',email:'sample@example.com',phone:'010-0000-0000',mail:true};
 const V=[['동해레미콘',['철근콘크리트공사'],'골조 레미콘·철근 납품'],['우진내장',['수장공사','단열공사','방수공사','타일공사','도장공사','주방가구공사'],'세대 내장 공사'],['청명유리',['창호공사','유리공사'],'창호·유리 공사']];
 const vid={},cid={};
 for(const [n,tr,cn] of V){vid[n]='V'+rid()+rid();cid[n]=newId('CT');
  await docRef('vendors',vid[n]).set({name:n,bizNo:'',trades:tr,contacts:tr.map(t=>({...ct,trade:t})),memo:'예시 업체',createdAt:T(),updatedAt:T(),by:A.uid,demo:true});
  await docRef('contracts',cid[n]).set({site,trades:tr,trade:tr[0],vendor:n,vendorId:vid[n],name:cn,date:today(),deadline:dls,email:'sample@example.com',status:'done',doneAt:T(),createdAt:T(),updatedAt:T(),by:A.uid,demo:true})}
 /* 자재 · 반입자재 규격 · 설계 기준 · 공종 · 협력사 · 자재업체 · 공급원 승인 단계 */
 const M=[['레미콘','25-24-150','KS F 4009 25-24-150','철근콘크리트공사','동해레미콘','동해레미콘','done'],['이형철근','SD500 D13~D25','KS D 3504 SD500','철근콘크리트공사','동해레미콘','한성제강','ai'],
  ['압출법 단열재','XPS 특호 100T','KS M 3808 특호','단열공사','우진내장','벽산단열','qa'],['우레탄 도막방수재','KS F 3211 1류','KS F 3211','방수공사','우진내장','한국도료','fix'],['자기질 타일','600x600','KS L 1001','타일공사','우진내장','윤산세라믹','sup'],['수성페인트','KS M 6010 1종','KS M 6010','도장공사','우진내장','삼화도료','done'],['주방 상판','인조대리석 12T','설계도 A-801','주방가구공사','우진내장','한결가구','pm'],
  ['PVC 이중창호','242mm','KS F 3117','창호공사','청명유리','태성창호','cond'],['로이 복층유리','24mm','KS L 2003','유리공사','청명유리','청명유리','ready']];
 const Q={'레미콘':[['ok',-6,'60 m³'],['pass',-1,'45 m³'],['req',0,'30 m³']],'PVC 이중창호':[['ng',-3,'40 EA'],['inv',0,'120 EA']],'수성페인트':[['ok',-4,'80 통'],['plan',3,'60 통']]};
 let k=0;
 for(const [mat,spec,sd,trade,vendor,maker,st] of M){const id=newId('MS'),c0=T()-(20-k++)*day;
  const ai=st==='ai'?null:{items:(cfg.checklist||DEF_CHK).map((c,j)=>({k:c.k,status:st==='fix'&&j===4?'보완':'적합',file:'',note:st==='fix'&&j===4?'시험일이 6개월을 넘었습니다. 최근 시험성적서 필요':'제출 서류 확인 (예시)'})),tests:[],summary:'예시 검토 결과입니다.',verdict:st==='fix'?'보완필요':'적합',at:c0,by:A.uid,nfiles:7};
  const after=['qa','pm','ready','sup','done','cond'].indexOf(st),u={uid:'t-wq',at:c0+day};
  const line=after>=0?{writer:u,...(after>=1?{qa:{uid:'t-qa',at:c0+day}}:{}),...(after>=2?{pm:{uid:'t-pm',at:c0+2*day}}:{})}:{};
  const done=['done','cond'].includes(st),it={id:'I'+rid()+rid()+rid(),kind:mat,specDesign:sd,specIn:spec,due:dstr(10+k)};
  await docRef('items',it.id).set({site,contractId:cid[vendor],vendorId:vid[vendor],vendor,trade,kind:mat,specDesign:sd,specIn:spec,maker,makerContact:'예시 담당자',makerPhone:'010-0000-0000',due:it.due,subId:id,createdAt:c0,updatedAt:c0,by:A.uid,demo:true});
  const s={no:id,site,trade,mat,spec,vendor,maker,makerContact:'예시 담당자',makerPhone:'010-0000-0000',items:[it],std:`${mat} ${sd}`,due:it.due,deadline:dls,contractId:cid[vendor],files:[],stage:st,rev:1,ai,line,supMode:['sup','done','cond'].includes(st)?'online':'',cond:st==='cond'?'반입 시 공인시험 추가 실시':'',fixNote:st==='fix'?'시험성적서를 최근 발급본으로 다시 제출해 주세요':'',createdAt:c0,updatedAt:c0+2*day,doneAt:done?c0+(6+k%5)*day:null,by:A.uid,demo:true,hist:[{at:c0,uid:'',role:'vendor',act:'submit',text:'승인 요청서와 서류 7건 제출 (예시)',note:''}]};
  await docRef('subs',id).set(s);
  if(done){const rs=(Q[mat]||[]).map(([qs,off,qty])=>{const at=T()+Math.min(0,off-1)*day,past=['req','pass','ok','ng'].includes(qs);
    return{id:'Q'+rid()+rid(),date:dstr(off),qty,loc:'101동 옆 자재 야적장',note:'',stage:qs,invFiles:[],packPhotos:[],specPhotos:[],supMode:'online',at,by:A.uid,
     ...(past?{reqAt:at,reqBy:'t-wq',docNo:`검수요청 제 ${new Date().getFullYear()}-${String(k).padStart(3,'0')} 호 (예시)`}:{}),...(['pass','ok'].includes(qs)?{passAt:at,passBy:'t-s1'}:{}),...(qs==='ok'?{okAt:at,okBy:'t-s1',okRole:'sup'}:{}),
     hist:[{at,uid:'',role:'writer',act:qs,text:`${IST[qs]?.[0]||qs} (예시)`,note:qs==='ng'?'규격 미달 (예시)':''}]}});
   await docRef('mats',id).set({site,trade,name:mat,spec,specDesign:sd,vendor,maker,due:it.due,appr:st==='cond'?'조건부':'승인',cond:s.cond,approvedAt:s.doneAt,subId:id,reqs:rs,createdAt:s.doneAt,updatedAt:s.doneAt,demo:true})}}
 /* 계약 완료 뒤 업체가 자재만 등록하고 아직 서류를 내지 않은 건 (서류 제출 대기) */
 const sid=newId('MS'),its=[['석고보드','방수 석고보드 9.5T','KS F 3504 방수 9.5T'],['경량철골 천장틀','M-BAR','KS D 3609']].map(([kind,specIn,specDesign])=>({id:'I'+rid()+rid()+rid(),kind,specIn,specDesign,due:dstr(20)}));
 for(const it of its)await docRef('items',it.id).set({site,contractId:cid['우진내장'],vendorId:vid['우진내장'],vendor:'우진내장',trade:'수장공사',kind:it.kind,specDesign:it.specDesign,specIn:it.specIn,maker:'한일보드',makerContact:'예시 담당자',makerPhone:'010-0000-0000',due:it.due,subId:sid,createdAt:T(),updatedAt:T(),by:A.uid,demo:true});
 await docRef('subs',sid).set({no:sid,site,trade:'수장공사',vendor:'우진내장',maker:'한일보드',makerContact:'예시 담당자',makerPhone:'010-0000-0000',mat:its.map(i=>i.kind).join(', '),spec:its.map(i=>i.specIn).join(', '),std:its.map(i=>`${i.kind} ${i.specDesign}`).join(', '),items:its,due:dstr(20),deadline:dls,contractId:cid['우진내장'],files:[],stage:'req',rev:1,ai:null,line:{},supMode:'',cond:'',createdAt:T(),updatedAt:T(),by:A.uid,demo:true,hist:[{at:T(),uid:'',role:'vendor',act:'req',text:'자재 등록으로 서류 제출 건 생성 (예시)',note:''}]})}
async function unDemo(){let n=0;for(const [col,L] of [['subs',A.subs],['mats',A.mats],['contracts',A.contracts],['vendors',A.vendors],['items',A.items]])for(const x of L.filter(x=>x.demo)){await docRef(col,x.id).delete();n++}toast(`예시 데이터 ${n}건을 지웠습니다`)}

/* ---------- 이벤트 ---------- */
document.addEventListener('click',async e=>{const t=e.target.closest('[data-act]');if(!t){if(e.target.closest('#drop'))$('#f-file')?.click();return}
 const a=t.dataset.act,v=t.dataset.v;
 if(a==='bulkreq')return dlBulkReq();if(a==='aixl')return dlAiXl(v);if(a==='aixlall')return dlAiXlAll();if(a==='bulkinsp')return dlBulkInsp();
 if(a==='sbf'){A.sbF=A.sbF===v?'':v;render();if(A.sbF&&innerWidth<=900)setTimeout(()=>$('#sbl')?.scrollIntoView({behavior:'smooth',block:'start'}),0);return}
 if(a==='sptg'){A.spShut={...(A.spShut||{}),[v]:!(A.spShut||{})[v]};const sp=t.closest('.split');if(sp){sp.classList.toggle('shut',A.spShut[v]);t.textContent=A.spShut[v]?'목록 펼치기':'목록 접기';t.setAttribute('aria-expanded',String(!A.spShut[v]));fitSplit()}return}
 if(a==='openq'){const [mi,qi]=v.split('|');A.sheet={t:'q',id:mi,q:qi};A.sheetVer='';return refreshSheet(true)}if(a==='planv'){A.sheet={t:'p',v};A.sheetVer='';return refreshSheet(true)}if(a==='pzip')return dlPhotoZip(v,t.dataset.t||'');if(a==='inf'){A.inf=v;return inspView()}
 if(a==='open')return openSub(v);if(a==='openm')return openMat(v);if(a==='close')return closeSheet();
 if(a==='st'){if(location.hash!=='#approvals')A.q='';A.rstage=A.rstage===v&&location.hash==='#approvals'?'':v;location.hash='approvals';if(location.hash==='#approvals')render();return}
 if(a==='rclear'){A.rstage='';return reqView()}
 if(a==='foldall'){const o=t.dataset.o==='1';for(const d of document.querySelectorAll('#view details[data-fold]'))if(d.dataset.fold.startsWith(v)){d.open=o;A.fold[d.dataset.fold]=o}return}
 if(a==='wv'){const st=t.dataset.st;if(t.dataset.g==='1'){A.rstage=st;A.q=v;location.hash='approvals';if(location.hash==='#approvals')render();return}A.ilf=st;A.ilq=v;location.hash=navOK('ilog')?'ilog':'inspect';render();return}
 if(a==='ist'){if(location.hash!=='#ilog')A.ilq='';A.ilf=v;location.hash=navOK('ilog')?'ilog':'inspect';render();return}
 if(a==='site'){A.site=v;try{localStorage.setItem('jo_site',v)}catch(x){}return render()}
 if(a==='rf'){A.rf=v;A.rstage='';return reqView()}if(a==='tr'){A.trade=v;return matView()}
 if(a==='photo')return showPhoto(v);if(a==='lbclose'){$('#lb').hidden=true;return}if(a==='xlreg')return dlReg();if(a==='xllog')return dlLog();if(a==='xlmat')return dlMatXl();if(a==='subzip')return dlSubZip(v);if(a==='vzip')return dlVendorZip(A.rgv||mem()?.vendor);if(a==='ix')return ixAct(v,t.dataset.m,t.dataset.q,t);if(a==='nin')return newIn(t);if(a==='fb')return fbSheet();if(a==='fbsend')return fbSend(t);if(a==='backup')return backup();if(a==='fbdone'){try{await docRef('feedback',v).update({status:t.dataset.s})}catch(x){toast(dbErr(x))}return}if(a==='xlt')return xlTemplate(A._itv.v,[...new Set(A._itv.tr.map(x=>x.t))]);if(a==='xlclear'){A.xl=null;return itemView()}if(a==='xlgo')return xlGo(t,A._itv.tr);if(a==='ilf'){A.ilf=v;return ilogView()}if(a==='tr2'){A.trade=v;return regView()}
 if(a==='svsite'){A.sfDirty=false;A.sf=svFrom(v);supvView();return goForm('sv-form')}if(a==='svadd'){A.sfDirty=true;A.sf.members.push(svBlank());return supvView()}if(a==='svdel'){A.sfDirty=true;A.sf.members.splice(+v,1);if(!A.sf.members.length)A.sf.members.push(svBlank());return supvView()}if(a==='svsave')return supvSave(t);
 if(a==='go'){location.hash=v;return}if(a==='cmail'){t.disabled=true;await sendMail(v);t.disabled=false;return}
 if(a==='vsel'){A.vsel=v;A.vf=vfFrom(A.vendors.find(x=>x.id===v));venView();return goForm('v-form')}if(a==='vnew'){const q=A.vq||'',isNum=/^[\d\s-]+$/.test(q)&&digits(q);A.vsel='new';A.vf=vfFrom(null);if(isNum)A.vf.bizNo=fmtBiz(q);else A.vf.name=q.trim();return venView()}
 if(a==='vgo'){A.vsel=v;A.vf=vfFrom(A.vendors.find(x=>x.id===v));return}
 if(a==='iadd'){const [cid,tr]=v.split('|');A.itf={...itBlank(),contractId:cid,trade:tr};return itemView()}if(a==='iedit'){const i=A.items.find(x=>x.id===v);if(i)A.itf={...itBlank(),...i};return itemView()}if(a==='icancel'){A.itf=null;return itemView()}if(a==='isave')return itemSave(v==='more',t);if(a==='idel'){if(A.conf!=='i'+v){A.conf='i'+v;return itemView()}A.conf='';return itemDel(v)}if(a==='ipick'){A.ivid=v;A.iq='';A.itf=null;return itemView()}
 if(a==='cvpick'){A.cf.vid=v;const vv=A.vendors.find(x=>x.id===v);if(vv&&!A.cf.email)A.cf.email=mailable(vv)[0]?.email||'';return conView()}if(a==='cvclear'){A.cf.vid='';A.cf.find='';return conView()}
 if(a==='rowadd'){const L=rowArr(v);L.push(blankCt());return venView()}
 if(a==='vcadd'){const L=A.vf.contacts;let k=-1;L.forEach((c,i)=>{if((c.trade||'공통')===v)k=i});L.splice(k+1,0,{...blankCt(),trade:v});A.painted='';venView();setTimeout(()=>$('#vc-'+(k+1)+'-name')?.focus(),0);return}if(a==='rowdel'){const [pre,i]=v.split('|');const L=rowArr(pre);L.splice(+i,1);if(!L.length)L.push(blankCt());return venView()}if(a==='vsave')return venSave(t);if(a==='vjok')return vJoin(v,true,t);if(a==='vjno')return vJoin(v,false,t);if(a==='vmdel'){if(A.conf!=='vm'+v){A.conf='vm'+v;return venView()}A.conf='';return saveCfg(c=>{delete c.members[v];return c},'계정 연결을 끊었습니다')}
 if(a==='csave'||a==='cdone')return conSave(a,t);if(a==='cedit'){const c=A.contracts.find(x=>x.id===v);if(!c)return;A.cf={...cfInit(),site:c.site,trades:[...(c.trades||[c.trade]).filter(Boolean)],vname:c.vendor||'',name:c.name||'',date:c.date||today(),deadline:c.deadline||'',email:c.email||'',edit:c.id};conView();return goForm('c-form')}if(a==='cnew'){A.cf=null;return conView()}if(a==='cgo'){if(A.cf?.edit)A.cf=null;conView();return goForm('c-form','#c-vname')}
 if(a==='remind')return remindVendor(v,t);
 if(a==='login')return signIn(v);if(a==='logout')return signOut();if(a==='addacct')return addAcct(t);if(a==='outbox')return outboxSheet();
 if(a==='reset'){if(A.conf!=='reset'){A.conf='reset';toast('한 번 더 누르면 이 PC의 테스트 데이터가 모두 지워집니다 (되돌릴 수 없음)');setTimeout(()=>{if(A.conf==='reset')A.conf=''},6000);return}A.conf='';t.disabled=true;try{await DB.resetAll();toast('테스트 데이터를 모두 지웠습니다');setTimeout(()=>location.reload(),800)}catch(x){t.disabled=false;toast(dbErr(x))}return}
 if(a==='setup')return doSetup(t);if(a==='join')return doJoin(t);if(a==='jedit'){A.jedit=true;A.painted='';return render()}
 if(a==='submit')return doSubmit(t);if(a==='again'){A.painted='';return render()}
 if(a==='rmf'){A.files.splice(+v,1);return flist()}
 if(a==='do')return act(v,t);if(a==='tomat'){const m=A.mats.find(x=>x.subId===v)||A.mats.find(x=>x.id===v);if(m)openMat(m.id);return}
 if(a==='getf')return getFile(v,t.dataset.n||'file.pdf');if(a==='dlreq')return dlReq(v);if(a==='csv')return dlCsv();
 if(a==='delsub'){if(A.conf!=='del'+v){A.conf='del'+v;return refreshSheet(true)}A.conf='';try{await docRef('subs',v).delete();closeSheet();toast('삭제했습니다')}catch(x){toast(dbErr(x))}return}
 if(a==='jok'){const j=A.joins.find(x=>x.id===v);if(!j)return;t.disabled=true;await saveCfg(c=>{c.members={...(c.members||{}),[v]:{role:j.role,sites:j.sites||[],vendor:j.vendor||'',note:j.note||'',since:T()}};return c},'승인했습니다');try{await docRef('joins',v).delete()}catch(x){}return}
 if(a==='jno'){try{await docRef('joins',v).delete();toast('거절했습니다')}catch(x){toast(dbErr(x))}return}
 if(a==='msave'){const role=$(`[data-mrole="${v}"]`).value,vendor=$(`[data-mvendor="${v}"]`).value.trim(),sites=$$(`[data-msite="${v}"]:checked`).map(x=>x.value);return saveCfg(c=>{c.members[v]={...c.members[v],role,vendor,sites};return c},'저장했습니다')}
 if(a==='mdel'){if(A.conf!=='m'+v){A.conf='m'+v;return manage()}A.conf='';return saveCfg(c=>{delete c.members[v];return c},'사용자를 뺐습니다')}
 if(a==='coname'){const n=$('#m-co').value.trim();if(!n)return;return saveCfg(c=>{c.company=n;return c},'저장했습니다')}
 if(a==='sadd'){const n=$('#m-site').value.trim();if(!n)return toast('현장 이름을 적어 주세요');return saveCfg(c=>{c.sites.push({id:'s'+rid()+rid(),name:n});return c},'현장을 넣었습니다')}
 if(a==='sdel'){if(A.subs.some(s=>s.site===v)||A.mats.some(m=>m.site===v))return toast('요청이나 자재가 있는 현장은 뺄 수 없습니다');return saveCfg(c=>{c.sites=c.sites.filter(s=>s.id!==v);return c},'현장을 뺐습니다')}
 if(a==='tadd'){const n=$('#m-trade').value.trim();if(!n)return toast('공종 이름을 적어 주세요');return saveCfg(c=>{const l=c.trades?.length?c.trades:[...DEF_TRADES];if(l.includes(n)){toast('이미 있는 공종입니다');return null}c.trades=[...l,n];return c},'공종을 넣었습니다')}
 if(a==='tdel')return saveCfg(c=>{const l=c.trades?.length?c.trades:[...DEF_TRADES];l.splice(+v,1);c.trades=l;return c},'공종을 뺐습니다');
 if(a==='treset')return saveCfg(c=>{c.trades=[...DEF_TRADES];return c},'주택 기본 공종으로 되돌렸습니다');
 if(a==='chkadd'){const k=$('#ck-k').value.trim(),d=$('#ck-d').value.trim();if(!k)return toast('서류명을 적어 주세요');return saveCfg(c=>{c.checklist=[...(c.checklist||DEF_CHK),{k,d}];return c},'체크리스트에 넣었습니다')}
 if(a==='chkdel')return saveCfg(c=>{const l=[...(c.checklist||DEF_CHK)];l.splice(+v,1);c.checklist=l;return c},'뺐습니다');
 if(a==='demo'){t.disabled=true;toast('예시 데이터를 넣는 중입니다');try{await seedDemo(A.cfg);toast('예시 데이터를 넣었습니다')}catch(x){toast(dbErr(x))}t.disabled=false;return}
 if(a==='undemo'){t.disabled=true;try{await unDemo()}catch(x){toast(dbErr(x))}return}
});
document.addEventListener('click',e=>{const t=e.target;if(t.matches&&t.matches('input[type=date]:not([readonly])')){try{t.showPicker()}catch(x){}}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#lb')&&!$('#lb').hidden){$('#lb').hidden=true;return}if(e.key==='Escape'&&A.sheet)closeSheet();if((e.key==='Enter'||e.key===' ')&&e.target.id==='drop'){e.preventDefault();$('#f-file').click()}});
const SVF={'sv-pn':'projectName','sv-an':'agentName','sv-at':'agentTitle','sv-co':'company','sv-tel':'tel'};
const IF={'i-kind':'kind','i-due':'due','i-sd':'specDesign','i-si':'specIn','i-mk':'maker','i-mc':'makerContact','i-mp':'makerPhone'};
const CF={'c-vname':'vname','c-email':'email','c-site':'site','c-name':'name','c-date':'date','c-dl':'deadline','c-mail':'mail'};
function bind(t){
 if(t.dataset.fmt==='biz'){const v=fmtBiz(t.value);if(v!==t.value)t.value=v}else if(t.dataset.fmt==='tel'){const v=fmtTel(t.value);if(v!==t.value)t.value=v}
 const val=t.type==='checkbox'?t.checked:t.value;
 if(CF[t.id]&&A.cf){A.cf[CF[t.id]]=val;if(t.id==='c-find'){const q=t.value;if(/^[\d\s-]+$/.test(q)&&digits(q)){const v=fmtBiz(q);if(v!==q){t.value=v;A.cf.find=v}}cSug()}return true}
 if(SVF[t.id]&&A.sf){A.sf[SVF[t.id]]=t.value;A.sfDirty=true;return true}
 if(t.dataset.srow&&A.sf){A.sfDirty=true;const [i,k]=t.dataset.srow.split('|'),mm=A.sf.members[+i];if(mm){mm[k]=t.type==='checkbox'?t.checked:t.value;if(k==='email')t.classList.toggle('bad',!!t.value&&!EMAIL.test(t.value))}return true}
 if(IF[t.id]&&A.itf){A.itf[IF[t.id]]=t.value;if(t.id==='i-mc'||t.id==='i-mp')A.itf.carry=false;if(t.id==='i-mk'){const k=A.items.find(i=>i.maker===t.value&&i.makerContact),a=$('#i-mc'),b2=$('#i-mp');if(k&&(A.itf.carry||!A.itf.makerContact)){A.itf.makerContact=k.makerContact;A.itf.makerPhone=k.makerPhone||'';A.itf.carry=true}else if(!k&&A.itf.carry){A.itf.makerContact='';A.itf.makerPhone='';A.itf.carry=false}else return true;if(a)a.value=A.itf.makerContact;if(b2)b2.value=A.itf.makerPhone}return true}
 if(t.id==='i-find'){const q=t.value;if(/^[\d\s-]+$/.test(q)&&digits(q)){const v=fmtBiz(q);if(v!==q)t.value=v}A.iq=t.value;iSug();return true}
 if(t.classList.contains('ctr')&&A.cf){A.cf.trades=$$('.ctr:checked').map(x=>x.value);const h=$('#c-tn');if(h)h.textContent=A.cf.trades.length?A.cf.trades.length+'개 선택: '+A.cf.trades.join(', '):'';return true}
 if(t.id==='nv-name'&&A.cf){A.cf.nv.name=val;return true}if(t.id==='nv-biz'&&A.cf){A.cf.nv.biz=t.value;return true}
 if(t.id==='v-find'){const q=t.value;if(/^[\d\s-]+$/.test(q)&&digits(q)){const v=fmtBiz(q);if(v!==q)t.value=v}A.vq=t.value;vList();return true}
 if(A.vf&&['v-name','v-biz','v-memo'].includes(t.id)){A.vf[{'v-name':'name','v-biz':'bizNo','v-memo':'memo'}[t.id]]=val;return true}
 if(t.dataset.row){const [pre,i,k]=t.dataset.row.split('|'),L=rowArr(pre);if(L&&L[+i]){L[+i][k]=val;if(k==='email')t.classList.toggle('bad',!!val&&!EMAIL.test(val))}return true}
 return false}
document.addEventListener('input',e=>{const t=e.target;if(bind(t))return;if(t.id==='inq'){A.inq=t.value;return inspView()}if(t.id==='rq'){A.q=t.value;rtb()}else if(t.id==='mq'){A.mq=t.value;mtb()}else if(t.id==='rq2'){A.rq2=t.value;regView()}else if(t.id==='ilq'){A.ilq=t.value;ilogView()}else if(t.id==='memo')A.memo[t.dataset.k]=t.value;else if(t.classList.contains('qmemo')){A.qm=A.qm||{};A.qm[t.dataset.q]=t.value}else if(t.classList.contains('spcap')){A.scap=A.scap||{};A.scap[t.dataset.q]=t.value}});
document.addEventListener('change',async e=>{const t=e.target;if(t.id==='v-biz'&&A.vf){A.vf.bizNo=t.value;return venView()}if(t.dataset.srow||SVF[t.id]){bind(t);return}if(t.id==='st-f'){const f=t.files[0];t.value='';if(f)saveMyStamp(f);return}if(t.id==='ag-f'){const f=t.files[0];t.value='';if(f)saveAgentStamp(f);return}if(t.id==='st-t'){if(myStamp(A.uid))docRef('stamps',A.uid).update({title:t.value}).then(()=>toast('직책을 저장했습니다'),e=>toast(dbErr(e)));return}if(t.id==='logo-f'){const f=t.files[0];t.value='';if(f)logoUp(f);return}if(t.id==='restore-f'){const f=t.files[0];t.value='';if(f)restore(f);return}if(t.type==='checkbox'&&(t.dataset.row||t.classList.contains('ctr'))){bind(t);return}if(IF[t.id]){bind(t);return}if(CF[t.id]&&A.cf){if(t.id!=='c-find')bind(t);return}if(t.dataset.row||['nv-name','nv-biz','v-find','v-name','v-memo','i-find'].includes(t.id))return;
 if(t.id==='site'){A.site=t.value;try{localStorage.setItem('jo_site',t.value)}catch(x){}A.painted='';render()}
 else if(t.id==='mf'){A.mf=t.value;mtb()}
 else if(t.id==='f-file'){A.skipped=[];await expand([...t.files],A.files);t.value='';flist()}
 else if(t.id==='refile'){A.refiles=[];A.skipped=[];await expand([...t.files],A.refiles);if(A.skipped.length)toast('저장하지 않는 파일: '+A.skipped.join(', '));refreshSheet(true)}
 else if(t.id==='n-inv'){A.skipped=[];const fs=[];await expand([...t.files],fs);A.ninv=[...(A.ninv||[]),...fs];t.value='';const l=$('#n-invl');if(l)l.innerHTML=A.ninv.map(f=>`<li><span>${esc(f.name)}</span></li>`).join('')}
 else if(t.dataset&&t.dataset.up){const [st,mid,qid]=t.dataset.up.split('|');const fs=[...t.files];t.value='';upStage(st,mid,qid,fs)}
 else if(t.id==='i-xl'){const f=t.files[0];t.value='';if(f)xlRead(f,A._itv.v,A._itv.tr)}
 else if(t.id==='i-same'&&A.itf){A.itf.same=t.checked;if(t.checked){const v=A._itv.v,c0=(v?.contacts||[])[0]||{};A.itf.maker=v?.name||'';A.itf.makerContact=c0.name||'';A.itf.makerPhone=c0.phone||''}itemView()}
 else if(t.id==='rg-v'){A.rgv=t.value;regView()}else if(t.id==='rg-t'){A.trade=t.value;regView()}
 else if(t.name==='isup')saveCfg(c=>{c.inspSup=t.value;return c},'저장했습니다');
});
document.addEventListener('dragover',e=>{const d=e.target.closest('#drop');if(d){e.preventDefault();d.classList.add('on')}});
document.addEventListener('dragleave',e=>{const d=e.target.closest('#drop');if(d)d.classList.remove('on')});
document.addEventListener('drop',async e=>{const d=e.target.closest('#drop');if(!d)return;e.preventDefault();d.classList.remove('on');A.skipped=[];await expand([...e.dataTransfer.files],A.files);flist()});
addEventListener('hashchange',()=>{A.painted='';render();scrollTo(0,0)});

/* ---------- 시작 ---------- */
async function boot(){
 if(!window.DB){A.err='db.js를 불러오지 못했습니다. index.html과 같은 폴더에 db.js가 있는지 확인해 주세요.';conn('연결 안 됨','ng');return render()}
 /* 저장·파일·로그인·메일·AI는 모두 db.js의 DB가 맡습니다 */
 A.db=DB;A.user=DB.auth;A.assets=DB.files;A.sample=DB.ai;A.mcp=DB.mail;A.dl={save:dlSave};
 render();
 let me=null;try{me=await DB.auth.current();await DB.list('cfg')}catch(e){A.err='이 브라우저에서 저장소(IndexedDB)를 열 수 없습니다. 크롬이나 엣지에서 열어 주세요. 개인정보 보호(시크릿) 창이면 일반 창으로 열어 주세요.';conn('저장 안 됨','ng');return render()}
 if(!me){A.login=true;conn('로그인 전','mut');return render()}
 A.me=me;A.acct=me;A.uid=me.id;A.owner=!!me.owner;
 conn(DB.auth.test?'이 PC에 저장 · 테스트 모드':'연결됨','ok');
 DB.watchDoc('cfg','main',d=>{A.cfg=d;ensureMember();if(A.painted==='manage')A.painted='';render()});
 DB.watch('subs',L=>{A.subs=L;render()});
 DB.watch('mats',L=>{A.mats=L.map(normM);render()});
 DB.watch('stamps',L=>{A.stamps=L;if(A.painted==='sv')A.painted='';render()});
 DB.watch('supv',L=>{A.supv=L;if(!A.sfDirty){A.sf=null;if(A.painted==='sv')A.painted=''}render()});
 DB.watch('items',L=>{A.items=L;if(['itm','submit'].includes(A.painted))A.painted='';render()});
 DB.watch('vendors',L=>{A.vendors=L;if(A.painted==='ven')A.painted='';render()});
 DB.watch('contracts',L=>{A.contracts=L;if(A.painted==='con')A.painted='';render()});
 DB.watch('outbox',L=>{A.outbox=L;if(A.sheet?.t==='o')outboxSheet()});
 if(A.owner){DB.watch('feedback',L=>{A.fb=L;if(A.painted==='manage')A.painted='';render()});DB.watch('joins',L=>{A.joins=L;render()})}
 else DB.watchDoc('joins',A.uid,d=>{A.myJoin=d;render()});
}
boot();
}
