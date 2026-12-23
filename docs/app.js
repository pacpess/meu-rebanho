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
const TIPOS={inicio:'Contagem inicial',ajuste:'Acerto de contagem',nascimento:'Nascimento',venda:'Venda',morte:'Morte',compra:'Compra',ficha:'Ganhou ficha',vacina:'Vacina'};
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
  for(const[a,v]of ev.antes)if(v)e.animais[e.animais.findIndex(x=>x.id===a)]=v;
  e.animais=e.animais.filter(a=>!saem.has(a.id));e.eventos.splice(i,1)}
const novo=(sexo,nasc,aprox)=>({id:uid(),sexo,nasc,aprox:!!aprox});
const espalha=(f,n)=>Array.from({length:n},(_,i)=>f===3?haMeses(60):haMeses(FX[f][1]+Math.floor((i+.5)*(f?12:13)/n)));
// Tira n animais de uma categoria, dos mais velhos para os mais novos.
const tira=(k,n)=>{const l=vivos().filter(a=>cat(a)===k).sort((a,b)=>a.nasc<b.nasc?-1:1);if(n>l.length)falha(`Só há ${l.length} em ${nomeCat(k,2).toLowerCase()}.`);return l.slice(0,n)};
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
  return `<div class="acoes"><button class="go" data-a="nascimento">Nascimento</button><button data-a="venda">Venda</button><button data-a="morte">Morte</button><button data-a="compra">Compra</button><button data-a="vacina">Vacina</button></div>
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
const descreve=e=>[e.resumo,e.tipo==='nascimento'&&(e.mae&&acha(e.mae)?'mãe '+acha(e.mae).nome:'mãe não identificada'),e.peso&&`${nf(e.peso,1)} kg no total, média ${nf(e.peso/e.qtd,1)} kg`,e.pesos?.length>1&&'pesos: '+e.pesos.map(p=>nf(p,1)).join(' / '),e.valor&&`${rs(e.valor)}, ${rs(e.valor/e.qtd)} por cabeça`,e.quem,e.guia&&'guia '+e.guia,e.causa&&'causa: '+e.causa,e.lote&&'partida '+e.lote,e.obs].filter(Boolean);
let filtro='';
function vHist(){const l=E.eventos.map((e,i)=>[e,i]).filter(([e])=>!filtro||e.tipo===filtro).sort((a,b)=>a[0].data===b[0].data?b[1]-a[1]:a[0].data<b[0].data?1:-1).map(x=>x[0]);
  return `<div class="row"><h2 class="grow" style="margin-top:0">Histórico</h2><select id="filtro" aria-label="Tipo" style="width:210px"><option value="">Todos os registros</option>${Object.entries(TIPOS).map(([k,v])=>`<option value="${k}" ${k===filtro?'selected':''}>${v}</option>`).join('')}</select></div><ul>${l.map(e=>`<li><div class="grow"><b>${TIPOS[e.tipo]}</b> ${br(e.data)}<small>${descreve(e).map(esc).join('<br>')}</small></div><button class="txt" data-e="${esc(e.id)}">Corrigir</button></li>`).join('')||'<li>Nenhum registro aqui.</li>'}</ul>`}
function vCopia(){return `<h2>Cópia de segurança</h2><p>Os dados ficam somente neste aparelho. Se ele quebrar ou o app for apagado, só a cópia recupera tudo.</p><p><b>${E.copia?'Última cópia: '+br(E.copia):'Nenhuma cópia feita ainda.'}</b></p><div class="row"><button class="go" data-a="copiar">Salvar cópia agora</button><button data-a="restaurar">Abrir uma cópia</button></div>
  <h2>Usar no computador</h2><p>Salve a cópia aqui, mande o arquivo para o computador e abra lá com “Abrir uma cópia”. Registre sempre no aparelho principal: abrir uma cópia substitui o que está no outro.</p>
  <h2>Nome do sítio</h2><button data-a="sitio">${E.sitio?'Mudar o nome':'Dar um nome'}</button>`}
const TELAS={inicio:vInicio,matrizes:vMatrizes,historico:vHist,copia:vCopia};
let fixo='';
function desenha(){const h=TELAS[location.hash.slice(1)]?location.hash.slice(1):'inicio';
  document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+h?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  const v=vivos(),m=v.filter(a=>a.sexo==='M').length;$('sitio').textContent=E.sitio||'Meu rebanho';$('total').textContent=nf(v.length);$('resumo').textContent=`${v.length===1?'cabeça':'cabeças'}, ${m} ${m===1?'macho':'machos'} e ${v.length-m} ${v.length-m===1?'fêmea':'fêmeas'}`;
  $('tela').innerHTML=TELAS[h]();
  const ref=E.copia||E.eventos[0]?.criado,velha=ref&&meses(ref)>=1;
  const ios=/iPad|iPhone/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),solto=ios&&!navigator.standalone;
  $('aviso').hidden=!(fixo||solto||velha);$('aviso').textContent=fixo||(solto?'Antes de cadastrar: toque em Compartilhar e em Adicionar à Tela de Início. Depois use sempre pelo ícone.':'Faz mais de um mês sem cópia de segurança. Abra a aba Cópia e salve uma.')}
/* ---------- formulários ---------- */
let tt;const avisa=m=>{$('toast').textContent=m;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,3500)};
let enviar=null;
function dlg(titulo,corpo,fn,botao='Salvar',extra=''){$('form').innerHTML=`<h2 style="margin:0">${titulo}</h2>${corpo}<p class="erro" role="alert"></p><div class="row">${fn?`<button class="go" type="submit">${botao}</button>`:''}${extra}<button type="button" class="txt" data-a="fecha">${fn?'Cancelar':'Fechar'}</button></div>`;enviar=fn;if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0}
const val=i=>$(i)?.value.trim()||'',erro=m=>$('form').querySelector('.erro').textContent=m;
const num=i=>{const s=val(i);if(!s)return 0;const n=+(s.includes(',')?s.replace(/\./g,'').replace(',','.'):/^\d{1,3}(\.\d{3})+$/.test(s)?s.replace(/\./g,''):s);if(!(n>=0)||!isFinite(n))falha('Confira os números digitados.');return n};
const int=i=>{const n=num(i);if(!Number.isInteger(n)||n>9999)falha('Use números inteiros nas quantidades.');return n};
const data=i=>{const d=val(i);if(!/^\d{4}-\d\d-\d\d$/.test(d))falha('Informe a data.');if(d>hoje())falha('A data não pode ser no futuro.');return d};
const cData=(d=hoje())=>`<label>Data<input id="d" type="date" value="${esc(d)}"></label>`,cTxt=(i,r,v='',c='')=>`<label class="${c}">${r}<input id="${i}" value="${esc(v)}" maxlength="120" autocomplete="off"></label>`,cNum=(i,r,v='',c='')=>`<label class="${c}">${r}<input id="${i}" value="${esc(v)}" inputmode="decimal" autocomplete="off"></label>`;
const base=(tipo,o)=>({tipo,criado:hoje(),...o});
const SIMP=()=>CATS.filter(c=>c[0]!=='matriz'&&c[0]!=='touro');
const quem=()=>{const c=conta(vivos()),n=vivos().filter(a=>a.tipo).sort(ordNome);return `<fieldset class="w"><legend>Quantidade</legend><div class="q">${SIMP().filter(k=>c[k[0]]).map(k=>cNum('q_'+k[0],`${nomeCat(k[0],2)} (${c[k[0]]})`)).join('')||'Nenhum animal sem ficha.'}</div></fieldset>${n.length?`<fieldset class="w"><legend>Matrizes e touros</legend><div class="q">${n.map(a=>`<label class="ck"><input type="checkbox" name="nm" value="${esc(a.id)}">${esc(a.nome)}</label>`).join('')}</div></fieldset>`:''}`};
function escolhidos(d){const l=[];for(const k of SIMP())if($('q_'+k[0]))l.push(...tira(k[0],int('q_'+k[0])));document.querySelectorAll('[name=nm]:checked').forEach(c=>l.push(acha(c.value)));if(!l.length)falha('Escolha pelo menos um animal.');if(l.some(a=>!a.aprox&&a.nasc>d))falha('Há animal que nasceu depois dessa data.');return l}
const resume=l=>[lista(conta(l.filter(a=>!a.tipo))),l.filter(a=>a.tipo).map(a=>nomeCat(a.tipo)+' '+a.nome).join(', ')].filter(Boolean).join(', ');
const A={
fecha(){$('dlg').close()},
contagem(){const ini=!E.eventos.length,q=quadro();
  dlg(ini?'Contagem do rebanho':'Acertar contagem',`<p>${ini?'Copie as quantidades da ficha sanitária. O app estima a idade de cada animal dentro da faixa.':'Digite quantos animais há de verdade em cada faixa. O app muda de faixa, acrescenta ou retira a diferença. Mortes e vendas devem ser registradas nos botões próprios.'}</p>${ini?`<div class="f">${cTxt('s','Nome do sítio',E.sitio,'w')}</div>`:''}<div class="qi"><span></span><b>Machos</b><b>Fêmeas</b>${FX.map((f,i)=>`<span>${f[0]}</span><input id="m${i}" inputmode="numeric" aria-label="${f[0]}, machos" value="${ini?'':q[i].M}"><input id="f${i}" inputmode="numeric" aria-label="${f[0]}, fêmeas" value="${ini?'':q[i].F}">`).join('')}</div>`,async()=>{
    const novos=[],mud=[];let tot=0;
    for(const s of ['M','F']){const quer=FX.map((_,i)=>int((s==='M'?'m':'f')+i)),sobra=[],falta=[];tot+=quer.reduce((a,b)=>a+b,0);
      quer.forEach((n,i)=>{const t=q[i][s],fx=q[i]['f'+s];if(n<fx)falha(`${FX[i][0]}: há ${fx} com ficha. Registre a venda ou a morte antes.`);
        if(n<t)sobra.push(...vivos().filter(a=>a.sexo===s&&faixa(a)===i&&!a.tipo).sort((a,b)=>!!a.mae-!!b.mae||b.aprox-a.aprox).slice(0,t-n));else falta.push(...espalha(i,n-t))});
      while(sobra.length&&falta.length)mud.push([sobra.shift().id,{nasc:falta.shift(),aprox:true}]);
      sobra.forEach(a=>mud.push([a.id,{st:'ajuste'}]));falta.forEach(d=>novos.push(novo(s,d,true)))}
    if(!tot)falha('Digite pelo menos uma quantidade.');if(!novos.length&&!mud.length)falha('A contagem já está igual.');
    const nome=val('s');await muda(e=>{if(ini)e.sitio=nome;evento(e,base(ini?'inicio':'ajuste',{data:hoje(),qtd:tot,resumo:'Total de '+cab(tot)}),novos,mud)});navigator.storage?.persist?.();avisa('Contagem salva: '+cab(tot)+'.')})},
nascimento(){const ms=vivos().filter(a=>a.tipo==='matriz').sort(ordNome),sem=vivos().some(a=>a.sexo==='F'&&!a.tipo&&meses(a.nasc)>12);
  dlg('Nascimento',`<div class="f">${cData()}<label>Sexo<select id="sx"><option value="">Escolha</option><option value="M">Macho</option><option value="F">Fêmea</option></select></label><label class="w">Mãe<select id="mae"><option value="">Mãe não identificada</option>${sem?'<option value="nova">Novilha ou vaca sem ficha (vira matriz agora)</option>':''}${ms.map(a=>`<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join('')}</select></label><div class="w f" id="nova" style="margin:0" hidden>${cTxt('nm','Nome da nova matriz')}${cNum('ano','Ano em que ela nasceu')}<small class="w">Sem nome, ela recebe o ano e um número, como 2023-1.</small></div>${cTxt('obs','Observação','','w')}</div>`,async()=>{
    const d=data('d'),sx=val('sx');if(!sx)falha('Escolha o sexo do bezerro.');let mae=val('mae'),mud=[],nm='';
    if(mae==='nova'){const r=daFicha('matriz',val('nm'),val('ano'),d);mae=r.id;nm=r.m.nome;mud=[[r.id,r.m]]}else if(mae&&meses(acha(mae).nasc,d)<12)falha('Essa matriz era nova demais nessa data. Confira a data ou a idade dela.');
    if(mae&&partos({id:mae}).some(p=>p.nasc!==d&&Math.abs(meses(p.nasc,d))<9))falha('Essa mãe já tem um parto a menos de 9 meses dessa data. Confira a mãe e a data.');
    const b=novo(sx,d);if(mae)b.mae=mae;await muda(e=>evento(e,base('nascimento',{data:d,qtd:1,mae,resumo:(sx==='M'?'Macho':'Fêmea')+(nm?`, ${nm} virou matriz`:''),obs:val('obs')}),[b],mud));avisa('Nascimento registrado.')})},
