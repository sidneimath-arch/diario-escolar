/* Monta o PDF do consolidado no próprio aparelho, sem internet e sem biblioteca. Uma folha A4, em pé ou deitada. */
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
  function consolidado(c, brasao, tamBrasao, deitada) {
    const [L, H] = deitada ? [841.89, 595.28] : [595.28, 841.89], m = deitada ? 24 : 30, o = [], W = L - 2 * m;
    const texto = (t, x, y, tam, { fonte = 'F1', max = 1e9, meio = false, vira = false } = {}) => { t = letras(t); const w = largura(t, tam); if (w > max) tam *= max / w; const d = meio ? Math.min(w, max) / 2 : 0; o.push(`BT /${fonte} ${n(tam)} Tf ${vira ? `0 1 -1 0 ${n(x)} ${n(y)}` : `1 0 0 1 ${n(x - d)} ${n(y)}`} Tm ${pdfTxt(t)} Tj ET`); };
    const linha = (x1, y1, x2, y2) => o.push(`${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`);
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

    const jpg = Array.from(brasao, b => String.fromCharCode(b)).join(''), corpo = o.join('\n'), info = '\xfe\xff' + Array.from({ length: c.titulo.length }, (_, i) => { const k = c.titulo.charCodeAt(i); return String.fromCharCode(k >> 8, k & 255); }).join('');
    const obj = ['<</Type/Catalog/Pages 2 0 R/Lang(pt-BR)>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>',
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${L} ${H}]/Contents 4 0 R/Resources<</Font<</F1 5 0 R/F2 6 0 R>>/XObject<</Im1 7 0 R>>>>>>`, `<</Length ${corpo.length}>>\nstream\n${corpo}\nendstream`,
      '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>',
      `<</Type/XObject/Subtype/Image/Width ${tamBrasao[0]}/Height ${tamBrasao[1]}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n${jpg}\nendstream`, `<</Title${pdfTxt(info)}>>`];
    let s = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const pos = obj.map((x, i) => { const p = s.length; s += `${i + 1} 0 obj\n${x}\nendobj\n`; return p; }), xref = s.length;
    s += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${obj.length + 1}/Root 1 0 R/Info 8 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
    return Uint8Array.from(s, x => x.charCodeAt(0));
  }
  return { consolidado, letras, largura };
});
