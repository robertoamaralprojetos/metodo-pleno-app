// Aba: Registro de Treino — checklist do plano do dia (com Borg CR-10 por exercício,
// força ou aeróbico) + registro de exercício avulso fora do plano + histórico completo.

const BORG_LABELS = ['Repouso', 'Muito, muito leve', 'Fácil', 'Moderado', 'Um pouco difícil', 'Difícil', 'Difícil +', 'Muito difícil', 'Muito difícil +', 'Muito, muito difícil', 'Esforço máximo'];

function borgPillClass(v) {
  if (v <= 3) return 'mp-pill-leve';
  if (v <= 6) return 'mp-pill-moderado';
  return 'mp-pill-alto';
}

function defaultRestSeconds(it) {
  return it.restSeconds || 60;
}

// Legenda fixa da Escala de Borg CR-10 — sempre visível (não só ao passar o mouse), para o
// aluno consultar durante a aula e entender o que cada nota significa.
function borgLegendHtml() {
  return `
  <div class="mp-borg-legend">
    <div class="mp-borg-legend-title">📋 Escala de Borg CR-10 — referência</div>
    <div class="mp-borg-legend-grid">
      ${BORG_LABELS.map((label, i) => `
        <div class="mp-borg-legend-item">
          <span class="mp-pill ${borgPillClass(i)}">${i}</span>
          <span>${Utils.escapeHtml(label)}</span>
        </div>
      `).join('')}
    </div>
  </div>`;
}

// Aviso de "última aula do pacote": conta os dias distintos com sessão dentro do ciclo de
// cobrança atual (sem contar hoje) — se hoje seria exatamente a aula nº "aulas contratadas",
// ou já passou disso, avisa. Evita dar mais aulas do que o combinado sem perceber.
function lastClassStatus(student, payments, sessions, execDate) {
  if (!student) return null;
  const contratadas = Number(student.monthlySessionsCount) || 0;
  if (!contratadas) return null;
  const cycles = PaymentLogic.buildCycles(student, payments);
  const cycle = cycles.length ? cycles[cycles.length - 1] : null;
  if (!cycle) return null;
  if (execDate < cycle.start || execDate > cycle.end) return null;
  const datesExcludingToday = new Set(
    sessions.filter((s) => s.date >= cycle.start && s.date <= cycle.end && s.date !== execDate).map((s) => s.date)
  );
  const numeroDestaAula = datesExcludingToday.size + 1;
  if (numeroDestaAula === contratadas) {
    return { level: 'alto', text: `⚠ Esta é a última aula contratada neste ciclo (aula ${numeroDestaAula} de ${contratadas}). Verifique se é hora de registrar um novo pagamento.` };
  }
  if (numeroDestaAula > contratadas) {
    return { level: 'alto', text: `⚠ O aluno já completou as ${contratadas} aulas contratadas neste ciclo (esta seria a aula ${numeroDestaAula}). Considere registrar um novo pagamento antes de continuar.` };
  }
  return null;
}

// Aviso de "revisão de treino vencendo": olha a Ficha aplicada no plano do dia (se houver)
// e compara a reviewDate da Ficha com a data de execução — mesmo padrão visual do aviso
// de última aula paga.
function reviewDueStatus(fichaLetter, execDate) {
  if (!fichaLetter) return null;
  const template = getTemplate(fichaLetter);
  const reviewDate = template?.reviewDate;
  if (!reviewDate) return null;
  if (reviewDate < execDate) {
    return { level: 'alto', text: `⚠ A revisão da Ficha ${fichaLetter} está vencida desde ${Utils.formatDateBR(reviewDate)}. Considere reavaliar exercícios, carga, série, repetição ou descanso.` };
  }
  if (reviewDate === execDate) {
    return { level: 'alto', text: `⚠ Hoje é a data de revisão da Ficha ${fichaLetter}. Considere reavaliar exercícios, carga, série, repetição ou descanso.` };
  }
  return null;
}

