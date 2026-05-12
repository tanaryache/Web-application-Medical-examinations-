const form = document.getElementById('authForm');

function getSession() {
  try {
    const raw = localStorage.getItem('medosmotr.session');
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return null;
    return s;
  } catch {
    return null;
  }
}

function getSessionBranchIdOrAll() {
  const s = getSession();
  const v = s && typeof s.branchId === 'string' ? s.branchId : 'all';
  return v && String(v).trim() ? String(v).trim() : 'all';
}

function getSessionUserId() {
  const s = getSession();
  const v = s && typeof s.userId === 'string' ? s.userId : '';
  return v && String(v).trim() ? String(v).trim() : '';
}

function getMedosmotrApiBase() {
  const raw =
    (typeof window !== 'undefined' && window.MEDOSMOTR_API_BASE) ||
    'http://localhost:3000';
  return String(raw).replace(/\/$/, '');
}

/** false только если в index.html задано MEDOSMOTR_USE_API = false */
function catalogApiEnabled() {
  return typeof window !== 'undefined' && window.MEDOSMOTR_USE_API !== false;
}

const screenAuth = document.getElementById('screenAuth');
const screenDashboard = document.getElementById('screenDashboard');
const authFormError = document.getElementById('authFormError');

function setAuthError(message) {
  if (!authFormError) return;
  if (!message) {
    authFormError.textContent = '';
    authFormError.classList.add('isHidden');
    return;
  }
  authFormError.textContent = message;
  authFormError.classList.remove('isHidden');
}

function showDashboard() {
  setAuthError('');
  screenAuth?.classList.add('isHidden');
  screenDashboard?.classList.remove('isHidden');
  void loadDictionariesFromApi();
}

/** Локальная проверка без API (те же пары, что в seed_full_demo.sql). */
function tryLocalDemoLogin(login, password) {
  const pairs = [
    ['admin', 'admin'],
    ['nurse', 'nurse'],
  ];
  const ok = pairs.some(([u, p]) => u === login && p === password);
  if (!ok) return null;
  const role = 'nurse_head';
  const fullName =
    login === 'admin' ? 'Администратор (демо)' : 'Заведующий кабинетом (демо)';
  return { id: '0', login, role, fullName };
}

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  setAuthError('');

  const data = new FormData(form);
  const login = String(data.get('login') ?? '').trim();
  const password = String(data.get('password') ?? '');

  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn instanceof HTMLButtonElement) submitBtn.disabled = true;

  try {
    if (catalogApiEnabled()) {
      const base = getMedosmotrApiBase();
      const res = await fetch(`${base}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, password }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(
          typeof j?.error === 'string'
            ? j.error
            : 'Не удалось войти. Проверьте логин, пароль и что запущен backend.'
        );
        return;
      }
      const user = j?.user;
      if (!user?.login) {
        setAuthError('Некорректный ответ сервера.');
        return;
      }
      localStorage.setItem(
        'medosmotr.session',
        JSON.stringify({
          login: user.login,
          role: user.role ?? 'nurse_head',
          branchId:
            typeof user.allowedBranchCode === 'string' && user.allowedBranchCode.trim()
              ? user.allowedBranchCode.trim()
              : 'all',
          fullName: user.fullName ?? '',
          userId: user.id ?? '',
          createdAt: new Date().toISOString(),
        })
      );
      showDashboard();
      return;
    }

    const localUser = tryLocalDemoLogin(login, password);
    if (!localUser) {
      setAuthError(
        'С выключенным API допустимы только пары admin/admin и nurse/nurse (как в демо).'
      );
      return;
    }
    localStorage.setItem(
      'medosmotr.session',
      JSON.stringify({
        login: localUser.login,
        role: localUser.role,
        branchId: 'all',
        fullName: localUser.fullName,
        userId: localUser.id,
        createdAt: new Date().toISOString(),
      })
    );
    showDashboard();
  } catch {
    setAuthError('Нет связи с сервером. Запустите backend (npm start в папке backend).');
  } finally {
    if (submitBtn instanceof HTMLButtonElement) submitBtn.disabled = false;
  }
});

document.addEventListener('change', (e) => {
  const target = e.target;
  if (!(target instanceof HTMLInputElement)) return;
  if (!target.classList.contains('chkInput')) return;

  const table = target.closest('table');
  if (!table) return;

  const tableBlock = table.closest('.tableBlock');
  const tableBlocks = Array.from(
    document.querySelectorAll('.tablesCardInner .tableBlock')
  );
  const isTable1 = tableBlocks[0] && tableBlock === tableBlocks[0];
  const isTable2 = tableBlocks[1] && tableBlock === tableBlocks[1];
  const volumeBadge = isTable1
    ? tableBlock?.querySelector('.tableVolumeBadge')
    : null;

  const rowCheckboxes = table.querySelectorAll(
    'tbody .chkInput:not(.chkInputSelectAll)'
  );
  const selectAll = table.querySelector('.chkInputSelectAll');
  if (!(selectAll instanceof HTMLInputElement)) return;

  const updateVolumeBadge = () => {
    if (!volumeBadge) return;
    const count = Array.from(rowCheckboxes).filter(
      (cb) => cb instanceof HTMLInputElement && cb.checked
    ).length;
    const total = rowCheckboxes.length;
    volumeBadge.textContent = `В списке: ${total}. Объём выборки: ${count}`;
  };

  if (target.classList.contains('chkInputSelectAll')) {
    rowCheckboxes.forEach((cb) => {
      if (cb instanceof HTMLInputElement) cb.checked = target.checked;
    });
    // Подсветка строк после "выбрать всё"
    Array.from(table.querySelectorAll('tbody tr')).forEach((tr) => {
      const cb = tr.querySelector(
        'input.chkInput:not(.chkInputSelectAll)'
      );
      if (cb instanceof HTMLInputElement) {
        tr.classList.toggle('isSelected', cb.checked);
      }
    });
    updateVolumeBadge();
    if (isTable1) {
      void syncCatalogPatientSelectionFromTable1(table);
    }
    return;
  }

  const allChecked =
    rowCheckboxes.length > 0 &&
    Array.from(rowCheckboxes).every(
      (cb) => cb instanceof HTMLInputElement && cb.checked
    );
  selectAll.checked = allChecked;

  // Подсветка выбранной строки
  Array.from(table.querySelectorAll('tbody tr')).forEach((tr) => {
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    if (cb instanceof HTMLInputElement) {
      tr.classList.toggle('isSelected', cb.checked);
    }
  });

  updateVolumeBadge();

  // Главная: одна выбранная строка в табл. 1 → осмотры и история этого сотрудника в табл. 2–3
  if (isTable1) {
    void syncCatalogPatientSelectionFromTable1(table);
  }
  if (isTable2) {
    void syncCatalogExamSelectionFromTable2(table);
  }
});

const sidebarSettingsBtn = document.querySelector('.sidebarSettingsBtn');
const mainSettingsModal = document.getElementById('mainSettingsModal');
const openMainSettingsModal = () => {
  if (!mainSettingsModal) return;
  const cardEl = mainSettingsModal.querySelector('.selectionModalCard');
  if (cardEl) cardEl.style.transform = '';
  mainSettingsModal.classList.remove('isHidden');
};
const closeMainSettingsModal = () => {
  if (!mainSettingsModal) return;
  mainSettingsModal.classList.add('isHidden');
};

if (sidebarSettingsBtn) {
  sidebarSettingsBtn.addEventListener('click', (e) => {
    e.preventDefault();
    openMainSettingsModal();
  });
}

if (mainSettingsModal) {
  mainSettingsModal
    .querySelectorAll('[data-main-settings-close]')
    .forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        closeMainSettingsModal();
      });
    });

  const mainSettingsOkBtn = document.getElementById('mainSettingsOkBtn');
  if (mainSettingsOkBtn) {
    mainSettingsOkBtn.addEventListener('click', () => {
      closeMainSettingsModal();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMainSettingsModal();
  });
}

// Каталог в сайдбаре (выпадающий список)
const sidebarCatalogContainer = document.querySelector(
  '.sidebarCatalogContainer'
);
const sidebarCatalogBtn = document.querySelector('.sidebarCatalogBtn');
const sidebarCatalogDropdown = document.querySelector('.sidebarCatalogDropdown');
const sidebarCatalogDropdownTypes = document.getElementById(
  'sidebarCatalogDropdownTypes'
);
const sidebarCatalogDropdownVaccines = document.getElementById(
  'sidebarCatalogDropdownVaccines'
);
const sidebarCatalogDropdownReasons = document.getElementById(
  'sidebarCatalogDropdownReasons'
);
const sidebarCatalogDropdownPositions = document.getElementById(
  'sidebarCatalogDropdownPositions'
);
let currentTypesDictLeafKey = 'types_pretrip';
/** Откуда открыли «Добавление» (для записи в словарь типов только source === 'types'). */
let lastTypesAddModalSource = 'types';

/**
 * Единый справочник типов медосмотра: страница «Типы медосмотров» и модалка «Тип медосмотра».
 * Меняйте здесь или через push/splice — затем вызывайте rebuildHistoryTypeDictDataRowsFromStore().
 */
const TYPES_DICT_DATA = {
  types_pretrip: [
    ['ГЕПАТИТ B', 'ПРИВИВКИ ПРОТИВ ГЕПАТИТА B'],
    ['ГРИПП', 'ПРИВИВКИ ПРОТИВ ГРИППА'],
    ['КОРЬ', 'ПРИВИВКИ ПРОТИВ КОРИ'],
    ['COVID', 'ПРИВИВКИ ПРОТИВ COVID'],
    ['ДИФТЕРИЯ', 'ПРИВИВКИ ПРОТИВ ДИФТЕРИИ,КОКЛЮША'],
    ['КЛЕЩЕВОЙ ЭНЦЕФАЛИТ', 'ПРИВИВКИ ПРОТИВ КЛЕЩЕВОГО ЭНЦЕФАЛИТА'],
    ['ГЕПАТИТ А', 'ПРИВИВКИ ПРОТИВ ГЕПАТИТА А'],
    ['ПАРОТИТ', 'ПРИВИВКИ ПРОТИВ ЭПИДЕМИЧЕСКОГО ПАРОТИТА'],
    ['КРАСНУХА', 'ПРИВИВКИ ПРОТИВ КРАСНУХИ'],
    ['ВЕТРЯНАЯ ОСПА', 'ПРИВИВКИ ПРОТИВ ВЕТРЯНОЙ ОСПЫ'],
    ['ПНЕВМОНИЯ', 'ПРИВИВКИ ПРОТИВ ПНЕВМОКОККОВАЯ'],
    ['БЦЖ', 'ПРИВИВКА БЦЖ'],
  ],
  types_vaccination: [
    ['ПРОФОСМОТР', 'ПРОФОСМОТР'],
    ['РЕНТГЕНОГРАФИЯ', 'РЕНТГЕНОГРАФИЯ ЛЕГКИХ'],
    ['КРОВЬ НА ГЕПАТИТ С', 'КРОВЬ НА ГЕПАТИТ С'],
    ['КРОВЬ НА ГЕПАТИТ В', 'КРОВЬ НА ГЕПАТИТ В'],
    ['КРОВЬ НА ВИЧ', 'КРОВЬ НА ВИЧ'],
    ['ДЕРМАТОВЕНЕРОЛОГ', 'ДЕРМАТОВЕНЕРОЛОГ'],
    ['КАЛ НА Я/ГЛ', 'КАЛ НА ЯЙЦА ГЕЛЬМИНТОВ'],
    ['ЭКГ', 'ЭЛЕКТРОКАРДИОГРАФИЯ'],
  ],
};

/**
 * Справочник «Причины непривитости»: блок #reasonsDictTableBlock и модалка #procedureReasonDictModal.
 * После изменений массива вызывайте syncReasonsDictGridFromStore() (и при открытой модалке — rebuildProcedureReasonDictModalRows).
 */
const REASONS_DICT_DATA = [
  ['Медотвод', 'Медицинский отвод'],
  ['ОТКАЗ', 'Отказ от прививки'],
  ['ВОЗР', 'Возрастные противопоказания'],
  ['ВРЕМ', 'Временные противопоказания'],
  ['РЕАК', 'Поствакцинальная реакция'],
  ['АНТИТ', 'Наличие защитного уровня антител'],
];

/**
 * Справочник «Виды прививок»: #vaccineKindsDictTableBlock и #historyVaccineKindDictModal.
 */
const VACCINE_KINDS_DICT_DATA = [
  ['RV', 'RV'],
  ['V1', 'V1'],
  ['V2', 'V2'],
  ['V3', 'V3'],
  ['Кровь на АТ', 'Кровь на АТ'],
  ['АКДС', 'АКДС (дифтерия, столбняк, коклюш)'],
  ['ИПВ', 'Инактивированная полиомиелитная вакцина'],
];

/**
 * Справочник «Должности»: #positionsDictTableBlock.
 */
const POSITIONS_DICT_DATA = [
  ['ВРЧ', 'Врач-стоматолог'],
  ['ВРЧ_ТЕР', 'Врач-стоматолог-терапевт'],
  ['ВРЧ_ХИР', 'Врач-стоматолог-хирург'],
  ['ВРЧ_ОРТ', 'Врач-ортодонт'],
  ['ВРЧ_ПАР', 'Врач-пародонтолог'],
  ['ВРЧ_ДЕТ', 'Врач-стоматолог детский'],
  ['ВРЧ_ОРТОП', 'Врач-ортопед'],
  ['ЗУБ_ТЕХ', 'Зубной техник'],
  ['МСС', 'Медицинская сестра стоматологического кабинета'],
  ['СС', 'Старшая медицинская сестра'],
  ['САН', 'Санитарка стоматологического кабинета'],
  ['РЕГ', 'Регистратор'],
  ['АДМ', 'Администратор стоматологии'],
  ['ЗАВ_ОТД', 'Заведующий стоматологическим отделением'],
];

/** Ключ каталога сайдбара → data-group в модалке (папки «Вакцинация» / «Профосмотр»). */
const TYPES_KEY_TO_MODAL_GROUP = {
  types_pretrip: 'vaccination',
  types_vaccination: 'pretrip',
};

const TYPES_LEAF_KEYS = ['types_pretrip', 'types_vaccination'];
/** Минимум строк в таблицах словарей на странице (таблица не сжимается до числа записей). */
const DICT_GRID_MIN_ROWS = 15;
const DICT_OVERRIDES_STORAGE_KEY = 'medosmotr.dictOverrides';

/** Полные строки словаря типов по листу каталога (иначе — TYPES_DICT_DATA). */
const dictTypesRowsOverrideByKey = Object.create(null);
/** Переопределение списков 2-колоночных словарей (иначе — константы в коде). */
let dictVaccineKindsRowsOverride;
let dictReasonsRowsOverride;
let dictPositionsRowsOverride;

function normalizeDictRow2(row) {
  if (!Array.isArray(row)) return ['', ''];
  return [String(row[0] ?? ''), String(row[1] ?? '')];
}

function getTypesRowsData(key) {
  const ov = dictTypesRowsOverrideByKey[key];
  if (Array.isArray(ov)) return ov;
  return TYPES_DICT_DATA[key] || [];
}

function getVaccineKindsRowsData() {
  if (Array.isArray(dictVaccineKindsRowsOverride)) {
    return dictVaccineKindsRowsOverride;
  }
  return VACCINE_KINDS_DICT_DATA;
}

function getReasonsRowsData() {
  if (Array.isArray(dictReasonsRowsOverride)) return dictReasonsRowsOverride;
  return REASONS_DICT_DATA;
}

function getPositionsRowsData() {
  if (Array.isArray(dictPositionsRowsOverride)) return dictPositionsRowsOverride;
  return POSITIONS_DICT_DATA;
}

function persistDictOverridesToStorage() {
  try {
    const out = { types: {} };
    let has = false;
    for (const k of TYPES_LEAF_KEYS) {
      if (Array.isArray(dictTypesRowsOverrideByKey[k])) {
        out.types[k] = dictTypesRowsOverrideByKey[k].map((r) => [...r]);
        has = true;
      }
    }
    if (Object.keys(out.types).length === 0) delete out.types;
    if (Array.isArray(dictVaccineKindsRowsOverride)) {
      out.vaccineKinds = dictVaccineKindsRowsOverride.map((r) => [...r]);
      has = true;
    }
    if (Array.isArray(dictReasonsRowsOverride)) {
      out.reasons = dictReasonsRowsOverride.map((r) => [...r]);
      has = true;
    }
    if (Array.isArray(dictPositionsRowsOverride)) {
      out.positions = dictPositionsRowsOverride.map((r) => [...r]);
      has = true;
    }
    if (!has) {
      localStorage.removeItem(DICT_OVERRIDES_STORAGE_KEY);
    } else {
      localStorage.setItem(DICT_OVERRIDES_STORAGE_KEY, JSON.stringify(out));
    }
  } catch {
    /* ignore */
  }
}

function loadDictOverridesFromStorage() {
  try {
    const raw = localStorage.getItem(DICT_OVERRIDES_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return;
    if (parsed.types && typeof parsed.types === 'object') {
      for (const k of TYPES_LEAF_KEYS) {
        delete dictTypesRowsOverrideByKey[k];
      }
      for (const k of Object.keys(parsed.types)) {
        if (!TYPES_LEAF_KEYS.includes(k)) continue;
        const rows = parsed.types[k];
        if (!Array.isArray(rows)) continue;
        dictTypesRowsOverrideByKey[k] = rows
          .filter((r) => Array.isArray(r))
          .map((r) => r.slice(0, 2).map((c) => String(c ?? '')));
      }
    }
    if (Array.isArray(parsed.vaccineKinds)) {
      dictVaccineKindsRowsOverride = parsed.vaccineKinds
        .filter((r) => Array.isArray(r))
        .map((r) => r.slice(0, 2).map((c) => String(c ?? '')));
    }
    if (Array.isArray(parsed.reasons)) {
      dictReasonsRowsOverride = parsed.reasons
        .filter((r) => Array.isArray(r))
        .map((r) => r.slice(0, 2).map((c) => String(c ?? '')));
    }
    if (Array.isArray(parsed.positions)) {
      dictPositionsRowsOverride = parsed.positions
        .filter((r) => Array.isArray(r))
        .map((r) => r.slice(0, 2).map((c) => String(c ?? '')));
    }
  } catch {
    /* ignore */
  }
}

loadDictOverridesFromStorage();

/** Очистить ячейки таблицы словаря, оставить DICT_GRID_MIN_ROWS пустых строк. */
function clearDict2ColGridByBlockId(blockId) {
  const tbody = document
    .getElementById(blockId)
    ?.querySelector('.gridTable tbody');
  if (!tbody) return;
  let trList = Array.from(tbody.querySelectorAll('tr'));
  if (!trList.length) return;
  const templateRow = trList[0];
  while (trList.length > DICT_GRID_MIN_ROWS) {
    trList.pop()?.remove();
    trList = Array.from(tbody.querySelectorAll('tr'));
  }
  while (trList.length < DICT_GRID_MIN_ROWS) {
    const newRow = templateRow.cloneNode(true);
    newRow.querySelectorAll('td').forEach((td, idx) => {
      if (idx > 0) td.textContent = '';
    });
    newRow.querySelectorAll('input.chkInput').forEach((input) => {
      if (input instanceof HTMLInputElement) input.checked = false;
    });
    tbody.appendChild(newRow);
    trList = Array.from(tbody.querySelectorAll('tr'));
  }
  trList.forEach((tr) => {
    const tds = tr.querySelectorAll('td');
    if (tds[1]) tds[1].textContent = '';
    if (tds[2]) tds[2].textContent = '';
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    if (cb instanceof HTMLInputElement) cb.checked = false;
  });
  const table = tbody.closest('table');
  const sa = table?.querySelector('thead .chkInputSelectAll');
  if (sa instanceof HTMLInputElement) sa.checked = false;
}

function uncheckSidebarCatalogLeaf(dropdownId, dataKey) {
  const dd = document.getElementById(dropdownId);
  const inp = dd?.querySelector(`[data-key="${dataKey}"] input.chkInput`);
  if (inp instanceof HTMLInputElement) inp.checked = false;
}

/**
 * После входа подтягивает словари из backend (таблицы dict_* в PostgreSQL).
 * При ошибке API остаются данные из localStorage или констант в коде.
 */
async function loadDictionariesFromApi() {
  if (typeof window !== 'undefined' && window.MEDOSMOTR_USE_API === false) {
    return;
  }
  try {
    const baseRaw =
      (typeof window !== 'undefined' && window.MEDOSMOTR_API_BASE) ||
      'http://localhost:3000';
    const base = String(baseRaw).replace(/\/$/, '');
    const res = await fetch(`${base}/api/dictionaries`);
    if (!res.ok) return;
    const j = await res.json();
    if (!j || typeof j !== 'object') return;

    const norm = (arr) =>
      Array.isArray(arr)
        ? arr
            .filter((r) => Array.isArray(r))
            .map((r) => normalizeDictRow2(r))
        : [];

    if (Array.isArray(j.typesPretrip)) {
      dictTypesRowsOverrideByKey.types_pretrip = norm(j.typesPretrip);
    }
    if (Array.isArray(j.typesVaccination)) {
      dictTypesRowsOverrideByKey.types_vaccination = norm(j.typesVaccination);
    }
    if (Array.isArray(j.vaccineKinds)) {
      dictVaccineKindsRowsOverride = norm(j.vaccineKinds);
    }
    if (Array.isArray(j.reasons)) {
      dictReasonsRowsOverride = norm(j.reasons);
    }
    if (Array.isArray(j.positions)) {
      dictPositionsRowsOverride = norm(j.positions);
    }

    persistDictOverridesToStorage();

    // Таблицы на страницах словарей не заполняем автоматически — только после выбора папки в каталоге.
    rebuildHistoryTypeDictDataRowsFromStore();
    rebuildProcedureReasonDictModalRows();
    rebuildHistoryVaccineKindDictModalRows();
    rebuildSelectionPositionDictModalRows();
  } catch {
    /* API недоступен — оставляем встроенные / localStorage */
  }
}

/** Сохранение новой строки справочника в PostgreSQL (POST /api/dictionaries). */
async function apiPostDictionaryRow(type, mnemonic, title) {
  const res = await fetch(`${getMedosmotrApiBase()}/api/dictionaries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, mnemonic, title }),
  });
  const text = await res.text();
  let j = null;
  try {
    j = text ? JSON.parse(text) : null;
  } catch {
    /* не JSON */
  }
  if (!res.ok) {
    throw new Error((j && j.error) || text || res.statusText);
  }
  return j;
}

/** Удаление строки справочника в PostgreSQL (DELETE /api/dictionaries). */
async function apiDeleteDictionaryRow(type, mnemonic) {
  const res = await fetch(`${getMedosmotrApiBase()}/api/dictionaries`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, mnemonic }),
  });
  const text = await res.text();
  let j = null;
  try {
    j = text ? JSON.parse(text) : null;
  } catch {
    /* не JSON */
  }
  if (!res.ok) {
    throw new Error((j && j.error) || text || res.statusText);
  }
  return j;
}

function snapshotDict2ColFromDom(tbody) {
  if (!tbody) return [];
  return Array.from(tbody.querySelectorAll('tr')).map((tr) => {
    const tds = tr.querySelectorAll('td');
    return [
      (tds[1]?.textContent ?? '').trim(),
      (tds[2]?.textContent ?? '').trim(),
    ];
  });
}

function clearDict2ColRowCells(tr) {
  if (!tr) return;
  const tds = tr.querySelectorAll('td');
  if (tds[1]) tds[1].textContent = '';
  if (tds[2]) tds[2].textContent = '';
  const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
  if (cb instanceof HTMLInputElement) cb.checked = false;
}

/** Пересобирает tbody словарной таблицы (мнемокод + наименование). */
function rebuildDict2ColTbody(tbody, rows) {
  if (!tbody) return;
  let data = Array.isArray(rows)
    ? rows.map((r) => normalizeDictRow2(r))
    : [];
  const rowCount = Math.max(data.length, DICT_GRID_MIN_ROWS);
  const trListInit = Array.from(tbody.querySelectorAll('tr'));
  const templateRow = trListInit[0];
  if (!templateRow) return;

  let trList = Array.from(tbody.querySelectorAll('tr'));
  while (trList.length > rowCount) {
    trList.pop()?.remove();
    trList = Array.from(tbody.querySelectorAll('tr'));
  }
  while (trList.length < rowCount) {
    const newRow = templateRow.cloneNode(true);
    newRow.querySelectorAll('input.chkInput').forEach((input) => {
      if (input instanceof HTMLInputElement) input.checked = false;
    });
    tbody.appendChild(newRow);
    trList = Array.from(tbody.querySelectorAll('tr'));
  }

  trList = Array.from(tbody.querySelectorAll('tr'));
  trList.forEach((tr, rowIdx) => {
    const rowData = data[rowIdx] || ['', ''];
    const tds = tr.querySelectorAll('td');
    if (tds[1]) tds[1].textContent = rowData[0];
    if (tds[2]) tds[2].textContent = rowData[1];
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    if (cb instanceof HTMLInputElement) cb.checked = false;
  });
}

