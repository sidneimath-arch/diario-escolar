/* Monta os PDFs das folhas do diário no próprio aparelho, sem internet e sem biblioteca. Consolidado: uma folha A4, em pé ou deitada. Trimestre: folhas deitadas. */
(function (raiz, fabrica) { if (typeof module === 'object') module.exports = fabrica(); else raiz.PDF = fabrica(); })(this, function () {
  'use strict';
  /* larguras da fonte Helvetica, do espaço ao ~, em milésimos do tamanho da letra */
  const LARG = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
  const TROCA = { '–': '\x96', '—': '\x97', '‘': '\x91', '’': '\x92', '“': '\x93', '”': '\x94', '…': '\x85', '•': '\x95' };
  /** Só letras que a fonte tem. As outras perdem o acento ou viram "?". */
  const letras = t => Array.from(String(t).normalize('NFC')).map(c => TROCA[c] || (c < ' ' ? ' ' : c <= '~' || (c >= '\xa0' && c <= '\xff') ? c : (b => b >= ' ' && b <= '~' ? b : '?')(c.normalize('NFD')[0]))).join('');
  const largura = (t, tam) => Array.from(t).reduce((s, c) => { const b = c.normalize('NFD').charCodeAt(0) - 32; return s + (LARG[b] || 556); }, 0) * tam / 1000;
  const n = x => String(Math.round(x * 100) / 100), pdfTxt = t => '(' + t.replace(/[\\()]/g, '\\$&') + ')';

  /** c: { titulo, cabecalho: [linhas], colunas: [nomes], linhas: [[células]] }, como em Nucleo.consolidado. brasao: bytes de um JPEG. */
  /** Escreve texto e linhas na lista `o`, que é o desenho de uma página. */
  function lapis(o) {
    const texto = (t, x, y, tam, { fonte = 'F1', max = 1e9, meio = false, vira = false } = {}) => { t = letras(t); const w = largura(t, tam); if (w > max) tam *= max / w; const d = meio ? Math.min(w, max) / 2 : 0; o.push(`BT /${fonte} ${n(tam)} Tf ${vira ? `0 1 -1 0 ${n(x)} ${n(y)}` : `1 0 0 1 ${n(x - d)} ${n(y)}`} Tm ${pdfTxt(t)} Tj ET`); };
    const linha = (x1, y1, x2, y2) => o.push(`${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`);
    return { texto, linha };
  }
  function consolidado(c, brasao, tamBrasao, deitada) {
    const [L, H] = deitada ? [841.89, 595.28] : [595.28, 841.89], m = deitada ? 24 : 30, o = [], W = L - 2 * m, { texto, linha } = lapis(o);
    let y = H - m; const hb = deitada ? 66 : 78, wb = hb * tamBrasao[0] / tamBrasao[1], xt = m + 24 + wb + 28;
    o.push('0 G 0 g 0.6 w', `q ${n(wb)} 0 0 ${n(hb)} ${n(m + 24)} ${n(y - hb)} cm /Im1 Do Q`);
    const lh = deitada ? 12.5 : 14; texto(c.titulo, xt, y - 15, 16, { fonte: 'F2', max: L - m - xt }); c.cabecalho.forEach((t, i) => texto(t, xt, y - 18 - (i + 1) * lh, 10, { max: L - m - xt }));
    y -= deitada ? 74 : 96;
    const fixas = deitada ? [30, 0, 56, 56, 56, 62, 62, 130] : [22, 0, 32, 32, 32, 38, 38, 92], larg = fixas.map(x => x || W - fixas.reduce((a, b) => a + b, 0)), xs = larg.reduce((a, w) => a.concat(a[a.length - 1] + w), [m]);
    const hc = deitada ? 36 : 40, h = Math.min(16.5, (y - hc - m) / Math.max(1, c.linhas.length)), tam = Math.min(9.5, h * .68), topo = y - hc;
    c.colunas.forEach((t, j) => { const cx = xs[j] + larg[j] / 2; if (j >= 2 && j <= 6) texto(t, cx + 3.4, topo + 6, 9.5, { vira: true, max: hc - 8 }); else if (j === 1) texto(t, xs[j] + 5, topo + 6, 9.5, { fonte: 'F2' }); else texto(t, cx, topo + 6, 9.5, { meio: true, max: larg[j] - 4 }); });
    linha(m, topo, L - m, topo);
    c.linhas.forEach((l, i) => { const b = topo - (i + 1) * h, base = b + h / 2 - tam * .36; l.forEach((t, j) => { if (t !== '') j === 1 ? texto(t, xs[1] + 5, base, tam, { max: larg[1] - 8 }) : texto(t, xs[j] + larg[j] / 2, base, tam, { meio: true, max: larg[j] - 4 }); }); linha(m, b, L - m, b); });
    const fim = topo - c.linhas.length * h; if (c.linhas.length) xs.forEach(x => linha(x, topo, x, fim));
    return documento([o], L, H, brasao, tamBrasao, c.titulo);
  }

  /** Quebra o texto em linhas que cabem na largura; palavra maior que a linha é cortada. */
  function quebrar(t, tam, max) {
    const l = ['']; letras(t).split(/\s+/).filter(Boolean).forEach(p => {
      if (l[l.length - 1] && largura(l[l.length - 1] + ' ' + p, tam) <= max) { l[l.length - 1] += ' ' + p; return; } if (l[l.length - 1]) l.push('');
      for (const x of p) { if (largura(l[l.length - 1] + x, tam) > max) l.push(''); l[l.length - 1] += x; }
    }); return l;
  }
  /** c: como em Nucleo.folhaTri. Primeira folha: chamada e notas. Depois: conteúdo, aulas e assinaturas, em quantas folhas precisar. */
  function trimestre(c, brasao, tamBrasao) {
    const L = 841.89, H = 595.28, m = 28, W = L - 2 * m, R = L - m, paginas = []; let o, texto, linha, y;
    const nova = () => { o = ['0 G 0 g 0.6 w']; paginas.push(o); ({ texto, linha } = lapis(o)); y = H - m; };
    nova(); const hb = 62, wb = hb * tamBrasao[0] / tamBrasao[1], xt = m + 16 + wb + 22; o.push(`q ${n(wb)} 0 0 ${n(hb)} ${n(m + 16)} ${n(y - hb)} cm /Im1 Do Q`);
    texto(c.titulo, xt, y - 13, 14, { fonte: 'F2', max: R - xt }); c.cabecalho.forEach((t, i) => texto(t, xt, y - 15 - (i + 1) * 11.5, 9.5, { max: R - xt })); y -= 70;
    const cols = c.cols.length ? c.cols : [''], fim = [34, 34, 34, 38, 36], soFim = fim.reduce((a, b) => a + b, 0), livre = W - 22 - soFim, peso = cols.reduce((s, x) => s + (x ? 1 : .5), 0), cada = Math.min(24, (livre - 170) / peso), larg = [22, livre - cada * peso, ...cols.map(x => x ? cada : cada / 2), ...fim], xs = larg.reduce((a, w) => a.concat(a[a.length - 1] + w), [m]);
    const k = 2 + cols.length, meio = (t, a, b, yy, tam, op) => texto(t, (xs[a] + xs[b]) / 2, yy, tam, Object.assign({ meio: true, max: xs[b] - xs[a] - 3 }, op)), y0 = y, y1 = y - 16, y3 = y - 42;
    texto(c.trimestre, m + 5, y0 - 11.5, 9.5, { fonte: 'F2', max: xs[2] - m - 8 }); meio(c.meses, 2, k, y0 - 11.5, 9); meio('AVALIAÇÕES', k, k + 3, y0 - 11.5, 8.5);
    meio('Nº', 0, 1, y3 + 6, 8.5); texto('Aluno', xs[1] + 5, y3 + 6, 9, { fonte: 'F2' }); cols.forEach((x, i) => meio(x, 2 + i, 3 + i, y3 + 6, Math.min(8.5, cada * .75)));
    ['TRAB.', 'TESTE', 'PROVA'].forEach((x, i) => { meio(x, k + i, k + i + 1, y1 - 10, 8); meio(c.maximos[i] && `máx. ${c.maximos[i]}`, k + i, k + i + 1, y3 + 5, 7.5); }); meio('TOTAL', k + 3, k + 4, y3 + 6, 8.5, { fonte: 'F2' }); meio('FALTAS', k + 4, k + 5, y3 + 6, 8);
    linha(m, y0, R, y0); linha(m, y1, xs[k + 3], y1); linha(m, y3, R, y3);
    const h = Math.min(15, (y3 - m) / Math.max(1, c.linhas.length)), tam = Math.min(9, h * .68);
    c.linhas.forEach((l, i) => { const b = y3 - (i + 1) * h, base = b + h / 2 - tam * .36; [l.n, l.nome, ...l.marcas, ...l.notas, l.total, l.faltas].forEach((t, j) => { if (t !== '') j === 1 ? texto(t, xs[1] + 4, base, tam, { max: larg[1] - 6 }) : texto(t, xs[j] + larg[j] / 2, base, Math.min(tam, larg[j] * .8), { meio: true, max: larg[j] - 1, fonte: j === k + 3 ? 'F2' : 'F1' }); }); linha(m, b, R, b); });
    const pe = y3 - c.linhas.length * h; xs.forEach((x, j) => linha(x, j === 1 || (j > 2 && j < k) ? y1 : j === k + 1 || j === k + 2 ? y1 : y0, x, pe));
    const xc = m + 72, cabeca = () => { nova(); texto(`${c.titulo} - ${c.trimestre}`, m, y - 11, 12, { fonte: 'F2', max: W }); texto(c.cabecalho.join('  -  '), m, y - 25, 9, { max: W }); y -= 36; }, faixa = () => { linha(m, y, R, y); texto('DATA', m + 36, y - 11.5, 9, { meio: true, fonte: 'F2' }); texto('CONTEÚDO PROGRAMÁTICO', (xc + R) / 2, y - 11.5, 9, { meio: true, fonte: 'F2' }); y -= 16; linha(m, y, R, y); [m, xc, R].forEach(x => linha(x, y + 16, x, y)); };
    cabeca(); faixa(); c.conteudo.forEach(([d, t]) => { const l = quebrar(t, 9.5, R - xc - 12), a = Math.max(17, l.length * 11.5 + 6); if (y - a < m) { cabeca(); faixa(); } l.forEach((x, i) => texto(x, xc + 6, y - 11.5 - i * 11.5, 9.5)); texto(d, m + 36, y - 11.5, 9.5, { meio: true }); [m, xc, R].forEach(x => linha(x, y, x, y - a)); y -= a; linha(m, y, R, y); });
    if (y - 96 < m) cabeca(); y -= 24; texto(`AULAS PREVISTAS: ${c.previstas}`, m, y, 10); texto(`AULAS DADAS: ${c.dadas}`, m + W / 3, y, 10); texto(`DATA: ${c.fim}`, m + 2 * W / 3, y, 10);
    y -= 52; [['PROFESSOR:', m], ['DIREÇÃO:', m + W / 2 + 12]].forEach(([t, x]) => { const w = largura(letras(t), 10) + 5; texto(t, x, y, 10); linha(x + w, y - 1.5, x + W / 2 - 12, y - 1.5); });
    return documento(paginas, L, H, brasao, tamBrasao, `${c.titulo} - ${c.trimestre}`);
  }

  /** Junta as páginas desenhadas em um arquivo PDF. */
  function documento(paginas, L, H, brasao, tamBrasao, titulo) {
    const jpg = Array.from(brasao, b => String.fromCharCode(b)).join(''), info = '\xfe\xff' + Array.from({ length: titulo.length }, (_, i) => { const k = titulo.charCodeAt(i); return String.fromCharCode(k >> 8, k & 255); }).join('');
    const obj = ['<</Type/Catalog/Pages 2 0 R/Lang(pt-BR)>>', `<</Type/Pages/Kids[${paginas.map((_, i) => `${7 + 2 * i} 0 R`).join(' ')}]/Count ${paginas.length}>>`,
      '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>',
      `<</Type/XObject/Subtype/Image/Width ${tamBrasao[0]}/Height ${tamBrasao[1]}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n${jpg}\nendstream`, `<</Title${pdfTxt(info)}>>`,
      ...paginas.flatMap((o, i) => { const corpo = o.join('\n'); return [`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${L} ${H}]/Contents ${8 + 2 * i} 0 R/Resources<</Font<</F1 3 0 R/F2 4 0 R>>/XObject<</Im1 5 0 R>>>>>>`, `<</Length ${corpo.length}>>\nstream\n${corpo}\nendstream`]; })];
    let s = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const pos = obj.map((x, i) => { const p = s.length; s += `${i + 1} 0 obj\n${x}\nendobj\n`; return p; }), xref = s.length;
    s += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${obj.length + 1}/Root 1 0 R/Info 6 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
    return Uint8Array.from(s, x => x.charCodeAt(0));
  }
  return { consolidado, trimestre, letras, largura };
});
