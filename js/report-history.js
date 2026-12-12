// Histórico de relatórios gerados (v1.25.1)
//
// Cada vez que o profissional imprime/salva em PDF, compartilha ou copia um relatório (evolução
// ou avaliação), o app guarda uma CÓPIA fiel do documento na pasta do aluno (Cadastro do Aluno),
// com data, tipo e período. Assim dá para ver/imprimir depois exatamente o que foi enviado,
// mesmo que os dados do aluno tenham mudado desde então.
// • Fica em uma store própria (reportHistory) e entra no Backup (JSON). Não entra na cópia
//   automática de recuperação (para não pesar), como os anexos.
// • Repetir o mesmo relatório (mesmo conteúdo) não cria cópia nova: só registra o novo uso.
// • Tudo local: nada é enviado a servidores.

const RH_KINDS = { evolucao: 'Relatório de evolução', avaliacao: 'Relatório de avaliação' };
const RH_MAX_CHARS = 5000000; // acima disso, as fotos (data URLs) saem da cópia
const rhEsc = (s) => Utils.escapeHtml(s == null ? '' : String(s));

function rhHash(str) {
  let h1 = 5381; let h2 = 52711;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = ((h1 * 33) ^ c) >>> 0;
    h2 = ((h2 * 31) + c) >>> 0;
  }
  return h1.toString(36) + h2.toString(36) + str.length.toString(36);
}

