// Documentos anexados do aluno (v1.25.0)
//
// O aluno assina fora do app (caneta + digitalização/foto, ou assinatura digital do gov.br) e
// devolve o arquivo; o profissional anexa aqui, na pasta do aluno (Cadastro do Aluno).
// • PDFs são guardados exatamente como vieram (não alterados: a assinatura do gov.br continua válida).
// • Fotos são reduzidas (máx. 1800 px, JPEG) para o app e o backup não ficarem pesados.
// • Os metadados ficam no registro do aluno (student.docFiles); o conteúdo, em uma store própria
//   (studentFiles), para a lista abrir rápido. As duas entram no Backup (JSON).
// • Tudo local: nada é enviado a servidores. O app NÃO valida assinaturas digitais; para conferir
//   um PDF assinado no gov.br, use o verificador oficial.

const ATT_TYPES = [
  { key: 'orientacoes', label: 'Orientações e Regras' },
  { key: 'parq', label: 'PAR-Q (triagem)' },
  { key: 'anamnese', label: 'Anamnese' },
  { key: 'imagem', label: 'Termo de uso de imagem' },
  { key: 'outros', label: 'Outros documentos' },
];
// Tipos que aparecem na janela "Anexar" (v1.25.3): o termo de uso de imagem deixou de ser um tipo,
// porque já está nas Orientações (concordo / não concordo). Anexos antigos desse tipo continuam
// guardados e aparecem em "Outros documentos".
const ATT_ADD_TYPES = ['orientacoes', 'parq', 'anamnese', 'outros'];
const ATT_METHODS = {
  govbr: 'Assinatura digital (gov.br)',
  papel: 'Assinado em papel e digitalizado',
  foto: 'Assinado em papel e fotografado',
  outro: 'Outro',
};
const ATT_MAX_BYTES = 8 * 1024 * 1024; // por arquivo (PDF); fotos são reduzidas antes
const ATT_IMG_MAX_SIDE = 1800;

const attEsc = (s) => Utils.escapeHtml(s == null ? '' : String(s));
const attTypeLabel = (k) => (ATT_TYPES.find((t) => t.key === k) || { label: k }).label;

function attFmtSize(bytes) {
  if (bytes == null) return '';
  return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function attFilesOf(student, type) {
  return (student?.docFiles || []).filter((f) => !type || f.type === type)
    .sort((a, b) => (b.signedAt || '').localeCompare(a.signedAt || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
}

// Último documento anexado do tipo (ou null).
function attLast(student, type) { return attFilesOf(student, type)[0] || null; }

function attTotalBytes(student) { return (student?.docFiles || []).reduce((n, f) => n + (f.size || 0), 0); }

// ---------- Leitura / preparo do arquivo ----------
function attReadDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error || new Error('Não foi possível ler o arquivo.'));
    r.readAsDataURL(file);
  });
}

function attLoadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível abrir a imagem. Use JPG ou PNG (fotos HEIC devem ser convertidas) ou um PDF.'));
    img.src = src;
  });
}

function attDataUrlBytes(dataUrl) {
  const i = dataUrl.indexOf(',');
  const b64 = dataUrl.slice(i + 1);
  return Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
}

function attDataUrlToBlob(dataUrl) {
  const i = dataUrl.indexOf(',');
  const mime = (dataUrl.slice(5, i).split(';')[0]) || 'application/octet-stream';
  const bin = atob(dataUrl.slice(i + 1));
  const arr = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
  return new Blob([arr], { type: mime });
}

