// Configurações globais do app (não dependem do aluno selecionado): regras de
// desmarcação/reposição/férias e personalização do cabeçalho. Registro único no
// IndexedDB (id fixo 'global'). O texto explicativo da política é sempre GERADO a
// partir desses valores — nunca editado separadamente — para nunca ficar dessincronizado
// do cálculo real.

const DEFAULT_SETTINGS = {
  id: 'global',
  // Perfil do Profissional (v1.16.0) — personaliza cabeçalho, relatórios e documentos.
  // Vem em branco: cada profissional preenche o seu no primeiro acesso ou em Configurações.
  headerProfessionalName: '',
  profTitle: 'Personal Trainer', // 1ª linha do cabeçalho (profissão)
  profCref: '',
  profBusinessName: '',
  profPhone: '',
  profEmail: '',
  profInstagram: '',
  profLogo: null,          // imagem (data URL) redimensionada, salva só neste aparelho
  themeColor: '#1F3D30',   // cor principal do app (padrão: verde Método Pleno)
  // Documentos (v1.17.0) — em branco = usa o texto/título padrão de documents.js
  orientationsTitle: '',
  orientationsTemplate: '',
  // Licença (v1.18.0)
  licenseKey: '',
  licenseLastSeen: '',
  licenseCpfOk: '',
  noticeHours: 1,
  maxMakeupsPerMonth: 2,
  allowTransfer: true,
  maxTransfers: 1,
  professorMonths: 2,
  vacationChargePercent: 60,
  lastBackupAt: null,
  pinHash: null,
  pinSalt: null,
  // Monitoramento de carga (platô, sobrecarga, deload) e semáforo do check-in — ver monitor.js
  monitorPlateauWeeks: 4,
  monitorPlateauMinExposures: 3,
  monitorPseDrop: 1,
  monitorPseRise: 2,
  monitorVolumeJumpPct: 20,
  monitorReadinessDrop: 20,
  monitorDeloadEveryWeeks: 6,
  monitorDeloadVolumeCutPct: 30,
  monitorDeloadDays: 7,
  ckPainRed: 4,
  ckPainAmber: 3,
  ckLowScore: 2,
  ckReadinessRed: 30,
  ckReadinessAmber: 50,
};

async function loadSettings() {
  const existing = await DB.get(DB.STORES.appSettings, 'global');
  return { ...DEFAULT_SETTINGS, ...(existing || {}) };
}

// Lê o registro GRAVADO antes de salvar (v1.19.0): se houver outra janela/aba do app aberta
// com uma cópia antiga das configurações na memória, ela não desfaz o que a outra salvou
// (foi assim que uma chave de licença "sumiu" na v1.18).
async function saveSettingsPatch(patch) {
  let stored = null;
  try { stored = await DB.get(DB.STORES.appSettings, 'global'); } catch (e) { /* usa a memória */ }
  const merged = { ...DEFAULT_SETTINGS, ...(AppState.settings || {}), ...(stored || {}), ...patch, id: 'global' };
  AppState.settings = merged;
  await DB.put(DB.STORES.appSettings, merged);
  return merged;
}