function ensureTypesOverrideCopy(key) {
  if (!Array.isArray(dictTypesRowsOverrideByKey[key])) {
    dictTypesRowsOverrideByKey[key] = (TYPES_DICT_DATA[key] || []).map((r) =>
      normalizeDictRow2(r)
    );
  }
}

/** Какая папка «Профосмотр» / «Вакцинация» реально отмечена в каталоге (источник истины для БД). */
function getActiveTypesLeafKeyFromTypesSidebar() {
  const dd = document.getElementById('sidebarCatalogDropdownTypes');
  for (const k of TYPES_LEAF_KEYS) {
    const inp = dd?.querySelector(`[data-key="${k}"] input.chkInput`);
    if (inp instanceof HTMLInputElement && inp.checked) {
      return k;
    }
  }
  return null;
}

async function deleteSelectedTypesDictRows() {
  const block = document.getElementById('typesDictTableBlock');
  const tbody = block?.querySelector('.gridTable tbody');
  if (!tbody) return;
  const activeKey = getActiveTypesLeafKeyFromTypesSidebar();
  if (!activeKey) {
    alert('Выберите в каталоге папку «Профосмотр» или «Вакцинация».');
    return;
  }

  const rows = Array.from(tbody.querySelectorAll('tr'));
  const selectedDomIndices = [];
  rows.forEach((tr, idx) => {
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    if (cb instanceof HTMLInputElement && cb.checked) selectedDomIndices.push(idx);
  });
  if (selectedDomIndices.length === 0) {
    alert('Отметьте чекбокс у строки, которую нужно удалить.');
    return;
  }

  // Сначала пытаемся удалить из БД (если включен API), затем обновляем словари из API.
  const mnemonicsToDelete = selectedDomIndices
    .map((i) => {
      const tds = rows[i]?.querySelectorAll('td');
      return String(tds?.[1]?.textContent ?? '').trim();
    })
    .filter((m) => m);
  if (
    mnemonicsToDelete.length > 0 &&
    typeof window !== 'undefined' &&
    window.MEDOSMOTR_USE_API !== false
  ) {
    try {
      await Promise.all(
        mnemonicsToDelete.map((m) => apiDeleteDictionaryRow(activeKey, m))
      );
      await loadDictionariesFromApi();
      refreshDictionaryPageGridsAfterApiLoad();
      return;
    } catch (e) {
      alert(`Не удалось удалить строку из БД: ${String(e?.message || e)}`);
      // Падаем в локальное удаление (localStorage) как резервный вариант.
    }
  }

  const toRemove = [...selectedDomIndices]
    .sort((a, b) => b - a)
    .map((i) => rows[i])
    .filter(Boolean);
  for (const tr of toRemove) {
    const trList = Array.from(tbody.querySelectorAll('tr'));
    if (!tr.parentElement || tr.parentElement !== tbody) continue;
    if (trList.length <= 1) {
      clearDict2ColRowCells(trList[0]);
      break;
    }
    tr.remove();
  }

  let snap = snapshotDict2ColFromDom(tbody);
  if (snap.length === 0) snap = [['', '']];
  dictTypesRowsOverrideByKey[activeKey] = snap;
  currentTypesDictLeafKey = activeKey;
  rebuildDict2ColTbody(tbody, snap);
  rebuildHistoryTypeDictDataRowsFromStore();
  const historyTypeDictModalEl = document.getElementById('historyTypeDictModal');
  if (
    historyTypeDictModalEl &&
    !historyTypeDictModalEl.classList.contains('isHidden')
  ) {
    afterHistoryTypeDictRebuild();
  }
  persistDictOverridesToStorage();
}

async function deleteSelectedVaccineKindsDictRows() {
  const rootChk = document
    .getElementById('sidebarCatalogDropdownVaccines')
    ?.querySelector('[data-key="vaccines_root"] input.chkInput');
  if (!(rootChk instanceof HTMLInputElement) || !rootChk.checked) {
    alert('Включите в каталоге корень «(ЕК) Виды прививок».');
    return;
  }
  const block = document.getElementById('vaccineKindsDictTableBlock');
  const tbody = block?.querySelector('.gridTable tbody');
  if (!tbody) return;

  const rows = Array.from(tbody.querySelectorAll('tr'));
  const selectedDomIndices = [];
  rows.forEach((tr, idx) => {
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    if (cb instanceof HTMLInputElement && cb.checked) selectedDomIndices.push(idx);
  });
  if (selectedDomIndices.length === 0) {
    alert('Отметьте чекбокс у строки, которую нужно удалить.');
    return;
  }

  const mnemonicsToDelete = selectedDomIndices
    .map((i) => {
      const tds = rows[i]?.querySelectorAll('td');
      return String(tds?.[1]?.textContent ?? '').trim();
    })
    .filter((m) => m);
  if (
    mnemonicsToDelete.length > 0 &&
    typeof window !== 'undefined' &&
    window.MEDOSMOTR_USE_API !== false
  ) {
    try {
      await Promise.all(
        mnemonicsToDelete.map((m) => apiDeleteDictionaryRow('vaccine_kind', m))
      );
      await loadDictionariesFromApi();
      refreshDictionaryPageGridsAfterApiLoad();
      return;
    } catch (e) {
      alert(`Не удалось удалить строку из БД: ${String(e?.message || e)}`);
    }
  }

  const toRemove = [...selectedDomIndices]
    .sort((a, b) => b - a)
    .map((i) => rows[i])
    .filter(Boolean);
  for (const tr of toRemove) {
    const trList = Array.from(tbody.querySelectorAll('tr'));
    if (!tr.parentElement || tr.parentElement !== tbody) continue;
    if (trList.length <= 1) {
      clearDict2ColRowCells(trList[0]);
      break;
    }
    tr.remove();
  }

  let snap = snapshotDict2ColFromDom(tbody);
  if (snap.length === 0) snap = [['', '']];
  dictVaccineKindsRowsOverride = snap;
  rebuildDict2ColTbody(tbody, snap);
  rebuildHistoryVaccineKindDictModalRows();
  persistDictOverridesToStorage();
}

async function deleteSelectedReasonsDictRows() {
  const rootChk = document
    .getElementById('sidebarCatalogDropdownReasons')
    ?.querySelector('[data-key="reasons_root"] input.chkInput');
  if (!(rootChk instanceof HTMLInputElement) || !rootChk.checked) {
    alert('Включите в каталоге корень «(ЕК) Причины непривитости».');
    return;
  }
  const block = document.getElementById('reasonsDictTableBlock');
  const tbody = block?.querySelector('.gridTable tbody');
  if (!tbody) return;

  const rows = Array.from(tbody.querySelectorAll('tr'));
  const selectedDomIndices = [];
  rows.forEach((tr, idx) => {
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    if (cb instanceof HTMLInputElement && cb.checked) selectedDomIndices.push(idx);
  });
  if (selectedDomIndices.length === 0) {
    alert('Отметьте чекбокс у строки, которую нужно удалить.');
    return;
  }

  const mnemonicsToDelete = selectedDomIndices
    .map((i) => {
      const tds = rows[i]?.querySelectorAll('td');
      return String(tds?.[1]?.textContent ?? '').trim();
    })
    .filter((m) => m);
  if (
    mnemonicsToDelete.length > 0 &&
    typeof window !== 'undefined' &&
    window.MEDOSMOTR_USE_API !== false
  ) {
    try {
      await Promise.all(
        mnemonicsToDelete.map((m) =>
          apiDeleteDictionaryRow('non_vaccine_reason', m)
        )
      );
      await loadDictionariesFromApi();
      refreshDictionaryPageGridsAfterApiLoad();
      return;
    } catch (e) {
      alert(`Не удалось удалить строку из БД: ${String(e?.message || e)}`);
    }
  }

  const toRemove = [...selectedDomIndices]
    .sort((a, b) => b - a)
    .map((i) => rows[i])
    .filter(Boolean);
  for (const tr of toRemove) {
    const trList = Array.from(tbody.querySelectorAll('tr'));
    if (!tr.parentElement || tr.parentElement !== tbody) continue;
    if (trList.length <= 1) {
      clearDict2ColRowCells(trList[0]);
      break;
    }
    tr.remove();
  }

  let snap = snapshotDict2ColFromDom(tbody);
  if (snap.length === 0) snap = [['', '']];
  dictReasonsRowsOverride = snap;
  rebuildDict2ColTbody(tbody, snap);
  rebuildProcedureReasonDictModalRows();
  persistDictOverridesToStorage();
}

async function deleteSelectedPositionsDictRows() {
  const rootChk = document
    .getElementById('sidebarCatalogDropdownPositions')
    ?.querySelector('[data-key="positions_root"] input.chkInput');
  if (!(rootChk instanceof HTMLInputElement) || !rootChk.checked) {
    alert('Включите в каталоге корень «Должности».');
    return;
  }
  const block = document.getElementById('positionsDictTableBlock');
  const tbody = block?.querySelector('.gridTable tbody');
  if (!tbody) return;

  const rows = Array.from(tbody.querySelectorAll('tr'));
  const selectedDomIndices = [];
  rows.forEach((tr, idx) => {
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    if (cb instanceof HTMLInputElement && cb.checked) selectedDomIndices.push(idx);
  });
  if (selectedDomIndices.length === 0) {
    alert('Отметьте чекбокс у строки, которую нужно удалить.');
    return;
  }

  const mnemonicsToDelete = selectedDomIndices
    .map((i) => {
      const tds = rows[i]?.querySelectorAll('td');
      return String(tds?.[1]?.textContent ?? '').trim();
    })
    .filter((m) => m);
  if (
    mnemonicsToDelete.length > 0 &&
    typeof window !== 'undefined' &&
    window.MEDOSMOTR_USE_API !== false
  ) {
    try {
      await Promise.all(
        mnemonicsToDelete.map((m) => apiDeleteDictionaryRow('position', m))
      );
      await loadDictionariesFromApi();
      refreshDictionaryPageGridsAfterApiLoad();
      return;
    } catch (e) {
      alert(`Не удалось удалить строку из БД: ${String(e?.message || e)}`);
    }
  }

  const toRemove = [...selectedDomIndices]
    .sort((a, b) => b - a)
    .map((i) => rows[i])
    .filter(Boolean);
  for (const tr of toRemove) {
    const trList = Array.from(tbody.querySelectorAll('tr'));
    if (!tr.parentElement || tr.parentElement !== tbody) continue;
    if (trList.length <= 1) {
      clearDict2ColRowCells(trList[0]);
      break;
    }
    tr.remove();
  }

  let snap = snapshotDict2ColFromDom(tbody);
  if (snap.length === 0) snap = [['', '']];
  dictPositionsRowsOverride = snap;
  rebuildDict2ColTbody(tbody, snap);
  rebuildSelectionPositionDictModalRows();
  persistDictOverridesToStorage();
}

/**
 * В модалке «Тип медосмотра» видимые строки — плейсхолдеры; их было 7 в разметке,
 * а в словаре на странице до 15+ строк. Без динамического числа плейсхолдеров
 * applyTypeFilter показывает только первые N записей — остальные «теряются».
 */
function ensureHistoryTypeDictPlaceholderRows(targetRows) {
  const tbody = document.getElementById('historyTypeDictBody');
  if (!tbody) return;
  const template = tbody.querySelector('tr.historyTypePlaceholderRow');
  if (!template) return;

  const insertBeforeFirstData = (row) => {
    const fd = tbody.querySelector('tr.historyTypeDataRow');
    if (fd) tbody.insertBefore(row, fd);
    else tbody.appendChild(row);
  };

  const getPlaceholders = () =>
    Array.from(tbody.querySelectorAll('tr.historyTypePlaceholderRow'));

  const n = Math.max(1, Math.floor(targetRows));
  let placeholders = getPlaceholders();

  while (placeholders.length > n) {
    placeholders[placeholders.length - 1].remove();
    placeholders = getPlaceholders();
  }

  while (placeholders.length < n) {
    const newRow = template.cloneNode(true);
    newRow.querySelectorAll('input.chkInput').forEach((input) => {
      input.checked = false;
    });
    newRow.querySelectorAll('td').forEach((td, idx) => {
      if (idx > 0) td.textContent = '';
    });
    newRow.removeAttribute('data-type-name');
    insertBeforeFirstData(newRow);
    placeholders = getPlaceholders();
  }
}

function rebuildHistoryTypeDictDataRowsFromStore() {
  const tbody = document.getElementById('historyTypeDictBody');
  if (!tbody) return;

  tbody.querySelectorAll('tr.historyTypeDataRow').forEach((tr) => tr.remove());

  const appendRow = (memo, title, group) => {
    const tr = document.createElement('tr');
    tr.className = 'historyTypeDataRow';
    tr.setAttribute('data-type-name', title);
    tr.setAttribute('data-group', group);
    tr.innerHTML = `
      <td>
        <label class="chk">
          <input class="chkInput historyTypeRowChk" type="checkbox" />
          <img class="chkIcon chkOff" src="./assets/icons/Checkbox.svg" alt="" />
          <img class="chkIcon chkOn" src="./assets/icons/Checkbox%20selected.svg" alt="" />
        </label>
      </td>
      <td></td>
      <td></td>
    `;
    tr.cells[1].textContent = memo;
    tr.cells[2].textContent = title;
    tbody.appendChild(tr);
  };

  (['types_pretrip', 'types_vaccination']).forEach((key) => {
    const group = TYPES_KEY_TO_MODAL_GROUP[key];
    if (!group) return;
    getTypesRowsData(key).forEach(([memo, title]) => {
      appendRow(memo, title, group);
    });
  });

  const maxVisible = Math.max(
    getTypesRowsData('types_pretrip').length,
    getTypesRowsData('types_vaccination').length,
    1
  );
  ensureHistoryTypeDictPlaceholderRows(maxVisible);
}

/** Обновить большую таблицу словаря типов и строки модалки выбора типа. */
function syncTypesDictGridFromStore(key) {
  const block = document.getElementById('typesDictTableBlock');
  const tbody = block?.querySelector('.gridTable tbody');
  if (!tbody) return;
  rebuildDict2ColTbody(tbody, getTypesRowsData(key));
  rebuildHistoryTypeDictDataRowsFromStore();
}

/** Таблица на странице «(ЕК)Причины непривитости». */
function syncReasonsDictGridFromStore() {
  const block = document.getElementById('reasonsDictTableBlock');
  const tbody = block?.querySelector('.gridTable tbody');
  if (!tbody) return;
  rebuildDict2ColTbody(tbody, getReasonsRowsData());
}

/** Строки модалки «(ЕК)Причина непривитости» — те же данные, что и в словаре на странице. */
function rebuildProcedureReasonDictModalRows() {
  const modal = document.getElementById('procedureReasonDictModal');
  if (!modal) return;
  const tbody = modal.querySelector('.reasonDictTable tbody');
  if (!tbody) return;
  tbody.replaceChildren();
  getReasonsRowsData().forEach(([memo, title]) => {
    const tr = document.createElement('tr');
    tr.setAttribute('data-reason-name', title);
    tr.innerHTML = `
      <td>
        <label class="chk">
          <input
            class="chkInput reasonDictRowChk"
            type="checkbox"
            aria-label="Выбрать причину"
          />
          <img class="chkIcon chkOff" src="./assets/icons/Checkbox.svg" alt="" />
          <img class="chkIcon chkOn" src="./assets/icons/Checkbox%20selected.svg" alt="" />
        </label>
      </td>
      <td></td>
      <td></td>
    `;
    tr.cells[1].textContent = memo;
    tr.cells[2].textContent = title;
    tbody.appendChild(tr);
  });
}

/** Таблица «Должности». */
function syncPositionsDictGridFromStore() {
  const block = document.getElementById('positionsDictTableBlock');
  const tbody = block?.querySelector('.gridTable tbody');
  if (!tbody) return;
  rebuildDict2ColTbody(tbody, getPositionsRowsData());
}

function syncVaccineKindsGridFromStore() {
  const block = document.getElementById('vaccineKindsDictTableBlock');
  const tbody = block?.querySelector('.gridTable tbody');
  if (!tbody) return;
  rebuildDict2ColTbody(tbody, getVaccineKindsRowsData());
}

/** После POST словаря: обновить видимую таблицу, если открыта страница и в каталоге выбрана папка. */
function refreshDictionaryPageGridsAfterApiLoad() {
  const typesBlock = document.getElementById('typesDictTableBlock');
  if (typesBlock && !typesBlock.classList.contains('isHidden')) {
    const leaf = getActiveTypesLeafKeyFromTypesSidebar();
    if (leaf) syncTypesDictGridFromStore(leaf);
  }
  const vkBlock = document.getElementById('vaccineKindsDictTableBlock');
  if (vkBlock && !vkBlock.classList.contains('isHidden')) {
    const root = document
      .getElementById('sidebarCatalogDropdownVaccines')
      ?.querySelector('[data-key="vaccines_root"] input.chkInput');
    if (root instanceof HTMLInputElement && root.checked) {
      syncVaccineKindsGridFromStore();
    }
  }
  const rsBlock = document.getElementById('reasonsDictTableBlock');
  if (rsBlock && !rsBlock.classList.contains('isHidden')) {
    const root = document
      .getElementById('sidebarCatalogDropdownReasons')
      ?.querySelector('[data-key="reasons_root"] input.chkInput');
    if (root instanceof HTMLInputElement && root.checked) {
      syncReasonsDictGridFromStore();
    }
  }
  const posBlock = document.getElementById('positionsDictTableBlock');
  if (posBlock && !posBlock.classList.contains('isHidden')) {
    const root = document
      .getElementById('sidebarCatalogDropdownPositions')
      ?.querySelector('[data-key="positions_root"] input.chkInput');
    if (root instanceof HTMLInputElement && root.checked) {
      syncPositionsDictGridFromStore();
    }
  }
}

function rebuildHistoryVaccineKindDictModalRows() {
  const tbody = document.getElementById('historyVaccineKindDictBody');
  if (!tbody) return;
  tbody.replaceChildren();
  getVaccineKindsRowsData().forEach(([memo, title], idx) => {
    const tr = document.createElement('tr');
    tr.setAttribute('data-vaccine-kind-name', title);
    tr.innerHTML = `
      <td>
        <label class="chk">
          <input class="chkInput vaccineKindRowChk" type="checkbox" aria-label="Выбрать вид прививки" />
          <img class="chkIcon chkOff" src="./assets/icons/Checkbox.svg" alt="" />
          <img class="chkIcon chkOn" src="./assets/icons/Checkbox%20selected.svg" alt="" />
        </label>
      </td>
      <td></td>
      <td></td>
    `;
    tr.cells[1].textContent = memo;
    tr.cells[2].textContent = title;
    const chk = tr.querySelector('.vaccineKindRowChk');
    if (chk instanceof HTMLInputElement) chk.checked = idx === 0;
    tbody.appendChild(tr);
  });
}

/** Модалка отбора (табл. 1): словарь должностей. */
function rebuildSelectionPositionDictModalRows() {
  const tbody = document.getElementById('selectionPositionDictBody');
  if (!tbody) return;
  tbody.replaceChildren();
  getPositionsRowsData().forEach(([memo, title], idx) => {
    const tr = document.createElement('tr');
    tr.setAttribute('data-position-name', title);
    tr.innerHTML = `
      <td>
        <label class="chk">
          <input class="chkInput selectionPositionRowChk" type="checkbox" aria-label="Выбрать должность" />
          <img class="chkIcon chkOff" src="./assets/icons/Checkbox.svg" alt="" />
          <img class="chkIcon chkOn" src="./assets/icons/Checkbox%20selected.svg" alt="" />
        </label>
      </td>
      <td></td>
      <td></td>
    `;
    tr.cells[1].textContent = memo;
    tr.cells[2].textContent = title;
    const chk = tr.querySelector('.selectionPositionRowChk');
    if (chk instanceof HTMLInputElement) chk.checked = idx === 0;
    tbody.appendChild(tr);
  });
}

/** После rebuild строк модалки «Тип медосмотра» — заново применить фильтр каталога (задаётся в init). */
let afterHistoryTypeDictRebuild = () => {};

// Выпадающее меню "Словари" в хедере
const topbarDictionariesBtn = document.getElementById('topbarDictionariesBtn');
const topbarDictionariesDropdown = document.getElementById(
  'topbarDictionariesDropdown'
);

