// Shell do app, cabeçalho, abas e orquestração de render — Método Pleno

const APP_VERSION = 'v1.25.1';

// Verificação de integridade: cada arquivo do app grava seu carimbo de versão em window.MP_BUILD.
// Se algum arquivo estiver ausente, sem carimbo (versão antiga) ou abaixo da versão mínima daqui,
// o app avisa no topo — evita ficar com arquivos misturados depois de um envio incompleto ao GitHub.
// Ao alterar um arquivo, suba o carimbo dele e a versão mínima correspondente nesta tabela.
const MODULE_MIN = {
  'utils.js': 'v1.13.1',
  'constants.js': 'v1.25.1',
  'db.js': 'v1.25.1',
  'evaluation-data.js': 'v1.19.3',
  'charts.js': 'v1.13.1',
  'cardio.js': 'v1.19.0',
  'rest-timer.js': 'v1.13.1',
  'students.js': 'v1.13.1',
  'state.js': 'v1.19.4',
  'checkin.js': 'v1.13.1',
  'periodization.js': 'v1.13.1',
  'postural-logic.js': 'v1.19.0',
  'postural.js': 'v1.23.0',
  'monitor-logic.js': 'v1.19.0',
  'monitor.js': 'v1.13.1',
  'report-logic.js': 'v1.25.1',
  'report.js': 'v1.25.1',
  'pin-lock.js': 'v1.16.0',
  'settings.js': 'v1.25.1',
  'profile.js': 'v1.25.1',
  'license.js': 'v1.20.0',
  'birthday.js': 'v1.20.1',
  'documents.js': 'v1.25.1',
  'student-files.js': 'v1.25.0',
  'registration.js': 'v1.25.1',
  'payment-logic.js': 'v1.19.7',
  'payments.js': 'v1.19.7',
  'admin.js': 'v1.19.7',
  'anamnesis.js': 'v1.25.1',
  'progression.js': 'v1.19.0',
  'planning.js': 'v1.25.1',
  'execution.js': 'v1.25.1',
  'dashboard.js': 'v1.19.0',
  'evaluation.js': 'v1.19.3',
  'physical-evaluation.js': 'v1.23.0',
  'assessment-report.js': 'v1.25.1',
  'custom-tests.js': 'v1.22.0',
  'skinfold.js': 'v1.21.1',
  'backup.js': 'v1.25.1',
  'report-history.js': 'v1.25.1',
  'fiscal-logic.js': 'v1.25.1',
  'fiscal.js': 'v1.25.1',
  'app.js': 'v1.25.1',
};

function versionParts(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v || '');
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
function versionLess(a, b) {
  const x = versionParts(a);
  const y = versionParts(b);
  if (!x) return true;
  for (let i = 0; i < 3; i++) { if (x[i] !== y[i]) return x[i] < y[i]; }
  return false;
}
function integrityProblems() {
  const built = window.MP_BUILD || {};
  return Object.keys(MODULE_MIN)
    .filter((file) => versionLess(built[file], MODULE_MIN[file]))
    .map((file) => `${file} (${built[file] ? 'versão ' + built[file] : 'sem carimbo — arquivo antigo ou ausente'}, esperado ${MODULE_MIN[file]})`);
}
function integrityBannerHtml() {
  const problems = integrityProblems();
  if (!problems.length) return '';
  return `<div class="mp-warning-banner">⚠ Arquivos do app com versões diferentes: ${Utils.escapeHtml(problems.join('; '))}. Reenvie esses arquivos ao GitHub, aguarde 1 a 2 minutos e recarregue a página (em aba anônima, se persistir).</div>`;
}

