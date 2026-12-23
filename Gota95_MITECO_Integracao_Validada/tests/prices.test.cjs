const test=require('node:test');
const assert=require('node:assert/strict');
const {handler}=require('../netlify/functions/prices.js');
const es=(id,brand,p='1,250')=>({IDEESS:String(id),IDMunicipio:'5321',IDProvincia:'36',Municipio:'Tomiño','Rótulo':brand,'Tipo Venta':'P',PrecioProducto:p});
const fixture=()=>({Fecha:'23/12/2026 11:30:25',ResultadoConsulta:'OK',ListaEESSPrecio:[es(8496,'CARBUGAL TOMIÑO'),es(8497,'CARBUGAL TOMIÑO'),es(786,'CEPSA','1,450'),es(787,'MOEVE','1,450')]});
const pt={resultado:[
 {Nome:'Petroprix Matosinhos 2',Marca:'Petroprix',Localidade:'Santa Cruz do Bispo',Preco:'1,700',DataAtualizacao:'2026-12-22 00:00'},
 {Nome:'BP Custóias',Marca:'BP',Localidade:'Custóias',Preco:'1,800'},
 {Nome:'Gasolar Lanhelas',Marca:'Gasolar',Localidade:'Lanhelas',Preco:'1,900'},
 {Nome:'PRIO Barroselas',Marca:'PRIO',Localidade:'Barroselas',Preco:'1,750'}
]};
const request=async(country,mock)=>{
 const saved=global.fetch;global.fetch=mock;
 try{return JSON.parse((await handler({queryStringParameters:country?{country}:{}})).body)}
 finally{global.fetch=saved}
};
const response=body=>new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
test('consulta reduzida e IDs oficiais; preço E5, data de snapshot e aliases',async()=>{
 const x=await request('es',async url=>{assert.match(url,/energia\.serviciosmin\.gob\.es/);assert.match(url,/FiltroMunicipioProducto\/5321\/1$/);return response(fixture())});
 assert.equal(x.stations.carbugal.price,1.25);assert.equal(x.stations.cepsa.price,1.45);
 assert.equal(x.stations.cepsa.updated,'2026-12-23T10:30:25.000Z');
 assert.equal(x.stations.cepsa.dateKind,'snapshot');assert.equal(x.diagnostics[0].rows,4);
});
test('par divergente não atualiza; outro par independente',async()=>{
 const b=fixture();b.ListaEESSPrecio[1].PrecioProducto='1,300';
 const x=await request('es',async()=>response(b));
 assert.equal(x.stations.carbugal,undefined);assert.equal(x.stations.cepsa.price,1.45);
 assert.match(x.notes.join(' '),/preços diferentes/);
});
test('ID ausente, duplicado, errado município ou marca não confirmado',async()=>{
 for(const change of [
  b=>b.ListaEESSPrecio.pop(),
  b=>b.ListaEESSPrecio.push({...b.ListaEESSPrecio[3]}),
  b=>b.ListaEESSPrecio[3].IDMunicipio='42',
  b=>b.ListaEESSPrecio[3]['Rótulo']='OUTRA'
 ]){const b=fixture();change(b);const x=await request('es',async()=>response(b));assert.equal(x.stations.cepsa,undefined);assert.ok(x.stations.carbugal)}
});
test('não usa E10, premium nem preço inválido',async()=>{
 for(const p of [null,'','-1,450','1,450€','abc']){const b=fixture();b.ListaEESSPrecio[3].PrecioProducto=p;b.ListaEESSPrecio[3]['Precio Gasolina 95 E10']='1,350';
 const x=await request('es',async()=>response(b));assert.equal(x.stations.cepsa,undefined)}
});
test('falha no primeiro domínio e resposta válida no alternativo',async()=>{
 let n=0;const x=await request('es',async()=>++n===1?new Response('',{status:503}):response(fixture()));
 assert.equal(n,2);assert.equal(x.diagnostics[0].error,'HTTP 503');assert.ok(x.stations.carbugal);
});
test('timeout simulado e HTTP 503 em Espanha não afetam DGEG',async()=>{
 const x=await request(null,async url=>{
  if(url.includes('dgeg.gov.pt'))return response(pt);
  if(url.includes('energia.serviciosmin'))throw Object.assign(new Error('timeout'),{name:'AbortError'});
  return new Response('',{status:503});
 });
 assert.equal(Object.keys(x.stations).length,4);assert.match(x.notes.join(' '),/tempo limite.*HTTP 503/);
});
test('resposta sem postos, não JSON ou resultado inválido nunca atualiza',async()=>{
 for(const b of [{ResultadoConsulta:'OK',ListaEESSPrecio:[]},{ResultadoConsulta:'ERROR',ListaEESSPrecio:fixture().ListaEESSPrecio}]){
  const x=await request('es',async()=>response(b));assert.equal(Object.keys(x.stations).length,0);assert.equal(x.diagnostics.length,2);
 }
 const x=await request('es',async()=>new Response('<html>erro</html>'));assert.equal(Object.keys(x.stations).length,0);
});
test('data ausente não inventa data; hora de verão de Madrid',async()=>{
 const b=fixture();delete b.Fecha;let x=await request('es',async()=>response(b));assert.equal(x.stations.cepsa.updated,null);
 b.Fecha='15/07/2026 12:00:00';x=await request('es',async()=>response(b));assert.equal(x.stations.cepsa.updated,'2026-07-15T10:00:00.000Z');
});
test('DGEG isolada e país inválido',async()=>{
 const x=await request('pt',async url=>{assert.match(url,/dgeg\.gov\.pt/);return response(pt)});
 assert.equal(Object.keys(x.stations).length,4);
 assert.equal((await handler({queryStringParameters:{country:'xyz'}})).statusCode,400);
});
