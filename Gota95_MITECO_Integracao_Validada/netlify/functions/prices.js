'use strict';
// Official-source, fail-closed petrol prices: only unique station matches are published.
const PT='https://precoscombustiveis.dgeg.gov.pt/api/PrecoComb';
// Official Tomiño municipality (5321), product 1 = Gasolina 95 E5.
const ES_HOSTS=['https://energia.serviciosmin.gob.es/ServiciosRestCarburantes/PreciosCarburantes','https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes'];
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
const field=(r,...keys)=>{for(const key of keys){const actual=Object.keys(r||{}).find(k=>norm(k)===norm(key));if(actual!==undefined)return r[actual]}return null};
const price=v=>{if(v===null||v===undefined||v==='')return null;const n=Number(String(v).replace(/\s/g,'').replace(',','.').replace(/[^0-9.]/g,''));return Number.isFinite(n)&&n>=0.5&&n<=5?Math.round(n*1000)/1000:null};
const stamp=v=>{if(!v)return null;const str=String(v).trim();if(/^\d{2}\/\d{2}\/\d{4}/.test(str)){const [d,m,y]=str.slice(0,10).split('/');return `${y}-${m}-${d}${str.length>10?'T'+str.slice(11):''}`}return str};
async function getJson(url,timeoutMs=8500){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeoutMs);try{const r=await fetch(url,{headers:{Accept:'application/json'},signal:controller.signal});if(!r.ok)throw Error(`HTTP ${r.status}`);return await r.json()}catch(e){if(controller.signal.aborted||e.name==='AbortError'||e.name==='TimeoutError')throw Error('tempo limite excedido na consulta à fonte oficial');throw Error(e.cause?.code?e.message+' ('+e.cause.code+')':e.message)}finally{clearTimeout(timer)}}
function listFrom(body){if(Array.isArray(body))return body;for(const key of ['resultado','Resultado','ListaEESSPrecio','results','data']){const v=body?.[key];if(Array.isArray(v))return v;if(v&&typeof v==='object'){for(const nested of Object.values(v))if(Array.isArray(nested))return nested}}return []}
function verified(row,source,priceKeys,timeKeys){const p=price(field(row,...priceKeys));if(p===null)return null;return {status:'verified',price:p,updated:stamp(field(row,...timeKeys)),checkedAt:new Date().toISOString(),source};}
function pickUnique(rows,matcher){const matches=rows.filter(matcher);return matches.length===1?matches[0]:null}
async function portugal(out,notes){
 const query=new URLSearchParams({idsTiposComb:'3201',idMarca:'',idTipoPosto:'',idDistrito:'',idsMunicipios:'',qtdPorPagina:'5000',pagina:'1'});
 const body=await getJson(`${PT}/PesquisarPostos?${query}`);const rows=listFrom(body);if(!rows.length)throw Error('Resposta sem postos');
 const specs=[
  {id:'petroprix',brand:/PETROPRIX/,town:/MATOSINHOS|SANTA CRUZ|STA CRUZ|BISPO/,name:/MATOSINHOS 2|MATOSINHOS II|STA CRUZ BISPO|SANTA CRUZ BISPO/},
  {id:'bp',brand:/\bBP\b/,town:/CUSTOIAS|MATOSINHOS/,name:/CUSTOIAS/},
  {id:'gasolar',brand:/GASOLAR/,town:/LANHELAS|CAMINHA/,name:/LANHELAS|CAMINHA/},
  {id:'prio',brand:/\bPRIO\b/,town:/BARROSELAS|VIANA DO CASTELO/,name:/BARROSELAS/}
 ];
 for(const s of specs){const matches=rows.filter(r=>{const name=norm(field(r,'Nome','NomePosto','Nome do Posto','Designacao','Descritivo')||'');const brand=norm(field(r,'Marca','NomeMarca')||'');const place=norm([field(r,'Localidade'),field(r,'Municipio'),field(r,'Morada'),name].join(' '));return s.brand.test(name+' '+brand)&&s.town.test(place)&&s.name.test(name+' '+place)});
  if(matches.length!==1){notes.push(`DGEG: ${s.id} — ${matches.length} correspondências; preço não alterado.`);continue}
  const row=matches[0];const x=verified(row,'DGEG — Preços dos Combustíveis Online',['Preco','Preço'],['DataAtualizacao','Data Atualizacao']);if(x)out[s.id]=x;else notes.push(`DGEG: ${s.id} sem preço válido para gasolina simples 95.`)
 }
}
// IDs verified against the ministry's live municipality/product response.
const ES_SPECS=[
 {id:'carbugal',ids:['8496','8497'],brand:/^CARBUGAL(?: TOMINO)?$/},
 {id:'cepsa',ids:['786','787'],brand:/^(?:CEPSA|MOEVE)(?: TOMINO)?$/}
];
const ES_PATH='EstacionesTerrestres/FiltroMunicipioProducto/5321/1';
// The ministry timestamp is the snapshot, not an individual price-change date.
// Its displayed clock is Spanish mainland time (Europe/Madrid).
function snapshotStamp(v){
 const m=/^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(String(v||'').trim());
 if(!m)return null;
 const [,d,mo,y,h,mi,se]=m;
 const wall=Date.UTC(+y,+mo-1,+d,+h,+mi,+se);
 if(!Number.isFinite(wall))return null;
 const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 for(const offset of [1,2]){
  const t=new Date(wall-offset*3600000);
  const a=Object.fromEntries(fmt.formatToParts(t).map(x=>[x.type,x.value]));
  if(a.year===y&&a.month===mo&&a.day===d&&a.hour===h&&a.minute===mi&&a.second===se)return t.toISOString();
 }
 return null;
}
function spanishMatches(body,out,notes,host){
 if(norm(body?.ResultadoConsulta)!=='OK')throw Error('ResultadoConsulta inválido');
 const rows=body.ListaEESSPrecio;
 if(!Array.isArray(rows)||!rows.length)throw Error('Resposta espanhola sem postos');
 const snapshotAt=snapshotStamp(body.Fecha);
 for(const s of ES_SPECS){
  const matches=s.ids.map(id=>rows.filter(r=>String(field(r,'IDEESS')).trim()===id));
  if(matches.some(m=>m.length!==1)){notes.push(`Espanha: ${s.id} — identificação incompleta ou duplicada (IDs ${s.ids.join(', ')}).`);continue}
  const group=matches.map(m=>m[0]);
  if(group.some(r=>norm(field(r,'Municipio'))!=='TOMINO'||String(field(r,'IDMunicipio'))!=='5321'||String(field(r,'IDProvincia'))!=='36'||!s.brand.test(norm(field(r,'Rótulo')))||norm(field(r,'Tipo Venta'))!=='P')){
   notes.push(`Espanha: ${s.id} — identidade ou tipo de venda não confirmado.`);continue
  }
  // This is a product-specific endpoint. Never fall back to E10 or Premium.
  const vals=group.map(r=>{const v=String(field(r,'PrecioProducto')??'').trim();return /^\d+(?:[,.]\d{1,3})?$/.test(v)?price(v):null});
  if(vals.some(v=>v===null)){notes.push(`Espanha: ${s.id} — gasolina 95 E5 sem preço válido.`);continue}
  if(vals[0]!==vals[1]){notes.push(`Espanha: ${s.id} — preços diferentes entre os IDs ${s.ids.join(' e ')}; mantém-se o último preço até escolher um posto.`);continue}
  out[s.id]={status:'verified',price:vals[0],updated:snapshotAt,dateKind:'snapshot',checkedAt:new Date().toISOString(),source:`MITECO — Gasolina 95 E5 · IDs ${s.ids.join(' / ')}`,ids:s.ids,host};
 }
}
async function spain(out,notes,diagnostics){
 for(const [i,host] of ES_HOSTS.entries()){
  const begin=Date.now(),hostname=new URL(host).hostname;
  try{
   const body=await getJson(`${host}/${ES_PATH}`,i===0?8000:5000);
   const localNotes=[];
   spanishMatches(body,out,localNotes,hostname);
   diagnostics.push({host:hostname,elapsedMs:Date.now()-begin,status:'ok',rows:body.ListaEESSPrecio.length});
   notes.push(...localNotes);return;
  }catch(e){
   diagnostics.push({host:hostname,elapsedMs:Date.now()-begin,status:'error',error:e.message});
  }
 }
 throw Error(diagnostics.map(d=>`${d.host}: ${d.error} (${d.elapsedMs} ms)`).join(' | '));
}
exports.handler=async(event={})=>{
 const stations={},notes=[],diagnostics=[];
 const country=event.queryStringParameters?.country;
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};
 if(country&&!['pt','es'].includes(country))return {statusCode:400,headers,body:JSON.stringify({error:'País inválido'})};
 const jobs=[];
 if(!country||country==='pt')jobs.push(portugal(stations,notes).catch(e=>notes.push(`DGEG indisponível: ${e.message}`)));
 if(!country||country==='es')jobs.push(spain(stations,notes,diagnostics).catch(e=>notes.push(`MITECO indisponível: ${e.message}`)));
 await Promise.all(jobs);
 return {statusCode:200,headers,body:JSON.stringify({stations,notes,diagnostics,checkedAt:new Date().toISOString()})};
};