const HELP_TOPICS = [
  { title: '📊 Administrativo', text: 'Visão de todos os alunos ao mesmo tempo: situação de pagamento (em dia/atrasado) e faturamento do mês.' },
  { title: '🧾 Radar Fiscal', text: 'Em Visão geral. Soma os pagamentos de todos os alunos (mais os recebimentos avulsos que você lançar, como notas de outros contratos) e mostra o acumulado do ano e dos últimos 12 meses contra o limite escolhido (nanoempreendedor, MEI, Simples ou teto de ME), com alertas aos 70%, 90% e 100% e uma projeção. Tem também Fator R, um comparador simplificado CPF × Simples e o relatório para o contador (PDF pela impressão e planilha CSV). Limites e alíquotas são editáveis. É estimativa para acompanhamento: não substitui o contador.' },
  { title: '⚙️ Configurações', text: 'Perfil do Profissional (nome, CREF, CPF e CNPJ opcionais — só no Radar Fiscal e no relatório do contador —, contatos, logo e cor do app — usados no cabeçalho e em todos os relatórios), o texto das Orientações e regras para o aluno, as regras de desmarcação/reposição/férias e defina um PIN de acesso opcional para proteger os dados do app.' },
  { title: 'Cadastro do Aluno', text: 'Dados pessoais, contato de emergência, atividade, plano de aulas/cobrança e atestado médico do aluno selecionado. Em "Documentos do aluno": colher a assinatura das Orientações e do PAR-Q com o dedo na tela, enviar as orientações para leitura e compartilhar os PDFs assinados pelo WhatsApp. Aluno online: toque em "Enviar para assinar" (PDF com as respostas dele e linha de assinatura em branco, para Orientações, PAR-Q e Anamnese), peça que assine à mão ou pelo gov.br e devolva a foto ou o arquivo, e depois use "Anexar assinado". Em "Relatórios gerados" ficam os relatórios de evolução e de avaliação já emitidos para o aluno. Em "Documentos assinados anexados": quando o aluno devolver o documento assinado fora do app (em papel e digitalizado, fotografado ou com assinatura digital do gov.br), toque em Anexar, escolha o tipo (Orientações, PAR-Q, Anamnese, Termo de uso de imagem ou Outros), o arquivo (PDF, JPG ou PNG), a data e como foi assinado. Depois é só tocar em Ver para abrir, imprimir, compartilhar ou baixar. PDFs são guardados sem alteração (a assinatura do gov.br continua válida); fotos são reduzidas. O app não valida a assinatura digital: use o verificador oficial do gov.br. Os anexos entram no Backup (JSON), que fica maior.' },
  { title: 'Controle de Pagamento', text: 'Registro de pagamentos, ciclo de cobrança (aulas dadas/contratadas) e desmarcações/reposições/férias. Ao registrar uma desmarcação com direito, informe (ou agende depois) a data da reposição: quando você registrar treino nesse dia, o app dá baixa sozinho. Treino em dia fora da agenda fixa do aluno faz o app perguntar se foi reposição. A reposição conta como aula dada no ciclo em que acontece. O Administrativo mostra as reposições de hoje e as que estão perto do prazo.' },
  { title: 'Anamnese', text: 'Triagem PAR-Q (7 perguntas, validade de 12 meses, com alerta no Administrativo), triagem de saúde do aluno (perguntas sim/não) e perfil de entrada no treino (sedentário, destreinado ou já ativo), atualizável a qualquer momento.' },
  { title: 'Periodização', text: 'Sequência de fases sugerida pelo Roteiro Fisiológico de Progressão (perfil de entrada, objetivo, faixa etária e gênero). Você aceita, ajusta a fase inicial ou recusa; o estágio de treino acompanha a fase.' },
  { title: 'Planejar Aula', text: 'Monte a sequência da aula: força (séries, reps, carga, descanso; unidades kg, placas, peso corporal, segundos ou minutos), o campo "Material necessário" de cada exercício (ex.: elástico) — a aula então mostra a lista de todo o material necessário —, aeróbico (corrida e caminhada ao ar livre por tempo ou distância, intervalados, esteira, bicicleta, elíptico) com zona de FC alvo, Treinamento Funcional, Ginástica Localizada, Pilates ou outro tipo. O card ❤️ mostra a FC máxima (Tanaka ou medida) e as zonas de treino (Karvonen, com a FC de repouso do Cadastro).' },
  { title: 'Registro de Treino', text: 'Faça o check-in pré-aula (sono, dor e disposição), execute o plano do dia, ajuste valores reais, registre o esforço percebido (Borg CR-10) e, nos treinos aeróbicos e demais tipos, a frequência cardíaca (antes, média, ao final e 1 e 2 minutos depois, com cronômetro de recuperação) e exercícios avulsos (ficam pendentes até você clicar em Concluir). No fim do treino, o cartão "Observações do treino de hoje" guarda um comentário livre do dia (ex.: deload aplicado, adaptações), que pode ir no relatório se você marcar. O número ao lado do nome da aba é a quantidade de treinos (dias treinados).' },
  { title: 'Dashboard de Evolução', text: 'Gráficos de evolução de carga, esforço percebido (por treino e por exercício), condicionamento cardiovascular (recuperação da FC, FC antes do treino, ritmo, distância e tempo de aeróbico), aulas dadas, check-ins e consistência de treino.' },
  { title: 'Relatório de Avaliação', text: 'Documento único com o resultado das avaliações: física (composição corporal, dobras, circunferências, testes personalizados), funcional e postural, com comparação com a anterior. Em "Tipo de relatório" escolha "Evolução do período" para ver todas as avaliações (ex.: as 4 do ano) lado a lado, com tabelas, variação e gráficos. Fotos posturais só entram se você marcar, em cada relatório, e só quando o aluno autorizou. Gera PDF pela impressão do navegador e resumo para WhatsApp (sem fotos).' },
  { title: 'Relatório de Evolução', text: 'Documento para o aluno e a família: frequência, evolução de carga, avaliação funcional, conquistas e mais, com PDF pela impressão do navegador e resumo para WhatsApp. Você escolhe o período e o que incluir; fotos nunca entram. Também exporta os dados de um único aluno.' },
  { title: 'Carga e Deload', text: 'Detecta platô por exercício e sinais de sobrecarga (esforço, check-ins e volume semanal) e sugere deload por volume ou espelhado, seguindo a hierarquia reps → séries → descanso → carga em ordem inversa. Os limites são editáveis em Configurações.' },
  { title: 'Avaliação Funcional', text: 'Senior Fitness Test (Rikli & Jones) completo — levantar e sentar, flexão de antebraço, marcha estacionária de 2 min, sentar e alcançar, alcançar atrás das costas e levantar-caminhar-sentar (2,44 m) — mais o apoio unipodal, com tabelas normativas por idade/sexo e Índice de Aptidão Funcional (0–100). Use o botão ± para resultados negativos.' },
  { title: 'Avaliação Postural', text: 'Checklist de achados posturais por segmento, fotos opcionais (com autorização do aluno) com grade e medida de ângulos, histórico com comparação e sugestão de ênfase de treino cruzada com a Avaliação Física, o objetivo e as Fichas.' },
  { title: 'Avaliação Física', text: 'Peso, altura, IMC, composição corporal, circunferências, flexibilidade e o trabalho necessário para o aluno, com histórico e gráficos. O % de gordura pode vir da bioimpedância (ou valor digitado) ou das dobras cutâneas: o app sugere o protocolo pela idade e pelo sexo (Jackson & Pollock, Durnin & Womersley, Guedes, Slaughter) e mostra a classificação do % de gordura (Gallagher, adultos de 20 a 79 anos). Use sempre o mesmo protocolo, adipômetro e avaliador. Os "graus" de obesidade I, II e III são do IMC, não do % de gordura.' },
  { title: 'Testes personalizados', text: 'No fim da aba Avaliação Física, em "Meus testes personalizados", crie os seus testes (abdominal, equilíbrio, força…) com unidade, sentido (maior ou menor é melhor), tentativas e, se quiser, uma tabela de referência por sexo e idade. Eles aparecem em toda nova avaliação, no histórico, nos gráficos e nos relatórios. Apagar um teste não altera avaliações já feitas.' },
  { title: '🎂 Aniversariantes e avisos', text: 'No topo do app aparece um banner quando algum aluno faz aniversário no dia (com a idade e um botão para enviar parabéns pelo WhatsApp). Também aparecem avisos de backup e de vencimento da licença: 30 dias antes, de forma discreta, e nos últimos 7 dias com contagem diária.' },
  { title: '🔄 Atualizar o app', text: 'O app se atualiza sozinho ao ser aberto com internet; quando houver versão nova, aparece o aviso "Nova versão disponível" (clique em Atualizar agora). A versão instalada aparece no rodapé. Se continuar antiga, vá em Configurações → Atualização do app → Forçar atualização: isso baixa o app de novo sem apagar alunos, histórico, fotos nem a licença. Não é preciso apagar dados do navegador nem digitar a chave de novo.' },
];