if (topbarDictionariesBtn && topbarDictionariesDropdown) {
  const openTopbarDictionariesDropdown = () => {
    topbarDictionariesDropdown.classList.remove('isHidden');
    topbarDictionariesBtn.setAttribute('aria-expanded', 'true');
  };

  const closeTopbarDictionariesDropdown = () => {
    topbarDictionariesDropdown.classList.add('isHidden');
    topbarDictionariesBtn.setAttribute('aria-expanded', 'false');
  };

  topbarDictionariesBtn.setAttribute('aria-expanded', 'false');

  const typesDictTableBlock = document.getElementById('typesDictTableBlock');
  const vaccineKindsDictTableBlock = document.getElementById(
    'vaccineKindsDictTableBlock'
  );
  const reasonsDictTableBlock = document.getElementById('reasonsDictTableBlock');
  const positionsDictTableBlock = document.getElementById(
    'positionsDictTableBlock'
  );
  const sidebarCatalogBtnText = document.getElementById('sidebarCatalogBtnText');

  const showTypesDictPage = () => {
    if (!typesDictTableBlock) return;

    const allBlocks = Array.from(
      document.querySelectorAll('.tablesCardInner > .tableBlock')
    );

    allBlocks.forEach((block) => {
      block.classList.toggle('isHidden', block !== typesDictTableBlock);
    });

    sidebarMainHomeBtn?.classList.remove('isHidden');
    if (sidebarCatalogBtnText) {
      sidebarCatalogBtnText.innerHTML = 'Каталог<br>(Типы медосмотров)';
    }
    sidebarCatalogBtn?.setAttribute('data-catalog-mode', 'types');
    sidebarCatalogDropdown?.classList.remove('isOpen');
    sidebarCatalogDropdownTypes?.classList.remove('isOpen');
    sidebarCatalogDropdownTypes?.classList.remove('isHidden');
    sidebarCatalogDropdownVaccines?.classList.remove('isOpen');
    sidebarCatalogDropdownVaccines?.classList.add('isHidden');
    sidebarCatalogDropdownReasons?.classList.remove('isOpen');
    sidebarCatalogDropdownReasons?.classList.add('isHidden');
    sidebarCatalogDropdownPositions?.classList.remove('isOpen');
    sidebarCatalogDropdownPositions?.classList.add('isHidden');
    sidebarCatalogBtn?.setAttribute('aria-expanded', 'false');

    for (const k of TYPES_LEAF_KEYS) {
      uncheckSidebarCatalogLeaf('sidebarCatalogDropdownTypes', k);
    }
    currentTypesDictLeafKey = 'types_pretrip';
    clearDict2ColGridByBlockId('typesDictTableBlock');
  };

  const showVaccineKindsDictPage = () => {
    if (!vaccineKindsDictTableBlock) return;

    const allBlocks = Array.from(
      document.querySelectorAll('.tablesCardInner > .tableBlock')
    );

    allBlocks.forEach((block) => {
      block.classList.toggle('isHidden', block !== vaccineKindsDictTableBlock);
    });

    sidebarMainHomeBtn?.classList.remove('isHidden');
    if (sidebarCatalogBtnText) {
      sidebarCatalogBtnText.innerHTML = 'Каталог<br>(Виды прививок)';
    }
    sidebarCatalogBtn?.setAttribute('data-catalog-mode', 'vaccines');
    sidebarCatalogDropdown?.classList.remove('isOpen');
    sidebarCatalogDropdownTypes?.classList.remove('isOpen');
    sidebarCatalogDropdownTypes?.classList.add('isHidden');
    sidebarCatalogDropdownVaccines?.classList.remove('isOpen');
    sidebarCatalogDropdownVaccines?.classList.remove('isHidden');
    sidebarCatalogDropdownReasons?.classList.remove('isOpen');
    sidebarCatalogDropdownReasons?.classList.add('isHidden');
    sidebarCatalogDropdownPositions?.classList.remove('isOpen');
    sidebarCatalogDropdownPositions?.classList.add('isHidden');
    sidebarCatalogBtn?.setAttribute('aria-expanded', 'false');

    uncheckSidebarCatalogLeaf('sidebarCatalogDropdownVaccines', 'vaccines_root');
    clearDict2ColGridByBlockId('vaccineKindsDictTableBlock');
  };

  const showReasonsDictPage = () => {
    if (!reasonsDictTableBlock) return;

    const allBlocks = Array.from(
      document.querySelectorAll('.tablesCardInner > .tableBlock')
    );

    allBlocks.forEach((block) => {
      block.classList.toggle('isHidden', block !== reasonsDictTableBlock);
    });

    sidebarMainHomeBtn?.classList.remove('isHidden');
    if (sidebarCatalogBtnText) {
      sidebarCatalogBtnText.innerHTML = 'Каталог<br>(Причины непривитости)';
    }
    sidebarCatalogBtn?.setAttribute('data-catalog-mode', 'reasons');
    sidebarCatalogDropdown?.classList.remove('isOpen');
    sidebarCatalogDropdownTypes?.classList.remove('isOpen');
    sidebarCatalogDropdownTypes?.classList.add('isHidden');
    sidebarCatalogDropdownVaccines?.classList.remove('isOpen');
    sidebarCatalogDropdownVaccines?.classList.add('isHidden');
    sidebarCatalogDropdownReasons?.classList.remove('isOpen');
    sidebarCatalogDropdownReasons?.classList.remove('isHidden');
    sidebarCatalogDropdownPositions?.classList.remove('isOpen');
    sidebarCatalogDropdownPositions?.classList.add('isHidden');
    sidebarCatalogBtn?.setAttribute('aria-expanded', 'false');

    uncheckSidebarCatalogLeaf('sidebarCatalogDropdownReasons', 'reasons_root');
    clearDict2ColGridByBlockId('reasonsDictTableBlock');
  };

  const showPositionsDictPage = () => {
    if (!positionsDictTableBlock) return;

    const allBlocks = Array.from(
      document.querySelectorAll('.tablesCardInner > .tableBlock')
    );

    allBlocks.forEach((block) => {
      block.classList.toggle('isHidden', block !== positionsDictTableBlock);
    });

    sidebarMainHomeBtn?.classList.remove('isHidden');
    if (sidebarCatalogBtnText) {
      sidebarCatalogBtnText.innerHTML = 'Каталог<br>(Должности)';
    }
    sidebarCatalogBtn?.setAttribute('data-catalog-mode', 'positions');
    sidebarCatalogDropdown?.classList.remove('isOpen');
    sidebarCatalogDropdownTypes?.classList.remove('isOpen');
    sidebarCatalogDropdownTypes?.classList.add('isHidden');
    sidebarCatalogDropdownVaccines?.classList.remove('isOpen');
    sidebarCatalogDropdownVaccines?.classList.add('isHidden');
    sidebarCatalogDropdownReasons?.classList.remove('isOpen');
    sidebarCatalogDropdownReasons?.classList.add('isHidden');
    sidebarCatalogDropdownPositions?.classList.remove('isOpen');
    sidebarCatalogDropdownPositions?.classList.remove('isHidden');
    sidebarCatalogBtn?.setAttribute('aria-expanded', 'false');

    uncheckSidebarCatalogLeaf('sidebarCatalogDropdownPositions', 'positions_root');
    clearDict2ColGridByBlockId('positionsDictTableBlock');
  };

  const showMainTablesPage = () => {
    const allBlocks = Array.from(
      document.querySelectorAll('.tablesCardInner > .tableBlock')
    );

    allBlocks.forEach((block) => {
      // Основные 3 таблицы без isHidden
      if (
        block.id &&
        (block.id === 'typesDictTableBlock' ||
          block.id === 'vaccineKindsDictTableBlock' ||
          block.id === 'reasonsDictTableBlock' ||
          block.id === 'positionsDictTableBlock')
      ) {
        return;
      }
      if (
        !block.id ||
        (block.id !== 'typesDictTableBlock' &&
          block.id !== 'vaccineKindsDictTableBlock' &&
          block.id !== 'reasonsDictTableBlock' &&
          block.id !== 'positionsDictTableBlock')
      ) {
        block.classList.remove('isHidden');
      }
    });

    typesDictTableBlock?.classList.add('isHidden');
    vaccineKindsDictTableBlock?.classList.add('isHidden');
    reasonsDictTableBlock?.classList.add('isHidden');
    positionsDictTableBlock?.classList.add('isHidden');

    sidebarMainHomeBtn?.classList.add('isHidden');
    if (sidebarCatalogBtnText) {
      sidebarCatalogBtnText.textContent = 'Каталог';
    }
    sidebarCatalogBtn?.setAttribute('data-catalog-mode', 'main');
    sidebarCatalogDropdown?.classList.remove('isOpen');
    sidebarCatalogDropdownTypes?.classList.remove('isOpen');
    sidebarCatalogDropdownTypes?.classList.add('isHidden');
    sidebarCatalogDropdownVaccines?.classList.remove('isOpen');
    sidebarCatalogDropdownVaccines?.classList.add('isHidden');
    sidebarCatalogDropdownReasons?.classList.remove('isOpen');
    sidebarCatalogDropdownReasons?.classList.add('isHidden');
    sidebarCatalogDropdownPositions?.classList.remove('isOpen');
    sidebarCatalogDropdownPositions?.classList.add('isHidden');
    sidebarCatalogBtn?.setAttribute('aria-expanded', 'false');
  };

  const sidebarMainHomeBtn = document.getElementById('sidebarMainHomeBtn');
  if (sidebarMainHomeBtn) {
    sidebarMainHomeBtn.addEventListener('click', () => {
      showMainTablesPage();
    });
  }

  // (кнопки словарей в сайдбаре сейчас убраны, поэтому отдельная обработка не нужна)

  topbarDictionariesBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const isOpen = !topbarDictionariesDropdown.classList.contains('isHidden');
    if (isOpen) closeTopbarDictionariesDropdown();
    else openTopbarDictionariesDropdown();
  });

  document.addEventListener('click', (e) => {
    if (topbarDictionariesDropdown.classList.contains('isHidden')) return;
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    if (
      topbarDictionariesDropdown.contains(target) ||
      topbarDictionariesBtn.contains(target)
    ) {
      return;
    }
    closeTopbarDictionariesDropdown();
  });

  topbarDictionariesDropdown
    .querySelectorAll('.topbarDictRow')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        const dictPage = btn.getAttribute('data-dict-page') || '';
        if (dictPage === 'typesMed') {
          showTypesDictPage();
        } else if (dictPage === 'vaccineKinds') {
          showVaccineKindsDictPage();
        } else if (dictPage === 'reasons') {
          showReasonsDictPage();
        } else if (dictPage === 'positions') {
          showPositionsDictPage();
        }
        closeTopbarDictionariesDropdown();
      });
    });
}

/** Листовые ключи каталога главных таблиц (должны совпадать с data-key в сайдбаре). */
const CATALOG_LEAF_KEYS = ['10960', '10980', 'med_10960', 'med_10970'];

/** Текущий выбранный лист каталога для главных таблиц. */
let currentCatalogLeafKey = null;

/** Демо-данные последнего открытого листа (без API), чтобы подставить табл. 2–3 по индексу строки. */
let lastCatalogDemoBundle = null;

/** id сотрудника (patient.id), для которого загружены табл. 2–3; null если не выбран ровно один. */
let currentCatalogSelectedPatientId = null;
/** Индекс выбранной строки в табл. 2 (контекст «конкретного медосмотра»). */
let currentCatalogSelectedExamRowIndex = null;
/** Загруженные строки табл. 2 (только данные, без padding-строк). */
let currentCatalogTable2Rows = [];
let currentCatalogTable2RowIds = [];
/** Полная история сотрудника (табл. 3 до фильтрации по строке табл. 2). */
let currentCatalogTable3AllRows = [];
let currentCatalogTable3AllRowIds = [];
let currentCatalogTable3AllExamIds = [];
let currentCatalogSelectedExamId = '';

/** Строки табл. 3, добавленные через ПКМ (без полного снимка): ключ → доп. строки после демо. */
const catalogTable3ExtraRowsByKey = Object.create(null);

/**
 * Полный набор строк табл. 3 для ключа каталога (после любого добавления/удаления).
 * Если задан — подставляется вместо демо + extras.
 */
const catalogTable3RowsOverrideByKey = Object.create(null);
/** id из medical_history_row (с GET /api/catalog), только в памяти */
const catalogTable3DbIdsByKey = Object.create(null);
const historyRowSaveTimers = Object.create(null);
/** true во время удаления строк табл. 3 и перерисовки — не слать отложенный PUT по blur */
let suppressTable3BlurSave = false;

function clearAllHistoryRowSaveTimers() {
  for (const k of Object.keys(historyRowSaveTimers)) {
    clearTimeout(historyRowSaveTimers[k]);
    delete historyRowSaveTimers[k];
  }
}

const CATALOG_TABLE3_EXTRAS_STORAGE_KEY = 'medosmotr.catalogTable3Extras';
const CATALOG_TABLE3_OVERRIDES_STORAGE_KEY = 'medosmotr.catalogTable3Overrides';

function normalizeCatalogTable3Row7(row) {
  if (!Array.isArray(row)) return ['', '', '', '', '', '', ''];
  return row.slice(0, 7).map((c) => String(c ?? ''));
}

function normalizeCatalogTable2Row9(row) {
  if (!Array.isArray(row)) return ['', '', '', '', '', '', '', '', ''];
  return row.slice(0, 9).map((c) => String(c ?? ''));
}

function isIsoDateLike(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '').trim());
}

function daysUntilIsoDate(isoDate) {
  if (!isIsoDateLike(isoDate)) return '';
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const parts = isoDate.split('-').map((x) => parseInt(x, 10));
  const targetUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  const days = Math.floor((targetUtc - todayUtc) / (24 * 60 * 60 * 1000));
  return String(days);
}

function normLower(s) {
  return String(s ?? '').trim().toLowerCase();
}

function getExamContextByRowIndex(rowIndex) {
  if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= currentCatalogTable2Rows.length) {
    return null;
  }
  const row = currentCatalogTable2Rows[rowIndex];
  const examId =
    rowIndex < currentCatalogTable2RowIds.length &&
    currentCatalogTable2RowIds[rowIndex] != null
      ? String(currentCatalogTable2RowIds[rowIndex]).trim()
      : '';
  return {
    rowIndex,
    examId,
    examType: String(row?.[2] ?? '').trim(),
    vaccineKind: String(row?.[7] ?? '').trim(),
  };
}

function historyRowMatchesExamContext(historyRow7, examCtx) {
  if (!examCtx) return false;
  const historyExamId = String(historyRow7?.__examId ?? '').trim();
  if (examCtx.examId && historyExamId) {
    return historyExamId === examCtx.examId;
  }
  const historyType = normLower(historyRow7?.[3]);
  const historyVaccine = normLower(historyRow7?.[6]);
  const examType = normLower(examCtx.examType);
  const examVaccine = normLower(examCtx.vaccineKind);

  if (examType && historyType && historyType !== examType) return false;
  if (examType && !historyType) return false;
  if (examVaccine && historyVaccine && historyVaccine !== examVaccine) return false;
  if (examVaccine && !historyVaccine) return false;

  // Если в контексте нет признаков, строка истории считается нерелевантной.
  return Boolean(examType || examVaccine);
}

function syncTable2DerivedFieldsFromHistoryForSelectedExam() {
  const examCtx = getExamContextByRowIndex(currentCatalogSelectedExamRowIndex);
  if (!examCtx) return;
  const matchIdx = [];
  for (let i = 0; i < currentCatalogTable3AllRows.length; i++) {
    if (historyRowMatchesExamContext(currentCatalogTable3AllRows[i], examCtx)) {
      matchIdx.push(i);
    }
  }
  if (matchIdx.length === 0) return;

  let maxExamDate = '';
  let maxValidUntil = '';
  let latestByExamDate = null;
  let latestByValidUntil = null;
  for (const i of matchIdx) {
    const r = currentCatalogTable3AllRows[i] || [];
    const d1 = String(r[0] ?? '').trim();
    const d2 = String(r[1] ?? '').trim();
    if (isIsoDateLike(d1) && (!maxExamDate || d1 > maxExamDate)) {
      maxExamDate = d1;
      latestByExamDate = r;
    }
    if (isIsoDateLike(d2) && (!maxValidUntil || d2 > maxValidUntil)) {
      maxValidUntil = d2;
      latestByValidUntil = r;
    }
  }

  const idx = examCtx.rowIndex;
  const t2 = currentCatalogTable2Rows.map((r) => normalizeCatalogTable2Row9(r));
  if (!t2[idx]) return;
  if (maxExamDate) t2[idx][0] = maxExamDate;
  if (maxValidUntil) {
    t2[idx][1] = maxValidUntil;
    t2[idx][4] = daysUntilIsoDate(maxValidUntil);
  }
  // Прививка/серия/результат подтягиваются из наиболее актуальной строки истории.
  const latest = latestByExamDate || latestByValidUntil;
  if (latest) {
    const series = String(latest[4] ?? '').trim();
    const result = String(latest[5] ?? '').trim();
    const vaccine = String(latest[6] ?? '').trim();
    if (series) t2[idx][5] = series;
    if (result) t2[idx][6] = result;
    if (vaccine) t2[idx][7] = vaccine;
  }
  currentCatalogTable2Rows = t2;

  const blocks = Array.from(document.querySelectorAll('.tablesCardInner .tableBlock'));
  const table2 = blocks[1]?.querySelector('table.gridTable');
  if (!table2) return;
  rebuildMainCatalogGridFromRows(table2, currentCatalogTable2Rows, 9);
  const tbody = table2.querySelector('tbody');
  const tr = tbody?.querySelectorAll('tr')?.[idx];
  const cb = tr?.querySelector('input.chkInput:not(.chkInputSelectAll)');
  if (cb instanceof HTMLInputElement) {
    cb.checked = true;
    tr.classList.add('isSelected');
  }
}

function renderTable3ForSelectedExamContext() {
  const blocks = Array.from(document.querySelectorAll('.tablesCardInner .tableBlock'));
  const table3 = blocks[2]?.querySelector('table.gridTable');
  if (!table3) return;

  const examCtx = getExamContextByRowIndex(currentCatalogSelectedExamRowIndex);
  if (!examCtx) {
    rebuildCatalogTable3FromRows(table3, [], undefined);
    return;
  }

  const rows = [];
  const ids = [];
  const sourceIdxs = [];
  for (let i = 0; i < currentCatalogTable3AllRows.length; i++) {
    const row = currentCatalogTable3AllRows[i];
    if (!historyRowMatchesExamContext(row, examCtx)) continue;
    const rowNorm = normalizeCatalogTable3Row7(row);
    rowNorm.__examId = currentCatalogTable3AllExamIds[i] || '';
    rows.push(rowNorm);
    sourceIdxs.push(i);
    const id = currentCatalogTable3AllRowIds[i];
    ids.push(id != null && String(id).trim() !== '' ? String(id).trim() : '');
  }
  rebuildCatalogTable3FromRows(table3, rows, ids);
  const trList = Array.from(table3.querySelectorAll('tbody tr'));
  trList.forEach((tr, rowIdx) => {
    const src = sourceIdxs[rowIdx];
    if (Number.isInteger(src)) {
      tr.dataset.historySourceIdx = String(src);
    } else {
      delete tr.dataset.historySourceIdx;
    }
  });
  syncTable2DerivedFieldsFromHistoryForSelectedExam();
}

function loadCatalogTable3ExtrasFromStorage() {
  try {
    const raw = localStorage.getItem(CATALOG_TABLE3_EXTRAS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return;
    for (const k of CATALOG_LEAF_KEYS) {
      delete catalogTable3ExtraRowsByKey[k];
    }
    for (const k of Object.keys(parsed)) {
      if (!CATALOG_LEAF_KEYS.includes(k)) continue;
      const rows = parsed[k];
      if (!Array.isArray(rows)) continue;
      catalogTable3ExtraRowsByKey[k] = rows
        .filter((r) => Array.isArray(r))
        .map((r) => r.slice(0, 7).map((c) => String(c ?? '')));
    }
  } catch {
    /* битый JSON или квота — игнорируем */
  }
}

function loadCatalogTable3OverridesFromStorage() {
  try {
    const raw = localStorage.getItem(CATALOG_TABLE3_OVERRIDES_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return;
    for (const k of CATALOG_LEAF_KEYS) {
      delete catalogTable3RowsOverrideByKey[k];
    }
    for (const k of Object.keys(parsed)) {
      if (!CATALOG_LEAF_KEYS.includes(k)) continue;
      const rows = parsed[k];
      if (!Array.isArray(rows)) continue;
      catalogTable3RowsOverrideByKey[k] = rows
        .filter((r) => Array.isArray(r))
        .map((r) => r.slice(0, 7).map((c) => String(c ?? '')));
    }
  } catch {
    /* ignore */
  }
}

function persistCatalogTable3ExtrasToStorage() {
  try {
    const out = {};
    for (const k of CATALOG_LEAF_KEYS) {
      if (Array.isArray(catalogTable3RowsOverrideByKey[k])) continue;
      const rows = catalogTable3ExtraRowsByKey[k];
      if (Array.isArray(rows) && rows.length) out[k] = rows;
    }
    if (Object.keys(out).length === 0) {
      localStorage.removeItem(CATALOG_TABLE3_EXTRAS_STORAGE_KEY);
    } else {
      localStorage.setItem(
        CATALOG_TABLE3_EXTRAS_STORAGE_KEY,
        JSON.stringify(out)
      );
    }
  } catch {
    /* квота localStorage и т.п. */
  }
}

function persistCatalogTable3OverridesToStorage() {
  try {
    const out = {};
    for (const k of CATALOG_LEAF_KEYS) {
      const rows = catalogTable3RowsOverrideByKey[k];
      if (Array.isArray(rows)) out[k] = rows;
    }
    if (Object.keys(out).length === 0) {
      localStorage.removeItem(CATALOG_TABLE3_OVERRIDES_STORAGE_KEY);
    } else {
      localStorage.setItem(
        CATALOG_TABLE3_OVERRIDES_STORAGE_KEY,
        JSON.stringify(out)
      );
    }
  } catch {
    /* ignore */
  }
}

function persistCatalogTable3StateToStorage() {
  persistCatalogTable3OverridesToStorage();
  persistCatalogTable3ExtrasToStorage();
}

loadCatalogTable3ExtrasFromStorage();
loadCatalogTable3OverridesFromStorage();

const CATALOG_TABLE3_BASE_ROW_COUNT = 5;
/** Сколько строк по умолчанию в табл. 1 и 2 (как в index.html после сброса каталога). */
const CATALOG_MAIN_TABLE_MIN_ROWS = 5;

function trimMainCatalogGridToDefaultRows(table) {
  const tbody = table?.querySelector('tbody');
  if (!tbody) return;
  const rows = Array.from(tbody.querySelectorAll('tr'));
  while (rows.length > CATALOG_MAIN_TABLE_MIN_ROWS) {
    rows.pop()?.remove();
  }
}

/** Пересобирает tbody табл. 1/2: первая колонка — чекбокс, далее textColCount ячеек. rowIds — id сотрудника (табл. 1) с API. */
function rebuildMainCatalogGridFromRows(table, rows, textColCount, rowIds) {
  const tbody = table?.querySelector('tbody');
  if (!tbody) return;
  let data = Array.isArray(rows)
    ? rows.map((r) =>
        Array.isArray(r)
          ? r.slice(0, textColCount).map((c) => String(c ?? ''))
          : []
      )
    : [];
  if (data.length === 0) {
    data = Array.from({ length: CATALOG_MAIN_TABLE_MIN_ROWS }, () =>
      Array(textColCount).fill('')
    );
  } else {
    const target = Math.max(data.length, CATALOG_MAIN_TABLE_MIN_ROWS);
    while (data.length < target) {
      data.push(Array(textColCount).fill(''));
    }
  }
  const templateRow = tbody.querySelector('tr');
  if (!templateRow) return;

  let trList = Array.from(tbody.querySelectorAll('tr'));
  while (trList.length > data.length) {
    trList.pop()?.remove();
    trList = Array.from(tbody.querySelectorAll('tr'));
  }
  while (trList.length < data.length) {
    const newRow = templateRow.cloneNode(true);
    newRow.querySelectorAll('input.chkInput').forEach((input) => {
      if (input instanceof HTMLInputElement) input.checked = false;
    });
    tbody.appendChild(newRow);
    trList = Array.from(tbody.querySelectorAll('tr'));
  }

  trList = Array.from(tbody.querySelectorAll('tr'));
  trList.forEach((tr, rowIdx) => {
    const rowData = data[rowIdx] || [];
    const tds = tr.querySelectorAll('td');
    for (let c = 0; c < textColCount; c++) {
      if (tds[c + 1]) tds[c + 1].textContent = rowData[c] ?? '';
    }
    const idVal =
      Array.isArray(rowIds) &&
      rowIdx < rowIds.length &&
      rowIds[rowIdx] != null &&
      String(rowIds[rowIdx]).trim() !== ''
        ? String(rowIds[rowIdx]).trim()
        : '';
    if (idVal) {
      tr.dataset.patientId = idVal;
    } else {
      delete tr.dataset.patientId;
    }
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    if (cb instanceof HTMLInputElement) cb.checked = false;
  });

  const blockIdx = getCatalogMainBlockIndexForTable(table);
  if (blockIdx >= 0) reapplyCatalogColumnFilterForBlock(blockIdx);
}

/** Индекс блока главной картотеки (0..2) по элементу таблицы. */
function getCatalogMainBlockIndexForTable(table) {
  if (!table) return -1;
  const blocks = Array.from(
    document.querySelectorAll('.tablesCardInner .tableBlock')
  );
  for (let i = 0; i < Math.min(3, blocks.length); i++) {
    if (blocks[i]?.querySelector('table.gridTable') === table) return i;
  }
  return -1;
}

/** Активный отбор по колонке для трёх таблиц главной (null = без отбора). */
const catalogColumnFilterByBlock = [null, null, null];

function normalizeCatalogFilterText(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

/** Разбор даты YYYY-MM-DD или ДД.ММ.ГГГГ для сравнения с ячейками API. */
function parseCatalogFilterIsoDate(s) {
  const t = normalizeCatalogFilterText(s);
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) {
    const d = m[1].padStart(2, '0');
    const mo = m[2].padStart(2, '0');
    return `${m[3]}-${mo}-${d}`;
  }
  const mDash4 = t.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (mDash4) {
    const d = mDash4[1].padStart(2, '0');
    const mo = mDash4[2].padStart(2, '0');
    return `${mDash4[3]}-${mo}-${d}`;
  }
  const mDash2 = t.match(/^(\d{1,2})-(\d{1,2})-(\d{2})$/);
  if (mDash2) {
    const d = mDash2[1].padStart(2, '0');
    const mo = mDash2[2].padStart(2, '0');
    const yy = parseInt(mDash2[3], 10);
    const yyyy = yy >= 70 ? `19${mDash2[3]}` : `20${mDash2[3]}`;
    return `${yyyy}-${mo}-${d}`;
  }
  return null;
}

function isCatalogMainPaddingRow(blockIndex, tr) {
  const tds = tr.querySelectorAll('td');
  if (blockIndex === 0) {
    if (tr.dataset.patientId) return false;
    for (let i = 1; i < tds.length; i++) {
      if (normalizeCatalogFilterText(tds[i].textContent)) return false;
    }
    return true;
  }
  if (blockIndex === 1) {
    for (let i = 1; i < tds.length; i++) {
      if (normalizeCatalogFilterText(tds[i].textContent)) return false;
    }
    return true;
  }
  if (blockIndex === 2) {
    if (tr.dataset.historyId) return false;
    for (let i = 1; i < tds.length; i++) {
      if (normalizeCatalogFilterText(tds[i].textContent)) return false;
    }
    return true;
  }
  return true;
}

/**
 * @param {{ kind: 'substring', colIdx: number, needle: string } | { kind: 'multiSubstring', colIdx: number, needles: string[] } | { kind: 'dateEq', colIdx: number, needle: string } | { kind: 'dateRange', colIdx: number, endColIdx?: number, from: string | null, to: string | null } | null} spec
 */
function rowMatchesCatalogColumnFilter(spec, tr, blockIndex) {
  if (!spec) return true;
  if (isCatalogMainPaddingRow(blockIndex, tr)) return false;
  const tds = tr.querySelectorAll('td');
  const td = tds[spec.colIdx];
  if (!(td instanceof HTMLElement)) return false;
  const cellVal = normalizeCatalogFilterText(td.textContent);
  if (spec.kind === 'multiSubstring') {
    const needles = spec.needles || [];
    if (!needles.length) return true;
    if (!cellVal) return false;
    const c = cellVal.toLowerCase();
    return needles.some((n) => {
      const nl = String(n).toLowerCase();
      return nl && (c.includes(nl) || nl.includes(c));
    });
  }
  if (spec.kind === 'substring') {
    if (!spec.needle) return true;
    if (!cellVal) return false;
    return cellVal.toLowerCase().includes(spec.needle.toLowerCase());
  }
  if (spec.kind === 'dateEq') {
    if (!spec.needle) return true;
    const cellIso = parseCatalogFilterIsoDate(cellVal);
    const needIso = parseCatalogFilterIsoDate(spec.needle);
    if (needIso && cellIso) return cellIso === needIso;
    return cellVal === normalizeCatalogFilterText(spec.needle);
  }
  if (spec.kind === 'dateRange') {
    const endColIdx =
      Number.isInteger(spec.endColIdx) && spec.endColIdx > spec.colIdx
        ? spec.endColIdx
        : null;
    // Для периода (табл. 1): фильтруем по интервалу [Период с, Период по]
    if (endColIdx != null) {
      const tdStart = tds[spec.colIdx];
      const tdEnd = tds[endColIdx];
      const rowStart = parseCatalogFilterIsoDate(tdStart?.textContent ?? '');
      const rowEnd = parseCatalogFilterIsoDate(tdEnd?.textContent ?? '');
      if (!rowStart && !rowEnd) return false;
      const start = rowStart || rowEnd;
      const end = rowEnd || rowStart;
      // Строка "входит в диапазон", если её период целиком внутри [from, to]:
      // start >= from и end <= to. Для одностороннего фильтра оставляем
      // только соответствующую часть проверки.
      if (spec.from && start && start < spec.from) return false;
      if (spec.to && end && end > spec.to) return false;
      return true;
    }
    const cellIso = parseCatalogFilterIsoDate(cellVal);
    if (!cellIso) return false;
    if (spec.from && cellIso < spec.from) return false;
    if (spec.to && cellIso > spec.to) return false;
    return true;
  }
  return true;
}

function applyCatalogColumnFilterToDom(blockIndex, spec) {
  if (blockIndex < 0 || blockIndex > 2) return;
  catalogColumnFilterByBlock[blockIndex] = spec;
  const blocks = Array.from(
    document.querySelectorAll('.tablesCardInner .tableBlock')
  );
  const table = blocks[blockIndex]?.querySelector('table.gridTable');
  const tbody = table?.querySelector('tbody');
  if (!tbody) return;
  for (const tr of tbody.querySelectorAll('tr')) {
    if (!spec) {
      tr.classList.remove('isHidden');
      continue;
    }
    const show = rowMatchesCatalogColumnFilter(spec, tr, blockIndex);
    tr.classList.toggle('isHidden', !show);
  }
}

function reapplyCatalogColumnFilterForBlock(blockIndex) {
  applyCatalogColumnFilterToDom(blockIndex, catalogColumnFilterByBlock[blockIndex]);
}

function clearCatalogColumnFilterInputs() {
  const ids = [
    'columnValue',
    'columnValuePosition',
    'columnValueVaccine',
    'columnValueReason',
    'columnValueType',
    'columnValueExamDate',
    'columnValueValidUntil',
    'columnPeriodFrom',
    'columnPeriodTo',
  ];
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      el.value = '';
    }
  });
}

