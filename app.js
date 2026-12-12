import {normalizeDatabase,filterQuestions,shuffled,unique} from './quiz.js?v=2.0.1';
import {getSessions,getSet,toggleSet,saveSession,clearStats,summary} from './stats.js?v=2.0.1';
import {renderZoomButton, bindRecorteViewer} from './recortes.js';
const app=document.querySelector('#app');
const state={all:[],filtered:[],favorites:getSet('favorites'),review:getSet('review'),filters:{ano:'',categoria:'',busca:'',favoritos:false,revisao:false},session:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lines=s=>esc(s).split('\n').map(line=>/^(Fonte:|Disponível em:|Acesso em:|Adaptado de:)|\b(ed\.|org\.|v\.|n\.|p\.)\b|\([Aa]daptado\)\.?$|^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ .;,&-]{2,},\s*[A-Z]/.test(line.trim())?`<span class="bibliographic-ref">${line}</span>`:line).join('<br>');
const asset=p=>p?`./${p.replace(/^\.\//,'')}`:'';

function renderQuestionMetadata(question) {
  const source = question.origem || '';
  const originalNumber = source.match(/\bQuestão\s+(\d+)\s*$/i)?.[1];
  const editionType = source.match(/\bTipo\s+(\d+)/i)?.[1];
  const details = [question.year, question.categoria];
  if (!source && question.area !== question.categoria) details.push(question.area);
  if (originalNumber) details.push(`Questão original ${originalNumber}`);
  if (editionType) details.push(`Tipo ${editionType}`);
  if (source.includes('2ª aplicação')) details.push('2ª aplicação');
  if (question.gabaritoPreliminar) details.push('Gabarito preliminar');
  return `<ul class="question-metadata" aria-label="Identificação da questão">${details.filter(Boolean).map(detail => `<li>${esc(detail)}</li>`).join('')}</ul>`;
}

function reflowLegacyStatement(question) {
  if (Number(question.year) !== 2024) return question.enunciado;
  const separateLine = /^(?:TEXTO\b|FIGURA\b|IMAGEM\b|Disponível em:|Fonte:|Acesso em:|[IVX]+[.\s–-]|[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,},)/;
  const paragraphs = [];
  let previous = '';
  for (const row of question.enunciado.split('\n')) {
    const line = row.trim();
    const continuation = previous.length >= 65 && line &&
      !separateLine.test(line) && !separateLine.test(previous) &&
      (!/[.!?:;]$/.test(previous) || /^[a-zà-ÿ]/.test(line));
    if (continuation) paragraphs[paragraphs.length - 1] += ' ' + line;
    else paragraphs.push(line);
    previous = line;
  }
  return paragraphs.join('\n');
}