function openHelpModal() {
  const overlay = Utils.el(`
    <div class="modal-overlay">
      <div class="modal" style="max-width:480px;max-height:80vh;overflow-y:auto;">
        <h3 style="font-family:'Fraunces',serif;margin-bottom:12px;">Como usar o Método Pleno</h3>
        ${HELP_TOPICS.map((t) => `<p style="margin-bottom:10px;"><strong>${Utils.escapeHtml(t.title)}</strong><br><span style="font-size:13px;color:var(--texto-suave);">${Utils.escapeHtml(t.text)}</span></p>`).join('')}
        <h3 style="font-family:'Fraunces',serif;font-size:16px;margin:18px 0 10px;">📱 Trocando de celular/tablet/computador?</h3>
        <ol style="font-size:13px;color:var(--texto-suave);padding-left:18px;line-height:1.65;margin:0 0 6px;">
          <li>No aparelho atual, clique em <strong>💾 Backup (JSON)</strong> no topo do app.</li>
          <li>Envie esse arquivo para fora do aparelho — e-mail para você mesmo, Google Drive, etc. Evite depender só do WhatsApp: ele pode alterar o arquivo.</li>
          <li>No aparelho novo, abra o mesmo link do app (e instale-o, se aparecer o botão "⬇ Instalar app").</li>
          <li>Baixe o arquivo de backup no aparelho novo.</li>
          <li>No app, clique em <strong>Restaurar backup</strong> e selecione o arquivo baixado.</li>
          <li>Confira se todos os alunos e o histórico vieram corretamente antes de descartar/resetar o aparelho antigo.</li>
        </ol>
        <div class="modal__actions">
          <button class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;" data-action="close" type="button">Entendi</button>
        </div>
      </div>
    </div>
  `);
  overlay.addEventListener('click', (e) => {
    if (e.target.dataset.action === 'close' || e.target === overlay) overlay.remove();
  });
  document.body.appendChild(overlay);
}

