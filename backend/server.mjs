/**
 * Минимальный API для диплома: отдаёт данные главных трёх таблиц по коду филиала каталога.
 */
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import pg from 'pg';

const { Pool } = pg;
const PORT = Number(process.env.PORT) || 3000;
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('Задайте DATABASE_URL в файле backend/.env (см. .env.example)');
  process.exit(1);
}

const pool = new Pool({ connectionString: DATABASE_URL });

const BRANCH_CODES = ['10960', '10980', 'med_10960', 'med_10970'];

function fmtDate(v) {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

function cell(v) {
  if (v == null) return '';
  return String(v);
}

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

/** Список API — откройте в браузере, чтобы убедиться, что запущена актуальная версия сервера */
app.get('/api', (_req, res) => {
  res.json({
    service: 'medosmotr-api',
    hint: 'Если при сохранении табл. 3 видите «Cannot POST .../history» — остановите Node (Ctrl+C) и снова выполните npm start в папке backend',
    endpoints: [
      'GET /api',
      'GET /api/health',
      'POST /api/login',
      'GET /api/catalog/:branchCode',
      'GET /api/catalog/:branchCode/patient/:patientId',
      'POST /api/catalog/:branchCode/history',
      'PUT /api/catalog/:branchCode/history/:id',
      'DELETE /api/catalog/:branchCode/history/:id',
      'GET /api/dictionaries',
      'POST /api/dictionaries',
      'DELETE /api/dictionaries',
    ],
  });
});

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e.message) });
  }
});

/**
 * POST /api/login
 * Тело: { "login": "admin", "password": "admin" }
 * Проверка пароля через pgcrypto (как в seed_full_demo.sql: crypt + gen_salt).
 */
app.post('/api/login', async (req, res) => {
  const login = String(req.body?.login ?? '').trim();
  const password = String(req.body?.password ?? '');
  if (!login || !password) {
    return res.status(400).json({ error: 'Укажите логин и пароль' });
  }
  try {
    const r = await pool.query(
      `SELECT id, login, role, allowed_branch_code, full_name
       FROM app_user
       WHERE login = $1 AND password_hash = crypt($2, password_hash)`,
      [login, password]
    );
    if (r.rowCount === 0) {
      return res.status(401).json({ error: 'Неверный логин или пароль' });
    }
    const row = r.rows[0];
    res.json({
      ok: true,
      user: {
        id: String(row.id),
        login: row.login,
        role: row.role,
        allowedBranchCode: row.allowed_branch_code ?? '',
        fullName: row.full_name ?? '',
      },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e.message) });
  }
});

async function getRequestUser(req) {
  const raw = req.headers['x-user-id'];
  const userId = raw == null ? '' : String(raw).trim();
  if (!userId) return null;
  if (!/^\d+$/.test(userId)) return null;
  const r = await pool.query(
    `SELECT id, login, role, allowed_branch_code
     FROM app_user
     WHERE id = $1`,
    [userId]
  );
  if (r.rowCount === 0) return null;
  const row = r.rows[0];
  return {
    id: String(row.id),
    login: row.login,
    role: row.role,
    allowedBranchCode: row.allowed_branch_code ?? '',
  };
}

async function ensureBranchAccessOr403(req, res, branchCode) {
  const user = await getRequestUser(req);
  if (!user) return true; // совместимость: если не передали пользователя, не блокируем
  if (user.allowedBranchCode && user.allowedBranchCode !== branchCode) {
    res.status(403).json({ error: 'Нет доступа к этому филиалу' });
    return false;
  }
  return true;
}

/**
 * GET /api/catalog/:branchCode
 * Только таблица 1 (сотрудники) + id строк (table1RowIds). Табл. 2–3 заполняются после выбора сотрудника.
 */
