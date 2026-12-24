'use strict';
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
/* ---------- datas ---------- */
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const hoje=()=>iso(new Date()),br=s=>s?String(s).split('-').reverse().join('/'):'';
const meses=(a,b=hoje())=>{const[x,y,z]=a.split('-').map(Number),[p,q,r]=b.split('-').map(Number);return (p-x)*12+q-y-(r<z?1:0)};
const haMeses=m=>{const d=new Date();return iso(new Date(d.getFullYear(),d.getMonth()-m,Math.min(d.getDate(),28)))};
const idade=a=>{const m=Math.max(0,meses(a.nasc));return (a.aprox?'cerca de ':'')+(m<24?m+(m===1?' mês':' meses'):Math.floor(m/12)+' anos')};
const nf=(n,c=0)=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:c}),rs=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
/* ---------- categorias: mesmas faixas da ficha sanitária ---------- */
const FX=[['De 0 a 12 meses',0,12],['De 13 a 24 meses',13,24],['De 25 a 36 meses',25,36],['Acima de 36 meses',37,1e4]];
const CATS=[['bezerro','Bezerros','Bezerro','M'],['garrote','Garrotes','Garrote','M'],['boi','Bois','Boi','M'],['touro','Touros','Touro','M'],['bezerra','Bezerras','Bezerra','F'],['novilha','Novilhas','Novilha','F'],['vaca','Vacas sem ficha','Vaca','F'],['matriz','Matrizes','Matriz','F']];
const faixa=a=>{const m=meses(a.nasc);return m<=12?0:m<=24?1:m<=36?2:3};
const cat=a=>a.tipo||(a.sexo==='M'?['bezerro','garrote','boi','boi']:['bezerra','novilha','vaca','vaca'])[faixa(a)];
const nomeCat=(k,n=1)=>k==='vaca'?(n===1?'Vaca':'Vacas'):CATS.find(c=>c[0]===k)[n===1?2:1];
const TIPOS={inicio:'Contagem inicial',ajuste:'Acerto de contagem',nascimento:'Nascimento',venda:'Venda',morte:'Morte',compra:'Compra',despesa:'Despesa',ficha:'Ganhou ficha',vacina:'Vacina'};
/* ---------- armazenamento no aparelho ---------- */
let bd,E=null,F={};
const pede=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const abre=()=>new Promise((ok,no)=>{const r=indexedDB.open('rebanho',1);r.onupgradeneeded=()=>{r.result.createObjectStore('kv');r.result.createObjectStore('fotos')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function le(){const t=bd.transaction(['kv','fotos']),a=pede(t.objectStore('kv').get('estado')),k=pede(t.objectStore('fotos').getAllKeys()),v=pede(t.objectStore('fotos').getAll());const[e,ks,vs]=await Promise.all([a,k,v]);E=e||{v:1,rev:0,sitio:'',animais:[],eventos:[]};F=Object.fromEntries(ks.map((x,i)=>[x,vs[i]]))}
// Grava tudo em uma transação. Se outra janela salvou antes, recusa em vez de sobrescrever.
function grava(novo,fotos,troca){return new Promise((ok,no)=>{const t=bd.transaction(['kv','fotos'],'readwrite'),kv=t.objectStore('kv'),fs=t.objectStore('fotos');let velho=false;
  kv.get('estado').onsuccess=e=>{if((e.target.result?.rev||0)!==E.rev){velho=true;t.abort();return}novo.rev=E.rev+1;kv.put(novo,'estado');if(troca)fs.clear();for(const k in fotos||{})fotos[k]?fs.put(fotos[k],k):fs.delete(k)};
  t.oncomplete=ok;t.onabort=()=>no(velho?{msg:'Os dados mudaram em outra janela. Tente de novo.',velho}:{msg:'Não foi possível salvar. O aparelho pode estar sem espaço.'})})}
async function muda(fn,fotos){const n=structuredClone(E);const r=fn(n);try{await grava(n,fotos)}catch(e){if(e.velho){await le();desenha()}throw e}E=n;for(const k in fotos||{})fotos[k]?F[k]=fotos[k]:delete F[k];desenha();return r}
/* ---------- regras ---------- */
const vivos=(e=E)=>e.animais.filter(a=>a.st==='ativo'),acha=(id,e=E)=>e.animais.find(a=>a.id===id);
const falha=m=>{throw{msg:m}};
// Aplica um evento guardando como cada animal estava, para poder desfazer.
function evento(e,ev,novos,mudancas){ev.id=uid();ev.antes=[];
  for(const a of novos||[]){a.ult=ev.id;a.st='ativo';ev.antes.push([a.id,null]);e.animais.push(a)}
  for(const[id,m]of mudancas||[]){const a=acha(id,e);ev.antes.push([id,{...a}]);Object.assign(a,m,{ult:ev.id})}
  e.eventos.push(ev);return ev}
function desfaz(e,id){const i=e.eventos.findIndex(x=>x.id===id),ev=e.eventos[i];if(!ev)return;
  if(ev.antes.some(([a])=>acha(a,e)?.ult!==id))falha('Há registros mais novos com estes animais. Desfaça primeiro os mais recentes.');
  const saem=new Set(ev.antes.filter(x=>!x[1]).map(x=>x[0]));
  if(e.animais.some(a=>a.mae&&saem.has(a.mae)&&!saem.has(a.id)))falha('Este animal tem crias registradas. Desfaça primeiro os nascimentos.');
  if(ev.antes.some(([a,v])=>v&&!v.tipo&&acha(a,e).tipo&&e.animais.some(x=>x.mae===a&&!ev.antes.some(y=>y[0]===x.id))))falha('Esta matriz tem crias registradas. Desfaça primeiro as crias dela.');
  for(const[a,v]of ev.antes)if(v)e.animais[e.animais.findIndex(x=>x.id===a)]=v;
  e.animais=e.animais.filter(a=>!saem.has(a.id));e.eventos.splice(i,1)}
const novo=(sexo,nasc,aprox)=>({id:uid(),sexo,nasc,aprox:!!aprox});
const espalha=(f,n)=>Array.from({length:n},(_,i)=>f===3?haMeses(60):haMeses(FX[f][1]+Math.floor((i+.5)*(f?12:13)/n)));
// Animal sem ficha, sem nome e sem mãe conhecida: só entra na contagem.
const anonimo=a=>!a.tipo&&!a.nome&&!a.mae,nomeMae=a=>a.mae&&acha(a.mae)?.nome;
const rotulo=a=>a.nome||(nomeMae(a)?'Cria da '+nomeMae(a):nomeCat(cat(a)));
const velhos=(a,b)=>a.nasc<b.nasc?-1:1;
// Tira n animais de uma categoria: primeiro os sem identificação, depois os de mãe conhecida, sempre dos mais velhos.
function tira(k,n,fora,incertos){const l=vivos().filter(a=>!a.tipo&&cat(a)===k&&!fora.has(a.id)),t=[...l.filter(anonimo).sort(velhos),...l.filter(a=>!anonimo(a)).sort(velhos)].slice(0,n);if(t.length<n)falha(`Só há ${l.length} em ${nomeCat(k,2).toLowerCase()} além dos marcados.`);t.filter(a=>!anonimo(a)).forEach(a=>incertos.add(a.id));return t}
const conta=l=>{const m={};for(const a of l){const k=cat(a);m[k]=(m[k]||0)+1}return m};
const lista=m=>CATS.filter(c=>m[c[0]]).map(c=>m[c[0]]+' '+nomeCat(c[0],m[c[0]]).toLowerCase()).join(', ');
const quadro=()=>{const q=FX.map(()=>({M:0,F:0,fM:0,fF:0}));for(const a of vivos()){const x=q[faixa(a)];x[a.sexo]++;if(a.tipo)x['f'+a.sexo]++}return q};
const partos=a=>E.animais.filter(x=>x.mae===a.id&&x.st!=='ajuste').sort((x,y)=>x.nasc<y.nasc?1:-1);
const ultParto=a=>[a.ultParto,partos(a)[0]?.nasc].filter(Boolean).sort().pop();
const ordNome=(a,b)=>String(a.nome).localeCompare(String(b.nome),'pt-BR',{numeric:true});
const nomeLivre=(n,id)=>{if(E.animais.some(a=>a.id!==id&&a.st==='ativo'&&a.nome&&a.nome.toLowerCase()===n.toLowerCase()))falha('Já existe um animal chamado '+n+'.')};
const sugere=ano=>{for(let i=1;;i++)if(!E.animais.some(a=>a.nome===ano+'-'+i))return ano+'-'+i};
const bruc=()=>vivos().filter(a=>a.sexo==='F'&&!a.bruc&&meses(a.nasc)>=3&&meses(a.nasc)<=8).sort((a,b)=>a.nasc<b.nasc?-1:1);
/* ---------- telas ---------- */
const foto=(a,c='')=>F[a.id]?`<img class="foto ${c}" src="${esc(F[a.id])}" alt="Foto de ${esc(a.nome)}">`:c?'':`<span class="foto" aria-hidden="true">${esc(String(a.nome).slice(0,1).toUpperCase())}</span>`;
const cab=n=>nf(n)+(n===1?' cabeça':' cabeças');
function vInicio(){
  if(!E.eventos.length)return `<div class="vazio"><h2 style="margin:0">Comece pela contagem do rebanho</h2><p>Digite a quantidade por idade e sexo, igual ao quadro “Rebanhos existentes” da ficha sanitária. Depois você dá nome às matrizes.</p><div class="row"><button class="go" data-a="contagem">Informar a contagem</button><button data-a="restaurar">Abrir uma cópia</button></div></div>`;
  const c=conta(vivos()),q=quadro(),ano=hoje().slice(0,4),ev=t=>E.eventos.filter(e=>e.tipo===t&&e.data.startsWith(ano)).reduce((n,e)=>n+e.qtd,0),b=bruc();
  return `<div class="acoes"><button class="go" data-a="nascimento">Nascimento</button><button data-a="venda">Venda</button><button data-a="morte">Morte</button><button data-a="compra">Compra</button><button data-a="vacina">Vacina</button><button data-a="despesa">Despesa</button></div>
  ${b.length?`<div class="vazio"><h3>${b.length===1?'1 bezerra':b.length+' bezerras'} de 3 a 8 meses sem vacina de brucelose no app</h3><p style="margin-bottom:0">É a idade da vacinação obrigatória das fêmeas. Se já vacinou, registre em Vacina.${b.some(a=>a.aprox)?' As idades aqui são estimadas.':''}</p></div>`:''}
  <h2>Hoje no pasto</h2><div class="cats">${CATS.map(k=>`<div class="${c[k[0]]?'':'z'}"><span class="n">${c[k[0]]||0}</span>${k[1]}</div>`).join('')}</div>
  <h2>Em ${ano}</h2><div class="cats">${[['nascimento','Nascimentos'],['venda','Vendidos'],['morte','Mortes'],['compra','Comprados']].map(([t,n])=>`<div><span class="n">${ev(t)}</span>${n}</div>`).join('')}</div>
  <div class="row"><h2 class="grow">Quadro por idade</h2><button data-a="contagem">Acertar contagem</button></div>
  <table><thead><tr><th>Faixa da ficha sanitária</th><th>Machos</th><th>Fêmeas</th></tr></thead><tbody>${FX.map((f,i)=>`<tr><td>${f[0]}</td><td>${q[i].M}</td><td>${q[i].F}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total: ${vivos().length}</td><td>${q.reduce((s,x)=>s+x.M,0)}</td><td>${q.reduce((s,x)=>s+x.F,0)}</td></tr></tfoot></table>
  <small>Este quadro é seu controle. As declarações oficiais continuam sendo feitas no órgão de defesa agropecuária.</small>`}
let busca='';
function vMatrizes(){const l=vivos().filter(a=>a.tipo).sort(ordNome),sem=conta(vivos()).vaca||0;
  return `<div class="row"><h2 class="grow" style="margin-top:0">Matrizes e touros</h2><button class="go" data-a="ficha">Nova ficha</button></div>${sem?`<p>${sem===1?'1 vaca ainda está':sem+' vacas ainda estão'} sem ficha. Elas já entram na contagem.</p>`:''}
  ${l.length?`<input id="busca" type="search" placeholder="Buscar pelo nome" aria-label="Buscar" value="${esc(busca)}">`:''}<ul id="lm" style="margin-top:12px">${itens(l)}</ul>`}
const itens=l=>l.filter(a=>a.nome.toLowerCase().includes(busca.trim().toLowerCase())).map(a=>{const p=a.tipo==='matriz'&&ultParto(a),n=partos(a).length+(a.criasAntes||0),m=p?meses(p):0;
  return `<li><button class="vaca" data-v="${esc(a.id)}">${foto(a)}<span class="grow"><b>${esc(a.nome)}</b><small>${a.tipo==='touro'?'Touro, ':''}${idade(a)}${a.tipo==='matriz'?`, ${n===1?'1 cria':n+' crias'}`:''}</small></span>${a.tipo==='matriz'?`<small class="${m>=18?'bad':''}">${p?(m<1?'Pariu este mês':`Pariu há ${m} ${m===1?'mês':'meses'}`):'Sem parto anotado'}</small>`:''}</button></li>`}).join('')||(l.length?'<li>Nenhum nome com essa busca.</li>':'<li>Nenhuma ficha ainda. Toque em Nova ficha para dar nome à primeira matriz.</li>');
const descreve=e=>[e.resumo,e.tipo==='nascimento'&&(e.mae&&acha(e.mae)?'mãe '+acha(e.mae).nome:'mãe não identificada'),e.peso&&`${nf(e.peso,1)} kg no total, média ${nf(e.peso/e.qtd,1)} kg`,e.pesos?.length>1&&'pesos: '+e.pesos.map(p=>nf(p,1)).join(' / '),e.valor&&(e.qtd?`${rs(e.valor)}, ${rs(e.valor/e.qtd)} por cabeça`:rs(e.valor)),e.quem,e.guia&&'guia '+e.guia,e.causa&&'causa: '+e.causa,e.lote&&'partida '+e.lote,e.obs].filter(Boolean);
let filtro='';
function vHist(){const l=E.eventos.map((e,i)=>[e,i]).filter(([e])=>!filtro||e.tipo===filtro).sort((a,b)=>a[0].data===b[0].data?b[1]-a[1]:a[0].data<b[0].data?1:-1).map(x=>x[0]);
  return `<div class="row"><h2 class="grow" style="margin-top:0">Histórico</h2><select id="filtro" aria-label="Tipo" style="width:210px"><option value="">Todos os registros</option>${Object.entries(TIPOS).map(([k,v])=>`<option value="${k}" ${k===filtro?'selected':''}>${v}</option>`).join('')}</select></div><ul>${l.map(e=>`<li><div class="grow"><b>${TIPOS[e.tipo]}</b> ${br(e.data)}<small>${descreve(e).map(esc).join('<br>')}</small></div><button class="txt" data-e="${esc(e.id)}">Corrigir</button></li>`).join('')||'<li>Nenhum registro aqui.</li>'}</ul>`}
function vCopia(){return `<h2>Cópia de segurança</h2><p>Os dados ficam somente neste aparelho. Se ele quebrar ou o app for apagado, só a cópia recupera tudo.</p><p><b>${E.copia?'Última cópia: '+br(E.copia):'Nenhuma cópia feita ainda.'}</b></p><div class="row"><button class="go" data-a="copiar">Salvar cópia agora</button><button data-a="restaurar">Abrir uma cópia</button></div>
  <h2>Usar no computador</h2><p>Salve a cópia aqui, mande o arquivo para o computador e abra lá com “Abrir uma cópia”. Registre sempre no aparelho principal: abrir uma cópia substitui o que está no outro.</p>
  <h2>Nome do sítio</h2><button data-a="sitio">${E.sitio?'Mudar o nome':'Dar um nome'}</button>`}
/* ---------- pasto virtual ---------- */
const PELO={matriz:['#fbf6ee','#d8c9b8'],vaca:['#d9d2c9','#b3a898'],novilha:['#e3b27c','#bd8a54'],bezerra:['#f2d3a6','#d0ab78'],touro:['#4b4a4f','#2f2e33'],boi:['#6e4a35','#4b3021'],garrote:['#a8623a','#7f4526'],bezerro:['#c98a5e','#a0663e']};
const TAM={matriz:80,vaca:80,novilha:64,bezerra:46,touro:92,boi:84,garrote:66,bezerro:46};
let so='',procura='';
const sorte=(id,k)=>{let h=2166136261^k;for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>13;h=Math.imul(h,1540483477);return((h^h>>>15)>>>0)/4294967296};
function vPasto(){const c=conta(vivos());if(!vivos().length)return '<div class="vazio"><h2 style="margin:0">O pasto está vazio</h2><p>Informe a contagem na aba Início e o gado aparece aqui.</p></div>';
  return `<div class="row"><h2 class="grow" style="margin:0">Pasto</h2><input id="procura" type="search" placeholder="Achar pelo nome" aria-label="Achar pelo nome" style="width:210px" value="${esc(procura)}"></div><p style="margin:6px 0 12px">Toque em um animal para ver a ficha. Bezerros de mãe conhecida ficam ao lado dela.</p><div class="chips">${CATS.filter(k=>c[k[0]]).map(k=>`<button data-so="${k[0]}" aria-pressed="${so===k[0]}"><i style="background:${PELO[k[0]][0]}"></i>${nomeCat(k[0],2)} ${c[k[0]]}</button>`).join('')}</div><div id="pasto"></div>`}
function resumoAnimal(a){const p=a.tipo==='matriz'?partos(a).length+(a.criasAntes||0):0;return[nomeCat(cat(a))+', '+idade(a),a.tipo==='matriz'&&(p===1?'1 cria':p+' crias'),a.nome&&nomeMae(a)&&'Cria da '+nomeMae(a),anonimo(a)&&'Sem identificação'].filter(Boolean).join('. ')}
function pasto(){const el=$('pasto');if(!el)return;const w=el.clientWidth,v=vivos(),ids=new Set(v.map(a=>a.id)),junto={},soltos=[];
  for(const a of v)if(!a.tipo&&faixa(a)===0&&ids.has(a.mae))(junto[a.mae]??=[]).push(a);else soltos.push(a);
  const cols=Math.max(3,Math.floor((w-16)/104)),cw=(w-16)/cols,ch=92,lin=Math.ceil(soltos.length*1.12/cols),ceu=130,alt=ceu+lin*ch+90;
  const vagas=Array.from({length:lin*cols},(_,i)=>i).sort((a,b)=>sorte('v'+a,7)-sorte('v'+b,7)),pos=soltos.slice().sort((a,b)=>sorte(a.id,1)-sorte(b.id,1)).map((a,i)=>{const n=vagas[i];return[a,8+(n%cols+.5)*cw+(sorte(a.id,2)-.5)*cw*.22,ceu+30+Math.floor(n/cols)*ch+44+(sorte(a.id,3)-.5)*20]});
  for(const m in junto){const o=pos.find(x=>x[0].id===m);junto[m].forEach((a,i)=>pos.push([a,Math.min(w-26,Math.max(26,o[1]+(i%2?-34:34))),o[2]+13+i*3]))}
  const q=procura.trim().toLowerCase(),fora=a=>(so&&cat(a)!==so)||(q&&!rotulo(a).toLowerCase().includes(q));
  const tufos=Array.from({length:Math.round(w*alt/9000)},(_,i)=>{const x=sorte('t'+i,4)*w,y=ceu+14+sorte('t'+i,5)*(alt-ceu-24);return `M${x|0} ${y|0}l-4-8m4 8v-10m0 10l4-8`}).join('');
  const arv=(x,y,k)=>`<g transform="translate(${x} ${y}) scale(${k})"><path d="M-3 0h6v-26h-6z" fill="#6b4a2f"/><circle cy="-40" r="22" class="cp"/><circle cx="-15" cy="-30" r="14" class="cp"/><circle cx="16" cy="-31" r="15" class="cp"/><circle cx="-6" cy="-47" r="12" class="cl"/></g>`;
  const cerca=Array.from({length:Math.ceil(w/46)+1},(_,i)=>`<path d="M${i*46} ${ceu-14}v30"/>`).join('');
  el.innerHTML=`<svg width="${w}" height="${alt}" viewBox="0 0 ${w} ${alt}" role="group" aria-label="Pasto com ${cab(v.length)}"><defs>
  <symbol id="boi" viewBox="14 24 250 124"><path d="M70 72q14-16 42-14 8-26 28-22 14 3 14 22 46-4 76 4 22 8 22 36l-2 14-14 6H92q-20-6-22-46zM92 104h16l-2 40H94zM122 108h14l-2 34h-11zM206 106h14v36h-12zM230 98h20l-5 46h-12zM84 66Q60 44 44 56L28 84q-3 12 8 14 16-2 26-10l24 8z" fill="var(--c)"/><path d="M78 92q10 34 34 32l-8-14zM92 118h140l-8 8H104zM250 72q12 24 6 56l-5-1q3-30-6-50zM56 58q22-2 24 18-18 2-24-18z" fill="var(--s)"/><path d="M27 86q-2 11 8 12l4-9z" fill="#3a2119"/><circle cx="43" cy="70" r="3.5" fill="#1c0e0a"/></symbol>
  <symbol id="chifre" viewBox="14 24 250 124"><path d="M44 57q-8-12-4-24 4 12 12 20z" fill="#4a2a20"/></symbol><symbol id="brinco" viewBox="14 24 250 124"><path d="M66 70h17v19q-8 5-17 0z" fill="#ffd31a"/></symbol></defs>
  <rect width="${w}" height="${ceu}" class="ceu"/><circle cx="${w-70}" cy="38" r="20" class="sol"/><path d="M0 92Q${w*.18} 40 ${w*.4} 84T${w*.75} 70T${w} 88V${ceu}H0z" class="m1"/><path d="M0 112Q${w*.3} 78 ${w*.55} 106T${w} 100V${ceu+10}H0z" class="m2"/>
  <rect y="${ceu-4}" width="${w}" height="${alt-ceu+4}" class="grama"/><path d="M0 ${alt-80}Q${w*.3} ${alt-120} ${w*.6} ${alt-70}T${w} ${alt-90}V${alt}H0z" class="g2"/>
  ${arv(w*.12,ceu,1)}${arv(w*.2,ceu-3,.7)}${arv(w*.68,ceu-2,.85)}
  <g class="cerca">${cerca}<path d="M0 ${ceu-8}H${w}M0 ${ceu+4}H${w}"/></g><path d="${tufos}" class="tufo"/>
  <ellipse cx="${w*.78}" cy="${alt-34}" rx="${Math.min(130,w*.2)}" ry="23" class="barro"/><ellipse cx="${w*.78}" cy="${alt-35}" rx="${Math.min(118,w*.18)}" ry="17" class="agua"/><path d="M${w*.72} ${alt-39}h34m8 8h26" class="brilho"/>
  ${pos.sort((a,b)=>a[2]-b[2]).map(([a,x,y])=>{const k=cat(a),t=TAM[k],h=t*.5,vira=sorte(a.id,6)>.5?-1:1,nome=a.tipo?String(a.nome).slice(0,13):'';
    return `<g class="cow${fora(a)?' off':''}" data-v="${esc(a.id)}" data-tip="${esc(rotulo(a)+'\n'+resumoAnimal(a))}" tabindex="${fora(a)?-1:0}" role="button" aria-label="${esc(rotulo(a)+'. '+resumoAnimal(a))}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" style="--c:${PELO[k][0]};--s:${PELO[k][1]}"><rect x="${-t/2}" y="${-h}" width="${t}" height="${h+(nome?18:4)}" fill="transparent"/><ellipse cx="0" cy="-1" rx="${t*.42}" ry="4.5" class="somb"/><g transform="scale(${vira} 1)"><use href="#boi" x="${-t/2}" y="${-h}" width="${t}" height="${h}"/>${['bezerro','bezerra'].includes(k)?'':`<use href="#chifre" x="${-t/2}" y="${-h}" width="${t}" height="${h}"/>`}${a.tipo?`<use href="#brinco" x="${-t/2}" y="${-h}" width="${t}" height="${h}"/>`:''}</g>${nome?`<text y="14">${esc(nome)}</text>`:''}</g>`}).join('')}</svg>`}
/* ---------- gráficos ---------- */
const largura=(v,m)=>m?Math.max(v?1.5:0,v/m*100):0;
const legenda=x=>`<p class="leg">${x.map((n,i)=>`<span><i class="s${i+1}"></i>${n}</span>`).join('')}</p>`;
const tabela=(cab,lin)=>`<details><summary>Ver em tabela</summary><table><thead><tr>${cab.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${lin.map(l=>`<tr>${l.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`;
const curto=n=>Math.abs(n)>=1000?nf(n/1000,1)+' mil':nf(n);
// Colunas por ano. Cada item: [ano, [valores], rótulo de baixo]. Empilhadas ou lado a lado.
function colunas(d,series,pilha,fmt){const m=Math.max(1,...d.map(x=>pilha?x[1].reduce((a,b)=>a+b,0):Math.max(...x[1])));
  return `<div class="cols">${d.map(([ano,v,pe])=>`<div class="col"><div class="${pilha?'pil':'lado'}">${pilha?`<b>${v.some(Boolean)?fmt(v.reduce((a,b)=>a+b,0)):0}</b>`:''}${v.map((n,i)=>n?`${pilha?'':'<span>'+`<b>${fmt(n)}</b>`}<i class="s${i+1}" style="height:${(n/m*150).toFixed(1)}px" data-tip="${esc(`${ano}\n${series[i]}: ${fmt(n)}`)}"></i>${pilha?'':'</span>'}`:'').join('')}</div><div class="eixo">${ano}${pe?`<small>${pe}</small>`:''}</div></div>`).join('')}</div>`}
const linhas=(l,fmt)=>{const m=Math.max(1,...l.map(x=>x.v));return l.map(x=>`<button class="lin" data-v="${esc(x.id)}" data-tip="${esc(x.n+'\n'+fmt(x.v))}"><span>${esc(x.n)}${x.f?'<small class="bad">Atenção</small>':''}</span><span class="tr"><i class="s1" style="width:${largura(x.v,m)}%"></i></span><b>${fmt(x.v)}</b></button>`).join('')};
let todas=false;
function vGraf(){
  if(!E.eventos.length)return '<div class="vazio"><h2 style="margin:0">Ainda não há o que mostrar</h2><p>Informe a contagem na aba Início. Os gráficos crescem com os seus registros.</p></div>';
  const at=+hoje().slice(0,4),nas=E.animais.filter(a=>!a.aprox&&a.st!=='ajuste'),ev=t=>E.eventos.filter(e=>e.tipo===t),ano=e=>+e.data.slice(0,4),anos=l=>{const i=Math.max(at-7,Math.min(at-1,...l));return Array.from({length:at-i+1},(_,k)=>i+k)};
  const sm=(l,a,f)=>l.filter(e=>ano(e)===a).reduce((s,e)=>s+(+f(e)||0),0),V=ev('venda'),G=[...ev('compra'),...ev('despesa')];
  const dn=anos(nas.map(a=>+a.nasc.slice(0,4))).map(y=>{const l=nas.filter(a=>+a.nasc.slice(0,4)===y);return[y,[l.filter(a=>a.sexo==='M').length,l.filter(a=>a.sexo==='F').length]]});
  const dv=anos(V.map(ano)).map(y=>{const c=sm(V,y,e=>e.qtd),cp=sm(V.filter(e=>e.peso),y,e=>e.qtd),p=sm(V,y,e=>e.peso);return[y,[c],cp?nf(p/cp)+' kg cada':'']});
  const dd=anos([...V,...G].map(ano)).map(y=>{const a=sm(V,y,e=>e.valor),b=sm(G,y,e=>e.valor);return[y,[a,b],a||b?(a-b<0?'Prejuízo ':'Lucro ')+curto(Math.abs(a-b)):'']});
  const ms=vivos().filter(a=>a.tipo==='matriz'),cr=ms.map(a=>({id:a.id,n:a.nome,v:partos(a).length+(a.criasAntes||0)})).sort((a,b)=>b.v-a.v||a.n.localeCompare(b.n)),pt=ms.filter(ultParto).map(a=>{const v=Math.max(0,meses(ultParto(a)));return{id:a.id,n:a.nome,v,f:v>=18}}).sort((a,b)=>b.v-a.v),corta=l=>todas?l:l.slice(0,10);
  const semV=V.filter(e=>!e.valor).length,la=dd.at(-1),luc=la[1][0]-la[1][1],c=conta(vivos());
  return `<h2>Lucro por ano</h2><p>Em ${at}: <b>${rs(luc)}</b>. Vendas menos compras e despesas registradas no app.${semV?` ${semV===1?'Uma venda está':semV+' vendas estão'} sem valor.`:''}</p>${dd.some(x=>x[1][0]||x[1][1])?legenda(['Vendas','Gastos'])+colunas(dd,['Vendas','Gastos'],false,n=>'R$ '+curto(n))+tabela(['Ano','Vendas','Gastos','Resultado'],dd.map(x=>[x[0],rs(x[1][0]),rs(x[1][1]),rs(x[1][0]-x[1][1])])):'<div class="vazio">Registre uma venda com valor ou uma despesa para ver este gráfico.</div>'}
  <div class="duo"><section><h2>Nascimentos por ano</h2><p>Conta só animais com data de nascimento certa.</p>${nas.length?legenda(['Machos','Fêmeas'])+colunas(dn,['Machos','Fêmeas'],true,nf)+tabela(['Ano','Machos','Fêmeas'],dn.map(x=>[x[0],...x[1]])):'<div class="vazio">Nenhum nascimento com data certa ainda.</div>'}</section>
  <section><h2>Cabeças vendidas por ano</h2><p>Com o peso médio, quando anotado.</p>${V.length?colunas(dv,['Vendidas'],true,nf)+tabela(['Ano','Cabeças','Peso médio'],dv.map(x=>[x[0],x[1][0],x[2]||'-'])):'<div class="vazio">Nenhuma venda registrada ainda.</div>'}</section>
  <section><h2>Crias por matriz</h2><p>Toque em uma barra para abrir a ficha.</p>${cr.length?linhas(corta(cr),n=>nf(n)):'<div class="vazio">Dê nome às matrizes para ver este gráfico.</div>'}</section>
  <section><h2>Meses desde o último parto</h2><p>Com 18 meses ou mais, vale examinar a vaca.</p>${pt.length?linhas(corta(pt),n=>nf(n)):'<div class="vazio">Nenhum parto anotado ainda.</div>'}</section></div>
  ${ms.length>10?`<button data-todas>${todas?'Mostrar só 10':'Mostrar todas as matrizes'}</button>`:''}
  <h2>Rebanho por categoria</h2>${(m=>CATS.filter(k=>c[k[0]]).map(k=>`<div class="lin"><span>${nomeCat(k[0],2)}</span><span class="tr"><i class="s1" style="width:${largura(c[k[0]],m)}%"></i></span><b>${c[k[0]]}</b></div>`).join(''))(Math.max(1,...Object.values(c)))}`}
const TELAS={inicio:vInicio,pasto:vPasto,matrizes:vMatrizes,graficos:vGraf,historico:vHist,copia:vCopia};
let fixo='';
function desenha(){const h=TELAS[location.hash.slice(1)]?location.hash.slice(1):'inicio';
  document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+h?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  const v=vivos(),m=v.filter(a=>a.sexo==='M').length;$('sitio').textContent=E.sitio||'Meu rebanho';$('total').textContent=nf(v.length);$('resumo').textContent=`${v.length===1?'cabeça':'cabeças'}, ${m} ${m===1?'macho':'machos'} e ${v.length-m} ${v.length-m===1?'fêmea':'fêmeas'}`;
  $('tela').innerHTML=TELAS[h]();$('dica').hidden=true;if(h==='pasto')pasto();
  const ref=E.copia||E.eventos[0]?.criado,velha=ref&&meses(ref)>=1;
  const ios=/iPad|iPhone/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),solto=ios&&!navigator.standalone;
  $('aviso').hidden=!(fixo||solto||velha);$('aviso').textContent=fixo||(solto?'Antes de cadastrar: toque em Compartilhar e em Adicionar à Tela de Início. Depois use sempre pelo ícone.':'Faz mais de um mês sem cópia de segurança. Abra a aba Cópia e salve uma.')}
/* ---------- formulários ---------- */
let tt;const avisa=m=>{$('toast').textContent=m;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,3500)};
let enviar=null,certeza='';
function dlg(titulo,corpo,fn,botao='Salvar',extra=''){$('form').innerHTML=`<h2 id="tit" tabindex="-1" autofocus style="margin:0">${titulo}</h2>${corpo}<p class="erro" role="alert"></p><div class="row">${fn?`<button class="go" type="submit">${botao}</button>`:''}${extra}<button type="button" class="txt" data-a="fecha">${fn?'Cancelar':'Fechar'}</button></div>`;enviar=fn;certeza='';if(!$('dlg').open)$('dlg').showModal();$('tit').focus();$('dlg').scrollTop=0}
const val=i=>$(i)?.value.trim()||'',erro=m=>$('form').querySelector('.erro').textContent=m;
const num=i=>{const s=val(i);if(!s)return 0;const n=+(s.includes(',')?s.replace(/\./g,'').replace(',','.'):/^\d{1,3}(\.\d{3})+$/.test(s)?s.replace(/\./g,''):s);if(!(n>=0)||!isFinite(n))falha('Confira os números digitados.');return n};
const int=i=>{const n=num(i);if(!Number.isInteger(n)||n>9999)falha('Use números inteiros nas quantidades.');return n};
const data=i=>{const d=val(i);if(!/^\d{4}-\d\d-\d\d$/.test(d))falha('Informe a data.');if(d>hoje())falha('A data não pode ser no futuro.');return d};
const cData=(d=hoje())=>`<label>Data<input id="d" type="date" value="${esc(d)}"></label>`,cTxt=(i,r,v='',c='')=>`<label class="${c}">${r}<input id="${i}" value="${esc(v)}" maxlength="120" autocomplete="off"></label>`,cNum=(i,r,v='',c='')=>`<label class="${c}">${r}<input id="${i}" value="${esc(v)}" inputmode="decimal" autocomplete="off"></label>`;
const base=(tipo,o)=>({tipo,criado:hoje(),...o});
const SIMP=()=>CATS.filter(c=>c[0]!=='matriz'&&c[0]!=='touro');
const SEXOIDADE=a=>nomeCat(cat(a)).toLowerCase()+(a.aprox?'':', '+br(a.nasc).slice(3));
const caixas=l=>l.map(([a,t])=>`<label class="ck"><input type="checkbox" name="nm" value="${esc(a.id)}">${esc(t)}</label>`).join('');
const quem=()=>{const v=vivos(),c=conta(v.filter(a=>!a.tipo)),n=v.filter(a=>a.tipo).sort(ordNome),k=v.filter(a=>!a.tipo&&!anonimo(a)).sort((a,b)=>String(nomeMae(a)||a.nome).localeCompare(String(nomeMae(b)||b.nome),'pt-BR'));
  return `${k.length?`<fieldset class="w"><legend>Crias de mãe conhecida</legend><div class="q rola">${caixas(k.map(a=>[a,(nomeMae(a)?'Da '+nomeMae(a):a.nome)+' ('+SEXOIDADE(a)+')']))}</div></fieldset>`:''}<fieldset class="w"><legend>Matriz não identificada</legend><small>Não sabe quem é a mãe? Digite só a quantidade.</small><div class="q">${SIMP().filter(k=>c[k[0]]).map(k=>cNum('q_'+k[0],`${nomeCat(k[0],2)} (${c[k[0]]})`)).join('')||'Nenhum animal nesta situação.'}</div></fieldset>${n.length?`<fieldset class="w"><legend>Matrizes e touros</legend><div class="q rola">${caixas(n.map(a=>[a,a.nome]))}</div></fieldset>`:''}`};
function escolhidos(d){const l=[],inc=new Set();document.querySelectorAll('[name=nm]:checked').forEach(c=>l.push(acha(c.value)));const fora=new Set(l.map(a=>a.id));for(const k of SIMP())if($('q_'+k[0]))l.push(...tira(k[0],int('q_'+k[0]),fora,inc));if(!l.length)falha('Escolha pelo menos um animal.');if(l.some(a=>!a.aprox&&a.nasc>d))falha('Há animal que nasceu depois dessa data.');
  const chave=[...inc].sort().join();if(chave&&certeza!==chave){certeza=chave;falha(`Todos os sem identificação já foram usados. ${inc.size===1?'O app vai dar baixa em 1 animal de mãe conhecida':'O app vai dar baixa em '+inc.size+' animais de mãe conhecida'} (${l.filter(a=>inc.has(a.id)).map(rotulo).join(', ')}) e marcar como “sem certeza”. Se concorda, toque em Salvar de novo.`)}
  return{l,inc,texto:resume(l,inc)}}
const resume=(l,inc=new Set())=>{const s=l.filter(a=>!a.tipo&&(anonimo(a)||inc.has(a.id))),k=l.filter(a=>!a.tipo&&!s.includes(a));return[s.length&&lista(conta(s))+' de matriz não identificada',...k.map(a=>nomeCat(cat(a)).toLowerCase()+' '+(nomeMae(a)?'da '+nomeMae(a):a.nome)),...l.filter(a=>a.tipo).map(a=>nomeCat(a.tipo).toLowerCase()+' '+a.nome)].filter(Boolean).join(', ').replace(/^./,x=>x.toUpperCase())};
const sai=(r,st,d)=>r.l.map(a=>[a.id,{st,saiu:d,...(r.inc.has(a.id)?{incerta:true}:{})}]);
const A={
fecha(){$('dlg').close()},
contagem(){const ini=!E.eventos.length,q=quadro();
  dlg(ini?'Contagem do rebanho':'Acertar contagem',`<p>${ini?'Copie as quantidades da ficha sanitária. O app estima a idade de cada animal dentro da faixa.':'Digite quantos animais há de verdade em cada faixa. O app muda de faixa, acrescenta ou retira a diferença. Mortes e vendas devem ser registradas nos botões próprios.'}</p>${ini?`<div class="f">${cTxt('s','Nome do sítio',E.sitio,'w')}</div>`:''}<div class="qi"><span></span><b>Machos</b><b>Fêmeas</b>${FX.map((f,i)=>`<span>${f[0]}</span><input id="m${i}" inputmode="numeric" aria-label="${f[0]}, machos" value="${ini?'':q[i].M}"><input id="f${i}" inputmode="numeric" aria-label="${f[0]}, fêmeas" value="${ini?'':q[i].F}">`).join('')}</div>`,async()=>{
    const novos=[],mud=[];let tot=0;
    for(const s of ['M','F']){const quer=FX.map((_,i)=>int((s==='M'?'m':'f')+i)),sobra=[],falta=[];tot+=quer.reduce((a,b)=>a+b,0);
      quer.forEach((n,i)=>{const t=q[i][s],fx=q[i]['f'+s];if(n<fx)falha(`${FX[i][0]}: há ${fx} com ficha. Registre a venda ou a morte antes.`);
        if(n<t)sobra.push(...vivos().filter(a=>a.sexo===s&&faixa(a)===i&&!a.tipo).sort((a,b)=>anonimo(b)-anonimo(a)||b.aprox-a.aprox).slice(0,t-n));else falta.push(...espalha(i,n-t))});
      while(sobra.length&&falta.length)mud.push([sobra.shift().id,{nasc:falta.shift(),aprox:true}]);
      sobra.forEach(a=>mud.push([a.id,{st:'ajuste'}]));falta.forEach(d=>novos.push(novo(s,d,true)))}
    if(!tot)falha('Digite pelo menos uma quantidade.');if(!novos.length&&!mud.length)falha('A contagem já está igual.');
    const nome=val('s');await muda(e=>{if(ini)e.sitio=nome;evento(e,base(ini?'inicio':'ajuste',{data:hoje(),qtd:tot,resumo:'Total de '+cab(tot)}),novos,mud)});navigator.storage?.persist?.();avisa('Contagem salva: '+cab(tot)+'.')})},
nascimento(){const ms=vivos().filter(a=>a.tipo==='matriz').sort(ordNome),sem=vivos().some(a=>a.sexo==='F'&&anonimo(a)&&meses(a.nasc)>12),nv=vivos().filter(a=>a.sexo==='F'&&!a.tipo&&!anonimo(a)&&meses(a.nasc)>12);
  dlg('Nascimento',`<div class="f">${cData()}<label>Sexo<select id="sx"><option value="">Escolha</option><option value="M">Macho</option><option value="F">Fêmea</option></select></label><label class="w">Mãe<select id="mae"><option value="">Mãe não identificada</option>${sem?'<option value="nova">+ Cadastrar nova matriz (vaca ainda sem nome)</option>':''}${ms.map(a=>`<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join('')}${nv.length?`<optgroup label="Novilhas que viram matriz">${nv.map(a=>`<option value="${esc(a.id)}">${esc(rotulo(a))}</option>`).join('')}</optgroup>`:''}</select></label><div class="w f" id="nova" style="margin:0" hidden>${cTxt('nm','Nome da nova matriz')}${cNum('ano','Ano em que ela nasceu, se souber')}<small class="w">Ela já está na contagem e vai direto para a aba Matrizes. Sem nome, digite o ano e ela vira, por exemplo, 2023-1.</small></div>${cTxt('obs','Observação','','w')}</div>`,async()=>{
    const d=data('d'),sx=val('sx');if(!sx)falha('Escolha o sexo do bezerro.');let mae=val('mae'),mud=[],nm='';
    if(mae==='nova'){const r=daFicha('matriz',val('nm'),val('ano'),d);mae=r.id;nm=r.m.nome;mud=[[r.id,r.m]]}else if(mae&&!acha(mae).tipo){const a=acha(mae);if(meses(a.nasc,d)<=12)falha('Essa novilha era nova demais nessa data.');nm=a.nome||sugere(a.nasc.slice(0,4));mud=[[a.id,{tipo:'matriz',nome:nm}]]}else if(mae&&meses(acha(mae).nasc,d)<12)falha('Essa matriz era nova demais nessa data. Confira a data ou a idade dela.');
    if(mae&&partos({id:mae}).some(p=>p.nasc!==d&&Math.abs(meses(p.nasc,d))<9))falha('Essa mãe já tem um parto a menos de 9 meses dessa data. Confira a mãe e a data.');
    const b=novo(sx,d);if(mae)b.mae=mae;await muda(e=>evento(e,base('nascimento',{data:d,qtd:1,mae,resumo:(sx==='M'?'Macho':'Fêmea')+(nm?`, ${nm} virou matriz`:''),obs:val('obs')}),[b],mud));avisa('Nascimento registrado.')})},
ficha(){dlg('Nova ficha',`<p>O animal já está na contagem e passa a ter nome. O total não muda.</p><div class="f"><label>Tipo<select id="tp"><option value="matriz">Matriz (fêmea)</option><option value="touro">Touro (macho)</option></select></label>${cNum('ano','Ano de nascimento, se souber')}${cTxt('nm','Nome (opcional)','','w')}<small class="w">Sem nome, digite o ano e o app cria um número, como 2018-1.</small>${camposM({})}</div>`,async ev=>{
    const r=daFicha(val('tp'),val('nm'),val('ano'),hoje());Object.assign(r.m,lerM(r.m));const outra=ev.submitter?.value==='outra';
    await muda(e=>evento(e,base('ficha',{data:hoje(),qtd:1,resumo:nomeCat(r.m.tipo)+' '+r.m.nome}),[],[[r.id,r.m]]));avisa(r.m.nome+' tem ficha agora.');if(outra){A.ficha();return true}},'Salvar','<button type="submit" value="outra">Salvar e fazer outra</button>')},
venda(){dlg('Venda',`<div class="f">${cData()}${cTxt('quem','Comprador')}${quem()}${cNum('peso','Peso total, kg')}${cNum('valor','Valor total, R$')}<label class="w">Ou peso de cada um, separados por espaço<input id="pesos" autocomplete="off"></label>${cTxt('guia','Número da guia de trânsito')}${cTxt('obs','Observação')}</div>`,async()=>{
    const d=data('d'),r=escolhidos(d),l=r.l,ps=val('pesos').split(/[\s;]+/).filter(Boolean).map(x=>+x.replace(',','.'));if(ps.some(p=>!(p>0)))falha('Confira os pesos de cada um.');if(ps.length&&ps.length!==l.length)falha(`São ${l.length} animais e ${ps.length} pesos.`);
    const peso=ps.length?ps.reduce((a,b)=>a+b,0):num('peso');await muda(e=>evento(e,base('venda',{data:d,qtd:l.length,resumo:r.texto,peso,pesos:ps,valor:num('valor'),quem:val('quem'),guia:val('guia'),obs:val('obs')}),[],sai(r,'vendido',d)));avisa('Venda de '+cab(l.length)+' registrada.')})},
morte(){dlg('Morte',`<div class="f">${cData()}${cTxt('causa','Causa, se souber')}${quem()}${cTxt('obs','Observação','','w')}</div>`,async()=>{const d=data('d'),r=escolhidos(d),l=r.l;await muda(e=>evento(e,base('morte',{data:d,qtd:l.length,resumo:r.texto,causa:val('causa'),obs:val('obs')}),[],sai(r,'morto',d)));avisa('Morte registrada.')})},
compra(){dlg('Compra',`<div class="f">${cData()}${cTxt('quem','Vendedor')}<fieldset class="w"><legend>Quantidade</legend><div class="qi"><span></span><b>Machos</b><b>Fêmeas</b>${FX.map((f,i)=>`<span>${f[0]}</span><input id="m${i}" inputmode="numeric" aria-label="${f[0]}, machos"><input id="f${i}" inputmode="numeric" aria-label="${f[0]}, fêmeas">`).join('')}</div></fieldset>${cNum('peso','Peso total, kg')}${cNum('valor','Valor total, R$')}${cTxt('guia','Número da guia de trânsito')}${cTxt('obs','Observação')}</div>`,async()=>{
    const d=data('d'),n=[];FX.forEach((_,i)=>{for(const s of ['M','F'])espalha(i,int((s==='M'?'m':'f')+i)).forEach(x=>n.push(novo(s,x,true)))});if(!n.length)falha('Digite pelo menos uma quantidade.');
    await muda(e=>evento(e,base('compra',{data:d,qtd:n.length,resumo:lista(conta(n)),peso:num('peso'),valor:num('valor'),quem:val('quem'),guia:val('guia'),obs:val('obs')}),n));avisa('Compra de '+cab(n.length)+' registrada.')})},
vacina(){const b=bruc().length;dlg('Vacina',`<div class="f">${cData()}<label>Vacina<select id="vac"><option value="Brucelose">Brucelose (${b} bezerras de 3 a 8 meses)</option><option>Raiva</option><option>Clostridiose</option><option>Vermífugo</option><option>Outra</option></select></label>${cNum('q','Quantos animais')}${cTxt('lote','Partida ou lote')}${cTxt('guia','Número do atestado ou nota')}${cTxt('obs','Observação')}</div>`,async()=>{
    const d=data('d'),n=int('q'),v=val('vac');if(!n)falha('Digite quantos animais.');if(n>vivos().length)falha('Há só '+cab(vivos().length)+' no rebanho.');if(v==='Outra'&&!val('obs'))falha('Escreva qual foi a vacina na observação.');let l=[];
    if(v==='Brucelose'){l=vivos().filter(a=>a.sexo==='F'&&!a.bruc&&a.nasc<=d&&meses(a.nasc,d)>=3&&meses(a.nasc,d)<=8).sort((a,b)=>a.nasc<b.nasc?-1:1).slice(0,n);if(l.length<n)falha(`O app encontra só ${l.length} bezerras de 3 a 8 meses nessa data sem vacina. Se a idade estimada estiver errada, use Acertar contagem.`)}
    await muda(e=>evento(e,base('vacina',{data:d,qtd:n,resumo:`${v}, ${cab(n)}`,lote:val('lote'),guia:val('guia'),obs:val('obs')}),[],l.map(a=>[a.id,{bruc:d}])));avisa('Vacina registrada.')})},
despesa(){dlg('Despesa',`<div class="f">${cData()}<label>Tipo<select id="tp">${['Sal e ração','Vacinas e remédios','Mão de obra','Pasto e cerca','Frete','Veterinário','Impostos e taxas','Outros'].map(x=>`<option>${x}</option>`).join('')}</select></label>${cNum('valor','Valor, R$')}${cTxt('obs','Observação')}</div>`,async()=>{const d=data('d'),v=num('valor');if(!v)falha('Digite o valor.');await muda(e=>evento(e,base('despesa',{data:d,qtd:0,resumo:val('tp'),valor:v,obs:val('obs')})));avisa('Despesa registrada.')})},
sitio(){dlg('Nome do sítio',`<div class="f">${cTxt('s','Nome',E.sitio,'w')}</div>`,async()=>{const s=val('s');await muda(e=>{e.sitio=s})})},
async copiar(){const n=`rebanho-${hoje()}.json`,f=new File([JSON.stringify({app:'meu-rebanho',feita:new Date().toISOString(),estado:E,fotos:F})],n,{type:'application/json'});
  try{if(navigator.maxTouchPoints>0&&navigator.canShare?.({files:[f]}))await navigator.share({files:[f]});else{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}}catch(e){return avisa(e.name==='AbortError'?'A cópia não foi salva.':'Não foi possível salvar a cópia.')}
  await muda(e=>{e.copia=hoje()});avisa('Cópia gerada. Confira se o arquivo ficou guardado.')},
restaurar(){const i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.onchange=async()=>{let c;try{c=JSON.parse(await i.files[0].text());if(!valida(c))throw 0}catch{return avisa('Este arquivo não é uma cópia do app.')}
  const n=c.estado.animais.filter(a=>a.st==='ativo').length;dlg('Abrir esta cópia?',`<p>Cópia de ${br(iso(new Date(c.feita)))} com ${cab(n)}.</p>${E.eventos.length?`<p class="bad"><b>Ela substitui tudo o que está neste aparelho (${cab(vivos().length)}).</b> Se tiver dúvida, cancele e salve uma cópia antes.</p>`:''}`,async()=>{const s={...c.estado,copia:iso(new Date(c.feita))};await grava(s,c.fotos,true);E=s;F=c.fotos;desenha();avisa('Cópia aberta: '+cab(n)+'.')},'Abrir e substituir')};i.click()}
};
function valida(c){const D=/^\d{4}-\d\d-\d\d$/,e=c?.estado;if(c?.app!=='meu-rebanho'||e?.v!==1||!Array.isArray(e.animais)||!Array.isArray(e.eventos)||isNaN(new Date(c.feita)))return false;
  c.fotos=Object.fromEntries(Object.entries(c.fotos||{}).filter(([,v])=>/^data:image\/(jpeg|png|webp);base64,/.test(v)));
  return e.animais.every(a=>a&&typeof a.id==='string'&&'MF'.includes(a.sexo)&&D.test(a.nasc)&&(!a.tipo||(['matriz','touro'].includes(a.tipo)&&typeof a.nome==='string')))&&e.eventos.every(x=>x&&TIPOS[x.tipo]&&D.test(x.data)&&Array.isArray(x.antes)&&x.qtd>=0)}
// Escolhe um animal sem ficha, do sexo certo e com mais de 12 meses, de idade mais próxima.
function daFicha(tipo,nome,ano,d){const s=tipo==='matriz'?'F':'M',at=+hoje().slice(0,4);if(!ano&&!nome)falha('Digite o nome ou o ano de nascimento.');if(ano&&(!/^\d{4}$/.test(ano)||+ano<at-30||+ano>at))falha('Digite o ano de nascimento com 4 números.');
  if(nome)nomeLivre(nome);
  const l=vivos().filter(a=>a.sexo===s&&anonimo(a)&&meses(a.nasc)>12);if(!l.length)falha(s==='F'?'Não há novilha nem vaca sem identificação na contagem.':'Não há macho sem identificação com mais de 12 meses na contagem. Registre a compra ou acerte a contagem antes.');
  if(!ano){const a=l.sort(velhos)[0];if(meses(a.nasc,d)<=12)falha('Não há animal com idade para reproduzir nessa data.');return{id:a.id,m:{tipo,nome}}}
  const alvo=ano+'-07-01',dist=a=>Math.abs(meses(a.nasc,alvo)),a=l.sort((x,y)=>dist(x)-dist(y))[0];
  if(dist(a)>18&&!(faixa(a)===3&&meses(alvo)>36))falha(`Não há ${s==='F'?'fêmea':'macho'} dessa idade sem identificação na contagem. Confira o ano, registre a compra ou acerte a contagem antes.`);
  const m={tipo,nome:nome||sugere(ano)};if(!a.nasc.startsWith(ano)){m.nasc=alvo;m.aprox=true}
  if(meses(m.nasc||a.nasc,d)<=12)falha('Pelo ano informado, esse animal é novo demais para reproduzir.');nomeLivre(m.nome);return{id:a.id,m}}
const camposM=a=>`${a.tipo==='touro'?'':`<label>Último parto, se souber<input id="up" type="date" value="${esc(a.ultParto||'')}"></label>${cNum('ca','Crias antes do app',a.criasAntes||'')}`}${cTxt('ob','Observação',a.obs||'','w')}`;
const lerM=a=>{if(a.tipo==='touro')return{obs:val('ob')};const u=val('up');if(u>hoje())falha('O último parto não pode ser no futuro.');return{ultParto:u,criasAntes:int('ca'),obs:val('ob')}};
function verVaca(id){const a=acha(id);if(!a)return;const p=partos(a),u=ultParto(a);
  const jovem=!a.tipo&&a.st==='ativo'&&meses(a.nasc)>12;dlg(esc(rotulo(a)),`${foto(a,'gr')}<p>${[nomeCat(cat(a))+', '+idade(a),!a.aprox&&'Nasceu em '+br(a.nasc),!a.tipo&&(nomeMae(a)?'Mãe: '+nomeMae(a):'Mãe não identificada'),a.incerta&&'Baixa sem certeza de qual animal era',a.st!=='ativo'&&(a.st==='vendido'?'Vendido em ':'Morto em ')+br(a.saiu),u&&'Último parto em '+br(u),a.criasAntes&&a.criasAntes+' crias antes do app',a.obs].filter(Boolean).map(esc).join('<br>')}</p>${a.tipo==='matriz'?`<h3>Crias registradas</h3><ul>${p.map(x=>`<li><button type="button" class="vaca" data-v="${esc(x.id)}"><span class="grow">${x.nome?esc(x.nome)+', ':''}${x.sexo==='M'?'Macho':'Fêmea'}, ${x.aprox?'nascimento estimado':'nasceu'} em ${br(x.nasc)}</span><small>${({ativo:nomeCat(cat(x)),vendido:'Vendido',morto:'Morto'}[x.st]||'')+(x.incerta?' (sem certeza)':'')}</small></button></li>`).join('')||'<li>Nenhuma ainda.</li>'}</ul>`:''}`,null,'',`<button type="button" class="go" data-ed="${esc(id)}">${anonimo(a)?'Identificar':'Editar'}</button>${jovem?`<button type="button" data-pr="${esc(id)}">Virou ${a.sexo==='F'?'matriz':'touro'}</button>`:''}${!a.tipo&&nomeMae(a)?`<button type="button" data-v="${esc(a.mae)}">Ver a mãe</button>`:''}<button type="button" data-ft="${esc(id)}">${F[id]?'Trocar foto':'Colocar foto'}</button>`)}
// Escolhe a mãe de um animal que está só na contagem, ou corrige data e nome.
function editaCria(id){const a=acha(id),ms=E.animais.filter(x=>x.tipo==='matriz'&&x.id!==id&&(x.st==='ativo'||x.id===a.mae)).sort(ordNome);
  dlg((anonimo(a)?'Identificar ':'Editar ')+nomeCat(cat(a)).toLowerCase(),`<div class="f"><label class="w">Mãe<select id="mae"><option value="">Mãe não identificada</option>${ms.map(x=>`<option value="${esc(x.id)}" ${x.id===a.mae?'selected':''}>${esc(x.nome)}</option>`).join('')}</select></label><label>Nascimento<input id="nc" type="date" value="${esc(a.nasc)}"></label>${cTxt('nm','Nome (opcional)',a.nome||'')}<label class="w ck"><input type="checkbox" id="ap" ${a.aprox?'checked':''}>Data de nascimento aproximada</label></div>`,async()=>{
    const d=data('nc'),n=val('nm'),mae=val('mae');if(n)nomeLivre(n,id);if(mae&&meses(acha(mae).nasc,d)<12)falha('Essa matriz era nova demais nessa data. Confira a data ou a idade dela.');
    if(mae&&partos({id:mae}).some(p=>p.id!==id&&p.nasc!==d&&Math.abs(meses(p.nasc<d?p.nasc:d,p.nasc<d?d:p.nasc))<9))falha('Essa mãe já tem um parto a menos de 9 meses dessa data. Confira a mãe e a data.');
    await muda(e=>{const x=acha(id,e);Object.assign(x,{nasc:d,aprox:$('ap').checked});for(const[k,v]of[['nome',n],['mae',mae]])v?x[k]=v:delete x[k]});avisa('Animal salvo.')})}
function promove(id){const a=acha(id),t=a.sexo==='F'?'matriz':'touro';dlg('Virou '+t,`<div class="f">${cTxt('nm','Nome',a.nome||'','w')}<small class="w">Sem nome, recebe o ano e um número, como ${sugere(a.nasc.slice(0,4))}.</small></div>`,async()=>{const n=val('nm')||sugere(a.nasc.slice(0,4));nomeLivre(n,id);await muda(e=>evento(e,base('ficha',{data:hoje(),qtd:1,resumo:nomeCat(t)+' '+n}),[],[[id,{tipo:t,nome:n}]]));avisa(n+' tem ficha agora.')})}
function editaVaca(id){const a=acha(id);if(!a.tipo)return editaCria(id);dlg('Editar '+esc(a.nome),`<div class="f">${cTxt('nm','Nome',a.nome)}<label>Nascimento<input id="nc" type="date" value="${esc(a.nasc)}"></label><label class="w ck"><input type="checkbox" id="ap" ${a.aprox?'checked':''}>Data de nascimento aproximada</label>${camposM(a)}</div>`,async()=>{const n=val('nm'),d=data('nc');if(!n)falha('O nome não pode ficar vazio.');nomeLivre(n,id);if(meses(d)<=12)falha('Matriz ou touro precisa ter mais de 12 meses.');const m={...lerM(a),nome:n,nasc:d,aprox:$('ap').checked};await muda(e=>Object.assign(acha(id,e),m));avisa('Ficha salva.')})}
function poeFoto(id){const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=async()=>{const u=URL.createObjectURL(i.files[0]);try{const g=new Image;g.src=u;await g.decode();const k=Math.min(1,900/Math.max(g.width,g.height)),c=document.createElement('canvas');c.width=g.width*k;c.height=g.height*k;c.getContext('2d').drawImage(g,0,0,c.width,c.height);await muda(()=>{},{[id]:c.toDataURL('image/jpeg',.8)});verVaca(id)}catch(e){avisa(e.msg||'Não foi possível usar esta foto.')}URL.revokeObjectURL(u)};i.click()}
function corrige(id){const e=E.eventos.find(x=>x.id===id),t=e.tipo,din=t==='venda'||t==='compra';
  dlg('Corrigir '+TIPOS[t].toLowerCase(),`<p>${esc(e.resumo)}</p><div class="f">${['inicio','ajuste','ficha'].includes(t)?'':cData(e.data)}${din?cTxt('quem',t==='venda'?'Comprador':'Vendedor',e.quem)+cNum('peso','Peso total, kg',e.peso?String(e.peso).replace('.',','):'')+cNum('valor','Valor total, R$',e.valor?String(e.valor).replace('.',','):''):''}${t==='despesa'?cNum('valor','Valor, R$',String(e.valor).replace('.',',')):''}${din||t==='vacina'?cTxt('guia','Número da guia ou atestado',e.guia):''}${t==='morte'?cTxt('causa','Causa',e.causa):''}${cTxt('obs','Observação',e.obs,'w')}</div><small>Para mudar os animais ou a quantidade, desfaça e registre de novo.</small>`,async()=>{
    const m={obs:val('obs')};if($('d'))m.data=data('d');if(din){m.quem=val('quem');m.peso=num('peso');m.valor=num('valor');if(m.peso!==e.peso)m.pesos=[]}if(t==='despesa'){m.valor=num('valor');if(!m.valor)falha('Digite o valor.')}if($('guia'))m.guia=val('guia');if($('causa'))m.causa=val('causa');
    await muda(n=>{Object.assign(n.eventos.find(x=>x.id===id),m);if(m.data)for(const[a,v]of e.antes){const x=acha(a,n);if(!x)continue;if(t==='nascimento'&&!v)x.nasc=m.data;if((t==='venda'||t==='morte')&&x.ult===id)x.saiu=m.data;if(t==='vacina'&&x.bruc)x.bruc=m.data}});avisa('Registro corrigido.')},'Salvar',`<button type="button" class="bad" data-df="${esc(id)}">Desfazer registro</button>`)}
/* ---------- ligações ---------- */
$('form').addEventListener('submit',async ev=>{ev.preventDefault();const f=$('form');if(!enviar||f.dataset.b)return;f.dataset.b=1;erro('');try{if(!await enviar(ev))$('dlg').close()}catch(e){if(!e.msg)console.error(e);erro(e.msg||'Algo deu errado. Nada foi salvo.')}finally{delete f.dataset.b}});
document.addEventListener('click',async ev=>{const b=ev.target.closest('button,[data-v]');if(!b)return;const d=b.dataset;$('dica').hidden=true;
  if(d.a)A[d.a]();if(d.v)verVaca(d.v);if(d.ed)editaVaca(d.ed);if(d.ft)poeFoto(d.ft);if(d.pr)promove(d.pr);if('so'in d){so=so===d.so?'':d.so;desenha()}if('todas'in d){todas=!todas;desenha()}if(d.e)corrige(d.e);
  if(d.df){if(!d.ok){d.ok=1;b.textContent='Toque de novo para desfazer';return}try{await muda(e=>desfaz(e,d.df));$('dlg').close();avisa('Registro desfeito.')}catch(e){erro(e.msg||'Não foi possível desfazer.')}}
  if('sw' in d)espera?.postMessage('troca')});
document.addEventListener('input',e=>{if(e.target.id==='busca'){busca=e.target.value;$('lm').innerHTML=itens(vivos().filter(a=>a.tipo).sort(ordNome))}if(e.target.id==='procura'){procura=e.target.value;pasto()}if(e.target.id==='filtro'){filtro=e.target.value;desenha()}if(e.target.id==='mae'&&$('nova'))$('nova').hidden=e.target.value!=='nova'});
document.addEventListener('keydown',e=>{const g=e.target.closest?.('g[data-v]');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();verVaca(g.dataset.v)}});
// Dica ao passar o cursor. No toque, o animal abre direto a ficha.
document.addEventListener('pointermove',e=>{const t=e.pointerType!=='touch'&&e.target.closest?.('[data-tip]'),c=$('dica');c.hidden=!t;if(!t)return;if(c.textContent!==t.dataset.tip)c.textContent=t.dataset.tip;c.style.left=Math.max(8,Math.min(innerWidth-c.offsetWidth-8,e.clientX+14))+'px';c.style.top=(e.clientY+c.offsetHeight+24>innerHeight?e.clientY-c.offsetHeight-12:e.clientY+18)+'px'});
document.addEventListener('scroll',()=>$('dica').hidden=true,{passive:true});let lw=innerWidth;addEventListener('resize',()=>{if(innerWidth!==lw){lw=innerWidth;pasto()}});
addEventListener('hashchange',()=>{desenha();scrollTo(0,0)});
let dia=hoje();document.addEventListener('visibilitychange',async()=>{if(document.hidden||!bd||$('dlg').open)return;const r=E.rev;await le();if(E.rev!==r||dia!==hoje()){dia=hoje();desenha()}});
let espera=null;
function atualiza(r){const olha=w=>{if(w&&navigator.serviceWorker.controller){espera=w;const a=$('aviso');a.hidden=false;a.innerHTML='Há uma versão nova do app. <button data-sw>Atualizar</button>'}};olha(r.waiting);r.addEventListener('updatefound',()=>{const w=r.installing;w.addEventListener('statechange',()=>w.state==='installed'&&olha(w))})}
(async()=>{try{bd=await abre();await le();desenha()}catch(e){console.error(e);$('aviso').hidden=false;$('aviso').textContent='Este navegador não deixou guardar dados. Saia da navegação privada e abra de novo.';return}
  if('serviceWorker'in navigator){let tinha=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(tinha)location.reload();tinha=true});navigator.serviceWorker.register('sw.js').then(atualiza).catch(()=>{})}})();
