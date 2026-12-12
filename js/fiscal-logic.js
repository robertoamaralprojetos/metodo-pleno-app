// Radar Fiscal — lógica (v1.25.1). Funções puras: sem DOM e sem IndexedDB, para serem testáveis.
//
// ATENÇÃO: tudo aqui é ESTIMATIVA para acompanhamento. Limites e alíquotas são parâmetros
// editáveis (as regras do CNPJ técnico, CBS/IBS, teto do MEI etc. ainda mudam) e os padrões
// abaixo foram conferidos em 10/12/2026 no parecer "CNPJ técnico, MEI e Simples Nacional".
// O app mostra números; não aconselha abrir empresa nem substitui um contador.

const FX_REF_DATE = '2026-12-10';

const FX_DEFAULT_LIMITS = [
  { key: 'nano', label: 'Nanoempreendedor', value: 40500, note: 'Limite anual de receita (metade do teto atual do MEI).' },
  { key: 'mei', label: 'MEI', value: 81000, note: 'Teto anual do MEI em vigor; há propostas de aumento em tramitação.' },
  { key: 'simples1', label: 'Simples Nacional — 1ª faixa', value: 180000, note: 'Até esse valor de receita em 12 meses (1ª faixa).' },
  { key: 'me', label: 'Microempresa (teto)', value: 360000, note: 'Teto anual da microempresa.' },
];

// Taxas em % (exceto contador, em R$ por mês).
const FX_DEFAULT_RATES = {
  inssAutonomo: 20,   // INSS do autônomo (contribuinte individual), sobre a receita
  irEfetivo: 0,       // IR efetivo sobre a receita (0 = base dentro da faixa de isenção; ajuste ao seu caso)
  cbsIbs: 7.9,        // CBS + IBS estimados — só se passar do limite do nanoempreendedor (estimativa do guia)
  iss: 0,             // ISS do município, se aplicável ao autônomo (ex.: 0 a 5)
  simples: 6,         // Simples Nacional, Anexo III, 1ª faixa (exige Fator R)
  fatorRPct: 28,      // pró-labore mínimo sobre a receita para manter o Anexo III
  inssProLabore: 11,  // INSS sobre o pró-labore
  contador: 0,        // mensalidade do contador (R$ por mês) — varia por escritório
};

const FX_DEFAULTS = {
  limitKey: 'nano',
  base: 'ano',          // 'ano' (calendário) ou '12m' (últimos 12 meses)
  thresholds: [70, 90, 100],
  limits: { nano: 40500, mei: 81000, simples1: 180000, me: 360000 },
  rates: { ...FX_DEFAULT_RATES },
  folha12: 0,           // pró-labore + salários pagos nos últimos 12 meses (R$) — para o Fator R
  compareMonthly: null, // receita mensal usada no comparador (null = média recente)
  entries: [],          // recebimentos avulsos: { id, date, amount, desc }
};

const FX_MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const fxNum = (v) => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const fxRound2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// Junta os parâmetros salvos com os padrões (sem perder chaves novas em versões futuras).
function fxParams(saved) {
  const s = saved || {};
  return {
    ...FX_DEFAULTS, ...s,
    limits: { ...FX_DEFAULTS.limits, ...(s.limits || {}) },
    rates: { ...FX_DEFAULT_RATES, ...(s.rates || {}) },
    thresholds: Array.isArray(s.thresholds) && s.thresholds.length ? s.thresholds : FX_DEFAULTS.thresholds,
    entries: Array.isArray(s.entries) ? s.entries : [],
  };
}