function renderTranscribedBlock(block) {
  if (block.tipo === 'imagem') {
    return `<figure class="question-fragment"><img src="${esc(asset(block.arquivo))}" width="${block.largura}" height="${block.altura}" alt="Material gráfico da questão"></figure>`;
  }
  if (block.tipo === 'tabela') {
    return `<div class="question-table-wrap" role="region" aria-label="Tabela de apoio à questão" tabindex="0"><table class="question-source-table">
      <caption>${esc(block.titulo)}</caption>
      <thead><tr><th rowspan="2" scope="col">Categorias de resposta</th>${block.periodos.map(period => `<th colspan="2" scope="colgroup">${esc(period)}</th>`).join('')}</tr>
      <tr>${block.periodos.map(() => '<th scope="col">Quantidade</th><th scope="col">Percentual</th>').join('')}</tr></thead>
      <tbody>${block.linhas.map(([label, ...values]) => `<tr><th scope="row">${esc(label)}</th>${values.map(value => `<td>${esc(value)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  }
  const classes = {titulo:'question-block-title', referencia:'question-block-reference', verso:'question-block-verse', texto:'question-statement-text'};
  return `<p class="${classes[block.tipo] || classes.texto}">${esc(block.texto)}</p>`;
}

function renderStatement(q){
  if (q.enunciadoEmBlocos?.length) {
    const showZoom = q.enunciadoEmBlocos.some(block => block.tipo === 'imagem');
    return `<div class="question-transcribed">${q.enunciadoEmBlocos.map(renderTranscribedBlock).join('')}${showZoom ? renderZoomButton() : ''}</div>`;
  }
  if(q.trechosOriginais?.length){
    return `<div class="official-excerpts" role="group" aria-label="Enunciado original do INEP">${q.trechosOriginais.map(t=>
      `<figure class="question-fragment"><img src="${esc(asset(t.arquivo))}" width="${t.largura}" height="${t.altura}" alt=""><p class="question-transcript">${esc(t.texto)}</p></figure>`
    ).join('')}${renderZoomButton()}</div>`;
  }
  return `<p class="question-statement-text">${lines(reflowLegacyStatement(q))}</p>${q.imagem?`<div class="question-illustration"><figure><img src="${esc(asset(q.imagem))}" alt="Imagem de apoio da questão"><figcaption>${esc(q.imagemCredito||'')}</figcaption></figure>${renderZoomButton()}</div>`:''}`;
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
        <h2 id="session-title">Personalize sua sessão</h2>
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
function startSession(amount){const items=shuffled(state.filtered).slice(0,amount);state.session={items,index:0,answers:{},started:Date.now()};renderQuestion();}

function renderQuestionCard(q, picked, readOnly = false) {
  const answered = picked !== undefined;
  return `<article class="question-card question-notebook">
    ${renderQuestionMetadata(q)}
    <section class="question-reading" aria-label="Leitura da questão">${renderStatement(q)}</section>
    <div class="question-response">
      <fieldset>
        <legend>${readOnly ? 'Alternativas e correção' : 'Escolha uma alternativa'}</legend>
        ${q.alternativas.map((alternative, index) => {
          const selected = index === picked;
          const correct = answered && index === q.correta;
          const wrong = selected && !correct;
          const content = q.enunciadoEmBlocos || q.trechosOriginais ? esc(alternative) : lines(alternative);
          const tag = readOnly ? 'div' : 'label';
          const input = readOnly ? '' : `<input type="radio" name="answer" value="${index}" ${selected ? 'checked' : ''} ${answered ? 'disabled' : ''}>`;
          const feedback = correct ? 'Alternativa correta' : wrong ? 'Sua resposta — incorreta' : '';
          return `<${tag} class="answer ${selected ? 'selected' : ''} ${correct ? 'correct' : wrong ? 'wrong' : ''}">
            ${input}<b>${String.fromCharCode(65 + index)}</b>
            <span class="answer-text">${readOnly && feedback ? `<strong class="answer-review-label">${feedback}</strong>` : ''}${content}</span>
            <span class="answer-mark" aria-hidden="true">${correct ? '✓' : wrong ? '×' : ''}</span>
            ${!readOnly && feedback ? `<span class="question-transcript">${feedback}</span>` : ''}
          </${tag}>`;
        }).join('')}
      </fieldset>
    </div>
  </article>`;
}

function renderQuestion(){const s=state.session,q=s.items[s.index],picked=s.answers[q.id];const answered=picked!==undefined, progress=Math.round((Object.keys(s.answers).length/s.items.length)*100);app.innerHTML=`<section class="quiz-shell"><div class="quiz-top"><button class="text-button" id="quit">Encerrar</button><div class="progress-wrap"><div><span id="quiz-position" tabindex="-1">Questão ${s.index+1} de ${s.items.length}</span><span aria-hidden="true">${progress}%</span></div><progress max="${s.items.length}" value="${Object.keys(s.answers).length}" aria-label="Questões respondidas"></progress></div><div class="question-actions"><button id="fav" title="Favoritar" aria-label="Favoritar" aria-pressed="${state.favorites.has(q.id)}" class="icon-button ${state.favorites.has(q.id)?'on':''}">★</button><button id="review" title="Revisar depois" aria-label="Revisar depois" aria-pressed="${state.review.has(q.id)}" class="icon-button ${state.review.has(q.id)?'on':''}">↻</button></div></div>
    ${renderQuestionCard(q, picked)}
    <div class="quiz-nav"><button id="prev" ${s.index===0?'disabled':''}>Anterior</button><button id="next" class="primary" ${!answered?'disabled':''}>${s.index===s.items.length-1?'Ver resultado':'Próxima'} →</button></div>
  </section>`;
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
    } else {
      goTo(s.index+1);
    }
  };
}
function focusScreen(id) {
  window.scrollTo(0, 0);
  app.querySelector(id).focus({preventScroll: true});
}

function finish() {
  const {items, answers, started} = state.session;
  const errors = [];
  const byCategory = {};
  let answered = 0;
  let correct = 0;
  items.forEach((question, index) => {
    const picked = answers[question.id];
    if (picked === undefined) return;
    answered++;
    const category = byCategory[question.categoria] ??= {acertos: 0, total: 0};
    category.total++;
    if (picked === question.correta) {
      correct++;
      category.acertos++;
    } else {
      errors.push({question, picked, number: index + 1});
    }
  });

  const duration = Math.round((Date.now() - started) / 1000);
  if (answered) {
    saveSession({
      id: Date.now(), data: new Date().toISOString(), modo: 'simulado',
      respondidas: answered, acertos: correct, duracao: duration, porCategoria: byCategory
    });
  }
  state.session = null;
  renderResult({answered, correct, duration, errors, unanswered: items.length - answered});
}

function renderResult(result) {
  const {answered, correct, duration, errors, unanswered} = result;
  const title = answered
    ? `<em>${correct} de ${answered}</em> ${correct === 1 ? 'acerto' : 'acertos'}`
    : 'Nenhuma questão respondida';
  const summary = errors.length
    ? `${errors.length} ${errors.length === 1 ? 'questão para revisar' : 'questões para revisar'}`
    : answered ? 'Tudo certo nesta sessão' : 'Sessão encerrada';
  app.innerHTML = `<section class="session-result" aria-labelledby="result-title">
    <header class="session-result-header">
      <p class="session-result-kicker">Resultado da sessão</p>
      <h1 id="result-title" tabindex="-1">${title}</h1>
      ${answered ? `<progress max="${answered}" value="${correct}" aria-label="Acertos nas questões respondidas"></progress>` : ''}
    </header>
    <div class="session-result-body">
      <p class="session-result-summary">
        <span>${summary}</span>
        <span>Tempo de sessão · ${Math.floor(duration / 60)} min ${duration % 60} s</span>
        ${unanswered ? `<span>${unanswered} sem resposta</span>` : ''}
      </p>
      <div class="session-result-actions">
        ${errors.length ? '<button id="review-errors" type="button" class="notebook-primary">Revisar meus erros</button>' : ''}
        <button id="home" type="button" ${errors.length ? '' : 'class="notebook-primary"'}>Nova sessão</button>
        <button id="stats" type="button">Ver estatísticas</button>
      </div>
    </div>
  </section>`;
  app.querySelector('#review-errors')?.addEventListener('click', () => renderMistake(result, 0));
  app.querySelector('#home').onclick = () => {
    renderHome();
    focusScreen('#ano');
  };
  app.querySelector('#stats').onclick = () => {
    renderStats();
    window.scrollTo(0, 0);
  };
  focusScreen('#result-title');
}

function renderMistake(result, index) {
  const {errors} = result;
  const {question, picked, number} = errors[index];
  const last = index === errors.length - 1;
  const backToResult = () => {
    renderResult(result);
    app.querySelector('#review-errors').focus({preventScroll: true});
  };
  app.innerHTML = `<section class="quiz-shell mistake-review" aria-labelledby="mistake-title">
    <header class="quiz-top mistake-review-header">
      <div>
        <h1 id="mistake-title" tabindex="-1">Revisão dos erros</h1>
        <p>Erro ${index + 1} de ${errors.length} · Questão ${number} da sessão</p>
      </div>
      <button id="back-result" type="button" class="text-button">Voltar ao resultado</button>
    </header>
    ${renderQuestionCard(question, picked, true)}
    <div class="quiz-nav">
      <button id="previous-error" type="button" ${index === 0 ? 'disabled' : ''}>Anterior</button>
      <button id="next-error" type="button" class="notebook-primary">${last ? 'Concluir revisão' : 'Próximo erro'}</button>
    </div>
  </section>`;
  bindRecorteViewer(app);
  app.querySelector('#back-result').onclick = backToResult;
  app.querySelector('#previous-error').onclick = () => renderMistake(result, index - 1);
  app.querySelector('#next-error').onclick = last ? backToResult : () => renderMistake(result, index + 1);
  focusScreen('#mistake-title');
}
function renderStats(){const sessions=getSessions(),sum=summary(sessions);app.innerHTML=`<section class="stats"><div class="section-title"><div><span class="eyebrow">Seu desempenho</span><h1>Estatísticas locais</h1></div><button id="clear" class="danger" ${sessions.length?'':'disabled'}>Limpar histórico</button></div><div class="metrics"><div><span>Sessões</span><strong>${sum.sessions}</strong></div><div><span>Questões respondidas</span><strong>${sum.answered}</strong></div><div><span>Taxa de acerto</span><strong>${sum.rate}%</strong></div><div><span>Favoritas · revisão</span><strong>${state.favorites.size} · ${state.review.size}</strong></div></div><section class="panel"><h2>Desempenho por categoria</h2>${Object.keys(sum.byCategory).length?`<div class="theme-bars">${Object.entries(sum.byCategory).sort((a,b)=>b[1].total-a[1].total).map(([k,v])=>{const p=Math.round(v.acertos/v.total*100);return `<div><p><span>${esc(k)}</span><b>${p}% · ${v.total} ${v.total===1?'resposta':'respostas'}</b></p><div class="progress"><i style="width:${p}%"></i></div></div>`}).join('')}</div>`:'<div class="empty"><strong>Ainda não há resultados.</strong><p>Conclua uma sessão para acompanhar sua evolução.</p><button id="goHome" class="primary">Começar agora</button></div>'}</section><section class="panel"><h2>Histórico recente</h2>${sessions.length?`<div class="history">${sessions.slice(0,10).map(s=>`<div><span>${new Date(s.data).toLocaleDateString('pt-BR')}</span><b>${s.acertos}/${s.respondidas} acertos</b><small>${esc(s.modo)} · ${Math.floor(s.duracao/60)}min</small></div>`).join('')}</div>`:'<p class="muted">Nenhuma sessão registrada.</p>'}</section></section>`;document.querySelector('#goHome')?.addEventListener('click',renderHome);document.querySelector('#clear').onclick=()=>{if(confirm('Apagar todo o histórico de sessões?')){clearStats();renderStats()}};}
async function loadQuestionData() {
  const bankResponse = await fetch('./questoes.json?v=2026-12-11');
  if (!bankResponse.ok) throw new Error('Falha ao carregar o banco');
  const bank = await bankResponse.json();
  const segments = await Promise.all(["assets/figuras-2026/enunciados-1.json","assets/figuras-2026/enunciados-2.json","assets/figuras-2026/enunciados-3.json","assets/figuras-2026/enunciados-4.json"].map(async path => {
    const response = await fetch('./' + path + '?v=texto-2026-1');
    if (!response.ok) throw new Error('Falha ao carregar os enunciados de 2026');
    return response.json();
  }));
  const transcriptions = Object.assign({}, ...segments);
  for (const question of bank.questoes) {
    if (question.year !== 2026) continue;
    const blocks = transcriptions[question.id];
    if (!Array.isArray(blocks) || !blocks.length) throw new Error('Transcrição de 2026 incompleta');
    question.enunciadoEmBlocos = blocks;
  }
  return bank;
}

try{state.all=normalizeDatabase(await loadQuestionData());renderHome();document.dispatchEvent(new Event('enade:ready'))}catch(err){app.innerHTML=`<section class="panel error-screen"><h1>Não foi possível abrir o banco de questões</h1><p>${esc(err.message)}. Inicie um servidor local conforme o README; navegadores bloqueiam JSON ao abrir o arquivo diretamente.</p></section>`;document.dispatchEvent(new Event('enade:load-error'));}
