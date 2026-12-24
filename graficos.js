/* Gráficos em SVG. Todo texto passa por esc(). */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const topo = (x, y, w, h) => { const r = Math.min(4, h, w / 2); return h <= 0 ? '' : `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; };
  const legenda = it => `<div class="legenda">${it.map(i => `<span><i class="${i.forma || 'q'}" style="--c:${i.cor}"></i>${esc(i.nome)}</span>`).join('')}</div>`;
  /** Colunas simples ou agrupadas. series: [{nome,cor,v:[]}] */
  function colunas({ titulo, cats, series, max, fmt, ref, refNome }) {
    const W = 460, H = 220, e = 46, b = 28, t = 18, ph = H - b - t, pw = W - e - 6, teto = max || Math.max(1, ...series.flatMap(s => s.v).filter(v => v != null)) * 1.12, y = v => t + ph - v / teto * ph;
    const g = pw / cats.length, n = series.length, lb = Math.min(44, (g * .72 - (n - 1) * 2) / n), linhas = [0, .25, .5, .75, 1].map(k => k * teto);
    let s = linhas.map(v => `<line class="grade" x1="${e}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}"/>${max ? `<text class="eixo" x="${e - 6}" y="${y(v) + 4}" text-anchor="end">${esc(fmt(v))}</text>` : ''}`).join('');
    cats.forEach((c, i) => { const x0 = e + g * i + (g - (lb * n + 2 * (n - 1))) / 2;
      s += `<text class="eixo" x="${e + g * (i + .5)}" y="${H - 9}" text-anchor="middle">${esc(c)}</text>`;
      series.forEach((se, k) => { const v = se.v[i]; if (v == null) return; const x = x0 + k * (lb + 2), yy = y(v);
        s += `<path d="${topo(x, yy, lb, t + ph - yy)}" fill="${se.cor}"/><text class="rotulo" x="${x + lb / 2}" y="${yy - 5}" text-anchor="middle">${esc(fmt(v))}</text><rect class="alvo" x="${x}" y="${t}" width="${lb}" height="${ph}" data-dica="${esc(`${c}${n > 1 ? ' · ' + se.nome : ''}: ${fmt(v)}`)}"/>`; }); });
    if (ref != null) s += `<line class="ref" x1="${e}" x2="${W - 6}" y1="${y(ref)}" y2="${y(ref)}"/>`;
    const leg = (n > 1 ? series.map(x => ({ nome: x.nome, cor: x.cor })) : []).concat(ref != null ? [{ nome: refNome, cor: 'var(--mudo)', forma: 't' }] : []);
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(titulo)}">${s}</svg>${leg.length ? legenda(leg) : ''}`;
  }
  function dispersao({ alunos, media, freqMin, maxAno }) {
    const W = 460, H = 270, e = 34, b = 38, t = 10, x0 = Math.min(.5, ...alunos.map(a => Math.floor(a.freq * 10) / 10)), x = f => e + 8 + (f - x0) / (1 - x0) * (W - e - 24), y = p => t + (H - b - t) * (1 - p / maxAno); let s = '';
    for (let p = 0; p <= maxAno + 1e-9; p += maxAno / 6) s += `<line class="grade" x1="${e}" x2="${W - 6}" y1="${y(p)}" y2="${y(p)}"/><text class="eixo" x="${e - 6}" y="${y(p) + 4}" text-anchor="end">${Math.round(p)}</text>`;
    for (let f = x0; f <= 1.001; f += .1) s += `<text class="eixo" x="${x(f)}" y="${H - 22}" text-anchor="middle">${Math.round(f * 100)}%</text>`;
    s += `<text class="eixo" x="${(W + e) / 2}" y="${H - 5}" text-anchor="middle">Frequência</text><line class="ref" x1="${e}" x2="${W - 6}" y1="${y(media)}" y2="${y(media)}"/><line class="ref" x1="${x(freqMin)}" x2="${x(freqMin)}" y1="${t}" y2="${H - b}"/>`;
    alunos.forEach(a => { const cx = x(a.freq), cy = y(a.total), d = esc(`${a.nome}: ${a.total.toLocaleString('pt-BR')} pontos, ${Math.round(a.freq * 100)}% de frequência`);
      s += a.notaBaixa ? `<path d="M${cx},${cy - 6}l6,10h-12z" fill="var(--s2)" class="ponto"/>` : a.freqBaixa ? `<rect x="${cx - 5}" y="${cy - 5}" width="10" height="10" fill="var(--s3)" class="ponto"/>` : `<circle cx="${cx}" cy="${cy}" r="5" fill="var(--s1)" class="ponto"/>`;
      s += `<circle class="alvo" cx="${cx}" cy="${cy}" r="13" data-dica="${d}" data-aluno="${esc(a.nome)}"/>`; });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Frequência e pontos de cada aluno">${s}</svg>` + legenda([{ nome: 'Na média', cor: 'var(--s1)', forma: 'c' }, { nome: 'Nota abaixo', cor: 'var(--s2)', forma: 'tri' }, { nome: 'Só frequência baixa', cor: 'var(--s3)' }, { nome: 'Mínimos', cor: 'var(--mudo)', forma: 't' }]);
  }
  window.Graficos = { esc, colunas, dispersao };
})();
