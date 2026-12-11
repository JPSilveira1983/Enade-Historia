import {normalizeDatabase,filterQuestions,shuffled,unique} from './quiz.js?v=2.0.1';
import {getSessions,getSet,toggleSet,saveSession,clearStats,summary} from './stats.js?v=2.0.1';
import {renderZoomButton, bindRecorteViewer} from './recortes.js';
const app=document.querySelector('#app');
const state={all:[],filtered:[],favorites:getSet('favorites'),review:getSet('review'),filters:{ano:'',categoria:'',busca:'',favoritos:false,revisao:false},session:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lines=s=>esc(s).split('\n').map(line=>/^(Fonte:|Disponível em:|Acesso em:|Adaptado de:)|\b(ed\.|org\.|v\.|n\.|p\.)\b|\([Aa]daptado\)\.?$|^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ .;,&-]{2,},\s*[A-Z]/.test(line.trim())?`<span class="bibliographic-ref">${line}</span>`:line).join('<br>');
const asset=p=>p?`./${p.replace(/^\.\//,'')}`:'';
function renderStatement(q){
  if(q.trechosOriginais?.length){
    return `<div class="official-excerpts" role="group" aria-label="Enunciado original do INEP">${q.trechosOriginais.map(t=>
      `<figure class="question-fragment"><img src="${esc(asset(t.arquivo))}" width="${t.largura}" height="${t.altura}" alt=""><p class="question-transcript">${esc(t.texto)}</p></figure>`
    ).join('')}${renderZoomButton()}</div>`;
  }
  return `<h1>${lines(q.enunciado)}</h1>${q.imagem?`<div class="question-illustration"><figure><img src="${esc(asset(q.imagem))}" alt="Imagem de apoio da questão"><figcaption>${esc(q.imagemCredito||'')}</figcaption></figure>${renderZoomButton()}</div>`:''}`;
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>b.dataset.view==='estatisticas'?renderStats():renderHome());
function select(label,id,values,value='',all='Todos'){return `<label>${label}<select id="${id}"><option value="">${all}</option>${values.map(v=>`<option ${String(v)===String(value)?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`;}

function updateHomeFilters(){
  const {filters, favorites, review} = state;
  state.filtered = filterQuestions(state.all, {
    ...filters,
    favoritos: filters.favoritos ? favorites : null,
    revisao: filters.revisao ? review : null
  });
  const count = state.filtered.length;
  const where = filters.ano ? ` em ${filters.ano}` : '';
  const message = count === 1 ? 'questão disponível' : 'questões disponíveis';
  app.querySelector('.result-count').innerHTML = `<strong>${count}</strong> ${message}${esc(where)}`;
  const amount = app.querySelector('#amount');
  const previous = amount.value;
  const options = [...new Set([10, 20, 30, 50, count])].filter(n => n > 0 && n <= count);
  amount.innerHTML = options.map(n => `<option>${n}</option>`).join('') || '<option value="">Indisponível</option>';
  if (options.includes(Number(previous))) amount.value = previous;
  amount.disabled = count === 0;
  app.querySelector('#start').disabled = count === 0;
}

function renderHome(){
  state.session = null;
  const years = unique(state.all, 'year');
  app.innerHTML = `<div class="home-view">
    <section class="home-intro" aria-labelledby="home-title">
      <div class="home-intro-copy">
        <h1 id="home-title"><span>ENADE</span> <em>História</em></h1>
        <p>Simulado para a Licenciatura em História</p>
      </div>
      <div class="home-intro-signature">
        <img src="assets/assinatura-historia.png" width="846" height="187" alt="História UEG, PPGHIS e Universidade Estadual de Goiás">
        <p>Edições ${years.join(' · ')}</p>
      </div>
    </section>
    <section class="panel home-panel" aria-labelledby="session-title">
      <div class="home-panel-heading">
        <h2 id="session-title">Personalize sua seção</h2>
        <p class="result-count" role="status"></p>
      </div>
      <div class="filters">
        ${select('Ano','ano',years,state.filters.ano,'Todos os anos')}
        ${select('Categoria','categoria',unique(state.all,'categoria'),state.filters.categoria,'Todas as categorias')}
        <label class="search">Buscar<input type="search" id="busca" value="${esc(state.filters.busca)}" placeholder="Palavra-chave ou conteúdo"></label>
      </div>
      <div class="quick-filters">
        <label><input id="onlyFav" type="checkbox" ${state.filters.favoritos?'checked':''}> Favoritas (${state.favorites.size})</label>
        <label><input id="onlyReview" type="checkbox" ${state.filters.revisao?'checked':''}> Revisar depois (${state.review.size})</label>
      </div>
      <div class="start-row">
        <label>Quantidade<select id="amount"></select></label>
        <button id="start" class="primary" type="button">Começar sessão</button>
      </div>
    </section>
  </div>`;
  for (const id of ['ano', 'categoria', 'busca']) {
    const control = app.querySelector('#' + id);
    control.addEventListener(id === 'busca' ? 'input' : 'change', () => {
      state.filters[id] = control.value;
      updateHomeFilters();
    });
  }
  for (const [id, key] of [['onlyFav', 'favoritos'], ['onlyReview', 'revisao']]) {
    const control = app.querySelector('#' + id);
    control.addEventListener('change', () => {
      state.filters[key] = control.checked;
      updateHomeFilters();
    });
  }
  app.querySelector('#start').onclick = () => {
    startSession(Number(app.querySelector('#amount').value));
    window.scrollTo(0, 0);
    app.querySelector('#quiz-position').focus({preventScroll:true});
  };
  updateHomeFilters();
}
function startSession(amount){const items=shuffled(state.filtered).slice(0,amount);state.session={items,index:0,answers:{},started:Date.now(),revealed:false};renderQuestion();}
function renderQuestion(){const s=state.session,q=s.items[s.index],picked=s.answers[q.id];const answered=picked!==undefined, progress=Math.round((Object.keys(s.answers).length/s.items.length)*100);app.innerHTML=`<section class="quiz-shell"><div class="quiz-top"><button class="text-button" id="quit">Encerrar</button><div class="progress-wrap"><div><span id="quiz-position" tabindex="-1">Questão ${s.index+1} de ${s.items.length}</span><span aria-hidden="true">${progress}%</span></div><progress max="${s.items.length}" value="${Object.keys(s.answers).length}" aria-label="Questões respondidas"></progress></div><div class="question-actions"><button id="fav" title="Favoritar" aria-label="Favoritar" aria-pressed="${state.favorites.has(q.id)}" class="icon-button ${state.favorites.has(q.id)?'on':''}">★</button><button id="review" title="Revisar depois" aria-label="Revisar depois" aria-pressed="${state.review.has(q.id)}" class="icon-button ${state.review.has(q.id)?'on':''}">↻</button></div></div>
  <article class="question-card"><div class="tags"><span>${esc(q.year)}</span><span>${esc(q.categoria)}</span>${q.gabaritoPreliminar?'<span>Gabarito preliminar</span>':''}</div><p class="origin">${esc(q.origem||q.area)}</p>${renderStatement(q)}<fieldset><legend>Escolha uma alternativa</legend>${q.alternativas.map((a,i)=>{
    const correct=answered&&i===q.correta;
    const wrong=answered&&i===picked&&!correct;
    const content=q.trechosOriginais?esc(a):lines(a);
    return `<label class="answer ${picked===i?'selected':''} ${correct?'correct':wrong?'wrong':''}"><input type="radio" name="answer" value="${i}" ${picked===i?'checked':''} ${answered?'disabled':''}><b>${String.fromCharCode(65+i)}</b><span class="answer-text">${content}</span><span class="answer-mark" aria-hidden="true">${correct?'✓':wrong?'×':''}</span>${correct||wrong?`<span class="question-transcript">${correct?'Correta':'Incorreta'}</span>`:''}</label>`;
  }).join('')}</fieldset></article><div class="quiz-nav"><button id="prev" ${s.index===0?'disabled':''}>Anterior</button><button id="next" class="primary" ${!answered?'disabled':''}>${s.index===s.items.length-1?'Ver resultado':'Próxima'} →</button></div></section>`;
  bindRecorteViewer(app);
  app.querySelectorAll('input[name=answer]').forEach(r => r.onchange = () => {
    s.answers[q.id] = Number(r.value);
    renderQuestion();
    app.querySelector('#next').focus({preventScroll:true});
  });
  for (const [id, key] of [['fav', 'favorites'], ['review', 'review']]) {
    app.querySelector('#'+id).onclick = () => {
      state[key] = toggleSet(key, q.id);
      renderQuestion();
      app.querySelector('#'+id).focus({preventScroll:true});
    };
  }
  const goTo = index => {
    s.index = index;
    renderQuestion();
    window.scrollTo(0, 0);
    app.querySelector('#quiz-position').focus({preventScroll:true});
  };
  app.querySelector('#quit').onclick = () => confirm('Encerrar esta sessão?') && finish();
  app.querySelector('#prev').onclick = () => goTo(s.index-1);
  app.querySelector('#next').onclick = () => {
    if (s.index === s.items.length-1) {
      finish();
      window.scrollTo(0, 0);
    } else {
      goTo(s.index+1);
    }
  };
}
function finish(){const s=state.session,answered=s.items.filter(q=>s.answers[q.id]!==undefined),correct=answered.filter(q=>s.answers[q.id]===q.correta);const byCategory={};answered.forEach(q=>{byCategory[q.categoria]??={acertos:0,total:0};byCategory[q.categoria].total++;if(s.answers[q.id]===q.correta)byCategory[q.categoria].acertos++});const record={id:Date.now(),data:new Date().toISOString(),modo:'simulado',respondidas:answered.length,acertos:correct.length,duracao:Math.round((Date.now()-s.started)/1000),porCategoria:byCategory};if(answered.length)saveSession(record);app.innerHTML=`<section class="result panel"><span class="eyebrow">Sessão concluída</span><div class="score-ring" style="--score:${answered.length?correct.length/answered.length*360:0}deg"><strong>${answered.length?Math.round(correct.length/answered.length*100):0}%</strong></div><h1>${correct.length} acertos em ${answered.length} respostas</h1><p>Tempo de estudo: ${Math.floor(record.duracao/60)}min ${record.duracao%60}s</p><div class="result-actions"><button id="home">Nova sessão</button><button id="stats" class="primary">Ver estatísticas →</button></div></section>`;document.querySelector('#home').onclick=renderHome;document.querySelector('#stats').onclick=renderStats;}
function renderStats(){const sessions=getSessions(),sum=summary(sessions);app.innerHTML=`<section class="stats"><div class="section-title"><div><span class="eyebrow">Seu desempenho</span><h1>Estatísticas locais</h1></div><button id="clear" class="danger" ${sessions.length?'':'disabled'}>Limpar histórico</button></div><div class="metrics"><div><span>Sessões</span><strong>${sum.sessions}</strong></div><div><span>Questões respondidas</span><strong>${sum.answered}</strong></div><div><span>Taxa de acerto</span><strong>${sum.rate}%</strong></div><div><span>Favoritas · revisão</span><strong>${state.favorites.size} · ${state.review.size}</strong></div></div><section class="panel"><h2>Desempenho por categoria</h2>${Object.keys(sum.byCategory).length?`<div class="theme-bars">${Object.entries(sum.byCategory).sort((a,b)=>b[1].total-a[1].total).map(([k,v])=>{const p=Math.round(v.acertos/v.total*100);return `<div><p><span>${esc(k)}</span><b>${p}% · ${v.total} respostas</b></p><div class="progress"><i style="width:${p}%"></i></div></div>`}).join('')}</div>`:'<div class="empty"><strong>Ainda não há resultados.</strong><p>Conclua uma sessão para acompanhar sua evolução.</p><button id="goHome" class="primary">Começar agora</button></div>'}</section><section class="panel"><h2>Histórico recente</h2>${sessions.length?`<div class="history">${sessions.slice(0,10).map(s=>`<div><span>${new Date(s.data).toLocaleDateString('pt-BR')}</span><b>${s.acertos}/${s.respondidas} acertos</b><small>${esc(s.modo)} · ${Math.floor(s.duracao/60)}min</small></div>`).join('')}</div>`:'<p class="muted">Nenhuma sessão registrada.</p>'}</section></section>`;document.querySelector('#goHome')?.addEventListener('click',renderHome);document.querySelector('#clear').onclick=()=>{if(confirm('Apagar todo o histórico de sessões?')){clearStats();renderStats()}};}
try{const response=await fetch('./questoes.json?v=2026-12-11');if(!response.ok)throw new Error('Falha ao carregar o banco');state.all=normalizeDatabase(await response.json());renderHome();document.dispatchEvent(new Event('enade:ready'))}catch(err){app.innerHTML=`<section class="panel error-screen"><h1>Não foi possível abrir o banco de questões</h1><p>${esc(err.message)}. Inicie um servidor local conforme o README; navegadores bloqueiam JSON ao abrir o arquivo diretamente.</p></section>`;document.dispatchEvent(new Event('enade:load-error'));}
