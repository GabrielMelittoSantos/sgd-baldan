/* ==========================================================
   SGD • Categorias de dispositivo (Solda, Montagem, Matriz…) com cor
   - NÃO confundir com "tipo do laudo" (liberação/corretiva/preventiva)
     nem com "tipo da falha" (campo da corretiva).
   - A lista completa fica em localStorage ('sgd:categorias:v2').
     As categorias iniciais (PADRAO) só são usadas na primeira execução:
     depois disso a gestão pode ADICIONAR, EDITAR (nome e cor) e EXCLUIR
     qualquer uma, inclusive as iniciais.
   - Ao renomear, laudos e dispositivos antigos continuam apontando para
     o novo nome (mapa de apelidos em 'sgd:categorias:alias').
   - Todo <select data-categorias> da página é preenchido automaticamente.
   Carregar DEPOIS de auth.js e ANTES dos scripts que usam Categorias.
   ========================================================== */
(function () {
  'use strict';
  const KEY = 'sgd:categorias:v2';
  const KEY_ALIAS = 'sgd:categorias:alias';
  const LEGADO = ['sgd:categorias', 'sgd:tipos']; // formatos antigos (só continham as extras)
  const NEUTRA = '#5b6b82'; // categoria desconhecida / excluída / vazia

  const PADRAO = [
    { nome: 'Solda',               cor: '#7b4fd0' },
    { nome: 'Montagem',            cor: '#1f6fe0' },
    { nome: 'Matriz',              cor: '#c2410c' },
    { nome: 'Aferição',            cor: '#0f9d58' },
    { nome: 'Ferramenta de dobra', cor: '#be185d' },
    { nome: 'Furadeira',           cor: '#12a3a8' },
    { nome: 'Usinagem',            cor: '#d98a1c' },
    { nome: 'Placa de moldagem',   cor: '#4d7c0f' }
  ];

  // Sugestões de cor para novas categorias (a gestão pode trocar no seletor)
  const SUGESTOES = ['#e11d48', '#0ea5e9', '#a16207', '#9333ea', '#14b8a6', '#f97316', '#6366f1', '#84cc16'];

  const chave = (s) => String(s || '').trim().toLowerCase();
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const HEX = /^#[0-9a-f]{6}$/i;
  const valida = (t) => t && typeof t.nome === 'string' && t.nome.trim() && HEX.test(t.cor);

  // Leitura com cache (só reprocessa o JSON quando o conteúdo muda)
  const cache = {};
  const ler = (k) => {
    let raw = null;
    try { raw = localStorage.getItem(k); } catch (_) { return null; }
    if (cache[k] && cache[k].raw === raw) return cache[k].val;
    let val = null;
    try { val = JSON.parse(raw); } catch (_) { val = null; }
    cache[k] = { raw, val };
    return val;
  };
  const gravarChave = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); }
    catch (_) { throw new Error('Não foi possível salvar (armazenamento cheio).'); }
  };

  function carregar() {
    const salvo = ler(KEY);
    if (Array.isArray(salvo)) return salvo.filter(valida).map((t) => ({ nome: t.nome, cor: t.cor.toLowerCase() }));
    // Primeira execução: categorias iniciais + extras criadas nas versões antigas
    const lista = PADRAO.map((t) => ({ ...t }));
    LEGADO.forEach((k) => {
      const l = ler(k);
      if (Array.isArray(l)) l.forEach((t) => {
        if (valida(t) && !lista.some((x) => chave(x.nome) === chave(t.nome))) lista.push({ nome: t.nome, cor: t.cor.toLowerCase() });
      });
    });
    return lista;
  }
  const gravar = (l) => gravarChave(KEY, l);
  const apelidos = () => { const a = ler(KEY_ALIAS); return a && typeof a === 'object' && !Array.isArray(a) ? a : {}; };

  const listar = () => carregar();

  /* Nome atual de uma categoria (resolve renomeações). Desconhecida → devolve como veio. */
  function nome(n) {
    const l = carregar();
    let k = chave(n);
    const achar = (kk) => l.find((t) => chave(t.nome) === kk);
    let t = achar(k);
    if (t) return t.nome;
    const a = apelidos();
    for (let i = 0; i < 5 && a[k]; i++) {   // limite evita ciclos
      k = chave(a[k]);
      t = achar(k);
      if (t) return t.nome;
    }
    return n;
  }
  const obter = (n) => { const k = chave(nome(n)); return carregar().find((t) => chave(t.nome) === k) || null; };
  const cor = (n) => (obter(n) || {}).cor || NEUTRA;

  // Texto escuro sobre cores claras, branco sobre cores escuras
  const textoSobre = (hex) => {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 160 ? '#10151c' : '#ffffff';
  };

  const pill = (n) => {
    const c = cor(n), t = (obter(n) || {}).nome || nome(n) || '—';
    return `<span class="pill" style="--pill:${c};color:${textoSobre(c)}">${esc(t)}</span>`;
  };

  const exigeAdmin = () => {
    const s = Auth.sessao();
    if (!s || !s.admin) throw new Error('Apenas a gestão pode criar, editar ou excluir categorias.');
  };

  function validar(nomeNovo, corHex, ignorar) {
    nomeNovo = String(nomeNovo || '').trim().replace(/\s+/g, ' ');
    corHex = String(corHex || '').toLowerCase();
    if (!nomeNovo) throw new Error('Informe o nome da categoria.');
    if (nomeNovo.length > 30) throw new Error('O nome da categoria deve ter no máximo 30 caracteres.');
    if (!HEX.test(corHex)) throw new Error('Escolha uma cor válida.');
    const outras = carregar().filter((t) => chave(t.nome) !== chave(ignorar));
    if (outras.some((t) => chave(t.nome) === chave(nomeNovo))) throw new Error('Já existe uma categoria com esse nome.');
    if (outras.some((t) => t.cor === corHex)) throw new Error('Essa cor já é usada por outra categoria. Escolha uma cor diferente.');
    return { nome: nomeNovo, cor: corHex };
  }

  function adicionar(n, corHex) {
    exigeAdmin();
    const novo = validar(n, corHex, null);
    gravar([...carregar(), novo]);
    const a = apelidos();               // um nome reaproveitado deixa de ser apelido de outra categoria
    if (a[chave(novo.nome)]) { delete a[chave(novo.nome)]; gravarChave(KEY_ALIAS, a); }
    return obter(novo.nome);
  }

  function editar(atual, n, corHex) {
    exigeAdmin();
    const lista = carregar(), i = lista.findIndex((t) => chave(t.nome) === chave(atual));
    if (i < 0) throw new Error('Categoria não encontrada.');
    const novo = validar(n, corHex, atual);
    const antigo = lista[i].nome;
    lista[i] = novo;
    gravar(lista);
    if (chave(antigo) !== chave(novo.nome)) {
      const a = apelidos();
      Object.keys(a).forEach((k) => { if (chave(a[k]) === chave(antigo)) a[k] = novo.nome; });
      a[chave(antigo)] = novo.nome;
      delete a[chave(novo.nome)];
      gravarChave(KEY_ALIAS, a);
    }
    return novo;
  }

  function remover(n) {
    exigeAdmin();
    const k = chave(nome(n));
    const lista = carregar();
    if (!lista.some((t) => chave(t.nome) === k)) return;
    gravar(lista.filter((t) => chave(t.nome) !== k));
  }

  const sugerirCor = () => {
    const usadas = carregar().map((t) => t.cor);
    return SUGESTOES.find((c) => !usadas.includes(c)) || '#ffffff';
  };

  // Preenche um <select> mantendo o primeiro <option> (placeholder)
  function preencher(sel) {
    const atual = sel.value;
    [...sel.querySelectorAll('option')].forEach((o, i) => { if (i > 0) o.remove(); });
    listar().forEach((t) => sel.append(new Option(t.nome, t.nome)));
    if (atual) sel.value = atual;
  }

  window.Categorias = { PADRAO, listar, obter, nome, cor, pill, adicionar, editar, remover, sugerirCor, preencher, textoSobre, NEUTRA };
  document.querySelectorAll('select[data-categorias]').forEach(preencher);
})();