let storageWarning = null;
let deferredInstallPrompt = null;

function setStorageWarning(msg) {
  storageWarning = msg;
}

async function guardedPut(storeName, value, friendlyMsg) {
  try {
    await DB.put(storeName, value);
    storageWarning = null;
    return true;
  } catch (e) {
    storageWarning = friendlyMsg || `Não foi possível salvar o último registro (${e.message || 'erro desconhecido'}). Exporte um backup para não perder os dados.`;
    return false;
  }
}

function render() {
  const root = document.getElementById('mp-root');
  if (AppState.loading) {
    root.innerHTML = '<div class="mp-loading">Preparando o painel do Método Pleno…</div>';
    return;
  }
  Profile.applyTheme(AppState.settings?.themeColor);
  if (AppState.settings?.pinHash && !AppState.pinUnlocked) {
    root.innerHTML = PinLock.renderLockScreen();
    PinLock.bindLockEvents(root);
    return;
  }
  if (!License.ready) {
    root.innerHTML = '<div class="mp-loading">Verificando licença…</div>';
    License.evaluate().then(render);
    return;
  }
  if (!License.allowsUse()) {
    root.innerHTML = License.screenHtml();
    License.screenBind(root);
    return;
  }
  if (AppState.recovery) {
    root.innerHTML = AutoBackup.screenHtml();
    AutoBackup.screenBind(root);
    return;
  }
  if (Onboarding.shouldShow()) {
    root.innerHTML = Onboarding.renderHtml();
    Onboarding.bindEvents(root);
    return;
  }
  try {
    root.innerHTML = renderHeader() + '<div class="mp-wrap mp-content" id="mp-tabcontent">' + renderTabContent() + '</div>' + renderFooter();
    bindHeaderEvents();
    const helpBtn = document.getElementById('mp-help-btn');
    if (helpBtn) helpBtn.addEventListener('click', openHelpModal);
    const contentEl = document.getElementById('mp-tabcontent');
    if (!AppState.currentId) {
      if (AppState.activeTab === 'configuracoes') SettingsView.bindEvents(contentEl);
      const openCfg = document.getElementById('mp-open-settings');
      if (openCfg) openCfg.addEventListener('click', () => { AppState.activeTab = 'configuracoes'; render(); });
    }
    if (AppState.currentId) {
      if (AppState.activeTab === 'administrativo') { AdminView.bindEvents(contentEl); AdminView.afterRender(contentEl); }
      if (AppState.activeTab === 'configuracoes') { SettingsView.bindEvents(contentEl); }
      if (AppState.activeTab === 'fiscal') { FiscalView.bindEvents(contentEl); }
      if (AppState.activeTab === 'cadastro') { RegistrationView.bindEvents(contentEl); }
      if (AppState.activeTab === 'pagamento') { PaymentsView.bindEvents(contentEl); }
      if (AppState.activeTab === 'anamnese') { AnamnesisView.bindEvents(contentEl); }
      if (AppState.activeTab === 'periodizacao') { PeriodizationView.bindEvents(contentEl); }
      if (AppState.activeTab === 'plano') { PlanningView.bindEvents(contentEl); }
      if (AppState.activeTab === 'registro') { ExecutionView.bindEvents(contentEl); }
      if (AppState.activeTab === 'dashboard') { DashboardView.bindEvents(contentEl); DashboardView.afterRender(contentEl); }
      if (AppState.activeTab === 'carga') { MonitorView.bindEvents(contentEl); }
      if (AppState.activeTab === 'relatorio') { ReportView.bindEvents(contentEl); }
      if (AppState.activeTab === 'relavaliacao') { AssessmentReportView.bindEvents(contentEl); }
      if (AppState.activeTab === 'avaliacao') { EvaluationView.bindEvents(contentEl); EvaluationView.afterRender(contentEl); }
      if (AppState.activeTab === 'fisica') { PhysicalEvaluationView.bindEvents(contentEl); PhysicalEvaluationView.afterRender(contentEl); }
      if (AppState.activeTab === 'postural') { PosturalView.bindEvents(contentEl); }
    }
  } catch (err) {
    console.error(err);
    root.innerHTML = `
      <div class="mp-wrap" style="padding-top:40px;">
        <div class="mp-empty" style="border-color:var(--alerta);">
          <h3 style="color:var(--alerta);">Algo deu errado ao atualizar a tela</h3>
          <p>Nada foi perdido — mas essa ação específica não completou. Tire um print desta mensagem técnica:</p>
          <p style="font-family:monospace;font-size:12px;background:#fff;padding:10px;border-radius:8px;text-align:left;overflow-wrap:break-word;">${Utils.escapeHtml(err.message || String(err))}</p>
          <button class="mp-btn mp-btn-gold" style="background:var(--verde-principal);color:#fff;margin-top:10px;" onclick="location.reload()">Recarregar o painel</button>
        </div>
      </div>`;
  }
}

