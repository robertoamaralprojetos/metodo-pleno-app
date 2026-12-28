// Radar Fiscal — lógica (v1.26.0). Funções puras: sem DOM e sem IndexedDB, para serem testáveis.
//
// O Radar Fiscal compara DOIS caminhos do personal trainer (profissão regulamentada: não pode ser
// MEI nem nanoempreendedor):
//   • Autônomo (pessoa física) com CNPJ técnico — CBS/IBS + INSS + Imposto de Renda (carnê-leão) + ISS;
//   • Empresa no Simples Nacional (Anexo III ou V, conforme o Fator R) — DAS + INSS/IRRF do pró-labore.
// Também controla recebimentos, despesas da atividade (livro-caixa) e gera relatório para o contador.
//
// ATENÇÃO: tudo aqui é ESTIMATIVA para orientar a conversa com o contador. Todo percentual, valor e
// tabela é um parâmetro EDITÁVEL (as regras mudam e variam por cidade). Os padrões abaixo foram
// conferidos em 26/12/2026 e NÃO substituem a confirmação do contador.

const FX_REF_DATE = '2026-12-26';
const FX_VERSION = 2; // versão do formato dos parâmetros salvos

// Tabelas padrão (valores de 2026). ate = limite superior da faixa (null = sem limite).
const FX_DEFAULT_TABLES = {
  simplesIII: [
    { ate: 180000, aliq: 6, ded: 0 }, { ate: 360000, aliq: 11.2, ded: 9360 }, { ate: 720000, aliq: 13.5, ded: 17640 },
    { ate: 1800000, aliq: 16, ded: 35640 }, { ate: 3600000, aliq: 21, ded: 125640 }, { ate: 4800000, aliq: 33, ded: 648000 },
  ],
  simplesV: [
    { ate: 180000, aliq: 15.5, ded: 0 }, { ate: 360000, aliq: 18, ded: 4500 }, { ate: 720000, aliq: 19.5, ded: 9900 },
    { ate: 1800000, aliq: 20.5, ded: 17100 }, { ate: 3600000, aliq: 23, ded: 62100 }, { ate: 4800000, aliq: 30.5, ded: 540000 },
  ],
  // Carnê-leão / IRRF mensal 2026 (mesma tabela progressiva do IRPF)
  ir: [
    { ate: 2428.8, aliq: 0, ded: 0 }, { ate: 2826.65, aliq: 7.5, ded: 182.16 }, { ate: 3751.05, aliq: 15, ded: 394.16 },
    { ate: 4664.68, aliq: 22.5, ded: 675.49 }, { ate: null, aliq: 27.5, ded: 908.73 },
  ],
  // Redutor da Lei 15.270/2025: isenção até "isento"; entre "isento" e "ate", reduz: a − b × rendimento.
  red: { isento: 5000, ate: 7350, a: 978.62, b: 0.133145 },
};

// Percentuais e valores (R$) editáveis. Contador e CREF começam vazios: o personal preenche.
const FX_DEFAULT_RATES = {
  cbsIbs: 7.35,              // % — CBS+IBS 2027 com 30% de redução (profissões regulamentadas, art. 127 LC 214/2025)
  issTipo: 'fixo',           // 'fixo' (R$ por mês) ou 'pct' (% do faturamento) — varia por município
  issValor: 0,
  fatorRPct: 28,             // % — pró-labore mínimo sobre a receita para o Anexo III
  salarioMinimo: 1621,       // R$
  tetoInss: 8475.55,         // R$
  inssPlano: 'simplificado', // 'simplificado' (11% do salário mínimo) ou 'normal' (20% sobre a receita até o teto)
  inssSimplificadoPct: 11,
  inssNormalPct: 20,
  inssProLabore: 11,         // % do pró-labore
  contador: 0,               // R$ por mês (empresa no Simples)
  crefPF: 0,                 // R$ por ano — anuidade de pessoa física
  crefPJ: 0,                 // R$ por ano — anuidade de pessoa jurídica (empresa)
  crefPFForma: 'avista',     // 'avista' ou 'parcelado'
  crefPFParcelas: 6,         // nº de parcelas (se parcelado)
  crefPFMes: 1,              // mês do pagamento (à vista) ou da 1ª parcela (1 a 12)
  crefPJForma: 'avista',
  crefPJParcelas: 6,
  crefPJMes: 1,
  issNaoCobra: false,        // true = o município não cobra ISS do autônomo (zero é uma resposta consciente)
};

