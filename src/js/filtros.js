/* ==========================================================
   SGD • Barra de filtros (dropdowns) compartilhada pelas telas
   Campos disponíveis:
     dispositivo · produto · categoria · laudo (tipo de laudo) ·
     aprovados (dispositivo com laudo aprovado) · inicio · fim · status

   Uso:
     const F = Filtros.criar(elemento, {
       campos: ['dispositivo', 'produto', 'categoria', 'aprovados', 'inicio', 'fim', 'status'],
       status: [['andamento', 'Em andamento'], …],   // opções do filtro de status
       padrao: { status: 'pendente' },               // valores iniciais (opcional)
       ajuda:  { inicio: 'texto do tooltip' },       // explica a qual data o filtro se refere
       onChange: draw
     });
     F.opcoes('dispositivo', ['DMP010100', …]);       // preenche/atualiza um dropdown
     F.valores()   → { dispositivo, produto, categoria, laudo, aprovados, inicio, fim, status }

   Carregar DEPOIS de laudos.js, categorias.js, produtos.js e layout.js.
   ========================================================== */
(function () {
  'use strict';
  const esc = SGD.esc;
  const chave = (s) => String(s || '').trim().toLowerCase();
  const dois = (n) => String(n).padStart(2, '0');
  const TIPOS_LAUDO = ['liberacao', 'corretiva', 'preventiva'];

  const CAMPOS = {
    dispositivo: { rotulo: 'Dispositivo', todos: 'Todos os dispositivos' },
    produto: { rotulo: 'Produto', todos: 'Todos os produtos' },
    categoria: { rotulo: 'Categoria', todos: 'Todas as categorias' },
    laudo: { rotulo: 'Tipo de laudo', todos: 'Todos os tipos de laudo' },
    aprovados: {
      rotulo: 'Laudos aprovados', todos: 'Todos',
      opcoes: [['liberacao', 'Com liberação aprovada'], ['corretiva', 'Com corretiva aprovada'], ['preventiva', 'Com preventiva aprovada'], ['nenhum', 'Sem nenhum laudo aprovado']]
    },
    inicio: { rotulo: 'Data início', data: true },
    fim: { rotulo: 'Data fim', data: true },
    status: { rotulo: 'Status', todos: 'Todos os status' }
  };

  /* 'YYYY-MM-DD' no horário local */
  const diaLocal = (iso) => {
    if (!iso) return '';
    const t = new Date(iso);
    return isNaN(t) ? '' : t.getFullYear() + '-' + dois(t.getMonth() + 1) + '-' + dois(t.getDate());
  };

  const unicos = (lista) => {
    const vistos = new Set(), r = [];
    lista.forEach((v) => { const k = chave(v); if (k && !vistos.has(k)) { vistos.add(k); r.push(String(v)); } });
    return r;
  };

  function criar(el, cfg) {
    const campos = cfg.campos, padrao = cfg.padrao || {}, ajuda = cfg.ajuda || {}, ctl = {};
    el.classList.add('fbar');
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', 'Filtros');
    el.innerHTML = campos.map((c) => {
      const d = CAMPOS[c], dica = ajuda[c] ? ` title="${esc(ajuda[c])}"` : '';
      if (d.data) return `<label class="fl"${dica}><span>${d.rotulo}</span><input type="date" data-f="${c}" aria-label="${d.rotulo}"></label>`;
      return `<label class="fl"${dica}><span>${d.rotulo}</span><select data-f="${c}" aria-label="Filtrar por ${d.rotulo.toLowerCase()}"></select></label>`;
    }).join('') + '<button type="button" class="btn sm fbar__limpar" data-limpar>Limpar filtros</button>';
    campos.forEach((c) => { ctl[c] = el.querySelector(`[data-f="${c}"]`); });

    function montar(c, lista, valor) {
      const d = CAMPOS[c], s = ctl[c];
      s.innerHTML = `<option value="">${d.todos}</option>` + lista.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
      s.value = valor && lista.some(([v]) => v === valor) ? valor : '';
    }

    function opcoes(c, lista) {
      if (!ctl[c]) return;
      const atual = ctl[c].value;
      let itens;
      if (c === 'produto') itens = unicos([...Produtos.listar().map((p) => p.nome), ...(lista || []).map((n) => Produtos.nome(n))]);
      else if (c === 'categoria') itens = unicos([...Categorias.listar().map((t) => t.nome), ...(lista || []).map((n) => Categorias.nome(n))]);
      else itens = unicos(lista || []);
      if (c === 'dispositivo') itens.sort();
      else itens.sort((a, b) => a.localeCompare(b, 'pt-BR'));
      montar(c, itens.map((v) => [v, v]), atual);
    }

    function limpar() {
      campos.forEach((c) => { ctl[c].value = padrao[c] || ''; });
      limites();
    }

    // Impede um período invertido (início depois do fim)
    function limites() {
      if (ctl.inicio && ctl.fim) { ctl.fim.min = ctl.inicio.value || ''; ctl.inicio.max = ctl.fim.value || ''; }
    }

    // Valores iniciais
    if (ctl.laudo) montar('laudo', TIPOS_LAUDO.map((k) => [k, Laudos.TIPOS[k]]), padrao.laudo);
    if (ctl.aprovados) montar('aprovados', CAMPOS.aprovados.opcoes, padrao.aprovados);
    if (ctl.status) montar('status', cfg.status || Object.entries(Laudos.STATUS), padrao.status);
    if (ctl.produto) opcoes('produto', []);
    if (ctl.categoria) opcoes('categoria', []);
    if (ctl.dispositivo) opcoes('dispositivo', []);
    if (ctl.inicio && padrao.inicio) ctl.inicio.value = padrao.inicio;
    if (ctl.fim && padrao.fim) ctl.fim.value = padrao.fim;
    limites();

    const mudou = () => { limites(); if (cfg.onChange) cfg.onChange(valores()); };
    el.addEventListener('change', (e) => { if (e.target.closest('[data-f]')) mudou(); });
    el.addEventListener('input', (e) => { if (e.target.type === 'date') mudou(); });
    el.querySelector('[data-limpar]').addEventListener('click', () => { limpar(); mudou(); });

    function valores() {
      const v = {};
      campos.forEach((c) => { v[c] = ctl[c].value; });
      return v;
    }
    return { valores, opcoes, limpar };
  }

  /* ---------- Predicados ---------- */

  /* { CÓDIGO: { liberacao: n, corretiva: n, preventiva: n } } — somente laudos aprovados */
  function mapaAprovados() {
    const m = {};
    Laudos.aprovados().forEach((l) => {
      const c = Laudos.normCod(l.dados.codigo);
      if (!c) return;
      (m[c] = m[c] || { liberacao: 0, corretiva: 0, preventiva: 0 })[l.tipo] += 1;
    });
    return m;
  }

  const aprovPassa = (valor, cont) => {
    if (!valor) return true;
    cont = cont || {};
    if (valor === 'nenhum') return !TIPOS_LAUDO.some((k) => cont[k] > 0);
    return cont[valor] > 0;
  };
  const igual = (a, b) => chave(a) === chave(b);
  const dataPassa = (v, ini, fim) => {
    if (v.inicio && (!ini || ini < v.inicio)) return false;
    if (v.fim && (!fim || fim > v.fim)) return false;
    return true;
  };

  /* Laudo (lista "Meus laudos", aprovação, histórico).
     datas: { ini, fim } em ISO — padrão: início = criação, fim = envio (ou última atualização). */
  function laudo(l, v, mapa, datas) {
    const x = l.dados || {};
    if (v.dispositivo && Laudos.normCod(x.codigo) !== Laudos.normCod(v.dispositivo)) return false;
    if (v.produto && !igual(Produtos.nome(x.produto), v.produto)) return false;
    if (v.categoria && !igual(Categorias.nome(x.categoria), v.categoria)) return false;
    if (v.laudo && l.tipo !== v.laudo) return false;
    if (v.status && l.status !== v.status) return false;
    if (v.aprovados && !aprovPassa(v.aprovados, (mapa || mapaAprovados())[Laudos.normCod(x.codigo)])) return false;
    const dt = datas || { ini: l.criado, fim: l.enviado || l.atualizado };
    return dataPassa(v, diaLocal(dt.ini), diaLocal(dt.fim));
  }

  /* Dispositivo (tela "Dispositivos"). O status é decidido pela tela (depende do laudo escolhido). */
  function dispositivo(d, v) {
    if (v.dispositivo && Laudos.normCod(d.cod) !== Laudos.normCod(v.dispositivo)) return false;
    if (v.produto && !igual(d.produto, v.produto)) return false;
    if (v.categoria && !igual(d.categoria, v.categoria)) return false;
    if (v.aprovados && !aprovPassa(v.aprovados, d.cont)) return false;
    return dataPassa(v, d.data, d.data);
  }

  window.Filtros = { criar, laudo, dispositivo, mapaAprovados, diaLocal };
})();