app.get('/api/catalog/:branchCode', async (req, res) => {
  const branchCode = req.params.branchCode;
  if (!BRANCH_CODES.includes(branchCode)) {
    return res.status(400).json({ error: 'Неизвестный код филиала' });
  }
  if (!(await ensureBranchAccessOr403(req, res, branchCode))) return;

  try {
    const patients = await pool.query(
      `SELECT
         id,
         to_char(exam_date, 'YYYY-MM-DD') AS d1,
         to_char(valid_until, 'YYYY-MM-DD') AS d2,
         last_name, first_name, middle_name,
         gender AS gender,
         age_years::text AS age_years,
         position_title, department, category
       FROM patient
       WHERE branch_code = $1
       ORDER BY id`,
      [branchCode]
    );

    const table1 = patients.rows.map((r) => [
      cell(r.d1),
      cell(r.d2),
      cell(r.last_name),
      cell(r.first_name),
      cell(r.middle_name),
      cell(r.gender),
      cell(r.age_years),
      cell(r.position_title),
      cell(r.department),
      cell(r.category),
    ]);
    const table1RowIds = patients.rows.map((r) => String(r.id));

    res.json({
      table1,
      table1RowIds,
      table2: [],
      table3: [],
      table3RowIds: [],
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e.message) });
  }
});

/**
 * GET /api/catalog/:branchCode/patient/:patientId
 * Осмотры и история выбранного сотрудника (табл. 2 и 3).
 */
app.get('/api/catalog/:branchCode/patient/:patientId', async (req, res) => {
  const branchCode = req.params.branchCode;
  const patientId = parseInt(req.params.patientId, 10);
  if (!BRANCH_CODES.includes(branchCode) || !Number.isInteger(patientId) || patientId < 1) {
    return res.status(400).json({ error: 'Неверные параметры' });
  }
  if (!(await ensureBranchAccessOr403(req, res, branchCode))) return;

  try {
    const check = await pool.query(
      `SELECT 1 FROM patient WHERE id = $1 AND branch_code = $2`,
      [patientId, branchCode]
    );
    if (check.rowCount === 0) {
      return res.status(404).json({ error: 'Сотрудник не найден в этом филиале' });
    }

    const [exams, history] = await Promise.all([
      pool.query(
        `SELECT
           e.id AS exam_id,
           to_char(e.exam_date, 'YYYY-MM-DD') AS d1,
           to_char(e.valid_until, 'YYYY-MM-DD') AS d2,
           e.exam_type, e.note,
           e.balance_minutes::text AS balance_minutes,
           e.series_code, e.result_text, e.vaccine_kind, e.non_vaccine_reason
         FROM examination e
         WHERE e.branch_code = $1 AND e.patient_id = $2
         ORDER BY e.id`,
        [branchCode, patientId]
      ),
      pool.query(
        `SELECT
           id,
           examination_id,
           to_char(exam_date, 'YYYY-MM-DD') AS d1,
           to_char(valid_until, 'YYYY-MM-DD') AS d2,
           note, inspection_type, series_code, result_text, vaccine_kind
         FROM medical_history_row
         WHERE branch_code = $1 AND patient_id = $2
         ORDER BY sort_order, id`,
        [branchCode, patientId]
      ),
    ]);

    const table2 = exams.rows.map((r) => [
      cell(r.d1),
      cell(r.d2),
      cell(r.exam_type),
      cell(r.note),
      cell(r.balance_minutes),
      cell(r.series_code),
      cell(r.result_text),
      cell(r.vaccine_kind),
      cell(r.non_vaccine_reason),
    ]);
    const table2RowIds = exams.rows.map((r) => String(r.exam_id));

    const table3 = history.rows.map((r) => [
      cell(r.d1),
      cell(r.d2),
      cell(r.note),
      cell(r.inspection_type),
      cell(r.series_code),
      cell(r.result_text),
      cell(r.vaccine_kind),
    ]);
    const table3RowIds = history.rows.map((r) => r.id);
    const table3ExamRowIds = history.rows.map((r) =>
      r.examination_id == null ? '' : String(r.examination_id)
    );

    res.json({ table2, table2RowIds, table3, table3RowIds, table3ExamRowIds });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e.message) });
  }
});

function sqlDateOrNull(s) {
  const t = String(s ?? '').trim();
  if (!t) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
  return t;
}

function rowToTable3Cells(row) {
  return [
    fmtDate(row.exam_date),
    fmtDate(row.valid_until),
    cell(row.note),
    cell(row.inspection_type),
    cell(row.series_code),
    cell(row.result_text),
    cell(row.vaccine_kind),
  ];
}

/**
 * Пересчитывает производные поля строки таблицы 2 (examination)
 * по фактической истории (medical_history_row) для конкретного examination_id.
 * Логика:
 * - exam_date = максимальная exam_date в истории по этому осмотру;
 * - valid_until = максимальная valid_until в истории по этому осмотру;
 * - balance_minutes = число дней до valid_until (может быть отрицательным).
 * Если исторических строк нет — значения не изменяются.
 */
