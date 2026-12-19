// Offer search engine: spelling-tolerant, ranked, English → Danish aliases. Used by index.html and test_search.js.
(function () {
// English and short Danish words → Danish terms in offer texts. '|' separates alternatives; '=' means whole word only.
const ALIAS={butter:'=smør|smørbar|lurpak',coffee:'kaffe',milk:'mælk',chicken:'kylling',egg:'=æg|skrabeæg|frilandsæg',eggs:'=æg|skrabeæg|frilandsæg',cheese:'=ost|skiveost|flødeost|hytteost|smøreost|mozzarella|cheddar|parmesan|brie|feta',bread:'brød',toast:'toast|toastbrød|sandwichbrød',rolls:'boller|rundstykker|flutes',beer:'=øl|pilsner|julebryg|specialøl|fadøl',wine:'=vin|rødvin|hvidvin|rosévin|mousserende|prosecco|cava',red:'rød',white:'hvid',champagne:'champagne|crémant',spirits:'spiritus|vodka|whisky|=gin|=rom|snaps|likør',liquor:'spiritus|likør|snaps',cider:'cider|somersby',water:'=vand|danskvand|kildevand|mineralvand',juice:'juice|saft',soda:'sodavand',cola:'cola',pork:'svin|flæsk|nakke|mørbrad',beef:'okse',minced:'hakket',mince:'hakket',fish:'fisk|torsk|rødspætte',salmon:'laks',tuna:'=tun',shrimp:'rejer',prawns:'rejer',rice:'=ris|jasminris|basmatiris|risotto',sugar:'sukker',flour:'=mel|hvedemel|rugmel|speltmel',fruit:'frugt',vegetables:'grønt|grøntsager|grønsager',veg:'grønt|grøntsager|grønsager',potatoes:'kartofler',potato:'kartof',apple:'æble',apples:'æble',banana:'banan',bananas:'banan',orange:'appelsin',oranges:'appelsin',pear:'pære',pears:'pære',lemon:'citron',grapes:'vindruer',strawberries:'jordbær',berries:'bær',carrots:'gulerød|gulerod',carrot:'gulerød|gulerod',cucumber:'agurk',lettuce:'icebergsalat|hjertesalat|salathoved|romaine|rucola|babyspinat|salatmix',salad:'salat',tomato:'tomat',tomatoes:'tomat',onion:'=løg|rødløg|hvidløg|forårsløg|skalotteløg',onions:'=løg|rødløg|hvidløg|forårsløg|skalotteløg',garlic:'hvidløg',peppers:'peberfrugt',pepper:'peber',mushrooms:'champignon|svampe',cream:'fløde',ham:'skinke',sausage:'pølse',sausages:'pølse',chocolate:'chokolade',sweets:'slik|vingummi',candy:'slik|vingummi',crisps:'chips',biscuits:'kiks|småkager|cookies',cookies:'kiks|småkager|cookies',cake:'=kage|=kager|lagkage|småkage|kagemix|brownie|muffin',tea:'=te|teposer|urtete|grøn te',oil:'olie',pasta:'pasta|spaghetti',frozen:'frost',ketchup:'ketchup',mustard:'sennep',mayonnaise:'mayonnaise|mayo',mayo:'mayonnaise|mayo',sauce:'sauce|sovs',spices:'krydderi',detergent:'vaskemiddel',toilet:'toilet|toiletpapir',paper:'papir|toiletpapir|køkkenrulle',nappies:'bleer',diapers:'bleer',toothpaste:'tandpasta|colgate|zendium|sensodyne',duck:'andebryst|andesteg|andelår',lamb:'lamme',oats:'havre',cereal:'morgenmad|müsli|cornflakes',turkey:'kalkun',beans:'bønner|helbønner|bønne',bacon:'bacon',yoghurt:'yoghurt|skyr',yogurt:'yoghurt|skyr',
 vin:'=vin|rødvin|hvidvin|rosévin',øl:'=øl|pilsner|julebryg|specialøl|fadøl',ost:'=ost|skiveost|flødeost|hytteost|smøreost',ris:'=ris|jasminris|basmatiris',æg:'=æg|skrabeæg|frilandsæg',mel:'=mel|hvedemel|rugmel|speltmel',løg:'=løg|rødløg|hvidløg|forårsløg|skalotteløg',te:'=te|teposer|urtete'};

// Lowercase, ø→o æ→ae å→aa, strip accents and punctuation, so 'smor' finds 'smør' and 'Ålborg' = 'Aalborg'.
const fold=s=>String(s).toLowerCase().replace(/ø/g,'o').replace(/æ/g,'ae').replace(/å/g,'aa').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const FA={};for(const k in ALIAS)FA[fold(k)]=ALIAS[k].split('|').map(a=>({v:fold(a),whole:a[0]==='='||fold(a).length<=3}));
// Danish keys keep full weight on their own spelling; English keys lose to Danish names ('butter' → smør over 'Butter Cookies').
const DA_KEYS=new Set(['vin','ol','ost','ris','aeg','mel','log','te']);
const english=w=>FA[w]&&!DA_KEYS.has(w)&&!FA[w].some(x=>x.v===w); // 'butter' yes; 'ris', 'cola' no
const ENDINGS=['erne','ene','er','en','et','e','s','r'];
const stem=w=>{for(const e of ENDINGS)if(w.length-e.length>=4&&w.endsWith(e))return w.slice(0,-e.length);return null};

function lev(a,b,max){ // edit distance, gives up past max
  if(Math.abs(a.length-b.length)>max)return max+1;
  let p=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){const c=[i];let lo=i;
    for(let j=1;j<=b.length;j++){c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));lo=Math.min(lo,c[j])}
    if(lo>max)return max+1;p=c}
  return p[b.length];
}

