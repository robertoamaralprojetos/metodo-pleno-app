// Radar Fiscal — tela (v1.26.0). Compara DOIS caminhos do personal trainer — autônomo (pessoa física,
// com CNPJ técnico) × empresa no Simples Nacional —, registra recebimentos e despesas da atividade e
// gera relatório para o contador. Personal trainer é profissão regulamentada: não pode ser MEI.
//
// ESTIMATIVA para orientar a conversa com o contador. Todos os percentuais e valores ficam na tela
// "Parâmetros fiscais" e são editáveis (as regras mudam e variam por município). Tudo local; funciona
// offline. Lógica pura em fiscal-logic.js.

const fvEsc = (s) => Utils.escapeHtml(s == null ? '' : String(s));
const fvBRL = (n) => Utils.formatBRL(n);
const fvPct = (n, d = 1) => (n == null ? '—' : `${(Math.round(n * Math.pow(10, d)) / Math.pow(10, d)).toString().replace('.', ',')}%`);
const fvState = { year: null, month: null, editId: null };
const FV_COLORS = ['#1F3D30', '#B8860B', '#3F7CAC', '#A0522D', '#6B5B95', '#2E8B8B', '#C0507A', '#7A8B2E'];
const FV_FLAG_STYLE = { sim: { bg: '#e8f3e9', fg: '#1d5a2a', t: 'tende a abater o IR' }, nao: { bg: '#f1ebe6', fg: '#6b4a2a', t: 'não abate o IR' }, conf: { bg: '#f7eed8', fg: '#5c4a10', t: 'a confirmar com o contador' } };
const FV_RECEIPT_STORE_ID = 'fiscal-despesas'; // studentId usado nos comprovantes (store studentFiles)

function fvParams() { return FiscalLogic.params(AppState.settings && AppState.settings.fiscal); }

async function fvSave(mutator) {
  const p = fvParams();
  mutator(p);
  await saveSettingsPatch({ fiscal: p });
}

function fvStudentNames() {
  const map = {};
  (AppState.students || []).forEach((s) => { map[s.id] = s.name; });
  return map;
}

// ---------- Relatório para o contador (HTML de impressão) ----------
function fvAccountantHtml(year, incomes, p) {
  const monthly = FiscalLogic.monthlyTotals(incomes, year);
  const byStudent = FiscalLogic.byStudent(incomes, year, fvStudentNames());
  const avulsos = p.entries.filter((e) => (e.date || '').startsWith(String(year))).sort((a, b) => a.date.localeCompare(b.date));
  const despesas = p.expenses.filter((e) => (e.date || '').startsWith(String(year))).sort((a, b) => a.date.localeCompare(b.date));
  const cpf = Profile.cpf(); const cnpj = Profile.cnpj();
  const th = 'style="border:1px solid #999;padding:5px 6px;background:#eef3ef;text-align:right;font-size:11px;"';
  const thl = 'style="border:1px solid #999;padding:5px 6px;background:#eef3ef;text-align:left;font-size:11px;"';
  const td = 'style="border:1px solid #bbb;padding:4px 6px;text-align:right;font-size:11px;"';
  const tdl = 'style="border:1px solid #bbb;padding:4px 6px;text-align:left;font-size:11px;"';
  const ident = [Profile.name(), cpf ? `CPF ${cpf}` : '', cnpj ? `CNPJ ${cnpj}` : ''].filter(Boolean).join(' · ');
  const total = monthly[11].acum;
  return `
  <div style="font-family:'Segoe UI',Arial,sans-serif;color:#222;font-size:12.5px;line-height:1.45;">
    ${Profile.docHeaderHtml('Relatório de recebimentos', `Ano-calendário ${year}${ident ? ' &nbsp;·&nbsp; ' + fvEsc(ident) : ''}`)}
    <p style="margin:0 0 10px;">Recebimentos e despesas registrados no Método Pleno, por data. Estimativa para orientar a conversa com o contador; confirme os valores com ele. Total do ano: <strong>${fvBRL(total)}</strong>.</p>
    <h3 style="font-size:14px;margin:12px 0 6px;">Recebimentos por mês</h3>
    <table style="border-collapse:collapse;width:100%;">
      <thead><tr><th ${thl}>Mês</th><th ${th}>Alunos</th><th ${th}>Avulsos</th><th ${th}>Total do mês</th><th ${th}>Acumulado</th></tr></thead>
      <tbody>${monthly.map((m) => `<tr><td ${tdl}>${m.label}/${year}</td><td ${td}>${fvBRL(m.alunos)}</td><td ${td}>${fvBRL(m.avulsos)}</td><td ${td}><strong>${fvBRL(m.total)}</strong></td><td ${td}>${fvBRL(m.acum)}</td></tr>`).join('')}
      <tr><td ${tdl}><strong>Total</strong></td><td ${td}><strong>${fvBRL(monthly.reduce((n, m) => n + m.alunos, 0))}</strong></td><td ${td}><strong>${fvBRL(monthly.reduce((n, m) => n + m.avulsos, 0))}</strong></td><td ${td}><strong>${fvBRL(total)}</strong></td><td ${td}></td></tr></tbody>
    </table>
    <h3 style="font-size:14px;margin:16px 0 6px;">Recebimentos por aluno</h3>
    ${byStudent.length ? `<table style="border-collapse:collapse;width:100%;">
      <thead><tr><th ${thl}>Aluno</th>${FiscalLogic.MONTHS.map((m) => `<th ${th}>${m}</th>`).join('')}<th ${th}>Total</th></tr></thead>
      <tbody>${byStudent.map((r) => `<tr><td ${tdl}>${fvEsc(r.name)}</td>${r.months.map((v) => `<td ${td}>${v ? fvBRL(v).replace('R$', '').trim() : '—'}</td>`).join('')}<td ${td}><strong>${fvBRL(r.total).replace('R$', '').trim()}</strong></td></tr>`).join('')}</tbody>
    </table>` : '<p style="margin:0;">Nenhum pagamento de aluno registrado neste ano.</p>'}
    <h3 style="font-size:14px;margin:16px 0 6px;">Lançamentos avulsos</h3>
    ${avulsos.length ? `<table style="border-collapse:collapse;width:100%;">
      <thead><tr><th ${thl}>Data</th><th ${thl}>Descrição</th><th ${th}>Valor</th></tr></thead>
      <tbody>${avulsos.map((e) => `<tr><td ${tdl}>${Utils.formatDateBR(e.date)}</td><td ${tdl}>${fvEsc(e.desc || 'Recebimento avulso')}</td><td ${td}>${fvBRL(FiscalLogic.num(e.amount))}</td></tr>`).join('')}</tbody>
    </table>` : '<p style="margin:0;">Nenhum lançamento avulso neste ano.</p>'}
    <h3 style="font-size:14px;margin:16px 0 6px;">Despesas da atividade</h3>
    ${despesas.length ? `<table style="border-collapse:collapse;width:100%;">
      <thead><tr><th ${thl}>Data</th><th ${thl}>Categoria</th><th ${thl}>Local / fornecedor</th><th ${thl}>Comprovante</th><th ${thl}>Abate o IR?</th><th ${th}>Valor</th></tr></thead>
      <tbody>${despesas.map((e) => `<tr><td ${tdl}>${Utils.formatDateBR(e.date)}</td><td ${tdl}>${fvEsc(FiscalLogic.cat(e.cat).label)}</td><td ${tdl}>${fvEsc(e.place || '—')}</td><td ${tdl}>${fvEsc((FiscalLogic.DOC_TYPES.find((d) => d.key === e.doc) || FiscalLogic.DOC_TYPES[3]).label)}</td><td ${tdl}>${fvEsc(FiscalLogic.FLAG_LABEL[FiscalLogic.flag(e.cat, p)])}</td><td ${td}>${fvBRL(FiscalLogic.num(e.amount))}</td></tr>`).join('')}
      <tr><td ${tdl} colspan="5"><strong>Total</strong></td><td ${td}><strong>${fvBRL(despesas.reduce((n, e) => n + FiscalLogic.num(e.amount), 0))}</strong></td></tr></tbody>
    </table>` : '<p style="margin:0;">Nenhuma despesa registrada neste ano.</p>'}
    <p style="margin:18px 0 0;font-size:11px;color:#777;">Relatório gerado em ${Utils.formatDateBR(Utils.todayISO())} a partir dos registros do aplicativo. É um apoio para conferência e não substitui a escrituração contábil nem a emissão de notas fiscais ou recibos.</p>
  </div>`;
}