function renderHeader() {
  const options = AppState.students.map((s) =>
    `<option value="${s.id}" ${s.id === AppState.currentId ? 'selected' : ''}>${Utils.escapeHtml(s.name)}</option>`
  ).join('');

  return `
  <div class="mp-header">
    <div class="mp-wrap">
      <div class="mp-brand-row">
        <img src="${Utils.escapeHtml(Profile.logoSrc())}" alt="Logo" class="mp-logo">
        <div>
          ${Profile.title() ? `<div class="mp-eyebrow">${Utils.escapeHtml(Profile.title())}</div>` : ''}
          <h1 class="mp-title">${Utils.escapeHtml(Profile.name() || 'Acompanhamento Individualizado')}</h1>
          <div class="mp-tagline">${Utils.escapeHtml(Profile.brandLine())}</div>
        </div>
      </div>
      ${storageWarning ? `<div class="mp-warning-banner">⚠ ${Utils.escapeHtml(storageWarning)}</div>` : ''}
      ${updateReady ? `<div class="mp-warning-banner mp-warning-soft">🔄 Nova versão do app disponível. <button type="button" id="mp-update-btn" class="mp-btn mp-btn-outline mp-btn-sm" style="margin-left:10px;">Atualizar agora</button></div>` : ''}
      ${integrityBannerHtml()}
      ${License.bannerHtml()}
      ${Birthday.bannerHtml()}
      ${BackupModule.needsBackupReminder(AppState.settings) ? `
      <div class="mp-warning-banner mp-warning-soft">
        💾 ${AppState.settings?.lastBackupAt ? `Faz mais de 7 dias que você não faz backup (último em ${Utils.formatDateBR(AppState.settings.lastBackupAt)}).` : 'Você ainda não fez nenhum backup dos dados.'}
        <button type="button" id="mp-backup-reminder-btn" class="mp-btn mp-btn-outline mp-btn-sm" style="margin-left:10px;">Fazer backup agora</button>
      </div>` : ''}
      <div class="mp-student-bar">
        ${AppState.students.length ? `<select id="mp-select-student">${options}</select>` : '<span style="color:rgba(251,250,246,.7);font-size:13.5px;">Nenhum aluno cadastrado ainda —</span>'}
        <input id="mp-new-student" type="text" placeholder="Nome do novo aluno" style="min-width:180px;">
        <button class="mp-btn mp-btn-gold" id="mp-add-student" type="button">+ Adicionar aluno</button>
        ${AppState.students.length ? '<button class="mp-btn mp-btn-outline" id="mp-export-csv" type="button">Exportar sessões (CSV)</button>' : ''}
        <button class="mp-btn mp-btn-outline" id="mp-export-backup" type="button">💾 Backup (JSON)</button>
        <button class="mp-btn mp-btn-outline" id="mp-import-backup" type="button">Restaurar backup</button>
        <input type="file" id="mp-import-file" accept="application/json" style="display:none;">
        <button class="mp-btn mp-btn-gold" id="mp-install-btn" type="button" hidden>⬇ Instalar app</button>
        <span id="mp-conn-status" style="margin-left:auto;font-size:11px;padding:3px 9px;border-radius:20px;background:rgba(255,255,255,.12);color:var(--dourado-claro);"></span>
      </div>
      ${AppState.currentId ? `
      <div style="margin-top:20px;position:relative;z-index:1;">
        <select id="mp-tab-select" class="mp-tab-select">
          <optgroup label="Visão geral (todos os alunos)">
            <option value="configuracoes" ${AppState.activeTab === 'configuracoes' ? 'selected' : ''}>⚙️ Configurações</option>
            <option value="administrativo" ${AppState.activeTab === 'administrativo' ? 'selected' : ''}>📊 Administrativo</option>
            <option value="fiscal" ${AppState.activeTab === 'fiscal' ? 'selected' : ''}>🧾 Radar Fiscal</option>
          </optgroup>
          <optgroup label="Aluno selecionado">
            <option value="cadastro" ${AppState.activeTab === 'cadastro' ? 'selected' : ''}>Cadastro do Aluno</option>
            <option value="pagamento" ${AppState.activeTab === 'pagamento' ? 'selected' : ''}>Controle de Pagamento</option>
            <option value="anamnese" ${AppState.activeTab === 'anamnese' ? 'selected' : ''}>Anamnese</option>
            <option value="fisica" ${AppState.activeTab === 'fisica' ? 'selected' : ''}>Avaliação Física (${AppState.data.physicalEvaluations.length})</option>
            <option value="avaliacao" ${AppState.activeTab === 'avaliacao' ? 'selected' : ''}>Avaliação Funcional (${AppState.data.evaluations.length})</option>
            <option value="postural" ${AppState.activeTab === 'postural' ? 'selected' : ''}>Avaliação Postural (${AppState.data.posturalEvaluations.length})</option>
            <option value="plano" ${AppState.activeTab === 'plano' ? 'selected' : ''}>Planejar Aula</option>
            <option value="registro" ${AppState.activeTab === 'registro' ? 'selected' : ''}>Registro de Treino (${countTrainingDays(AppState.data.sessions)})</option>
            <option value="periodizacao" ${AppState.activeTab === 'periodizacao' ? 'selected' : ''}>Periodização</option>
            <option value="carga" ${AppState.activeTab === 'carga' ? 'selected' : ''}>Carga e Deload</option>
            <option value="dashboard" ${AppState.activeTab === 'dashboard' ? 'selected' : ''}>Dashboard de Evolução</option>
            <option value="relatorio" ${AppState.activeTab === 'relatorio' ? 'selected' : ''}>Relatório de Evolução</option>
            <option value="relavaliacao" ${AppState.activeTab === 'relavaliacao' ? 'selected' : ''}>Relatório de Avaliação</option>
          </optgroup>
        </select>
      </div>` : ''}
    </div>
  </div>`;
}