ficha(){dlg('Nova ficha',`<p>O animal já está na contagem e passa a ter nome. O total não muda.</p><div class="f"><label>Tipo<select id="tp"><option value="matriz">Matriz (fêmea)</option><option value="touro">Touro (macho)</option></select></label>${cNum('ano','Ano de nascimento (pode ser aproximado)')}${cTxt('nm','Nome (opcional)','','w')}<small class="w">Sem nome, recebe o ano e um número, como 2018-1.</small>${camposM({})}</div>`,async ev=>{
    const r=daFicha(val('tp'),val('nm'),val('ano'),hoje());Object.assign(r.m,lerM(r.m));const outra=ev.submitter?.value==='outra';
    await muda(e=>evento(e,base('ficha',{data:hoje(),qtd:1,resumo:nomeCat(r.m.tipo)+' '+r.m.nome}),[],[[r.id,r.m]]));avisa(r.m.nome+' tem ficha agora.');if(outra){A.ficha();return true}},'Salvar','<button type="submit" value="outra">Salvar e fazer outra</button>')},
venda(){dlg('Venda',`<div class="f">${cData()}${cTxt('quem','Comprador')}${quem()}${cNum('peso','Peso total, kg')}${cNum('valor','Valor total, R$')}<label class="w">Ou peso de cada um, separados por espaço<input id="pesos" autocomplete="off"></label>${cTxt('guia','Número da guia de trânsito')}${cTxt('obs','Observação')}</div>`,async()=>{
    const d=data('d'),l=escolhidos(d),ps=val('pesos').split(/[\s;]+/).filter(Boolean).map(x=>+x.replace(',','.'));if(ps.some(p=>!(p>0)))falha('Confira os pesos de cada um.');if(ps.length&&ps.length!==l.length)falha(`São ${l.length} animais e ${ps.length} pesos.`);
    const peso=ps.length?ps.reduce((a,b)=>a+b,0):num('peso');await muda(e=>evento(e,base('venda',{data:d,qtd:l.length,resumo:resume(l),peso,pesos:ps,valor:num('valor'),quem:val('quem'),guia:val('guia'),obs:val('obs')}),[],l.map(a=>[a.id,{st:'vendido',saiu:d}])));avisa('Venda de '+cab(l.length)+' registrada.')})},