// Gera o texto da política de desmarcação a partir das configurações atuais (array
// de parágrafos HTML). Usado tanto na tela de Configurações (pré-visualização) quanto
// na aba Controle de Pagamento.
function generatePolicyParagraphs(s) {
  const paras = [];
  paras.push(`<strong>Desmarcação pelo aluno:</strong> aviso com pelo menos ${s.noticeHours}h de antecedência dá direito a reposição; sem aviso, ou com menos de ${s.noticeHours}h, não há direito a reposição.`);
  paras.push(`Limite de ${s.maxMakeupsPerMonth} ${s.maxMakeupsPerMonth === 1 ? 'desmarcação' : 'desmarcações'} com direito a reposição por ciclo — a partir da ${s.maxMakeupsPerMonth + 1}ª desmarcação com aviso no mesmo ciclo, essa desmarcação extra já nasce sem direito, mesmo com aviso prévio.`);
  if (s.allowTransfer && s.maxTransfers > 0) {
    paras.push(`Se não repor dentro do ciclo, é possível transferir a reposição para o ciclo seguinte (até ${s.maxTransfers}x), sem gerar desconto na mensalidade.`);
  } else {
    paras.push('Reposições não usadas dentro do ciclo são perdidas, sem gerar desconto na mensalidade.');
  }
  paras.push(`<strong>Desmarcação pelo professor:</strong> reposição sempre garantida, em até ${s.professorMonths} ${s.professorMonths === 1 ? 'mês' : 'meses'} a partir da data desmarcada.`);
  paras.push(`<strong>Férias/ausência:</strong> mantendo o horário reservado, é cobrado ${s.vacationChargePercent}% do valor das aulas do período de ausência; sem manter reservado, o horário fica sujeito à disponibilidade no retorno.`);
  return paras;
}

function readSettingsForm(container) {
  return {
    noticeHours: Number(container.querySelector('#cfg-notice-hours').value) || 0,
    maxMakeupsPerMonth: Math.max(1, parseInt(container.querySelector('#cfg-max-makeups').value, 10) || 1),
    allowTransfer: container.querySelector('#cfg-allow-transfer').checked,
    maxTransfers: Math.max(1, parseInt(container.querySelector('#cfg-max-transfers').value, 10) || 1),
    professorMonths: Math.max(1, parseInt(container.querySelector('#cfg-professor-months').value, 10) || 1),
    vacationChargePercent: Math.min(100, Math.max(0, Number(container.querySelector('#cfg-vacation-percent').value) || 0)),
  };
}

// Card "Segurança — PIN de acesso", dentro da mesma tela de Configurações. O PIN em si
// nunca é armazenado — só um hash (com salt) — e nunca sai deste aparelho.
function settingsPinSectionHtml(s) {
  const hasPin = !!s.pinHash;
  return `
  <div class="mp-card" style="margin-top:20px;">
    <h3>Segurança — PIN de acesso</h3>
    <div class="mp-sub" style="margin-top:10px;">Protege a abertura do app com um PIN numérico (4 a 6 dígitos). Fica salvo de forma criptografada (hash) só neste aparelho — nunca em texto simples, nunca enviado a nenhum servidor.</div>

    ${hasPin ? `
      <div style="margin-bottom:14px;"><span class="mp-pill mp-pill-leve">PIN ativo ✓</span></div>
      <div class="mp-form-row mp-row2">
        <button type="button" id="cfg-pin-change-toggle" class="mp-btn mp-btn-ghost" style="border-color:var(--verde-suave);color:var(--verde-principal);">Alterar PIN</button>
        <button type="button" id="cfg-pin-remove-toggle" class="mp-btn mp-btn-ghost" style="border-color:var(--alerta);color:var(--alerta);">Remover PIN</button>
      </div>

      <div id="cfg-pin-change-form" style="display:none;margin-top:14px;">
        <div class="mp-form-row mp-row3">
          <div class="mp-field"><label>PIN atual</label><input type="password" inputmode="numeric" maxlength="6" id="cfg-pin-current-for-change" autocomplete="off"></div>
          <div class="mp-field"><label>Novo PIN</label><input type="password" inputmode="numeric" maxlength="6" id="cfg-pin-new" autocomplete="off"></div>
          <div class="mp-field"><label>Confirmar novo PIN</label><input type="password" inputmode="numeric" maxlength="6" id="cfg-pin-new-confirm" autocomplete="off"></div>
        </div>
        <div class="mp-form-actions">
          <button type="button" id="cfg-pin-change-save" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;">Salvar novo PIN</button>
        </div>
      </div>

      <div id="cfg-pin-remove-form" style="display:none;margin-top:14px;">
        <div class="mp-field" style="max-width:220px;"><label>PIN atual</label><input type="password" inputmode="numeric" maxlength="6" id="cfg-pin-current-for-remove" autocomplete="off"></div>
        <div class="mp-form-actions">
          <button type="button" id="cfg-pin-remove-save" class="mp-btn" style="background:var(--alerta);color:#fff;">Remover PIN</button>
        </div>
      </div>
    ` : `
      <div class="mp-form-row mp-row2">
        <div class="mp-field"><label>Novo PIN (4 a 6 dígitos)</label><input type="password" inputmode="numeric" maxlength="6" id="cfg-pin-set-new" autocomplete="off"></div>
        <div class="mp-field"><label>Confirmar PIN</label><input type="password" inputmode="numeric" maxlength="6" id="cfg-pin-set-confirm" autocomplete="off"></div>
      </div>
      <div class="mp-form-actions">
        <button type="button" id="cfg-pin-set-save" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;">Definir PIN</button>
      </div>
    `}

    <p style="font-size:11.5px;color:var(--texto-suave);margin-top:14px;line-height:1.5;">⚠ Se você esquecer o PIN, <strong>não há como recuperar o acesso pelo app</strong> — a única forma é apagar os dados deste site pelo navegador (isso apaga TUDO, inclusive os alunos) e restaurar pelo último Backup (JSON). Guarde o PIN em um lugar seguro e mantenha os backups em dia.</p>
  </div>
  `;
}

