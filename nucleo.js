/* Regras do diário: cálculos, lançamentos, fila e conflitos. Sem tela e sem rede, para poder ser testado. */
(function (raiz, fabrica) { if (typeof module === 'object') module.exports = fabrica(); else raiz.Nucleo = fabrica(); })(this, function () {
  'use strict';
  const CAMPOS = ['trab', 'teste', 'prova'];
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const eh = v => typeof v === 'number' && isFinite(v);
  const copia = o => JSON.parse(JSON.stringify(o));
  const novoId = () => (Date.now().toString(36) + '-' + Array.from({ length: 4 }, () => Math.floor(Math.random() * 1e9).toString(36)).join('')).slice(0, 50);

  function totalTri(t) { if (!t) return null; const v = CAMPOS.map(c => t[c]).filter(eh); return v.length ? r2(v.reduce((a, b) => a + b, 0)) : null; }
  /** Período do aluno na turma, com os dois dias incluídos. Sem data de entrada: desde o início. Sem data de saída: continua. */
  const noPeriodo = (a, dia) => (!a.entrou || dia >= a.entrou) && (!a.saiu || dia <= a.saiu);
  const media = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;

  /** Mesmas contas da aba BASE_ALUNOS e do PAINEL. */
  function calcular(turma) {
    const p = turma.params, maxTri = turma.tris.map(t => CAMPOS.reduce((s, c) => s + (t.pesos[c] || 0), 0)), maxAno = r2(maxTri.reduce((a, b) => a + b, 0));
    const aulas = turma.tris.map(t => t.dias.length * p.aulasDia);
    const alunos = turma.alunos.map((a, ordem) => {
      const saiu = !!a.saiu, conta = d => noPeriodo(a, d);
      const tri = a.tris.map(totalTri), comNota = tri.filter(eh), mat = a.tris.filter(Boolean).length;
      const total = comNota.length ? r2(comNota.reduce((x, y) => x + y, 0)) : null;
      const faltas = a.tris.reduce((s, t) => s + (t ? t.faltas.filter(conta).length : 0), 0) * p.aulasDia;
      const cursadas = a.tris.reduce((s, t, i) => s + (t ? turma.tris[i].dias.filter(conta).length : 0), 0) * p.aulasDia;
      const freq = cursadas ? 1 - faltas / cursadas : null, completo = !saiu && comNota.length === 3;
      const situacao = saiu ? 'Transferido' : mat < 3 ? 'Matrícula parcial' : !completo ? 'Em curso' : total >= p.media ? 'Aprovado' : 'Abaixo da média';
      const notaBaixa = completo && total < p.media, freqBaixa = !saiu && freq != null && freq < p.freqMin;
      const pendentes = []; if (!saiu) a.tris.forEach((t, i) => { if (t) CAMPOS.forEach(c => { if (!eh(t[c]) && turma.tris[i].pesos[c] > 0) pendentes.push({ tri: i, campo: c }); }); });
      return { nome: a.nome, obs: a.obs || '', entrou: a.entrou || null, saiu: a.saiu || null, ordem, tri, total, faltas, cursadas, freq, completo, situacao, notaBaixa, freqBaixa, pendentes,
        risco: completo && (notaBaixa || freqBaixa), falta: total == null || saiu ? null : Math.max(0, r2(p.media - total)), evolucao: completo ? r2(tri[2] - tri[0]) : null,
        motivo: !completo ? '' : notaBaixa && freqBaixa ? 'Nota e frequência' : notaBaixa ? 'Nota abaixo da média' : freqBaixa ? 'Frequência abaixo do mínimo' : '' };
    });
    const comp = alunos.filter(a => a.completo), ativos = alunos.filter(a => !a.saiu), class_ = comp.slice().sort((a, b) => b.total - a.total || a.ordem - b.ordem);
    class_.forEach((a, i) => { a.posicao = i + 1; });
    const conta = s => alunos.filter(a => a.situacao === s).length;
    const tris = turma.tris.map((t, i) => {
      const v = alunos.map(a => a.tri[i]).filter(eh), min = p.media / 3;
      return { media: media(v), maior: v.length ? Math.max(...v) : null, menor: v.length ? Math.min(...v) : null, n: v.length, naMedia: v.length ? v.filter(x => x >= min).length / v.length : null, minimo: min, max: maxTri[i], aulas: aulas[i],
        aproveitamento: CAMPOS.map(c => { const l = turma.alunos.map(a => a.tris[i] && a.tris[i][c]).filter(eh); return l.length && t.pesos[c] ? media(l) / t.pesos[c] : null; }) };
    });
    const passo = maxAno / 6, faixas = [[0, 2], [2, 3], [3, 4], [4, 5], [5, 7]].map(([a, b]) => ({ de: a * passo, ate: b * passo, n: comp.filter(x => x.total >= a * passo - 1e-9 && (b === 7 || x.total < b * passo - 1e-9)).length }));
    return { alunos, classificacao: class_, tris, maxAno, faixas,
      kpi: { mediaTurma: media(comp.map(a => a.total)), completos: comp.length, aprovados: conta('Aprovado'), taxa: comp.length ? conta('Aprovado') / comp.length : null, abaixo: conta('Abaixo da média'), emCurso: conta('Em curso'), parcial: conta('Matrícula parcial'), transferidos: conta('Transferido'),
        quase: alunos.filter(a => a.situacao === 'Abaixo da média' && a.falta <= 2).length, freqMedia: media((comp.length ? comp : ativos).map(a => a.freq).filter(eh)), freqBaixa: (comp.length ? comp : ativos).filter(a => a.freqBaixa).length, atencao: alunos.filter(a => a.risco).length },
      atencao: comp.filter(a => a.risco).sort((a, b) => a.total - b.total || b.ordem - a.ordem) };
  }

  /** Cabeçalho igual em todas as folhas do diário; pula o que estiver vazio. */
  const cabecalhoFolha = p => ({ titulo: `DIÁRIO DE CLASSE ${p.ano}`, cabecalho: [p.escola, p.professor && `PROFESSOR: ${p.professor}`, [p.disciplina && `DISCIPLINA: ${p.disciplina}`, `TURMA: ${p.turma}`].filter(Boolean).join('  '), p.serie].map(x => String(x || '').trim()).filter(Boolean) });
  /** Folha de um trimestre (1Trim, 2Trim, 3Trim), toda em texto. `meses`, `previstas` e `fim` são digitados na planilha e podem faltar. Em `cols`, '' separa os meses. */
  function folhaTri(turma, calc, i) {
    const p = turma.params, t = turma.tris[i], cols = [], num = x => eh(x) ? x.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) : '', br = d => d.split('-').reverse().join('/');
    t.dias.forEach((x, k) => { if (k && x.slice(0, 7) !== t.dias[k - 1].slice(0, 7)) cols.push(''); cols.push(x); });
    return Object.assign(cabecalhoFolha(p), { trimestre: `${i + 1}º TRIMESTRE`, meses: t.meses || '', cols: cols.map(d => d.slice(8)), maximos: CAMPOS.map(c => eh(t.pesos[c]) ? t.pesos[c].toLocaleString('pt-BR') : ''),
      linhas: turma.alunos.filter(a => a.tris[i]).map((a, k) => { const m = a.tris[i]; return { n: String(k + 1), nome: a.nome, marcas: cols.map(d => d && m.faltas.includes(d) ? 'F' : ''), notas: CAMPOS.map(c => num(m[c])), total: num(totalTri(m)), faltas: String(m.faltas.filter(d => noPeriodo(a, d)).length * p.aulasDia) }; }),
      conteudo: [...new Set([...t.dias, ...Object.keys(t.conteudo).filter(d => t.conteudo[d])])].sort().map(d => [br(d), t.conteudo[d] || '']), previstas: t.previstas || '', dadas: String(calc.tris[i].aulas), fim: t.fim || '' });
  }
  /** Folha CONSOLIDADO da planilha: mesmo cabeçalho, mesmas colunas e "Reprovado" no lugar de "Abaixo da média". Tudo em texto, igual na tela, no papel e no PDF. */
  function consolidado(turma, calc) {
    const p = turma.params, um = x => x == null ? '' : x.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return { ...cabecalhoFolha(p),
      colunas: ['Nº', 'Aluno', '1Trim', '2Trim', '3Trim', 'Total', 'Faltas', 'Situação'],
      linhas: calc.alunos.map((a, i) => [String(i + 1), a.nome, ...a.tri.map(um), um(a.total), String(a.faltas), a.situacao === 'Abaixo da média' ? 'Reprovado' : a.situacao]) };
  }

  /** Ordem alfabética sem acento, igual à do script (chaveNome_). */
  const chaveNome = n => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  const ordenar = l => l.map((a, i) => [chaveNome(a.nome), i, a]).sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1]).map(x => x[2]);
  const acha = (t, n) => t.alunos.find(a => a.nome === n);
  const matriculaVazia = () => ({ trab: null, teste: null, prova: null, faltas: [] });
  /** Quantas notas e faltas o aluno tem. A exclusão leva essa soma: se a planilha tiver mais, ninguém é apagado sem nova confirmação. */
  const lancados = a => { const r = { notas: 0, faltas: 0 }; a.tris.forEach(t => { if (t) { r.faltas += t.faltas.length; r.notas += CAMPOS.filter(c => t[c] != null).length; } }); r.soma = r.notas + r.faltas; return r; };
  /** Aplica um lançamento ao estado (altera o objeto recebido). Lançamentos sem alvo são ignorados. */
  function aplicar(estado, op) {
    if (op.tipo === 'turma') {
      if (!estado.turmas.some(t => t.id === op.turma)) estado.turmas.push({ id: op.turma, params: copia(op.params), local: true, avisos: [], tris: [0, 1, 2].map(i => ({ pesos: Object.assign({}, op.pesos[i]), dias: [], conteudo: {} })), alunos: op.alunos.map(n => ({ nome: n, obs: '', tris: [0, 1, 2].map(matriculaVazia) })) });
      return estado;
    }
    const t = estado.turmas.find(x => x.id === op.turma); if (!t || t.erro) return estado;
    const tri = op.tri != null ? t.tris[op.tri] : null, a = op.aluno ? acha(t, op.aluno) : null, m = a && op.tri != null ? a.tris[op.tri] : null;
    switch (op.tipo) {
      case 'nota': if (m) m[op.campo] = op.valor; break;
      case 'falta': if (m) { m.faltas = m.faltas.filter(d => d !== op.data); if (op.valor) m.faltas.push(op.data); } break;
      case 'dia':
        tri.dias = tri.dias.filter(d => d !== op.data); if (op.valor) { tri.dias.push(op.data); tri.dias.sort(); } else t.alunos.forEach(x => { if (x.tris[op.tri]) x.tris[op.tri].faltas = x.tris[op.tri].faltas.filter(d => d !== op.data); }); break;
      case 'conteudo': tri.conteudo[op.data] = op.valor; break;
      case 'obs': if (a) a.obs = op.valor; break;
      case 'param': t.params[op.campo] = op.valor; break;
      case 'peso': tri.pesos[op.campo] = op.valor; break;
      case 'aluno': { let n = acha(t, op.nome); if (!n) { n = { nome: op.nome, obs: '', entrou: op.entrou || null, saiu: null, tris: [null, null, null] }; t.alunos.push(n); } op.tris.forEach(i => { if (!n.tris[i]) n.tris[i] = matriculaVazia(); }); break; }
      case 'periodo': if (a) a[op.campo] = op.valor; break;
      case 'excluir': if (a && lancados(a).soma <= (op.lancados || 0)) t.alunos = t.alunos.filter(x => x !== a); break;
      case 'renomear': if (a && !acha(t, op.valor)) a.nome = op.valor; break;
    }
    return estado;
  }
  /** Estado visível = última leitura da planilha + tudo o que ainda não foi confirmado. */
  const montar = (base, fila) => { const e = fila.reduce(aplicar, copia(base || { turmas: [] })); e.turmas.forEach(t => { if (t.alunos) t.alunos = ordenar(t.alunos); }); return e; };
  const chave = o => [o.turma, o.tipo, o.aluno, o.tri, o.campo, o.data].join('|');
  const JUNTA = ['nota', 'falta', 'conteudo', 'obs', 'param', 'peso', 'periodo'];
  const igual = (a, b) => (a === '' || a == null ? null : a) === (b === '' || b == null ? null : b);
  /** Põe na fila. Se o mesmo dado já espera envio, junta os dois e mantém o valor original da planilha. */
  function enfileirar(fila, op) {
    fila = fila.slice();
    if (JUNTA.includes(op.tipo)) {
      const i = fila.findIndex(o => !o.enviando && !o.incerto && chave(o) === chave(op));
      if (i >= 0) {
        const barreira = fila.slice(i + 1).some(o => o.turma === op.turma && ['renomear', 'dia', 'excluir'].includes(o.tipo));
        if (!barreira) { const antes = fila[i].anterior; if (igual(antes, op.valor) || (op.tipo === 'falta' && !!antes === !!op.valor)) fila.splice(i, 1); else fila[i] = Object.assign({}, op, { anterior: antes }); return fila; }
      }
    }
    fila.push(op); return fila;
  }
  /** Trata a resposta da planilha: só sai da fila o que ela confirmou. */
  function receber(fila, enviados, resultados) {
    const r = new Map((resultados || []).map(x => [x.id, x])), ids = new Set(enviados.map(o => o.id)), problemas = [];
    const resta = fila.filter(o => {
      if (!ids.has(o.id)) return true; const x = r.get(o.id); if (!x) return true; if (x.estado === 'ok') return false;
      problemas.push({ op: Object.assign({}, o, { enviando: undefined }), estado: x.estado, atual: x.atual === undefined ? null : x.atual, msg: x.msg || '' }); return false;
    }).map(o => ids.has(o.id) ? Object.assign({}, o, { enviando: undefined, incerto: true }) : o);
    return { fila: resta, problemas };
  }
  /** "8,5" vira 8.5; vazio vira null; inválido vira undefined. */
  function lerNota(txt, max) { const s = String(txt).trim().replace(',', '.'); if (!s) return null; if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return undefined; const n = Number(s); return n <= max + 1e-9 ? n : undefined; }
  return { CAMPOS, calcular, aplicar, montar, enfileirar, receber, lerNota, novoId, totalTri, copia, matriculaVazia, noPeriodo, lancados, ordenar, consolidado, folhaTri };
});