// Devolve { dataUrl, mime, size, name }. Lança Error com mensagem amigável.
async function attPrepare(file) {
  if (!file) throw new Error('Escolha um arquivo.');
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
  const isImg = /^image\/(jpeg|png|webp)$/i.test(file.type || '') || /\.(jpe?g|png|webp)$/i.test(file.name || '');
  if (!isPdf && !isImg) throw new Error('Formato não aceito. Use PDF, JPG ou PNG.');
  if (isPdf) {
    if (file.size > ATT_MAX_BYTES) throw new Error(`O PDF tem ${attFmtSize(file.size)}; o limite é ${attFmtSize(ATT_MAX_BYTES)}. Reduza o arquivo (ex.: digitalizar em resolução menor) e tente de novo.`);
    const raw = await attReadDataUrl(file);
    const dataUrl = raw.startsWith('data:application/pdf') ? raw : 'data:application/pdf' + raw.slice(raw.indexOf(';'));
    return { dataUrl, mime: 'application/pdf', size: file.size, name: file.name || 'documento.pdf' };
  }
  const img = await attLoadImage(await attReadDataUrl(file));
  const scale = Math.min(1, ATT_IMG_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  const base = (file.name || 'foto').replace(/\.[^.]+$/, '');
  return { dataUrl, mime: 'image/jpeg', size: attDataUrlBytes(dataUrl), name: `${base}.jpg` };
}

// ---------- Persistência ----------
async function attAdd(student, { type, file, signedAt, method, note }) {
  const prepared = await attPrepare(file);
  const id = dbUuid();
  await DB.put(DB.STORES.studentFiles, { id, studentId: student.id, dataUrl: prepared.dataUrl });
  const meta = {
    id, type, name: prepared.name, mime: prepared.mime, size: prepared.size,
    signedAt: signedAt || Utils.todayISO(), method: method || 'outro', note: (note || '').trim(),
    createdAt: new Date().toISOString(),
  };
  try {
    await updateCurrentStudent({ docFiles: [...(student.docFiles || []), meta] });
  } catch (e) {
    await DB.delete(DB.STORES.studentFiles, id).catch(() => {});
    throw e;
  }
  if (typeof invalidateAdminData === 'function') invalidateAdminData();
  return meta;
}

async function attRemove(student, id) {
  await updateCurrentStudent({ docFiles: (student.docFiles || []).filter((f) => f.id !== id) });
  await DB.delete(DB.STORES.studentFiles, id).catch(() => {});
  if (typeof invalidateAdminData === 'function') invalidateAdminData();
}

async function attGetBlob(meta) {
  const rec = await DB.get(DB.STORES.studentFiles, meta.id);
  if (!rec || !rec.dataUrl) return null;
  return attDataUrlToBlob(rec.dataUrl);
}

function attFileName(student, meta) {
  const slug = (student.name || 'aluno').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
  const ext = meta.mime === 'application/pdf' ? 'pdf' : 'jpg';
  return `${meta.type}-assinado-${slug}-${meta.signedAt}.${ext}`;
}

// ---------- Ações sobre um anexo ----------
function attDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function attShare(blob, filename, student) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename, text: `Documento de ${student.name}` }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  attDownload(blob, filename);
  Utils.toast('Arquivo baixado ✓', 'success');
}

function attPrint(blob) {
  const url = URL.createObjectURL(blob);
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  const cleanup = () => setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60000);
  if (blob.type.startsWith('image/')) {
    frame.srcdoc = `<html><body style="margin:0"><img src="${url}" style="width:100%" onload="setTimeout(function(){window.focus();window.print();},200)"></body></html>`;
  } else {
    frame.src = url;
    frame.onload = () => { try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e) { window.open(url, '_blank'); } };
  }
  document.body.appendChild(frame);
  cleanup();
}