morte(){dlg('Morte',`<div class="f">${cData()}${cTxt('causa','Causa, se souber')}${quem()}${cTxt('obs','Observação','','w')}</div>`,async()=>{const d=data('d'),l=escolhidos(d);await muda(e=>evento(e,base('morte',{data:d,qtd:l.length,resumo:resume(l),causa:val('causa'),obs:val('obs')}),[],l.map(a=>[a.id,{st:'morto',saiu:d}])));avisa('Morte registrada.')})},
compra(){dlg('Compra',`<div class="f">${cData()}${cTxt('quem','Vendedor')}<fieldset class="w"><legend>Quantidade</legend><div class="qi"><span></span><b>Machos</b><b>Fêmeas</b>${FX.map((f,i)=>`<span>${f[0]}</span><input id="m${i}" inputmode="numeric" aria-label="${f[0]}, machos"><input id="f${i}" inputmode="numeric" aria-label="${f[0]}, fêmeas">`).join('')}</div></fieldset>${cNum('peso','Peso total, kg')}${cNum('valor','Valor total, R$')}${cTxt('guia','Número da guia de trânsito')}${cTxt('obs','Observação')}</div>`,async()=>{
    const d=data('d'),n=[];FX.forEach((_,i)=>{for(const s of ['M','F'])espalha(i,int((s==='M'?'m':'f')+i)).forEach(x=>n.push(novo(s,x,true)))});if(!n.length)falha('Digite pelo menos uma quantidade.');
    await muda(e=>evento(e,base('compra',{data:d,qtd:n.length,resumo:lista(conta(n)),peso:num('peso'),valor:num('valor'),quem:val('quem'),guia:val('guia'),obs:val('obs')}),n));avisa('Compra de '+cab(n.length)+' registrada.')})},