function clearCatalogColumnFilterForBlock(blockIndex) {
  applyCatalogColumnFilterToDom(blockIndex, null);
  clearCatalogColumnFilterInputs();
}

/** Для отбора по причине: в ячейке может быть мнемокод, в модалке — полное имя из словаря. */
function buildReasonColumnFilterNeedles(needle) {
  const trimmed = normalizeCatalogFilterText(needle);
  if (!trimmed) return [];
  const lower = trimmed.toLowerCase();
  const set = new Set([trimmed]);
  try {
    const rows = getReasonsRowsData();
    if (Array.isArray(rows)) {
      for (const row of rows) {
        const memo = String(row[0] ?? '');
        const title = String(row[1] ?? '');
        if (
          memo.toLowerCase() === lower ||
          title.toLowerCase() === lower ||
          memo.toLowerCase().includes(lower) ||
          title.toLowerCase().includes(lower)
        ) {
          if (memo) set.add(memo);
          if (title) set.add(title);
        }
      }
    }
  } catch {
    /* ignore */
  }
  return [...set];
}

/**
 * Собирает условие отбора из полей модалки «Отбор по колонке».
 * Пустые значения → null (снять отбор для этой таблицы).
 */
function buildCatalogColumnFilterSpecFromInputs(header, colIdx) {
  if (colIdx < 1) return null;
  const gv = (id) => {
    const el = document.getElementById(id);
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      ? normalizeCatalogFilterText(el.value)
      : '';
  };

  if (header === 'Период с' || header === 'Период по') {
    const from = parseCatalogFilterIsoDate(gv('columnPeriodFrom'));
    const to = parseCatalogFilterIsoDate(gv('columnPeriodTo'));
    if (!from && !to) return null;
    return {
      kind: 'dateRange',
      // В табл. 1 период хранится в 2 соседних колонках: 1 = "Период с", 2 = "Период по"
      colIdx: 1,
      endColIdx: 2,
      from: from || null,
      to: to || null,
    };
  }
  if (header === 'Должность') {
    const v = gv('columnValuePosition');
    if (!v) return null;
    return { kind: 'substring', colIdx, needle: v };
  }
  if (header === 'Виды прививок') {
    const v = gv('columnValueVaccine');
    if (!v) return null;
    return { kind: 'substring', colIdx, needle: v };
  }
  if (header === 'Причина непривитости') {
    const v = gv('columnValueReason');
    if (!v) return null;
    const needles = buildReasonColumnFilterNeedles(v);
    return { kind: 'multiSubstring', colIdx, needles };
  }
  if (header === 'Тип медосмотра') {
    const v = gv('columnValueType');
    if (!v) return null;
    return { kind: 'substring', colIdx, needle: v };
  }
  if (header === 'Дата осмотра') {
    const v = gv('columnValueExamDate');
    if (!v) return null;
    const iso = parseCatalogFilterIsoDate(v) || v;
    return { kind: 'dateEq', colIdx, needle: iso };
  }
  if (header === 'Действителен до') {
    const v = gv('columnValueValidUntil');
    if (!v) return null;
    const iso = parseCatalogFilterIsoDate(v) || v;
    return { kind: 'dateEq', colIdx, needle: iso };
  }
  const v = gv('columnValue');
  if (!v) return null;
  return { kind: 'substring', colIdx, needle: v };
}

function trimCatalogTable3ToBaseRows(table3) {
  const tbody = table3?.querySelector('tbody');
  if (!tbody) return;
  const rows = Array.from(tbody.querySelectorAll('tr'));
  while (rows.length > CATALOG_TABLE3_BASE_ROW_COUNT) {
    const last = rows.pop();
    last?.remove();
  }
}

function getCatalogTable3RowsForRender(key, dTable3) {
  const ov = catalogTable3RowsOverrideByKey[key];
  if (Array.isArray(ov)) {
    return ov.map((r) => normalizeCatalogTable3Row7(r));
  }
  const demo = (dTable3 || []).map((r) => normalizeCatalogTable3Row7(r));
  const ext = catalogTable3ExtraRowsByKey[key] || [];
  return [...demo, ...ext.map((r) => normalizeCatalogTable3Row7(r))];
}

/** Пересобирает tbody табл. 3 под массив строк (по 7 ячеек). Не меньше CATALOG_TABLE3_BASE_ROW_COUNT строк. */
function rebuildCatalogTable3FromRows(table3, rows, dbIds) {
  const tbody = table3?.querySelector('tbody');
  if (!tbody) return;
  const empty7 = () => normalizeCatalogTable3Row7(['', '', '', '', '', '', '']);
  let data = Array.isArray(rows)
    ? rows.map((r) => normalizeCatalogTable3Row7(r))
    : [];
  if (data.length === 0) {
    data = Array.from({ length: CATALOG_TABLE3_BASE_ROW_COUNT }, () => empty7());
  } else {
    const target = Math.max(data.length, CATALOG_TABLE3_BASE_ROW_COUNT);
    while (data.length < target) {
      data.push(empty7());
    }
  }
  const ids = data.map((_, i) => {
    if (Array.isArray(dbIds) && i < dbIds.length) {
      const x = dbIds[i];
      return x != null && String(x).trim() !== '' ? String(x).trim() : '';
    }
    return '';
  });
  const templateRow = tbody.querySelector('tr');
  if (!templateRow) return;

  let trList = Array.from(tbody.querySelectorAll('tr'));
  while (trList.length > data.length) {
    trList.pop()?.remove();
    trList = Array.from(tbody.querySelectorAll('tr'));
  }
  while (trList.length < data.length) {
    const newRow = templateRow.cloneNode(true);
    newRow.querySelectorAll('input.chkInput').forEach((input) => {
      if (input instanceof HTMLInputElement) input.checked = false;
    });
    tbody.appendChild(newRow);
    trList = Array.from(tbody.querySelectorAll('tr'));
  }

  trList = Array.from(tbody.querySelectorAll('tr'));
  trList.forEach((tr, rowIdx) => {
    const rowData = data[rowIdx] || [];
    const tds = tr.querySelectorAll('td');
    const hid = ids[rowIdx] || '';
    if (hid) {
      tr.dataset.historyId = hid;
    } else {
      delete tr.dataset.historyId;
    }
    for (let c = 0; c < 7; c++) {
      const td = tds[c + 1];
      if (td) {
        td.textContent = rowData[c] ?? '';
        td.contentEditable = catalogApiEnabled() && Boolean(hid) ? 'true' : 'false';
        td.spellcheck = false;
      }
    }
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    if (cb instanceof HTMLInputElement) cb.checked = false;
  });

  const blockIdx = getCatalogMainBlockIndexForTable(table3);
  if (blockIdx >= 0) reapplyCatalogColumnFilterForBlock(blockIdx);
}

function snapshotCatalogTable3Cells7FromTr(tr) {
  if (!tr) return ['', '', '', '', '', '', ''];
  const tds = tr.querySelectorAll('td');
  const out = [];
  for (let i = 1; i <= 7; i++) {
    out.push((tds[i]?.textContent ?? '').trim());
  }
  return out;
}

function snapshotCatalogTable3RowsFromDom(table3) {
  const tbody = table3?.querySelector('tbody');
  if (!tbody) return [];
  return Array.from(tbody.querySelectorAll('tr')).map((tr) =>
    snapshotCatalogTable3Cells7FromTr(tr)
  );
}

async function apiPostHistoryRow(branchKey, patientId, examinationId, cells7) {
  const uid = getSessionUserId();
  const res = await fetch(
    `${getMedosmotrApiBase()}/api/catalog/${encodeURIComponent(branchKey)}/history`,
    {
      method: 'POST',
      headers: uid
        ? { 'Content-Type': 'application/json', 'x-user-id': uid }
        : { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientId: Number(patientId),
        examinationId: Number(examinationId),
        cells: cells7,
      }),
    }
  );
  if (!res.ok) {
    const t = await res.text();
    throw new Error(t || res.statusText);
  }
  return res.json();
}

async function apiPutHistoryRow(branchKey, rowId, cells7) {
  const uid = getSessionUserId();
  const res = await fetch(
    `${getMedosmotrApiBase()}/api/catalog/${encodeURIComponent(branchKey)}/history/${encodeURIComponent(String(rowId))}`,
    {
      method: 'PUT',
      headers: uid
        ? { 'Content-Type': 'application/json', 'x-user-id': uid }
        : { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cells: cells7 }),
    }
  );
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const t = await res.text();
    throw new Error(t || res.statusText);
  }
  return res.json();
}

async function apiDeleteHistoryRow(branchKey, rowId) {
  const uid = getSessionUserId();
  const res = await fetch(
    `${getMedosmotrApiBase()}/api/catalog/${encodeURIComponent(branchKey)}/history/${encodeURIComponent(String(rowId))}`,
    uid ? { method: 'DELETE', headers: { 'x-user-id': uid } } : { method: 'DELETE' }
  );
  if (!res.ok && res.status !== 404) {
    const t = await res.text();
    throw new Error(t || res.statusText);
  }
}

async function flushHistoryRowToApi(tr) {
  const key = currentCatalogLeafKey;
  const id = tr?.dataset?.historyId;
  if (!key || !id || !catalogApiEnabled() || suppressTable3BlurSave) return;
  try {
    const cells = snapshotCatalogTable3Cells7FromTr(tr);
    const r = await apiPutHistoryRow(key, id, cells);
    if (r === null) {
      return;
    }
    await refreshCatalogPatientTablesFromApi();
  } catch (e) {
    console.error(e);
    alert('Не удалось сохранить строку в БД: ' + (e?.message || e));
  }
}

function appendCatalogTable3DataRow(table3, cellValues) {
  const tbody = table3?.querySelector('tbody');
  if (!tbody) return;
  const vals = Array.isArray(cellValues) ? cellValues : [];
  const templateRow = tbody.querySelector('tr');
  if (!templateRow) return;
  const newRow = templateRow.cloneNode(true);
  newRow.querySelectorAll('input.chkInput').forEach((input) => {
    if (input instanceof HTMLInputElement) input.checked = false;
  });
  const tds = newRow.querySelectorAll('td');
  if (tds.length >= 8) {
    for (let i = 0; i < 7; i++) {
      const td = tds[i + 1];
      td.textContent = vals[i] ?? '';
      td.contentEditable = 'false';
    }
  }
  delete newRow.dataset.historyId;
  tbody.appendChild(newRow);
}

function clearCatalogTable3RowCells(tr) {
  if (!tr) return;
  delete tr.dataset.historyId;
  const tds = tr.querySelectorAll('td');
  for (let c = 1; c <= 7; c++) {
    if (tds[c]) {
      tds[c].textContent = '';
      tds[c].contentEditable = 'false';
    }
  }
  const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
  if (cb instanceof HTMLInputElement) cb.checked = false;
}

/** Удаляет отмеченные чекбоксом строки табл. 3 (любые строки; в tbody всегда остаётся минимум одна). */
async function deleteSelectedCatalogTable3Rows() {
  const tableBlocks = Array.from(
    document.querySelectorAll('.tablesCardInner .tableBlock')
  );
  const table3 = tableBlocks[2]?.querySelector('table.gridTable');
  const tbody = table3?.querySelector('tbody');
  if (!table3 || !tbody) return;

  const rows = Array.from(tbody.querySelectorAll('tr'));
  const selectedDomIndices = [];
  rows.forEach((tr, idx) => {
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    if (cb instanceof HTMLInputElement && cb.checked) {
      selectedDomIndices.push(idx);
    }
  });

  if (selectedDomIndices.length === 0) {
    alert(
      'Отметьте чекбокс слева у строки, которую нужно удалить.'
    );
    return;
  }

  if (
    !currentCatalogLeafKey ||
    !CATALOG_LEAF_KEYS.includes(currentCatalogLeafKey)
  ) {
    alert('Сначала выберите лист в каталоге.');
    return;
  }

  const key = currentCatalogLeafKey;
  const sortedIdx = [...selectedDomIndices].sort((a, b) => b - a);
  const toRemove = sortedIdx.map((i) => rows[i]).filter(Boolean);
  const apiIds = toRemove
    .map((tr) => tr.dataset.historyId)
    .filter((id) => id && String(id).trim() !== '');

  if (catalogApiEnabled() && apiIds.length > 0) {
    clearAllHistoryRowSaveTimers();
    suppressTable3BlurSave = true;
    try {
      await Promise.all(apiIds.map((id) => apiDeleteHistoryRow(key, id)));
      delete catalogTable3RowsOverrideByKey[key];
      delete catalogTable3ExtraRowsByKey[key];
      persistCatalogTable3StateToStorage();
      await refreshCatalogPatientTablesFromApi();
    } catch (e) {
      alert('Ошибка удаления в БД: ' + (e?.message || e));
    } finally {
      suppressTable3BlurSave = false;
    }
    return;
  }

  for (const tr of toRemove) {
    const trList = Array.from(tbody.querySelectorAll('tr'));
    if (!tr.parentElement || tr.parentElement !== tbody) continue;
    if (trList.length <= 1) {
      clearCatalogTable3RowCells(trList[0]);
      break;
    }
    const srcIdx = parseInt(tr.dataset.historySourceIdx || '', 10);
    if (Number.isInteger(srcIdx) && srcIdx >= 0 && srcIdx < currentCatalogTable3AllRows.length) {
      currentCatalogTable3AllRows.splice(srcIdx, 1);
      currentCatalogTable3AllRowIds.splice(srcIdx, 1);
      currentCatalogTable3AllExamIds.splice(srcIdx, 1);
    }
  }
  renderTable3ForSelectedExamContext();
}

if (sidebarCatalogContainer && sidebarCatalogBtn && sidebarCatalogDropdown) {
  // По умолчанию закрыто
  sidebarCatalogBtn.setAttribute('aria-expanded', 'false');

  const resetCatalogSubmenus = (dropdownEl) => {
    if (!dropdownEl) return;
    dropdownEl
      .querySelectorAll('.sidebarCatalogSub')
      .forEach((sub) => sub.classList.remove('isOpen'));

    dropdownEl
      .querySelectorAll('.sidebarCatalogRow[aria-expanded]')
      .forEach((row) => row.setAttribute('aria-expanded', 'false'));
  };

  // Уровневые строки (1 и 2) будут управлять раскрытием
  sidebarCatalogDropdown
    .querySelectorAll('.sidebarCatalogRow--lvl1, .sidebarCatalogRow--lvl2')
    .forEach((row) => row.setAttribute('aria-expanded', 'false'));

  if (sidebarCatalogDropdownTypes) {
    sidebarCatalogDropdownTypes
      .querySelectorAll('.sidebarCatalogRow--lvl1, .sidebarCatalogRow--lvl2')
      .forEach((row) => row.setAttribute('aria-expanded', 'false'));
  }

  if (sidebarCatalogDropdownVaccines) {
    sidebarCatalogDropdownVaccines
      .querySelectorAll('.sidebarCatalogRow--lvl1, .sidebarCatalogRow--lvl2')
      .forEach((row) => row.setAttribute('aria-expanded', 'false'));
  }
  if (sidebarCatalogDropdownReasons) {
    sidebarCatalogDropdownReasons
      .querySelectorAll('.sidebarCatalogRow--lvl1, .sidebarCatalogRow--lvl2')
      .forEach((row) => row.setAttribute('aria-expanded', 'false'));
  }
  if (sidebarCatalogDropdownPositions) {
    sidebarCatalogDropdownPositions
      .querySelectorAll('.sidebarCatalogRow--lvl1, .sidebarCatalogRow--lvl2')
      .forEach((row) => row.setAttribute('aria-expanded', 'false'));
  }

  sidebarCatalogBtn.setAttribute('data-catalog-mode', 'main');

  sidebarCatalogBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const mode = sidebarCatalogBtn.getAttribute('data-catalog-mode') || 'main';
    const activeDropdown =
      mode === 'types' && sidebarCatalogDropdownTypes
        ? sidebarCatalogDropdownTypes
        : mode === 'vaccines' && sidebarCatalogDropdownVaccines
          ? sidebarCatalogDropdownVaccines
          : mode === 'reasons' && sidebarCatalogDropdownReasons
            ? sidebarCatalogDropdownReasons
            : mode === 'positions' && sidebarCatalogDropdownPositions
              ? sidebarCatalogDropdownPositions
        : sidebarCatalogDropdown;
    if (!activeDropdown) return;

    const isOpen = activeDropdown.classList.toggle('isOpen');
    sidebarCatalogBtn.setAttribute('aria-expanded', String(isOpen));

    [
      sidebarCatalogDropdown,
      sidebarCatalogDropdownTypes,
      sidebarCatalogDropdownVaccines,
      sidebarCatalogDropdownReasons,
      sidebarCatalogDropdownPositions,
    ]
      .filter((dropdownEl) => dropdownEl && dropdownEl !== activeDropdown)
      .forEach((dropdownEl) => dropdownEl.classList.remove('isOpen'));
    if (isOpen) resetCatalogSubmenus(activeDropdown);
  });

  // Не закрывать при клике внутри
  sidebarCatalogDropdown.addEventListener('click', (e) => {
    e.stopPropagation();

    const target = e.target;

    // Данные в таблицах появляются ТОЛЬКО по клику на чекбокс.
    if (target instanceof Element && target.closest('.chk')) {
        // При клике по чекбоксу раскрытие уровней не трогаем.
        return;
    }

    const row = target instanceof Element ? target.closest('.sidebarCatalogRow') : null;
    if (!row) return;

    // Раскрываем только lvl1 и lvl2 (у lvl3 раскрытия нет)
    if (
      !row.classList.contains('sidebarCatalogRow--lvl1') &&
      !row.classList.contains('sidebarCatalogRow--lvl2')
    ) {
      return;
    }

    // В дереве submenu всегда идёт как следующий сосед
    const submenu = row.nextElementSibling;
    if (
      !submenu ||
      !(submenu instanceof HTMLElement) ||
      !submenu.classList.contains('sidebarCatalogSub')
    ) {
      return;
    }

    // Закрываем другие подуровни в том же контейнере
    const container = row.parentElement;
    if (container) {
      Array.from(container.querySelectorAll(':scope > .sidebarCatalogSub')).forEach(
        (other) => {
          if (other !== submenu) other.classList.remove('isOpen');
        }
      );
    }

    const willOpen = !submenu.classList.contains('isOpen');
    submenu.classList.toggle('isOpen', willOpen);
    row.setAttribute('aria-expanded', String(willOpen));
  });

  if (sidebarCatalogDropdownTypes) {
    sidebarCatalogDropdownTypes.addEventListener('click', (e) => {
      e.stopPropagation();

      const target = e.target;

      // Для чекбоксов не запускаем раскрытие по строке
      if (target instanceof Element && target.closest('.chk')) {
        return;
      }

      const row = target instanceof Element ? target.closest('.sidebarCatalogRow') : null;
      if (!row) return;

      if (!row.classList.contains('sidebarCatalogRow--lvl1')) {
        return;
      }

      const submenu = row.nextElementSibling;
      if (
        !submenu ||
        !(submenu instanceof HTMLElement) ||
        !submenu.classList.contains('sidebarCatalogSub')
      ) {
        return;
      }

      const willOpen = !submenu.classList.contains('isOpen');
      submenu.classList.toggle('isOpen', willOpen);
      row.setAttribute('aria-expanded', String(willOpen));
    });

    // Для каталога "Типы медосмотров" — одиночный выбор в листах
    const getTypesDictRows = () => {
      if (!typesDictTableBlock) return [];
      return Array.from(
        typesDictTableBlock.querySelectorAll('.gridTable tbody tr')
      );
    };

    const ensureTypesDictPlaceholderRows = (targetRows = 15) => {
      if (!typesDictTableBlock) return;
      const tbody = typesDictTableBlock.querySelector('.gridTable tbody');
      if (!tbody) return;

      let rows = Array.from(tbody.querySelectorAll('tr'));
      if (!rows.length) return;

      const templateRow = rows[0];
      while (rows.length > targetRows) {
        const last = rows.pop();
        last?.remove();
      }

      while (rows.length < targetRows) {
        const newRow = templateRow.cloneNode(true);
        newRow.querySelectorAll('td').forEach((td, idx) => {
          if (idx > 0) td.textContent = '';
        });
        newRow
          .querySelectorAll('input.chkInput')
          .forEach((input) => (input.checked = false));
        tbody.appendChild(newRow);
        rows.push(newRow);
      }
    };

    const clearTypesDictTable = () => {
      ensureTypesDictPlaceholderRows();
      getTypesDictRows().forEach((row) => {
        const tds = Array.from(row.querySelectorAll('td'));
        tds.slice(1).forEach((td) => {
          td.textContent = '';
        });
      });
    };

    const fillTypesDictTable = (key) => {
      syncTypesDictGridFromStore(key);
    };

    ensureTypesDictPlaceholderRows();

    let suppressTypesCatalogCheckboxChange = false;
    sidebarCatalogDropdownTypes.addEventListener('change', (e) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement)) return;
      if (!target.classList.contains('chkInput')) return;
      if (suppressTypesCatalogCheckboxChange) return;

      const keyEl = target.closest('[data-key]');
      const key = keyEl?.getAttribute('data-key');
      const leafKeys = ['types_pretrip', 'types_vaccination'];
      if (!key || !leafKeys.includes(key)) return;

      if (target.checked) {
        suppressTypesCatalogCheckboxChange = true;
        sidebarCatalogDropdownTypes.querySelectorAll('[data-key]').forEach((btn) => {
          const k = btn.getAttribute('data-key');
          if (!k || !leafKeys.includes(k) || k === key) return;
          const input = btn.querySelector('input.chkInput');
          if (input) input.checked = false;
        });
        suppressTypesCatalogCheckboxChange = false;
        currentTypesDictLeafKey = key;
        fillTypesDictTable(key);
      } else {
        currentTypesDictLeafKey = 'types_pretrip';
        clearTypesDictTable();
      }
    });
  }

  if (sidebarCatalogDropdownVaccines) {
    sidebarCatalogDropdownVaccines.addEventListener('click', (e) => {
      e.stopPropagation();

      const target = e.target;
      if (target instanceof Element && target.closest('.chk')) {
        return;
      }

      const row =
        target instanceof Element ? target.closest('.sidebarCatalogRow') : null;
      if (!row) return;
      if (!row.classList.contains('sidebarCatalogRow--lvl1')) return;

      const submenu = row.nextElementSibling;
      if (
        !submenu ||
        !(submenu instanceof HTMLElement) ||
        !submenu.classList.contains('sidebarCatalogSub')
      ) {
        return;
      }

      const willOpen = !submenu.classList.contains('isOpen');
      submenu.classList.toggle('isOpen', willOpen);
      row.setAttribute('aria-expanded', String(willOpen));
    });

    const getVaccineKindsRows = () => {
      const block = document.getElementById('vaccineKindsDictTableBlock');
      if (!block) return [];
      return Array.from(block.querySelectorAll('.gridTable tbody tr'));
    };

    const ensureVaccineKindsPlaceholderRows = (targetRows = 15) => {
      const block = document.getElementById('vaccineKindsDictTableBlock');
      const tbody = block?.querySelector('.gridTable tbody');
      if (!tbody) return;

      let rows = Array.from(tbody.querySelectorAll('tr'));
      if (!rows.length) return;
      const templateRow = rows[0];

      while (rows.length > targetRows) {
        const last = rows.pop();
        last?.remove();
      }

      while (rows.length < targetRows) {
        const newRow = templateRow.cloneNode(true);
        newRow.querySelectorAll('td').forEach((td, idx) => {
          if (idx > 0) td.textContent = '';
        });
        newRow
          .querySelectorAll('input.chkInput')
          .forEach((input) => (input.checked = false));
        tbody.appendChild(newRow);
        rows.push(newRow);
      }
    };

    const clearVaccineKindsTable = () => {
      ensureVaccineKindsPlaceholderRows();
      getVaccineKindsRows().forEach((row) => {
        const tds = Array.from(row.querySelectorAll('td'));
        tds.slice(1).forEach((td) => {
          td.textContent = '';
        });
      });
    };

    const fillVaccineKindsTable = (key) => {
      if (key !== 'vaccines_root') return;
      ensureVaccineKindsPlaceholderRows();
      syncVaccineKindsGridFromStore();
    };

    sidebarCatalogDropdownVaccines.addEventListener('change', (e) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement)) return;
      if (!target.classList.contains('chkInput')) return;
      const keyEl = target.closest('[data-key]');
      const key = keyEl?.getAttribute('data-key');
      if (!key) return;

      if (target.checked) {
        fillVaccineKindsTable(key);
      } else {
        clearVaccineKindsTable();
      }
    });

    ensureVaccineKindsPlaceholderRows();
    clearVaccineKindsTable();
  }

  if (sidebarCatalogDropdownReasons) {
    sidebarCatalogDropdownReasons.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    const getReasonsRows = () => {
      const block = document.getElementById('reasonsDictTableBlock');
      if (!block) return [];
      return Array.from(block.querySelectorAll('.gridTable tbody tr'));
    };

    const ensureReasonsPlaceholderRows = (targetRows = 15) => {
      const block = document.getElementById('reasonsDictTableBlock');
      const tbody = block?.querySelector('.gridTable tbody');
      if (!tbody) return;
      let rows = Array.from(tbody.querySelectorAll('tr'));
      if (!rows.length) return;
      const templateRow = rows[0];

      while (rows.length > targetRows) {
        const last = rows.pop();
        last?.remove();
      }
      while (rows.length < targetRows) {
        const newRow = templateRow.cloneNode(true);
        newRow.querySelectorAll('td').forEach((td, idx) => {
          if (idx > 0) td.textContent = '';
        });
        newRow
          .querySelectorAll('input.chkInput')
          .forEach((input) => (input.checked = false));
        tbody.appendChild(newRow);
        rows.push(newRow);
      }
    };

    const clearReasonsTable = () => {
      ensureReasonsPlaceholderRows();
      getReasonsRows().forEach((row) => {
        const tds = Array.from(row.querySelectorAll('td'));
        tds.slice(1).forEach((td) => {
          td.textContent = '';
        });
      });
    };

    const fillReasonsTable = (key) => {
      if (key !== 'reasons_root') return;
      ensureReasonsPlaceholderRows();
      syncReasonsDictGridFromStore();
    };

    sidebarCatalogDropdownReasons.addEventListener('change', (e) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement)) return;
      if (!target.classList.contains('chkInput')) return;
      const keyEl = target.closest('[data-key]');
      const key = keyEl?.getAttribute('data-key');
      if (!key) return;

      if (target.checked) {
        fillReasonsTable(key);
      } else {
        clearReasonsTable();
      }
    });

    ensureReasonsPlaceholderRows();
    clearReasonsTable();
  }

  if (sidebarCatalogDropdownPositions) {
    sidebarCatalogDropdownPositions.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    const getPositionsRows = () => {
      const block = document.getElementById('positionsDictTableBlock');
      if (!block) return [];
      return Array.from(block.querySelectorAll('.gridTable tbody tr'));
    };

    const ensurePositionsPlaceholderRows = (targetRows = 15) => {
      const block = document.getElementById('positionsDictTableBlock');
      const tbody = block?.querySelector('.gridTable tbody');
      if (!tbody) return;
      let rows = Array.from(tbody.querySelectorAll('tr'));
      if (!rows.length) return;
      const templateRow = rows[0];

      while (rows.length > targetRows) {
        const last = rows.pop();
        last?.remove();
      }
      while (rows.length < targetRows) {
        const newRow = templateRow.cloneNode(true);
        newRow.querySelectorAll('td').forEach((td, idx) => {
          if (idx > 0) td.textContent = '';
        });
        newRow
          .querySelectorAll('input.chkInput')
          .forEach((input) => (input.checked = false));
        tbody.appendChild(newRow);
        rows.push(newRow);
      }
    };

    const clearPositionsTable = () => {
      ensurePositionsPlaceholderRows();
      getPositionsRows().forEach((row) => {
        const tds = Array.from(row.querySelectorAll('td'));
        tds.slice(1).forEach((td) => {
          td.textContent = '';
        });
      });
    };

    const fillPositionsTable = (key) => {
      if (key !== 'positions_root') return;
      ensurePositionsPlaceholderRows();
      syncPositionsDictGridFromStore();
    };

    sidebarCatalogDropdownPositions.addEventListener('change', (e) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement)) return;
      if (!target.classList.contains('chkInput')) return;
      const keyEl = target.closest('[data-key]');
      const key = keyEl?.getAttribute('data-key');
      if (!key) return;

      if (target.checked) {
        fillPositionsTable(key);
      } else {
        clearPositionsTable();
      }
    });

    ensurePositionsPlaceholderRows();
    clearPositionsTable();
  }

  // Каскадное поведение чекбоксов: только 1 выбранный, при снятии — очищаем таблицы
  let suppressCatalogCheckboxChange = false;

  const clearCatalogTables = () => {
    currentCatalogLeafKey = null;
    lastCatalogDemoBundle = null;
    currentCatalogSelectedPatientId = null;
    catalogColumnFilterByBlock[0] = null;
    catalogColumnFilterByBlock[1] = null;
    catalogColumnFilterByBlock[2] = null;
    const blocks = Array.from(
      document.querySelectorAll('.tablesCardInner .tableBlock')
    );
    const table1Clear = blocks[0]?.querySelector('table.gridTable');
    const table2Clear = blocks[1]?.querySelector('table.gridTable');
    if (table1Clear) trimMainCatalogGridToDefaultRows(table1Clear);
    if (table2Clear) trimMainCatalogGridToDefaultRows(table2Clear);
    const table3Clear = blocks[2]?.querySelector('table.gridTable');
    if (table3Clear) trimCatalogTable3ToBaseRows(table3Clear);
    blocks.forEach((block) => {
      const table = block.querySelector('table.gridTable');
      if (!table) return;

      table.querySelectorAll('tbody tr').forEach((tr) => {
        tr.classList.remove('isHidden');
        const tds = Array.from(tr.querySelectorAll('td'));
        // td[0] = ячейка с чекбоксом, очищаем текст только начиная с td[1]
        tds.slice(1).forEach((td) => {
          td.textContent = '';
        });
      });
    });
  };

  sidebarCatalogDropdown.addEventListener('change', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (!target.classList.contains('chkInput')) return;
    if (suppressCatalogCheckboxChange) return;

    const keyEl = target.closest('[data-key]');
    const key = keyEl?.getAttribute('data-key');
    if (!key || !CATALOG_LEAF_KEYS.includes(key)) return;

    const forcedBranch = getSessionBranchIdOrAll();
    if (forcedBranch !== 'all' && key !== forcedBranch) {
      target.checked = false;
      setAuthError(`Этот пользователь привязан к филиалу ${forcedBranch}.`);
      return;
    }

    if (target.checked) {
      suppressCatalogCheckboxChange = true;
      // Снимаем выбор с остальных листовых пунктов
      sidebarCatalogDropdown.querySelectorAll('[data-key]').forEach((btn) => {
        const k = btn.getAttribute('data-key');
        if (!k || !CATALOG_LEAF_KEYS.includes(k) || k === key) return;
        const input = btn.querySelector('input.chkInput');
        if (input) input.checked = false;
      });
      suppressCatalogCheckboxChange = false;

      void renderCatalogData(key);
    } else {
      // Сняли выбранный пункт
      clearCatalogTables();
    }
  });
}