function settingsBindPinEvents(container) {
  const changeToggle = container.querySelector('#cfg-pin-change-toggle');
  const changeForm = container.querySelector('#cfg-pin-change-form');
  changeToggle?.addEventListener('click', () => {
    changeForm.style.display = changeForm.style.display === 'none' ? '' : 'none';
  });

  const removeToggle = container.querySelector('#cfg-pin-remove-toggle');
  const removeForm = container.querySelector('#cfg-pin-remove-form');
  removeToggle?.addEventListener('click', () => {
    removeForm.style.display = removeForm.style.display === 'none' ? '' : 'none';
  });

  container.querySelector('#cfg-pin-set-save')?.addEventListener('click', async () => {
    const pin = container.querySelector('#cfg-pin-set-new').value;
    const confirmPin = container.querySelector('#cfg-pin-set-confirm').value;
    if (!PinLock.isValidFormat(pin)) { Utils.toast('O PIN deve ter de 4 a 6 dígitos numéricos.', 'error'); return; }
    if (pin !== confirmPin) { Utils.toast('Os PINs não coincidem.', 'error'); return; }
    const salt = PinLock.generateSalt();
    const hash = await PinLock.hashPin(pin, salt);
    await saveSettingsPatch({ pinHash: hash, pinSalt: salt });
    Utils.toast('PIN definido ✓ — o app vai pedir esse PIN a partir de agora.', 'success');
    render();
  });

  container.querySelector('#cfg-pin-change-save')?.addEventListener('click', async () => {
    const current = container.querySelector('#cfg-pin-current-for-change').value;
    const newPin = container.querySelector('#cfg-pin-new').value;
    const confirmPin = container.querySelector('#cfg-pin-new-confirm').value;
    const ok = await PinLock.verifyPin(current, AppState.settings);
    if (!ok) { Utils.toast('PIN atual incorreto.', 'error'); return; }
    if (!PinLock.isValidFormat(newPin)) { Utils.toast('O novo PIN deve ter de 4 a 6 dígitos numéricos.', 'error'); return; }
    if (newPin !== confirmPin) { Utils.toast('Os PINs não coincidem.', 'error'); return; }
    const salt = PinLock.generateSalt();
    const hash = await PinLock.hashPin(newPin, salt);
    await saveSettingsPatch({ pinHash: hash, pinSalt: salt });
    Utils.toast('PIN alterado ✓', 'success');
    render();
  });

  container.querySelector('#cfg-pin-remove-save')?.addEventListener('click', async () => {
    const current = container.querySelector('#cfg-pin-current-for-remove').value;
    const ok = await PinLock.verifyPin(current, AppState.settings);
    if (!ok) { Utils.toast('PIN atual incorreto.', 'error'); return; }
    await saveSettingsPatch({ pinHash: null, pinSalt: null });
    Utils.toast('PIN removido ✓ — o app não vai mais pedir PIN.', 'success');
    render();
  });
}