vacina(){const b=bruc().length;dlg('Vacina',`<div class="f">${cData()}<label>Vacina<select id="vac"><option value="Brucelose">Brucelose (${b} bezerras de 3 a 8 meses)</option><option>Raiva</option><option>Clostridiose</option><option>Vermífugo</option><option>Outra</option></select></label>${cNum('q','Quantos animais')}${cTxt('lote','Partida ou lote')}${cTxt('guia','Número do atestado ou nota')}${cTxt('obs','Observação')}</div>`,async()=>{
    const d=data('d'),n=int('q'),v=val('vac');if(!n)falha('Digite quantos animais.');if(n>vivos().length)falha('Há só '+cab(vivos().length)+' no rebanho.');if(v==='Outra'&&!val('obs'))falha('Escreva qual foi a vacina na observação.');let l=[];
    if(v==='Brucelose'){l=vivos().filter(a=>a.sexo==='F'&&!a.bruc&&a.nasc<=d&&meses(a.nasc,d)>=3&&meses(a.nasc,d)<=8).sort((a,b)=>a.nasc<b.nasc?-1:1).slice(0,n);if(l.length<n)falha(`O app encontra só ${l.length} bezerras de 3 a 8 meses nessa data sem vacina. Se a idade estimada estiver errada, use Acertar contagem.`)}
    await muda(e=>evento(e,base('vacina',{data:d,qtd:n,resumo:`${v}, ${cab(n)}`,lote:val('lote'),guia:val('guia'),obs:val('obs')}),[],l.map(a=>[a.id,{bruc:d}])));avisa('Vacina registrada.')})},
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
function daFicha(tipo,nome,ano,d){const s=tipo==='matriz'?'F':'M',at=+hoje().slice(0,4);if(!/^\d{4}$/.test(ano)||+ano<at-30||+ano>at)falha('Digite o ano de nascimento com 4 números.');
  const l=vivos().filter(a=>a.sexo===s&&!a.tipo&&meses(a.nasc)>12);if(!l.length)falha(s==='F'?'Não há novilha nem vaca sem ficha na contagem.':'Não há macho com mais de 12 meses na contagem. Registre a compra ou acerte a contagem antes.');
  const alvo=ano+'-07-01',dist=a=>Math.abs(meses(a.nasc,alvo)),a=l.sort((x,y)=>dist(x)-dist(y))[0];
  if(dist(a)>18&&!(faixa(a)===3&&meses(alvo)>36))falha(`Não há ${s==='F'?'fêmea':'macho'} dessa idade na contagem. Confira o ano, registre a compra ou acerte a contagem antes.`);
  const m={tipo,nome:nome||sugere(ano)};if(!a.nasc.startsWith(ano)){m.nasc=alvo;m.aprox=true}
  if(meses(m.nasc||a.nasc,d)<=12)falha('Pelo ano informado, esse animal é novo demais para reproduzir.');nomeLivre(m.nome);return{id:a.id,m}}