async function recomputeExaminationFromHistory(client, branchCode, patientId, examinationId) {
  const agg = await client.query(
    `SELECT
       MAX(exam_date) AS max_exam_date,
       MAX(valid_until) AS max_valid_until
     FROM medical_history_row
     WHERE branch_code = $1
       AND patient_id = $2
       AND examination_id = $3`,
    [branchCode, patientId, examinationId]
  );
  const row = agg.rows[0] || {};
  if (!row.max_exam_date && !row.max_valid_until) {
    return;
  }
  await client.query(
    `UPDATE examination
     SET
       exam_date = COALESCE($4::date, exam_date),
       valid_until = COALESCE($5::date, valid_until),
       balance_minutes = CASE
         WHEN $5::date IS NULL THEN balance_minutes
         ELSE ($5::date - CURRENT_DATE)::smallint
       END
     WHERE id = $1 AND branch_code = $2 AND patient_id = $3`,
    [examinationId, branchCode, patientId, row.max_exam_date, row.max_valid_until]
  );
}

/**
 * POST /api/catalog/:branchCode/history
 * Тело: { "patientId": число, "examinationId": число, "cells": [дата с, дата по, примечание, тип, серия, результат, прививки] }
 */
app.post('/api/catalog/:branchCode/history', async (req, res) => {
  const branchCode = req.params.branchCode;
  if (!BRANCH_CODES.includes(branchCode)) {
    return res.status(400).json({ error: 'Неизвестный код филиала' });
  }
  if (!(await ensureBranchAccessOr403(req, res, branchCode))) return;
  const patientId = parseInt(req.body?.patientId, 10);
  if (!Number.isInteger(patientId) || patientId < 1) {
    return res.status(400).json({ error: 'Укажите patientId выбранного сотрудника' });
  }
  const examinationId = parseInt(req.body?.examinationId, 10);
  if (!Number.isInteger(examinationId) || examinationId < 1) {
    return res.status(400).json({ error: 'Укажите examinationId выбранной строки второй таблицы' });
  }
  const cells = req.body?.cells;
  if (!Array.isArray(cells) || cells.length < 7) {
    return res.status(400).json({ error: 'Ожидается cells — массив из 7 строк' });
  }
  const c = cells.map((x) => cell(x));
  const d1 = sqlDateOrNull(c[0]);
  const d2 = sqlDateOrNull(c[1]);

  try {
    const [checkPatient, checkExam] = await Promise.all([
      pool.query(
      `SELECT 1 FROM patient WHERE id = $1 AND branch_code = $2`,
      [patientId, branchCode]
      ),
      pool.query(
        `SELECT 1
         FROM examination
         WHERE id = $1 AND patient_id = $2 AND branch_code = $3`,
        [examinationId, patientId, branchCode]
      ),
    ]);
    if (checkPatient.rowCount === 0) {
      return res.status(404).json({ error: 'Сотрудник не найден в этом филиале' });
    }
    if (checkExam.rowCount === 0) {
      return res.status(404).json({ error: 'Осмотр не найден у выбранного сотрудника' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const ins = await client.query(
      `INSERT INTO medical_history_row (
         branch_code, patient_id, examination_id, exam_date, valid_until, note, inspection_type,
         series_code, result_text, vaccine_kind, sort_order
       )
       SELECT $1::varchar(32), $2::bigint, $3::bigint, $4::date, $5::date, $6, $7, $8, $9, $10,
         COALESCE(
           (SELECT MAX(sort_order) FROM medical_history_row
            WHERE branch_code = $1::varchar(32) AND patient_id = $2::bigint AND examination_id = $3::bigint),
           0
         ) + 1
       RETURNING *`,
      [branchCode, patientId, examinationId, d1, d2, c[2], c[3], c[4], c[5], c[6]]
      );
      const row = ins.rows[0];
      await recomputeExaminationFromHistory(
        client,
        branchCode,
        patientId,
        examinationId
      );
      await client.query('COMMIT');
      res.status(201).json({ id: row.id, cells: rowToTable3Cells(row) });
    } catch (e2) {
      await client.query('ROLLBACK');
      throw e2;
    } finally {
      client.release();
    }
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e.message) });
  }
});