/** Табл. 2–3: пустые (шаблон), без привязки к БД по истории. */
function clearMainCatalogTables23() {
  currentCatalogSelectedExamRowIndex = null;
  currentCatalogSelectedExamId = '';
  currentCatalogTable2Rows = [];
  currentCatalogTable2RowIds = [];
  currentCatalogTable3AllRows = [];
  currentCatalogTable3AllRowIds = [];
  currentCatalogTable3AllExamIds = [];
  catalogColumnFilterByBlock[1] = null;
  catalogColumnFilterByBlock[2] = null;
  const blocks = Array.from(
    document.querySelectorAll('.tablesCardInner .tableBlock')
  );
  const table2 = blocks[1]?.querySelector('table.gridTable');
  const table3 = blocks[2]?.querySelector('table.gridTable');
  if (!table2 || !table3) return;
  rebuildMainCatalogGridFromRows(table2, [], 9);
  rebuildCatalogTable3FromRows(table3, [], undefined);
  const k = currentCatalogLeafKey;
  if (k) {
    delete catalogTable3DbIdsByKey[k];
  }
}

function applyCatalogPatientDetailToMainTables(detail, fromApi) {
  const blocks = Array.from(
    document.querySelectorAll('.tablesCardInner .tableBlock')
  );
  const table2 = blocks[1]?.querySelector('table.gridTable');
  const table3 = blocks[2]?.querySelector('table.gridTable');
  if (!table2 || !table3) return;

  const t2 = Array.isArray(detail?.table2) ? detail.table2 : [];
  const t2Ids = Array.isArray(detail?.table2RowIds) ? detail.table2RowIds : [];
  const t3 = Array.isArray(detail?.table3) ? detail.table3 : [];
  const ids = Array.isArray(detail?.table3RowIds) ? detail.table3RowIds : [];
  const t3ExamIds = Array.isArray(detail?.table3ExamRowIds)
    ? detail.table3ExamRowIds
    : [];

  currentCatalogTable2Rows = t2.map((r) => normalizeCatalogTable2Row9(r));
  currentCatalogTable2RowIds = currentCatalogTable2Rows.map((_, i) => {
    const x = t2Ids[i];
    return x != null && String(x).trim() !== '' ? String(x).trim() : '';
  });
  currentCatalogTable3AllRows = t3.map((r) => normalizeCatalogTable3Row7(r));
  currentCatalogTable3AllRowIds = currentCatalogTable3AllRows.map((_, i) => {
    const x = ids[i];
    return x != null && String(x).trim() !== '' ? String(x).trim() : '';
  });
  currentCatalogTable3AllExamIds = currentCatalogTable3AllRows.map((_, i) => {
    const x = t3ExamIds[i];
    return x != null && String(x).trim() !== '' ? String(x).trim() : '';
  });
  currentCatalogTable3AllRows.forEach((r, i) => {
    r.__examId = currentCatalogTable3AllExamIds[i] || '';
  });
  currentCatalogSelectedExamRowIndex = null;
  currentCatalogSelectedExamId = '';

  rebuildMainCatalogGridFromRows(table2, currentCatalogTable2Rows, 9);
  rebuildCatalogTable3FromRows(table3, [], undefined);

  const key = currentCatalogLeafKey;
  if (key) {
    delete catalogTable3DbIdsByKey[key];
  }
}

async function syncCatalogExamSelectionFromTable2(table2) {
  if (!table2) return;
  const tbody = table2.querySelector('tbody');
  if (!tbody) return;
  const dataRows = Array.from(tbody.querySelectorAll('tr'));
  const selected = dataRows.filter((tr) => {
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    return cb instanceof HTMLInputElement && cb.checked;
  });
  if (selected.length !== 1) {
    currentCatalogSelectedExamRowIndex = null;
    renderTable3ForSelectedExamContext();
    return;
  }
  const tr = selected[0];
  const rowIdx = dataRows.indexOf(tr);
  if (rowIdx < 0 || rowIdx >= currentCatalogTable2Rows.length) {
    currentCatalogSelectedExamRowIndex = null;
    renderTable3ForSelectedExamContext();
    return;
  }
  currentCatalogSelectedExamRowIndex = rowIdx;
  currentCatalogSelectedExamId = getExamContextByRowIndex(rowIdx)?.examId || '';
  renderTable3ForSelectedExamContext();
}

async function refreshCatalogPatientTablesFromApi() {
  const key = currentCatalogLeafKey;
  const pid = currentCatalogSelectedPatientId;
  const selectedExamIdxBefore = currentCatalogSelectedExamRowIndex;
  const selectedExamIdBefore = currentCatalogSelectedExamId;
  if (
    !key ||
    !pid ||
    !CATALOG_LEAF_KEYS.includes(key) ||
    !catalogApiEnabled()
  ) {
    return;
  }
  try {
    const base = getMedosmotrApiBase();
    const uid = getSessionUserId();
    const res = await fetch(
      `${base}/api/catalog/${encodeURIComponent(key)}/patient/${encodeURIComponent(pid)}`,
      uid ? { headers: { 'x-user-id': uid } } : undefined
    );
    if (!res.ok) return;
    const j = await res.json();
    if (
      j &&
      Array.isArray(j.table2) &&
      Array.isArray(j.table2RowIds) &&
      Array.isArray(j.table3) &&
      Array.isArray(j.table3RowIds) &&
      Array.isArray(j.table3ExamRowIds)
    ) {
      applyCatalogPatientDetailToMainTables(j, true);
      let restoreIdx = -1;
      if (selectedExamIdBefore) {
        restoreIdx = currentCatalogTable2RowIds.findIndex((x) => x === selectedExamIdBefore);
      }
      if (restoreIdx < 0 && Number.isInteger(selectedExamIdxBefore)) {
        if (selectedExamIdxBefore >= 0 && selectedExamIdxBefore < currentCatalogTable2Rows.length) {
          restoreIdx = selectedExamIdxBefore;
        }
      }
      if (restoreIdx >= 0) {
        currentCatalogSelectedExamRowIndex = restoreIdx;
        currentCatalogSelectedExamId = getExamContextByRowIndex(restoreIdx)?.examId || '';
        const blocks = Array.from(document.querySelectorAll('.tablesCardInner .tableBlock'));
        const table2 = blocks[1]?.querySelector('table.gridTable');
        const tr = table2?.querySelectorAll('tbody tr')?.[restoreIdx];
        const cb = tr?.querySelector('input.chkInput:not(.chkInputSelectAll)');
        if (cb instanceof HTMLInputElement) {
          cb.checked = true;
          tr.classList.add('isSelected');
        }
      }
      renderTable3ForSelectedExamContext();
    }
  } catch (e) {
    console.error(e);
  }
}

/**
 * Ровно одна отмеченная строка в табл. 1 → грузим её осмотры и историю.
 * Ноль или несколько → табл. 2–3 очищаем.
 */
async function syncCatalogPatientSelectionFromTable1(table1) {
  if (!currentCatalogLeafKey || !CATALOG_LEAF_KEYS.includes(currentCatalogLeafKey)) {
    return;
  }
  const tbody = table1?.querySelector('tbody');
  if (!tbody) return;

  const dataRows = Array.from(tbody.querySelectorAll('tr'));
  const selected = dataRows.filter((tr) => {
    const cb = tr.querySelector('input.chkInput:not(.chkInputSelectAll)');
    return cb instanceof HTMLInputElement && cb.checked;
  });

  if (selected.length !== 1) {
    currentCatalogSelectedPatientId = null;
    clearMainCatalogTables23();
    return;
  }

  const tr = selected[0];
  const rowIdx = dataRows.indexOf(tr);
  const patientIdAttr =
    tr.dataset.patientId && String(tr.dataset.patientId).trim() !== ''
      ? String(tr.dataset.patientId).trim()
      : '';

  const useApi =
    typeof window !== 'undefined' && window.MEDOSMOTR_USE_API !== false;
  const key = currentCatalogLeafKey;

  if (useApi) {
    if (!patientIdAttr) {
      currentCatalogSelectedPatientId = null;
      clearMainCatalogTables23();
      return;
    }
    currentCatalogSelectedPatientId = patientIdAttr;
    try {
      const base = getMedosmotrApiBase();
      const uid = getSessionUserId();
      const res = await fetch(
        `${base}/api/catalog/${encodeURIComponent(key)}/patient/${encodeURIComponent(patientIdAttr)}`,
        uid ? { headers: { 'x-user-id': uid } } : undefined
      );
      if (!res.ok) {
        currentCatalogSelectedPatientId = null;
        clearMainCatalogTables23();
        return;
      }
      const j = await res.json();
      if (
        j &&
        Array.isArray(j.table2) &&
        Array.isArray(j.table2RowIds) &&
        Array.isArray(j.table3) &&
        Array.isArray(j.table3RowIds) &&
        Array.isArray(j.table3ExamRowIds)
      ) {
        applyCatalogPatientDetailToMainTables(j, true);
      } else {
        clearMainCatalogTables23();
      }
    } catch {
      currentCatalogSelectedPatientId = null;
      clearMainCatalogTables23();
    }
    return;
  }

  // Демо без API: строка i → i-я строка из встроенных table2/table3
  if (!lastCatalogDemoBundle || lastCatalogDemoBundle.key !== key) {
    currentCatalogSelectedPatientId = null;
    clearMainCatalogTables23();
    return;
  }
  const d = lastCatalogDemoBundle.d;
  const i = rowIdx;
  currentCatalogSelectedPatientId = String(i);
  const t2 =
    Array.isArray(d.table2) && d.table2[i] != null ? [d.table2[i]] : [];
  const t3 =
    Array.isArray(d.table3) && d.table3[i] != null ? [d.table3[i]] : [];
  applyCatalogPatientDetailToMainTables(
    { table2: t2, table2RowIds: [], table3: t3, table3RowIds: [], table3ExamRowIds: [] },
    false
  );
}

async function renderCatalogData(key) {
  const forcedBranch = getSessionBranchIdOrAll();
  if (forcedBranch !== 'all' && key !== forcedBranch) {
    setAuthError(`Нет доступа к филиалу ${key}. Доступен только ${forcedBranch}.`);
    return;
  }
  const blocks = Array.from(
    document.querySelectorAll('.tablesCardInner .tableBlock')
  );
  if (blocks.length < 3) return;

  const table1 = blocks[0]?.querySelector('table.gridTable');
  const table2 = blocks[1]?.querySelector('table.gridTable');
  const table3 = blocks[2]?.querySelector('table.gridTable');
  if (!table1 || !table2 || !table3) return;

  clearAllHistoryRowSaveTimers();

  const resetTableCheckboxes = (t) => {
    t.querySelectorAll('input.chkInput').forEach((cb) => {
      if (cb instanceof HTMLInputElement) cb.checked = false;
    });
    t.querySelectorAll('tbody tr').forEach((tr) => {
      tr.classList.remove('isSelected');
    });
  };

  // При смене выбранной папки сбрасываем выбор строк.
  resetTableCheckboxes(table1);
  resetTableCheckboxes(table2);
  resetTableCheckboxes(table3);

  const badge1 = blocks[0]?.querySelector('.tableVolumeBadge');

  let dFromApi = null;
  const useApi =
    typeof window !== 'undefined' && window.MEDOSMOTR_USE_API !== false;
  if (useApi) {
    try {
      const base = getMedosmotrApiBase();
      const uid = getSessionUserId();
      const res = await fetch(
        `${base}/api/catalog/${encodeURIComponent(key)}`,
        uid ? { headers: { 'x-user-id': uid } } : undefined
      );
      if (res.ok) {
        const j = await res.json();
        if (j && Array.isArray(j.table1)) {
          dFromApi = j;
        }
      }
    } catch {
      /* оставляем встроенные демо-данные */
    }
  }

  const dataByKey = {
    '10960': {
      table1: [
        ['2026-01-10', '2026-01-10', 'Иванов', 'Иван', 'Иванович', 'М', '34', 'Врач терапевт', 'Поликлиника 1', 'Категория А'],
        ['2026-02-05', '2026-02-05', 'Петров', 'Пётр', 'Сергеевич', 'М', '41', 'Медсестра', 'Отделение вакцинации', 'Категория В'],
        ['2026-03-01', '2026-03-01', 'Сидорова', 'Анна', 'Леонидовна', 'Ж', '29', 'Врач стоматолог', 'Стоматология 10960', 'Категория А'],
        ['2026-03-15', '2026-03-15', 'Кузнецов', 'Алексей', 'Олегович', 'М', '37', 'Специалист по кадрам', 'Кадровый отдел', 'Категория С'],
        ['2026-04-02', '2026-04-02', 'Морозова', 'Екатерина', 'Андреевна', 'Ж', '33', 'Врач педиатр', 'Поликлиника 2', 'Категория В'],
      ],
      table2: [
        ['2026-01-10', '2026-01-10', 'Плановый', 'Осмотр', '180', 'С-10960', 'Положительный', 'Виды прививок A', 'Причина X'],
        ['2026-02-05', '2026-02-05', 'Плановый', 'Осмотр', '165', 'С-22005', 'Положительный', 'Виды прививок B', 'Причина Y'],
        ['2026-03-01', '2026-03-01', 'Внеплановый', 'Осмотр', '200', 'С-31001', 'Отрицательный', 'Виды прививок A', 'Причина Z'],
        ['2026-03-15', '2026-03-15', 'Плановый', 'Осмотр', '150', 'С-31501', 'Положительный', 'Виды прививок C', '—'],
        ['2026-04-02', '2026-04-02', 'Внеплановый', 'Осмотр', '190', 'С-40201', 'Отрицательный', 'Виды прививок B', 'Причина W'],
      ],
      table3: [
        ['2025-12-01', '2026-12-01', 'Запись 1', 'Плановый', 'С-951', 'Положительный', 'Виды прививок A', '—'],
        ['2025-11-10', '2026-11-10', 'Запись 2', 'Плановый', 'С-952', 'Положительный', 'Виды прививок B', '—'],
        ['2025-10-22', '2026-10-22', 'Запись 3', 'Внеплановый', 'С-953', 'Отрицательный', 'Виды прививок A', '—'],
        ['2025-09-05', '2026-09-05', 'Запись 4', 'Плановый', 'С-954', 'Отрицательный', 'Виды прививок C', '—'],
        ['2025-08-18', '2026-08-18', 'Запись 5', 'Внеплановый', 'С-955', 'Положительный', 'Виды прививок B', '—'],
      ],
    },
    '10980': {
      table1: [
        ['2026-01-12', '2026-01-12', 'Алексеев', 'Сергей', 'Павлович', 'М', '38', 'Водитель', 'Транспорт', 'Категория B'],
        ['2026-02-20', '2026-02-20', 'Борисова', 'Мария', 'Викторовна', 'Ж', '31', 'Врач ЛФК', 'Кабинет ЛФК 10980', 'Категория А'],
        ['2026-03-08', '2026-03-08', 'Васильев', 'Дмитрий', 'Игоревич', 'М', '27', 'Медбрат', 'Стационар', 'Категория C'],
        ['2026-03-22', '2026-03-22', 'Громова', 'Наталья', 'Петровна', 'Ж', '44', 'Врач терапевт', 'Поликлиника 3', 'Категория B'],
        ['2026-04-11', '2026-04-11', 'Ефимов', 'Артём', 'Сергеевич', 'М', '35', 'Специалист по охране труда', 'ОТиТБ', 'Категория A'],
      ],
      table2: [
        ['2026-01-12', '2026-01-12', 'Плановый', 'Осмотр', '210', 'С-10980-01', 'Положительный', 'Виды прививок D', 'Причина 1'],
        ['2026-02-20', '2026-02-20', 'Плановый', 'Осмотр', '175', 'С-10980-02', 'Отрицательный', 'Виды прививок B', 'Причина 2'],
        ['2026-03-08', '2026-03-08', 'Внеплановый', 'Осмотр', '160', 'С-10980-03', 'Положительный', 'Виды прививок A', '—'],
        ['2026-03-22', '2026-03-22', 'Плановый', 'Осмотр', '190', 'С-10980-04', 'Положительный', 'Виды прививок C', 'Причина 3'],
        ['2026-04-11', '2026-04-11', 'Внеплановый', 'Осмотр', '185', 'С-10980-05', 'Отрицательный', 'Виды прививок D', 'Причина 4'],
      ],
      table3: [
        ['2025-12-15', '2026-12-15', 'Запись 1', 'Плановый', 'С-981', 'Отрицательный', 'Виды прививок D', '—'],
        ['2025-11-02', '2026-11-02', 'Запись 2', 'Плановый', 'С-982', 'Положительный', 'Виды прививок A', '—'],
        ['2025-10-09', '2026-10-09', 'Запись 3', 'Внеплановый', 'С-983', 'Положительный', 'Виды прививок C', '—'],
        ['2025-09-26', '2026-09-26', 'Запись 4', 'Плановый', 'С-984', 'Отрицательный', 'Виды прививок B', '—'],
        ['2025-08-30', '2026-08-30', 'Запись 5', 'Внеплановый', 'С-985', 'Положительный', 'Виды прививок D', '—'],
      ],
    },
    med_10960: {
      table1: [
        ['2026-01-18', '2026-01-18', 'Захарова', 'Людмила', 'Алексеевна', 'Ж', '39', 'Врач', 'Мед.служба 10960', 'Категория B'],
        ['2026-02-26', '2026-02-26', 'Ковалёв', 'Станислав', 'Иванович', 'М', '52', 'Врач хирург', 'Мед.служба 10960', 'Категория A'],
        ['2026-03-11', '2026-03-11', 'Лебедева', 'Ольга', 'Сергеевна', 'Ж', '28', 'Медсестра', 'Мед.служба 10960', 'Категория C'],
        ['2026-03-27', '2026-03-27', 'Марков', 'Роман', 'Петрович', 'М', '33', 'Фельдшер', 'Мед.служба 10960', 'Категория B'],
        ['2026-04-06', '2026-04-06', 'Никитина', 'Татьяна', 'Дмитриевна', 'Ж', '36', 'Врач терапевт', 'Мед.служба 10960', 'Категория A'],
      ],
      table2: [
        ['2026-01-18', '2026-01-18', 'Профилактический', 'Осмотр', '205', 'MED-10960-01', 'Положительный', 'Виды прививок A', '—'],
        ['2026-02-26', '2026-02-26', 'Профилактический', 'Осмотр', '170', 'MED-10960-02', 'Отрицательный', 'Виды прививок B', 'Причина'],
        ['2026-03-11', '2026-03-11', 'Профилактический', 'Осмотр', '160', 'MED-10960-03', 'Положительный', 'Виды прививок C', '—'],
        ['2026-03-27', '2026-03-27', 'Профилактический', 'Осмотр', '150', 'MED-10960-04', 'Отрицательный', 'Виды прививок A', '—'],
        ['2026-04-06', '2026-04-06', 'Профилактический', 'Осмотр', '195', 'MED-10960-05', 'Положительный', 'Виды прививок B', '—'],
      ],
      table3: [
        ['2025-12-20', '2026-12-20', 'Запись 1', 'Плановый', 'MED-951', 'Положительный', 'Виды прививок A', '—'],
        ['2025-11-21', '2026-11-21', 'Запись 2', 'Плановый', 'MED-952', 'Отрицательный', 'Виды прививок B', '—'],
        ['2025-10-12', '2026-10-12', 'Запись 3', 'Плановый', 'MED-953', 'Положительный', 'Виды прививок C', '—'],
        ['2025-09-03', '2026-09-03', 'Запись 4', 'Внеплановый', 'MED-954', 'Положительный', 'Виды прививок A', '—'],
        ['2025-08-24', '2026-08-24', 'Запись 5', 'Внеплановый', 'MED-955', 'Отрицательный', 'Виды прививок B', '—'],
      ],
    },
    med_10970: {
      table1: [
        ['2026-01-05', '2026-01-05', 'Орлова', 'Вероника', 'Ильинична', 'Ж', '30', 'Врач', 'Мед.служба 10970', 'Категория A'],
        ['2026-02-09', '2026-02-09', 'Романов', 'Андрей', 'Геннадьевич', 'М', '45', 'Врач', 'Мед.служба 10970', 'Категория B'],
        ['2026-03-14', '2026-03-14', 'Смирнова', 'Валерия', 'Олеговна', 'Ж', '27', 'Медсестра', 'Мед.служба 10970', 'Категория C'],
        ['2026-03-29', '2026-03-29', 'Тимофеев', 'Максим', 'Анатольевич', 'М', '38', 'Фельдшер', 'Мед.служба 10970', 'Категория B'],
        ['2026-04-16', '2026-04-16', 'Федорова', 'Елена', 'Владимировна', 'Ж', '41', 'Врач терапевт', 'Мед.служба 10970', 'Категория A'],
      ],
      table2: [
        ['2026-01-05', '2026-01-05', 'Профилактический', 'Осмотр', '198', 'MED-10970-01', 'Положительный', 'Виды прививок D', '—'],
        ['2026-02-09', '2026-02-09', 'Профилактический', 'Осмотр', '165', 'MED-10970-02', 'Отрицательный', 'Виды прививок B', 'Причина'],
        ['2026-03-14', '2026-03-14', 'Профилактический', 'Осмотр', '172', 'MED-10970-03', 'Положительный', 'Виды прививок A', '—'],
        ['2026-03-29', '2026-03-29', 'Профилактический', 'Осмотр', '156', 'MED-10970-04', 'Положительный', 'Виды прививок C', '—'],
        ['2026-04-16', '2026-04-16', 'Профилактический', 'Осмотр', '184', 'MED-10970-05', 'Отрицательный', 'Виды прививок D', 'Причина'],
      ],
      table3: [
        ['2025-12-07', '2026-12-07', 'Запись 1', 'Плановый', 'MED-971', 'Положительный', 'Виды прививок D', '—'],
        ['2025-11-18', '2026-11-18', 'Запись 2', 'Плановый', 'MED-972', 'Отрицательный', 'Виды прививок A', '—'],
        ['2025-10-01', '2026-10-01', 'Запись 3', 'Внеплановый', 'MED-973', 'Положительный', 'Виды прививок B', '—'],
        ['2025-09-20', '2026-09-20', 'Запись 4', 'Внеплановый', 'MED-974', 'Положительный', 'Виды прививок C', '—'],
        ['2025-08-26', '2026-08-26', 'Запись 5', 'Плановый', 'MED-975', 'Отрицательный', 'Виды прививок D', '—'],
      ],
    },
  };

  const dDemo = dataByKey[key] || dataByKey['10960'];
  const d = dFromApi ? { table1: dFromApi.table1 } : dDemo;
  const table1RowIds =
    dFromApi && Array.isArray(dFromApi.table1RowIds)
      ? dFromApi.table1RowIds
      : undefined;

  lastCatalogDemoBundle = dFromApi ? null : { key, d: dDemo };
  currentCatalogSelectedPatientId = null;
  currentCatalogLeafKey = key;

  catalogColumnFilterByBlock[0] = null;
  catalogColumnFilterByBlock[1] = null;
  catalogColumnFilterByBlock[2] = null;

  if (badge1) {
    const n = Array.isArray(d.table1) ? d.table1.length : 0;
    badge1.textContent = `В списке: ${n}. Объём выборки: 0`;
  }

  // Табл. 1 — сотрудники; табл. 2–3 заполняются после выбора ровно одной строки
  rebuildMainCatalogGridFromRows(table1, d.table1, 10, table1RowIds);
  clearMainCatalogTables23();
}