const camposM=a=>`${a.tipo==='touro'?'':`<label>Último parto, se souber<input id="up" type="date" value="${esc(a.ultParto||'')}"></label>${cNum('ca','Crias antes do app',a.criasAntes||'')}`}${cTxt('ob','Observação',a.obs||'','w')}`;
const lerM=a=>{if(a.tipo==='touro')return{obs:val('ob')};const u=val('up');if(u>hoje())falha('O último parto não pode ser no futuro.');return{ultParto:u,criasAntes:int('ca'),obs:val('ob')}};
function verVaca(id){const a=acha(id);if(!a)return;const p=partos(a),u=ultParto(a);
  dlg(esc(a.nome),`${foto(a,'gr')}<p>${[nomeCat(a.tipo)+', '+idade(a),a.st!=='ativo'&&(a.st==='vendido'?'Vendido em ':'Morto em ')+br(a.saiu),u&&'Último parto em '+br(u),a.criasAntes&&a.criasAntes+' crias antes do app',a.obs].filter(Boolean).map(esc).join('<br>')}</p>${a.tipo==='matriz'?`<h3>Crias registradas</h3><ul>${p.map(x=>`<li><div class="grow">${x.nome?esc(x.nome)+', ':''}${x.sexo==='M'?'Macho':'Fêmea'}, nasceu em ${br(x.nasc)}</div><small>${{ativo:nomeCat(cat(x)),vendido:'Vendido',morto:'Morto'}[x.st]||''}</small></li>`).join('')||'<li>Nenhuma ainda.</li>'}</ul>`:''}`,null,'',`<button type="button" class="go" data-ed="${esc(id)}">Editar</button><button type="button" data-ft="${esc(id)}">${F[id]?'Trocar foto':'Colocar foto'}</button>`)}
