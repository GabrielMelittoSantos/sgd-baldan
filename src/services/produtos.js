/* ==========================================================
   SGD • Produtos (campo "Produto" dos laudos)
   - A lista completa fica em localStorage ('sgd:produtos:v2').
     Os produtos iniciais (PADRAO) só são usados na primeira execução:
     depois disso a gestão pode ADICIONAR, EDITAR e EXCLUIR qualquer um,
     inclusive os iniciais (mesmo comportamento das Categorias).
   - Ao renomear, laudos e dispositivos antigos continuam apontando para
     o novo nome (mapa de apelidos em 'sgd:produtos:alias').
   - Todo <select data-produtos> da página é preenchido automaticamente.
   Carregar DEPOIS de auth.js e ANTES dos scripts que usam Produtos.
   ========================================================== */
(function () {
  'use strict';
  const KEY = 'sgd:produtos:v2';
  const KEY_ALIAS = 'sgd:produtos:alias';
  const LEGADO = 'sgd:produtos'; // formato antigo (só continha os extras)
  const PADRAO = ['Plataforma Dianteira', 'Base de Corte'];

  const chave = (s) => String(s || '').trim().toLowerCase();
  const textoValido = (n) => typeof n === 'string' && n.trim();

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
    if (Array.isArray(salvo)) return salvo.filter(textoValido);
    const lista = [...PADRAO];
    const extras = ler(LEGADO);
    if (Array.isArray(extras)) extras.forEach((n) => { if (textoValido(n) && !lista.some((x) => chave(x) === chave(n))) lista.push(n); });
    return lista;
  }
  const gravar = (l) => gravarChave(KEY, l);
  const apelidos = () => { const a = ler(KEY_ALIAS); return a && typeof a === 'object' && !Array.isArray(a) ? a : {}; };

  const listar = () => carregar().map((n) => ({ nome: n }));

  /* Nome atual de um produto (resolve renomeações). Desconhecido → devolve como veio. */
  function nome(n) {
    const l = carregar();
    let k = chave(n);
    let t = l.find((x) => chave(x) === k);
    if (t) return t;
    const a = apelidos();
    for (let i = 0; i < 5 && a[k]; i++) {
      k = chave(a[k]);
      t = l.find((x) => chave(x) === k);
      if (t) return t;
    }
    return n;
  }
  const existe = (n) => { const k = chave(nome(n)); return carregar().some((x) => chave(x) === k); };

  const exigeAdmin = () => {
    const s = Auth.sessao();
    if (!s || !s.admin) throw new Error('Apenas a gestão pode criar, editar ou excluir produtos.');
  };

  function validar(n, ignorar) {
    n = String(n || '').trim().replace(/\s+/g, ' ');
    if (!n) throw new Error('Informe o nome do produto.');
    if (n.length > 40) throw new Error('O nome do produto deve ter no máximo 40 caracteres.');
    if (carregar().some((x) => chave(x) !== chave(ignorar) && chave(x) === chave(n))) throw new Error('Já existe um produto com esse nome.');
    return n;
  }

  function adicionar(n) {
    exigeAdmin();
    n = validar(n, null);
    gravar([...carregar(), n]);
    const a = apelidos();
    if (a[chave(n)]) { delete a[chave(n)]; gravarChave(KEY_ALIAS, a); }
    return n;
  }

  function editar(atual, n) {
    exigeAdmin();
    const lista = carregar(), i = lista.findIndex((x) => chave(x) === chave(atual));
    if (i < 0) throw new Error('Produto não encontrado.');
    n = validar(n, atual);
    const antigo = lista[i];
    lista[i] = n;
    gravar(lista);
    if (chave(antigo) !== chave(n)) {
      const a = apelidos();
      Object.keys(a).forEach((k) => { if (chave(a[k]) === chave(antigo)) a[k] = n; });
      a[chave(antigo)] = n;
      delete a[chave(n)];
      gravarChave(KEY_ALIAS, a);
    }
    return n;
  }

  function remover(n) {
    exigeAdmin();
    const k = chave(nome(n));
    const lista = carregar();
    if (!lista.some((x) => chave(x) === k)) return;
    gravar(lista.filter((x) => chave(x) !== k));
  }

  // Preenche um <select> mantendo o primeiro <option> (placeholder)
  function preencher(sel) {
    const atual = sel.value;
    [...sel.querySelectorAll('option')].forEach((o, i) => { if (i > 0) o.remove(); });
    listar().forEach((p) => sel.append(new Option(p.nome, p.nome)));
    if (atual) sel.value = atual;
  }

  window.Produtos = { PADRAO, listar, existe, nome, adicionar, editar, remover, preencher };
  document.querySelectorAll('select[data-produtos]').forEach(preencher);
})();