/**
 * PUT /api/catalog/:branchCode/history/:id
 */
app.put('/api/catalog/:branchCode/history/:id', async (req, res) => {
  const branchCode = req.params.branchCode;
  const id = parseInt(req.params.id, 10);
  if (!BRANCH_CODES.includes(branchCode) || !Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Неверные параметры' });
  }
  if (!(await ensureBranchAccessOr403(req, res, branchCode))) return;
  const cells = req.body?.cells;
  if (!Array.isArray(cells) || cells.length < 7) {
    return res.status(400).json({ error: 'Ожидается cells — массив из 7 строк' });
  }
  const c = cells.map((x) => cell(x));
  const d1 = sqlDateOrNull(c[0]);
  const d2 = sqlDateOrNull(c[1]);

  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const upd = await client.query(
      `UPDATE medical_history_row SET
         exam_date = $3::date,
         valid_until = $4::date,
         note = $5,
         inspection_type = $6,
         series_code = $7,
         result_text = $8,
         vaccine_kind = $9
       WHERE id = $1 AND branch_code = $2
       RETURNING *`,
      [id, branchCode, d1, d2, c[2], c[3], c[4], c[5], c[6]]
      );
      if (upd.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Строка не найдена' });
      }
      const changed = upd.rows[0];
      await recomputeExaminationFromHistory(
        client,
        branchCode,
        changed.patient_id,
        changed.examination_id
      );
      await client.query('COMMIT');
      res.json({ id: changed.id, cells: rowToTable3Cells(changed) });
    } catch (e2) {
      await client.query('ROLLBACK');
      throw e2;
    } finally {
      client.release();
    }
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e.message) });
  }
});

/**
 * DELETE /api/catalog/:branchCode/history/:id
 */
app.delete('/api/catalog/:branchCode/history/:id', async (req, res) => {
  const branchCode = req.params.branchCode;
  const id = parseInt(req.params.id, 10);
  if (!BRANCH_CODES.includes(branchCode) || !Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Неверные параметры' });
  }
  if (!(await ensureBranchAccessOr403(req, res, branchCode))) return;
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const before = await client.query(
        `SELECT patient_id, examination_id
         FROM medical_history_row
         WHERE id = $1 AND branch_code = $2`,
        [id, branchCode]
      );
      if (before.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Строка не найдена' });
      }
      const rel = before.rows[0];
      await client.query(
        `DELETE FROM medical_history_row WHERE id = $1 AND branch_code = $2`,
        [id, branchCode]
      );
      await recomputeExaminationFromHistory(
        client,
        branchCode,
        rel.patient_id,
        rel.examination_id
      );
      await client.query('COMMIT');
      res.json({ ok: true });
    } catch (e2) {
      await client.query('ROLLBACK');
      throw e2;
    } finally {
      client.release();
    }
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e.message) });
  }
});

/**
 * GET /api/dictionaries
 * Справочники для страницы «Словари» (2 колонки: мнемокод + наименование).
 */
app.get('/api/dictionaries', async (_req, res) => {
  try {
    const [pretrip, vaccination, vaccineKinds, reasons, positions] =
      await Promise.all([
        pool.query(
          `SELECT mnemonic, title FROM dict_medical_type WHERE leaf_key = 'types_pretrip' ORDER BY id`
        ),
        pool.query(
          `SELECT mnemonic, title FROM dict_medical_type WHERE leaf_key = 'types_vaccination' ORDER BY id`
        ),
        pool.query(
          `SELECT mnemonic, title FROM dict_vaccine_kind ORDER BY id`
        ),
        pool.query(
          `SELECT mnemonic, title FROM dict_non_vaccine_reason ORDER BY id`
        ),
        pool.query(`SELECT mnemonic, title FROM dict_position ORDER BY id`),
      ]);

    const toPairs = (r) =>
      r.rows.map((x) => [cell(x.mnemonic), cell(x.title)]);

    res.json({
      typesPretrip: toPairs(pretrip),
      typesVaccination: toPairs(vaccination),
      vaccineKinds: toPairs(vaccineKinds),
      reasons: toPairs(reasons),
      positions: toPairs(positions),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e.message) });
  }
});

