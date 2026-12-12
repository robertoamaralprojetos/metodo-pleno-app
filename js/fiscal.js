// Radar Fiscal — tela (v1.25.1). Aba "Visão geral": acompanha o faturamento (pagamentos dos
// alunos + recebimentos avulsos) contra os limites de enquadramento (nanoempreendedor, MEI,
// Simples), com alertas, projeção, Fator R, comparador CPF × Simples e relatório para o contador.
//
// ESTIMATIVA para acompanhamento: não substitui contador e não aconselha abrir empresa. Limites e
// alíquotas ficam em parâmetros editáveis (as regras ainda mudam). Tudo local; funciona offline.
// Lógica pura em fiscal-logic.js.

const fvEsc = (s) => Utils.escapeHtml(s == null ? '' : String(s));
const fvBRL = (n) => Utils.formatBRL(n);
const fvPct = (n, d = 1) => (n == null ? '—' : `${(Math.round(n * Math.pow(10, d)) / Math.pow(10, d)).toString().replace('.', ',')}%`);
const fvState = { year: null };

const FV_LEVEL = {
  ok: { color: '#2e7d32', bg: '#e8f3e9', title: 'Dentro do limite' },
  t70: { color: '#8a6d2b', bg: '#f7eed8', title: 'Atenção' },
  t90: { color: '#b3541e', bg: '#fbe9dc', title: 'Alerta' },
  t100: { color: '#a02c2c', bg: '#f9e1e1', title: 'Limite ultrapassado' },
};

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
    <p style="margin:0 0 10px;">Recebimentos registrados no Método Pleno (pagamentos dos alunos e lançamentos avulsos), por data de recebimento. Total do ano: <strong>${fvBRL(total)}</strong>.</p>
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