function renderFooter() {
  return `
  <footer class="mp-footer">
    <div class="mp-wrap" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
      <span>🔒 Seus dados ficam salvos apenas neste aparelho — nunca são enviados a nenhum servidor.</span>
      <span style="display:flex;align-items:center;gap:10px;">
        <button type="button" id="mp-help-btn" class="mp-btn mp-btn-ghost mp-btn-sm">❓ Ajuda</button>
        <span class="mp-footer-version">Método Pleno ${APP_VERSION}</span>
      </span>
    </div>
  </footer>`;
}

function renderTabContent() {
  if (!AppState.currentId) {
    if (AppState.activeTab === 'configuracoes') return SettingsView.renderHtml();
    return `<div class="mp-empty">
      <h3>Comece cadastrando um aluno</h3>
      <p>Digite o nome do aluno acima e clique em "+ Adicionar aluno" para abrir a ficha individual de acompanhamento.</p>
      <button type="button" id="mp-open-settings" class="mp-btn mp-btn-ghost" style="margin-top:10px;border-color:var(--verde-suave);color:var(--verde-principal);">⚙️ Perfil e configurações</button>
    </div>`;
  }
  if (AppState.activeTab === 'administrativo') return AdminView.renderHtml();
  if (AppState.activeTab === 'fiscal') return FiscalView.renderHtml();
  if (AppState.activeTab === 'configuracoes') return SettingsView.renderHtml();
  if (AppState.activeTab === 'cadastro') return RegistrationView.renderHtml();
  if (AppState.activeTab === 'pagamento') return PaymentsView.renderHtml();
  if (AppState.activeTab === 'anamnese') return AnamnesisView.renderHtml();
  if (AppState.activeTab === 'periodizacao') return PeriodizationView.renderHtml();
  if (AppState.activeTab === 'plano') return PlanningView.renderHtml();
  if (AppState.activeTab === 'registro') return ExecutionView.renderHtml();
  if (AppState.activeTab === 'dashboard') return DashboardView.renderHtml();
  if (AppState.activeTab === 'carga') return MonitorView.renderHtml();
  if (AppState.activeTab === 'relatorio') return ReportView.renderHtml();
  if (AppState.activeTab === 'relavaliacao') return AssessmentReportView.renderHtml();
  if (AppState.activeTab === 'avaliacao') return EvaluationView.renderHtml();
  if (AppState.activeTab === 'fisica') return PhysicalEvaluationView.renderHtml();
  if (AppState.activeTab === 'postural') return PosturalView.renderHtml();
  return '';
}