// Categorias de despesa. ded: 'sim' (tende a abater o IR do autônomo), 'nao' (não abate), 'conf' (a confirmar).
const FX_CATEGORIES = [
  { key: 'academia', label: 'Taxa ou aluguel pago à academia', ded: 'sim', hint: 'Interpretação do aluguel do espaço de trabalho. Peça nota ou recibo.' },
  { key: 'material', label: 'Material de consumo (bandas, álcool, toalhas)', ded: 'sim', hint: 'Só consumo, não equipamento.' },
  { key: 'estudo', label: 'Livros, cursos e materiais de estudo', ded: 'sim', hint: '' },
  { key: 'entidade', label: 'Contribuições a entidades de classe', ded: 'sim', hint: 'Confirme com o contador se a anuidade do CREF entra aqui.' },
  { key: 'energia', label: 'Energia e água do local de trabalho', ded: 'sim', hint: 'Só se houver local próprio.' },
  { key: 'cref', label: 'Anuidade do CREF', ded: 'conf', hint: 'Pergunte ao contador.' },
  { key: 'combustivel', label: 'Combustível, estacionamento e manutenção do carro', ded: 'nao', hint: 'Locomoção não é dedutível no carnê-leão.' },
  { key: 'equipamento', label: 'Equipamentos que duram anos (colchonete, halteres)', ded: 'nao', hint: 'São bens duráveis, não consumo.' },
  { key: 'telefone', label: 'Celular e internet', ded: 'conf', hint: 'Pergunte ao contador.' },
  { key: 'seguro', label: 'Seguro de responsabilidade civil', ded: 'conf', hint: 'Pergunte ao contador.' },
  { key: 'outros', label: 'Outras despesas da atividade', ded: 'conf', hint: '' },
];

const FX_DOC_TYPES = [
  { key: 'nf', label: 'Nota fiscal' },
  { key: 'recibo', label: 'Recibo' },
  { key: 'pix', label: 'Comprovante de Pix/transferência' },
  { key: 'nenhum', label: 'Sem comprovante' },
];

const FX_DEFAULTS = {
  ver: FX_VERSION,
  ackAt: null,            // data em que o personal confirmou que entendeu que é estimativa
  folha12: 0,             // pró-labore + salários pagos nos últimos 12 meses (R$) — para o Fator R
  compareMonthly: null,   // receita mensal usada no comparativo (null = média recente)
  entries: [],            // recebimentos avulsos: { id, date, amount, desc }
  expenses: [],           // despesas: { id, date, cat, place, amount, doc, fixed, note, fileId, fileName }
  catFlags: {},           // ajustes do personal: { categoria: 'sim' | 'nao' | 'conf' }
  dismissedFixed: [],     // sugestões de despesas fixas dispensadas
  profile: { clt: false, cltSalario: 0, empresas: false, retidoInss: 0, retidoIr: 0, academia: null },
  rates: { ...FX_DEFAULT_RATES },
  tables: JSON.parse(JSON.stringify(FX_DEFAULT_TABLES)),
};

const FX_MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const fxNum = (v) => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const fxRound2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const fxClone = (o) => JSON.parse(JSON.stringify(o));

// Junta os parâmetros salvos com os padrões. Parâmetros de versões antigas (v1.25.x: limites de
// MEI/nano e alíquotas do comparador antigo) são descartados; recebimentos avulsos, Fator R e a
// receita do comparativo são mantidos.
function fxParams(saved) {
  const s = saved || {};
  const keepOld = s.ver !== FX_VERSION;
  const tbl = (k) => (!keepOld && Array.isArray(s.tables && s.tables[k]) && s.tables[k].length ? s.tables[k] : fxClone(FX_DEFAULT_TABLES[k]));
  return {
    ...fxClone(FX_DEFAULTS),
    ver: FX_VERSION,
    ackAt: s.ackAt || null,
    folha12: fxNum(s.folha12),
    compareMonthly: s.compareMonthly != null && s.compareMonthly !== '' ? fxNum(s.compareMonthly) : null,
    entries: Array.isArray(s.entries) ? s.entries : [],
    expenses: Array.isArray(s.expenses) ? s.expenses : [],
    catFlags: !keepOld && s.catFlags && typeof s.catFlags === 'object' ? s.catFlags : {},
    dismissedFixed: Array.isArray(s.dismissedFixed) ? s.dismissedFixed : [],
    profile: { ...FX_DEFAULTS.profile, ...(!keepOld && s.profile ? s.profile : {}) },
    rates: { ...FX_DEFAULT_RATES, ...(!keepOld && s.rates ? s.rates : {}) },
    tables: {
      simplesIII: tbl('simplesIII'), simplesV: tbl('simplesV'), ir: tbl('ir'),
      red: { ...FX_DEFAULT_TABLES.red, ...(!keepOld && s.tables && s.tables.red ? s.tables.red : {}) },
    },
  };
}

