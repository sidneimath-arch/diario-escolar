/* Provas em LaTeX: lê questões e modelos, sorteia por etiqueta e monta a prova e o gabarito. Sem tela e sem rede. */
(function (raiz, fabrica) { if (typeof module === 'object' && module.exports) module.exports = fabrica(); else raiz.Provas = fabrica(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const NIVEIS = ['Fácil', 'Médio', 'Difícil'], LETRAS = 'ABCDEFGHIJ';
  const FIG = /\\includegraphics\s*(\[[^\]]*\])?\s*\{([^{}]*)\}/g;

  /* ---------- leitura do texto ---------- */
  /** Mesmo tamanho do original, com os comentários trocados por espaços: as posições valem nos dois textos. */
  function mascara(t) {
    let o = '', i = 0;
    while (i < t.length) {
      if (t[i] === '\\' && i + 1 < t.length) { o += t[i] + t[i + 1]; i += 2; } else if (t[i] === '%') { while (i < t.length && t[i] !== '\n') { o += ' '; i++; } } else o += t[i++];
    }
    return o;
  }
  /** Posição logo depois da chave que fecha a aberta em `i`, ou -1. */
  function fecha(m, i) { let n = 0; for (; i < m.length; i++) { if (m[i] === '\\') i++; else if (m[i] === '{') n++; else if (m[i] === '}' && !--n) return i + 1; } return -1; }
  const limpar = t => String(t).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  /** Apaga do original os trechos que a expressão acha fora de comentários. */
  function tirar(t, re) { const m = mascara(t), l = [...m.matchAll(re)]; let o = '', p = 0; l.forEach(x => { o += t.slice(p, x.index); p = x.index + x[0].length; }); return o + t.slice(p); }
  const MOLDURA = /\\begin\{tikzpicture\}\s*\[\s*remember picture\s*,\s*overlay\s*\][\s\S]*?\\end\{tikzpicture\}/g, SOLUCAO = /\\begin\{solution\*?\}(\[[^\]]*\])?[\s\S]*?\\end\{solution\*?\}/g;
  const semSolucao = t => tirar(t, SOLUCAO);
  /** Onde estão as respostas: resoluções e texto em azul (`\\textcolor{blue}{…}`), que é como as respostas são marcadas no enunciado. */
  function respostas(t) {
    const m = mascara(t), l = [...m.matchAll(SOLUCAO)].map(x => ({ de: x.index, ate: x.index + x[0].length }));
    for (const x of m.matchAll(/\\textcolor\s*\{blue\}\s*\{/g)) { const f = fecha(m, x.index + x[0].length - 1); if (f > 0 && !l.some(s => x.index >= s.de && x.index < s.ate)) l.push({ de: x.index, ate: f, azul: true }); }
    return l.sort((a, b) => a.de - b.de);
  }
  const textoRespostas = t => { const m = mascara(t); return respostas(t).map(r => m.slice(r.de, r.ate)).join('\n'); };
  /** O enunciado do aluno acaba em dois-pontos: os itens devem ter ficado só na resolução. */
  const incompleto = q => /:\s*(\\\\\s*)*$/.test(mascara(enunciado(q.tex)));
  const FORMULA = /\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]|\\[\s\S]|\$\$([\s\S]*?)\$\$|\$((?:\\[\s\S]|[^$\\])*)\$/g;
  /** Quando a fórmula inteira é a resposta (`$\\textcolor{blue}{4}$`), tira também os cifrões: `$$` solto abriria outra fórmula. */
  function semFormulaVazia(t, l) {
    for (const x of mascara(t).matchAll(FORMULA)) {
      if (x[1] == null && x[2] == null && x[3] == null && x[4] == null) continue;
      const de = x.index, ate = de + x[0].length, borda = x[0].startsWith('$') && !x[0].startsWith('$$') ? 1 : 2, dentro = l.filter(r => r.azul && r.de >= de && r.ate <= ate); if (!dentro.length) continue;
      let resto = '', p = de + borda; dentro.forEach(r => { resto += t.slice(p, r.de); p = r.ate; }); resto += t.slice(p, ate - borda);
      if (!resto.replace(/\\[,;:! ]|~/g, '').trim()) l = l.filter(r => !dentro.includes(r)).concat({ de, ate, azul: true });
    }
    return l.sort((a, b) => a.de - b.de);
  }
  /** Versão do aluno: sem resolução, sem texto em azul e sem o conteúdo dos comentários. */
  function enunciado(t) {
    let o = '', p = 0; semFormulaVazia(t, respostas(t)).forEach(r => { o += t.slice(p, r.de); if (r.azul && /\(\s*$/.test(o) && /^\s*\)/.test(t.slice(r.ate))) o += '\\quad'; p = r.ate; });
    return (o + t.slice(p)).split('\n').map(l => { const n = mascara(l).trimEnd().length, i = l.indexOf('%', n); return i >= 0 ? l.slice(0, i) + '%' : l; }).join('\n').trim();
  }
  /** Ambientes sem par: [{ nome, fim, de, ate }]. */
  function semPar(t) {
    const m = mascara(t), pilha = [], sobra = [];
    for (const x of m.matchAll(/\\(begin|end)\{([^{}]*)\}/g)) { const e = { nome: x[2], fim: x[1] === 'end', de: x.index, ate: x.index + x[0].length }; if (!e.fim) pilha.push(e); else if (pilha.length && pilha[pilha.length - 1].nome === e.nome) pilha.pop(); else sobra.push(e); }
    return sobra.concat(pilha);
  }
  function chavesOk(t) { const m = mascara(t); let n = 0; for (let i = 0; i < m.length; i++) { if (m[i] === '\\') i++; else if (m[i] === '{') n++; else if (m[i] === '}' && --n < 0) return false; } return n === 0; }
  const cifroesOk = t => { const m = mascara(t).replace(/\\[\s\S]/g, ''); return (m.match(/\$/g) || []).length % 2 === 0; };

  /** Tira do fim da questão o que é só arrumação da folha: quebras, espaços e colunas abertas ou fechadas em volta. */
  function aparar(t) {
    t = tirar(t, MOLDURA);
    for (let mudou = true; mudou;) {
      mudou = false; const m = mascara(t), fim = m.trimEnd();
      const c = fim.match(/(\\(newpage|pagebreak|clearpage|columnbreak|vfill|bigskip|medskip|smallskip)|\\\\(\[[^\]]*\])?|\\setlength\s*\{?\\\w+\}?\s*\{[^{}]*\})$/), v = [...fim.matchAll(/\\vspace\*?\s*\{/g)].pop();
      if (c) { t = t.slice(0, fim.length - c[0].length) + '\n'; mudou = true; continue; }
      if (v && fecha(fim, v.index + v[0].length - 1) === fim.length) { t = t.slice(0, v.index) + '\n'; mudou = true; continue; }
      for (const s of semPar(t).reverse()) { let ate = s.ate; if (!s.fim) { const a = fim.slice(ate).match(/^(\s*\{[^{}]*\}|\s*\[[^\]]*\])+/); if (a) ate += a[0].length; } if (fim.slice(ate).trim() === '' && (s.fim || /^multicols|^center$/.test(s.nome))) { t = t.slice(0, s.de) + '\n'; mudou = true; break; } }
    }
    return t.trim();
  }
  const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = typeof s === 'string' ? s.charCodeAt(i) : s[i]; a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
  /** Mesma questão, com ou sem resolução e com espaços diferentes, tem a mesma identidade. */
  const identidade = t => 'q' + hash(mascara(enunciado(t)).replace(/\\q?quad\b/g, '').replace(/\\vspace\*?\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, '').replace(/\s+/g, ''));

  /* ---------- alternativas e respostas ---------- */
  /** Última lista do enunciado: { ini, fim, itens: [texto], pre, certa } ou null. Só serve lista sem outra dentro. */
  function lista(t) {
    const m = mascara(t), s = [...m.matchAll(SOLUCAO)].map(x => [x.index, x.index + x[0].length]), l = [...m.matchAll(/\\begin\{(enumerate|choices|oneparchoices)\}([\s\S]*?)\\end\{\1\}/g)].filter(x => !s.some(a => x.index >= a[0] && x.index < a[1])).pop();
    if (!l || /\\begin\{(enumerate|itemize)\}/.test(l[2])) return null;
    const ini = l.index + l[0].indexOf(l[2], l[1].length + 8), marcas = [...l[2].matchAll(l[1] === 'enumerate' ? /\\item\b/g : /\\(CorrectChoice|choice)\b/g)]; if (!marcas.length) return null;
    const itens = marcas.map((x, i) => t.slice(ini + x.index + x[0].length, ini + (i + 1 < marcas.length ? marcas[i + 1].index : l[2].length))), certa = marcas.findIndex(x => x[1] === 'CorrectChoice');
    return { amb: l[1], ini: ini + marcas[0].index, fim: ini + l[2].length, itens, certa: certa < 0 ? null : LETRAS[certa] };
  }
  const DIZ = /\b(?:alternativa|letra|op[çc][ãa]o|gabarito|resposta)\s*(?:correta|certa)?\s*:?\s*(?:\\?\w*\{)?\(?([A-Ea-e])(?=\s*(?:[).,;:}\\]|$))/gim;
  /** Letra certa só quando o próprio texto a declara uma única vez e a questão tem de 3 a 6 alternativas. */
  function certaDeclarada(t) {
    const l = lista(t); if (!l || l.itens.length < 3 || l.itens.length > 6) return null; if (l.certa) return l.certa;
    const d = [...textoRespostas(t).matchAll(DIZ)], u = [...new Set(d.map(x => x[1].toUpperCase()))];
    return u.length === 1 && LETRAS.indexOf(u[0]) < l.itens.length ? u[0] : null;
  }
  /** Respostas guardadas em comentário, no costume `%\textcolor{blue}{F}`: só valem se todos os itens tiverem uma. */
  function comentadas(t) {
    const l = lista(t); if (!l) return null; const r = [];
    for (const i of l.itens) {
      const c = i.split('\n').map(x => { const m = mascara(x), p = m.trimEnd().length; return x.slice(p).trim(); }).filter(x => /^%/.test(x)).join(' '), k = [...c.matchAll(/\\textcolor\{blue\}\{/g)]; if (k.length !== 1) return null;
      const a = k[0].index + k[0][0].length - 1, f = fecha(c, a); if (f < 0) return null; const v = c.slice(a + 1, f - 1).trim(); if (!v || !cifroesOk(v)) return null; r.push(c[f] === '$' || (/[\\^_=]/.test(v) && !v.includes('$')) ? `$${v}$` : v);
    }
    return r.map((x, i) => `${LETRAS[i].toLowerCase()}) ${x}`);
  }
  const temSolucao = t => { SOLUCAO.lastIndex = 0; return (mascara(t).match(SOLUCAO) || []).some(x => x.replace(/\\(begin|end)\{solution\*?\}/g, '').trim()); };
  const temAzul = t => respostas(t).some(r => r.azul), temResposta = q => !!(q.certa || temSolucao(q.tex) || temAzul(q.tex) || comentadas(q.tex));

  /* ---------- pacotes e comandos que a questão usa ---------- */
  const USA = [['cancel', /\\[bx]?cancel(to)?\b/], ['tcolorbox', /\\begin\{tcolorbox\}|\\tcbox\b/], ['tikz', /\\begin\{tikzpicture\}|\\tikz\b/], ['multicol', /\\begin\{multicols\*?\}/], ['multirow', /\\multirow\b/], ['booktabs', /\\(top|mid|bottom)rule\b/], ['amsmath', /\\[dt]frac\b|\\text\b|\\begin\{([pbvBV]?matrix|cases|align\*?|aligned|gather\*?|split)\}|\\overleftrightarrow/], ['amssymb', /\\mathbb\b|\\(leqslant|geqslant|nexists|varnothing|square|blacksquare|triangleq)\b/], ['graphicx', /\\includegraphics\b/], ['pifont', /\\ding\b/], ['xcolor', /\\(textcolor|color|colorbox|rowcolor|cellcolor)\b/], ['enumitem', /\\begin\{(enumerate|itemize)\}\s*\[/], ['siunitx', /\\(SI|si|qty|unit|ang)\{/], ['pgfplots', /\\begin\{axis\}/], ['circuitikz', /\\begin\{circuitikz\}/], ['varwidth', /\\begin\{varwidth\}/], ['wrapfig', /\\begin\{wrapfigure\}/], ['float', /\\begin\{(figure|table)\}\s*\[H\]/], ['hyperref', /\\(url|href)\{/], ['ulem', /\\(uline|sout|uwave)\{/]];
  const OPCOES = { enumitem: '[shortlabels]', xcolor: '[table]', ulem: '[normalem]' };
  const pacotes = pre => new Set([...mascara(pre).matchAll(/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{([^{}]*)\}/g)].flatMap(x => x[1].split(',').map(s => s.trim())));
  /** Comandos próprios do arquivo que a questão usa, prontos para não brigar com os do modelo. */
  function definicoes(pre, t) {
    const m = mascara(pre), l = [], q = mascara(t);
    for (const x of m.matchAll(/\\(newcommand|renewcommand|providecommand|DeclareMathOperator)\*?\s*\{?\s*(\\[A-Za-z]+)\s*\}?\s*((?:\[[^\]]*\]\s*)*)\{/g)) { const f = fecha(m, x.index + x[0].length - 1); if (f < 0 || !new RegExp('\\' + x[2] + '(?![A-Za-z])').test(q)) continue; const corpo = pre.slice(x.index + x[0].length - 1, f); if (x[1] !== 'renewcommand') l.push(x[1] === 'DeclareMathOperator' ? `\\providecommand{${x[2]}}{\\operatorname${corpo}}` : `\\providecommand{${x[2]}}${x[3].trim()}${corpo}`); }
    for (const x of m.matchAll(/\\definecolor\{([^{}]*)\}\{[^{}]*\}\{[^{}]*\}/g)) if (q.includes('{' + x[1] + '}')) l.push(x[0]);
    if (/\\begin\{tikzpicture\}/.test(q)) for (const x of m.matchAll(/\\usetikzlibrary\{[^{}]*\}/g)) l.push(x[0]);
    return l;
  }

  /* ---------- arquivo de questões ---------- */
  const base = n => n.replace(/\\/g, '/').split('/').pop(), semExt = n => n.replace(/\.(png|jpe?g|pdf)$/i, '');
  const figuras = t => [...new Set([...mascara(t).matchAll(FIG)].map(x => x[2].trim()))];
  function lerQuestoes(texto, origem) {
    const t = limpar(texto), m = mascara(t), corpo = m.indexOf('\\begin{document}'), pre = corpo < 0 ? '' : t.slice(0, corpo);
    let a = m.indexOf('\\begin{questions}'), z = m.lastIndexOf('\\end{questions}'); a = a < 0 ? Math.max(0, corpo) : a + 17; if (z < a) z = m.indexOf('\\end{document}', a); if (z < 0) z = t.length;
    const cortes = [...m.slice(a, z).matchAll(/\\question\b\s*(\[[^\]]*\])?/g)], vistas = new Map(); let vazias = 0, repetidas = 0;
    let cabeca = cortes.length ? comentarioFinal(t.slice(a, a + cortes[0].index)) : '';
    cortes.forEach((c, i) => {
      const cru = t.slice(a + c.index + c[0].length, a + (i + 1 < cortes.length ? cortes[i + 1].index : z - a)), final = comentarioFinal(cru), etq = cabeca + '\n' + cru.slice(0, cru.length - final.length).split('\n').filter(l => /^\s*%/.test(l)).join('\n'); cabeca = final;
      const tex = aparar(cru.slice(0, cru.length - final.length)); if (!/[\p{L}\d]/u.test(mascara(semSolucao(tex)).replace(/\\[A-Za-z]+/g, ''))) return void vazias++;
      const q = { id: identidade(tex), tex, origem: origem || '', certa: certaDeclarada(tex), defs: definicoes(pre, tex), avisos: [] }, n = etq.match(/%\s*(?:n[íi]vel|dificuldade)\s*[:=]\s*([^\n%]+)/i), s = etq.match(/%\s*assunto\s*[:=]\s*([^\n%]+)/i);
      if (n) q.nivel = n[1].trim(); if (s) q.assunto = s[1].trim(); conferir(q);
      const j = vistas.get(q.id); if (j) { repetidas++; if (!temSolucao(j.tex) && temSolucao(tex)) vistas.set(q.id, Object.assign(q, { nivel: q.nivel || j.nivel, assunto: q.assunto || j.assunto })); } else vistas.set(q.id, q);
    });
    return { questoes: [...vistas.values()], vazias, repetidas };
  }
  /** Um % logo depois de um número é quase sempre porcentagem, mas no LaTeX ele esconde o resto da linha. */
  const porcento = t => { const m = mascara(t).split('\n'); return String(t).split('\n').some((l, i) => { const n = m[i].trimEnd().length, p = l.indexOf('%', n); return p > 0 && /\d\s?$/.test(l.slice(0, p)); }); };
  /** Uma questão digitada: { tex, alts: [texto], certa, sol, figs: [nomes a pôr depois do enunciado] }. Devolve { q }, { varias } ou { erro, campo }. */
  function novaQuestao(d) {
    const cru = limpar(d.tex || '').trim(), sol = limpar(d.sol || '').trim(), alts = (d.alts || []).map((a, i) => String(a).trim().replace(new RegExp('^' + LETRAS[i] + '\\s*\\)\\s*', 'i'), '').replace(/\\[\s\S]|%/g, x => x === '%' ? '\\%' : x)), erro = (e, campo) => ({ erro: e, campo });
    if (!cru) return erro('Escreva o enunciado da questão.', 'tex'); if (porcento(cru)) return erro('Para o sinal de porcentagem, escreva \\% no enunciado (exemplo: 20\\%).', 'tex'); if (porcento(sol)) return erro('Para o sinal de porcentagem, escreva \\% na resolução (exemplo: 20\\%).', 'sol');
    let tex, defs = [];
    if (/\\question\b|\\begin\{document\}/.test(mascara(cru))) { const l = lerQuestoes(cru, ''); if (l.questoes.length > 1) return { varias: l.questoes.length }; if (!l.questoes.length) return erro('Não achei uma questão neste texto.', 'tex'); tex = l.questoes[0].tex; defs = l.questoes[0].defs; } else tex = aparar(cru);
    if (/^\[/.test(tex)) tex = '{}' + tex;   // "[ENEM 2019]" no começo seria lido como os pontos da questão
    const n = alts.filter(Boolean).length; if (n && alts.slice(0, n).some(a => !a)) return erro('Preencha as alternativas em ordem, sem pular letra.', 'alt'); if (n === 1) return erro('Escreva ao menos duas alternativas.', 'alt');
    let meio = (d.figs || []).map(f => `\n\\begin{center}\n\\includegraphics[width=0.5\\linewidth]{${f}}\n\\end{center}`).join(''); if (n) meio += '\n\\begin{enumerate}[a)]\n' + alts.slice(0, n).map(a => '\\item ' + (/^\[/.test(a) ? '{}' : '') + a).join('\n') + '\n\\end{enumerate}';
    SOLUCAO.lastIndex = 0; const s = mascara(tex).search(/\\begin\{solution\*?\}/), i = s < 0 ? tex.length : s; tex = (tex.slice(0, i).trimEnd() + meio + '\n' + tex.slice(i)).trim();
    if (sol) { if (temSolucao(tex)) return erro('A resolução já está no enunciado, entre \\begin{solution} e \\end{solution}. Deixe só uma.', 'sol'); tex += '\n' + (/\\begin\{solution\*?\}/.test(mascara(sol)) ? sol : `\\begin{solution}\n${sol}\n\\end{solution}`); }
    const l = lista(tex); if (d.certa && (!l || LETRAS.indexOf(d.certa) >= l.itens.length)) return erro(l ? `A questão não tem a alternativa ${d.certa}.` : `Você marcou a alternativa ${d.certa}, mas a questão não tem alternativas.`, 'certa');
    const q = conferir({ id: identidade(tex), tex, origem: '', certa: d.certa || certaDeclarada(tex), defs, avisos: [] }); return q.avisos.length ? erro(q.avisos[0], 'tex') : { q };
  }
  /** Linhas de comentário no fim do trecho: são o título da questão seguinte ("% Questão 5 ----"). */
  function comentarioFinal(t) { const x = t.match(/(?:\n[ \t]*(?:%[^\n]*)?)+$/); return x ? x[0] : ''; }
  function conferir(q) { q.avisos = []; const s = semPar(q.tex); if (s.length) q.avisos.push(`Há um ${s[0].fim ? '\\end' : '\\begin'}{${s[0].nome}} sem par.`); if (!chavesOk(q.tex)) q.avisos.push('Há uma chave { } sem par.'); if (!cifroesOk(q.tex)) q.avisos.push('Há um $ sem par.'); return q; }
  /** Troca os nomes das figuras pelos do banco. `achar(nome)` devolve o novo nome ou null. */
  function trocarFiguras(t, achar) { const falta = [], m = mascara(t); let o = '', p = 0; for (const x of m.matchAll(FIG)) { const n = x[2].trim(), novo = achar(n), i = x.index + x[0].lastIndexOf('{') + 1; if (!novo) { falta.push(n); continue; } o += t.slice(p, i) + novo; p = i + x[2].length; } return { tex: o + t.slice(p), falta: [...new Set(falta)] }; }
  /** Acha a figura pelo caminho escrito no .tex: primeiro na pasta do arquivo, depois por nome único. */
  function acharArquivo(lista, tex, nome) {
    const norma = s => { const o = []; s.replace(/\\/g, '/').split('/').forEach(x => { if (x === '..') o.pop(); else if (x && x !== '.') o.push(x); }); return o.join('/').normalize('NFC').toLowerCase(); }, img = lista.filter(f => /\.(png|jpe?g|pdf)$/i.test(f.nome)), pasta = tex.replace(/\\/g, '/').split('/').slice(0, -1).join('/'), alvo = norma(pasta + '/' + nome);
    const bate = (f, n) => norma(f.nome) === n || norma(semExt(f.nome)) === n, pref = l => l.slice().sort((a, b) => ordemExt(a.nome) - ordemExt(b.nome))[0], direto = img.filter(f => bate(f, alvo)); if (direto.length) return pref(direto);
    const b = norma(base(nome)), mesmo = img.filter(f => { const n = norma(base(f.nome)); return n === b || semExt(n) === b; }); return mesmo.length && new Set(mesmo.map(f => norma(semExt(f.nome)))).size === 1 ? pref(mesmo) : null;
  }
  const ordemExt = n => ['.png', '.pdf', '.jpg', '.jpeg'].indexOf((n.match(/\.\w+$/) || [''])[0].toLowerCase());
  const BAIXO = '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎', ALTO = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾', NORMAL = '0123456789+-=()', SINAL = { alpha: 'α', beta: 'β', gamma: 'γ', theta: 'θ', pi: 'π', Delta: 'Δ', delta: 'δ', lambda: 'λ', mu: 'μ', omega: 'ω', Omega: 'Ω', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', pm: '±', div: '÷', infty: '∞', in: '∈', cup: '∪', cap: '∩', Rightarrow: '⇒', rightarrow: '→', to: '→', circ: '°', ldots: '…', dots: '…', cdots: '…', cdot: '·', times: '·', sqrt: '√' };
  const indice = (m, s, a, b) => { const x = a != null ? a : b, t = s === '_' ? BAIXO : ALTO; return [...x].every(c => NORMAL.includes(c)) ? [...x].map(c => t[NORMAL.indexOf(c)]).join('') : x.length > 1 ? `${s}(${x})` : s + x; };
  /** Texto curto para reconhecer a questão na lista. */
  function resumo(t) {
    let n = 0; return mascara(enunciado(t)).replace(/\\(left|right)\s*(\\[{}|]|[.()[\]|])/g, (m, a, b) => b === '.' ? ' ' : b.replace('\\', '')).replace(/\\[{}]/g, ' ').replace(/\\begin\{(enumerate|choices|oneparchoices)\}\s*(\[[^\]]*\])?/g, () => { n = 0; return ' '; }).replace(/\\(item|choice|CorrectChoice)\b/g, () => ` ${(LETRAS[n++] || '?').toLowerCase()}) `).replace(/\\includegraphics\s*(\[[^\]]*\])?\s*\{[^{}]*\}/g, ' [figura] ').replace(/\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/g, ' [desenho] ').replace(/\\(begin|end)\{[^{}]*\}(\{[^{}]*\}|\[[^\]]*\])*/g, ' ').replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '$1/$2').replace(/\\(vspace|hspace)\*?\{[^{}]*\}/g, ' ').replace(/\\(textbf|textit|bf|it|quad|qquad|noindent|centering|displaystyle|left|right|mathbb|text|rm|dfrac)\b\s*/g, ' ').replace(/([_^])\s*(?:\{([^{}\\]*)\}|([0-9A-Za-z]))/g, indice).replace(/\\([A-Za-z]+)\s*/g, (m, c) => SINAL[c] || (/^(log|ln|sen|sin|cos|tg|tan|lim|det)$/.test(c) ? c : ' ')).replace(/\\([%&#_$])/g, '$1').replace(/\\[\\,;:! ]/g, ' ').replace(/[${}]/g, '').replace(/\s+/g, ' ').trim();
  }

  /* ---------- modelo ---------- */
  const CAMPOS = { titulo: /((?:Prova|Teste|Trabalho|Avalia[çc][ãa]o|Atividade|Simulado|Recupera[çc][ãa]o|Exerc[íi]cios?|Lista)\b[^\\&\n{}]*)/i, data: /Data\s*:\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i, turma: /Turma\s*:\s*([\p{L}\d][\p{L}\d.ºª-]*)/iu };
  function lerModelo(texto) {
    const t = limpar(texto), m = mascara(t), doc = m.indexOf('\\begin{document}'), a = m.indexOf('\\begin{questions}'), z = m.lastIndexOf('\\end{questions}'), fim = m.lastIndexOf('\\end{document}'), erro = doc < 0 || fim < 0 ? 'Este arquivo não é um documento LaTeX completo: faltou \\begin{document} ou \\end{document}.' : a < doc || z < a ? 'Não achei \\begin{questions} e \\end{questions}. O app precisa deles para saber onde ficam as questões.' : '';
    if (erro) return { erro };
    const moldura = (m.slice(doc).match(MOLDURA) || [])[0] || '', antes = tirar(t.slice(doc + 16, a), MOLDURA), campos = {}, mc = mascara(antes);
    Object.keys(CAMPOS).forEach(k => { const x = mc.match(CAMPOS[k]); if (x) campos[k] = x[1].trim(); });
    return { pre: t.slice(0, doc), antes, depois: tirar(t.slice(z + 15, fim), MOLDURA), moldura, campos, figuras: figuras(antes + '\n' + t.slice(z + 15, fim)) };
  }
  /** O modelo guardado fica sem as questões que vieram nele. */
  function modeloLimpo(texto) { const t = limpar(texto), m = mascara(t); const a = m.indexOf('\\begin{questions}') + 17, z = m.lastIndexOf('\\end{questions}'), q = (m.slice(a, z).match(MOLDURA) || [])[0]; return t.slice(0, a) + '\n' + (q && !m.slice(0, a).match(MOLDURA) ? q + '\n' : '') + t.slice(z); }
  const escTex = s => String(s).replace(/[\\{}$&#%_~^]/g, c => ({ '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' }[c] || '\\' + c));
  function preencher(antes, v) {
    const m = mascara(antes), l = Object.keys(CAMPOS).filter(k => v[k] != null).map(k => { const x = m.match(CAMPOS[k]); return x && { de: x.index + x[0].lastIndexOf(x[1]), ate: x.index + x[0].lastIndexOf(x[1]) + x[1].trimEnd().length, v: escTex(v[k]) }; }).filter(Boolean).sort((a, b) => b.de - a.de);
    return l.reduce((t, x) => t.slice(0, x.de) + x.v + t.slice(x.ate), antes);
  }

  /* ---------- sorteio, versões e valores ---------- */
  /** Sorteio repetível: a mesma semente dá sempre a mesma prova. */
  function sorte(semente) { let a = parseInt(hash(String(semente)).slice(-6), 36) | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function embaralhar(l, r) { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }
  const serve = q => !(q.falta && q.falta.length) && !(q.avisos && q.avisos.length);
  /** pedido: { nivel: quantas }. Devolve as escolhidas e quantas faltaram de cada etiqueta. */
  function selecionar(questoes, pedido, op) {
    const r = sorte(op.semente), usadas = new Set(op.usadas || []), ass = op.assunto || '', escolhidas = [], faltam = {};
    Object.keys(pedido).forEach(n => { const q = pedido[n]; if (!q) return; const l = embaralhar(questoes.filter(x => x.nivel === n && serve(x) && !usadas.has(x.id) && (!ass || x.assunto === ass)), r).slice(0, q); escolhidas.push(...l); if (l.length < q) faltam[n] = q - l.length; });
    return { ids: escolhidas.map(x => x.id), faltam };
  }
  /** Divide em centésimos: a soma fecha exatamente no total. */
  function dividir(total, n) { const c = Math.round(total * 100), b = Math.floor(c / n), s = c - b * n; return Array.from({ length: n }, (_, i) => (b + (i < s ? 1 : 0)) / 100); }
  /** Embaralha as alternativas só quando a letra certa é conhecida e nada no texto depende da ordem. */
  function podeMexer(q) {
    const l = lista(q.tex); if (!q.certa || !l || l.itens.length < 3 || LETRAS.indexOf(q.certa) >= l.itens.length) return false;
    const s = textoRespostas(q.tex), fora = s.replace(DIZ, ''), en = mascara(enunciado(q.tex));
    return !/\b(alternativas?|letras?|itens|item)\s*\(?[a-e]\b|(^|[\s\\(])[a-e]\)/im.test(fora) && !/\b(alternativas?|letras?|itens|item)\s*\(?[a-e]\b/i.test(en) && !l.itens.some(i => /anteriores|acima|abaixo|todas as|nenhuma d|n\.?\s?d\.?\s?a\b|\b[a-e]\s+e\s+[a-e]\b/i.test(mascara(i))) && [...s.matchAll(DIZ)].every(x => x[1].toUpperCase() === q.certa);
  }
  function mexer(q, r) {
    if (!podeMexer(q)) return q; const l = lista(q.tex), velha = LETRAS.indexOf(q.certa), o = embaralhar(l.itens.map((_, i) => i), r), nova = LETRAS[o.indexOf(velha)], corpo = o.map(i => (l.amb === 'enumerate' ? '\\item' : i === velha ? '\\CorrectChoice' : '\\choice') + l.itens[i].trimEnd() + '\n').join('\t');
    const t = q.tex.slice(0, l.ini) + corpo + q.tex.slice(l.fim), m = mascara(t); let s = '', p = 0;
    for (const b of respostas(t)) for (const x of m.slice(b.de, b.ate).matchAll(DIZ)) { const i = b.de + x.index + x[0].length - 1; s += t.slice(p, i) + (x[1] === x[1].toLowerCase() ? nova.toLowerCase() : nova); p = i + 1; }
    return Object.assign({}, q, { tex: s + t.slice(p), certa: nova });
  }
  /** itens: [{ q, valor }] na ordem conferida pela pessoa. A versão A sai nessa ordem; as outras, embaralhadas. */
  function versoes(itens, n, semente) {
    return Array.from({ length: n }, (_, v) => { const r = sorte(semente + '/' + v); let l = itens; if (v) { l = embaralhar(itens, r); if (itens.length > 1 && l.every((x, i) => x === itens[i])) l = itens.slice(1).concat(itens[0]); } return { letra: LETRAS[v], itens: l.map(x => ({ valor: x.valor, q: v ? mexer(x.q, r) : x.q })) }; });
  }

  /* ---------- montagem ---------- */
  const pontos = v => v == null ? '' : `\\textbf{(${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} ${v < 2 ? 'ponto' : 'pontos'})} `;
  function resolucao(q) {
    if (temSolucao(q.tex)) return q.certa && !DIZ.test((DIZ.lastIndex = 0, textoRespostas(q.tex))) ? `\n\\begin{solution}\nAlternativa ${q.certa}.\n\\end{solution}` : '';
    const c = comentadas(q.tex); if (!q.certa && temAzul(q.tex)) return ''; return `\n\\begin{solution}\n${q.certa ? `Alternativa ${q.certa}.` : c ? c.join('\\\\\n') : '\\textit{Sem resposta cadastrada.}'}\n\\end{solution}`;
  }
  /** Documento LaTeX com todas as versões. `gabarito` mostra as resoluções. */
  function montar(modelo, vs, dados, gabarito) {
    const m = modelo, todas = vs.flatMap(v => v.itens.map(i => i.q)), junto = todas.map(q => mascara(q.tex)).join('\n') + '\n' + m.moldura, tem = pacotes(m.pre), extra = [], nome = (...n) => n.some(x => tem.has(x));
    USA.forEach(([p, re]) => { if (!nome(p) && re.test(junto) && !(p === 'xcolor' && nome('color')) && !(p === 'amsmath' && nome('mathtools'))) extra.push(`\\usepackage${OPCOES[p] || ''}{${p}}`); });
    if (gabarito && !nome('amssymb') && /\\mathbb/.test(junto)) extra.push('\\usepackage{amssymb}');
    [...new Set(todas.flatMap(q => q.defs || []))].forEach(x => { if (!mascara(m.pre).includes(x)) extra.push(x); });
    const baixo = m.moldura && mascara(m.pre).match(/\\usepackage\s*\[[^\]]*\bbottom\s*=\s*([\d.]+)\s*cm[^\]]*\]\s*\{geometry\}/);
    if (baixo && +baixo[1] < 1.5) extra.push('% Folga para o texto não encostar na moldura\n\\geometry{bottom=1.5cm}');
    if (m.moldura) extra.push(`% Moldura em todas as páginas\n\\AddToHook{shipout/background}{\\put(0,0){\\normalcolor${m.moldura}}}`);
    extra.push(gabarito ? '\\printanswers' : '\\noprintanswers');
    const corpo = vs.map(v => {
      const titulo = [gabarito ? 'Gabarito' : '', dados.titulo, vs.length > 1 ? `Versão ${v.letra}` : ''].filter(Boolean).join(' - '), temT = m.campos.titulo != null, obj = v.itens.map((i, k) => i.q.certa ? `${k + 1}-${i.q.certa}` : '').filter(Boolean);
      return preencher(m.antes, { titulo: temT ? titulo : null, data: dados.data || null, turma: dados.turma || null }).trimEnd() + (temT || (!gabarito && vs.length < 2) ? '' : `\n\n\\noindent\\textbf{${escTex(titulo)}}\n\n`) + (gabarito && obj.length ? `\n\n\\noindent\\textbf{Respostas objetivas:} ${obj.join(', ')}\n\n` : '\n') + '\\begin{questions}\n' + v.itens.map((i, k) => `% Questão ${k + 1}\n\\question ${pontos(i.valor)}\n${gabarito ? i.q.tex + resolucao(i.q) : enunciado(i.q.tex)}\n${gabarito ? '\\bigskip' : '\\vspace{\\stretch{1}}'}\n`).join('\n') + '\\end{questions}\n' + m.depois.trim();
    }).join('\n\\newpage\n');
    return m.pre.trimEnd() + '\n\n' + extra.join('\n') + '\n\n\\begin{document}\n' + corpo + '\n\\end{document}\n';
  }

  /* ---------- zip ---------- */
  const TAB = (() => { const t = []; for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })(), crc = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  /** arquivos: [{ nome, dados: Uint8Array | string }]. Sem compressão: as figuras já vêm comprimidas. */
  function zipar(arquivos) {
    const enc = new TextEncoder(), partes = [], central = []; let pos = 0; const cab = (sig, l) => { const b = new Uint8Array(4 + l.reduce((s, x) => s + x[1], 0)), d = new DataView(b.buffer); d.setUint32(0, sig, true); let p = 4; l.forEach(([v, n]) => { n === 2 ? d.setUint16(p, v, true) : d.setUint32(p, v, true); p += n; }); return b; };
    arquivos.forEach(a => { const n = enc.encode(a.nome), b = typeof a.dados === 'string' ? enc.encode(a.dados) : a.dados, c = crc(b), comum = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [c, 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]]; central.push(cab(0x02014b50, [[20, 2], ...comum, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]]), n); const h = cab(0x04034b50, comum); partes.push(h, n, b); pos += h.length + n.length + b.length; });
    const tam = central.reduce((s, x) => s + x.length, 0), tudo = partes.concat(central, cab(0x06054b50, [[0, 2], [0, 2], [arquivos.length, 2], [arquivos.length, 2], [tam, 4], [pos, 4], [0, 2]])), o = new Uint8Array(tudo.reduce((s, x) => s + x.length, 0)); let p = 0; tudo.forEach(x => { o.set(x, p); p += x.length; }); return o;
  }
  async function abrirZip(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), dec = new TextDecoder(), o = []; let f = b.length - 22; while (f >= 0 && d.getUint32(f, true) !== 0x06054b50) f--; if (f < 0) throw new Error('o arquivo .zip está com defeito.');
    let p = d.getUint32(f + 16, true), soma = 0; const n = d.getUint16(f + 10, true); if (n > 3000) throw new Error('o .zip tem arquivos demais.');
    for (let i = 0; i < n; i++) {
      if (d.getUint32(p, true) !== 0x02014b50) throw new Error('o arquivo .zip está com defeito.');
      const met = d.getUint16(p + 10, true), tc = d.getUint32(p + 20, true), tt = d.getUint32(p + 24, true), ln = d.getUint16(p + 28, true), off = d.getUint32(p + 42, true), nome = dec.decode(b.subarray(p + 46, p + 46 + ln)); p += 46 + ln + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
      if (!/\.(tex|png|jpe?g|pdf)$/i.test(nome) || /(^|\/)(__MACOSX|\.)/.test(nome)) continue; soma += tt; if (tt > 3e7 || soma > 1.5e8) throw new Error('o .zip é grande demais.');
      const a = off + 30 + d.getUint16(off + 26, true) + d.getUint16(off + 28, true), cru = b.slice(a, a + tc); if (met !== 0 && met !== 8) throw new Error('o .zip usa um formato que o app não abre.');
      o.push({ nome, dados: met ? new Uint8Array(await new Response(new Blob([cru]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : cru });
    }
    return o;
  }
  /** Os arquivos antigos podem estar em Windows-1252. */
  const texto = b => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); } };

  return { NIVEIS, LETRAS, mascara, lerQuestoes, novaQuestao, conferir, lerModelo, modeloLimpo, trocarFiguras, acharArquivo, figuras, resumo, lista, certaDeclarada, comentadas, temSolucao, temResposta, identidade, serve, selecionar, dividir, podeMexer, versoes, montar, zipar, abrirZip, texto, hash, semSolucao, enunciado, temAzul, incompleto };
});