let vocab=new Map(),display=new Map();
function index(rows){
  vocab=new Map();display=new Map();
  for(const o of rows){
    o._t=' '+fold(o.h)+' ';o._d=' '+fold(o.d+' '+o.s)+' ';
    for(const raw of o.h.toLowerCase().split(/[^a-zæøåéü0-9]+/)){const f=fold(raw);if(f.length<3||/^\d+$/.test(f))continue;vocab.set(f,(vocab.get(f)||0)+3);if(!display.has(f))display.set(f,raw)}
    for(const f of o._d.split(' '))if(f.length>=3&&!/^\d+$/.test(f))vocab.set(f,(vocab.get(f)||0)+1);
  }
  for(const k in ALIAS){const f=fold(k);vocab.set(f,(vocab.get(f)||0)+50);if(!display.has(f))display.set(f,k)}
}

// Score one variant in one offer: title beats description; whole word > word start > inside a word.
function vscore(o,v,whole){
  const W=' '+v+' ',S=' '+v;
  if(o._t.includes(W))return 10; if(!whole&&o._t.includes(S))return 8; if(!whole&&o._t.includes(v))return 5;
  if(o._d.includes(W))return 4; if(!whole&&o._d.includes(S))return 3; if(!whole&&o._d.includes(v))return 2;
  return 0;
}
function variants(w){
  const a=FA[w],out=[{v:w,k:english(w)?.5:1,whole:w.length<=3||!!a}];
  if(a)for(const x of a)out.push({v:x.v,k:.95,whole:x.whole});
  const s=stem(w);if(s&&!a)out.push({v:s,k:.85,whole:false});
  return out;
}
const tscore=(o,vs)=>{let b=0;for(const x of vs){const s=vscore(o,x.v,x.whole)*x.k;if(s>b)b=s}return b};

// Closest known word for a misspelling (edit distance 1, or 2 for long words); the most common wins ties.
function correct(w){
  if(w.length<4)return null;const max=w.length>=7?2:1;let best=null,bd=max+1,bc=0;
  for(const [v,c] of vocab){const d=lev(w,v,max);if(d<bd||(d===bd&&c>bc)){best=v;bd=d;bc=c}}
  return bd<=max?best:null;
}

// Search: every word must match (AND); if nothing does, show offers matching most words.
function run(q,rows){
  const words=fold(q).split(' ').filter(Boolean);
  if(!words.length)return{list:rows.slice(),fixed:null,partial:false,marks:[]};
  let fixed=false;const terms=words.map(w=>{
    let vs=variants(w);
    if(!rows.some(o=>tscore(o,vs)>0)){const c=correct(w);if(c&&c!==w){fixed=true;w=c;vs=variants(c)}}
    return{w,vs};
  });
  const phrase=' '+terms.map(t=>t.w).join(' ');
  let list=[];
  for(const o of rows){let sum=0,n=0,title=true;
    for(const t of terms){const s=tscore(o,t.vs);if(s>0){n++;sum+=s;if(s<5)title=false}else title=false}
    if(!n)continue;
    o._n=n;o._score=sum+(title?5:0)+(terms.length>1&&o._t.includes(phrase)?8:0);o._title=title;list.push(o)}
  const all=list.filter(o=>o._n===terms.length),partial=!all.length&&list.length>0;
  list=partial?list:all;
  list.sort((a,b)=>b._n-a._n||b._score-a._score||(a.u??1e9)-(b.u??1e9)||a.p-b.p);
  return{list,fixed:fixed?terms.map(t=>display.get(t.w)||t.w).join(' '):null,partial,marks:terms.flatMap(t=>t.vs.map(x=>x.v))};
}

// Suggestions for the last word typed, most common product words first.
function suggest(q,extra=[]){
  const parts=q.toLowerCase().split(/\s+/),last=fold(parts.pop()||''),head=parts.join(' ');
  if(last.length<2)return[];
  const out=[];const seen=new Set();
  for(const e of extra){const f=fold(e);if(f.startsWith(fold(q))&&f!==fold(q)&&!seen.has(f)){seen.add(f);out.push(e)}}
  // an English word like 'butter' gets no product-word completions ('butterfly'); saved searches above still show
  if(!english(last))[...vocab].filter(([v])=>v.startsWith(last)&&v!==last).sort((a,b)=>b[1]-a[1]).slice(0,12).forEach(([v])=>{const s=(head?head+' ':'')+(display.get(v)||v);if(!seen.has(fold(s))){seen.add(fold(s));out.push(s)}});
  return out.slice(0,8);
}

// Wrap words of a title that matched in <mark>; input is raw text, output is escaped HTML.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
function highlight(text,marks){
  const ms=marks.filter(m=>m.length>=2);
  return String(text).split(/([^A-Za-zÆØÅæøåÉéÜü0-9]+)/).map(p=>{const f=fold(p);return f&&ms.some(m=>f===m||(m.length>=4&&f.includes(m)))?'<mark>'+esc(p)+'</mark>':esc(p)}).join('');
}

const api={fold,index,run,suggest,highlight,correct,ALIAS};
if(typeof module!=='undefined')module.exports=api;else window.Search=api;
})();