function execRenderHtml() {
  if (!AppState.execDate) AppState.execDate = Utils.todayISO();
  const execDate = AppState.execDate;
  const ex = exerciseList();
  const datalist = '<datalist id="mp-ex-list">' + ex.map((e) => `<option value="${Utils.escapeHtml(e)}">`).join('') + '</datalist>';
  const sorted = [...AppState.data.sessions].sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));

  const rows = sorted.map((s) => {
    const hr = Cardio.hrSummary(s);
    const detailCells = !isStrengthType(s.type)
      ? `<td>—</td><td>${Utils.escapeHtml(formatNonStrengthSummary(s))}${hr ? `<div style="font-size:11.5px;color:#A24E33;margin-top:2px;">❤️ ${Utils.escapeHtml(hr)}</div>` : ''}</td>`
      : `<td>${s.series}×${s.reps}</td><td>${s.load} ${Utils.escapeHtml(formatUnitLabel(s.unit, s.unitDetail))}</td>`;
    return `
    <tr>
      <td>${Utils.formatDateBR(s.date)}</td>
      <td>${Utils.escapeHtml(s.exerciseName)}${trainingTypeShort(s.type, s.trainingTypeCustom) ? ` <span class="mp-pill mp-pill-moderado" style="margin-left:4px;">${Utils.escapeHtml(trainingTypeShort(s.type, s.trainingTypeCustom))}</span>` : ''}</td>
      ${detailCells}
      <td>${s.borg != null ? `<span class="mp-pill ${borgPillClass(s.borg)}">${s.borg} · ${BORG_LABELS[s.borg]}</span>` : '<span style="color:var(--texto-suave);">— (treino geral)</span>'}</td>
      <td style="max-width:180px;color:var(--texto-suave);font-size:12.5px;">${Utils.escapeHtml(s.notes || '')}</td>
      <td><button class="mp-btn-danger" data-del-session="${s.id}" type="button">Excluir</button></td>
    </tr>`;
  }).join('');

  const plan = getPlanByDate(execDate);
  const planItens = plan ? plan.items : [];
  const pendentes = planItens.filter((it) => !it.completed);
  const concluidos = planItens.filter((it) => it.completed);

  const dailyMeta = getDailyMeta(execDate);
  const dayNoteValue = (AppState.execNoteDraft && AppState.execNoteDraft.date === execDate) ? AppState.execNoteDraft.text : (dailyMeta?.note || '');
  const borgMode = dailyMeta?.borgMode || 'perExercise';
  const isOverallMode = borgMode === 'overall';

  const execElasticColors = elasticColorList();
  const checklistCards = pendentes.map((it) => {
    const isAerobico = it.type === 'aerobico';
    const isStrength = isStrengthType(it.type);
    const rx = `mp-rx-${it.id}`;
    const detailInputs = isAerobico
      ? aerobicFieldHtml(rx, it, { lockType: true })
      : !isStrength ? genericFieldHtml(rx, it.type, it, { lockType: true, elasticColors: execElasticColors }) : `
        <div class="mp-field"><label>Séries</label><input type="number" min="0" step="1" id="mp-real-series-${it.id}" value="${it.series}"></div>
        <div class="mp-field"><label>Reps</label><input type="number" min="0" step="1" id="mp-real-reps-${it.id}" value="${it.reps}"></div>
        <div class="mp-field"><label>Carga</label><input type="number" min="0" step="0.5" id="mp-real-carga-${it.id}" value="${it.load}"></div>
        ${unitFieldHtml('mp-real-u-' + it.id, it.unit || 'kg', it.unitDetail || '', execElasticColors)}
      `;
    const alvoText = !isStrength ? formatNonStrengthSummary({ ...it, hrZone: null }) + (it.hrZone ? ` · ${Cardio.zoneShort(it.hrZone, currentStudent())}` : '') : `${it.series}×${it.reps} · ${it.load} ${Utils.escapeHtml(formatUnitLabel(it.unit, it.unitDetail))} · descanso ${Utils.formatRestLabel(it.restSeconds)}`;
    return `
    <div class="mp-check-card" id="mp-check-${it.id}">
      <div class="mp-check-title">${Utils.escapeHtml(it.exerciseName)}${!isStrength ? ` <span class="mp-pill mp-pill-moderado">${Utils.escapeHtml(trainingTypeShort(it.type, it.trainingTypeCustom))}</span>` : ''}${it.origin === 'avulso' ? ' <span class="mp-pill" style="background:var(--borda);color:var(--texto-suave);">avulso</span>' : ''}<span class="mp-check-alvo">alvo: ${alvoText}</span></div>
      <div class="mp-check-row">
        ${detailInputs}
        ${isOverallMode ? '' : `
        <div class="mp-field">
          <label>Borg <span id="mp-real-borg-num-${it.id}">5</span></label>
          <input type="range" min="0" max="10" step="1" value="5" id="mp-real-borg-${it.id}" data-borg-live="${it.id}">
        </div>`}
      </div>
      <div class="mp-field" style="margin-top:10px;">
        <label>Observações (opcional)</label>
        <textarea id="mp-real-obs-${it.id}" placeholder="Dor, adaptação, execução, etc.">${Utils.escapeHtml(it.notes || '')}</textarea>
      </div>
      ${isAerobico ? Cardio.hrBlockHtml(rx) : ''}
      ${!isStrength && !(it.restSeconds > 0) ? '' : `
      <div class="mp-timer" data-item-id="${it.id}">
        <div class="mp-timer-display" id="mp-timer-display-${it.id}">${Utils.formatMMSS(defaultRestSeconds(it))}</div>
        <div class="mp-timer-controls">
          <button type="button" class="mp-btn mp-btn-ghost mp-btn-sm" data-timer-start="${it.id}">▶ Iniciar descanso</button>
          <button type="button" class="mp-btn mp-btn-ghost mp-btn-sm" data-timer-reset="${it.id}">↺ Resetar</button>
        </div>
      </div>`}
      <div class="mp-form-actions">
        <button type="button" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;" data-concluir-item="${it.id}">✓ Concluir exercício</button>
      </div>
    </div>`;
  }).join('');

  const concluidosList = concluidos.length
    ? `<div class="mp-sub" style="margin-top:16px;">Concluídos hoje: ${concluidos.map((it) => Utils.escapeHtml(it.exerciseName)).join(', ')}</div>`
    : '';

  const student = currentStudent();
  const lastClass = lastClassStatus(student, AppState.data.payments, AppState.data.sessions, execDate);
  const reviewDue = reviewDueStatus(plan?.ficha, execDate);
  const elasticColors = elasticColorList();

  return `
  ${MonitorView.bannerHtml()}
  ${CheckinView.cardHtml(execDate)}
  ${Cardio.cardHtml(currentStudent(), 'cd-exec').replace('<div class="mp-card" style="margin-top:20px;">', '<div class="mp-card" style="margin-bottom:20px;">')}
  <div class="mp-card">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
      <h3 style="margin-bottom:0;">Executar plano da aula</h3>
      <div class="mp-field" style="margin:0;"><input type="date" id="mp-exec-date" value="${execDate}"></div>
    </div>
    ${dailyMeta && dailyMeta.noShow
      ? `<div class="mp-inline-alert mp-inline-alert-moderado" style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;"><span>🚫 <strong>Falta sem aviso registrada em ${Utils.formatDateBR(execDate)}.</strong> Conta como aula dada e aparece no relatório de frequência.</span><button type="button" class="mp-btn mp-btn-ghost" id="mp-noshow-undo" style="padding:4px 12px;">Desfazer</button></div>`
      : `<div style="margin-top:12px;"><button type="button" class="mp-btn mp-btn-ghost" id="mp-noshow-set" style="border-color:var(--verde-suave);color:var(--verde-principal);">🚫 Aluno faltou e não avisou</button><span class="mp-sub" style="margin-left:8px;font-size:12px;">Registra a falta e conta uma aula dada.</span></div>`}
    ${lastClass ? `<div class="mp-inline-alert mp-inline-alert-${lastClass.level}" style="margin-top:12px;">${Utils.escapeHtml(lastClass.text)}</div>` : ''}
    ${reviewDue ? `<div class="mp-inline-alert mp-inline-alert-${reviewDue.level}" style="margin-top:12px;">${Utils.escapeHtml(reviewDue.text)}</div>` : ''}
    <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
      <span class="mp-pill mp-pill-moderado">Estágio de treino: ${Utils.escapeHtml(stageLabel(student?.stage))}</span>
      <span class="mp-pill mp-pill-moderado">Atividade: ${Utils.escapeHtml(activityTypeLabel(student))}</span>
      ${PeriodizationView.phasePillHtml()}
    </div>
    <div class="mp-field" style="margin-top:14px;">
      <label>Como classificar a Escala de Borg CR-10 hoje?</label>
      <div class="mp-yesno">
        <button type="button" class="mp-yesno-btn ${!isOverallMode ? 'mp-yesno-btn--active-yes' : ''}" data-borg-mode-btn="perExercise">Por exercício</button>
        <button type="button" class="mp-yesno-btn ${isOverallMode ? 'mp-yesno-btn--active-yes' : ''}" data-borg-mode-btn="overall">Treino geral</button>
      </div>
      ${borgLegendHtml()}
    </div>
    ${materialBoxHtml(planItens, 'Material necessário para esta aula')}
    <div class="mp-sub" style="margin-top:10px;">${planItens.length ? 'Marque cada exercício conforme for aplicando — os valores já vêm preenchidos com o alvo planejado, é só ajustar.' : 'Nenhum plano criado para esta data. Vá em "Planejar Aula" para montar a sequência com antecedência, ou registre um exercício avulso abaixo.'}</div>
    ${pendentes.length ? checklistCards : (planItens.length ? '<div class="mp-sub" style="margin:0;">Todos os exercícios planejados já foram concluídos hoje. 🎉</div>' : '')}
    ${concluidosList}
  </div>

  ${isOverallMode ? `
  <div class="mp-card" style="margin-top:20px;">
    <h3>Borg do treino inteiro</h3>
    <div class="mp-sub" style="margin-top:10px;">Uma única nota de esforço percebido para toda a aula de hoje (${Utils.formatDateBR(execDate)}).</div>
    <div class="mp-borg-wrap">
      <div class="mp-borg-top">
        <span class="mp-borg-value" id="mp-overall-borg-num">${dailyMeta?.overallBorg ?? 5}</span>
        <span class="mp-borg-label" id="mp-overall-borg-lbl">${Utils.escapeHtml(BORG_LABELS[dailyMeta?.overallBorg ?? 5])}</span>
      </div>
      <input type="range" id="mp-overall-borg-slider" min="0" max="10" step="1" value="${dailyMeta?.overallBorg ?? 5}">
    </div>
    <div class="mp-form-actions" style="margin-top:10px;">
      <button type="button" id="mp-overall-borg-save" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;">Salvar Borg do treino</button>
    </div>
    ${dailyMeta?.overallBorg != null ? `<div class="mp-sub" style="margin:8px 0 0;">Já registrado: <strong>${dailyMeta.overallBorg} · ${Utils.escapeHtml(BORG_LABELS[dailyMeta.overallBorg])}</strong></div>` : ''}
  </div>` : ''}

  <div class="mp-card" style="margin-top:20px;" id="mp-day-note-card">
    <h3>Observações do treino de hoje</h3>
    <div class="mp-sub" style="margin-top:6px;">Espaço livre para registrar o que foi feito nesta aula (${Utils.formatDateBR(execDate)}): adaptações, deload, queixas, como o aluno chegou. Fica no histórico do aluno e pode ir no relatório, se você marcar.</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 8px;">
      ${['Deload aplicado', 'Treino adaptado', 'Aluno relatou dor', 'Aluno cansado', 'Treino acima do planejado'].map((t) => `<button type="button" class="mp-btn mp-btn-ghost mp-btn-sm" data-note-chip="${Utils.escapeHtml(t)}">+ ${Utils.escapeHtml(t)}</button>`).join('')}
    </div>
    <div class="mp-field"><textarea id="mp-day-note" rows="4" maxlength="1500" placeholder="Ex: Deload — reduzi de 3 para 2 séries e diminuí a carga. Aluno não se alimentou bem hoje.">${Utils.escapeHtml(dayNoteValue)}</textarea></div>
    <div class="mp-form-actions" style="margin-top:6px;">
      <button type="button" id="mp-day-note-save" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;">Salvar observação</button>
    </div>
    ${dailyMeta?.note ? `<div class="mp-sub" style="margin:8px 0 0;">Observação já salva neste dia ✓</div>` : ''}
  </div>

  <div class="mp-card" style="margin-top:20px;">
    <h3>Registrar exercício avulso (fora do plano)</h3>
    <div class="mp-sub">Use para incluir no treino um exercício que não estava no plano. Ao clicar em "Salvar registro", ele entra na lista de exercícios pendentes lá em cima (com cronômetro de descanso) e só vai para o histórico quando você clicar em "Concluir exercício" — é aí que o Borg é registrado.</div>
    <form id="mp-session-form">
      <div class="mp-form-row mp-row2">
        <div class="mp-field"><label>Data</label><input type="date" id="mp-f-data" value="${execDate}" required></div>
      </div>
      ${exerciseItemFormHtml('mp-f', null, elasticColors, 'mp-ex-list')}
      ${datalist}
      <div class="mp-field" style="margin-bottom:14px;">
        <label>Observações (opcional)</label>
        <textarea id="mp-f-obs" placeholder="Dor, adaptação, execução, etc."></textarea>
      </div>
      <div class="mp-form-actions">
        <button type="button" id="mp-session-submit" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;">Salvar registro</button>
      </div>
    </form>
  </div>

  <div class="mp-card" style="margin-top:20px;">
    <h3>Histórico de sessões</h3>
    ${sorted.length ? `
    <div class="mp-sub" style="margin-top:10px;">Imprima ou salve em PDF o histórico de um período: exercícios, séries, repetições, carga, escala de Borg e observações — um registro do trabalho feito com o aluno.</div>
    <div class="mp-form-row mp-row2" style="align-items:end;">
      <div class="mp-field"><label>De</label><input type="date" id="mp-hist-from" value="${histRange().from}"></div>
      <div class="mp-field"><label>Até</label><input type="date" id="mp-hist-to" value="${histRange().to}"></div>
    </div>
    <div class="mp-form-actions" style="justify-content:flex-start;margin-bottom:14px;">
      <button type="button" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;" id="mp-hist-print">🖨 Imprimir / Salvar em PDF</button>
    </div>
    <div id="mp-print-area" class="mp-print-only"></div>
    <div class="mp-table-scroll">
    <table class="mp-table">
      <thead><tr><th>Data</th><th>Exercício</th><th>Séries×Rep</th><th>Carga</th><th>Borg</th><th>Obs.</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    </div>` : `<div class="mp-sub" style="margin:0;">Nenhum registro ainda. Lance a primeira sessão acima.</div>`}
  </div>`;
}

// ---------- Histórico em PDF (v1.19.8) ----------
function histRange() {
  const to = AppState.histTo || Utils.todayISO();
  const from = AppState.histFrom || Utils.addDaysISO(to, -30);
  return { from, to };
}

function histSessionDetail(s) {
  if (!isStrengthType(s.type)) return Utils.escapeHtml(formatNonStrengthSummary({ ...s, hrZone: null }));
  return `${s.series}×${s.reps} · ${String(s.load ?? 0).replace('.', ',')} ${Utils.escapeHtml(formatUnitLabel(s.unit, s.unitDetail))}`;
}

function histPrintHtml(from, to) {
  const student = currentStudent();
  const esc = Utils.escapeHtml;
  const list = AppState.data.sessions
    .filter((s) => s.date >= from && s.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.ts || 0) - (b.ts || 0));
  const dates = Array.from(new Set(list.map((s) => s.date)));
  const borgs = [];
  const body = dates.map((d) => {
    const meta = getDailyMeta(d);
    const overall = meta?.borgMode === 'overall' && meta?.overallBorg != null ? meta.overallBorg : null;
    if (overall != null) borgs.push(overall);
    const daySessions = list.filter((s) => s.date === d);
    const rows = daySessions.map((s) => {
      if (s.borg != null) borgs.push(s.borg);
      const tag = trainingTypeShort(s.type, s.trainingTypeCustom) || 'musculação';
      const hr = Cardio.hrSummary(s);
      return `<tr>
        <td>${esc(s.exerciseName)}<div style="color:#777;font-size:10.5px;">${esc(tag)}</div></td>
        <td>${histSessionDetail(s)}${hr ? `<div style="color:#777;font-size:10.5px;">${esc(hr)}</div>` : ''}</td>
        <td style="text-align:center;">${s.borg != null ? `${s.borg}<div style="color:#777;font-size:10px;">${esc(BORG_LABELS[s.borg])}</div>` : '—'}</td>
        <td>${esc(s.notes || '')}</td>
      </tr>`;
    }).join('');
    const dayNote = meta?.note ? `<tr><td colspan="4" style="background:#FBF7EC;"><strong>Observação do treino:</strong> ${esc(meta.note).replace(/\n/g, '<br>')}</td></tr>` : '';
    return `<tr class="mp-hist-day"><td colspan="4" style="background:#EEF1F5;font-weight:700;">${Utils.formatDateBR(d)} · ${daySessions.length} exercício(s)${overall != null ? ` · Borg geral do treino: ${overall} (${esc(BORG_LABELS[overall])})` : ''}</td></tr>${rows}${dayNote}`;
  }).join('');
  const borgAvg = borgs.length ? (borgs.reduce((a, b) => a + b, 0) / borgs.length).toFixed(1).replace('.', ',') : '—';
  const now = new Date();
  const stamp = `${Utils.formatDateBR(Utils.todayISO())} às ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return `
    ${Profile.docHeaderHtml('Histórico de Treinos', `Aluno(a): <strong>${esc(student?.name || '')}</strong> &nbsp;·&nbsp; Período: ${Utils.formatDateBR(from)} a ${Utils.formatDateBR(to)}`)}
    <div style="display:flex;gap:24px;flex-wrap:wrap;font-size:12.5px;margin-bottom:6px;">
      <div><strong>${dates.length}</strong> dia(s) de treino</div>
      <div><strong>${list.length}</strong> exercício(s) registrados</div>
      <div>Borg médio: <strong>${borgAvg}</strong> (escala CR-10, 0 a 10)</div>
    </div>
    ${list.length ? `
    <table class="mp-print-table" style="font-size:11.5px;">
      <thead><tr><th style="width:30%;">Exercício</th><th style="width:30%;">Séries × reps · carga / detalhes</th><th style="width:12%;">Borg</th><th>Observações</th></tr></thead>
      <tbody>${body}</tbody>
    </table>` : '<p>Nenhum treino registrado neste período.</p>'}
    <p style="font-size:10.5px;color:#666;margin-top:12px;">Escala de Borg CR-10: 0 repouso · 1 muito, muito leve · 2 fácil · 3 moderado · 4 um pouco difícil · 5 difícil · 6 difícil+ · 7 muito difícil · 8 muito difícil+ · 9 muito, muito difícil · 10 esforço máximo. Registros feitos pelo profissional durante as aulas, no app Método Pleno. Documento gerado em ${stamp}.</p>
    <div style="display:flex;gap:40px;margin-top:46px;font-size:12px;">
      <div style="flex:1;border-top:1px solid #555;padding-top:4px;text-align:center;">${esc(Profile.signatureLine ? Profile.signatureLine() : 'Profissional')}</div>
      <div style="flex:1;border-top:1px solid #555;padding-top:4px;text-align:center;">${esc(student?.name || 'Aluno(a)')}</div>
    </div>`;
}

