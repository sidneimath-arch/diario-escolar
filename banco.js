/* Banco de provas no aparelho (separado do diário) e envio para o Google do usuário. Chaves: q: questão, m: modelo, f: figura, p: prova, c: ajuste. */
(function () {
  'use strict';
  let banco; const mapa = new Map(), LIMITE = 1500000;
  const abrir = () => banco || (banco = new Promise((ok, nao) => { const p = indexedDB.open('diario-provas', 1); p.onupgradeneeded = () => { p.result.createObjectStore('itens', { keyPath: 'k' }); p.result.createObjectStore('meta'); }; p.onsuccess = () => { p.result.onversionchange = () => p.result.close(); ok(p.result); }; p.onerror = () => { banco = null; nao(p.error); }; }));
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel('diario-provas') : null;
  async function transacao(modo, fn) { const db = await abrir(); return new Promise((ok, nao) => { const tx = db.transaction(['itens', 'meta'], modo); let r; try { r = fn(tx.objectStore('itens'), tx.objectStore('meta')); } catch (e) { tx.abort(); return nao(e); } tx.oncomplete = () => ok(r && r.result !== undefined && 'readyState' in r ? r.result : undefined); tx.onabort = () => nao(tx.error || new Error('não consegui guardar no aparelho.')); }); }
  async function carregar() { const l = await transacao('readonly', i => i.getAll()); mapa.clear(); l.forEach(x => mapa.set(x.k, x)); }
  const avisarAbas = () => { if (canal) canal.postMessage(1); };
  /** itens: [{ k, v, novo }]. `v` nulo apaga. Só muda a memória depois de gravar no aparelho. */
  async function gravar(itens) {
    const l = itens.map(x => { const a = mapa.get(x.k); return { k: x.k, v: x.v, rev: a ? a.rev : 0, novo: a ? !!a.novo : !!x.novo, sujo: Math.random() }; });
    await transacao('readwrite', i => { l.forEach(x => i.put(x)); }); l.forEach(x => mapa.set(x.k, x)); avisarAbas();
  }
  async function falar(conexao, corpo) {
    const fim = new AbortController(), t = setTimeout(() => fim.abort(), 180000), erro = (m, tipo) => Object.assign(new Error(m), { tipo });
    try {
      const r = await fetch(conexao.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', redirect: 'follow', signal: fim.signal, body: JSON.stringify({ chave: conexao.chave, banco: corpo }) }); let j; try { j = JSON.parse(await r.text()); } catch (e) { throw erro('O Google não respondeu como esperado. Vou tentar de novo.', 'resposta'); }
      if (!j.ok) throw erro(j.erro === 'chave' ? 'O código de conexão não vale mais. Conecte de novo em Ajustes.' : j.erro === 'ocupado' ? 'O Google está ocupado. Vou tentar de novo.' : j.erro || 'Falha no Google.', 'resposta'); if (!j.banco) throw erro('O script do Google ainda não tem o banco de provas.', 'resposta'); return j.banco;
    } catch (e) { throw e.tipo ? e : erro(navigator.onLine === false ? 'Sem internet.' : 'Não consegui falar com o Google.', 'rede'); } finally { clearTimeout(t); }
  }
  /** Caracteres fora do plano básico vão escapados: o texto é dividido em pedaços e não pode ser cortado no meio de um deles. */
  const json = v => JSON.stringify(v).replace(/[\ud800-\udfff]/g, c => '\\u' + c.charCodeAt(0).toString(16));
  const sujos = () => [...mapa.values()].filter(x => x.sujo);
  async function rodada(conexao, meta) {
    const envio = []; let soma = 0; for (const x of sujos()) { const v = x.v === null ? null : json(x.v), n = v ? v.length : 0; if (envio.length && (soma + n > LIMITE || envio.length >= 150)) break; soma += n; envio.push({ x, o: { k: x.k, v, novo: !!x.novo, nivel: x.v && x.v.nivel, assunto: x.v && x.v.assunto } }); }
    const r = await falar(conexao, { desde: meta.desde, itens: envio.map(e => e.o) }), poe = [], tira = [], mandei = new Map(envio.map(e => [e.x.k, e.x.sujo])), limpo = new Set();
    r.gravados.forEach(g => { const a = mapa.get(g.k); if (!a || a.sujo !== mandei.get(g.k)) return; limpo.add(g.k); if (a.v === null && g.rev) tira.push(g.k); else poe.push(Object.assign({}, a, { sujo: 0, novo: false, rev: g.rev || a.rev })); });
    r.itens.forEach(s => { const a = mapa.get(s.k); if (a && a.sujo && !limpo.has(s.k)) return; const i = poe.findIndex(p => p.k === s.k); if (i >= 0) poe.splice(i, 1); if (s.v === null) tira.push(s.k); else poe.push({ k: s.k, v: JSON.parse(s.v), rev: s.rev, novo: false, sujo: 0 }); });
    const nova = { url: conexao.url, desde: r.ate }; await transacao('readwrite', (i, m) => { poe.forEach(x => i.put(x)); tira.forEach(k => i.delete(k)); m.put(nova, 'sinc'); }); poe.forEach(x => mapa.set(x.k, x)); tira.forEach(k => mapa.delete(k));
    return { mais: r.mais || (envio.length > 0 && sujos().length > 0), mudou: poe.length + tira.length > 0, meta: nova };
  }
  async function sincronizar(conexao) {
    const tudo = async () => {
      await carregar(); let meta = await transacao('readonly', (i, m) => m.get('sinc')) || { url: '', desde: 0 }, mudou = false;
      if (meta.url !== conexao.url) { const l = [...mapa.values()].filter(x => meta.url && x.v !== null).map(x => Object.assign({}, x, { novo: true, sujo: x.sujo || Math.random(), rev: 0 })); await transacao('readwrite', i => { l.forEach(x => i.put(x)); }); l.forEach(x => mapa.set(x.k, x)); meta = { url: conexao.url, desde: 0 }; }
      for (let n = 0; n < 200; n++) { const r = await rodada(conexao, meta); meta = r.meta; mudou = mudou || r.mudou; if (!r.mais) break; } if (mudou) avisarAbas(); return { estado: 'ok', mudou };
    };
    try { return navigator.locks ? await navigator.locks.request('provas-sync', { ifAvailable: true }, t => t ? tudo() : { estado: 'ocupado' }) : await tudo(); } catch (e) { return { estado: e.tipo || 'erro', msg: e.message }; }
  }
  window.Banco = { carregar, gravar, sincronizar, ler: k => { const x = mapa.get(k); return x && x.v; }, todos: t => [...mapa.values()].filter(x => x.v !== null && x.k[0] === t).map(x => x.v), pendentes: () => sujos().length, aoMudar: f => { if (canal) canal.onmessage = f; } };
})();
