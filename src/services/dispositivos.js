/* ==========================================================
   SGD • Dispositivos = cadastro de exemplo (SGD.devices) + laudos APROVADOS
   - "Última atualização" = data da aprovação mais recente de qualquer laudo.
   - Laudo de liberação aprovado de um código novo cadastra o dispositivo.
   Carregar DEPOIS de laudos.js e layout.js.
   ========================================================== */
(function () {
  'use strict';
  const N = (c) => Laudos.normCod(c);
  const fmt = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).replace(',', '');

  const dois = (n) => String(n).padStart(2, '0');
  // 'YYYY-MM-DD' no horário local (usado nos filtros de data)
  const diaISO = (iso) => { const t = new Date(iso); return t.getFullYear() + '-' + dois(t.getMonth() + 1) + '-' + dois(t.getDate()); };

  function enriquecer(d, ls) {
    // Todos os laudos do dispositivo
    const aprovados = ls.filter(l => l.status === 'aprovado');
    // Aprovação mais recente (define a "última atualização" exibida)
    const ultimaAprov = aprovados.length
      ? aprovados.slice().sort((a, b) => b.decisao.em.localeCompare(a.decisao.em))[0].decisao.em
      : null;
    // Data da última atualização no formato dos filtros (dados de exemplo trazem dd/mm/aaaa)
    const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(d.upd || '');
    const data = ultimaAprov ? diaISO(ultimaAprov) : (m ? m[3] + '-' + m[2] + '-' + m[1] : '');
  
    // Último laudo atualizado
    const ultimo = ls[0] || null;
  
    // Contagem considera somente laudos aprovados
    const cont = (tipo) =>
      aprovados.filter(l => l.tipo === tipo).length;
  
    // Status do dispositivo acompanha o laudo mais recente
    // (sem nenhum laudo = 'sem', nada está sendo preenchido)
    const status = ultimo ? ultimo.status : 'sem';

    // Laudo mais recente de cada tipo (ls já vem do mais novo ao mais antigo)
    const ultimoPorTipo = {
      liberacao: ls.find(l => l.tipo === 'liberacao') || null,
      corretiva: ls.find(l => l.tipo === 'corretiva') || null,
      preventiva: ls.find(l => l.tipo === 'preventiva') || null
    };
  
    return {
      ...d,
      // Nome atual da categoria/produto (a gestão pode renomear)
      categoria: window.Categorias ? Categorias.nome(d.categoria) : d.categoria,
      produto: window.Produtos ? Produtos.nome(d.produto) : d.produto,
      data,
      laudos: ls,
      lib: aprovados.find(l => l.tipo === 'liberacao') || null,
      ts: ultimo ? ultimo.atualizado : '',
      upd: ultimaAprov ? fmt(ultimaAprov) : d.upd,
      status,
      ultimoPorTipo,
      cont: {
        liberacao: cont('liberacao'),
        corretiva: cont('corretiva'),
        preventiva: cont('preventiva')
      }
    };
  }

  function listar() {
    const conhecidos = new Set(
      SGD.devices.map(d => N(d.cod))
    );
  
    const base = SGD.devices.map(d =>
      enriquecer(d, Laudos.porCodigo(d.cod))
    );
  
    // Dispositivos novos continuam sendo cadastrados
    // somente após aprovação de um laudo de liberação.
    const novosCodigos = new Set(
      base.map(d => N(d.cod))
    );
  
    const novos = [];
  
    const todosAprovados = Laudos.aprovados();
  
    const por = {};
  
    todosAprovados.forEach(l => {
      const c = N(l.dados.codigo);
      if (c) (por[c] = por[c] || []).push(l);
    });
  
    Object.keys(por).forEach(c => {
      if (conhecidos.has(c) || novosCodigos.has(c)) return;
  
      const lib = por[c].find(l => l.tipo === 'liberacao');
  
      if (!lib) return;
  
      const x = lib.dados;
  
      novos.push(enriquecer({
        cod: c,
        desc: 'Dispositivo de ' + (x.categoria || '—'),
        produto: x.produto || '—',
        resp: x.resp_fab || lib.autorNome,
        categoria: x.categoria || 'Outros',
        upd: '',
        status: 'aprovado',
        prox: '—',
        novo: true
      }, Laudos.porCodigo(c)));
    });
  
    return [...novos, ...base].sort(
      (a, b) => b.ts.localeCompare(a.ts)
    );
  }

  window.Dispositivos = { listar, obter: (cod) => listar().find((d) => d.cod === N(cod)) || null, fmt };
})();