// Lista única de recebimentos: pagamentos dos alunos + lançamentos avulsos.
function fxIncomes(payments, entries) {
  const out = [];
  (payments || []).forEach((p) => {
    const amount = fxNum(p.amount);
    if (amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) out.push({ id: p.id, date: p.date, amount, source: 'aluno', studentId: p.studentId || null });
  });
  (entries || []).forEach((e) => {
    const amount = fxNum(e.amount);
    if (amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) out.push({ id: e.id, date: e.date, amount, source: 'avulso', desc: e.desc || '' });
  });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

function fxSum(incomes, fromISO, toISO) {
  return fxRound2(incomes.filter((i) => i.date >= fromISO && i.date <= toISO).reduce((n, i) => n + i.amount, 0));
}

// 12 meses de um ano: { ym, label, alunos, avulsos, total, acum }
function fxMonthlyTotals(incomes, year) {
  const rows = FX_MONTHS.map((label, i) => ({ ym: `${year}-${String(i + 1).padStart(2, '0')}`, label, alunos: 0, avulsos: 0, total: 0, acum: 0 }));
  incomes.forEach((i) => {
    if (!i.date.startsWith(String(year))) return;
    const r = rows[Number(i.date.slice(5, 7)) - 1];
    if (i.source === 'avulso') r.avulsos += i.amount; else r.alunos += i.amount;
  });
  let acum = 0;
  rows.forEach((r) => {
    r.alunos = fxRound2(r.alunos); r.avulsos = fxRound2(r.avulsos); r.total = fxRound2(r.alunos + r.avulsos);
    acum += r.total; r.acum = fxRound2(acum);
  });
  return rows;
}

function fxLastDayOfMonth(year, month1) { return new Date(year, month1, 0).getDate(); }

// Mês atual + os 11 anteriores.
function fxRolling12Range(todayISO) {
  const y = Number(todayISO.slice(0, 4)); const m = Number(todayISO.slice(5, 7));
  const end = `${y}-${String(m).padStart(2, '0')}-${String(fxLastDayOfMonth(y, m)).padStart(2, '0')}`;
  const startDate = new Date(y, m - 1 - 11, 1);
  const start = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}-01`;
  return { from: start, to: end };
}

// Média mensal dos últimos n meses COMPLETOS (sem o mês atual). Antes de haver n meses de
// histórico, usa só os meses desde o 1º recebimento; sem mês completo, usa o mês atual.
function fxAvgMonthly(incomes, todayISO, n = 3) {
  if (!incomes.length) return { avg: 0, months: 0 };
  const y = Number(todayISO.slice(0, 4)); const m = Number(todayISO.slice(5, 7));
  const first = incomes[0].date.slice(0, 7);
  const months = [];
  for (let k = 1; k <= n; k++) {
    const d = new Date(y, m - 1 - k, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (ym < first) break;
    months.push(ym);
  }
  if (!months.length) {
    const cur = fxSum(incomes, `${todayISO.slice(0, 7)}-01`, `${todayISO.slice(0, 7)}-31`);
    return { avg: cur, months: 1 };
  }
  const total = months.reduce((s, ym) => s + fxSum(incomes, `${ym}-01`, `${ym}-31`), 0);
  return { avg: fxRound2(total / months.length), months: months.length };
}

// Medidor: % do limite, nível de alerta (70/90/100) e quanto falta.
function fxMeter(total, limit, thresholds) {
  const th = (thresholds || FX_DEFAULTS.thresholds).slice().sort((a, b) => a - b);
  const pct = limit > 0 ? (total / limit) * 100 : 0;
  let level = 'ok';
  if (th[2] != null && pct >= th[2]) level = 't100';
  else if (th[1] != null && pct >= th[1]) level = 't90';
  else if (th[0] != null && pct >= th[0]) level = 't70';
  return { pct, level, remaining: fxRound2(limit - total), over: fxRound2(Math.max(0, total - limit)) };
}

// Projeção até dezembro com a média recente. year = ano mostrado; só projeta no ano atual.
function fxProjection(incomes, year, todayISO, limit, avg) {
  const acc = fxSum(incomes, `${year}-01-01`, `${year}-12-31`);
  const curYear = Number(todayISO.slice(0, 4));
  const curMonth = Number(todayISO.slice(5, 7));
  if (year !== curYear) return { acc, projected: acc, crossMonth: null, alreadyOver: acc >= limit, remainingMonths: 0 };
  const remaining = 12 - curMonth;
  const projected = fxRound2(acc + avg * remaining);
  let crossMonth = null;
  if (acc < limit && avg > 0) {
    for (let k = 1; k <= remaining; k++) {
      if (acc + avg * k >= limit) { crossMonth = `${FX_MONTHS[curMonth - 1 + k]}/${year}`; break; }
    }
  }
  return { acc, projected, crossMonth, alreadyOver: acc >= limit, remainingMonths: remaining };
}

// Fator R = folha (pró-labore + salários) dos últimos 12 meses ÷ receita dos últimos 12 meses.
function fxFatorR(folha12, revenue12, minPct) {
  const min = minPct == null ? FX_DEFAULT_RATES.fatorRPct : minPct;
  if (!(revenue12 > 0)) return { pct: null, ok: null, min, missing: null };
  const pct = (fxNum(folha12) / revenue12) * 100;
  return { pct, ok: pct >= min, min, missing: pct >= min ? 0 : fxRound2((min / 100) * revenue12 - fxNum(folha12)) };
}

// Comparador mensal CPF × Simples (estimativa). monthly = receita por mês.
// annualRevenue/nanoLimit decidem se CBS+IBS entram no CPF (só quando passa do nanoempreendedor).
function fxCompare(monthly, rates, annualRevenue, nanoLimit) {
  const r = { ...FX_DEFAULT_RATES, ...(rates || {}) };
  const R = Math.max(0, fxNum(monthly));
  const pct = (v) => fxRound2(R * (fxNum(v) / 100));
  const overNano = annualRevenue > nanoLimit;
  const pf = {
    inss: pct(r.inssAutonomo), ir: pct(r.irEfetivo), iss: pct(r.iss), cbs: overNano ? pct(r.cbsIbs) : 0, overNano,
  };
  pf.total = fxRound2(pf.inss + pf.ir + pf.iss + pf.cbs);
  const proLabore = pct(r.fatorRPct);
  const me = { das: pct(r.simples), proLabore, inssProLabore: fxRound2(proLabore * (fxNum(r.inssProLabore) / 100)), contador: fxRound2(fxNum(r.contador)) };
  me.total = fxRound2(me.das + me.inssProLabore + me.contador);
  return { monthly: R, pf, me, diff: fxRound2(pf.total - me.total) };
}

// ---------- Relatório para o contador ----------
// Matriz aluno × mês do ano: [{ name, months[12], total }] + linha "Lançamentos avulsos".
function fxByStudent(incomes, year, studentNames) {
  const map = new Map();
  incomes.forEach((i) => {
    if (!i.date.startsWith(String(year)) || i.source !== 'aluno') return;
    const key = i.studentId || '?';
    if (!map.has(key)) map.set(key, { name: (studentNames && studentNames[key]) || 'Aluno removido', months: Array(12).fill(0), total: 0 });
    const row = map.get(key);
    row.months[Number(i.date.slice(5, 7)) - 1] += i.amount; row.total += i.amount;
  });
  return Array.from(map.values()).map((r) => ({ ...r, months: r.months.map(fxRound2), total: fxRound2(r.total) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

const fxCsvNum = (n) => String(fxRound2(n).toFixed(2)).replace('.', ',');
const fxCsvText = (t) => `"${String(t == null ? '' : t).replace(/"/g, '""')}"`;