function execBindEvents(container) {
  container.querySelector('#mp-hist-from')?.addEventListener('change', (e) => { AppState.histFrom = e.target.value || null; });
  container.querySelector('#mp-hist-to')?.addEventListener('change', (e) => { AppState.histTo = e.target.value || null; });
  container.querySelector('#mp-hist-print')?.addEventListener('click', () => {
    const { from, to } = histRange();
    if (from > to) { Utils.toast('A data inicial deve ser anterior à final.', 'error'); return; }
    const area = container.querySelector('#mp-print-area');
    area.innerHTML = histPrintHtml(from, to);
    window.print();
  });
  CheckinView.bindEvents(container, AppState.execDate);
  container.querySelector('#mp-noshow-set')?.addEventListener('click', async () => {
    const meta = ensureDailyMeta(AppState.execDate);
    meta.noShow = true;
    render();
    await AppShell.guardedPut(DB.STORES.dailySessionMeta, meta);
    Utils.toast('Falta sem aviso registrada: conta como aula dada ✓', 'success');
  });
  container.querySelector('#mp-noshow-undo')?.addEventListener('click', async () => {
    const meta = ensureDailyMeta(AppState.execDate);
    meta.noShow = false;
    render();
    await AppShell.guardedPut(DB.STORES.dailySessionMeta, meta);
  });
  const execDateInput = container.querySelector('#mp-exec-date');
  if (execDateInput) execDateInput.addEventListener('change', () => { AppState.execDate = execDateInput.value; render(); });

  container.querySelectorAll('[data-borg-mode-btn]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const meta = ensureDailyMeta(AppState.execDate);
      meta.borgMode = btn.dataset.borgModeBtn;
      render();
      await AppShell.guardedPut(DB.STORES.dailySessionMeta, meta);
    });
  });

  const noteArea = container.querySelector('#mp-day-note');
  if (noteArea) {
    noteArea.addEventListener('input', () => { AppState.execNoteDraft = { date: AppState.execDate, text: noteArea.value }; });
    container.querySelectorAll('[data-note-chip]').forEach((chip) => chip.addEventListener('click', () => {
      const t = chip.dataset.noteChip;
      if (!noteArea.value.includes(t)) noteArea.value = (noteArea.value.trim() ? noteArea.value.trim() + '\n' : '') + t + ': ';
      AppState.execNoteDraft = { date: AppState.execDate, text: noteArea.value };
      noteArea.focus();
    }));
    container.querySelector('#mp-day-note-save')?.addEventListener('click', async () => {
      const meta = ensureDailyMeta(AppState.execDate);
      meta.note = noteArea.value.trim();
      AppState.execNoteDraft = null;
      render();
      Utils.toast(meta.note ? 'Observação do treino salva ✓' : 'Observação removida', 'success');
      await AppShell.guardedPut(DB.STORES.dailySessionMeta, meta);
    });
  }

  const overallSlider = container.querySelector('#mp-overall-borg-slider');
  if (overallSlider) {
    overallSlider.addEventListener('input', () => {
      const v = parseInt(overallSlider.value, 10);
      container.querySelector('#mp-overall-borg-num').textContent = v;
      container.querySelector('#mp-overall-borg-lbl').textContent = BORG_LABELS[v];
    });
  }
  const overallSaveBtn = container.querySelector('#mp-overall-borg-save');
  if (overallSaveBtn) {
    overallSaveBtn.addEventListener('click', async () => {
      const meta = ensureDailyMeta(AppState.execDate);
      meta.overallBorg = parseInt(overallSlider.value, 10);
      render();
      Utils.toast('Borg do treino salvo ✓', 'success');
      await AppShell.guardedPut(DB.STORES.dailySessionMeta, meta);
    });
  }

  container.querySelectorAll('[data-borg-live]').forEach((slider) => {
    slider.addEventListener('input', () => {
      container.querySelector('#mp-real-borg-num-' + slider.dataset.borgLive).textContent = slider.value;
    });
  });

  container.querySelectorAll('.mp-timer').forEach((timerEl) => {
    const itemId = timerEl.dataset.itemId;
    const plan = getPlanByDate(AppState.execDate);
    const item = plan?.items.find((it) => it.id === itemId);
    RestTimer.rehydrate(itemId, defaultRestSeconds(item || {}));
  });
  container.querySelectorAll('[data-timer-start]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const itemId = btn.dataset.timerStart;
      const plan = getPlanByDate(AppState.execDate);
      const item = plan?.items.find((it) => it.id === itemId);
      RestTimer.toggle(itemId, defaultRestSeconds(item || {}));
    });
  });
  container.querySelectorAll('[data-timer-reset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const itemId = btn.dataset.timerReset;
      const plan = getPlanByDate(AppState.execDate);
      const item = plan?.items.find((it) => it.id === itemId);
      RestTimer.reset(itemId, defaultRestSeconds(item || {}));
    });
  });

  container.querySelectorAll('[data-concluir-item]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const itemId = btn.dataset.concluirItem;
      const plan = getPlanByDate(AppState.execDate);
      const item = plan ? plan.items.find((it) => it.id === itemId) : null;
      if (!item) return;
      const borgInputEl = container.querySelector('#mp-real-borg-' + itemId);
      const realBorg = borgInputEl ? parseInt(borgInputEl.value, 10) : null;
      const realObs = container.querySelector('#mp-real-obs-' + itemId)?.value.trim() || '';

      let session;
      const rx = 'mp-rx-' + itemId;
      if (item.type === 'aerobico') {
        const a = readAerobicFieldValues(container, rx);
        session = {
          id: dbUuid(),
          ts: Date.now(),
          studentId: AppState.currentId,
          date: AppState.execDate,
          type: 'aerobico',
          exerciseName: item.exerciseName,
          aerobicType: item.aerobicType,
          aerobicTypeCustom: item.aerobicTypeCustom,
          durationMinutes: a.durationMinutes,
          distanceKm: a.distanceKm,
          t1Seconds: a.t1Seconds,
          t2Seconds: a.t2Seconds,
          rounds: a.rounds,
          speed: a.speed,
          incline: a.incline,
          load: a.load,
          hrZone: item.hrZone || null,
          ...Cardio.hrBlockRead(container, rx),
          borg: realBorg,
          notes: realObs,
          planItemId: item.id,
        };
      } else if (!isStrengthType(item.type)) {
        const g = readGenericFieldValues(container, rx, item.type);
        session = {
          id: dbUuid(),
          ts: Date.now(),
          studentId: AppState.currentId,
          date: AppState.execDate,
          type: item.type,
          trainingTypeCustom: item.trainingTypeCustom || '',
          exerciseName: item.exerciseName,
          durationMinutes: g.durationMinutes,
          series: g.series,
          reps: g.reps,
          load: g.load,
          unit: g.load || ['peso_corporal', 'elastico', 'outros'].includes(g.unit) ? (g.unit || 'kg') : '',
          unitDetail: g.load || ['peso_corporal', 'elastico', 'outros'].includes(g.unit) ? (g.unitDetail || '') : '',
          restSeconds: item.restSeconds || 0,
          ...Cardio.hrBlockRead(container, rx),
          borg: realBorg,
          notes: realObs,
          planItemId: item.id,
        };
      } else {
        const realSeries = parseInt(container.querySelector('#mp-real-series-' + itemId).value, 10) || 0;
        const realReps = parseInt(container.querySelector('#mp-real-reps-' + itemId).value, 10) || 0;
        const realCarga = parseFloat(container.querySelector('#mp-real-carga-' + itemId).value) || 0;
        session = {
          id: dbUuid(),
          ts: Date.now(),
          studentId: AppState.currentId,
          date: AppState.execDate,
          type: 'forca',
          exerciseName: item.exerciseName,
          series: realSeries,
          reps: realReps,
          load: realCarga,
          ...readUnitFieldValues(container, 'mp-real-u-' + itemId),
          borg: realBorg,
          notes: realObs,
          planItemId: item.id,
        };
      }

      item.completed = true;
      item.sessionId = session.id;
      RestTimer.discard(itemId);
      AppState.data.sessions.push(session);
      render();
      Utils.toast(item.exerciseName + ' concluído ✓', 'success');
      const ok1 = await AppShell.guardedPut(DB.STORES.sessions, session);
      const ok2 = await AppShell.guardedPut(DB.STORES.lessonPlans, plan);
      if (!ok1 || !ok2) render();
      // Reposições (v1.19.7): no 1º exercício concluído do dia, confere se é reposição.
      if (window.MakeupLink && AppState.data.sessions.filter((x) => x.date === session.date).length === 1) {
        try { await MakeupLink.onSession(session.date); } catch (e) { /* não interrompe o registro */ }
      }
    });
  });

  bindExerciseItemFormEvents(container, 'mp-f');
  Cardio.cardBind(container, currentStudent(), 'cd-exec');
  const planToday = getPlanByDate(AppState.execDate);
  (planToday ? planToday.items : []).filter((it) => !it.completed && it.type === 'aerobico').forEach((it) => Cardio.hrBlockBind(container, 'mp-rx-' + it.id));
  // Unidade da carga no registro (v1.19.6): mostra cor do elástico / descrição quando preciso.
  (planToday ? planToday.items : []).filter((it) => !it.completed).forEach((it) => {
    bindUnitFieldEvents(container, 'mp-real-u-' + it.id);
    bindUnitFieldEvents(container, 'mp-rx-' + it.id + '-g');
  });

  const form = container.querySelector('#mp-session-form');
  if (form) {
    form.addEventListener('submit', (e) => e.preventDefault());
    const sessionBtn = container.querySelector('#mp-session-submit');
    if (sessionBtn) sessionBtn.addEventListener('click', async () => {
      const result = readExerciseItemForm(container, 'mp-f');
      if (result.error) { Utils.toast(result.error, 'error'); return; }
      const date = container.querySelector('#mp-f-data').value || AppState.execDate;
      const notes = container.querySelector('#mp-f-obs').value.trim();
      // O exercício avulso entra como item PENDENTE do plano daquela data (igual aos
      // exercícios planejados): só vira registro no histórico ao clicar em "Concluir exercício".
      const plan = ensurePlan(date);
      const newItem = { id: dbUuid(), ...result, notes, origin: 'avulso', completed: false, sessionId: null };
      plan.items.push(newItem);
      AppState.execDate = date;
      render();
      Utils.toast('Exercício adicionado como pendente ✓', 'success');
      const card = document.getElementById('mp-check-' + newItem.id);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const ok = await AppShell.guardedPut(DB.STORES.lessonPlans, plan);
      if (!ok) render();
    });
  }

  container.querySelectorAll('[data-del-session]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await Utils.confirmDialog('Excluir este registro de sessão?');
      if (!ok) return;
      AppState.data.sessions = AppState.data.sessions.filter((s) => s.id !== btn.dataset.delSession);
      render();
      await DB.delete(DB.STORES.sessions, btn.dataset.delSession);
    });
  });
}

window.ExecutionView = { renderHtml: execRenderHtml, bindEvents: execBindEvents, BORG_LABELS, borgPillClass };

// Carimbo de versão (verificação de integridade do app — ver app.js)
(window.MP_BUILD = window.MP_BUILD || {})['execution.js'] = 'v1.26.1';