// ---------- Atualização do app (v1.23.1) ----------
// Apaga SÓ os arquivos guardados do app (cache) e o service worker, e recarrega. Os dados
// (alunos, histórico, fotos) ficam no IndexedDB e a licença no IndexedDB + localStorage:
// nada disso é tocado, então não é preciso digitar a chave de novo. Exige internet, porque o
// app é baixado de novo — por isso testa a conexão ANTES de apagar qualquer coisa.
function settingsUpdateCardHtml() {
  return `
  <div class="mp-card" style="margin-top:20px;" id="cfg-update-card">
    <h3>Atualização do app</h3>
    <div class="mp-sub" style="margin-top:10px;">Versão instalada neste aparelho: <strong>${Utils.escapeHtml(typeof APP_VERSION !== 'undefined' ? APP_VERSION : '—')}</strong>. O app se atualiza sozinho quando você o abre com internet (aparece o aviso "Nova versão disponível"). Se a versão acima continuar antiga, use o botão abaixo: ele baixa o app de novo <strong>sem apagar seus alunos, histórico, fotos nem a licença</strong>.</div>
    <div class="mp-form-actions" style="justify-content:flex-start;margin-top:10px;">
      <button type="button" id="cfg-force-update" class="mp-btn mp-btn-ghost">🔄 Forçar atualização do app</button>
    </div>
    <div id="cfg-update-msg" class="mp-sub" style="margin:8px 0 0;"></div>
  </div>`;
}

async function settingsForceUpdate(container) {
  const msg = container.querySelector('#cfg-update-msg');
  const say = (t) => { if (msg) msg.textContent = t; };
  if (!navigator.onLine) { say('Sem internet. Conecte-se e tente de novo: o app precisa ser baixado novamente.'); return; }
  try {
    const probe = await fetch('index.html?t=' + Date.now(), { cache: 'no-store' });
    if (!probe.ok) throw new Error('HTTP ' + probe.status);
  } catch (e) { say('Não foi possível acessar o servidor do app agora. Nada foi apagado. Tente novamente em alguns minutos.'); return; }
  const ok = await Utils.confirmDialog('Baixar o app de novo agora? Seus alunos, histórico e a licença não serão apagados. A página vai recarregar.');
  if (!ok) return;
  say('Atualizando…');
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (e) { say('A atualização encontrou um problema, mas seus dados estão intactos. Feche e abra o app com internet.'); return; }
  location.reload();
}