// CSV (separador ;, vírgula decimal, com BOM no download) para abrir direto no Excel/Planilhas.
function fxAccountantCsv({ year, incomes, studentNames, identity, entries }) {
  const L = [];
  const monthly = fxMonthlyTotals(incomes, year);
  L.push(['Relatório de recebimentos', year].map(fxCsvText).join(';'));
  if (identity) {
    if (identity.name) L.push(['Profissional', identity.name].map(fxCsvText).join(';'));
    if (identity.cpf) L.push(['CPF', identity.cpf].map(fxCsvText).join(';'));
    if (identity.cnpj) L.push(['CNPJ', identity.cnpj].map(fxCsvText).join(';'));
  }
  L.push('');
  L.push(['Mês', 'Alunos (R$)', 'Avulsos (R$)', 'Total do mês (R$)', 'Acumulado no ano (R$)'].map(fxCsvText).join(';'));
  monthly.forEach((m) => L.push([m.ym, fxCsvNum(m.alunos), fxCsvNum(m.avulsos), fxCsvNum(m.total), fxCsvNum(m.acum)].join(';')));
  L.push(['Total do ano', '', '', fxCsvNum(monthly[11].acum), ''].map((v, i) => (i === 0 ? fxCsvText(v) : v)).join(';'));
  L.push('');
  L.push(['Recebimentos por aluno', ...FX_MONTHS, 'Total (R$)'].map(fxCsvText).join(';'));
  fxByStudent(incomes, year, studentNames).forEach((r) => L.push([fxCsvText(r.name), ...r.months.map(fxCsvNum), fxCsvNum(r.total)].join(';')));
  L.push('');
  const avulsos = (entries || []).filter((e) => (e.date || '').startsWith(String(year))).sort((a, b) => a.date.localeCompare(b.date));
  L.push(['Lançamentos avulsos', 'Data', 'Valor (R$)'].map(fxCsvText).join(';'));
  avulsos.forEach((e) => L.push([fxCsvText(e.desc || 'Recebimento avulso'), e.date, fxCsvNum(fxNum(e.amount))].join(';')));
  L.push('');
  L.push(fxCsvText('Estimativa para acompanhamento, baseada nos pagamentos registrados no app. Não substitui a escrituração contábil.'));
  return L.join('\r\n');
}

window.FiscalLogic = {
  REF_DATE: FX_REF_DATE, DEFAULT_LIMITS: FX_DEFAULT_LIMITS, DEFAULT_RATES: FX_DEFAULT_RATES, DEFAULTS: FX_DEFAULTS, MONTHS: FX_MONTHS,
  params: fxParams, incomes: fxIncomes, sum: fxSum, monthlyTotals: fxMonthlyTotals, rolling12Range: fxRolling12Range,
  avgMonthly: fxAvgMonthly, meter: fxMeter, projection: fxProjection, fatorR: fxFatorR, compare: fxCompare,
  byStudent: fxByStudent, accountantCsv: fxAccountantCsv, num: fxNum, round2: fxRound2,
};

// Carimbo de versão (verificação de integridade do app — ver app.js)
(window.MP_BUILD = window.MP_BUILD || {})['fiscal-logic.js'] = 'v1.25.1';
