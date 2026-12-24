/* Dados guardados no aparelho (IndexedDB) e envio para a planilha. */
(function () {
  'use strict';
  const VAZIO = { base: { turmas: [] }, fila: [], problemas: [], conexao: null, ultima: null };
  let banco;
  const abrir = () => banco || (banco = new Promise((ok, nao) => { const p = indexedDB.open('diario-escolar', 1); p.onupgradeneeded = () => p.result.createObjectStore('kv'); p.onsuccess = () => { p.result.onversionchange = () => p.result.close(); ok(p.result); }; p.onerror = () => { banco = null; nao(p.error); }; }));
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel('diario') : null;
  /** Lê, altera e grava em uma só transação: duas abas abertas não perdem lançamentos uma da outra. */
  async function mutar(fn) {
    const db = await abrir();
    return new Promise((ok, nao) => {
      const tx = db.transaction('kv', fn ? 'readwrite' : 'readonly'), kv = tx.objectStore('kv'), d = {}; let erro;
      Object.keys(VAZIO).forEach(k => { kv.get(k).onsuccess = e => { d[k] = e.target.result === undefined ? structuredClone(VAZIO[k]) : e.target.result; if (Object.keys(d).length === Object.keys(VAZIO).length && fn) { try { const n = fn(d) || {}; Object.keys(n).forEach(c => { d[c] = n[c]; kv.put(n[c], c); }); } catch (x) { erro = x; tx.abort(); } } }; });
      tx.oncomplete = () => { if (fn && canal) canal.postMessage(1); ok(d); }; tx.onabort = () => nao(erro || tx.error); tx.onerror = () => {};
    });
  }
  function lerCodigo(txt) {
    const m = String(txt).trim().match(/^(\S+)#([0-9a-f]{32,128})$/i); if (!m) return null; let u; try { u = new URL(m[1]); } catch (e) { return null; }
    const google = u.protocol === 'https:' && u.hostname === 'script.google.com' && /\/exec$/.test(u.pathname), teste = ['localhost', '127.0.0.1'].includes(location.hostname) && u.origin === location.origin;
    return google || teste ? { url: u.origin + u.pathname, chave: m[2] } : null;
  }
  async function enviar(conexao, ops) {
    const fim = new AbortController(), t = setTimeout(() => fim.abort(), 120000);
    try {
      const r = await fetch(conexao.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', redirect: 'follow', signal: fim.signal, body: JSON.stringify({ chave: conexao.chave, ops }) });
      const txt = await r.text(); let j; try { j = JSON.parse(txt); } catch (e) { throw Object.assign(new Error('A planilha não respondeu como esperado. Confira se o Apps Script foi publicado para "Qualquer pessoa".'), { tipo: 'resposta' }); }
      if (!j.ok) throw Object.assign(new Error(j.erro === 'chave' ? 'O código de conexão não vale mais. Gere outro na planilha.' : j.erro === 'ocupado' ? 'A planilha está ocupada. Vou tentar de novo.' : j.erro || 'Falha na planilha.'), { tipo: j.erro === 'chave' ? 'chave' : 'resposta' });
      if (!Array.isArray(j.resultados) || !j.estado || !Array.isArray(j.estado.turmas)) throw Object.assign(new Error('Resposta incompleta da planilha.'), { tipo: 'resposta' });
      return j;
    } catch (e) { if (!e.tipo) { e.tipo = 'rede'; e.message = navigator.onLine === false ? 'Sem internet.' : 'Não consegui falar com a planilha.'; } throw e; } finally { clearTimeout(t); }
  }
  const N = window.Nucleo, LOTE = 100;
  async function rodada() {
    let d = await mutar(x => x.conexao ? { fila: x.fila.map((o, i) => Object.assign({}, o, i < LOTE ? { enviando: true } : {})) } : {});
    if (!d.conexao) return { estado: 'local' };
    const ops = d.fila.slice(0, LOTE);
    try {
      const j = await enviar(d.conexao, ops.map(o => { const c = Object.assign({}, o); delete c.enviando; delete c.incerto; return c; }));
      d = await mutar(x => {
        const r = N.receber(x.fila, ops, j.resultados), antigas = new Map(x.base.turmas.map(t => [t.id, t]));
        const turmas = j.estado.turmas.map(t => t.erro && antigas.has(t.id) ? Object.assign({}, antigas.get(t.id), { avisos: [t.erro] }) : t).filter(t => !t.erro);
        return { fila: r.fila, problemas: x.problemas.concat(r.problemas), base: { turmas }, ultima: j.estado.lidoEm };
      });
      return { estado: 'ok', resta: d.fila.length, avancou: j.resultados.length > 0 };
    } catch (e) {
      const ids = new Set(ops.map(o => o.id));
      await mutar(x => ({ fila: x.fila.map(o => ids.has(o.id) ? Object.assign({}, o, { enviando: undefined, incerto: true }) : o) }));
      return { estado: e.tipo, msg: e.message };
    }
  }
  async function sincronizar() {
    const tudo = async () => { let r; for (let i = 0; i < 50; i++) { r = await rodada(); if (r.estado !== 'ok' || !r.resta || !r.avancou) break; } return r; };
    if (!navigator.locks) return tudo();
    return navigator.locks.request('diario-sync', { ifAvailable: true }, t => t ? tudo() : { estado: 'ocupado' });
  }
  window.Armazem = { mutar, ler: () => mutar(), lerCodigo, sincronizar, VAZIO, aoMudar: f => { if (canal) canal.onmessage = f; } };
})();