// ---------- Recebimentos ----------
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

function fxRolling12Range(todayISO) {
  const y = Number(todayISO.slice(0, 4)); const m = Number(todayISO.slice(5, 7));
  const end = `${y}-${String(m).padStart(2, '0')}-${String(fxLastDayOfMonth(y, m)).padStart(2, '0')}`;
  const startDate = new Date(y, m - 1 - 11, 1);
  const start = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}-01`;
  return { from: start, to: end };
}

// Média mensal dos últimos n meses COMPLETOS. Sem histórico suficiente, usa os meses desde o 1º
// recebimento; sem mês completo, usa o mês atual.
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

// Fator R = folha (pró-labore + salários) dos últimos 12 meses ÷ receita dos últimos 12 meses.
function fxFatorR(folha12, revenue12, minPct) {
  const min = minPct == null ? FX_DEFAULT_RATES.fatorRPct : minPct;
  if (!(revenue12 > 0)) return { pct: null, ok: null, min, missing: null };
  const pct = (fxNum(folha12) / revenue12) * 100;
  return { pct, ok: pct >= min, min, missing: pct >= min ? 0 : fxRound2((min / 100) * revenue12 - fxNum(folha12)) };
}

// ---------- Despesas ----------
const fxCat = (key) => FX_CATEGORIES.find((c) => c.key === key) || FX_CATEGORIES[FX_CATEGORIES.length - 1];
const fxFlag = (key, p) => ((p && p.catFlags && p.catFlags[key]) || fxCat(key).ded);

// 12 meses: { ym, label, total, ded, nao, conf, byPlace: { local: valor } }
function fxExpenseMonthly(expenses, year, p) {
  const rows = FX_MONTHS.map((label, i) => ({ ym: `${year}-${String(i + 1).padStart(2, '0')}`, label, total: 0, ded: 0, nao: 0, conf: 0, byPlace: {} }));
  (expenses || []).forEach((e) => {
    if (!(e.date || '').startsWith(String(year))) return;
    const v = fxNum(e.amount); if (v <= 0) return;
    const r = rows[Number(e.date.slice(5, 7)) - 1];
    const f = fxFlag(e.cat, p);
    r.total += v; r[f === 'sim' ? 'ded' : f === 'nao' ? 'nao' : 'conf'] += v;
    const place = (e.place || '').trim() || 'Sem local';
    r.byPlace[place] = (r.byPlace[place] || 0) + v;
  });
  rows.forEach((r) => { r.total = fxRound2(r.total); r.ded = fxRound2(r.ded); r.nao = fxRound2(r.nao); r.conf = fxRound2(r.conf); Object.keys(r.byPlace).forEach((k) => { r.byPlace[k] = fxRound2(r.byPlace[k]); }); });
  return rows;
}

// Média mensal de despesas dos últimos n meses completos (ou do mês atual, se não houver histórico).
function fxAvgExpenses(expenses, todayISO, p, n = 3) {
  const list = (expenses || []).filter((e) => fxNum(e.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(e.date || ''));
  if (!list.length) return { ded: 0, nao: 0, conf: 0, total: 0, months: 0 };
  const y = Number(todayISO.slice(0, 4)); const m = Number(todayISO.slice(5, 7));
  const first = list.map((e) => e.date.slice(0, 7)).sort()[0];
  const yms = [];
  for (let k = 1; k <= n; k++) {
    const d = new Date(y, m - 1 - k, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (ym < first) break;
    yms.push(ym);
  }
  if (!yms.length) yms.push(todayISO.slice(0, 7));
  const acc = { ded: 0, nao: 0, conf: 0 };
  list.forEach((e) => {
    if (!yms.includes(e.date.slice(0, 7))) return;
    const f = fxFlag(e.cat, p);
    acc[f === 'sim' ? 'ded' : f === 'nao' ? 'nao' : 'conf'] += fxNum(e.amount);
  });
  const k = yms.length;
  const out = { ded: fxRound2(acc.ded / k), nao: fxRound2(acc.nao / k), conf: fxRound2(acc.conf / k), months: k };
  out.total = fxRound2(out.ded + out.nao + out.conf);
  return out;
}

// Totais por local no ano (para o gráfico): [{ place, total }] em ordem decrescente.
function fxPlaceTotals(expenses, year) {
  const map = {};
  (expenses || []).forEach((e) => {
    if (!(e.date || '').startsWith(String(year))) return;
    const v = fxNum(e.amount); if (v <= 0) return;
    const place = (e.place || '').trim() || 'Sem local';
    map[place] = (map[place] || 0) + v;
  });
  return Object.keys(map).map((place) => ({ place, total: fxRound2(map[place]) })).sort((a, b) => b.total - a.total);
}

function fxPrevYm(ym) {
  const y = Number(ym.slice(0, 4)); const m = Number(ym.slice(5, 7));
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Despesas fixas do mês anterior que ainda não foram lançadas neste mês (sugestão de lançamento).
function fxFixedSuggestions(expenses, todayISO, dismissed) {
  const cur = todayISO.slice(0, 7); const prev = fxPrevYm(cur);
  const day = Math.min(Number(todayISO.slice(8, 10)), 28);
  const out = [];
  (expenses || []).filter((e) => e.fixed && (e.date || '').startsWith(prev)).forEach((f) => {
    const key = `${cur}|${f.cat}|${(f.place || '').trim()}`;
    if ((dismissed || []).includes(key)) return;
    const already = (expenses || []).some((e) => (e.date || '').startsWith(cur) && e.cat === f.cat && (e.place || '').trim() === (f.place || '').trim());
    if (already || out.some((o) => o.key === key)) return;
    out.push({ key, cat: f.cat, place: f.place || '', amount: fxNum(f.amount), doc: f.doc || 'nenhum', date: `${cur}-${String(Math.max(1, Math.min(day, fxLastDayOfMonth(Number(cur.slice(0, 4)), Number(cur.slice(5, 7))))) ).padStart(2, '0')}` });
  });
  return out;
}

// ---------- Impostos ----------
// Imposto de renda mensal (carnê-leão / IRRF do pró-labore). gross = rendimento tributável;
// base = rendimento menos INSS e demais deduções.
function fxIrpf(gross, base, tb) {
  const b = Math.max(0, base);
  let t = 0;
  for (const r of tb.ir) { if (r.ate == null || b <= fxNum(r.ate)) { t = b * (fxNum(r.aliq) / 100) - fxNum(r.ded); break; } }
  t = Math.max(0, t);
  const R = tb.red;
  if (gross <= fxNum(R.isento)) return 0;
  if (gross <= fxNum(R.ate)) return Math.max(0, t - (fxNum(R.a) - fxNum(R.b) * gross));
  return t;
}

// Alíquota efetiva do Simples: (RBT12 × alíquota − parcela a deduzir) ÷ RBT12.
function fxSimplesAliq(rbt12, rows) {
  if (!(rbt12 > 0)) return { aliq: fxNum(rows[0].aliq) / 100, over: false };
  let row = rows[rows.length - 1]; let over = rbt12 > fxNum(row.ate);
  for (const r of rows) { if (rbt12 <= fxNum(r.ate)) { row = r; over = false; break; } }
  return { aliq: Math.max(0, (rbt12 * (fxNum(row.aliq) / 100) - fxNum(row.ded)) / rbt12), over };
}

// Comparativo mensal. R = receita por mês; exp = { ded, nao, conf } (despesas por mês); p = parâmetros.
function fxCompare(R, exp, p) {
  const r = p.rates; const tb = p.tables; const pr = p.profile || {};
  R = Math.max(0, fxNum(R));
  const e = exp || { ded: 0, nao: 0, conf: 0 };
  const despesasTotal = fxRound2(fxNum(e.ded) + fxNum(e.nao) + fxNum(e.conf));
  const sm = fxNum(r.salarioMinimo); const teto = fxNum(r.tetoInss);

  // --- Autônomo (pessoa física, com CNPJ técnico)
  const cbs = fxRound2(R * (fxNum(r.cbsIbs) / 100));
  const iss = fxRound2(r.issTipo === 'pct' ? R * (fxNum(r.issValor) / 100) : fxNum(r.issValor));
  const livro = fxRound2(Math.min(fxNum(e.ded), R)); // despesas que abatem, limitadas ao que recebeu
  let inssBruto;
  if (pr.clt) inssBruto = (fxNum(r.inssNormalPct) / 100) * Math.min(R, Math.max(0, teto - fxNum(pr.cltSalario)));
  else if (r.inssPlano === 'normal') inssBruto = (fxNum(r.inssNormalPct) / 100) * Math.min(Math.max(R, sm), teto);
  else inssBruto = (fxNum(r.inssSimplificadoPct) / 100) * sm;
  inssBruto = fxRound2(R > 0 ? inssBruto : 0);
  const retidoInss = pr.empresas ? Math.min(inssBruto, fxNum(pr.retidoInss)) : 0;
  const inss = fxRound2(inssBruto - retidoInss);
  const gross = R - livro;
  const irBruto = R > 0 ? fxIrpf(gross, gross - inssBruto, tb) : 0;
  const retidoIr = pr.empresas ? Math.min(irBruto, fxNum(pr.retidoIr)) : 0;
  const ir = fxRound2(irBruto - retidoIr);
  const irSemDespesas = fxRound2(R > 0 ? fxIrpf(R, R - inssBruto, tb) : 0);
  const crefPF = fxRound2(fxNum(r.crefPF) / 12);
  const pf = { cbs, iss, inss, ir, crefPF, livro, inssBruto, retidoInss, retidoIr, irSemDespesas, economiaDespesas: fxRound2(Math.max(0, irSemDespesas - irBruto)) };
  pf.total = fxRound2(cbs + iss + inss + ir + crefPF);

  // --- Empresa no Simples Nacional: testa pró-labore para o Anexo III (Fator R) e o mínimo (Anexo V)
  const rbt12 = R * 12;
  const mkSn = (proLabore, anexo) => {
    const al = fxSimplesAliq(rbt12, anexo === 'III' ? tb.simplesIII : tb.simplesV);
    const das = fxRound2(R * al.aliq);
    const inssPl = fxRound2(Math.min(proLabore, teto) * (fxNum(r.inssProLabore) / 100));
    const irPl = fxRound2(proLabore > 0 ? fxIrpf(proLabore, proLabore - inssPl, tb) : 0);
    const contador = fxRound2(fxNum(r.contador));
    const cref = fxRound2((fxNum(r.crefPF) + fxNum(r.crefPJ)) / 12);
    return { anexo, proLabore: fxRound2(proLabore), das, aliq: al.aliq, over: al.over, inss: inssPl, ir: irPl, contador, cref, total: fxRound2(das + inssPl + irPl + contador + cref) };
  };
  const minFator = (fxNum(r.fatorRPct) / 100) * R;
  const options = [mkSn(Math.max(minFator, sm), 'III')];
  if (sm < minFator) options.push(mkSn(sm, 'V'));
  const sn = options.reduce((a, b) => (b.total < a.total ? b : a));
  const proLaboreIdeal = fxRound2(Math.max(minFator, sm));

  const sobraPf = fxRound2(R - pf.total - despesasTotal);
  const sobraSn = fxRound2(R - sn.total - despesasTotal);
  const diff = fxRound2(pf.total - sn.total); // > 0: a empresa custa menos
  return { R, despesasTotal, pf, sn, options, proLaboreIdeal, sobraPf, sobraSn, diff, best: Math.abs(diff) < 0.005 ? 'igual' : (diff > 0 ? 'sn' : 'pf') };
}

// Ponto de virada: menor receita mensal (passo de R$ 100) a partir da qual a empresa no Simples passa a
// custar menos do que o autônomo, com as mesmas despesas por mês. Devolve { point, below }.
function fxCrossover(exp, p) {
  let prev = null;
  for (let R = 500; R <= 60000; R += 100) {
    const c = fxCompare(R, exp, p);
    const best = c.best === 'igual' ? prev : c.best;
    if (prev && best && best !== prev) return { point: R, from: prev, to: best };
    if (best) prev = best;
  }
  return { point: null, from: prev, to: prev };
}

// Dados que faltam para o app poder recomendar um caminho. Sem eles, o comparativo não indica nada.
function fxMissing(p) {
  const r = p.rates; const out = [];
  if (!(fxNum(r.contador) > 0)) out.push('valor do contador');
  if (!(fxNum(r.crefPF) > 0)) out.push('CREF pessoa física');
  if (!(fxNum(r.crefPJ) > 0)) out.push('CREF pessoa jurídica');
  if (!r.issNaoCobra && !(fxNum(r.issValor) > 0)) out.push('ISS do autônomo (ou marque que o município não cobra)');
  return out;
}

// Quanto sai de CREF em cada mês (12 posições, jan a dez), conforme à vista ou parcelado.
// A anuidade se repete todo ano, então as parcelas que passam de dezembro voltam para janeiro.
function fxCrefCash(p) {
  const r = p.rates; const rows = Array(12).fill(0);
  const add = (valor, forma, n, mes) => {
    valor = fxNum(valor); if (!(valor > 0)) return;
    const m0 = Math.min(12, Math.max(1, Math.round(fxNum(mes) || 1))) - 1;
    if (forma === 'parcelado') {
      const k = Math.min(12, Math.max(1, Math.round(fxNum(n) || 1)));
      for (let i = 0; i < k; i++) rows[(m0 + i) % 12] += valor / k;
    } else rows[m0] += valor;
  };
  add(r.crefPF, r.crefPFForma, r.crefPFParcelas, r.crefPFMes);
  const pj = { pf: rows.slice() };
  const base = rows.slice();
  add(r.crefPJ, r.crefPJForma, r.crefPJParcelas, r.crefPJMes);
  return { total: rows.map(fxRound2), pf: base.map(fxRound2), pj: rows.map((v, i) => fxRound2(v - base[i])) };
}

// ---------- Relatório para o contador ----------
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
const FX_FLAG_LABEL = { sim: 'Tende a abater', nao: 'Não abate', conf: 'A confirmar' };

function fxAccountantCsv({ year, incomes, studentNames, identity, entries, expenses, params }) {
  const L = [];
  const monthly = fxMonthlyTotals(incomes, year);
  L.push(['Relatório de recebimentos e despesas', year].map(fxCsvText).join(';'));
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
  const desp = (expenses || []).filter((e) => (e.date || '').startsWith(String(year))).sort((a, b) => a.date.localeCompare(b.date));
  L.push(['Despesas da atividade', 'Data', 'Local ou fornecedor', 'Valor (R$)', 'Comprovante', 'Abate o IR do autônomo?'].map(fxCsvText).join(';'));
  desp.forEach((e) => L.push([fxCsvText(fxCat(e.cat).label), e.date, fxCsvText(e.place || ''), fxCsvNum(fxNum(e.amount)),
    fxCsvText((FX_DOC_TYPES.find((d) => d.key === e.doc) || FX_DOC_TYPES[3]).label), fxCsvText(FX_FLAG_LABEL[fxFlag(e.cat, params)])].join(';')));
  L.push(['Total de despesas', '', '', fxCsvNum(desp.reduce((n, e) => n + fxNum(e.amount), 0)), '', ''].map((v, i) => (i === 0 ? fxCsvText(v) : v)).join(';'));
  L.push('');
  L.push(fxCsvText('Estimativa para acompanhamento, baseada nos registros do app. Não substitui a escrituração contábil. Confirme com o seu contador.'));
  return L.join('\r\n');
}

window.FiscalLogic = {
  REF_DATE: FX_REF_DATE, VERSION: FX_VERSION, DEFAULT_TABLES: FX_DEFAULT_TABLES, DEFAULT_RATES: FX_DEFAULT_RATES, DEFAULTS: FX_DEFAULTS,
  CATEGORIES: FX_CATEGORIES, DOC_TYPES: FX_DOC_TYPES, MONTHS: FX_MONTHS, FLAG_LABEL: FX_FLAG_LABEL,
  params: fxParams, incomes: fxIncomes, sum: fxSum, monthlyTotals: fxMonthlyTotals, rolling12Range: fxRolling12Range,
  avgMonthly: fxAvgMonthly, fatorR: fxFatorR, cat: fxCat, flag: fxFlag, expenseMonthly: fxExpenseMonthly, avgExpenses: fxAvgExpenses,
  placeTotals: fxPlaceTotals, fixedSuggestions: fxFixedSuggestions, irpf: fxIrpf, simplesAliq: fxSimplesAliq, compare: fxCompare,
  crossover: fxCrossover, missing: fxMissing, crefCash: fxCrefCash, byStudent: fxByStudent, accountantCsv: fxAccountantCsv, num: fxNum, round2: fxRound2, clone: fxClone,
};

// Carimbo de versão (verificação de integridade do app — ver app.js)
(window.MP_BUILD = window.MP_BUILD || {})['fiscal-logic.js'] = 'v1.26.1';
