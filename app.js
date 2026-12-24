/* Telas do diário. */
(function () {
  'use strict';
  const N = window.Nucleo, A = window.Armazem, { esc, colunas, dispersao } = window.Graficos;
  const $ = s => document.querySelector(s), tela = $('#tela'), janela = $('#janela');
  const NOMES = { trab: 'Trabalho', teste: 'Teste', prova: 'Prova' }, TRI = ['1º tri', '2º tri', '3º tri'];
  const fmt = (n, c = 1) => n == null ? '–' : n.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: Math.max(c, 2) });
  const f1 = n => n == null ? '–' : n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), pct = n => n == null ? '–' : Math.round(n * 100) + '%';
  const dataBR = iso => iso.split('-').reverse().join('/'), hoje = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
  const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem('diario.' + k); localStorage.setItem('diario.' + k, v); } catch (e) { return null; } };
  const ICONES = { painel: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', chamada: '<path d="M4 6l2 2 3-4M4 14l2 2 3-4M13 6h8M13 14h8M13 20h8"/>', notas: '<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>', conteudo: '<path d="M4 5h7a2 2 0 012 2v13a2 2 0 00-2-2H4zM22 5h-7a2 2 0 00-2 2v13a2 2 0 012-2h7z"/>', diario: '<path d="M6 2h9l4 4v16H6zM9 11h7M9 15h7M9 19h7M9 7h3"/>', provas: '<path d="M5 2h9l5 5v15H5zM14 2v5h5M8 12l2 2-2 2M12 16h4"/>', alunos: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 5a4 4 0 010 7M19 15c2 1 3 3 3 6"/>', ajustes: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>' };
  const SECOES = { painel: 'Painel', chamada: 'Chamada', notas: 'Notas', conteudo: 'Conteúdo', diario: 'Diário', provas: 'Provas', alunos: 'Alunos', ajustes: 'Ajustes' };
  let d = null, estado = { turmas: [] }, turma = null, calc = null, secao = 'painel', tri = 0, dia = null, busca = '', rede = { estado: 'parado' }, ocupado = false, adiado = false;

  /* ---------- estado ---------- */
  function usar(novo) {
    d = novo; estado = N.montar(d.base, d.fila);
    turma = estado.turmas.find(t => t.id === pref('turma')) || estado.turmas[0] || null; calc = turma ? N.calcular(turma) : null;
  }
  async function lancar(op, silencioso) {
    op = Object.assign({ id: N.novoId(), turma: turma && turma.id }, op);
    try { usar(await A.mutar(x => ({ fila: N.enfileirar(x.fila, op) }))); } catch (e) { avisar('Não consegui salvar no aparelho: ' + e.message + '. O último lançamento NÃO foi guardado.'); throw e; }
    cabecalho(); if (!silencioso) desenhar(); agendar();
  }
  let relogio; const agendar = (ms = 2500) => { clearTimeout(relogio); relogio = setTimeout(sincronizar, ms); };
  async function sincronizar(manual) {
    if (ocupado || !d || !d.conexao) return; if (navigator.onLine === false) { rede = { estado: 'rede', msg: 'Sem internet.' }; return cabecalho(); }
    ocupado = true; cabecalho();
    try { const antes = d.problemas.length, r = await A.sincronizar(); rede = r.estado === 'ocupado' ? { estado: 'ok' } : r; usar(await A.ler()); if (d.problemas.length > antes) avisar('Alguns lançamentos precisam da sua decisão. Veja em Ajustes.'); else if (manual === true) avisar(r.estado === 'ok' ? 'Tudo atualizado com a planilha.' : r.msg || 'Outra aba já está sincronizando.'); }
    catch (e) { rede = { estado: 'erro', msg: 'Falha no aparelho: ' + e.message }; } finally { ocupado = false; }
    if (rede.estado === 'ok' && d.fila.length) agendar(); desenharComCalma();
  }
  const digitando = () => { const a = document.activeElement; return a && a !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && tela.contains(a); };
  /** Não redesenha enquanto a pessoa digita. */
  function desenharComCalma() { cabecalho(); if (digitando()) adiado = true; else desenhar(); }
  let tAviso; function avisar(t) { const a = $('#aviso'); a.textContent = t; a.classList.add('on'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('on'), 4500); }

  /* ---------- moldura ---------- */
  function cabecalho() {
    $('#turma').innerHTML = estado.turmas.map(t => `<option value="${esc(t.id)}"${turma && t.id === turma.id ? ' selected' : ''}>${esc(t.params.turma)} · ${esc(t.params.disciplina)} · ${esc(t.params.ano)}</option>`).join(''); $('#turma').hidden = !estado.turmas.length;
    const n = d.fila.length, p = d.problemas.length, off = navigator.onLine === false; let c = 'var(--bom)', t = 'Atualizado';
    if (!d.conexao) { c = 'var(--alerta)'; t = 'Não conectado'; } else if (p) { c = 'var(--crit)'; t = p + ' para resolver'; } else if (ocupado) { c = 'var(--alerta)'; t = 'Enviando…'; } else if (off) { c = 'var(--alerta)'; t = 'Sem internet'; } else if (rede.estado === 'rede') { c = 'var(--alerta)'; t = 'Sem conexão'; } else if (['chave', 'resposta', 'erro'].includes(rede.estado)) { c = 'var(--crit)'; t = 'Falha no envio'; }
    if (n && !ocupado && !p) t += ` · ${n} a enviar`;
    $('#estado').innerHTML = `<i style="--c:${c}"></i>${esc(t)}`; $('#estado').title = rede.msg || '';
    $('#menu').innerHTML = Object.keys(SECOES).map(k => `<button type="button" data-ir="${k}"${k === secao ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[k]}</svg>${SECOES[k]}</button>`).join('');
  }
  const selo = s => `<span class="selo ${{ 'Aprovado': 'ok', 'Abaixo da média': 'ruim', 'Em curso': 'meio' }[s] || ''}">${esc(s)}</span>`;
  const abasTri = () => `<div class="abas" role="group" aria-label="Trimestre">${TRI.map((t, i) => `<button type="button" data-tri="${i}" aria-pressed="${i === tri}">${t}</button>`).join('')}</div>`;
  function desenhar() {
    adiado = false; const y = window.scrollY; /* sempre com o estado mais novo */
    if (!turma && secao !== 'ajustes') tela.innerHTML = boasVindas(); else tela.innerHTML = { painel, chamada, notas, conteudo, diario, provas: telaProvas.html, alunos, ajustes }[secao]();
    window.scrollTo(0, y); const s = tela.querySelector('.dias [aria-pressed=true]'); if (s) s.parentNode.scrollLeft = s.offsetLeft - s.parentNode.clientWidth / 2;
  }
  const boasVindas = () => `<div class="cartao"><h1 class="sobe">Bem-vindo ao Diário Escolar</h1><p>Conecte o app à sua planilha uma vez, com internet. Depois ele funciona offline e envia os lançamentos quando a conexão voltar.</p>${conexao()}</div>`;

  /* ---------- painel ---------- */
  function painel() {
    const k = calc.kpi, p = turma.params, t = calc.tris, cart = (r, v, s) => `<div class="kpi"><span>${r}</span><b>${v}</b><small>${s}</small></div>`;
    const anual = k.completos > 0, pend = calc.alunos.filter(a => a.pendentes.length && turma.tris.some((x, i) => a.pendentes.some(q => q.tri === i) && x.dias.length && calc.tris[i].aproveitamento.some(v => v != null)));
    return `<div class="sobe"><h1>Painel · Turma ${esc(p.turma)}</h1><p class="mudo">${esc(p.disciplina)} · ${esc(p.serie)} · ${esc(p.ano)}${anual ? ' · números do ano só com quem tem nota nos 3 trimestres' : ''}${k.transferidos ? ` · ${k.transferidos} ${k.transferidos === 1 ? 'transferido, fora' : 'transferidos, fora'} dos números do ano` : ''}</p></div>
    ${(turma.avisos || []).map(a => `<div class="faixa">${esc(a)}</div>`).join('')}
    <div class="kpis">${t.map((x, i) => cart(`Média do ${TRI[i]}`, f1(x.media), x.media == null ? 'sem notas ainda' : `da turma (de ${fmt(x.max, 0)} pontos)`)).join('')}${cart('Média do ano', f1(k.mediaTurma), `pontos da turma (de ${fmt(calc.maxAno, 0)})`)}${cart('Aprovação', pct(k.taxa), `${k.aprovados} de ${k.completos} alunos`)}${cart('Reprovação', pct(k.completos ? k.abaixo / k.completos : null), `${k.abaixo} de ${k.completos} alunos`)}${cart('Abaixo da média', k.abaixo, `menos de ${fmt(p.media, 0)} pontos`)}${cart('Quase na média', k.quase, 'faltam até 2 pontos')}${cart('Frequência média', pct(k.freqMedia), 'das aulas dadas')}${cart('Frequência baixa', k.freqBaixa, `abaixo de ${pct(p.freqMin)}`)}${cart('Em atenção', k.atencao, 'nota e/ou frequência')}${k.emCurso ? cart('Em curso', k.emCurso, 'faltam notas') : cart('Matrícula parcial', k.parcial, 'fora de algum trimestre')}</div>
    <div class="grade2">
      <section class="cartao"><h2>Média da turma por trimestre</h2>${colunas({ titulo: 'Média da turma por trimestre', cats: TRI, series: [{ nome: 'Média', cor: 'var(--s1)', v: t.map(x => x.media) }], max: Math.max(...t.map(x => x.max), 1), fmt: f1, ref: p.media / 3, refNome: `Mínimo por trimestre (${f1(p.media / 3)})` })}</section>
      <section class="cartao"><h2>Quanto a turma acertou em cada avaliação</h2>${colunas({ titulo: 'Aproveitamento por avaliação', cats: TRI, series: N.CAMPOS.map((c, i) => ({ nome: NOMES[c], cor: `var(--s${i + 1})`, v: t.map(x => x.aproveitamento[i]) })), max: 1, fmt: pct })}</section>
      ${anual ? `<section class="cartao"><h2>Alunos por faixa de pontos no ano</h2>${colunas({ titulo: 'Alunos por faixa de pontos', cats: calc.faixas.map((f, i) => i === 4 ? `${fmt(f.de, 0)} ou mais` : `${fmt(f.de, 0)} a ${fmt(f.ate - .1)}`), series: [{ nome: 'Alunos', cor: 'var(--s1)', v: calc.faixas.map(f => f.n) }], fmt: v => fmt(v, 0) })}</section>
      <section class="cartao"><h2>Frequência e pontos no ano</h2>${dispersao({ alunos: calc.classificacao, media: p.media, freqMin: p.freqMin, maxAno: calc.maxAno })}</section>` : ''}
    </div>
    ${pend.length ? `<section class="cartao"><h2>Notas em branco (${pend.length} ${pend.length === 1 ? 'aluno' : 'alunos'})</h2><p class="mudo">Em branco é diferente de zero. Confira se falta lançar.</p>${pend.slice(0, 12).map(a => `<div><button class="nome" type="button" data-aluno="${esc(a.nome)}">${esc(a.nome)}</button> <span class="mudo">${a.pendentes.map(q => `${NOMES[q.campo]} (${TRI[q.tri]})`).join(', ')}</span></div>`).join('')}</section>` : ''}
    ${anual ? `<section class="cartao"><h2>Alunos em atenção</h2>${tabela(calc.atencao, true)}</section><section class="cartao"><h2>Classificação da turma</h2>${tabela(calc.classificacao)}</section>` : ''}`;
  }
  const tabela = (l, motivo) => !l.length ? '<p class="mudo">Nenhum aluno.</p>' : `<div class="rola"><table><thead><tr>${motivo ? '' : '<th>Pos.</th>'}<th class="e">Aluno</th><th>1º</th><th>2º</th><th>3º</th><th>Total</th><th>Faltam</th><th>Faltas</th><th>Freq.</th><th class="e">${motivo ? 'Motivo' : 'Situação'}</th></tr></thead><tbody>${l.map(a => `<tr>${motivo ? '' : `<td>${a.posicao || '–'}</td>`}<td class="e"><button class="nome" type="button" data-aluno="${esc(a.nome)}">${esc(a.nome)}</button></td>${a.tri.map(x => `<td>${f1(x)}</td>`).join('')}<td class="${a.notaBaixa ? 'baixo' : ''}">${f1(a.total)}</td><td>${a.falta ? f1(a.falta) : '–'}</td><td>${a.faltas}</td><td class="${a.freqBaixa ? 'baixo' : ''}">${pct(a.freq)}</td><td class="e">${motivo ? esc(a.motivo) : selo(a.situacao)}</td></tr>`).join('')}</tbody></table></div>`;

  /* ---------- chamada ---------- */
  const naChamada = () => turma.alunos.filter(a => a.tris[tri] && dia && N.noPeriodo(a, dia));
  function chamada() {
    const t = turma.tris[tri]; if (!t.dias.includes(dia)) dia = t.dias[t.dias.length - 1] || null;
    const l = naChamada(), n = dia ? l.filter(a => a.tris[tri].faltas.includes(dia)).length : 0;
    return `<div class="linha entre sobe"><h1>Chamada</h1>${abasTri()}</div>
    <section class="cartao"><div class="linha"><label class="campo">Nova aula<input type="date" id="novaData" value="${hoje()}"></label><button class="bt p" type="button" data-acao="novaAula" style="align-self:end">Adicionar aula</button></div></section>
    ${t.dias.length ? `<div class="dias" role="group" aria-label="Dia da aula">${t.dias.map(x => `<button type="button" data-dia="${x}" aria-pressed="${x === dia}"><b>${x.slice(8)}</b><small>${new Date(x + 'T12:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</small></button>`).join('')}</div>
    <div class="linha entre sobe"><p style="margin:0"><b>${dataBR(dia)}</b> · <span id="contagem">${contagem(l.length, n)}</span></p><button class="bt r" type="button" data-acao="removerAula">Remover aula</button></div>
    <p class="mudo">Todos começam presentes. Toque em quem faltou. Cada F vale ${turma.params.aulasDia} faltas.</p>
    <ul class="chamada">${l.map(a => { const f = a.tris[tri].faltas.includes(dia); return `<li><button type="button" data-falta="${esc(a.nome)}" aria-pressed="${f}"><b>${esc(a.nome)}</b><em>${f ? 'Faltou' : 'Presente'}</em></button></li>`; }).join('')}</ul>
    <section class="cartao" style="margin-top:14px"><label class="campo">Conteúdo da aula de ${dataBR(dia)}<textarea data-conteudo="${dia}" maxlength="1000">${esc(t.conteudo[dia] || '')}</textarea></label></section>` : '<p class="mudo">Nenhuma aula neste trimestre. Adicione a primeira acima.</p>'}`;
  }
  const contagem = (t, f) => `${t - f} ${t - f === 1 ? 'presente' : 'presentes'}, ${f} ${f === 1 ? 'falta' : 'faltas'}`;

  /* ---------- notas ---------- */
  function notas() {
    const t = turma.tris[tri], l = turma.alunos.filter(a => a.tris[tri] && (!a.saiu || t.dias.some(x => N.noPeriodo(a, x)) || N.totalTri(a.tris[tri]) != null));
    return `<div class="linha entre sobe"><h1>Notas</h1>${abasTri()}</div><p class="mudo">Use vírgula ou ponto. Campo vazio significa nota ainda não lançada.</p>
    <section class="cartao"><div class="rola"><table class="notas"><thead><tr><th class="e">Aluno</th>${N.CAMPOS.map(c => `<th>${NOMES[c]}<br><small>até ${fmt(t.pesos[c], 0)}</small></th>`).join('')}<th>Total</th></tr></thead><tbody>${l.map(a => `<tr data-linha="${esc(a.nome)}"><td class="e"><button class="nome" type="button" data-aluno="${esc(a.nome)}">${esc(a.nome)}</button>${a.saiu ? `<br><small class="mudo">Transferido em ${dataBR(a.saiu)}</small>` : ''}</td>${N.CAMPOS.map(c => `<td><input class="nota" inputmode="decimal" autocomplete="off" data-nota="${c}" aria-label="${NOMES[c]} de ${esc(a.nome)}" value="${a.tris[tri][c] == null ? '' : String(a.tris[tri][c]).replace('.', ',')}"></td>`).join('')}<td data-total>${total(a)}</td></tr>`).join('')}</tbody></table></div></section>`;
  }
  const total = a => { const v = N.totalTri(a.tris[tri]); return `<b class="${v != null && v < turma.params.media / 3 ? 'baixo' : ''}">${f1(v)}</b>`; };

  /* ---------- conteúdo ---------- */
  function conteudo() {
    const t = turma.tris[tri], datas = [...new Set([...t.dias, ...Object.keys(t.conteudo).filter(x => t.conteudo[x])])].sort();
    return `<div class="linha entre sobe"><h1>Conteúdo</h1>${abasTri()}</div><section class="cartao">${datas.length ? datas.map(x => `<label class="campo sobe">${dataBR(x)}${t.dias.includes(x) ? '' : ' · sem chamada'}<textarea style="min-height:52px" rows="1" data-conteudo="${x}" maxlength="1000">${esc(t.conteudo[x] || '')}</textarea></label>`).join('') : '<p class="mudo">Adicione uma aula em Chamada para registrar o conteúdo.</p>'}</section>`;
  }

  /* ---------- diário: folhas dos trimestres e consolidado ---------- */
  let parte = null; const folhaAtual = () => parte == null ? String(tri) : parte;
  function diario() {
    const f = folhaAtual(), c = f === 'c', p = !c || paisagem();
    /* margem 0: sem espaço para o navegador escrever data, título e endereço; a folha traz a própria margem */
    return `<style>@page{size:A4 ${p ? 'landscape' : 'portrait'};margin:0}</style><div class="linha entre sobe naoImprime"><h1>Diário</h1><div class="linha">${c ? `<div class="abas" role="group" aria-label="Posição da folha"><button type="button" data-folha="retrato" aria-pressed="${!p}">Retrato</button><button type="button" data-folha="paisagem" aria-pressed="${p}">Paisagem</button></div>` : ''}<button class="bt p" type="button" data-acao="salvarPDF">Salvar PDF</button><button class="bt" type="button" data-acao="imprimir">Imprimir</button></div></div>
    <div class="diario"><div class="partes naoImprime" role="group" aria-label="Folha do diário">${['1º trimestre', '2º trimestre', '3º trimestre', 'Consolidado'].map((n, i) => { const k = i === 3 ? 'c' : String(i); return `<button type="button" data-parte="${k}" aria-pressed="${k === f}">${n}</button>`; }).join('')}</div>
    <div class="papel"><p class="mudo naoImprime">Escola, professor, disciplina, turma, série e ano vêm de Ajustes.${c ? '' : ' Meses, aulas previstas e data vêm da planilha.'}</p>${c ? folhaConsolidado(p) : folhaTrimestre(+f)}</div></div>`;
  }
  const cabecalhoFolha = c => `<header><img src="brasao.jpg" width="213" height="271" alt="Brasão do Estado do Rio de Janeiro"><div><h2>${esc(c.titulo)}</h2>${c.cabecalho.map(x => `<p>${esc(x)}</p>`).join('')}</div></header>`;
  function folhaTrimestre(i) {
    const c = N.folhaTri(turma, calc, i), cols = c.cols.length ? c.cols : [''], cel = (x, k) => `<td class="${k}">${esc(x)}</td>`;
    return `<section class="folha deitada tri" style="--n:${Math.max(1, c.linhas.length)}">${cabecalhoFolha(c)}
    <div class="rola"><table class="mapa"><thead><tr><th class="e" colspan="2">${esc(c.trimestre)}</th><th colspan="${cols.length}">${esc(c.meses)}</th><th colspan="3">AVALIAÇÕES</th><th class="vira" rowspan="3"><span>TOTAL</span></th><th class="vira" rowspan="3"><span>FALTAS</span></th></tr>
    <tr><th rowspan="2">Nº</th><th class="e" rowspan="2">Aluno</th>${cols.map(x => `<th rowspan="2" class="${x ? 'd' : 'sep'}">${x}</th>`).join('')}<th>TRAB.</th><th>TESTE</th><th>PROVA</th></tr><tr>${c.maximos.map(x => `<th class="max">${x && `máx. ${x}`}</th>`).join('')}</tr></thead>
    <tbody>${c.linhas.map(l => `<tr>${cel(l.n, 'n')}${cel(l.nome, 'e')}${l.marcas.map((x, k) => cel(x, cols[k] ? 'd' : 'sep')).join('')}${l.notas.map(x => cel(x, 'v')).join('')}${cel(l.total, 'v t')}${cel(l.faltas, 'v')}</tr>`).join('')}</tbody></table></div>${c.linhas.length ? '' : '<p>Nenhum aluno neste trimestre.</p>'}</section>
    <section class="folha deitada tri"><table class="conteudos"><thead><tr class="topoFolha"><td colspan="2"><b>${esc(c.titulo)} - ${esc(c.trimestre)}</b><br>${esc(c.cabecalho.join('  -  '))}</td></tr><tr><th>DATA</th><th>CONTEÚDO PROGRAMÁTICO</th></tr></thead><tbody>${c.conteudo.map(([x, t]) => `<tr><td>${x}</td><td class="e">${esc(t)}</td></tr>`).join('')}</tbody><tbody class="fim"><tr><td colspan="2">${c.conteudo.length ? '' : '<p>Nenhuma aula neste trimestre.</p>'}<div class="rodape"><div><span>AULAS PREVISTAS: ${esc(c.previstas)}</span><span>AULAS DADAS: ${esc(c.dadas)}</span><span>DATA: ${esc(c.fim)}</span></div><div class="assina"><span>PROFESSOR:<i></i></span><span>DIREÇÃO:<i></i></span></div></div></td></tr></tbody><tfoot><tr><td colspan="2"></td></tr></tfoot></table></section>`;
  }
  function folhaConsolidado(p) {
    const c = N.consolidado(turma, calc);
    return `<section class="folha${p ? ' deitada' : ''}" style="--n:${Math.max(1, c.linhas.length)}">${cabecalhoFolha(c)}
    <div class="rola"><table><thead><tr>${c.colunas.map((x, i) => `<th class="${i === 1 ? 'e' : i > 1 && i < 7 ? 'vira' : ''}"><span>${esc(x)}</span></th>`).join('')}</tr></thead><tbody>${c.linhas.map(l => `<tr>${l.map((x, i) => `<td${i === 1 ? ' class="e"' : ''}>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${c.linhas.length ? '' : '<p>Nenhum aluno nesta turma.</p>'}</section>`;
  }
  const paisagem = () => pref('folha') === 'paisagem';
  const nomeArquivo = () => [folhaAtual() === 'c' ? 'Consolidado' : `Diário ${+folhaAtual() + 1}º trimestre`, turma.params.turma, turma.params.disciplina, turma.params.ano].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-');
  function baixar(blob, nome) { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }

  /* ---------- alunos ---------- */
  function alunos() {
    return `<div class="linha entre sobe"><h1>Alunos (${turma.alunos.length - calc.kpi.transferidos})</h1><button class="bt p" type="button" data-acao="novoAluno">Adicionar aluno</button>${turma.alunos.length ? '<button class="bt r" type="button" data-acao="removerAluno">Remover aluno</button>' : ''}</div><p class="mudo">Toque no nome para ver a ficha, corrigir o nome ou registrar entrada e saída.</p><label class="campo sobe">Buscar<input type="search" id="busca" value="${esc(busca)}"></label><section class="cartao" id="lista">${listaAlunos()}</section>`;
  }
  const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const listaAlunos = () => tabela(calc.alunos.filter(a => semAcento(a.nome).includes(semAcento(busca))));
  function abrirAluno(nome) {
    const a = calc.alunos.find(x => x.nome === nome), o = turma.alunos.find(x => x.nome === nome); if (!a) return;
    janela.innerHTML = `<div class="linha entre sobe"><h1 style="font-size:19px">${esc(a.nome)}</h1><button class="bt" type="button" data-acao="fechar">Fechar</button></div>
    <p>${selo(a.situacao)} ${a.freqBaixa ? '<span class="selo ruim">Frequência baixa</span>' : ''} ${a.posicao ? `<span class="mudo">${a.posicao}º lugar na turma</span>` : ''}</p>
    <div class="kpis"><div class="kpi"><span>Total</span><b>${f1(a.total)}</b><small>${a.falta ? `faltam ${f1(a.falta)} para a média` : a.total == null ? 'sem notas' : 'atingiu a média'}</small></div><div class="kpi"><span>Frequência</span><b>${pct(a.freq)}</b><small>${a.faltas} faltas em ${a.cursadas} aulas</small></div><div class="kpi"><span>Evolução</span><b>${a.evolucao == null ? '–' : (a.evolucao > 0 ? '+' : '') + f1(a.evolucao)}</b><small>do 1º para o 3º tri</small></div></div>
    <h2>Aluno e média da turma</h2>${colunas({ titulo: 'Aluno e média da turma', cats: TRI, series: [{ nome: 'Aluno', cor: 'var(--s1)', v: a.tri }, { nome: 'Média da turma', cor: 'var(--s3)', v: calc.tris.map(t => t.media) }], max: Math.max(...calc.tris.map(t => t.max), 1), fmt: f1 })}
    <div class="rola sobe"><table><thead><tr><th class="e">Trimestre</th>${N.CAMPOS.map(c => `<th>${NOMES[c]}</th>`).join('')}<th>Total</th><th class="e">Dias de falta</th></tr></thead><tbody>${o.tris.map((t, i) => `<tr><td class="e">${TRI[i]}</td>${t ? N.CAMPOS.map(c => `<td>${f1(t[c])}</td>`).join('') + `<td><b>${f1(a.tri[i])}</b></td><td class="e">${t.faltas.slice().sort().map(x => x.slice(8) + '/' + x.slice(5, 7)).join(', ') || 'nenhum'}</td>` : '<td colspan="5" class="mudo">Fora da lista deste trimestre</td>'}</tr>`).join('')}</tbody></table></div>
    <h2>Entrada e saída</h2><p class="mudo">Deixe a entrada em branco se o aluno está desde o início, e a saída em branco se ele continua na turma. Os dois dias contam como dias de aula do aluno.</p>
    <div class="linha"><label class="campo">Entrou em<input type="date" name="entrou" value="${esc(a.entrou || '')}"></label><label class="campo">Saiu em (último dia)<input type="date" name="saiu" value="${esc(a.saiu || '')}"></label><button class="bt p" type="button" data-acao="salvarPeriodo" data-nome="${esc(nome)}" style="align-self:end">Salvar datas</button></div><p class="baixo" id="erroForm" role="alert"></p>
    <label class="campo sobe">Observações para o conselho<textarea data-obs="${esc(nome)}" maxlength="2000">${esc(a.obs)}</textarea></label>
    <div class="linha"><button class="bt" type="button" data-acao="renomear" data-nome="${esc(nome)}">Corrigir nome</button>${o.tris.some(t => !t) ? `<button class="bt" type="button" data-acao="matricular" data-nome="${esc(nome)}">Incluir nos trimestres que faltam</button>` : ''}<button class="bt r" type="button" data-acao="removerAluno" data-nome="${esc(nome)}">Remover aluno</button></div>`;
    if (!janela.open) janela.showModal();
  }
  const qtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`, oQueTem = l => [l.notas && qtd(l.notas, 'nota', 'notas'), l.faltas && qtd(l.faltas, 'dia de falta', 'dias de falta')].filter(Boolean).join(' e ');
  /** Duas saídas: registrar que saiu (guarda tudo) ou apagar de vez. */
  function janelaRemover(nome) {
    const a = turma.alunos.find(x => x.nome === nome), l = a && N.lancados(a);
    formulario(`<div class="linha entre sobe"><h1>Remover aluno</h1><button class="bt" type="button" data-acao="fechar">Cancelar</button></div><label class="campo sobe">Qual aluno?<select id="quem"><option value="">Escolha o aluno</option>${turma.alunos.map(x => `<option value="${esc(x.nome)}"${x === a ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>${a ? `
    <section class="cartao"><h2>Saiu da turma</h2>${a.saiu ? `<p>A saída já está registrada em ${dataBR(a.saiu)}. Notas e faltas continuam guardadas.</p>` : `<p class="mudo">Some da chamada depois do último dia e fica fora da média do ano. Notas e faltas continuam guardadas.</p><div class="linha"><label class="campo">Último dia na turma<input type="date" name="saiu" value="${hoje()}"></label><button class="bt p" type="button" data-acao="registrarSaida" data-nome="${esc(nome)}" style="align-self:end">Registrar saída</button></div>`}<p class="baixo" id="erroForm" role="alert"></p></section>
    <section class="cartao"><h2>Apagar de vez</h2><p class="mudo">${l.soma ? `Apaga também ${oQueTem(l)}, e as médias da turma mudam.` : 'Este aluno não tem nota nem falta.'} Não dá para desfazer pelo app.</p><button class="bt r" type="button" data-acao="excluirAluno" data-nome="${esc(nome)}">Apagar aluno</button></section>` : ''}`);
  }
  function formulario(html) { janela.innerHTML = html; if (!janela.open) janela.showModal(); }

  /* ---------- ajustes ---------- */
  const conexao = () => `<label class="campo sobe">Código de conexão<input id="codigo" type="password" autocomplete="off" spellcheck="false" placeholder="Cole aqui o código"></label><button class="bt p" type="button" data-acao="conectar">Conectar</button><p class="mudo" style="margin-top:10px">Na planilha, abra o menu Diário App e escolha Ver código de conexão.</p>`;
  const descreve = o => { const q = o.aluno || o.nome || (o.params && o.params.turma) || ''; return [{ nota: NOMES[o.campo], falta: 'Chamada', dia: 'Aula', conteudo: 'Conteúdo', obs: 'Observação', param: 'Dados da turma', peso: 'Pontuação máxima', aluno: 'Novo aluno', periodo: o.campo === 'saiu' ? 'Data de saída' : 'Data de entrada', excluir: 'Apagar aluno', renomear: 'Nome', turma: 'Nova turma' }[o.tipo], q, o.tri != null ? TRI[o.tri] : '', o.data ? dataBR(o.data) : ''].filter(Boolean).join(' · '); };
  const mostra = (o, v) => o.tipo === 'excluir' ? v || 'apagar o aluno' : o.tipo === 'falta' ? (v ? 'Faltou' : 'Presente') : v == null || v === '' ? 'em branco' : o.tipo === 'periodo' ? dataBR(String(v)) : typeof v === 'number' ? fmt(v, 0) : typeof v === 'boolean' ? (v ? 'adicionar' : 'remover') : String(v);
  function ajustes() {
    const p = turma && turma.params, campo = (k, r, t = 'text') => `<label class="campo">${r}<input data-param="${k}" type="${t}" ${t === 'number' ? 'step="any"' : 'maxlength="200"'} value="${esc(k === 'freqMin' ? Math.round(p[k] * 100) : p[k])}"></label>`;
    return `<h1 class="sobe">Ajustes</h1>
    ${d.problemas.length ? `<section class="cartao"><h2>Precisam da sua decisão (${d.problemas.length})</h2>${d.problemas.map(x => `<div class="faixa" style="--c:var(--crit)"><b>${esc(descreve(x.op))}</b><p>${x.estado === 'conflito' ? `A planilha mudou depois da sua última leitura.<br>Na planilha: <b>${esc(mostra(x.op, x.atual))}</b><br>No app: <b>${esc(mostra(x.op, x.op.valor))}</b>` : `Não foi gravado: ${esc(x.msg)}`}</p><div class="linha"><button class="bt" type="button" data-resolver="${esc(x.op.id)}" data-como="planilha">${x.estado === 'conflito' ? 'Manter o da planilha' : 'Descartar'}</button><button class="bt p" type="button" data-resolver="${esc(x.op.id)}" data-como="app">${x.estado === 'conflito' ? 'Usar o do app' : 'Tentar de novo'}</button></div></div>`).join('')}</section>` : ''}
    <section class="cartao"><h2>Planilha</h2>${d.conexao ? `<p>${d.ultima ? 'Última atualização: ' + new Date(d.ultima).toLocaleString('pt-BR') : 'Ainda não atualizou.'}<br>${d.fila.length ? `${d.fila.length} ${d.fila.length === 1 ? 'lançamento guardado' : 'lançamentos guardados'} no aparelho, a enviar.` : 'Nada a enviar.'}</p>${rede.msg ? `<div class="faixa">${esc(rede.msg)}</div>` : ''}<div class="linha"><button class="bt p" type="button" data-acao="sincronizar"${ocupado ? ' disabled' : ''}>Atualizar agora</button>${turma && /^https:\/\/docs\.google\.com\//.test(turma.url || '') ? `<a class="bt" style="text-decoration:none;color:inherit" target="_blank" rel="noopener" href="${esc(turma.url)}">Abrir planilha</a>` : ''}<button class="bt r" type="button" data-acao="desconectar">Desconectar</button></div>` : conexao()}</section>
    ${turma ? `<section class="cartao"><h2>Dados da turma ${esc(p.turma)}</h2><div class="form">${campo('turma', 'Turma')}${campo('disciplina', 'Disciplina')}${campo('serie', 'Série')}${campo('ano', 'Ano', 'number')}${campo('professor', 'Professor')}${campo('escola', 'Escola')}${campo('media', 'Média do ano (pontos)', 'number')}${campo('freqMin', 'Frequência mínima (%)', 'number')}${campo('aulasDia', 'Aulas por dia', 'number')}</div><h2>Pontuação máxima</h2>${pesos(turma.tris.map(t => t.pesos), 'data-peso')}</section>` : ''}
    <section class="cartao"><h2>Turmas</h2><p class="mudo">Cada turma nova ganha uma planilha própria no seu Google Drive. Se estiver sem internet, ela é criada quando a conexão voltar.</p><button class="bt p" type="button" data-acao="novaTurma">Nova turma</button></section>
    <section class="cartao"><h2>Cópia de segurança</h2><p class="mudo">O arquivo contém nomes e notas. Guarde em local seguro.</p><div class="linha"><button class="bt" type="button" data-acao="exportar">Salvar cópia</button><button class="bt" type="button" data-acao="importar">Restaurar cópia</button><input type="file" id="arquivo" accept="application/json,.json" hidden></div></section>`;
  }
  const pesos = (l, attr) => `<div class="rola"><table><thead><tr><th class="e">Trimestre</th>${N.CAMPOS.map(c => `<th>${NOMES[c]}</th>`).join('')}</tr></thead><tbody>${l.map((t, i) => `<tr><td class="e">${TRI[i]}</td>${N.CAMPOS.map(c => `<td><input class="nota" inputmode="decimal" ${attr}="${c}" data-t="${i}" aria-label="${NOMES[c]} do ${TRI[i]}" value="${String(t[c]).replace('.', ',')}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  function novaTurma() {
    const p = turma ? turma.params : { escola: '', professor: '', disciplina: '', serie: '', ano: new Date().getFullYear(), media: 15, freqMin: .75, aulasDia: 3 }, c = (k, r, v, t = 'text') => `<label class="campo">${r}<input name="${k}" type="${t}" ${t === 'number' ? 'step="any"' : 'maxlength="200"'} value="${esc(v)}"></label>`;
    formulario(`<div class="linha entre sobe"><h1>Nova turma</h1><button class="bt" type="button" data-acao="fechar">Cancelar</button></div><div class="form">${c('turma', 'Turma', '')}${c('disciplina', 'Disciplina', p.disciplina)}${c('serie', 'Série', p.serie)}${c('ano', 'Ano', Math.max(p.ano, new Date().getFullYear()), 'number')}${c('professor', 'Professor', p.professor)}${c('escola', 'Escola', p.escola)}${c('media', 'Média do ano (pontos)', p.media, 'number')}${c('freqMin', 'Frequência mínima (%)', Math.round(p.freqMin * 100), 'number')}${c('aulasDia', 'Aulas por dia', p.aulasDia, 'number')}<label class="campo larga">Alunos (um nome por linha, até 45)<textarea name="alunos" rows="8"></textarea></label></div><h2>Pontuação máxima</h2>${pesos([0, 1, 2].map(() => ({ trab: 3, teste: 2, prova: 5 })), 'data-np')}<p class="baixo" id="erroForm" role="alert"></p><button class="bt p" type="button" data-acao="salvarTurma">Criar turma</button>`);
  }
  const LIMITES = { ano: [2000, 2100, 'Ano'], media: [0, 100, 'Média'], freqMin: [0, 1, 'Frequência mínima'], aulasDia: [1, 10, 'Aulas por dia'] };
  function lerParam(k, txt) { if (!LIMITES[k]) return String(txt).trim(); let v = Number(String(txt).replace(',', '.')); if (String(txt).trim() === '') v = NaN; if (k === 'freqMin') v /= 100; return v >= LIMITES[k][0] && v <= LIMITES[k][1] && (!['ano', 'aulasDia'].includes(k) || Number.isInteger(v)) ? v : undefined; }

  /** Data de um campo da janela: vazio vira null; incompleta ou fora de 2000 a 2100 vira undefined. */
  function lerData(nome) { const i = janela.querySelector(`[name=${nome}]`); return i.validity.badInput ? undefined : !i.value ? null : /^20\d{2}-\d{2}-\d{2}$/.test(i.value) ? i.value : undefined; }

  /* ---------- ações ---------- */
  const acoes = {
    fechar: () => janela.close(), sincronizar: () => sincronizar(true), novaTurma,
    async conectar() {
      const c = A.lerCodigo($('#codigo').value); if (!c) return avisar('Código inválido. Copie de novo o texto inteiro da planilha.');
      usar(await A.mutar(() => ({ conexao: c }))); rede = { estado: 'parado' }; if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); avisar('Conectando…'); desenhar(); await sincronizar(true); telaProvas.sincronizar();
    },
    async desconectar() { if (!confirm(d.fila.length ? `Há ${d.fila.length} lançamento(s) ainda não enviado(s). Eles continuam neste aparelho. Desconectar mesmo assim?` : 'Desconectar este aparelho da planilha? Os dados já baixados continuam aqui.')) return; usar(await A.mutar(() => ({ conexao: null }))); rede = { estado: 'parado' }; cabecalho(); desenhar(); },
    async novaAula() {
      const x = $('#novaData').value; if (!/^\d{4}-\d{2}-\d{2}$/.test(x)) return avisar('Escolha a data da aula.');
      const j = turma.tris.findIndex(t => t.dias.includes(x)); if (j >= 0) { tri = j; dia = x; desenhar(); return avisar(`Essa aula já existe no ${TRI[j]}.`); }
      if (Number(x.slice(0, 4)) !== turma.params.ano && !confirm(`A data é de ${x.slice(0, 4)}, mas a turma é de ${turma.params.ano}. Adicionar assim mesmo?`)) return; dia = x; await lancar({ tipo: 'dia', tri, data: x, valor: true });
    },
    async removerAula() { const n = turma.alunos.filter(a => a.tris[tri] && a.tris[tri].faltas.includes(dia)).length; if (!confirm(`Remover a aula de ${dataBR(dia)}${n ? ` e as ${n} faltas lançadas nela` : ''}? O conteúdo escrito é mantido.`)) return; const x = dia; dia = null; await lancar({ tipo: 'dia', tri, data: x, valor: false, faltas: n }); },
    novoAluno: () => formulario(`<div class="linha entre sobe"><h1>Adicionar aluno</h1><button class="bt" type="button" data-acao="fechar">Cancelar</button></div><label class="campo sobe">Nome completo<input name="nome" maxlength="120" autocomplete="off"></label><p>Em quais trimestres?</p>${TRI.map((t, i) => `<label style="display:block;padding:8px 0"><input type="checkbox" name="t${i}"${i >= tri ? ' checked' : ''}>${t}</label>`).join('')}<label class="campo" style="margin-top:10px">Entrou em<input type="date" name="entrou" value="${turma.tris.some(t => t.dias.length) ? hoje() : ''}"></label><p class="mudo">As aulas antes desta data não contam na frequência. Apague a data se o aluno está desde o início.</p><p class="baixo" id="erroForm" role="alert"></p><button class="bt p" type="button" data-acao="salvarAluno">Adicionar</button>`),
    async salvarAluno() { const nome = janela.querySelector('[name=nome]').value.trim().toUpperCase(), tris = [0, 1, 2].filter(i => janela.querySelector(`[name=t${i}]`).checked), entrou = lerData('entrou'), e = !nome ? 'Escreva o nome.' : !tris.length ? 'Escolha ao menos um trimestre.' : turma.alunos.some(a => a.nome === nome) ? 'Já existe um aluno com esse nome.' : turma.alunos.length >= 45 ? 'A turma chegou ao limite de 45 alunos.' : entrou === undefined ? 'Confira a data de entrada.' : ''; if (e) return void ($('#erroForm').textContent = e); janela.close(); await lancar({ tipo: 'aluno', nome, tris, entrou }); },
    async salvarPeriodo(b) {
      const n = b.dataset.nome, a = turma.alunos.find(x => x.nome === n), v = { entrou: lerData('entrou'), saiu: lerData('saiu') };
      const e = v.entrou === undefined ? 'Confira a data de entrada.' : v.saiu === undefined ? 'Confira a data de saída.' : v.entrou && v.saiu && v.entrou > v.saiu ? 'A saída não pode ser antes da entrada.' : v.saiu && v.saiu > hoje() ? 'A data de saída ainda não chegou. Registre no dia em que o aluno sair.' : '';
      if (e) return void ($('#erroForm').textContent = e);
      const mudou = ['entrou', 'saiu'].filter(k => (a[k] || null) !== v[k]); if (!mudou.length) return avisar('As datas já estavam assim.');
      for (const k of mudou) await lancar({ tipo: 'periodo', aluno: n, campo: k, valor: v[k], anterior: a[k] || null }, true);
      const o = turma.alunos.find(x => x.nome === n), fora = o.tris.reduce((s, t) => s + (t ? t.faltas.filter(x => !N.noPeriodo(o, x)).length : 0), 0);
      avisar('Datas salvas.' + (fora ? ` ${fora === 1 ? '1 dia de falta fora do período deixa' : fora + ' dias de falta fora do período deixam'} de contar.` : '')); abrirAluno(n);
    },
    removerAluno: b => janelaRemover(b.dataset.nome || ''),
    async registrarSaida(b) {
      const n = b.dataset.nome, a = turma.alunos.find(x => x.nome === n), v = lerData('saiu'), e = !v ? 'Confira a data de saída.' : a.entrou && v < a.entrou ? 'A saída não pode ser antes da entrada.' : v > hoje() ? 'A data de saída ainda não chegou. Registre no dia em que o aluno sair.' : '';
      if (e) return void ($('#erroForm').textContent = e);
      janela.close(); await lancar({ tipo: 'periodo', aluno: n, campo: 'saiu', valor: v, anterior: a.saiu || null }); avisar(`Saída de ${n} registrada em ${dataBR(v)}.`);
    },
    async excluirAluno(b) {
      const n = b.dataset.nome, l = N.lancados(turma.alunos.find(x => x.nome === n));
      if (!confirm(`Apagar ${n} da turma ${turma.params.turma}?${l.soma ? ` ${oQueTem(l)} também ${l.soma === 1 ? 'será apagado' : 'serão apagados'}, no app e na planilha.` : ''} Não dá para desfazer pelo app.`)) return;
      janela.close(); await lancar({ tipo: 'excluir', aluno: n, lancados: l.soma }); avisar(`${n} foi apagado da turma.`);
    },
    async matricular(b) { const n = b.dataset.nome, a = turma.alunos.find(x => x.nome === n); await lancar({ tipo: 'aluno', nome: n, tris: [0, 1, 2].filter(i => !a.tris[i]) }); abrirAluno(n); },
    async renomear(b) { const n = b.dataset.nome, novo = (prompt('Nome correto:', n) || '').trim().toUpperCase(); if (!novo || novo === n) return; if (turma.alunos.some(a => a.nome === novo)) return avisar('Já existe um aluno com esse nome.'); await lancar({ tipo: 'renomear', aluno: n, valor: novo }); abrirAluno(novo); },
    async salvarTurma() {
      const v = k => janela.querySelector(`[name=${k}]`).value, p = {}; let e = '';
      ['escola', 'professor', 'disciplina', 'turma', 'serie', 'ano', 'media', 'freqMin', 'aulasDia'].forEach(k => { p[k] = lerParam(k, v(k)); if (p[k] === undefined) e = e || `Confira o campo ${LIMITES[k][2]}.`; }); if (!p.turma) e = 'Informe o nome da turma.';
      const nomes = [...new Set(v('alunos').split('\n').map(s => s.replace(/\s+/g, ' ').trim().toUpperCase()).filter(Boolean))]; if (nomes.length > 45) e = `São ${nomes.length} nomes. O limite é de 45 por turma.`;
      const ps = [{}, {}, {}]; janela.querySelectorAll('[data-np]').forEach(i => { const n = N.lerNota(i.value, 100); if (n == null) e = e || 'Confira as pontuações máximas.'; ps[i.dataset.t][i.dataset.np] = n; }); if (e) return void ($('#erroForm').textContent = e);
      const id = 'turma-' + N.novoId(); pref('turma', id); janela.close(); secao = 'painel'; await lancar({ tipo: 'turma', turma: id, params: p, pesos: ps, alunos: nomes }); avisar('Turma criada no aparelho. A planilha dela será criada no envio.');
    },
    exportar: () => baixar(new Blob([JSON.stringify({ formato: 'diario-escolar', versao: 1, base: d.base, fila: d.fila, problemas: d.problemas })], { type: 'application/json' }), `diario-copia-${hoje()}.json`),
    async salvarPDF() { const f = folhaAtual(), nome = nomeArquivo() + '.pdf', r = await fetch('brasao.jpg'); if (!r.ok) throw new Error('não encontrei o brasão. Abra o app com internet uma vez.'); const b = new Uint8Array(await r.arrayBuffer()), t = [213, 271]; baixar(new Blob([f === 'c' ? window.PDF.consolidado(N.consolidado(turma, calc), b, t, paisagem()) : window.PDF.trimestre(N.folhaTri(turma, calc, +f), b, t)], { type: 'application/pdf' }), nome); avisar(`PDF salvo: ${nome}`); },
    imprimir() { const t = document.title; document.title = nomeArquivo(); addEventListener('afterprint', () => { document.title = t; }, { once: true }); window.print(); },
    importar: () => $('#arquivo').click()
  };
  const telaProvas = window.criarTelaProvas({ esc, avisar, formulario, janela, tela, pref, baixar, hoje, dataBR, novoId: N.novoId, turma: () => turma, conexao: () => d && d.conexao, desenhar: () => { if (secao === 'provas') desenhar(); }, redesenhar: () => { if (secao === 'provas' && turma && !digitando()) desenhar(); else if (secao === 'provas') adiado = true; } });
  Object.assign(acoes, telaProvas.acoes);
  document.addEventListener('click', async e => {
    const b = e.target.closest('button,[data-aluno]'); if (!b) return; const s = b.dataset;
    try {
      if (s.ir) { secao = s.ir; cabecalho(); desenhar(); window.scrollTo(0, 0); tela.focus({ preventScroll: true }); }
      else if (s.parte) { parte = s.parte; desenhar(); tela.querySelector(`[data-parte="${s.parte}"]`).focus(); }
      else if (s.folha) { pref('folha', s.folha); desenhar(); tela.querySelector(`[data-folha=${s.folha}]`).focus(); }
      else if (s.tri) { tri = +s.tri; dia = null; desenhar(); } else if (s.dia) { dia = s.dia; desenhar(); }
      else if (s.falta) { b.disabled = true; const a = turma.alunos.find(x => x.nome === s.falta), f = !a.tris[tri].faltas.includes(dia); try { await lancar({ tipo: 'falta', tri, aluno: s.falta, data: dia, valor: f, anterior: !f }, true); } finally { b.disabled = false; } if (!b.isConnected) return desenhar(); b.setAttribute('aria-pressed', f); b.lastElementChild.textContent = f ? 'Faltou' : 'Presente'; const l = naChamada(); $('#contagem').textContent = contagem(l.length, l.filter(x => x.tris[tri].faltas.includes(dia)).length); }
      else if (s.resolver) { const x = d.problemas.find(p => p.op.id === s.resolver); usar(await A.mutar(y => { const op = Object.assign({}, x.op, { id: N.novoId(), incerto: undefined }); if (x.estado === 'conflito') { op.anterior = x.atual; op.faltas = 99; op.lancados = 9999; } return { problemas: y.problemas.filter(p => p.op.id !== s.resolver), fila: s.como === 'app' ? N.enfileirar(y.fila, op) : y.fila }; })); cabecalho(); desenhar(); agendar(300); }
      else if (s.acao) await acoes[s.acao](b); else if (s.aluno) abrirAluno(s.aluno); else if (b.id === 'estado') { secao = 'ajustes'; cabecalho(); desenhar(); window.scrollTo(0, 0); }
    } catch (err) { console.error(err); avisar('Algo deu errado: ' + err.message); }
  });
  document.addEventListener('change', async e => {
    const i = e.target, s = i.dataset; const ruim = m => { i.setAttribute('aria-invalid', 'true'); avisar(m); }, bom = () => i.removeAttribute('aria-invalid');
    try {
      if (i.id === 'turma') { pref('turma', i.value); usar(d); dia = null; escolherTri(); cabecalho(); desenhar(); }
      else if (i.id === 'quem') { janelaRemover(i.value); $('#quem').focus(); }
      else if (s.nota) { const nome = i.closest('tr').dataset.linha, a = turma.alunos.find(x => x.nome === nome), max = turma.tris[tri].pesos[s.nota], v = N.lerNota(i.value, max); if (v === undefined) return ruim(`Nota inválida: use de 0 a ${fmt(max, 0)}, com até 2 casas. Não foi salva.`); bom(); const ant = a.tris[tri][s.nota]; if (ant !== v) await lancar({ tipo: 'nota', aluno: nome, tri, campo: s.nota, valor: v, anterior: ant }, true); i.value = v == null ? '' : String(v).replace('.', ','); i.closest('tr').querySelector('[data-total]').innerHTML = total(turma.alunos.find(x => x.nome === nome)); }
      else if (s.conteudo) { const ant = turma.tris[tri].conteudo[s.conteudo] || '', v = i.value.replace(/\s*\n\s*/g, ' ').trim(); if (v !== ant) await lancar({ tipo: 'conteudo', tri, data: s.conteudo, valor: v, anterior: ant }, true); }
      else if (s.obs) { const a = turma.alunos.find(x => x.nome === s.obs), v = i.value.replace(/\r/g, '').trim(); if (v !== (a.obs || '')) await lancar({ tipo: 'obs', aluno: s.obs, valor: v, anterior: a.obs || '' }, true); }
      else if (s.param) { const v = lerParam(s.param, i.value), ant = turma.params[s.param]; if (v === undefined || (s.param === 'turma' && !v)) return ruim('Valor inválido. Não foi salvo.'); bom(); if (v !== ant) await lancar({ tipo: 'param', campo: s.param, valor: v, anterior: ant }, true); }
      else if (s.peso) { const t = +s.t, v = N.lerNota(i.value, 100), ant = turma.tris[t].pesos[s.peso]; if (v == null) return ruim('Pontuação inválida. Não foi salva.'); const alta = turma.alunos.find(a => a.tris[t] && a.tris[t][s.peso] > v); if (alta) return ruim(`${alta.nome} tem nota maior que ${fmt(v, 0)}. Não foi salva.`); bom(); if (v !== ant) await lancar({ tipo: 'peso', tri: t, campo: s.peso, valor: v, anterior: ant }, true); }
      else if (i.id === 'arquivo' && i.files[0]) { const j = JSON.parse(await i.files[0].text()); i.value = ''; if (j.formato !== 'diario-escolar' || !j.base || !Array.isArray(j.base.turmas) || !Array.isArray(j.fila)) return avisar('Este arquivo não é uma cópia do diário.'); if (!confirm('Substituir os dados deste aparelho pelos da cópia? A planilha não muda, mas lançamentos ainda não enviados daqui serão trocados pelos da cópia.')) return; N.montar(j.base, j.fila).turmas.forEach(N.calcular); usar(await A.mutar(() => ({ base: j.base, fila: j.fila, problemas: j.problemas || [] }))); escolherTri(); cabecalho(); desenhar(); avisar('Cópia restaurada.'); agendar(); }
      if (!i.isConnected && !digitando()) desenhar(); // a pessoa já trocou de tela enquanto salvava
    } catch (err) { console.error(err); avisar('Algo deu errado: ' + err.message); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'busca') { busca = e.target.value; $('#lista').innerHTML = listaAlunos(); } });
  document.addEventListener('focusout', () => setTimeout(() => { if (adiado && !digitando()) desenhar(); }, 0));
  document.addEventListener('keydown', e => { if (e.key !== 'Enter' || !e.target.matches('.nota[data-nota]')) return; e.preventDefault(); const l = [...tela.querySelectorAll(`[data-nota="${e.target.dataset.nota}"]`)], p = l[l.indexOf(e.target) + (e.shiftKey ? -1 : 1)]; if (p) { p.focus(); p.select(); } else e.target.blur(); });
  const dica = $('#dica'); document.addEventListener('pointermove', e => { const a = e.target.closest && e.target.closest('[data-dica]'); dica.hidden = !a; if (a) { dica.textContent = a.dataset.dica; dica.style.left = Math.max(8, Math.min(e.clientX + 12, innerWidth - dica.offsetWidth - 8)) + 'px'; dica.style.top = Math.max(8, e.clientY - 40) + 'px'; } });
  janela.addEventListener('close', () => desenhar());
  function escolherTri() { if (!turma) return; const u = turma.tris.map((t, i) => t.dias.length ? i : -1).filter(i => i >= 0); tri = u.length ? Math.max(...u) : 0; }

  /* ---------- início ---------- */
  A.aoMudar(async () => { usar(await A.ler()); desenharComCalma(); });
  addEventListener('online', () => agendar(500)); addEventListener('offline', () => cabecalho());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) agendar(500); }); setInterval(() => { if (d && d.fila.length && !document.hidden) sincronizar(); }, 60000);
  (async () => {
    try { usar(await A.ler()); } catch (e) { tela.innerHTML = '<div class="cartao"><h1>Não consegui abrir os dados neste navegador</h1><p>A navegação anônima e alguns bloqueios impedem o app de guardar dados. Abra em uma janela normal.</p></div>'; console.error(e); return; }
    escolherTri(); cabecalho(); desenhar(); if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.error('Modo offline indisponível:', e)); sincronizar();
  })();
})();