function exportSessionsCsv() {
  const sessions = AppState.data.sessions;
  if (!sessions.length) { Utils.toast('Nenhum registro para exportar ainda.', 'error'); return; }
  const header = 'Data;Tipo;Exercicio;Series;Repeticoes;Carga;Unidade;TempoMin;DistanciaKm;Velocidade;Inclinacao;Intervalo;FCAntes;FCMedia;FCFinal;FC1min;FC2min;Borg;Observacoes\n';
  const lines = sessions.map((s) => {
    const strength = isStrengthType(s.type);
    const v = (x) => (x == null ? '' : x);
    return [
      s.date,
      trainingTypeLabel(s.type, s.trainingTypeCustom),
      s.exerciseName,
      v(s.series),
      v(s.reps),
      v(s.load),
      strength ? v(s.unit) : '',
      strength ? '' : v(s.durationMinutes),
      v(s.distanceKm),
      v(s.speed),
      v(s.incline),
      s.rounds ? `${s.rounds}x ${fmtMmSs(s.t1Seconds)}/${fmtMmSs(s.t2Seconds)}` : '',
      v(s.hrBefore), v(s.hrAvg), v(s.hrEnd), v(s.hrRec1), v(s.hrRec2),
      v(s.borg),
      (s.notes || '').replace(/;/g, ','),
    ].join(';');
  });
  const csv = header + lines.join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const student = currentStudent();
  a.href = url;
  a.download = `registro_treino_${(student?.name || 'aluno').toLowerCase().replace(/\s+/g, '-')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function bindHeaderEvents() {
  Birthday.bindEvents();
  const selStudent = document.getElementById('mp-select-student');
  if (selStudent) selStudent.addEventListener('change', (e) => switchStudent(e.target.value));

  const addBtn = document.getElementById('mp-add-student');
  const newInput = document.getElementById('mp-new-student');
  if (addBtn) addBtn.addEventListener('click', () => addStudentQuick(newInput.value));
  if (newInput) newInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addStudentQuick(newInput.value); } });

  const exportBtn = document.getElementById('mp-export-csv');
  if (exportBtn) exportBtn.addEventListener('click', exportSessionsCsv);

  const exportBackupBtn = document.getElementById('mp-export-backup');
  if (exportBackupBtn) exportBackupBtn.addEventListener('click', () => BackupModule.exportBackup());

  document.getElementById('mp-update-btn')?.addEventListener('click', () => location.reload());

  const backupReminderBtn = document.getElementById('mp-backup-reminder-btn');
  if (backupReminderBtn) backupReminderBtn.addEventListener('click', () => BackupModule.exportBackup());

  const importBtn = document.getElementById('mp-import-backup');
  const importFile = document.getElementById('mp-import-file');
  if (importBtn) importBtn.addEventListener('click', () => importFile.click());
  if (importFile) importFile.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) BackupModule.importBackup(file);
  });

  const tabSelect = document.getElementById('mp-tab-select');
  if (tabSelect) tabSelect.addEventListener('change', () => { AppState.activeTab = tabSelect.value; render(); });

  const installBtn = document.getElementById('mp-install-btn');
  if (installBtn) {
    installBtn.hidden = !deferredInstallPrompt;
    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installBtn.hidden = true;
    });
  }
  updateConnectionBadge();
}

function updateConnectionBadge() {
  const badge = document.getElementById('mp-conn-status');
  if (!badge) return;
  const isOnline = navigator.onLine;
  badge.textContent = isOnline ? '● Online' : '● Offline — funcionando normalmente';
}

// Aviso de nova versão (v1.19.0): quando uma atualização é publicada, a janela aberta
// continua rodando o código antigo até ser recarregada. O app confere se há atualização
// sempre que volta a ficar visível e mostra um aviso para recarregar.
let updateReady = false;
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !updateReady) { updateReady = true; render(); }
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js').then((reg) => {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && reg && reg.update) reg.update().catch(() => {});
        });
      }).catch((err) => {
        console.warn('Falha ao registrar service worker:', err);
      });
    });
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const btn = document.getElementById('mp-install-btn');
  if (btn) btn.hidden = false;
});
window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  const btn = document.getElementById('mp-install-btn');
  if (btn) btn.hidden = true;
});
window.addEventListener('online', updateConnectionBadge);
window.addEventListener('offline', updateConnectionBadge);

window.AppShell = { render, guardedPut, setStorageWarning, exportSessionsCsv };

document.addEventListener('DOMContentLoaded', () => {
  registerServiceWorker();
  // Pede ao navegador para não apagar os dados do app quando faltar espaço (v1.19.1).
  StorageGuard.request();
  AutoBackup.init();
  stateInit();
});

// Carimbo de versão (verificação de integridade do app — ver app.js)
(window.MP_BUILD = window.MP_BUILD || {})['app.js'] = 'v1.25.1';