async function fvBind(container) {
  const root = container.querySelector('#fx-root');
  if (!root) return;
  let payments = [];
  try { payments = await DB.getAll(DB.STORES.payments); } catch (e) { root.innerHTML = '<div class="mp-card"><div class="mp-sub">Não foi possível carregar os pagamentos.</div></div>'; return; }

  const draw = () => {
    const p = fvParams();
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
    const limitDef = FiscalLogic.DEFAULT_LIMITS.find((l) => l.key === p.limitKey) || FiscalLogic.DEFAULT_LIMITS[0];
    const limit = FiscalLogic.num(p.limits[limitDef.key]);
    const baseIs12 = p.base === '12m';
    const baseTotal = baseIs12 ? roll12 : yearAcc;
    const meter = FiscalLogic.meter(baseTotal, limit, p.thresholds);
    const lv = FV_LEVEL[meter.level];
    const proj = FiscalLogic.projection(incomes, year, today, limit, avg.avg);
    const years = Array.from(new Set([curYear, curYear - 1, ...incomes.map((i) => Number(i.date.slice(0, 4)))])).sort((a, b) => b - a);

    // Mensagem do medidor
    let meterMsg;
    if (meter.level === 't100') meterMsg = `O limite de ${fvBRL(limit)} foi ultrapassado em ${fvBRL(meter.over)}. Converse com o seu contador sobre o enquadramento.`;
    else meterMsg = `${fvPct(meter.pct)} do limite usado. Faltam ${fvBRL(meter.remaining)}.${meter.level !== 'ok' ? ' Vale conversar com o seu contador antes de chegar ao limite.' : ''}`;
    let projMsg = '';
    if (!baseIs12) {
      if (year !== curYear) projMsg = `Ano encerrado: ${fvBRL(yearAcc)} recebidos (${fvPct((yearAcc / (limit || 1)) * 100)} do limite).`;
      else if (proj.alreadyOver) projMsg = 'O limite já foi atingido neste ano.';
      else if (proj.crossMonth) projMsg = `No ritmo dos últimos ${avg.months} ${avg.months === 1 ? 'mês' : 'meses'} (média de ${fvBRL(avg.avg)}), o limite deve ser atingido em ${proj.crossMonth}.`;
      else projMsg = `No ritmo dos últimos ${avg.months} ${avg.months === 1 ? 'mês' : 'meses'} (média de ${fvBRL(avg.avg)}), o ano deve terminar com cerca de ${fvBRL(proj.projected)} (${fvPct((proj.projected / (limit || 1)) * 100)} do limite).`;
    } else projMsg = `Soma de ${Utils.formatDateBR(r12.from)} a ${Utils.formatDateBR(r12.to)} (mês atual e 11 anteriores).`;

    // Fator R e comparador
    const fr = FiscalLogic.fatorR(p.folha12, roll12, p.rates.fatorRPct);
    const compareMonthly = p.compareMonthly != null && p.compareMonthly !== '' ? FiscalLogic.num(p.compareMonthly) : avg.avg;
    const annualForNano = compareMonthly * 12;
    const cmp = FiscalLogic.compare(compareMonthly, p.rates, annualForNano, FiscalLogic.num(p.limits.nano));
    const money = (v) => fvBRL(v);
    const cmpRow = (label, a, b, strong) => `<tr><td>${strong ? `<strong>${label}</strong>` : label}</td><td style="text-align:right;">${strong ? `<strong>${a}</strong>` : a}</td><td style="text-align:right;">${strong ? `<strong>${b}</strong>` : b}</td></tr>`;

    const entriesSorted = [...p.entries].sort((a, b) => b.date.localeCompare(a.date));

    root.innerHTML = `
    <div class="mp-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
        <div>
          <h3 style="margin-bottom:4px;">🧾 Radar Fiscal</h3>
          <div class="mp-sub" style="margin:0;">Acompanhe quanto você recebeu e quanto falta para cada limite de enquadramento. Os recebimentos vêm do <strong>Controle de Pagamento</strong> de todos os alunos; o que entrar por fora (ex.: notas de outros contratos) você lança abaixo.</div>
        </div>
        <div class="mp-field" style="min-width:140px;margin:0;"><label>Ano</label><select id="fx-year">${years.map((y) => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
      </div>
      <div class="mp-warning-banner mp-warning-soft" style="margin:12px 0 0;">⚠ Estimativa para acompanhamento. Não substitui contador e não é orientação para abrir empresa. Limites e alíquotas são editáveis porque as regras (CNPJ técnico, CBS/IBS, teto do MEI) ainda mudam.</div>
    </div>

    <div class="mp-kpis" style="margin-top:20px;">
      <div class="mp-kpi"><div class="mp-kpi-label">Recebido no mês atual</div><div class="mp-kpi-value" style="font-size:22px;">${curMonthTotal == null ? '—' : fvBRL(curMonthTotal)}</div></div>
      <div class="mp-kpi"><div class="mp-kpi-label">Acumulado em ${year}</div><div class="mp-kpi-value" style="font-size:22px;">${fvBRL(yearAcc)}</div></div>
      <div class="mp-kpi"><div class="mp-kpi-label">Últimos 12 meses</div><div class="mp-kpi-value" style="font-size:22px;">${fvBRL(roll12)}</div></div>
      <div class="mp-kpi"><div class="mp-kpi-label">Média mensal recente</div><div class="mp-kpi-value" style="font-size:22px;">${fvBRL(avg.avg)}</div><div class="mp-kpi-note">últimos ${avg.months} ${avg.months === 1 ? 'mês' : 'meses'}</div></div>
    </div>

    <div class="mp-card">
      <h3>Medidor de faixa</h3>
      <div class="mp-form-row mp-row3">
        <div class="mp-field"><label>Limite a acompanhar</label><select id="fx-limit">${FiscalLogic.DEFAULT_LIMITS.map((l) => `<option value="${l.key}" ${l.key === limitDef.key ? 'selected' : ''}>${fvEsc(l.label)} — ${fvBRL(FiscalLogic.num(p.limits[l.key]))}</option>`).join('')}</select></div>
        <div class="mp-field"><label>Base do cálculo</label><select id="fx-base"><option value="ano" ${!baseIs12 ? 'selected' : ''}>Ano-calendário (acumulado de ${year})</option><option value="12m" ${baseIs12 ? 'selected' : ''}>Últimos 12 meses</option></select></div>
        <div></div>
      </div>
      <div style="margin:6px 0 4px;display:flex;justify-content:space-between;font-size:13px;"><span><strong>${fvBRL(baseTotal)}</strong> de ${fvBRL(limit)}</span><span style="color:${lv.color};font-weight:700;">${fvPct(meter.pct)}</span></div>
      <div style="position:relative;height:18px;background:#e8e6da;border-radius:9px;overflow:hidden;">
        <div style="height:100%;width:${Math.min(100, meter.pct)}%;background:${lv.color};border-radius:9px;"></div>
        ${p.thresholds.slice(0, 2).map((t) => `<div style="position:absolute;top:0;bottom:0;left:${t}%;width:2px;background:rgba(255,255,255,.85);"></div>`).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--texto-suave);margin-top:3px;"><span>0%</span><span>${p.thresholds[0]}%</span><span>${p.thresholds[1]}%</span><span>100%</span></div>
      <div style="margin-top:12px;padding:10px 14px;border-radius:10px;background:${lv.bg};color:${lv.color};font-size:13.5px;"><strong>${lv.title}.</strong> ${fvEsc(meterMsg)}</div>
      <div class="mp-sub" style="margin:10px 0 0;">${fvEsc(projMsg)}</div>
      <div class="mp-sub" style="margin:6px 0 0;font-size:11.5px;">${fvEsc(limitDef.note)} Alertas aos ${p.thresholds[0]}%, ${p.thresholds[1]}% e ${p.thresholds[2]}% do limite.</div>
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
      <div class="mp-sub" style="margin-top:6px;">Para o que você recebe fora dos alunos do app (ex.: notas de contratos como o do SENAI). Entram no acumulado, no medidor e no relatório para o contador.</div>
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
      <h3>Fator R e comparador (CPF × Simples)</h3>
      <div class="mp-sub" style="margin-top:6px;">Simulação simplificada, com os valores do parecer de 10/12/2026. Serve para ter uma ideia de grandeza, não para decidir sozinho.</div>
      <h4 style="font-family:'Fraunces',serif;font-size:14px;margin:14px 0 6px;color:var(--verde-principal);">Fator R</h4>
      <div class="mp-form-row mp-row2">
        <div class="mp-field"><label>Pró-labore + salários pagos nos últimos 12 meses (R$)</label><input type="number" id="fx-folha" min="0" step="0.01" inputmode="decimal" value="${p.folha12 || ''}" placeholder="0"></div>
        <div class="mp-field"><label>Receita dos últimos 12 meses</label><input type="text" value="${fvBRL(roll12)}" disabled></div>
      </div>
      <div style="padding:10px 14px;border-radius:10px;background:${fr.ok === false ? '#fbe9dc' : '#eef3ef'};font-size:13.5px;">${fr.pct == null ? 'Sem receita nos últimos 12 meses para calcular.' : `Fator R: <strong>${fvPct(fr.pct)}</strong> (mínimo de ${fvPct(fr.min, 0)} para o Anexo III). ${fr.ok ? 'Acima do mínimo.' : `Abaixo do mínimo: faltam cerca de ${fvBRL(fr.missing)} de pró-labore/salários nos 12 meses.`}`}</div>
      <div class="mp-sub" style="margin:6px 0 0;font-size:11.5px;">O Fator R só importa para empresa no Simples Nacional (Anexo III). Quem é pessoa física não tem Fator R.</div>

      <h4 style="font-family:'Fraunces',serif;font-size:14px;margin:18px 0 6px;color:var(--verde-principal);">Comparador mensal</h4>
      <div class="mp-form-row mp-row2">
        <div class="mp-field"><label>Receita mensal considerada (R$)</label><input type="number" id="fx-cmp" min="0" step="0.01" inputmode="decimal" value="${p.compareMonthly != null && p.compareMonthly !== '' ? p.compareMonthly : ''}" placeholder="${FiscalLogic.round2(avg.avg)} (média recente)"></div>
        <div></div>
      </div>
      <div class="mp-table-scroll"><table class="mp-table">
        <thead><tr><th>Estimativa por mês</th><th style="text-align:right;">Pessoa física (CPF)</th><th style="text-align:right;">Microempresa no Simples</th></tr></thead>
        <tbody>
          ${cmpRow('INSS', money(cmp.pf.inss), money(cmp.me.inssProLabore))}
          ${cmpRow('Imposto de renda (efetivo)', money(cmp.pf.ir), '—')}
          ${cmpRow('ISS', money(cmp.pf.iss), 'no DAS')}
          ${cmpRow('CBS + IBS', cmp.pf.overNano ? money(cmp.pf.cbs) : 'R$ 0,00 (abaixo do limite do nanoempreendedor)', 'no DAS')}
          ${cmpRow('DAS (Simples)', '—', money(cmp.me.das))}
          ${cmpRow('Contador', '—', money(cmp.me.contador))}
          ${cmpRow('Total estimado', money(cmp.pf.total), money(cmp.me.total), true)}
        </tbody>
      </table></div>
      <div style="margin-top:10px;padding:10px 14px;border-radius:10px;background:#eef3ef;font-size:13.5px;">${cmp.monthly <= 0 ? 'Informe uma receita mensal para comparar.' : (cmp.diff > 0 ? `Neste cenário, a microempresa custaria cerca de <strong>${fvBRL(cmp.diff)}</strong> a menos por mês.` : (cmp.diff < 0 ? `Neste cenário, a pessoa física custaria cerca de <strong>${fvBRL(-cmp.diff)}</strong> a menos por mês.` : 'Neste cenário, os custos ficam iguais.'))}</div>
      <div class="mp-sub" style="margin:8px 0 0;font-size:11.5px;">O pró-labore (${fvBRL(cmp.me.proLabore)} neste cenário) é remuneração sua e não entra como custo. Não estão incluídos: imposto de renda sobre o pró-labore, regras municipais e a mensalidade do contador se estiver em zero. Ajuste as alíquotas em "Limites e alíquotas" abaixo.</div>
    </div>

    <div class="mp-card" style="margin-top:20px;">
      <h3>Relatório para o contador</h3>
      <div class="mp-sub" style="margin-top:6px;">Recebimentos de ${year} mês a mês, por aluno e os lançamentos avulsos${Profile.cpf() || Profile.cnpj() ? ', com o seu CPF/CNPJ no cabeçalho' : ''}. ${Profile.cpf() || Profile.cnpj() ? '' : 'Dica: informe CPF e CNPJ em ⚙️ Configurações → Perfil do Profissional.'}</div>
      <div class="mp-form-actions" style="justify-content:flex-start;flex-wrap:wrap;">
        <button type="button" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;" id="fx-print">🖨 Imprimir / Salvar em PDF</button>
        <button type="button" class="mp-btn mp-btn-ghost" id="fx-csv">⬇ Baixar planilha (CSV)</button>
      </div>
      <div class="mp-sub" style="margin:6px 0 0;font-size:11.5px;">Pergunte ao seu contador em qual formato ele prefere receber. A planilha abre direto no Excel e no Google Planilhas.</div>
    </div>

    <details class="mp-card" style="margin-top:20px;">
      <summary style="cursor:pointer;font-weight:700;font-family:'Fraunces',serif;font-size:17px;">Limites e alíquotas (editáveis)</summary>
      <div class="mp-sub" style="margin-top:10px;">Valores de referência conferidos em ${Utils.formatDateBR(FiscalLogic.REF_DATE)}. Confirme com o seu contador e atualize aqui quando as regras mudarem.</div>
      <h4 style="font-size:13.5px;margin:12px 0 6px;">Limites anuais (R$)</h4>
      <div class="mp-form-row mp-row2">
        ${FiscalLogic.DEFAULT_LIMITS.map((l) => `<div class="mp-field"><label>${fvEsc(l.label)}</label><input type="number" min="0" step="0.01" data-fx-limit-val="${l.key}" value="${p.limits[l.key]}"></div>`).join('')}
      </div>
      <h4 style="font-size:13.5px;margin:12px 0 6px;">Alíquotas e valores do comparador</h4>
      <div class="mp-form-row mp-row2">
        ${[['inssAutonomo', 'INSS do autônomo (% da receita)'], ['irEfetivo', 'Imposto de renda efetivo (% da receita)'], ['cbsIbs', 'CBS + IBS estimados (%, só acima do nanoempreendedor)'], ['iss', 'ISS (%)'], ['simples', 'Simples — Anexo III (% da receita)'], ['fatorRPct', 'Fator R mínimo / pró-labore (% da receita)'], ['inssProLabore', 'INSS sobre o pró-labore (%)'], ['contador', 'Mensalidade do contador (R$)']].map(([k, label]) => `<div class="mp-field"><label>${label}</label><input type="number" min="0" step="0.01" data-fx-rate="${k}" value="${p.rates[k]}"></div>`).join('')}
      </div>
      <div class="mp-form-actions" style="justify-content:flex-start;"><button type="button" class="mp-btn mp-btn-ghost" id="fx-reset" style="color:var(--texto-suave);border-color:var(--borda);">Restaurar valores padrão</button></div>
    </details>`;

    // ----- eventos -----
    const q = (sel) => root.querySelector(sel);
    q('#fx-year')?.addEventListener('change', (e) => { fvState.year = Number(e.target.value); draw(); });
    q('#fx-limit')?.addEventListener('change', async (e) => { await fvSave((x) => { x.limitKey = e.target.value; }); draw(); });
    q('#fx-base')?.addEventListener('change', async (e) => { await fvSave((x) => { x.base = e.target.value; }); draw(); });
    q('#fx-e-add')?.addEventListener('click', async () => {
      const date = q('#fx-e-date').value; const amount = FiscalLogic.num(q('#fx-e-amount').value); const desc = q('#fx-e-desc').value.trim();
      if (!date || amount <= 0) { Utils.toast('Informe a data e o valor do recebimento.', 'error'); return; }
      await fvSave((x) => { x.entries.push({ id: dbUuid(), date, amount, desc }); });
      Utils.toast('Recebimento lançado ✓', 'success');
      draw();
    });
    root.querySelectorAll('[data-fx-del]').forEach((b) => b.addEventListener('click', async () => {
      const ok = await Utils.confirmDialog('Remover este recebimento avulso?');
      if (!ok) return;
      await fvSave((x) => { x.entries = x.entries.filter((e) => e.id !== b.dataset.fxDel); });
      draw();
    }));
    q('#fx-folha')?.addEventListener('change', async (e) => { await fvSave((x) => { x.folha12 = FiscalLogic.num(e.target.value); }); draw(); });
    q('#fx-cmp')?.addEventListener('change', async (e) => { await fvSave((x) => { x.compareMonthly = e.target.value === '' ? null : FiscalLogic.num(e.target.value); }); draw(); });
    root.querySelectorAll('[data-fx-limit-val]').forEach((inp) => inp.addEventListener('change', async () => { await fvSave((x) => { x.limits[inp.dataset.fxLimitVal] = FiscalLogic.num(inp.value); }); draw(); }));
    root.querySelectorAll('[data-fx-rate]').forEach((inp) => inp.addEventListener('change', async () => { await fvSave((x) => { x.rates[inp.dataset.fxRate] = FiscalLogic.num(inp.value); }); draw(); }));
    q('#fx-reset')?.addEventListener('click', async () => {
      const ok = await Utils.confirmDialog('Restaurar os limites e as alíquotas para os valores padrão? Os recebimentos avulsos não são alterados.');
      if (!ok) return;
      await fvSave((x) => { x.limits = { ...FiscalLogic.DEFAULTS.limits }; x.rates = { ...FiscalLogic.DEFAULT_RATES }; x.compareMonthly = null; });
      draw();
    });
    q('#fx-print')?.addEventListener('click', () => {
      const area = container.querySelector('#mp-print-area');
      area.innerHTML = fvAccountantHtml(year, incomes, p);
      window.print();
    });
    q('#fx-csv')?.addEventListener('click', () => {
      const csv = FiscalLogic.accountantCsv({
        year, incomes, studentNames: fvStudentNames(), entries: p.entries,
        identity: { name: Profile.name(), cpf: Profile.cpf(), cnpj: Profile.cnpj() },
      });
      fvDownload(`recebimentos-${year}.csv`, csv, 'text/csv;charset=utf-8');
      Utils.toast('Planilha baixada ✓', 'success');
    });
  };

  draw();
}

window.FiscalView = { renderHtml: fvRenderHtml, bindEvents: fvBind };

// Carimbo de versão (verificação de integridade do app — ver app.js)
(window.MP_BUILD = window.MP_BUILD || {})['fiscal.js'] = 'v1.25.1';