function editaVaca(id){const a=acha(id);dlg('Editar '+esc(a.nome),`<div class="f">${cTxt('nm','Nome',a.nome)}<label>Nascimento<input id="nc" type="date" value="${esc(a.nasc)}"></label><label class="w ck"><input type="checkbox" id="ap" ${a.aprox?'checked':''}>Data de nascimento aproximada</label>${camposM(a)}</div>`,async()=>{const n=val('nm'),d=data('nc');if(!n)falha('O nome não pode ficar vazio.');nomeLivre(n,id);if(meses(d)<=12)falha('Matriz ou touro precisa ter mais de 12 meses.');const m={...lerM(a),nome:n,nasc:d,aprox:$('ap').checked};await muda(e=>Object.assign(acha(id,e),m));avisa('Ficha salva.')})}
function poeFoto(id){const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=async()=>{const u=URL.createObjectURL(i.files[0]);try{const g=new Image;g.src=u;await g.decode();const k=Math.min(1,900/Math.max(g.width,g.height)),c=document.createElement('canvas');c.width=g.width*k;c.height=g.height*k;c.getContext('2d').drawImage(g,0,0,c.width,c.height);await muda(()=>{},{[id]:c.toDataURL('image/jpeg',.8)});verVaca(id)}catch(e){avisa(e.msg||'Não foi possível usar esta foto.')}URL.revokeObjectURL(u)};i.click()}
function corrige(id){const e=E.eventos.find(x=>x.id===id),t=e.tipo,din=t==='venda'||t==='compra';
  dlg('Corrigir '+TIPOS[t].toLowerCase(),`<p>${esc(e.resumo)}</p><div class="f">${['inicio','ajuste','ficha'].includes(t)?'':cData(e.data)}${din?cTxt('quem',t==='venda'?'Comprador':'Vendedor',e.quem)+cNum('peso','Peso total, kg',e.peso?String(e.peso).replace('.',','):'')+cNum('valor','Valor total, R$',e.valor?String(e.valor).replace('.',','):''):''}${din||t==='vacina'?cTxt('guia','Número da guia ou atestado',e.guia):''}${t==='morte'?cTxt('causa','Causa',e.causa):''}${cTxt('obs','Observação',e.obs,'w')}</div><small>Para mudar os animais ou a quantidade, desfaça e registre de novo.</small>`,async()=>{
    const m={obs:val('obs')};if($('d'))m.data=data('d');if(din){m.quem=val('quem');m.peso=num('peso');m.valor=num('valor');if(m.peso!==e.peso)m.pesos=[]}if($('guia'))m.guia=val('guia');if($('causa'))m.causa=val('causa');
    await muda(n=>{Object.assign(n.eventos.find(x=>x.id===id),m);if(m.data)for(const[a,v]of e.antes){const x=acha(a,n);if(!x)continue;if(t==='nascimento'&&!v)x.nasc=m.data;if((t==='venda'||t==='morte')&&x.ult===id)x.saiu=m.data;if(t==='vacina'&&x.bruc)x.bruc=m.data}});avisa('Registro corrigido.')},'Salvar',`<button type="button" class="bad" data-df="${esc(id)}">Desfazer registro</button>`)}