document.addEventListener(
  'focusout',
  (e) => {
    const t = e.target;
    if (!(t instanceof HTMLTableCellElement)) return;
    if (suppressTable3BlurSave) return;
    const tr = t.closest('tr');
    const table = tr?.closest('table');
    const inner = table?.closest('.tablesCardInner');
    if (!inner || !tr) return;
    const blocks = inner.querySelectorAll('.tableBlock');
    if (blocks[2]?.querySelector('table.gridTable') !== table) return;
    const idx = Array.prototype.indexOf.call(tr.children, t);
    if (idx < 1 || idx > 7) return;
    if (!tr.dataset.historyId || !catalogApiEnabled()) return;
    const id = tr.dataset.historyId;
    if (historyRowSaveTimers[id]) {
      clearTimeout(historyRowSaveTimers[id]);
    }
    historyRowSaveTimers[id] = setTimeout(() => {
      delete historyRowSaveTimers[id];
      void flushHistoryRowToApi(tr);
    }, 450);
  },
  true
);

// Примечание: заполнение таблиц делаем внутри обработчика клика dropdown’а
// (там, где стоит stopPropagation), поэтому отдельный document-listener не нужен.

// Контекстное меню по ПКМ на строках 1-й таблицы
/** Заголовок колонки и её индекс в tr (td) для модалки «Отбор по колонке». */
let lastSelectionColumnHeader = 'Фамилия';
let lastSelectionColumnColIdx = 3;
let lastSelectionColumnBlockIndex = 0;