function rhFmtSize(chars) {
  const bytes = chars || 0;
  return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function rhList(studentId) {
  const list = await DB.getAllByIndex(DB.STORES.reportHistory, 'byStudent', studentId);
  return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

// info: { kind, title, periodLabel, html, whats, via }
// Devolve { record, created } (created = false quando o mesmo documento já estava guardado).
async function rhSave(student, info) {
  if (!student || !info || !info.html) return null;
  let html = String(info.html);
  let photosOmitted = false;
  if (html.length > RH_MAX_CHARS) {
    html = html.replace(/<img\b[^>]*src="data:image[^"]*"[^>]*>/gi, '<div style="padding:8px;border:1px dashed #bbb;color:#777;font-size:12px;">[foto não guardada na cópia]</div>');
    photosOmitted = true;
  }
  const whats = info.whats ? String(info.whats) : '';
  const hash = rhHash(html + '|' + whats);
  const now = new Date().toISOString();
  const existing = (await rhList(student.id)).find((r) => r.kind === info.kind && r.hash === hash);
  if (existing) {
    const via = Array.from(new Set([...(existing.via || []), info.via].filter(Boolean)));
    const record = { ...existing, via, lastUsedAt: now };
    await AppShell.guardedPut(DB.STORES.reportHistory, record);
    return { record, created: false };
  }
  const record = {
    id: dbUuid(), studentId: student.id, studentName: student.name || '', kind: info.kind,
    title: info.title || RH_KINDS[info.kind] || 'Relatório', periodLabel: info.periodLabel || '',
    via: info.via ? [info.via] : [], hash, html, whats, photosOmitted, size: html.length + whats.length,
    createdAt: now, lastUsedAt: now,
  };
  const ok = await AppShell.guardedPut(DB.STORES.reportHistory, record);
  return ok ? { record, created: true } : null;
}

async function rhRemove(id) { await DB.delete(DB.STORES.reportHistory, id); }

// Atalho usado pelos relatórios: guarda e avisa o profissional (sem travar a impressão/envio).
async function rhSaveAndToast(student, info) {
  try {
    const r = await rhSave(student, info);
    if (r && r.created) Utils.toast('Cópia deste relatório guardada na pasta do aluno ✓', 'success');
  } catch (e) { /* o histórico é um extra: nunca impede imprimir ou compartilhar */ }
}

// ---------- Impressão de uma cópia guardada ----------
function rhPrint(html) {
  let area = document.getElementById('mp-print-area');
  let created = false;
  if (!area) {
    area = document.createElement('div');
    area.id = 'mp-print-area';
    area.className = 'mp-print-only';
    document.body.appendChild(area);
    created = true;
  }
  const previous = area.innerHTML;
  area.innerHTML = html;
  const restore = () => { if (created) area.remove(); else area.innerHTML = previous; window.removeEventListener('afterprint', restore); };
  window.addEventListener('afterprint', restore);
  window.print();
}

function rhFmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return Utils.formatDateBR(iso.slice(0, 10));
  return `${Utils.formatDateBR(iso.slice(0, 10))} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function rhOpenViewer(student, rec) {
  const overlay = Utils.el(`
    <div class="mp-sign-overlay">
      <div class="mp-sign-sheet">
        <div class="mp-sign-head">
          <div>
            <div class="mp-sign-eyebrow">${rhEsc(RH_KINDS[rec.kind] || 'Relatório')}</div>
            <h3>${rhEsc(rec.periodLabel || rec.title)}</h3>
            <div class="mp-sign-student">${rhEsc(student.name)} · gerado em ${rhFmtDateTime(rec.createdAt)}${(rec.via || []).length ? ' · ' + rhEsc(rec.via.join(', ')) : ''}</div>
          </div>
          <button type="button" class="mp-btn mp-btn-ghost mp-btn-sm" data-rh="close">Fechar</button>
        </div>
        <div class="mp-sub" style="margin:6px 0;">Esta é a cópia do relatório como ele estava no momento em que foi gerado. Mudanças feitas depois nos dados do aluno não alteram esta cópia.${rec.photosOmitted ? ' As fotos não foram guardadas nesta cópia (documento muito grande).' : ''}</div>
        <div style="border:1px solid var(--borda);border-radius:10px;padding:16px;background:#fff;overflow-x:auto;margin:8px 0;">${rec.html}</div>
        ${rec.whats ? `<details style="margin:8px 0;"><summary style="cursor:pointer;font-weight:700;font-size:13px;">Resumo em texto (WhatsApp)</summary><pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;margin:8px 0;">${rhEsc(rec.whats)}</pre></details>` : ''}
        <div class="mp-sign-actions" style="flex-wrap:wrap;">
          <button type="button" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;" data-rh="print">🖨 Imprimir / Salvar em PDF</button>
          ${rec.whats ? '<button type="button" class="mp-btn mp-btn-ghost" data-rh="share">💬 Compartilhar resumo</button>' : ''}
        </div>
      </div>
    </div>`);
  const close = () => { overlay.remove(); document.body.style.overflow = ''; };
  overlay.addEventListener('click', async (e) => {
    const a = e.target.dataset?.rh;
    if (a === 'close' || e.target === overlay) close();
    else if (a === 'print') rhPrint(rec.html);
    else if (a === 'share') {
      if (navigator.share) { try { await navigator.share({ title: rec.title, text: rec.whats }); } catch (err) { /* cancelado */ } }
      else window.open('https://wa.me/?text=' + encodeURIComponent(rec.whats), '_blank');
    }
  });
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';
}

// ---------- Cartão na pasta do aluno ----------
function rhCardHtml() {
  return `
  <div class="mp-card" style="margin-top:20px;" id="mp-rephist-card">
    <h3>🗂 Relatórios gerados</h3>
    <div class="mp-sub" style="margin-top:10px;">Cópia de cada relatório que você imprimiu, salvou em PDF, compartilhou ou copiou (evolução e avaliação). Permite ver depois exatamente o que foi enviado ao aluno. Entra no Backup (JSON).</div>
    <div id="mp-rephist-list" class="mp-sub" style="margin-top:10px;">Carregando…</div>
  </div>`;
}

async function rhRefresh(container, student) {
  const box = container.querySelector('#mp-rephist-list');
  if (!box) return;
  let list = [];
  try { list = await rhList(student.id); } catch (e) { box.textContent = 'Não foi possível carregar o histórico.'; return; }
  if (!list.length) {
    box.innerHTML = 'Nenhum relatório guardado ainda. Eles passam a aparecer aqui quando você imprimir, compartilhar ou copiar um relatório deste aluno.';
    return;
  }
  const total = list.reduce((n, r) => n + (r.size || 0), 0);
  box.innerHTML = `
    ${list.map((r) => `
      <div class="mp-doc-hist-row" style="gap:8px;flex-wrap:wrap;">
        <span style="flex:1 1 240px;">${r.kind === 'avaliacao' ? '📋' : '📈'} <strong>${rhEsc(RH_KINDS[r.kind] || r.title)}</strong> · ${rhEsc(r.periodLabel || '')}<br><span class="mp-sub" style="font-size:11.5px;">Gerado em ${rhFmtDateTime(r.createdAt)}${(r.via || []).length ? ' · ' + rhEsc(r.via.join(', ')) : ''} · ${rhFmtSize(r.size)}</span></span>
        <span style="display:flex;gap:10px;">
          <button type="button" class="mp-link-btn" data-rh-view="${r.id}">Ver</button>
          <button type="button" class="mp-link-btn" data-rh-del="${r.id}" style="color:#A24E33;">Excluir</button>
        </span>
      </div>`).join('')}
    <div class="mp-sub" style="margin-top:8px;font-size:11.5px;">${list.length} ${list.length === 1 ? 'relatório' : 'relatórios'} · espaço usado: ${rhFmtSize(total)}</div>`;
  box.querySelectorAll('[data-rh-view]').forEach((b) => b.addEventListener('click', () => {
    const rec = list.find((r) => r.id === b.dataset.rhView);
    if (rec) rhOpenViewer(student, rec);
  }));
  box.querySelectorAll('[data-rh-del]').forEach((b) => b.addEventListener('click', async () => {
    const rec = list.find((r) => r.id === b.dataset.rhDel);
    if (!rec) return;
    const ok = await Utils.confirmDialog(`Excluir a cópia do ${(RH_KINDS[rec.kind] || 'relatório').toLowerCase()} (${rec.periodLabel || rhFmtDateTime(rec.createdAt)})? Esta ação não pode ser desfeita.`);
    if (!ok) return;
    await rhRemove(rec.id);
    Utils.toast('Cópia excluída.', 'info');
    rhRefresh(container, student);
  }));
}

function rhBind(container, student) { rhRefresh(container, student); }

window.ReportHistory = {
  KINDS: RH_KINDS, save: rhSave, saveAndToast: rhSaveAndToast, list: rhList, remove: rhRemove,
  cardHtml: rhCardHtml, bind: rhBind, print: rhPrint,
};

// Carimbo de versão (verificação de integridade do app — ver app.js)
(window.MP_BUILD = window.MP_BUILD || {})['report-history.js'] = 'v1.25.1';