/* ---------- ligações ---------- */
$('form').addEventListener('submit',async ev=>{ev.preventDefault();const f=$('form');if(!enviar||f.dataset.b)return;f.dataset.b=1;erro('');try{if(!await enviar(ev))$('dlg').close()}catch(e){if(!e.msg)console.error(e);erro(e.msg||'Algo deu errado. Nada foi salvo.')}finally{delete f.dataset.b}});
document.addEventListener('click',async ev=>{const b=ev.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.a)A[d.a]();if(d.v)verVaca(d.v);if(d.ed)editaVaca(d.ed);if(d.ft)poeFoto(d.ft);if(d.e)corrige(d.e);
  if(d.df){if(!d.ok){d.ok=1;b.textContent='Toque de novo para desfazer';return}try{await muda(e=>desfaz(e,d.df));$('dlg').close();avisa('Registro desfeito.')}catch(e){erro(e.msg||'Não foi possível desfazer.')}}
  if('sw' in d)espera?.postMessage('troca')});
document.addEventListener('input',e=>{if(e.target.id==='busca'){busca=e.target.value;$('lm').innerHTML=itens(vivos().filter(a=>a.tipo).sort(ordNome))}if(e.target.id==='filtro'){filtro=e.target.value;desenha()}if(e.target.id==='mae')$('nova').hidden=e.target.value!=='nova'});
addEventListener('hashchange',()=>{desenha();scrollTo(0,0)});
let dia=hoje();document.addEventListener('visibilitychange',async()=>{if(document.hidden||!bd||$('dlg').open)return;const r=E.rev;await le();if(E.rev!==r||dia!==hoje()){dia=hoje();desenha()}});
let espera=null;
function atualiza(r){const olha=w=>{if(w&&navigator.serviceWorker.controller){espera=w;const a=$('aviso');a.hidden=false;a.innerHTML='Há uma versão nova do app. <button data-sw>Atualizar</button>'}};olha(r.waiting);r.addEventListener('updatefound',()=>{const w=r.installing;w.addEventListener('statechange',()=>w.state==='installed'&&olha(w))})}
(async()=>{try{bd=await abre();await le();desenha()}catch(e){console.error(e);$('aviso').hidden=false;$('aviso').textContent='Este navegador não deixou guardar dados. Saia da navegação privada e abra de novo.';return}
  if('serviceWorker'in navigator){let tinha=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(tinha)location.reload();tinha=true});navigator.serviceWorker.register('sw.js').then(atualiza).catch(()=>{})}})();