const tableRowContextMenu = document.getElementById('tableRowContextMenu');
if (tableRowContextMenu) {
  const tableBlocks = Array.from(
    document.querySelectorAll('.tablesCardInner .tableBlock')
  );
  const table1 = tableBlocks[0]?.querySelector('table.gridTable');
  const table2 = tableBlocks[1]?.querySelector('table.gridTable');
  const table3 = tableBlocks[2]?.querySelector('table.gridTable');
  const clearFilterBlock0Btn = document.getElementById('clearCatalogFilterBlock0');
  const clearFilterBlock1Btn = document.getElementById('clearCatalogFilterBlock1');
  const clearFilterBlock2Btn = document.getElementById('clearCatalogFilterBlock2');
  const typesTable = document
    .getElementById('typesDictTableBlock')
    ?.querySelector('table.gridTable');
  const vaccineKindsTable = document
    .getElementById('vaccineKindsDictTableBlock')
    ?.querySelector('table.gridTable');
  const reasonsTable = document
    .getElementById('reasonsDictTableBlock')
    ?.querySelector('table.gridTable');
  const positionsTable = document
    .getElementById('positionsDictTableBlock')
    ?.querySelector('table.gridTable');

  const table2RowContextMenu = document.getElementById('table2RowContextMenu');
  const table3RowContextMenu = document.getElementById('table3RowContextMenu');
  const typesRowContextMenu = document.getElementById('typesRowContextMenu');
  const vaccineKindsRowContextMenu = document.getElementById(
    'vaccineKindsRowContextMenu'
  );
  const reasonsRowContextMenu = document.getElementById('reasonsRowContextMenu');
  const positionsRowContextMenu = document.getElementById(
    'positionsRowContextMenu'
  );

  const selectionModal = document.getElementById('selectionModal');
  const openSelectionModal = () => {
    if (!selectionModal) return;
    const cardEl = selectionModal.querySelector('.selectionModalCard');
    if (cardEl) cardEl.style.transform = '';
    selectionModal.classList.remove('isHidden');
  };
  const closeSelectionModal = () => {
    if (!selectionModal) return;
    selectionModal.classList.add('isHidden');
  };

  const selectionColumnModal = document.getElementById(
    'selectionColumnModal'
  );

  const procedureParamsModal = document.getElementById('procedureParamsModal');
  const procedureReasonDictModal = document.getElementById(
    'procedureReasonDictModal'
  );
  let reopenReasonModalAfterTypesAdd = false;
  let reopenVaccineModalAfterTypesAdd = false;
  let reopenHistoryTypeModalAfterTypesAdd = false;
  const historyAddModal = document.getElementById('historyAddModal');
  const historyAdd3Modal = document.getElementById('historyAdd3Modal');
  const typesAddModal = document.getElementById('typesAddModal');
  const historyTypeDictModal = document.getElementById('historyTypeDictModal');
  const historyVaccineKindDictModal = document.getElementById(
    'historyVaccineKindDictModal'
  );
  const selectionPositionDictModal = document.getElementById(
    'selectionPositionDictModal'
  );
  /** Куда писать выбор из #historyTypeDictModal: #historyInspectionType или #columnValueType. */
  let historyTypeDictTargetInputId = 'historyInspectionType';
  /** Куда писать выбор из #selectionPositionDictModal: #position или #columnValuePosition. */
  let selectionPositionDictTargetInputId = 'position';
  /** Куда писать выбор из #historyVaccineKindDictModal: #historyAdd3VaccineType или #columnValueVaccine. */
  let historyVaccineKindDictTargetInputId = 'historyAdd3VaccineType';
  /** Куда писать выбор из #procedureReasonDictModal: #procedureReason или #columnValueReason. */
  let procedureReasonDictTargetInputId = 'procedureReason';
  /** Режим модалки табл. 3: add | duplicate | edit */
  let historyAdd3ModalMode = 'add';
  /** Контекст последней строки табл. 2, по которой открывали ПКМ. */
  let lastContextTable2Row = null;
  /** Контекст последней строки табл. 3, по которой открывали ПКМ. */
  let lastContextTable3Row = null;

  clearFilterBlock0Btn?.addEventListener('click', () => {
    clearCatalogColumnFilterForBlock(0);
  });
  clearFilterBlock1Btn?.addEventListener('click', () => {
    clearCatalogColumnFilterForBlock(1);
  });
  clearFilterBlock2Btn?.addEventListener('click', () => {
    clearCatalogColumnFilterForBlock(2);
  });

  const openProcedureParamsModal = () => {
    if (!procedureParamsModal) return;
    const cardEl = procedureParamsModal.querySelector('.selectionModalCard');
    if (cardEl) cardEl.style.transform = '';
    procedureParamsModal.classList.remove('isHidden');
  };
  const closeProcedureParamsModal = () => {
    if (!procedureParamsModal) return;
    procedureParamsModal.classList.add('isHidden');
  };
  const openProcedureReasonDictModal = () => {
    if (!procedureReasonDictModal) return;
    const cardEl = procedureReasonDictModal.querySelector('.selectionModalCard');
    if (cardEl) cardEl.style.transform = '';
    rebuildProcedureReasonDictModalRows();
    const rsa = procedureReasonDictModal.querySelector('#reasonDictSelectAll');
    if (rsa instanceof HTMLInputElement) rsa.checked = false;
    procedureReasonDictModal.classList.remove('isHidden');
  };
  const closeProcedureReasonDictModal = () => {
    if (!procedureReasonDictModal) return;
    procedureReasonDictModal.classList.add('isHidden');
  };
  const openHistoryAddModal = (source = 'table3') => {
    if (!historyAddModal) return;
    const cardEl = historyAddModal.querySelector('.selectionModalCard');
    if (cardEl) cardEl.style.transform = '';

    // Чтобы "Добавить" в 2-й и 3-й таблице выглядел одинаково по логике,
    // но с разными бейджами/заголовками.
    const titleEl = historyAddModal.querySelector('.selectionModalTitle');
    if (titleEl) {
      if (source === 'table2') {
        titleEl.innerHTML =
          'Картотека медосмотров<span class="tableVolumeBadge">Тип: добавить</span>';
      } else {
        titleEl.innerHTML =
          '(ЕК)Картотека медосмотров<span class="tableVolumeBadge">История прохождения: добавить</span>';
      }
    }

    if (source === 'table2') {
      historyAddModal.setAttribute('aria-label', 'Картотека медосмотров: Добавить');
    } else {
      historyAddModal.setAttribute(
        'aria-label',
        '(ЕК)Картотека медосмотров: История прохождения: добавить'
      );
    }

    historyAddModal.classList.remove('isHidden');
  };
  const closeHistoryAddModal = () => {
    if (!historyAddModal) return;
    historyAddModal.classList.add('isHidden');
  };

  const openHistoryAdd3Modal = (mode = 'add', sourceRow = null) => {
    if (!historyAdd3Modal) return;
    historyAdd3ModalMode = mode;
    lastContextTable3Row = sourceRow || lastContextTable3Row;
    const cardEl = historyAdd3Modal.querySelector('.selectionModalCard');
    if (cardEl) cardEl.style.transform = '';
    const clearIds = [
      'historyAdd3Date',
      'historyAdd3DateTo',
      'historyAdd3Note',
      'historyAdd3InspectionType',
      'historyAdd3VaccineType',
      'historyAdd3Series',
      'historyAdd3Result',
    ];
    clearIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        el.value = '';
      }
    });
    if (sourceRow) {
      const vals = snapshotCatalogTable3Cells7FromTr(sourceRow);
      const setField = (id, v) => {
        const el = document.getElementById(id);
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
          el.value = String(v ?? '');
        }
      };
      setField('historyAdd3Date', vals[0]);
      setField('historyAdd3DateTo', vals[1]);
      setField('historyAdd3Note', vals[2]);
      setField('historyAdd3InspectionType', vals[3]);
      setField('historyAdd3Series', vals[4]);
      setField('historyAdd3Result', vals[5]);
      setField('historyAdd3VaccineType', vals[6]);
    }
    const titleEl = historyAdd3Modal.querySelector('.selectionModalTitle .tableVolumeBadge');
    if (titleEl) {
      titleEl.textContent =
        mode === 'edit' ? 'История прохождения: исправить' : 'История прохождения: добавить';
    }
    historyAdd3Modal.classList.remove('isHidden');
  };

  const closeHistoryAdd3Modal = () => {
    if (!historyAdd3Modal) return;
    historyAdd3Modal.classList.add('isHidden');
    historyAdd3ModalMode = 'add';
  };

  const openTypesAddModal = (source = 'types') => {
    if (!typesAddModal) return;
    lastTypesAddModalSource = source;
    const cardEl = typesAddModal.querySelector('.selectionModalCard');
    if (cardEl) cardEl.style.transform = '';

    const mnClear = document.getElementById('typesAddMnemonic');
    const nameClear = document.getElementById('typesAddName');
    if (mnClear instanceof HTMLInputElement) mnClear.value = '';
    if (nameClear instanceof HTMLTextAreaElement) nameClear.value = '';
    if (mnClear instanceof HTMLInputElement) {
      requestAnimationFrame(() => {
        mnClear.focus();
      });
    }

    const titleEl = typesAddModal.querySelector('.selectionModalTitle');
    const titleParts =
      source === 'vaccineKinds'
        ? { pre: '(ЕК)Виды прививок', post: 'Добавление' }
        : source === 'reasons'
          ? { pre: '(ЕК)Причины непривитости', post: 'Добавление' }
          : source === 'positions'
            ? { pre: 'Должности', post: 'Добавление' }
          : currentTypesDictLeafKey === 'types_vaccination'
            ? { pre: '(ЕК)Вакцинация', post: 'Добавление' }
            : { pre: '(ЕК)Профосмотр', post: 'Добавление' };
    if (titleEl) {
      titleEl.replaceChildren();
      titleEl.appendChild(document.createTextNode(titleParts.pre));
      const badge = document.createElement('span');
      badge.className = 'tableVolumeBadge';
      badge.textContent = titleParts.post;
      titleEl.appendChild(badge);
    }
    typesAddModal.setAttribute(
      'aria-label',
      `${titleParts.pre} ${titleParts.post}`
    );

    typesAddModal.classList.remove('isHidden');
  };

  const closeTypesAddModal = () => {
    if (!typesAddModal) return;
    typesAddModal.classList.add('isHidden');
  };

  const openHistoryVaccineKindDictModal = () => {
    if (!historyVaccineKindDictModal) return;
    const cardEl = historyVaccineKindDictModal.querySelector('.selectionModalCard');
    if (cardEl) cardEl.style.transform = '';
    rebuildHistoryVaccineKindDictModalRows();
    const sa = historyVaccineKindDictModal.querySelector(
      '#historyVaccineKindDictSelectAll'
    );
    if (sa instanceof HTMLInputElement) {
      const rowChks = Array.from(
        historyVaccineKindDictModal.querySelectorAll('.vaccineKindRowChk')
      ).filter((el) => el instanceof HTMLInputElement);
      const allOn =
        rowChks.length > 0 && rowChks.every((c) => c.checked);
      sa.checked = allOn;
    }
    historyVaccineKindDictModal.classList.remove('isHidden');
  };

  const closeHistoryVaccineKindDictModal = () => {
    if (!historyVaccineKindDictModal) return;
    historyVaccineKindDictModal.classList.add('isHidden');
  };

  const openSelectionPositionDictModal = () => {
    if (!selectionPositionDictModal) return;
    const cardEl = selectionPositionDictModal.querySelector('.selectionModalCard');
    if (cardEl) cardEl.style.transform = '';
    rebuildSelectionPositionDictModalRows();
    const sa = selectionPositionDictModal.querySelector(
      '#selectionPositionDictSelectAll'
    );
    if (sa instanceof HTMLInputElement) {
      const rowChks = Array.from(
        selectionPositionDictModal.querySelectorAll('.selectionPositionRowChk')
      ).filter((el) => el instanceof HTMLInputElement);
      const allOn =
        rowChks.length > 0 && rowChks.every((c) => c.checked);
      sa.checked = allOn;
    }
    selectionPositionDictModal.classList.remove('isHidden');
  };

  const closeSelectionPositionDictModal = () => {
    if (!selectionPositionDictModal) return;
    selectionPositionDictModal.classList.add('isHidden');
  };

  const openHistoryTypeDictModal = () => {
    if (!historyTypeDictModal) return;
    const cardEl = historyTypeDictModal.querySelector('.selectionModalCard');
    if (cardEl) cardEl.style.transform = '';
    rebuildHistoryTypeDictDataRowsFromStore();
    afterHistoryTypeDictRebuild();
    historyTypeDictModal.classList.remove('isHidden');
  };
  const closeHistoryTypeDictModal = () => {
    if (!historyTypeDictModal) return;
    historyTypeDictModal.classList.add('isHidden');
  };

  const openSelectionColumnModal = () => {
    if (!selectionColumnModal) return;
    const cardEl = selectionColumnModal.querySelector(
      '.selectionModalCard'
    );
    if (cardEl) cardEl.style.transform = '';

    const labelEl = selectionColumnModal.querySelector(
      '#selectionColumnLabel'
    );

    const singleBlock = selectionColumnModal.querySelector(
      '#selectionColumnSingle'
    );
    const periodBlock = selectionColumnModal.querySelector(
      '#selectionColumnPeriod'
    );
    const positionBlock = selectionColumnModal.querySelector(
      '#selectionColumnPosition'
    );
    const positionLabelEl = selectionColumnModal.querySelector(
      '#selectionColumnPositionLabel'
    );
    const vaccineBlock = selectionColumnModal.querySelector(
      '#selectionColumnVaccine'
    );
    const vaccineLabelEl = selectionColumnModal.querySelector(
      '#selectionColumnVaccineLabel'
    );
    const reasonBlock = selectionColumnModal.querySelector(
      '#selectionColumnReason'
    );
    const reasonLabelEl = selectionColumnModal.querySelector(
      '#selectionColumnReasonLabel'
    );
    const typeBlock = selectionColumnModal.querySelector('#selectionColumnType');
    const typeLabelEl = selectionColumnModal.querySelector(
      '#selectionColumnTypeLabel'
    );
    const examDateBlock = selectionColumnModal.querySelector(
      '#selectionColumnExamDate'
    );
    const examDateLabelEl = selectionColumnModal.querySelector(
      '#selectionColumnExamDateLabel'
    );
    const validUntilBlock = selectionColumnModal.querySelector(
      '#selectionColumnValidUntil'
    );
    const validUntilLabelEl = selectionColumnModal.querySelector(
      '#selectionColumnValidUntilLabel'
    );

    const isPeriodColumn =
      lastSelectionColumnHeader === 'Период с' ||
      lastSelectionColumnHeader === 'Период по';
    const isPositionColumn = lastSelectionColumnHeader === 'Должность';
    const isVaccineColumn = lastSelectionColumnHeader === 'Виды прививок';
    const isReasonColumn =
      lastSelectionColumnHeader === 'Причина непривитости';
    const isTypeColumn = lastSelectionColumnHeader === 'Тип медосмотра';
    const isExamDateColumn = lastSelectionColumnHeader === 'Дата осмотра';
    const isValidUntilColumn =
      lastSelectionColumnHeader === 'Действителен до';

    const dictBlocksReady =
      singleBlock &&
      periodBlock &&
      positionBlock &&
      vaccineBlock &&
      reasonBlock &&
      typeBlock &&
      examDateBlock &&
      validUntilBlock;

    if (dictBlocksReady) {
      /** @type {'period' | 'position' | 'examDate' | 'validUntil' | 'type' | 'vaccine' | 'reason' | 'single'} */
      let showMode = 'single';
      if (isPeriodColumn) showMode = 'period';
      else if (isPositionColumn) showMode = 'position';
      else if (isExamDateColumn) showMode = 'examDate';
      else if (isValidUntilColumn) showMode = 'validUntil';
      else if (isTypeColumn) showMode = 'type';
      else if (isVaccineColumn) showMode = 'vaccine';
      else if (isReasonColumn) showMode = 'reason';

      singleBlock.classList.toggle('isHidden', showMode !== 'single');
      periodBlock.classList.toggle('isHidden', showMode !== 'period');
      positionBlock.classList.toggle('isHidden', showMode !== 'position');
      examDateBlock.classList.toggle('isHidden', showMode !== 'examDate');
      validUntilBlock.classList.toggle('isHidden', showMode !== 'validUntil');
      typeBlock.classList.toggle('isHidden', showMode !== 'type');
      vaccineBlock.classList.toggle('isHidden', showMode !== 'vaccine');
      reasonBlock.classList.toggle('isHidden', showMode !== 'reason');

      if (showMode === 'single' && labelEl) {
        labelEl.textContent = lastSelectionColumnHeader;
      }
      if (showMode === 'position' && positionLabelEl) {
        positionLabelEl.textContent = lastSelectionColumnHeader;
      }
      if (showMode === 'examDate' && examDateLabelEl) {
        examDateLabelEl.textContent = lastSelectionColumnHeader;
      }
      if (showMode === 'validUntil' && validUntilLabelEl) {
        validUntilLabelEl.textContent = lastSelectionColumnHeader;
      }
      if (showMode === 'type' && typeLabelEl) {
        typeLabelEl.textContent = lastSelectionColumnHeader;
      }
      if (showMode === 'vaccine' && vaccineLabelEl) {
        vaccineLabelEl.textContent = lastSelectionColumnHeader;
      }
      if (showMode === 'reason' && reasonLabelEl) {
        reasonLabelEl.textContent = lastSelectionColumnHeader;
      }
    } else if (singleBlock && periodBlock && positionBlock) {
      if (isPeriodColumn) {
        singleBlock.classList.add('isHidden');
        positionBlock.classList.add('isHidden');
        periodBlock.classList.remove('isHidden');
      } else if (isPositionColumn) {
        singleBlock.classList.add('isHidden');
        periodBlock.classList.add('isHidden');
        positionBlock.classList.remove('isHidden');
        if (positionLabelEl) {
          positionLabelEl.textContent = lastSelectionColumnHeader;
        }
      } else {
        singleBlock.classList.remove('isHidden');
        periodBlock.classList.add('isHidden');
        positionBlock.classList.add('isHidden');
        if (labelEl) labelEl.textContent = lastSelectionColumnHeader;
      }
    } else if (singleBlock && periodBlock) {
      singleBlock.classList.toggle('isHidden', isPeriodColumn);
      periodBlock.classList.toggle('isHidden', !isPeriodColumn);
      if (labelEl && !isPeriodColumn) {
        labelEl.textContent = lastSelectionColumnHeader;
      }
    }

    selectionColumnModal.classList.remove('isHidden');
  };
  const closeSelectionColumnModal = () => {
    if (!selectionColumnModal) return;
    selectionColumnModal.classList.add('isHidden');
  };

  // Close handlers for the "Отбор" modal
  if (selectionModal) {
    selectionModal.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        closeSelectionModal();
      });
    });

    const selectionOkBtn = document.getElementById('selectionOkBtn');
    if (selectionOkBtn) {
      selectionOkBtn.addEventListener('click', () => {
        closeSelectionModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSelectionModal();
      }
    });
  }

  // Close handlers for the "Отбор по колонке" modal
  if (selectionColumnModal) {
    selectionColumnModal
      .querySelectorAll('[data-modal-close]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          closeSelectionColumnModal();
        });
      });

    const selectionColumnOkBtn = document.getElementById(
      'selectionColumnOkBtn'
    );
    if (selectionColumnOkBtn) {
      selectionColumnOkBtn.addEventListener('click', () => {
        const spec = buildCatalogColumnFilterSpecFromInputs(
          lastSelectionColumnHeader,
          lastSelectionColumnColIdx
        );
        applyCatalogColumnFilterToDom(lastSelectionColumnBlockIndex, spec);
        closeSelectionColumnModal();
      });
    }

    const selectionColumnForm = document.getElementById('selectionColumnForm');
    if (selectionColumnForm) {
      selectionColumnForm.addEventListener('submit', (e) => {
        e.preventDefault();
        selectionColumnOkBtn?.click();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSelectionColumnModal();
      }
    });
  }

  // Close handlers for the "Параметры процедуры" modal
  if (procedureParamsModal) {
    procedureParamsModal
      .querySelectorAll('[data-modal-close]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          closeProcedureParamsModal();
        });
      });

    const procedureParamsOkBtn = document.getElementById(
      'procedureParamsOkBtn'
    );
    if (procedureParamsOkBtn) {
      procedureParamsOkBtn.addEventListener('click', () => {
        const reasonInput = document.getElementById('procedureReason');
        const reasonVal =
          reasonInput instanceof HTMLInputElement
            ? reasonInput.value.trim()
            : '';
        if (lastContextTable2Row) {
          const tds = lastContextTable2Row.querySelectorAll('td');
          if (tds[9]) {
            tds[9].textContent = reasonVal;
          }
          const tbody = lastContextTable2Row.closest('tbody');
          const rowIdx = tbody
            ? Array.from(tbody.querySelectorAll('tr')).indexOf(lastContextTable2Row)
            : -1;
          if (rowIdx >= 0 && rowIdx < currentCatalogTable2Rows.length) {
            const row = normalizeCatalogTable2Row9(currentCatalogTable2Rows[rowIdx]);
            row[8] = reasonVal;
            currentCatalogTable2Rows[rowIdx] = row;
          }
        }
        closeProcedureParamsModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeProcedureParamsModal();
      }
    });
  }

  // "Параметры процедуры" -> открыть словарь по кнопке-иконке
  const procedureReasonOpenBtn = document.getElementById(
    'procedureReasonOpenBtn'
  );
  if (procedureReasonOpenBtn) {
    procedureReasonOpenBtn.addEventListener('click', (e) => {
      e.preventDefault();
      procedureReasonDictTargetInputId = 'procedureReason';
      openProcedureReasonDictModal();
    });
  }

  // Отбор (табл. 1) → словарь должностей по кнопке «⋯»
  const selectionPositionOpenBtn = document.getElementById(
    'selectionPositionOpenBtn'
  );
  if (selectionPositionOpenBtn) {
    selectionPositionOpenBtn.addEventListener('click', (e) => {
      e.preventDefault();
      selectionPositionDictTargetInputId = 'position';
      openSelectionPositionDictModal();
    });
  }

  const selectionColumnPositionOpenBtn = document.getElementById(
    'selectionColumnPositionOpenBtn'
  );
  if (selectionColumnPositionOpenBtn) {
    selectionColumnPositionOpenBtn.addEventListener('click', (e) => {
      e.preventDefault();
      selectionPositionDictTargetInputId = 'columnValuePosition';
      openSelectionPositionDictModal();
    });
  }

  const selectionColumnVaccineOpenBtn = document.getElementById(
    'selectionColumnVaccineOpenBtn'
  );
  if (selectionColumnVaccineOpenBtn) {
    selectionColumnVaccineOpenBtn.addEventListener('click', (e) => {
      e.preventDefault();
      historyVaccineKindDictTargetInputId = 'columnValueVaccine';
      openHistoryVaccineKindDictModal();
    });
  }

  const selectionColumnReasonOpenBtn = document.getElementById(
    'selectionColumnReasonOpenBtn'
  );
  if (selectionColumnReasonOpenBtn) {
    selectionColumnReasonOpenBtn.addEventListener('click', (e) => {
      e.preventDefault();
      procedureReasonDictTargetInputId = 'columnValueReason';
      openProcedureReasonDictModal();
    });
  }

  const selectionColumnTypeOpenBtn = document.getElementById(
    'selectionColumnTypeOpenBtn'
  );
  if (selectionColumnTypeOpenBtn) {
    selectionColumnTypeOpenBtn.addEventListener('click', (e) => {
      e.preventDefault();
      historyTypeDictTargetInputId = 'columnValueType';
      openHistoryTypeDictModal();
    });
  }

  // Close handlers for "(ЕК)Причина непривитости" modal
  if (procedureReasonDictModal) {
    procedureReasonDictModal
      .querySelectorAll('[data-modal-close]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          closeProcedureReasonDictModal();
        });
      });

    const reasonModalTbody = procedureReasonDictModal.querySelector(
      '.reasonDictTable tbody'
    );
    const getReasonModalRowChecks = () =>
      Array.from(
        procedureReasonDictModal.querySelectorAll('.reasonDictRowChk')
      ).filter((el) => el instanceof HTMLInputElement);
    const reasonSelectAll = procedureReasonDictModal.querySelector(
      '#reasonDictSelectAll'
    );

    const syncReasonModalSelectAll = () => {
      if (!(reasonSelectAll instanceof HTMLInputElement)) return;
      const rowChecks = getReasonModalRowChecks();
      const selectedCount = rowChecks.filter((x) => x.checked).length;
      reasonSelectAll.checked =
        rowChecks.length > 0 && selectedCount === rowChecks.length;
    };

    // Строки пересобираются при открытии — только делегирование
    if (reasonModalTbody) {
      reasonModalTbody.addEventListener('change', (e) => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement)) return;
        if (!t.classList.contains('reasonDictRowChk')) return;
        if (t.checked) {
          getReasonModalRowChecks().forEach((other) => {
            if (other !== t) other.checked = false;
          });
        }
        syncReasonModalSelectAll();
      });
    }

    if (reasonSelectAll instanceof HTMLInputElement) {
      reasonSelectAll.addEventListener('change', () => {
        getReasonModalRowChecks().forEach((chk) => {
          chk.checked = reasonSelectAll.checked;
        });
      });
    }

    const procedureReasonDictOkBtn = document.getElementById(
      'procedureReasonDictOkBtn'
    );
    if (procedureReasonDictOkBtn) {
      procedureReasonDictOkBtn.addEventListener('click', () => {
        const selectedRowCheck = getReasonModalRowChecks().find(
          (chk) => chk.checked
        );
        const selectedRow = selectedRowCheck
          ? selectedRowCheck.closest('tr')
          : null;
        const selectedReason = selectedRow
          ? selectedRow.getAttribute('data-reason-name') || ''
          : '';

        const procedureReasonInput = document.getElementById(
          procedureReasonDictTargetInputId
        );
        if (procedureReasonInput && selectedReason) {
          procedureReasonInput.value = selectedReason;
        }

        closeProcedureReasonDictModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeProcedureReasonDictModal();
      }
    });
  }

  // Close handlers for "История прохождения: Добавить"
  if (historyAddModal) {
    historyAddModal.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        closeHistoryAddModal();
      });
    });

    const historyAddOkBtn = document.getElementById('historyAddOkBtn');
    if (historyAddOkBtn) {
      historyAddOkBtn.addEventListener('click', () => {
        closeHistoryAddModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeHistoryAddModal();
      }
    });
  }

  // Close handlers for "История прохождения" (таблица 3): Добавление
  if (historyAdd3Modal) {
    historyAdd3Modal.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        closeHistoryAdd3Modal();
      });
    });

    const historyAdd3OkBtn = document.getElementById('historyAdd3OkBtn');
    if (historyAdd3OkBtn) {
      historyAdd3OkBtn.addEventListener('click', async () => {
        const tableBlocks = Array.from(
          document.querySelectorAll('.tablesCardInner > .tableBlock')
        );
        const table3 = tableBlocks[2]?.querySelector('table.gridTable');
        const tbody = table3?.querySelector('tbody');
        if (!tbody) {
          closeHistoryAdd3Modal();
          return;
        }

        const readField = (id) => {
          const el = document.getElementById(id);
          if (
            el instanceof HTMLInputElement ||
            el instanceof HTMLTextAreaElement
          ) {
            return el.value.trim();
          }
          return '';
        };

        const date = readField('historyAdd3Date');
        const dateTo = readField('historyAdd3DateTo');
        const note = readField('historyAdd3Note');
        const inspectionType = readField('historyAdd3InspectionType');
        const series = readField('historyAdd3Series');
        const result = readField('historyAdd3Result');
        const vaccineType = readField('historyAdd3VaccineType');

        if (
          !currentCatalogLeafKey ||
          !CATALOG_LEAF_KEYS.includes(currentCatalogLeafKey)
        ) {
          alert(
            'Сначала выберите лист в каталоге (например, «10960»), чтобы сохранить запись только для этой папки.'
          );
          closeHistoryAdd3Modal();
          return;
        }

        const rowVals = [
          date,
          dateTo,
          note,
          inspectionType,
          series,
          result,
          vaccineType,
        ];

        const examCtx = getExamContextByRowIndex(currentCatalogSelectedExamRowIndex);
        if (!examCtx) {
          alert(
            'Сначала выберите одну строку во второй таблице: история (таблица 3) ведётся для конкретного медосмотра.'
          );
          return;
        }
        if (!rowVals[3] && examCtx.examType) rowVals[3] = examCtx.examType;
        if (!rowVals[6] && examCtx.vaccineKind) rowVals[6] = examCtx.vaccineKind;

        const key = currentCatalogLeafKey;
        const isEditMode = historyAdd3ModalMode === 'edit';
        if (catalogApiEnabled()) {
          if (
            !currentCatalogSelectedPatientId ||
            String(currentCatalogSelectedPatientId).trim() === ''
          ) {
            alert(
              'Выберите одного сотрудника в первой таблице (одна отмеченная строка), чтобы привязать запись истории.'
            );
            return;
          }
          try {
            if (isEditMode) {
              const editRow = lastContextTable3Row;
              const rowId = editRow?.dataset?.historyId;
              if (!rowId) {
                alert('Для исправления выберите строку истории с сохранённым id.');
                return;
              }
              await apiPutHistoryRow(key, rowId, rowVals);
            } else {
              await apiPostHistoryRow(
                key,
                currentCatalogSelectedPatientId,
                examCtx.examId,
                rowVals
              );
            }
            delete catalogTable3RowsOverrideByKey[key];
            delete catalogTable3ExtraRowsByKey[key];
            persistCatalogTable3StateToStorage();
            await refreshCatalogPatientTablesFromApi();
          } catch (e) {
            alert('Не удалось сохранить в БД: ' + (e?.message || e));
            return;
          }
          closeHistoryAdd3Modal();
          return;
        }

        if (isEditMode) {
          const editRow = lastContextTable3Row;
          const srcIdx = parseInt(editRow?.dataset?.historySourceIdx || '', 10);
          if (
            Number.isInteger(srcIdx) &&
            srcIdx >= 0 &&
            srcIdx < currentCatalogTable3AllRows.length
          ) {
            const upd = normalizeCatalogTable3Row7(rowVals);
            upd.__examId = currentCatalogTable3AllExamIds[srcIdx] || examCtx.examId;
            currentCatalogTable3AllRows[srcIdx] = upd;
          }
        } else {
          const newRow = normalizeCatalogTable3Row7(rowVals);
          newRow.__examId = examCtx.examId;
          currentCatalogTable3AllRows.push(newRow);
          currentCatalogTable3AllRowIds.push('');
          currentCatalogTable3AllExamIds.push(examCtx.examId);
        }
        renderTable3ForSelectedExamContext();

        closeHistoryAdd3Modal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeHistoryAdd3Modal();
      }
    });
  }

  // Close handlers для модалки добавления (типы / прививки / причины)
  if (typesAddModal) {
    typesAddModal.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        closeTypesAddModal();
      });
    });

    const typesAddOkBtn = document.getElementById('typesAddOkBtn');
    if (typesAddOkBtn) {
      typesAddOkBtn.addEventListener('click', async () => {
        const mnEl = document.getElementById('typesAddMnemonic');
        const nameEl = document.getElementById('typesAddName');
        const m =
          mnEl instanceof HTMLInputElement ? mnEl.value.trim() : '';
        const n =
          nameEl instanceof HTMLTextAreaElement ? nameEl.value.trim() : '';
        if (!m && !n) {
          closeTypesAddModal();
          return;
        }
        const mnemonic = m || n;
        const title = n || m;

        const useDb =
          typeof window !== 'undefined' && window.MEDOSMOTR_USE_API !== false;

        if (useDb) {
          let apiType = null;
          if (lastTypesAddModalSource === 'types') {
            const k = getActiveTypesLeafKeyFromTypesSidebar();
            if (k) {
              apiType = k;
              currentTypesDictLeafKey = k;
            } else if (TYPES_LEAF_KEYS.includes(currentTypesDictLeafKey)) {
              apiType = currentTypesDictLeafKey;
            } else {
              alert(
                'Выберите в каталоге слева папку «Профосмотр» или «Вакцинация» (галочка на папке).'
              );
              return;
            }
          } else if (lastTypesAddModalSource === 'reasons') {
            apiType = 'non_vaccine_reason';
          } else if (lastTypesAddModalSource === 'vaccineKinds') {
            apiType = 'vaccine_kind';
          } else if (lastTypesAddModalSource === 'positions') {
            apiType = 'position';
          }

          if (apiType) {
            try {
              await apiPostDictionaryRow(apiType, mnemonic, title);
              await loadDictionariesFromApi();
              refreshDictionaryPageGridsAfterApiLoad();
              closeTypesAddModal();
              if (reopenVaccineModalAfterTypesAdd) {
                reopenVaccineModalAfterTypesAdd = false;
                openHistoryVaccineKindDictModal();
              }
              if (reopenHistoryTypeModalAfterTypesAdd) {
                reopenHistoryTypeModalAfterTypesAdd = false;
                openHistoryTypeDictModal();
              }
              if (reopenReasonModalAfterTypesAdd) {
                reopenReasonModalAfterTypesAdd = false;
                openProcedureReasonDictModal();
              }
              return;
            } catch (e) {
              alert('Не удалось сохранить в БД: ' + (e?.message || e));
              return;
            }
          }
        }

        if (lastTypesAddModalSource === 'types') {
          const k =
            getActiveTypesLeafKeyFromTypesSidebar() || currentTypesDictLeafKey;
          if (TYPES_LEAF_KEYS.includes(k)) {
            currentTypesDictLeafKey = k;
            ensureTypesOverrideCopy(k);
            dictTypesRowsOverrideByKey[k].push([mnemonic, title]);
            syncTypesDictGridFromStore(k);
            persistDictOverridesToStorage();
            if (
              historyTypeDictModal &&
              !historyTypeDictModal.classList.contains('isHidden')
            ) {
              afterHistoryTypeDictRebuild();
            }
          }
        } else if (lastTypesAddModalSource === 'reasons') {
          if (!Array.isArray(dictReasonsRowsOverride)) {
            dictReasonsRowsOverride = REASONS_DICT_DATA.map((r) => [...r]);
          }
          dictReasonsRowsOverride.push([mnemonic, title]);
          syncReasonsDictGridFromStore();
          persistDictOverridesToStorage();
          if (
            procedureReasonDictModal &&
            !procedureReasonDictModal.classList.contains('isHidden')
          ) {
            rebuildProcedureReasonDictModalRows();
            const rsa =
              procedureReasonDictModal.querySelector('#reasonDictSelectAll');
            if (rsa instanceof HTMLInputElement) rsa.checked = false;
          }
        } else if (lastTypesAddModalSource === 'vaccineKinds') {
          if (!Array.isArray(dictVaccineKindsRowsOverride)) {
            dictVaccineKindsRowsOverride = VACCINE_KINDS_DICT_DATA.map((r) => [
              ...r,
            ]);
          }
          dictVaccineKindsRowsOverride.push([mnemonic, title]);
          syncVaccineKindsGridFromStore();
          persistDictOverridesToStorage();
          if (
            historyVaccineKindDictModal &&
            !historyVaccineKindDictModal.classList.contains('isHidden')
          ) {
            rebuildHistoryVaccineKindDictModalRows();
            const sa = historyVaccineKindDictModal.querySelector(
              '#historyVaccineKindDictSelectAll'
            );
            if (sa instanceof HTMLInputElement) {
              const rowChks = Array.from(
                historyVaccineKindDictModal.querySelectorAll(
                  '.vaccineKindRowChk'
                )
              ).filter((el) => el instanceof HTMLInputElement);
              sa.checked =
                rowChks.length > 0 && rowChks.every((c) => c.checked);
            }
          }
        } else if (lastTypesAddModalSource === 'positions') {
          if (!Array.isArray(dictPositionsRowsOverride)) {
            dictPositionsRowsOverride = POSITIONS_DICT_DATA.map((r) => [...r]);
          }
          dictPositionsRowsOverride.push([mnemonic, title]);
          syncPositionsDictGridFromStore();
          persistDictOverridesToStorage();
          if (
            selectionPositionDictModal &&
            !selectionPositionDictModal.classList.contains('isHidden')
          ) {
            rebuildSelectionPositionDictModalRows();
            const sa = selectionPositionDictModal.querySelector(
              '#selectionPositionDictSelectAll'
            );
            if (sa instanceof HTMLInputElement) {
              const rowChks = Array.from(
                selectionPositionDictModal.querySelectorAll(
                  '.selectionPositionRowChk'
                )
              ).filter((el) => el instanceof HTMLInputElement);
              sa.checked =
                rowChks.length > 0 && rowChks.every((c) => c.checked);
            }
          }
        }
        closeTypesAddModal();
        if (reopenVaccineModalAfterTypesAdd) {
          reopenVaccineModalAfterTypesAdd = false;
          openHistoryVaccineKindDictModal();
        }
        if (reopenHistoryTypeModalAfterTypesAdd) {
          reopenHistoryTypeModalAfterTypesAdd = false;
          openHistoryTypeDictModal();
        }
        if (reopenReasonModalAfterTypesAdd) {
          reopenReasonModalAfterTypesAdd = false;
          openProcedureReasonDictModal();
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeTypesAddModal();
      }
    });
  }

  const historyTypeOpenBtn = document.getElementById('historyTypeOpenBtn');
  if (historyTypeOpenBtn) {
    historyTypeOpenBtn.addEventListener('click', (e) => {
      e.preventDefault();
      historyTypeDictTargetInputId = 'historyInspectionType';
      openHistoryTypeDictModal();
    });
  }

  const historyAdd3TypeOpenBtn = document.getElementById(
    'historyAdd3TypeOpenBtn'
  );
  if (historyAdd3TypeOpenBtn) {
    historyAdd3TypeOpenBtn.addEventListener('click', (e) => {
      e.preventDefault();
      historyTypeDictTargetInputId = 'historyAdd3InspectionType';
      openHistoryTypeDictModal();
    });
  }

  // Кнопка "..." для выбора "Виды прививок" в модалке таблицы 3
  const historyAdd3VaccineTypeOpenBtn = document.getElementById(
    'historyAdd3VaccineTypeOpenBtn'
  );
  if (historyAdd3VaccineTypeOpenBtn) {
    historyAdd3VaccineTypeOpenBtn.addEventListener('click', (e) => {
      e.preventDefault();
      historyVaccineKindDictTargetInputId = 'historyAdd3VaccineType';
      openHistoryVaccineKindDictModal();
    });
  }

  // Словарь "(ЕК)Виды прививок" (таблица в модалке по иконке)
  if (historyVaccineKindDictModal) {
    historyVaccineKindDictModal
      .querySelectorAll('[data-modal-close]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          closeHistoryVaccineKindDictModal();
        });
      });

    const vaccineKindModalTbody = historyVaccineKindDictModal.querySelector(
      '#historyVaccineKindDictBody'
    );
    const selectAllChk = document.getElementById(
      'historyVaccineKindDictSelectAll'
    );

    const getVaccineKindRowChecks = () =>
      Array.from(
        historyVaccineKindDictModal.querySelectorAll('.vaccineKindRowChk')
      ).filter((el) => el instanceof HTMLInputElement);

    const syncVaccineKindSelectAll = () => {
      if (!(selectAllChk instanceof HTMLInputElement)) return;
      const rowChecks = getVaccineKindRowChecks();
      selectAllChk.checked =
        rowChecks.length > 0 && rowChecks.every((c) => c.checked);
    };

    if (vaccineKindModalTbody) {
      vaccineKindModalTbody.addEventListener('change', (e) => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement)) return;
        if (!t.classList.contains('vaccineKindRowChk')) return;
        if (t.checked) {
          getVaccineKindRowChecks().forEach((other) => {
            if (other !== t) other.checked = false;
          });
        }
        syncVaccineKindSelectAll();
      });
    }

    if (selectAllChk instanceof HTMLInputElement) {
      selectAllChk.addEventListener('change', () => {
        const rowChecks = getVaccineKindRowChecks();
        if (selectAllChk.checked) {
          rowChecks.forEach((c, idx) => {
            c.checked = idx === 0;
          });
        } else {
          rowChecks.forEach((c) => {
            c.checked = false;
          });
        }
        syncVaccineKindSelectAll();
      });
    }

    const historyVaccineKindDictOkBtn = document.getElementById(
      'historyVaccineKindDictOkBtn'
    );
    if (historyVaccineKindDictOkBtn) {
      historyVaccineKindDictOkBtn.addEventListener('click', () => {
        const selectedChk = getVaccineKindRowChecks().find((c) => c.checked);
        const selectedRow = selectedChk ? selectedChk.closest('tr') : null;
        const selectedName = selectedRow
          ? selectedRow.getAttribute('data-vaccine-kind-name') || ''
          : '';

        const targetInput = document.getElementById(
          historyVaccineKindDictTargetInputId
        );
        if (targetInput && selectedName) {
          targetInput.value = selectedName;
        }

        closeHistoryVaccineKindDictModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeHistoryVaccineKindDictModal();
      }
    });
  }

  // Словарь должностей в модалке «Отбор» (таблица 1)
  if (selectionPositionDictModal) {
    selectionPositionDictModal
      .querySelectorAll('[data-modal-close]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          closeSelectionPositionDictModal();
        });
      });

    const positionModalTbody = selectionPositionDictModal.querySelector(
      '#selectionPositionDictBody'
    );
    const positionSelectAllChk = document.getElementById(
      'selectionPositionDictSelectAll'
    );

    const getSelectionPositionRowChecks = () =>
      Array.from(
        selectionPositionDictModal.querySelectorAll('.selectionPositionRowChk')
      ).filter((el) => el instanceof HTMLInputElement);

    const syncSelectionPositionSelectAll = () => {
      if (!(positionSelectAllChk instanceof HTMLInputElement)) return;
      const rowChecks = getSelectionPositionRowChecks();
      positionSelectAllChk.checked =
        rowChecks.length > 0 && rowChecks.every((c) => c.checked);
    };

    if (positionModalTbody) {
      positionModalTbody.addEventListener('change', (e) => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement)) return;
        if (!t.classList.contains('selectionPositionRowChk')) return;
        if (t.checked) {
          getSelectionPositionRowChecks().forEach((other) => {
            if (other !== t) other.checked = false;
          });
        }
        syncSelectionPositionSelectAll();
      });
    }

    if (positionSelectAllChk instanceof HTMLInputElement) {
      positionSelectAllChk.addEventListener('change', () => {
        const rowChecks = getSelectionPositionRowChecks();
        if (positionSelectAllChk.checked) {
          rowChecks.forEach((c, idx) => {
            c.checked = idx === 0;
          });
        } else {
          rowChecks.forEach((c) => {
            c.checked = false;
          });
        }
        syncSelectionPositionSelectAll();
      });
    }

    const selectionPositionDictOkBtn = document.getElementById(
      'selectionPositionDictOkBtn'
    );
    if (selectionPositionDictOkBtn) {
      selectionPositionDictOkBtn.addEventListener('click', () => {
        const selectedChk = getSelectionPositionRowChecks().find(
          (c) => c.checked
        );
        const selectedRow = selectedChk ? selectedChk.closest('tr') : null;
        const selectedName = selectedRow
          ? selectedRow.getAttribute('data-position-name') || ''
          : '';

        const targetInput = document.getElementById(
          selectionPositionDictTargetInputId
        );
        if (targetInput && selectedName) {
          targetInput.value = selectedName;
        }

        closeSelectionPositionDictModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSelectionPositionDictModal();
      }
    });
  }

  // Close/select handlers for "(ЕК)Тип медосмотра" modal
  if (historyTypeDictModal) {
    historyTypeDictModal.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        closeHistoryTypeDictModal();
      });
    });

    const historyTypeCatalogRootBtn = document.getElementById(
      'historyTypeCatalogRootBtn'
    );
    const historyTypeCatalogSub = document.getElementById(
      'historyTypeCatalogSub'
    );

    const catalogRows = Array.from(
      historyTypeDictModal.querySelectorAll('.historyTypeCatalogRow--leaf')
    );
    const historyTypeDictBody = historyTypeDictModal.querySelector(
      '#historyTypeDictBody'
    );
    const getPlaceholderRows = () =>
      Array.from(
        historyTypeDictBody?.querySelectorAll(
          'tr.historyTypePlaceholderRow'
        ) || []
      );
    const getDataRows = () =>
      Array.from(
        historyTypeDictBody?.querySelectorAll('tr.historyTypeDataRow') || []
      );
    const getDataByGroup = () =>
      getDataRows().map((row) => {
        const tds = row.querySelectorAll('td');
        return {
          group: row.getAttribute('data-group') || '',
          typeName: row.getAttribute('data-type-name') || '',
          memoCode: tds[1]?.textContent?.trim() || '',
          title: tds[2]?.textContent?.trim() || '',
        };
      });

    const typeSelectAll = historyTypeDictModal.querySelector(
      '#historyTypeDictSelectAll'
    );

    const getPlaceholderChecks = () =>
      getPlaceholderRows()
        .map((row) => row.querySelector('.chkInput'))
        .filter((el) => el instanceof HTMLInputElement);

    const syncSelectAllState = () => {
      if (!typeSelectAll) return;
      const checks = getPlaceholderChecks();
      const checkedCount = checks.filter((c) => c.checked).length;
      typeSelectAll.checked = checks.length > 0 && checkedCount === checks.length;
    };

    const applyTypeFilter = (group) => {
      const rows = getDataByGroup().filter((r) => !group || r.group === group);
      const checks = getPlaceholderChecks();

      // реальные строки используем как источник и скрываем
      getDataRows().forEach((row) => row.classList.add('isHidden'));

      getPlaceholderRows().forEach((row, idx) => {
        const tds = row.querySelectorAll('td');
        const item = rows[idx];

        row.classList.remove('isHidden');
        row.setAttribute('data-type-name', item?.typeName || '');
        if (tds[1]) tds[1].textContent = item?.memoCode || '';
        if (tds[2]) tds[2].textContent = item?.title || '';
        if (checks[idx]) checks[idx].checked = false;
      });

      syncSelectAllState();
    };

    const clearTypeFilter = () => {
      getDataRows().forEach((row) => row.classList.add('isHidden'));
      const checks = getPlaceholderChecks();
      getPlaceholderRows().forEach((row, idx) => {
        const tds = row.querySelectorAll('td');
        row.classList.remove('isHidden');
        row.setAttribute('data-type-name', '');
        if (tds[1]) tds[1].textContent = '';
        if (tds[2]) tds[2].textContent = '';
        if (checks[idx]) checks[idx].checked = false;
      });
      syncSelectAllState();
    };

    if (historyTypeCatalogRootBtn && historyTypeCatalogSub) {
      historyTypeCatalogRootBtn.addEventListener('click', () => {
        const isOpen =
          historyTypeCatalogRootBtn.getAttribute('aria-expanded') === 'true';
        historyTypeCatalogRootBtn.setAttribute(
          'aria-expanded',
          isOpen ? 'false' : 'true'
        );
        historyTypeCatalogSub.classList.toggle('isHidden', isOpen);
      });
    }

    catalogRows.forEach((rowBtn) => {
      rowBtn.addEventListener('click', (e) => {
        // Выбор папки только по клику на чекбокс/label
        const labelEl =
          e.target instanceof Element ? e.target.closest('.chk') : null;
        if (!labelEl) return;

        const clickedChk = labelEl.querySelector('.historyTypeCatalogChk');
        if (!(clickedChk instanceof HTMLInputElement)) return;

        if (clickedChk.checked) {
          // Одна папка активна за раз
          catalogRows.forEach((otherBtn) => {
            const otherChk = otherBtn.querySelector('.historyTypeCatalogChk');
            if (!(otherChk instanceof HTMLInputElement)) return;
            const isCurrent = otherBtn === rowBtn;
            otherChk.checked = isCurrent;
            otherBtn.classList.toggle('isSelected', isCurrent);
          });

          const group = rowBtn.getAttribute('data-filter') || '';
          applyTypeFilter(group);
        } else {
          rowBtn.classList.remove('isSelected');
          clearTypeFilter();
        }
      });
    });

    // Данные модалки = TYPES_DICT_DATA (та же база, что и большая таблица словаря)
    rebuildHistoryTypeDictDataRowsFromStore();
    // Стартовое состояние: плейсхолдеры пусты до выбора папки в каталоге модалки
    clearTypeFilter();

    afterHistoryTypeDictRebuild = () => {
      const active = catalogRows.find((btn) => {
        const c = btn.querySelector('.historyTypeCatalogChk');
        return c instanceof HTMLInputElement && c.checked;
      });
      if (active) {
        applyTypeFilter(active.getAttribute('data-filter') || '');
      } else {
        clearTypeFilter();
      }
    };

    // Делегирование: строки-плейсхолдеры добавляются динамически под размер словаря
    if (historyTypeDictBody) {
      historyTypeDictBody.addEventListener('change', (e) => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement)) return;
        if (!t.classList.contains('chkInput')) return;
        const row = t.closest('tr');
        if (!row || !row.classList.contains('historyTypePlaceholderRow')) return;

        if (t.checked) {
          getPlaceholderChecks().forEach((other) => {
            if (other !== t) other.checked = false;
          });
        }
        syncSelectAllState();
      });
    }

    if (typeSelectAll) {
      typeSelectAll.addEventListener('change', () => {
        getPlaceholderChecks().forEach((chk) => {
          chk.checked = typeSelectAll.checked;
        });
      });
    }

    const historyTypeDictOkBtn = document.getElementById('historyTypeDictOkBtn');
    if (historyTypeDictOkBtn) {
      historyTypeDictOkBtn.addEventListener('click', () => {
        const selectedCheck = getPlaceholderChecks().find((chk) => chk.checked);
        const selectedRow = selectedCheck ? selectedCheck.closest('tr') : null;
        const selectedType = selectedRow
          ? selectedRow.getAttribute('data-type-name') || ''
          : '';

        const targetInput = document.getElementById(
          historyTypeDictTargetInputId
        );
        if (targetInput && selectedType) {
          targetInput.value = selectedType;
        }
        closeHistoryTypeDictModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeHistoryTypeDictModal();
      }
    });
  }

  const hideMenu = () => {
    tableRowContextMenu.classList.remove('isOpen');
    if (table2RowContextMenu) table2RowContextMenu.classList.remove('isOpen');
    if (table3RowContextMenu) table3RowContextMenu.classList.remove('isOpen');
    if (typesRowContextMenu) typesRowContextMenu.classList.remove('isOpen');
    if (vaccineKindsRowContextMenu) {
      vaccineKindsRowContextMenu.classList.remove('isOpen');
    }
    if (reasonsRowContextMenu) reasonsRowContextMenu.classList.remove('isOpen');
    if (positionsRowContextMenu) {
      positionsRowContextMenu.classList.remove('isOpen');
    }
  };

  const showMenu = (menu, x, y) => {
    if (!menu) return;
    menu.classList.add('isOpen');
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;

    // Подгоняем, чтобы меню не выходило за экран
    const rect = menu.getBoundingClientRect();
    let left = x;
    let top = y;
    const margin = 8;
    if (left + rect.width + margin > window.innerWidth) {
      left = window.innerWidth - rect.width - margin;
    }
    if (top + rect.height + margin > window.innerHeight) {
      top = window.innerHeight - rect.height - margin;
    }
    menu.style.left = `${Math.max(margin, left)}px`;
    menu.style.top = `${Math.max(margin, top)}px`;
  };

  const handleContextMenuClick = () => (e) => {
    e.stopPropagation();
    hideMenu();

    const item = e.target instanceof Element ? e.target.closest('.tableRowContextMenuItem') : null;
    if (item?.classList.contains('tableRowContextMenuItem--openSelectModal')) {
      openSelectionModal();
    } else if (
      item?.classList.contains('tableRowContextMenuItem--openSelectColumnModal')
    ) {
      openSelectionColumnModal();
    } else if (
      item?.classList.contains('tableRowContextMenuItem--openReasonModal')
    ) {
      const reasonInput = document.getElementById('procedureReason');
      if (reasonInput instanceof HTMLInputElement) {
        const tds = lastContextTable2Row?.querySelectorAll('td');
        reasonInput.value = tds?.[9]?.textContent?.trim() || '';
      }
      openProcedureParamsModal();
    } else if (
      item?.classList.contains('tableRowContextMenuItem--openAddHistoryModal-table2')
    ) {
      openHistoryAddModal('table2');
    } else if (
      item?.classList.contains(
        'tableRowContextMenuItem--openAddHistoryModal-table3'
      )
    ) {
      openHistoryAdd3Modal('add', lastContextTable3Row);
    } else if (
      item?.classList.contains('tableRowContextMenuItem--duplicateTable3Row')
    ) {
      if (!lastContextTable3Row) {
        alert('Выберите строку в таблице 3, которую нужно размножить.');
      } else {
        openHistoryAdd3Modal('duplicate', lastContextTable3Row);
      }
    } else if (
      item?.classList.contains('tableRowContextMenuItem--editTable3Row')
    ) {
      if (!lastContextTable3Row) {
        alert('Выберите строку в таблице 3, которую нужно исправить.');
      } else {
        openHistoryAdd3Modal('edit', lastContextTable3Row);
      }
    } else if (
      item?.classList.contains(
        'tableRowContextMenuItem--deleteSelectedTable3Rows'
      )
    ) {
      void deleteSelectedCatalogTable3Rows();
    } else if (
      item?.classList.contains(
        'tableRowContextMenuItem--deleteSelectedTypesDictRows'
      )
    ) {
      void deleteSelectedTypesDictRows();
    } else if (
      item?.classList.contains(
        'tableRowContextMenuItem--deleteSelectedVaccineKindsDictRows'
      )
    ) {
      void deleteSelectedVaccineKindsDictRows();
    } else if (
      item?.classList.contains(
        'tableRowContextMenuItem--deleteSelectedReasonsDictRows'
      )
    ) {
      void deleteSelectedReasonsDictRows();
    } else if (
      item?.classList.contains(
        'tableRowContextMenuItem--deleteSelectedPositionsDictRows'
      )
    ) {
      void deleteSelectedPositionsDictRows();
    } else if (
      item?.classList.contains('tableRowContextMenuItem--openTypesAddModal')
    ) {
      if (
        historyTypeDictModal &&
        !historyTypeDictModal.classList.contains('isHidden')
      ) {
        const activeModalLeaf = historyTypeDictModal.querySelector(
          '.historyTypeCatalogRow--leaf .historyTypeCatalogChk:checked'
        );
        const leafBtn =
          activeModalLeaf instanceof HTMLInputElement
            ? activeModalLeaf.closest('.historyTypeCatalogRow--leaf')
            : null;
        const group = leafBtn?.getAttribute('data-filter') || '';
        if (group === 'vaccination') {
          currentTypesDictLeafKey = 'types_pretrip';
        } else if (group === 'pretrip') {
          currentTypesDictLeafKey = 'types_vaccination';
        }
        reopenHistoryTypeModalAfterTypesAdd = true;
        closeHistoryTypeDictModal();
      }
      openTypesAddModal('types');
    } else if (
      item?.classList.contains('tableRowContextMenuItem--openVaccineKindsAddModal')
    ) {
      if (
        historyVaccineKindDictModal &&
        !historyVaccineKindDictModal.classList.contains('isHidden')
      ) {
        reopenVaccineModalAfterTypesAdd = true;
        closeHistoryVaccineKindDictModal();
      }
      openTypesAddModal('vaccineKinds');
    } else if (
      item?.classList.contains('tableRowContextMenuItem--openReasonsAddModal')
    ) {
      if (
        procedureReasonDictModal &&
        !procedureReasonDictModal.classList.contains('isHidden')
      ) {
        reopenReasonModalAfterTypesAdd = true;
        closeProcedureReasonDictModal();
      }
      openTypesAddModal('reasons');
    } else if (
      item?.classList.contains('tableRowContextMenuItem--openPositionsAddModal')
    ) {
      openTypesAddModal('positions');
    } else if (
      item?.classList.contains('tableRowContextMenuItem--openAddHistoryModal')
    ) {
      openHistoryAddModal('table3');
    }
  };

  if (tableRowContextMenu) {
    tableRowContextMenu.addEventListener('click', handleContextMenuClick());
  }
  if (table2RowContextMenu) {
    table2RowContextMenu.addEventListener('click', handleContextMenuClick());
  }
  if (table3RowContextMenu) {
    table3RowContextMenu.addEventListener('click', handleContextMenuClick());
  }
  if (typesRowContextMenu) {
    typesRowContextMenu.addEventListener('click', handleContextMenuClick());
  }
  if (vaccineKindsRowContextMenu) {
    vaccineKindsRowContextMenu.addEventListener('click', handleContextMenuClick());
  }
  if (reasonsRowContextMenu) {
    reasonsRowContextMenu.addEventListener('click', handleContextMenuClick());
  }
  if (positionsRowContextMenu) {
    positionsRowContextMenu.addEventListener('click', handleContextMenuClick());
  }

  if (table1) {
    table1.addEventListener('contextmenu', (e) => {
      const tr = e.target instanceof Element ? e.target.closest('tbody tr') : null;
      if (!tr) return;
      e.preventDefault();
      hideMenu();

      // Определяем по какой колонке кликнули (какой td/чей th) в таблице 1
      const td = e.target instanceof Element ? e.target.closest('td') : null;
      if (td) {
        const tds = Array.from(tr.children);
        let colIdx = tds.indexOf(td); // 0 = чекбокс колонка слева
        if (colIdx < 1) colIdx = 1;

        const ths = Array.from(table1.querySelectorAll('thead th'));
        const th = ths[colIdx];
        const headerText = th ? th.textContent.replace(/\s+/g, ' ').trim() : '';
        if (headerText) {
          lastSelectionColumnHeader = headerText;
          lastSelectionColumnColIdx = colIdx;
          lastSelectionColumnBlockIndex = 0;
        }
      }

      showMenu(tableRowContextMenu, e.clientX, e.clientY);
    });
  }

  if (table2 && table2RowContextMenu) {
    table2.addEventListener('contextmenu', (e) => {
      const tr = e.target instanceof Element ? e.target.closest('tbody tr') : null;
      if (!tr) return;
      lastContextTable2Row = tr;
      e.preventDefault();
      hideMenu();

      // Определяем по какой колонке кликнули (какой td/чей th) в таблице 2
      const td = e.target instanceof Element ? e.target.closest('td') : null;
      if (td) {
        const tds = Array.from(tr.children);
        let colIdx = tds.indexOf(td); // 0 = чекбокс колонка слева
        if (colIdx < 1) colIdx = 1;

        const ths = Array.from(table2.querySelectorAll('thead th'));
        const th = ths[colIdx];
        const headerText = th
          ? th.textContent.replace(/\s+/g, ' ').trim()
          : '';

        if (headerText) {
          lastSelectionColumnHeader = headerText;
          lastSelectionColumnColIdx = colIdx;
          lastSelectionColumnBlockIndex = 1;
        }
      }
      showMenu(table2RowContextMenu, e.clientX, e.clientY);
    });
  }

  if (table3 && table3RowContextMenu) {
    table3.addEventListener('contextmenu', (e) => {
      const tr = e.target instanceof Element ? e.target.closest('tbody tr') : null;
      if (!tr) return;
      lastContextTable3Row = tr;
      e.preventDefault();
      hideMenu();

      // Определяем по какой колонке кликнули (какой td/чей th) в таблице 3
      const td = e.target instanceof Element ? e.target.closest('td') : null;
      if (td) {
        const tds = Array.from(tr.children);
        let colIdx = tds.indexOf(td); // 0 = чекбокс колонка слева
        if (colIdx < 1) colIdx = 1;

        const ths = Array.from(table3.querySelectorAll('thead th'));
        const th = ths[colIdx];
        const headerText = th
          ? th.textContent.replace(/\s+/g, ' ').trim()
          : '';

        if (headerText) {
          lastSelectionColumnHeader = headerText;
          lastSelectionColumnColIdx = colIdx;
          lastSelectionColumnBlockIndex = 2;
        }
      }

      showMenu(table3RowContextMenu, e.clientX, e.clientY);
    });
  }

  if (typesTable && typesRowContextMenu) {
    typesTable.addEventListener('contextmenu', (e) => {
      const tr = e.target instanceof Element ? e.target.closest('tbody tr') : null;
      if (!tr) return;
      e.preventDefault();
      hideMenu();
      showMenu(typesRowContextMenu, e.clientX, e.clientY);
    });
  }

  if (vaccineKindsTable && vaccineKindsRowContextMenu) {
    vaccineKindsTable.addEventListener('contextmenu', (e) => {
      const tr = e.target instanceof Element ? e.target.closest('tbody tr') : null;
      if (!tr) return;
      e.preventDefault();
      hideMenu();
      showMenu(vaccineKindsRowContextMenu, e.clientX, e.clientY);
    });
  }

  if (reasonsTable && reasonsRowContextMenu) {
    reasonsTable.addEventListener('contextmenu', (e) => {
      const tr = e.target instanceof Element ? e.target.closest('tbody tr') : null;
      if (!tr) return;
      e.preventDefault();
      hideMenu();
      showMenu(reasonsRowContextMenu, e.clientX, e.clientY);
    });
  }
  const procedureReasonModalTable = procedureReasonDictModal?.querySelector(
    '.reasonDictTable'
  );
  if (procedureReasonModalTable && reasonsRowContextMenu) {
    procedureReasonModalTable.addEventListener('contextmenu', (e) => {
      const tr = e.target instanceof Element ? e.target.closest('tbody tr') : null;
      if (!tr) return;
      e.preventDefault();
      hideMenu();
      showMenu(reasonsRowContextMenu, e.clientX, e.clientY);
    });
  }
  const historyVaccineModalTable = historyVaccineKindDictModal?.querySelector(
    '.reasonDictTable'
  );
  if (historyVaccineModalTable && vaccineKindsRowContextMenu) {
    historyVaccineModalTable.addEventListener('contextmenu', (e) => {
      const tr = e.target instanceof Element ? e.target.closest('tbody tr') : null;
      if (!tr) return;
      e.preventDefault();
      hideMenu();
      showMenu(vaccineKindsRowContextMenu, e.clientX, e.clientY);
    });
  }
  const historyTypeModalTableBody = historyTypeDictModal?.querySelector(
    '#historyTypeDictBody'
  );
  if (historyTypeModalTableBody && typesRowContextMenu) {
    historyTypeModalTableBody.addEventListener('contextmenu', (e) => {
      const tr = e.target instanceof Element ? e.target.closest('tr') : null;
      if (!tr) return;
      e.preventDefault();
      hideMenu();
      showMenu(typesRowContextMenu, e.clientX, e.clientY);
    });
  }

  if (positionsTable && positionsRowContextMenu) {
    positionsTable.addEventListener('contextmenu', (e) => {
      const tr = e.target instanceof Element ? e.target.closest('tbody tr') : null;
      if (!tr) return;
      e.preventDefault();
      hideMenu();
      showMenu(positionsRowContextMenu, e.clientX, e.clientY);
    });
  }

  document.addEventListener('click', hideMenu);
  window.addEventListener('resize', hideMenu);
  window.addEventListener('scroll', hideMenu, true);
}