async function attOpenViewer(student, meta) {
  const blob = await attGetBlob(meta);
  if (!blob) { Utils.toast('O conteúdo deste arquivo não está neste aparelho. Restaure o backup completo (JSON) para recuperá-lo.', 'error'); return; }
  const url = URL.createObjectURL(blob);
  const isImg = blob.type.startsWith('image/');
  const overlay = Utils.el(`
    <div class="mp-sign-overlay">
      <div class="mp-sign-sheet">
        <div class="mp-sign-head">
          <div>
            <div class="mp-sign-eyebrow">${attEsc(attTypeLabel(meta.type))}</div>
            <h3>${attEsc(meta.name)}</h3>
            <div class="mp-sign-student">${attEsc(student.name)} · assinado em ${Utils.formatDateBR(meta.signedAt)} · ${attEsc(ATT_METHODS[meta.method] || '')}</div>
          </div>
          <button type="button" class="mp-btn mp-btn-ghost mp-btn-sm" data-att="close">Fechar</button>
        </div>
        ${isImg ? `<div style="text-align:center;padding:8px;"><img src="${url}" alt="" style="max-width:100%;max-height:60vh;border:1px solid var(--borda);border-radius:8px;"></div>`
          : `<div class="mp-sub" style="margin:10px 0;">Documento em PDF (${attFmtSize(meta.size)}). Toque em <strong>Abrir</strong> para ler no visualizador do aparelho.</div>`}
        ${meta.note ? `<div class="mp-sub" style="margin:6px 0;">Observação: ${attEsc(meta.note)}</div>` : ''}
        <div class="mp-sign-actions" style="flex-wrap:wrap;">
          <button type="button" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;" data-att="open">🔍 Abrir</button>
          <button type="button" class="mp-btn mp-btn-ghost" data-att="print">🖨 Imprimir</button>
          <button type="button" class="mp-btn mp-btn-ghost" data-att="share">📤 Compartilhar</button>
          <button type="button" class="mp-btn mp-btn-ghost" data-att="download">⬇ Baixar</button>
        </div>
      </div>
    </div>`);
  const close = () => { overlay.remove(); document.body.style.overflow = ''; setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const name = attFileName(student, meta);
  overlay.addEventListener('click', (e) => {
    const a = e.target.dataset?.att;
    if (a === 'close' || e.target === overlay) close();
    else if (a === 'open') window.open(url, '_blank');
    else if (a === 'print') attPrint(blob);
    else if (a === 'share') attShare(blob, name, student);
    else if (a === 'download') { attDownload(blob, name); Utils.toast('Arquivo baixado ✓', 'success'); }
  });
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';
}

// ---------- Diálogo "Anexar documento" ----------
function attOpenAddDialog(student, presetType, onDone) {
  const overlay = Utils.el(`
    <div class="modal-overlay">
      <div class="modal" style="max-width:480px;width:94%;text-align:left;">
        <h3 style="margin:0 0 10px;font-size:17px;">📎 Anexar documento assinado</h3>
        <div class="mp-field" style="margin-bottom:12px;"><label>Tipo de documento</label>
          <select id="att-type">${ATT_TYPES.filter((t) => ATT_ADD_TYPES.includes(t.key)).map((t) => `<option value="${t.key}" ${t.key === presetType ? 'selected' : ''}>${attEsc(t.label)}</option>`).join('')}</select></div>
        <div class="mp-field" style="margin-bottom:12px;"><label>Arquivo (PDF, JPG ou PNG)</label><input type="file" id="att-file" accept="application/pdf,image/jpeg,image/png,image/webp,.pdf"></div>
        <div class="mp-form-row mp-row2">
          <div class="mp-field" style="margin-bottom:12px;"><label>Data da assinatura</label><input type="date" id="att-date" value="${Utils.todayISO()}" max="${Utils.todayISO()}"></div>
          <div class="mp-field" style="margin-bottom:12px;"><label>Como foi assinado</label>
            <select id="att-method">${Object.entries(ATT_METHODS).map(([k, v]) => `<option value="${k}">${attEsc(v)}</option>`).join('')}</select></div>
        </div>
        <div class="mp-field" style="margin-bottom:12px;"><label>Observação (opcional)</label><input type="text" id="att-note" maxlength="140" placeholder="Ex.: assinado pela filha, responsável"></div>
        <div class="mp-sub" style="margin:0 0 10px;font-size:12px;">O arquivo fica só neste aparelho e entra no backup. PDFs são guardados sem alteração.</div>
        <div id="att-msg" class="mp-sub" style="color:#A24E33;margin:0 0 8px;"></div>
        <div class="modal__actions">
          <button class="mp-btn mp-btn-ghost" data-att="cancel" type="button">Cancelar</button>
          <button class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;" data-att="save" type="button">Anexar</button>
        </div>
      </div>
    </div>`);
  const msg = overlay.querySelector('#att-msg');
  overlay.addEventListener('click', async (e) => {
    const a = e.target.dataset?.att;
    if (a === 'cancel' || e.target === overlay) { overlay.remove(); return; }
    if (a !== 'save') return;
    const btn = e.target;
    const file = overlay.querySelector('#att-file').files[0];
    const date = overlay.querySelector('#att-date').value;
    if (!file) { msg.textContent = 'Escolha o arquivo.'; return; }
    if (!date) { msg.textContent = 'Informe a data da assinatura.'; return; }
    btn.disabled = true; msg.textContent = 'Anexando…';
    try {
      const meta = await attAdd(student, { type: overlay.querySelector('#att-type').value, file, signedAt: date, method: overlay.querySelector('#att-method').value, note: overlay.querySelector('#att-note').value });
      overlay.remove();
      Utils.toast(`Documento anexado ✓ (${attTypeLabel(meta.type)})`, 'success');
      if (onDone) onDone(); else render();
    } catch (err) {
      btn.disabled = false; msg.textContent = err.message || 'Não foi possível anexar.';
    }
  });
  document.body.appendChild(overlay);
}

// ---------- Cartão no Cadastro do Aluno ----------
// Linhas dos arquivos anexados (Ver / Excluir). Usada também nas linhas de Orientações, PAR-Q e
// Anamnese em "Documentos do aluno" (documents.js).
function attFileRowsHtml(files, showType) {
  return files.map((f) => `
        <div class="mp-doc-hist-row" style="gap:8px;flex-wrap:wrap;">
          <span style="flex:1 1 220px;">${f.mime === 'application/pdf' ? '📄' : '🖼'} ${attEsc(f.name)} · ${attFmtSize(f.size)}<br><span class="mp-sub" style="font-size:11.5px;">${showType ? attEsc(attTypeLabel(f.type)) + ' · ' : ''}Assinado em ${Utils.formatDateBR(f.signedAt)} · ${attEsc(ATT_METHODS[f.method] || '')}${f.note ? ' · ' + attEsc(f.note) : ''}</span></span>
          <span style="display:flex;gap:10px;">
            <button type="button" class="mp-link-btn" data-att-view="${f.id}">Ver</button>
            <button type="button" class="mp-link-btn" data-att-del="${f.id}" style="color:#A24E33;">Excluir</button>
          </span>
        </div>`).join('');
}
function attListHtml(student, type) {
  const files = attFilesOf(student, type);
  return files.length ? `<div class="mp-doc-attached" style="margin:-4px 0 10px;">${attFileRowsHtml(files, false)}</div>` : '';
}

function attCardHtml(student) {
  const total = attTotalBytes(student);
  // "Outros documentos" + anexos antigos de tipos que não têm mais linha própria (ex.: termo de imagem)
  const files = (student?.docFiles || []).filter((f) => !['orientacoes', 'parq', 'anamnese'].includes(f.type))
    .sort((a, b) => String(b.signedAt || '').localeCompare(String(a.signedAt || '')));
  const pill = files.length
    ? `<span class="mp-pill mp-pill-leve">${files.length === 1 ? 'Anexado' : files.length + ' anexos'} · ${Utils.formatDateBR(files[0].signedAt)}</span>`
    : '<span class="mp-pill mp-pill-moderado">Nenhum anexo</span>';
  return `
  <div class="mp-card" style="margin-top:20px;" id="mp-attached-card">
    <h3>📎 Documentos assinados anexados</h3>
    <div class="mp-sub" style="margin-top:10px;">Para qualquer outro documento do aluno (laudo, atestado, termo específico…). As <strong>Orientações</strong>, o <strong>PAR-Q</strong> e a <strong>Anamnese</strong> são anexados na própria linha, em <em>Documentos do aluno</em>, logo acima.${total ? ` Espaço usado por este aluno: <strong>${attFmtSize(total)}</strong>.` : ''}</div>
    <div class="mp-doc-row" style="flex-direction:column;align-items:stretch;gap:6px;">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;">
        <div class="mp-doc-row__info"><div class="mp-doc-row__title">Outros documentos</div>${pill}</div>
        <div class="mp-doc-row__actions"><button type="button" class="mp-btn mp-btn-ghost mp-btn-sm" data-att-add="outros" style="border-color:var(--verde-suave);color:var(--verde-principal);">📎 Anexar</button></div>
      </div>
      ${attFileRowsHtml(files, true)}
    </div>
  </div>`;
}

function attBind(container, student) {
  container.querySelectorAll('[data-att-add]').forEach((b) => b.addEventListener('click', () => attOpenAddDialog(student, b.dataset.attAdd)));
  container.querySelectorAll('[data-att-view]').forEach((b) => b.addEventListener('click', () => {
    const meta = (student.docFiles || []).find((f) => f.id === b.dataset.attView);
    if (meta) attOpenViewer(student, meta);
  }));
  container.querySelectorAll('[data-att-del]').forEach((b) => b.addEventListener('click', async () => {
    const meta = (student.docFiles || []).find((f) => f.id === b.dataset.attDel);
    if (!meta) return;
    const ok = await Utils.confirmDialog(`Excluir o anexo "${meta.name}" (${attTypeLabel(meta.type)})? Esta ação não pode ser desfeita.`);
    if (!ok) return;
    await attRemove(student, meta.id);
    Utils.toast('Anexo excluído.', 'info');
    render();
  }));
}

window.StudentFiles = {
  TYPES: ATT_TYPES, METHODS: ATT_METHODS,
  filesOf: attFilesOf, last: attLast, totalBytes: attTotalBytes, typeLabel: attTypeLabel,
  prepare: attPrepare, add: attAdd, remove: attRemove, getBlob: attGetBlob,
  cardHtml: attCardHtml, listHtml: attListHtml, bind: attBind, openAddDialog: attOpenAddDialog, openViewer: attOpenViewer,
};

// Carimbo de versão (verificação de integridade do app — ver app.js)
(window.MP_BUILD = window.MP_BUILD || {})['student-files.js'] = 'v1.25.3';
