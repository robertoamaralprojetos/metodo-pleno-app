// Camada de acesso ao IndexedDB — Método Pleno
// Banco 100% local no dispositivo. Nenhum dado sai do navegador.

const DB_NAME = 'metodoPlenoDB';
const DB_VERSION = 9;

const STORES = {
  students: 'students',
  lessonPlans: 'lessonPlans',
  sessions: 'sessions',
  functionalEvaluations: 'functionalEvaluations',
  payments: 'payments',
  cancellations: 'cancellations',
  physicalEvaluations: 'physicalEvaluations',
  dailySessionMeta: 'dailySessionMeta',
  appSettings: 'appSettings',
  workoutTemplates: 'workoutTemplates',
  oneRepMaxTests: 'oneRepMaxTests',
  trainingAdjustments: 'trainingAdjustments',
  checkins: 'checkins',
  posturalEvaluations: 'posturalEvaluations',
  periodizations: 'periodizations',
  studentFiles: 'studentFiles',
  reportHistory: 'reportHistory',
};

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORES.students)) {
        const s = db.createObjectStore(STORES.students, { keyPath: 'id' });
        s.createIndex('byName', 'name', { unique: false });
        s.createIndex('byActive', 'active', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.lessonPlans)) {
        const s = db.createObjectStore(STORES.lessonPlans, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
        s.createIndex('byStudentDate', ['studentId', 'date'], { unique: false });
        s.createIndex('byDate', 'date', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.sessions)) {
        const s = db.createObjectStore(STORES.sessions, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
        s.createIndex('byStudentDate', ['studentId', 'date'], { unique: false });
        s.createIndex('byDate', 'date', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.functionalEvaluations)) {
        const s = db.createObjectStore(STORES.functionalEvaluations, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
        s.createIndex('byStudentDate', ['studentId', 'date'], { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.payments)) {
        const s = db.createObjectStore(STORES.payments, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
        s.createIndex('byStudentDate', ['studentId', 'date'], { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.cancellations)) {
        const s = db.createObjectStore(STORES.cancellations, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
        s.createIndex('byStudentDate', ['studentId', 'date'], { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.physicalEvaluations)) {
        const s = db.createObjectStore(STORES.physicalEvaluations, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
        s.createIndex('byStudentDate', ['studentId', 'date'], { unique: false });
      }

      // Uma "ficha do dia" por aluno+data (id determinístico: studentId__data), guardando
      // o modo de Borg escolhido naquele dia (por exercício ou treino geral) e a nota geral.
      if (!db.objectStoreNames.contains(STORES.dailySessionMeta)) {
        const s = db.createObjectStore(STORES.dailySessionMeta, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
      }

      // Configurações globais do app (não por aluno) — regras de desmarcação, nome do
      // profissional no cabeçalho, etc. Registro único, id fixo 'global'.
      if (!db.objectStoreNames.contains(STORES.appSettings)) {
        db.createObjectStore(STORES.appSettings, { keyPath: 'id' });
      }

      // Fichas de treino (A a E): modelos de exercícios reutilizáveis por aluno, independentes
      // de data — editáveis a qualquer momento em Planejar Aula. Um registro por aluno+ficha
      // (id determinístico: studentId__ficha).
      if (!db.objectStoreNames.contains(STORES.workoutTemplates)) {
        const s = db.createObjectStore(STORES.workoutTemplates, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
      }

      // Testes de 1RM: histórico completo por aluno (um registro por teste realizado,
      // nunca sobrescreve o anterior — permite acompanhar evolução de força ao longo do tempo).
      if (!db.objectStoreNames.contains(STORES.oneRepMaxTests)) {
        const s = db.createObjectStore(STORES.oneRepMaxTests, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
        s.createIndex('byStudentDate', ['studentId', 'data'], { unique: false });
      }

      // Ajustes de treino (reps/séries/descanso/carga) feitos antes da data de revisão da
      // ficha: histórico completo por aluno, para rastrear a hierarquia de progressão.
      if (!db.objectStoreNames.contains(STORES.trainingAdjustments)) {
        const s = db.createObjectStore(STORES.trainingAdjustments, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
        s.createIndex('byStudentDate', ['studentId', 'data'], { unique: false });
      }

      // v7 — Check-in pré-aula (sono, dor, disposição): um registro por aluno+data
      // (id determinístico: studentId__data), refeito se o personal editar no mesmo dia.
      if (!db.objectStoreNames.contains(STORES.checkins)) {
        const s = db.createObjectStore(STORES.checkins, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
        s.createIndex('byStudentDate', ['studentId', 'date'], { unique: false });
      }

      // v7 — Avaliação Postural (etapa futura): criada já agora para evitar um novo upgrade
      // do banco depois. Fica vazia até a aba ser construída.
      if (!db.objectStoreNames.contains(STORES.posturalEvaluations)) {
        const s = db.createObjectStore(STORES.posturalEvaluations, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
        s.createIndex('byStudentDate', ['studentId', 'date'], { unique: false });
      }

      // v7 — Periodização sugerida/aceita pelo personal (etapa futura), idem acima.
      if (!db.objectStoreNames.contains(STORES.periodizations)) {
        const s = db.createObjectStore(STORES.periodizations, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
      }

      // v8 — Documentos assinados anexados ao aluno (PDF/foto). Conteúdo aqui; metadados em student.docFiles.
      if (!db.objectStoreNames.contains(STORES.studentFiles)) {
        const s = db.createObjectStore(STORES.studentFiles, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
      }

      // v9 — Histórico de relatórios gerados (cópia fiel de cada relatório de evolução/avaliação
      // impresso, compartilhado ou copiado), na pasta do aluno.
      if (!db.objectStoreNames.contains(STORES.reportHistory)) {
        const s = db.createObjectStore(STORES.reportHistory, { keyPath: 'id' });
        s.createIndex('byStudent', 'studentId', { unique: false });
      }
    };

    req.onsuccess = (event) => {
      const db = event.target.result;
      // Se uma versão futura do app precisar atualizar o banco enquanto esta aba estiver
      // aberta, libera a conexão em vez de travar o upgrade.
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = (event) => reject(event.target.error);
    // Upgrade travado por outra aba/janela do app ainda aberta com a versão antiga.
    req.onblocked = () => {
      const box = document.getElementById('mp-loading');
      if (box) box.textContent = 'Atualização pendente: feche as outras abas ou janelas do Método Pleno e recarregue esta página.';
    };
  });
  return dbPromise;
}

function tx(storeName, mode = 'readonly') {
  return openDB().then((db) => db.transaction(storeName, mode).objectStore(storeName));
}

function promisifyRequest(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const DB = {
  STORES,

  async put(storeName, value) {
    const store = await tx(storeName, 'readwrite');
    await promisifyRequest(store.put(value));
    return value;
  },

  async get(storeName, key) {
    const store = await tx(storeName, 'readonly');
    return promisifyRequest(store.get(key));
  },

  async delete(storeName, key) {
    const store = await tx(storeName, 'readwrite');
    return promisifyRequest(store.delete(key));
  },

  async getAll(storeName) {
    const store = await tx(storeName, 'readonly');
    return promisifyRequest(store.getAll());
  },

  async getAllByIndex(storeName, indexName, query) {
    const store = await tx(storeName, 'readonly');
    const index = store.index(indexName);
    return promisifyRequest(index.getAll(query));
  },

  async clear(storeName) {
    const store = await tx(storeName, 'readwrite');
    return promisifyRequest(store.clear());
  },

  async exportAll() {
    const data = { version: DB_VERSION, exportedAt: new Date().toISOString() };
    for (const key of Object.values(STORES)) {
      data[key] = await this.getAll(key);
    }
    return data;
  },

  async importAll(data) {
    for (const key of Object.values(STORES)) {
      if (!Array.isArray(data[key])) continue;
      await this.clear(key);
      const store = await tx(key, 'readwrite');
      for (const item of data[key]) {
        store.put(item);
      }
    }
  },
};

function uuid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

window.DB = DB;
window.dbUuid = uuid;

// Carimbo de versão (verificação de integridade do app — ver app.js)
(window.MP_BUILD = window.MP_BUILD || {})['db.js'] = 'v1.25.1';