/**
 * Клик по иконке Calendar.svg (или по readonly-полю даты) — нативный календарь браузера.
 */
(function initCalendarIconPickers() {
  let pickerEl = document.getElementById('appNativeDatePicker');
  if (!pickerEl) {
    pickerEl = document.createElement('input');
    pickerEl.type = 'date';
    pickerEl.id = 'appNativeDatePicker';
    pickerEl.className = 'appNativeDatePicker';
    pickerEl.setAttribute('aria-hidden', 'true');
    pickerEl.tabIndex = -1;
    document.body.appendChild(pickerEl);
  }

  /** @type {HTMLInputElement | null} */
  let activeTextInput = null;

  function parseDisplayToIso(text) {
    const t = String(text ?? '').trim();
    if (!t) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    const m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (m) {
      const d = m[1].padStart(2, '0');
      const mo = m[2].padStart(2, '0');
      return `${m[3]}-${mo}-${d}`;
    }
    return '';
  }

  function resetPickerDock() {
    pickerEl.style.left = '-9999px';
    pickerEl.style.top = '0';
    pickerEl.style.width = '1px';
    pickerEl.style.height = '1px';
    pickerEl.style.pointerEvents = 'none';
  }

  /** Прикрепить нативный input к якорю — календарь ОС обычно открывается у этого прямоугольника */
  function dockPickerToAnchor(anchorEl) {
    if (!(anchorEl instanceof Element)) return;
    const rect = anchorEl.getBoundingClientRect();
    const gap = 4;
    const w = Math.max(Math.round(rect.width), 36);
    const h = Math.max(Math.round(rect.height), 28);
    let left = Math.round(rect.left);
    let top = Math.round(rect.bottom + gap);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (left + w > vw - 8) left = Math.max(8, vw - w - 8);
    if (left < 8) left = 8;
    if (top + h > vh - 8) {
      top = Math.max(8, Math.round(rect.top - h - gap));
    }
    pickerEl.style.position = 'fixed';
    pickerEl.style.left = `${left}px`;
    pickerEl.style.top = `${top}px`;
    pickerEl.style.width = `${w}px`;
    pickerEl.style.height = `${h}px`;
    pickerEl.style.pointerEvents = 'auto';
  }

  pickerEl.addEventListener('change', () => {
    if (activeTextInput && pickerEl.value) {
      activeTextInput.value = pickerEl.value;
    }
    activeTextInput = null;
    resetPickerDock();
  });

  pickerEl.addEventListener('blur', () => {
    window.setTimeout(() => resetPickerDock(), 250);
  });

  function openPickerFor(textInput, anchorEl) {
    if (!(textInput instanceof HTMLInputElement)) return;
    activeTextInput = textInput;
    const iso = parseDisplayToIso(textInput.value);
    pickerEl.value = iso || '';
    dockPickerToAnchor(anchorEl);
    const runOpen = () => {
      try {
        if (typeof pickerEl.showPicker === 'function') {
          pickerEl.showPicker();
        } else {
          pickerEl.focus({ preventScroll: true });
          pickerEl.click();
        }
      } catch {
        pickerEl.focus({ preventScroll: true });
        pickerEl.click();
      }
    };
    requestAnimationFrame(() => {
      requestAnimationFrame(runOpen);
    });
  }

  document.addEventListener('click', (e) => {
    const wrap =
      e.target instanceof Element
        ? e.target.closest('.selectionInput--withIcon')
        : null;
    if (!wrap) return;

    const calImg = Array.from(
      wrap.querySelectorAll('img.selectionInputIcon')
    ).find((img) => {
      const s = img.getAttribute('src') || '';
      return s.includes('Calendar');
    });
    if (!calImg) return;

    const input = wrap.querySelector('input.selectionNativeInput');
    if (!(input instanceof HTMLInputElement)) return;

    const onIcon =
      e.target === calImg ||
      (e.target instanceof Element && e.target.closest('img') === calImg);
    const onReadonlyField = input.readOnly && e.target === input;

    if (!onIcon && !onReadonlyField) return;

    e.preventDefault();
    openPickerFor(input, calImg);
  });
})();