function fvDownload(filename, text, mime) {
  const blob = new Blob(['﻿' + text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ---------- Tela ----------
function fvRenderHtml() {
  return `<div id="fx-root"><div class="mp-card"><h3>🧾 Radar Fiscal</h3><div class="mp-sub">Carregando…</div></div></div>
  <div id="mp-print-area" class="mp-print-only"></div>`;
}

const fvSelStyle = 'style="margin:0;"';
const fvH4 = (t) => `<h4 style="font-family:'Fraunces',serif;font-size:14px;margin:16px 0 6px;color:var(--verde-principal);">${t}</h4>`;
const fvBox = (bg, fg, html) => `<div style="margin-top:10px;padding:10px 14px;border-radius:10px;background:${bg};color:${fg};font-size:13.5px;line-height:1.45;">${html}</div>`;
const fvDisc = 'Estimativa para orientar a conversa com o seu contador. Confirme os percentuais e valores com ele.';

function fvNumField(label, attr, val, step = '0.01', extra = '') {
  return `<div class="mp-field"><label>${label}</label><input type="number" min="0" step="${step}" inputmode="decimal" ${attr} value="${val === 0 || val == null ? '' : val}" placeholder="0" ${extra}></div>`;
}

// Cabeçalho do comparativo / resultado
function fvCompareHtml(p, cmp, avg, cross) {
  const r = p.rates;
  const money = fvBRL;
  const row = (label, a, b, strong, note) => `<tr><td>${strong ? `<strong>${label}</strong>` : label}${note ? `<div style="font-size:11px;color:var(--texto-suave);">${note}</div>` : ''}</td><td style="text-align:right;">${strong ? `<strong>${a}</strong>` : a}</td><td style="text-align:right;">${strong ? `<strong>${b}</strong>` : b}</td></tr>`;
  const sn = cmp.sn; const pf = cmp.pf;
  const issLabel = r.issTipo === 'pct' ? `ISS (${fvPct(FiscalLogic.num(r.issValor), 2)} do faturamento)` : 'ISS (valor fixo)';
  const html = `<div class="mp-table-scroll"><table class="mp-table">
    <thead><tr><th>Custo estimado por mês</th><th style="text-align:right;">Autônomo (CNPJ técnico)</th><th style="text-align:right;">Empresa no Simples (Anexo ${sn.anexo})</th></tr></thead>
    <tbody>
      ${row(`CBS + IBS (${fvPct(FiscalLogic.num(r.cbsIbs), 2)})`, money(pf.cbs), 'no DAS')}
      ${row(issLabel, money(pf.iss), 'no DAS')}
      ${row(`DAS (alíquota efetiva ${fvPct(sn.aliq * 100, 2)})`, '—', money(sn.das))}
      ${row('INSS', money(pf.inss), money(sn.inss), false, p.profile.clt ? 'com carteira assinada: só o complemento até o teto' : 'sobre o pró-labore, na empresa')}
      ${row('Imposto de renda', money(pf.ir), money(sn.ir), false, pf.livro > 0 ? `já descontadas despesas que abatem (${money(pf.livro)})` : 'carnê-leão (autônomo) / retido do pró-labore (empresa)')}
      ${row('Contador', '—', money(sn.contador))}
      ${row('CREF (anuidade ÷ 12)', money(pf.crefPF), money(sn.cref), false, 'na empresa: pessoa física + pessoa jurídica')}
      ${row('Total de impostos e taxas', money(pf.total), money(sn.total), true)}
      ${row('Despesas da atividade', money(cmp.despesasTotal), money(cmp.despesasTotal))}
      ${row('Sobra no mês', money(cmp.sobraPf), money(cmp.sobraSn), true, 'receita menos impostos, taxas e despesas')}
    </tbody></table></div>`;
  let rec;
  const faltam = FiscalLogic.missing(p);
  if (faltam.length) rec = `<div style="margin-top:10px;padding:12px 14px;border-radius:10px;background:#fff3c4;border:1px solid #e3cf7a;color:#1b1b1b;font-size:13.5px;line-height:1.45;"><strong>Ainda não dá para recomendar um caminho.</strong> Para a comparação ser justa, faltam estes dados em <a href="#fx-params" data-fx-goto="fx-params" style="color:#000;font-weight:700;">Parâmetros fiscais</a>:<ul style="margin:6px 0 0 18px;padding:0;">${faltam.map((t) => `<li>${t}</li>`).join('')}</ul><div style="font-size:12px;margin-top:6px;">A tabela acima usa zero nesses itens, por isso o resultado ainda não vale como indicação.</div></div>`;
  else if (cmp.R <= 0) rec = fvBox('#eef3ef', '#1F3D30', 'Informe uma receita mensal (ou lance recebimentos) para ver a comparação.');
  else {
    const menor = cmp.best === 'sn' ? 'a <strong>empresa no Simples</strong>' : cmp.best === 'pf' ? 'o <strong>autônomo (CNPJ técnico)</strong>' : 'os dois caminhos';
    const eco = fvBRL(Math.abs(cmp.diff));
    let virada = '';
    if (cross.point) {
      virada = cmp.best === 'pf'
        ? ` Faltam cerca de <strong>${fvBRL(Math.max(0, cross.point - cmp.R))}</strong> por mês de faturamento para o Simples começar a compensar (a partir de uns <strong>${fvBRL(cross.point)}</strong> por mês).`
        : ` Se o faturamento cair abaixo de uns <strong>${fvBRL(cross.point)}</strong> por mês, o autônomo passa a compensar mais.`;
    } else virada = ' Neste cenário não há ponto de virada na faixa analisada.';
    rec = fvBox('#e8f3e9', '#1d3d27', `<strong>Com ${fvBRL(cmp.R)} por mês, ${menor} custa menos${cmp.best === 'igual' ? '' : `: cerca de ${eco} a menos por mês`}.</strong>${virada}<div style="font-size:12px;margin-top:6px;">${fvDisc}</div>`);
  }
  const sug = (cmp.R > 0 && !faltam.length) ? `<div class="mp-sub" style="margin:10px 0 0;">💡 <strong>Pró-labore sugerido na empresa: ${fvBRL(cmp.proLaboreIdeal)} por mês.</strong> ${sn.anexo === 'III' ? `É o valor que mantém o Fator R em ${fvPct(FiscalLogic.num(r.fatorRPct), 0)} e permite o Anexo III (alíquota menor).` : `Com o pró-labore no mínimo (Anexo V) o resultado fica mais barato nesta receita.`} ${cmp.options.length > 1 ? `Comparei os dois (Anexo III com Fator R × Anexo V) e usei o mais barato.` : ''}</div>` : '';
  const over = (sn.over && !faltam.length) ? fvBox('#fbe9dc', '#7a3510', 'Essa receita anual passa do teto do Simples Nacional. Procure o contador.') : '';
  return html + rec + sug + over;
}

async function fvBind(container) {
  const root = container.querySelector('#fx-root');
  if (!root) return;
  let payments = [];
  try { payments = await DB.getAll(DB.STORES.payments); } catch (e) { root.innerHTML = '<div class="mp-card"><div class="mp-sub">Não foi possível carregar os pagamentos.</div></div>'; return; }

  const draw = () => {
    const p = fvParams();
    const r = p.rates;
    const today = Utils.todayISO();
    const curYear = Number(today.slice(0, 4));
    if (!fvState.year) fvState.year = curYear;
    const year = fvState.year;
    const incomes = FiscalLogic.incomes(payments, p.entries);
    const monthly = FiscalLogic.monthlyTotals(incomes, year);
    const yearAcc = monthly[11].acum;
    const r12 = FiscalLogic.rolling12Range(today);
    const roll12 = FiscalLogic.sum(incomes, r12.from, r12.to);
    const avg = FiscalLogic.avgMonthly(incomes, today, 3);
    const curMonthTotal = year === curYear ? monthly[Number(today.slice(5, 7)) - 1].total : null;
    const years = Array.from(new Set([curYear, curYear - 1, ...incomes.map((i) => Number(i.date.slice(0, 4))), ...p.expenses.map((e) => Number((e.date || '0000').slice(0, 4)))].filter((y) => y > 2000))).sort((a, b) => b - a);

    const expAvg = FiscalLogic.avgExpenses(p.expenses, today, p);
    const R = p.compareMonthly != null ? p.compareMonthly : avg.avg;
    const cmp = FiscalLogic.compare(R, expAvg, p);
    const cross = FiscalLogic.crossover(expAvg, p);
    const fr = FiscalLogic.fatorR(p.folha12, roll12, r.fatorRPct);

    const expMonthly = FiscalLogic.expenseMonthly(p.expenses, year, p);
    const placeTotals = FiscalLogic.placeTotals(p.expenses, year);
    const placeColor = {};
    placeTotals.forEach((x, i) => { placeColor[x.place] = FV_COLORS[Math.min(i, FV_COLORS.length - 1)]; });
    const fixedSug = year === curYear ? FiscalLogic.fixedSuggestions(p.expenses, today, p.dismissedFixed) : [];
    const entriesSorted = [...p.entries].sort((a, b) => b.date.localeCompare(a.date));
    const places = Array.from(new Set(p.expenses.map((e) => (e.place || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const maxBar = Math.max(1, ...monthly.map((m) => m.total), ...expMonthly.map((m) => m.total));
    const selMonth = fvState.month && fvState.month.startsWith(String(year)) ? fvState.month : null;
    const editing = fvState.editId ? p.expenses.find((e) => e.id === fvState.editId) : null;
    const catOpts = (sel) => FiscalLogic.CATEGORIES.map((c) => `<option value="${c.key}" ${c.key === sel ? 'selected' : ''}>${fvEsc(c.label)}</option>`).join('');
    const docOpts = (sel) => FiscalLogic.DOC_TYPES.map((d) => `<option value="${d.key}" ${d.key === sel ? 'selected' : ''}>${d.label}</option>`).join('');
    const firstCat = editing ? editing.cat : 'academia';

    // ----- gráfico: por mês, recebido × despesas (empilhadas por local) -----
    const chart = `<div class="mp-table-scroll"><div style="display:flex;gap:6px;align-items:flex-end;height:170px;min-width:560px;padding:4px 2px 0;">
      ${expMonthly.map((e, i) => {
        const m = monthly[i];
        const hRec = Math.round((m.total / maxBar) * 150);
        const segs = Object.keys(e.byPlace).map((pl) => `<div title="${fvEsc(pl)}: ${fvBRL(e.byPlace[pl])}" style="height:${Math.max(2, Math.round((e.byPlace[pl] / maxBar) * 150))}px;background:${placeColor[pl] || FV_COLORS[0]};border-top:2px solid #fff;"></div>`).join('');
        const sel = selMonth === e.ym;
        return `<button type="button" data-fx-month="${e.ym}" style="flex:1;min-width:38px;background:${sel ? '#eef3ef' : 'transparent'};border:${sel ? '1.5px solid var(--verde-suave)' : '1.5px solid transparent'};border-radius:8px;padding:2px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;" aria-label="${e.label}: recebido ${fvBRL(m.total)}, despesas ${fvBRL(e.total)}">
          <div style="display:flex;gap:3px;align-items:flex-end;"><div style="width:12px;height:${hRec}px;background:#9bb8a7;border-radius:4px 4px 0 0;"></div><div style="width:12px;display:flex;flex-direction:column-reverse;border-radius:4px 4px 0 0;overflow:hidden;">${segs}</div></div>
          <div style="font-size:11px;color:var(--texto-suave);margin-top:3px;">${e.label}</div></button>`;
      }).join('')}
    </div></div>
    <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:12px;margin-top:6px;"><span><span style="display:inline-block;width:10px;height:10px;background:#9bb8a7;border-radius:2px;"></span> Recebido</span>${placeTotals.map((x) => `<span><span style="display:inline-block;width:10px;height:10px;background:${placeColor[x.place]};border-radius:2px;"></span> ${fvEsc(x.place)} (${fvBRL(x.total)})</span>`).join('')}</div>`;

    let detail = '';
    if (selMonth) {
      const em = expMonthly[Number(selMonth.slice(5, 7)) - 1]; const mm = monthly[Number(selMonth.slice(5, 7)) - 1];
      const items = p.expenses.filter((e) => (e.date || '').startsWith(selMonth)).sort((a, b) => a.date.localeCompare(b.date));
      detail = `<div style="margin-top:12px;padding:12px 14px;border:1px solid var(--borda);border-radius:10px;">
        <strong>${em.label}/${year}</strong> — recebido <strong>${fvBRL(mm.total)}</strong> · despesas <strong>${fvBRL(em.total)}</strong>
        ${Object.keys(em.byPlace).length ? `<div style="margin-top:6px;font-size:13px;">${Object.keys(em.byPlace).map((pl) => `<div>• ${fvEsc(pl)}: <strong>${fvBRL(em.byPlace[pl])}</strong></div>`).join('')}</div>` : '<div class="mp-sub" style="margin:6px 0 0;">Nenhuma despesa neste mês.</div>'}
        ${items.length && em.ded > mm.total ? `<div style="margin-top:6px;font-size:12.5px;color:#7a3510;">As despesas que abatem (${fvBRL(em.ded)}) passam do que você recebeu no mês: só vale abater até o valor recebido (${fvBRL(mm.total)}).</div>` : ''}</div>`;
    }

    const expList = p.expenses.filter((e) => (e.date || '').startsWith(String(year))).sort((a, b) => b.date.localeCompare(a.date));
    const expTable = expList.length ? `<div class="mp-table-scroll"><table class="mp-table"><thead><tr><th>Data</th><th>Categoria / local</th><th>Comprovante</th><th style="text-align:right;">Valor</th><th></th></tr></thead><tbody>
      ${expList.map((e) => { const f = FV_FLAG_STYLE[FiscalLogic.flag(e.cat, p)]; const semDoc = e.doc === 'nenhum' || !e.doc; return `<tr><td>${Utils.formatDateBR(e.date)}</td><td>${fvEsc(FiscalLogic.cat(e.cat).label)}${e.place ? `<div style="font-size:12px;color:var(--texto-suave);">${fvEsc(e.place)}${e.fixed ? ' · fixa mensal' : ''}</div>` : ''}<span style="display:inline-block;margin-top:3px;padding:1px 8px;border-radius:9px;font-size:11px;background:${f.bg};color:${f.fg};">${f.t}</span></td>
      <td>${fvEsc((FiscalLogic.DOC_TYPES.find((d) => d.key === e.doc) || FiscalLogic.DOC_TYPES[3]).label)}${semDoc ? '<div style="font-size:11px;color:#a02c2c;">pode não ser aceito</div>' : ''}${e.fileId ? `<div><button type="button" class="mp-btn-link" data-fx-view="${e.fileId}" style="background:none;border:0;color:var(--verde-suave);text-decoration:underline;cursor:pointer;padding:0;font-size:12px;">ver foto</button></div>` : ''}</td>
      <td style="text-align:right;">${fvBRL(FiscalLogic.num(e.amount))}</td><td style="text-align:right;white-space:nowrap;"><button type="button" class="mp-btn mp-btn-ghost" data-fx-xedit="${e.id}" style="padding:4px 10px;">Editar</button> <button type="button" class="mp-btn-danger" data-fx-xdel="${e.id}">Remover</button></td></tr>`; }).join('')}
    </tbody></table></div>` : '<div class="mp-sub" style="margin-top:8px;">Nenhuma despesa registrada neste ano.</div>';

    const catHint = FiscalLogic.cat(firstCat);

    root.innerHTML = `
    <div class="mp-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
        <div>
          <h3 style="margin-bottom:4px;">🧾 Radar Fiscal</h3>
          <div class="mp-sub" style="margin:0;">Compare o custo de ser <strong>autônomo (com CNPJ técnico)</strong> ou ter uma <strong>empresa no Simples Nacional</strong>, acompanhe o que você recebe e registre as despesas da atividade.</div>
        </div>
        <div class="mp-field" style="min-width:140px;margin:0;"><label>Ano</label><select id="fx-year">${years.map((y) => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
      </div>
      <div style="margin:12px 0 0;padding:10px 14px;border-radius:10px;background:#fff3c4;border:1px solid #e3cf7a;color:#1b1b1b;font-size:13.5px;line-height:1.45;"><strong style="color:#000;">⚠ ${fvDisc}</strong><br>Valores e regras (CNPJ técnico, CBS/IBS, tabelas do Simples) mudam e variam por cidade. Eles ficam em <a href="#fx-params" data-fx-goto="fx-params" style="color:#000;font-weight:700;">Parâmetros fiscais</a>, no fim desta tela, e você pode corrigir quando o contador orientar.</div>
      ${p.ackAt ? '' : `<div style="margin-top:10px;padding:12px 14px;border-radius:10px;background:#fbe9dc;color:#3a1a05;font-size:13.5px;"><strong>Antes de usar:</strong> o Radar Fiscal é uma <strong>estimativa</strong> e não substitui o contador. Mostre os resultados a ele antes de decidir qualquer coisa.<div style="margin-top:8px;"><button type="button" class="mp-btn" id="fx-ack">Entendi</button></div></div>`}
    </div>

    <div class="mp-kpis" style="margin-top:20px;">
      <div class="mp-kpi"><div class="mp-kpi-label">Recebido no mês atual</div><div class="mp-kpi-value" style="font-size:22px;">${curMonthTotal == null ? '—' : fvBRL(curMonthTotal)}</div></div>
      <div class="mp-kpi"><div class="mp-kpi-label">Acumulado em ${year}</div><div class="mp-kpi-value" style="font-size:22px;">${fvBRL(yearAcc)}</div></div>
      <div class="mp-kpi"><div class="mp-kpi-label">Últimos 12 meses</div><div class="mp-kpi-value" style="font-size:22px;">${fvBRL(roll12)}</div></div>
      <div class="mp-kpi"><div class="mp-kpi-label">Média mensal recente</div><div class="mp-kpi-value" style="font-size:22px;">${fvBRL(avg.avg)}</div><div class="mp-kpi-note">últimos ${avg.months} ${avg.months === 1 ? 'mês' : 'meses'}</div></div>
    </div>

    <div class="mp-card">
      <h3>Comparativo: autônomo × Simples Nacional</h3>
      <div class="mp-sub" style="margin-top:6px;">O “CNPJ técnico” não é um regime de imposto: é só o cadastro do autônomo para a CBS/IBS. A comparação real é entre ser autônomo pessoa física e abrir empresa no Simples.</div>
      ${fvH4('Seu caso')}
      <div class="mp-form-row mp-row2">
        <div class="mp-field"><label>Receita mensal considerada (R$)</label><input type="number" id="fx-cmp" min="0" step="0.01" inputmode="decimal" value="${p.compareMonthly != null ? p.compareMonthly : ''}" placeholder="${FiscalLogic.round2(avg.avg)} (média recente)"></div>
        <div class="mp-field"><label>Despesas mensais usadas</label><input type="text" disabled value="${fvBRL(expAvg.total)} (média do que você registrou)"></div>
      </div>
      <div class="mp-form-row mp-row2">
        <div class="mp-field"><label>Você tem carteira assinada (CLT)?</label><select id="fx-clt"><option value="0" ${!p.profile.clt ? 'selected' : ''}>Não</option><option value="1" ${p.profile.clt ? 'selected' : ''}>Sim</option></select></div>
        ${p.profile.clt ? fvNumField('Salário da carteira (R$)', 'id="fx-clt-sal"', p.profile.cltSalario) : '<div></div>'}
      </div>
      <div class="mp-form-row mp-row2">
        <div class="mp-field"><label>Seus alunos pagam como…</label><select id="fx-emp"><option value="0" ${!p.profile.empresas ? 'selected' : ''}>Só pessoa física (aluno paga direto)</option><option value="1" ${p.profile.empresas ? 'selected' : ''}>Também recebo de empresa (retém imposto)</option></select></div>
        <div class="mp-field"><label>Você paga a academia pelo espaço?</label><select id="fx-acad"><option value="" ${p.profile.academia == null ? 'selected' : ''}>Escolha…</option><option value="1" ${p.profile.academia === true || p.profile.academia === '1' ? 'selected' : ''}>Sim</option><option value="0" ${p.profile.academia === false || p.profile.academia === '0' ? 'selected' : ''}>Não</option></select></div>
      </div>
      ${p.profile.empresas ? `<div class="mp-form-row mp-row2">${fvNumField('INSS retido na fonte por mês (R$)', 'id="fx-ret-inss"', p.profile.retidoInss)}${fvNumField('IR retido na fonte por mês (R$)', 'id="fx-ret-ir"', p.profile.retidoIr)}</div>` : ''}
      ${p.profile.clt ? '<div class="mp-sub" style="margin:0 0 6px;font-size:12px;">Ter carteira assinada muda só o INSS (complemento até o teto) e o imposto de renda. Para a atividade de personal como autônomo, o CNPJ técnico continua necessário.</div>' : ''}
      ${p.profile.academia === true || p.profile.academia === '1' ? '<div class="mp-sub" style="margin:0 0 6px;font-size:12px;">Registre a taxa da academia em “Despesas” abaixo, com nota ou recibo: ela tende a abater o IR do autônomo.</div>' : ''}
      ${fvH4('Resultado')}
      ${fvCompareHtml(p, cmp, avg, cross)}
      <div class="mp-sub" style="margin:10px 0 0;font-size:11.5px;">${fvDisc} Regras de 2027 em diante (CBS/IBS, tabelas do Simples) ainda podem mudar. O ISS do autônomo varia por município e começa zerado: preencha em Parâmetros fiscais.</div>

      ${fvH4('Fator R (só para a empresa no Simples)')}
      <div class="mp-form-row mp-row2">
        ${fvNumField('Pró-labore + salários pagos nos últimos 12 meses (R$)', 'id="fx-folha"', p.folha12)}
        <div class="mp-field"><label>Receita dos últimos 12 meses</label><input type="text" value="${fvBRL(roll12)}" disabled></div>
      </div>
      <div style="padding:10px 14px;border-radius:10px;background:${fr.ok === false ? '#fbe9dc' : '#eef3ef'};color:#1b1b1b;font-size:13.5px;">${fr.pct == null ? 'Sem receita nos últimos 12 meses para calcular.' : `Fator R: <strong>${fvPct(fr.pct)}</strong> (mínimo de ${fvPct(fr.min, 0)} para o Anexo III). ${fr.ok ? 'Acima do mínimo.' : `Abaixo do mínimo: faltariam cerca de ${fvBRL(fr.missing)} de pró-labore/salários nos 12 meses.`}`}</div>
    </div>

    <div class="mp-card" style="margin-top:20px;">
      <h3>Despesas da atividade</h3>
      <div class="mp-sub" style="margin-top:6px;">Registre o que você gasta para trabalhar. O app mostra quais tendem a abater o imposto de renda do autônomo (livro-caixa) e quais não. Na empresa do Simples, as despesas não reduzem o DAS.</div>
      ${fixedSug.length ? `<div style="margin-top:10px;padding:10px 14px;border-radius:10px;background:#eef3ef;font-size:13.5px;"><strong>Despesas fixas deste mês?</strong>${fixedSug.map((s) => `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px;"><span>${fvEsc(FiscalLogic.cat(s.cat).label)}${s.place ? ' — ' + fvEsc(s.place) : ''}: <input type="number" step="0.01" min="0" value="${s.amount}" data-fx-sugval="${fvEsc(s.key)}" style="width:100px;"></span><button type="button" class="mp-btn mp-btn-ghost" data-fx-sugadd="${fvEsc(s.key)}" style="padding:4px 10px;">Lançar</button><button type="button" class="mp-btn-danger" data-fx-sugno="${fvEsc(s.key)}">Dispensar</button></div>`).join('')}</div>` : ''}
      ${fvH4(editing ? 'Editar despesa' : 'Nova despesa')}
      <div class="mp-form-row mp-row3">
        <div class="mp-field"><label>Data</label><input type="date" id="fx-x-date" value="${editing ? editing.date : today}"></div>
        <div class="mp-field"><label>Categoria</label><select id="fx-x-cat">${catOpts(firstCat)}</select></div>
        ${fvNumField('Valor (R$)', 'id="fx-x-amount"', editing ? editing.amount : '')}
      </div>
      <div class="mp-form-row mp-row3">
        <div class="mp-field"><label>Local ou fornecedor</label><input type="text" id="fx-x-place" list="fx-places" value="${editing ? fvEsc(editing.place || '') : ''}" placeholder="Ex: Academia X"><datalist id="fx-places">${places.map((x) => `<option value="${fvEsc(x)}">`).join('')}</datalist></div>
        <div class="mp-field"><label>Comprovante</label><select id="fx-x-doc">${docOpts(editing ? editing.doc : 'nf')}</select></div>
        <div class="mp-field"><label>Foto do comprovante (opcional)</label><input type="file" id="fx-x-file" accept="image/*,application/pdf"></div>
      </div>
      <div id="fx-x-hint" class="mp-sub" style="margin:0 0 6px;font-size:12px;">${fvEsc(catHint.hint || '')}</div>
      <label style="display:flex;gap:8px;align-items:center;font-size:13.5px;margin:4px 0 8px;"><input type="checkbox" id="fx-x-fixed" ${editing && editing.fixed ? 'checked' : ''}> Despesa fixa mensal (o app sugere o mesmo lançamento no mês seguinte)</label>
      <div id="fx-x-alert"></div>
      <div class="mp-form-actions" style="justify-content:flex-start;gap:8px;"><button type="button" class="mp-btn" id="fx-x-save">${editing ? 'Salvar alterações' : '+ Lançar despesa'}</button>${editing ? '<button type="button" class="mp-btn mp-btn-ghost" id="fx-x-cancel">Cancelar</button>' : ''}</div>

      ${fvH4(`Recebido × despesas por mês — ${year}`)}
      <div class="mp-sub" style="margin:0 0 6px;font-size:12px;">Toque em um mês para ver quanto foi gasto em cada local.</div>
      ${chart}
      ${detail}
      ${fvH4('Despesas lançadas')}
      ${expTable}
      ${fvBox('#f4f1e6', '#3a3320', `<strong>Como cada categoria é tratada:</strong><br>${FiscalLogic.CATEGORIES.map((c) => { const f = FiscalLogic.flag(c.key, p); return `• ${fvEsc(c.label)} — <em>${FV_FLAG_STYLE[f].t}</em>`; }).join('<br>')}<div style="margin-top:6px;font-size:12px;">Guarde notas ou recibos por 5 anos. Despesas que abatem só valem até o valor recebido no mês. ${fvDisc}</div>`)}
    </div>

    <div class="mp-card" style="margin-top:20px;">
      <h3>Recebimentos por mês — ${year}</h3>
      <div class="mp-table-scroll"><table class="mp-table">
        <thead><tr><th>Mês</th><th style="text-align:right;">Alunos</th><th style="text-align:right;">Avulsos</th><th style="text-align:right;">Total do mês</th><th style="text-align:right;">Acumulado</th></tr></thead>
        <tbody>${monthly.map((m) => `<tr><td>${m.label}</td><td style="text-align:right;">${fvBRL(m.alunos)}</td><td style="text-align:right;">${fvBRL(m.avulsos)}</td><td style="text-align:right;"><strong>${fvBRL(m.total)}</strong></td><td style="text-align:right;">${fvBRL(m.acum)}</td></tr>`).join('')}</tbody>
      </table></div>
    </div>

    <div class="mp-card" style="margin-top:20px;">
      <h3>Recebimentos avulsos</h3>
      <div class="mp-sub" style="margin-top:6px;">Para o que você recebe fora dos alunos do app (ex.: notas de contratos como o do SENAI). Entram no acumulado, no comparativo e no relatório para o contador.</div>
      <div class="mp-form-row mp-row3" style="margin-top:10px;">
        <div class="mp-field"><label>Data</label><input type="date" id="fx-e-date" value="${today}"></div>
        <div class="mp-field"><label>Valor (R$)</label><input type="number" id="fx-e-amount" min="0" step="0.01" inputmode="decimal"></div>
        <div class="mp-field"><label>Descrição</label><input type="text" id="fx-e-desc" placeholder="Ex: Nota SENAI"></div>
      </div>
      <div class="mp-form-actions" style="justify-content:flex-start;"><button type="button" class="mp-btn mp-btn-ghost" id="fx-e-add" style="border-color:var(--verde-suave);color:var(--verde-principal);">+ Adicionar recebimento</button></div>
      ${entriesSorted.length ? `<div class="mp-table-scroll"><table class="mp-table"><thead><tr><th>Data</th><th>Descrição</th><th style="text-align:right;">Valor</th><th></th></tr></thead><tbody>
        ${entriesSorted.map((e) => `<tr><td>${Utils.formatDateBR(e.date)}</td><td>${fvEsc(e.desc || 'Recebimento avulso')}</td><td style="text-align:right;">${fvBRL(FiscalLogic.num(e.amount))}</td><td style="text-align:right;"><button type="button" class="mp-btn-danger" data-fx-del="${e.id}">Remover</button></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="mp-sub" style="margin-top:6px;">Nenhum recebimento avulso lançado.</div>'}
    </div>

    <div class="mp-card" style="margin-top:20px;">
      <h3>Relatório para o contador</h3>
      <div class="mp-sub" style="margin-top:6px;">Recebimentos e despesas de ${year}, mês a mês${Profile.cpf() || Profile.cnpj() ? ', com o seu CPF/CNPJ no cabeçalho' : ''}. ${Profile.cpf() || Profile.cnpj() ? '' : 'Dica: informe CPF e CNPJ em ⚙️ Configurações → Perfil do Profissional.'}</div>
      <div class="mp-form-actions" style="justify-content:flex-start;flex-wrap:wrap;">
        <button type="button" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;" id="fx-print">🖨 Imprimir / Salvar em PDF</button>
        <button type="button" class="mp-btn mp-btn-ghost" id="fx-csv">⬇ Baixar planilha (CSV)</button>
      </div>
      <div class="mp-sub" style="margin:6px 0 0;font-size:11.5px;">Pergunte ao seu contador em qual formato ele prefere receber. A planilha abre direto no Excel e no Google Planilhas.</div>
    </div>

    <details class="mp-card" id="fx-params" style="margin-top:20px;" ${fvState.openParams ? 'open' : ''}>
      <summary style="cursor:pointer;font-weight:700;font-family:'Fraunces',serif;font-size:17px;">Parâmetros fiscais (editáveis)</summary>
      ${fvBox('#fff3c4', '#1b1b1b', `<strong>Revise estes valores todo ano e sempre que a lei mudar.</strong> Confirme cada um com o seu contador. Valores padrão conferidos em ${Utils.formatDateBR(FiscalLogic.REF_DATE)}.`)}
      ${fvH4('CBS + IBS (autônomo com CNPJ técnico)')}
      <div class="mp-form-row mp-row2">
        ${fvNumField('CBS + IBS (% do faturamento)', 'data-fx-rate="cbsIbs"', r.cbsIbs)}
        <div class="mp-sub" style="margin:0;font-size:12px;align-self:end;">Padrão 7,35%: alíquota cheia com a redução de 30% de profissões regulamentadas (art. 127 da LC 214/2025, que inclui educação física). Há projeto propondo 60% (PLP 363/2026), que ainda não é lei. Fonte: LC 214/2025. Conferido em ${Utils.formatDateBR(FiscalLogic.REF_DATE)}.</div>
      </div>
      ${fvH4('ISS do autônomo (município)')}
      <div class="mp-form-row mp-row2">
        <div class="mp-field"><label>Como o seu município cobra?</label><select data-fx-rate="issTipo"><option value="fixo" ${r.issTipo === 'fixo' ? 'selected' : ''}>Valor fixo por mês (R$)</option><option value="pct" ${r.issTipo === 'pct' ? 'selected' : ''}>% do faturamento</option></select></div>
        ${fvNumField(r.issTipo === 'pct' ? 'ISS (% do faturamento)' : 'ISS (R$ por mês)', 'data-fx-rate="issValor"', r.issValor)}
      </div>
      <label style="display:flex;gap:8px;align-items:center;font-size:13.5px;margin:6px 0;"><input type="checkbox" data-fx-rate="issNaoCobra" ${r.issNaoCobra ? 'checked' : ''}> Meu município não cobra ISS do autônomo (zero é a resposta certa)</label>
      <div class="mp-sub" style="margin:0;font-size:12px;">Começa vazio: pergunte à prefeitura ou ao contador. Sem preencher o ISS (ou marcar acima), o app não recomenda. Fonte: legislação municipal.</div>
      ${fvH4('INSS do autônomo')}
      <div class="mp-form-row mp-row3">
        ${fvNumField('Salário mínimo (R$)', 'data-fx-rate="salarioMinimo"', r.salarioMinimo)}
        ${fvNumField('Teto do INSS (R$)', 'data-fx-rate="tetoInss"', r.tetoInss)}
        <div class="mp-field"><label>Plano</label><select data-fx-rate="inssPlano"><option value="simplificado" ${r.inssPlano === 'simplificado' ? 'selected' : ''}>Simplificado (${fvPct(FiscalLogic.num(r.inssSimplificadoPct), 0)} do mínimo)</option><option value="normal" ${r.inssPlano === 'normal' ? 'selected' : ''}>Normal (${fvPct(FiscalLogic.num(r.inssNormalPct), 0)} da receita até o teto)</option></select></div>
      </div>
      <div class="mp-form-row mp-row3">
        ${fvNumField('Plano simplificado (%)', 'data-fx-rate="inssSimplificadoPct"', r.inssSimplificadoPct)}
        ${fvNumField('Plano normal (%)', 'data-fx-rate="inssNormalPct"', r.inssNormalPct)}
        ${fvNumField('INSS sobre o pró-labore (%)', 'data-fx-rate="inssProLabore"', r.inssProLabore)}
      </div>
      <div class="mp-sub" style="margin:0;font-size:12px;">Plano simplificado dá direito só à aposentadoria por idade. Fonte: INSS / Portaria interministerial 2026.</div>
      ${fvH4('Simples Nacional')}
      <div class="mp-form-row mp-row2">${fvNumField('Fator R mínimo (%)', 'data-fx-rate="fatorRPct"', r.fatorRPct)}<div></div></div>
      ${[['simplesIII', 'Anexo III (Fator R ≥ mínimo)'], ['simplesV', 'Anexo V (Fator R abaixo do mínimo)']].map(([k, label]) => `<div style="margin-top:8px;font-weight:600;font-size:13px;">${label}</div><div class="mp-table-scroll"><table class="mp-table"><thead><tr><th>Receita 12 meses até (R$)</th><th>Alíquota (%)</th><th>Parcela a deduzir (R$)</th></tr></thead><tbody>${p.tables[k].map((row, i) => `<tr><td><input type="number" step="0.01" data-fx-tb="${k}|${i}|ate" value="${row.ate}" style="width:130px;"></td><td><input type="number" step="0.01" data-fx-tb="${k}|${i}|aliq" value="${row.aliq}" style="width:90px;"></td><td><input type="number" step="0.01" data-fx-tb="${k}|${i}|ded" value="${row.ded}" style="width:110px;"></td></tr>`).join('')}</tbody></table></div>`).join('')}
      <div class="mp-sub" style="margin:6px 0 0;font-size:12px;">Fonte: Lei Complementar 123/2006, anexos III e V. Confira com a tabela oficial do Simples.</div>
      ${fvH4('Imposto de renda mensal (carnê-leão e pró-labore)')}
      <div class="mp-table-scroll"><table class="mp-table"><thead><tr><th>Base até (R$)</th><th>Alíquota (%)</th><th>Parcela a deduzir (R$)</th></tr></thead><tbody>${p.tables.ir.map((row, i) => `<tr><td>${row.ate == null ? 'acima da faixa anterior' : `<input type="number" step="0.01" data-fx-tb="ir|${i}|ate" value="${row.ate}" style="width:130px;">`}</td><td><input type="number" step="0.01" data-fx-tb="ir|${i}|aliq" value="${row.aliq}" style="width:90px;"></td><td><input type="number" step="0.01" data-fx-tb="ir|${i}|ded" value="${row.ded}" style="width:110px;"></td></tr>`).join('')}</tbody></table></div>
      <div class="mp-form-row mp-row3" style="margin-top:8px;">
        ${fvNumField('Isenção total até (R$)', 'data-fx-red="isento"', p.tables.red.isento)}
        ${fvNumField('Redutor até (R$)', 'data-fx-red="ate"', p.tables.red.ate)}
        <div></div>
      </div>
      <div class="mp-form-row mp-row3">
        ${fvNumField('Redutor: valor fixo (R$)', 'data-fx-red="a"', p.tables.red.a)}
        ${fvNumField('Redutor: coeficiente', 'data-fx-red="b"', p.tables.red.b, '0.000001')}
        <div></div>
      </div>
      <div class="mp-sub" style="margin:0;font-size:12px;">Fonte: Lei 15.270/2025 e tabela do IRPF 2026. Redutor = valor fixo − coeficiente × rendimento.</div>
      ${fvH4('Contador e CREF (preencha com os seus valores)')}
      <div class="mp-form-row mp-row3">
        ${fvNumField('Contador (R$ por mês, na empresa)', 'data-fx-rate="contador"', r.contador)}
        ${fvNumField('CREF pessoa física (R$ por ano)', 'data-fx-rate="crefPF"', r.crefPF)}
        ${fvNumField('CREF pessoa jurídica (R$ por ano)', 'data-fx-rate="crefPJ"', r.crefPJ)}
      </div>
      ${[['PF', 'pessoa física'], ['PJ', 'pessoa jurídica']].map(([k, nome]) => `<div class="mp-form-row mp-row3"><div class="mp-field"><label>CREF ${nome}: pagamento</label><select data-fx-rate="cref${k}Forma"><option value="avista" ${r['cref' + k + 'Forma'] !== 'parcelado' ? 'selected' : ''}>À vista</option><option value="parcelado" ${r['cref' + k + 'Forma'] === 'parcelado' ? 'selected' : ''}>Parcelado</option></select></div>${r['cref' + k + 'Forma'] === 'parcelado' ? fvNumField('Em quantas vezes?', `data-fx-rate="cref${k}Parcelas"`, r['cref' + k + 'Parcelas'], '1') : '<div></div>'}<div class="mp-field"><label>${r['cref' + k + 'Forma'] === 'parcelado' ? 'Mês da 1ª parcela' : 'Mês do pagamento'}</label><select data-fx-rate="cref${k}Mes">${FiscalLogic.MONTHS.map((m, i) => `<option value="${i + 1}" ${Number(r['cref' + k + 'Mes']) === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></div></div>`).join('')}
      <div class="mp-sub" style="margin:0;font-size:12px;">Começam vazios: consulte o seu CREF regional e o seu contador (e confirme se o CREF pessoa jurídica também pode ser parcelado). Na empresa, vale pagar o CREF das duas formas. Para decidir, o comparativo usa a média mensal do ano; o quadro abaixo mostra quanto sai em cada mês.</div>
      ${(() => { const cc = FiscalLogic.crefCash(p); return cc.total.some((v) => v > 0) ? `<div class="mp-table-scroll" style="margin-top:8px;"><table class="mp-table"><thead><tr><th>CREF por mês</th>${FiscalLogic.MONTHS.map((m) => `<th style="text-align:right;">${m}</th>`).join('')}</tr></thead><tbody><tr><td>Pessoa física</td>${cc.pf.map((v) => `<td style="text-align:right;">${v ? fvBRL(v) : '—'}</td>`).join('')}</tr><tr><td>Pessoa jurídica</td>${cc.pj.map((v) => `<td style="text-align:right;">${v ? fvBRL(v) : '—'}</td>`).join('')}</tr></tbody></table></div>` : ''; })()}
      <div class="mp-form-actions" style="justify-content:flex-start;margin-top:12px;"><button type="button" class="mp-btn mp-btn-ghost" id="fx-reset" style="color:var(--texto-suave);border-color:var(--borda);">Restaurar valores padrão</button></div>
    </details>`;

    // ----- eventos -----
    const q = (sel) => root.querySelector(sel);
    const on = (sel, ev, fn) => root.querySelectorAll(sel).forEach((n) => n.addEventListener(ev, fn));
    const keepOpen = async (fn) => { fvState.openParams = !!q('#fx-params')?.open; await fn(); draw(); };
    q('#fx-year')?.addEventListener('change', (e) => { fvState.year = Number(e.target.value); fvState.month = null; draw(); });
    q('#fx-ack')?.addEventListener('click', async () => { await fvSave((x) => { x.ackAt = Utils.todayISO(); }); draw(); });
    q('[data-fx-goto]')?.addEventListener('click', (e) => { e.preventDefault(); const d = q('#fx-params'); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    q('#fx-cmp')?.addEventListener('change', (e) => keepOpen(() => fvSave((x) => { x.compareMonthly = e.target.value === '' ? null : FiscalLogic.num(e.target.value); })));
    q('#fx-clt')?.addEventListener('change', (e) => keepOpen(() => fvSave((x) => { x.profile.clt = e.target.value === '1'; })));
    q('#fx-clt-sal')?.addEventListener('change', (e) => keepOpen(() => fvSave((x) => { x.profile.cltSalario = FiscalLogic.num(e.target.value); })));
    q('#fx-emp')?.addEventListener('change', (e) => keepOpen(() => fvSave((x) => { x.profile.empresas = e.target.value === '1'; })));
    q('#fx-acad')?.addEventListener('change', (e) => keepOpen(() => fvSave((x) => { x.profile.academia = e.target.value === '' ? null : e.target.value === '1'; })));
    q('#fx-ret-inss')?.addEventListener('change', (e) => keepOpen(() => fvSave((x) => { x.profile.retidoInss = FiscalLogic.num(e.target.value); })));
    q('#fx-ret-ir')?.addEventListener('change', (e) => keepOpen(() => fvSave((x) => { x.profile.retidoIr = FiscalLogic.num(e.target.value); })));
    q('#fx-folha')?.addEventListener('change', (e) => keepOpen(() => fvSave((x) => { x.folha12 = FiscalLogic.num(e.target.value); })));
    on('[data-fx-rate]', 'change', (ev) => { const inp = ev.target; const k = inp.dataset.fxRate; keepOpen(() => fvSave((x) => { x.rates[k] = (k === 'issTipo' || k === 'inssPlano' || /^cref(PF|PJ)Forma$/.test(k)) ? inp.value : (k === 'issNaoCobra' ? inp.checked : FiscalLogic.num(inp.value)); })); });
    on('[data-fx-tb]', 'change', (ev) => { const [k, i, f] = ev.target.dataset.fxTb.split('|'); const v = FiscalLogic.num(ev.target.value); keepOpen(() => fvSave((x) => { x.tables[k][Number(i)][f] = v; })); });
    on('[data-fx-red]', 'change', (ev) => { const f = ev.target.dataset.fxRed; const v = FiscalLogic.num(ev.target.value); keepOpen(() => fvSave((x) => { x.tables.red[f] = v; })); });
    q('#fx-reset')?.addEventListener('click', async () => {
      const ok = await Utils.confirmDialog('Restaurar todos os parâmetros fiscais para os valores padrão? Seus recebimentos, despesas e respostas não são apagados. Contador, CREF e ISS voltam a ficar vazios.');
      if (!ok) return;
      await keepOpen(() => fvSave((x) => { x.rates = { ...FiscalLogic.DEFAULT_RATES }; x.tables = FiscalLogic.clone(FiscalLogic.DEFAULT_TABLES); x.catFlags = {}; }));
    });

    // despesas
    on('[data-fx-month]', 'click', (ev) => { const ym = ev.currentTarget.dataset.fxMonth; fvState.month = fvState.month === ym ? null : ym; fvState.openParams = false; draw(); });
    const alertEl = q('#fx-x-alert');
    const refreshAlert = () => {
      const cat = q('#fx-x-cat').value; const doc = q('#fx-x-doc').value; const msgs = [];
      q('#fx-x-hint').textContent = FiscalLogic.cat(cat).hint || '';
      if (cat === 'academia') msgs.push('Peça <strong>nota fiscal</strong> ou, no mínimo, <strong>recibo</strong> com nome e CNPJ da academia, valor, data e descrição. Guarde por 5 anos e pague por Pix, para ter o comprovante.');
      if (doc === 'nenhum') msgs.push('Sem comprovante, a despesa <strong>pode não ser aceita</strong> pela Receita.');
      alertEl.innerHTML = msgs.length ? fvBox('#fbe9dc', '#3a1a05', msgs.join('<br>')) : '';
    };
    q('#fx-x-cat')?.addEventListener('change', refreshAlert);
    q('#fx-x-doc')?.addEventListener('change', refreshAlert);
    refreshAlert();
    q('#fx-x-cancel')?.addEventListener('click', () => { fvState.editId = null; draw(); });
    q('#fx-x-save')?.addEventListener('click', async () => {
      const date = q('#fx-x-date').value; const amount = FiscalLogic.num(q('#fx-x-amount').value);
      if (!date || amount <= 0) { Utils.toast('Informe a data e o valor da despesa.', 'error'); return; }
      const rec = { id: editing ? editing.id : dbUuid(), date, cat: q('#fx-x-cat').value, place: q('#fx-x-place').value.trim(), amount, doc: q('#fx-x-doc').value, fixed: q('#fx-x-fixed').checked, fileId: editing ? editing.fileId : undefined, fileName: editing ? editing.fileName : undefined };
      const file = q('#fx-x-file').files && q('#fx-x-file').files[0];
      if (file) {
        try {
          const prep = await attPrepare(file);
          const fid = dbUuid();
          await DB.put(DB.STORES.studentFiles, { id: fid, studentId: FV_RECEIPT_STORE_ID, dataUrl: prep.dataUrl });
          if (rec.fileId) await DB.delete(DB.STORES.studentFiles, rec.fileId).catch(() => {});
          rec.fileId = fid; rec.fileName = prep.name;
        } catch (err) { Utils.toast(err.message || 'Não foi possível anexar o comprovante.', 'error'); return; }
      }
      await fvSave((x) => { const i = x.expenses.findIndex((e) => e.id === rec.id); if (i >= 0) x.expenses[i] = rec; else x.expenses.push(rec); });
      fvState.editId = null; fvState.month = date.slice(0, 7);
      Utils.toast(editing ? 'Despesa atualizada ✓' : 'Despesa lançada ✓', 'success');
      if (rec.cat === 'academia' && rec.doc === 'nenhum') Utils.toast('Lembrete: peça nota ou recibo da academia.', 'info');
      draw();
    });
    on('[data-fx-xedit]', 'click', (ev) => { fvState.editId = ev.currentTarget.dataset.fxXedit; draw(); root.querySelector('#fx-x-date')?.scrollIntoView({ block: 'center' }); });
    on('[data-fx-xdel]', 'click', async (ev) => {
      const id = ev.currentTarget.dataset.fxXdel;
      if (!await Utils.confirmDialog('Remover esta despesa?')) return;
      const old = p.expenses.find((e) => e.id === id);
      if (old && old.fileId) await DB.delete(DB.STORES.studentFiles, old.fileId).catch(() => {});
      await fvSave((x) => { x.expenses = x.expenses.filter((e) => e.id !== id); });
      draw();
    });
    on('[data-fx-view]', 'click', async (ev) => {
      const rec = await DB.get(DB.STORES.studentFiles, ev.currentTarget.dataset.fxView);
      if (!rec) { Utils.toast('Comprovante não encontrado.', 'error'); return; }
      const url = URL.createObjectURL(attDataUrlToBlob(rec.dataUrl));
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
    on('[data-fx-sugadd]', 'click', async (ev) => {
      const key = ev.currentTarget.dataset.fxSugadd; const s = fixedSug.find((x) => x.key === key); if (!s) return;
      const inp = root.querySelector(`[data-fx-sugval="${CSS.escape(key)}"]`); const val = FiscalLogic.num(inp && inp.value);
      if (val <= 0) { Utils.toast('Informe o valor.', 'error'); return; }
      await fvSave((x) => { x.expenses.push({ id: dbUuid(), date: s.date, cat: s.cat, place: s.place, amount: val, doc: s.doc, fixed: true }); });
      Utils.toast('Despesa fixa lançada ✓', 'success'); draw();
    });
    on('[data-fx-sugno]', 'click', async (ev) => { const key = ev.currentTarget.dataset.fxSugno; await fvSave((x) => { x.dismissedFixed.push(key); }); draw(); });

    // recebimentos avulsos / relatório
    q('#fx-e-add')?.addEventListener('click', async () => {
      const date = q('#fx-e-date').value; const amount = FiscalLogic.num(q('#fx-e-amount').value); const desc = q('#fx-e-desc').value.trim();
      if (!date || amount <= 0) { Utils.toast('Informe a data e o valor do recebimento.', 'error'); return; }
      await fvSave((x) => { x.entries.push({ id: dbUuid(), date, amount, desc }); });
      Utils.toast('Recebimento lançado ✓', 'success'); draw();
    });
    on('[data-fx-del]', 'click', async (ev) => {
      const id = ev.currentTarget.dataset.fxDel;
      if (!await Utils.confirmDialog('Remover este recebimento avulso?')) return;
      await fvSave((x) => { x.entries = x.entries.filter((e) => e.id !== id); }); draw();
    });
    q('#fx-print')?.addEventListener('click', () => {
      const area = container.querySelector('#mp-print-area');
      area.innerHTML = fvAccountantHtml(year, incomes, p);
      window.print();
    });
    q('#fx-csv')?.addEventListener('click', () => {
      const csv = FiscalLogic.accountantCsv({
        year, incomes, studentNames: fvStudentNames(), entries: p.entries, expenses: p.expenses, params: p,
        identity: { name: Profile.name(), cpf: Profile.cpf(), cnpj: Profile.cnpj() },
      });
      fvDownload(`radar-fiscal-${year}.csv`, csv, 'text/csv;charset=utf-8');
      Utils.toast('Planilha baixada ✓', 'success');
    });
  };

  draw();
}

window.FiscalView = { renderHtml: fvRenderHtml, bindEvents: fvBind };

// Carimbo de versão (verificação de integridade do app — ver app.js)
(window.MP_BUILD = window.MP_BUILD || {})['fiscal.js'] = 'v1.26.1';