function settingsRenderHtml() {
  const s = AppState.settings;
  return `
  ${Profile.settingsCardHtml(s)}

  ${License.settingsCardHtml()}

  <div class="mp-card" style="margin-top:20px;">
    <h3>Regras de desmarcação, reposição e férias</h3>
    <div class="mp-sub" style="margin-top:10px;">Esses valores definem o cálculo automático em "Controle de Pagamento" <strong>e</strong> o texto explicativo mostrado lá — sempre sincronizados.</div>

    <div class="mp-form-row mp-row2">
      <div class="mp-field"><label>Horas mínimas de aviso p/ direito a reposição</label><input type="number" min="0" step="0.5" id="cfg-notice-hours" value="${s.noticeHours}"></div>
      <div class="mp-field"><label>Máx. reposições com direito por ciclo</label><input type="number" min="1" step="1" id="cfg-max-makeups" value="${s.maxMakeupsPerMonth}"></div>
    </div>

    <div class="mp-field">
      <label class="mp-schedule-check" style="display:inline-flex;">
        <input type="checkbox" id="cfg-allow-transfer" ${s.allowTransfer ? 'checked' : ''}> Permite transferir reposição não realizada para o ciclo seguinte?
      </label>
    </div>
    <div class="mp-field" id="cfg-max-transfers-wrap" style="${s.allowTransfer ? '' : 'display:none;'}max-width:220px;">
      <label>Quantas vezes pode transferir?</label>
      <input type="number" min="1" step="1" id="cfg-max-transfers" value="${s.maxTransfers}">
    </div>

    <div class="mp-form-row mp-row2">
      <div class="mp-field"><label>Prazo (meses) p/ reposição quando o professor cancela</label><input type="number" min="1" step="1" id="cfg-professor-months" value="${s.professorMonths}"></div>
      <div class="mp-field"><label>% cobrado em férias mantendo horário reservado</label><input type="number" min="0" max="100" step="1" id="cfg-vacation-percent" value="${s.vacationChargePercent}"></div>
    </div>

    <h4 style="font-family:'Fraunces',serif;font-size:14px;margin:18px 0 8px;color:var(--verde-principal);">Pré-visualização do texto exibido em "Controle de Pagamento"</h4>
    <div id="cfg-policy-preview" class="mp-sub" style="background:var(--fundo);padding:14px 16px;border-radius:10px;margin-top:0;"></div>

    <div class="mp-form-actions" style="margin-top:16px;">
      <button type="button" id="cfg-save" class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;">Salvar configurações</button>
    </div>
  </div>

  ${StudentDocs.settingsCardHtml(s)}

  ${MonitorView.settingsHtml(s)}

  ${settingsPinSectionHtml(s)}

  ${StorageGuard.cardHtml(s)}

  ${settingsUpdateCardHtml()}
  `;
}

function settingsBindEvents(container) {
  function recomputePreview() {
    const draft = readSettingsForm(container);
    container.querySelector('#cfg-policy-preview').innerHTML = generatePolicyParagraphs(draft).map((p) => `<p style="margin-bottom:8px;">${p}</p>`).join('');
  }

  const allowTransferChk = container.querySelector('#cfg-allow-transfer');
  const maxTransfersWrap = container.querySelector('#cfg-max-transfers-wrap');
  allowTransferChk.addEventListener('change', () => {
    maxTransfersWrap.style.display = allowTransferChk.checked ? '' : 'none';
    recomputePreview();
  });

  container.querySelectorAll('#cfg-notice-hours, #cfg-max-makeups, #cfg-max-transfers, #cfg-professor-months, #cfg-vacation-percent').forEach((inp) => {
    inp.addEventListener('input', recomputePreview);
  });
  recomputePreview();

  container.querySelector('#cfg-save').addEventListener('click', async () => {
    const patch = readSettingsForm(container);
    await saveSettingsPatch(patch);
    Utils.toast('Configurações salvas ✓', 'success');
    render();
  });

  Profile.bindProfileFields(container, 'cfg');
  container.querySelector('#cfg-profile-save')?.addEventListener('click', async () => {
    const patch = Profile.readProfileFields(container, 'cfg');
    if (!patch.headerProfessionalName) { Utils.toast('Informe o seu nome (como deve aparecer no app e nos documentos).', 'error'); return; }
    const idErr = Profile.validateFiscalIds(patch);
    if (idErr) { Utils.toast(idErr, 'error'); return; }
    await saveSettingsPatch(patch);
    Utils.toast('Perfil salvo ✓', 'success');
    render();
  });

  License.settingsBind(container);
  container.querySelector('#cfg-force-update')?.addEventListener('click', () => settingsForceUpdate(container));
  StudentDocs.settingsBind(container);
  MonitorView.settingsBind(container);
  settingsBindPinEvents(container);
  StorageGuard.bind(container);
}

window.DEFAULT_SETTINGS = DEFAULT_SETTINGS;
window.loadSettings = loadSettings;
window.saveSettingsPatch = saveSettingsPatch;
window.generatePolicyParagraphs = generatePolicyParagraphs;
window.SettingsView = { renderHtml: settingsRenderHtml, bindEvents: settingsBindEvents };

// Carimbo de versão (verificação de integridade do app — ver app.js)
(window.MP_BUILD = window.MP_BUILD || {})['settings.js'] = 'v1.25.1';