/**
 * POST /api/dictionaries
 * Тело: { "type": "types_pretrip"|"types_vaccination"|"vaccine_kind"|"non_vaccine_reason"|"position",
 *         "mnemonic": "...", "title": "..." }
 */
const DICT_POST_TYPES = new Set([
  'types_pretrip',
  'types_vaccination',
  'vaccine_kind',
  'non_vaccine_reason',
  'position',
]);

app.post('/api/dictionaries', async (req, res) => {
  const type = req.body?.type;
  const mnemonic = String(req.body?.mnemonic ?? '').trim();
  const title = String(req.body?.title ?? '').trim();
  if (!DICT_POST_TYPES.has(type)) {
    return res.status(400).json({ error: 'Неверный или отсутствует type' });
  }
  if (!mnemonic || !title) {
    return res
      .status(400)
      .json({ error: 'Нужны непустые mnemonic и title (или заполните оба поля в форме)' });
  }

  try {
    if (type === 'types_pretrip' || type === 'types_vaccination') {
      await pool.query(
        `INSERT INTO dict_medical_type (leaf_key, mnemonic, title) VALUES ($1, $2, $3)`,
        [type, mnemonic, title]
      );
    } else if (type === 'vaccine_kind') {
      await pool.query(
        `INSERT INTO dict_vaccine_kind (mnemonic, title) VALUES ($1, $2)`,
        [mnemonic, title]
      );
    } else if (type === 'non_vaccine_reason') {
      await pool.query(
        `INSERT INTO dict_non_vaccine_reason (mnemonic, title) VALUES ($1, $2)`,
        [mnemonic, title]
      );
    } else if (type === 'position') {
      await pool.query(
        `INSERT INTO dict_position (mnemonic, title) VALUES ($1, $2)`,
        [mnemonic, title]
      );
    }
    res.status(201).json({ ok: true, type, mnemonic, title });
  } catch (e) {
    if (e && e.code === '23505') {
      return res
        .status(409)
        .json({ error: 'Такой мнемокод уже есть в этом справочнике' });
    }
    console.error(e);
    res.status(500).json({ error: String(e.message) });
  }
});

/**
 * DELETE /api/dictionaries
 * Тело: { "type": "types_pretrip"|"types_vaccination"|"vaccine_kind"|"non_vaccine_reason"|"position",
 *         "mnemonic": "..." }
 */
const DICT_DELETE_TYPES = DICT_POST_TYPES;

app.delete('/api/dictionaries', async (req, res) => {
  const type = req.body?.type;
  const mnemonic = String(req.body?.mnemonic ?? '').trim();
  if (!DICT_DELETE_TYPES.has(type)) {
    return res.status(400).json({ error: 'Неверный или отсутствует type' });
  }
  if (!mnemonic) {
    return res.status(400).json({ error: 'Нужен непустой mnemonic' });
  }

  try {
    let r = null;
    if (type === 'types_pretrip' || type === 'types_vaccination') {
      r = await pool.query(
        `DELETE FROM dict_medical_type WHERE leaf_key = $1 AND mnemonic = $2`,
        [type, mnemonic]
      );
    } else if (type === 'vaccine_kind') {
      r = await pool.query(
        `DELETE FROM dict_vaccine_kind WHERE mnemonic = $1`,
        [mnemonic]
      );
    } else if (type === 'non_vaccine_reason') {
      r = await pool.query(
        `DELETE FROM dict_non_vaccine_reason WHERE mnemonic = $1`,
        [mnemonic]
      );
    } else if (type === 'position') {
      r = await pool.query(
        `DELETE FROM dict_position WHERE mnemonic = $1`,
        [mnemonic]
      );
    }

    if (!r || r.rowCount === 0) {
      return res.status(404).json({ error: 'Строка справочника не найдена' });
    }
    res.json({ ok: true, type, mnemonic });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e.message) });
  }
});

app.listen(PORT, () => {
  console.log(`API medosmotr: http://localhost:${PORT}`);
  console.log(`  GET /api/health`);
  console.log(`  GET /api/catalog/10960`);
  console.log(`  GET /api/catalog/10960/patient/<id>`);
  console.log(`  GET /api/dictionaries`);
  console.log(`  POST /api/dictionaries`);
  console.log(`  DELETE /api/dictionaries`);
  console.log(`  POST/PUT/DELETE .../api/catalog/:branch/history`);
});
