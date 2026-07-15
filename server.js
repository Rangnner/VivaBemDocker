const express = require("express");
const cors = require("cors");
const path = require("path");
const crypto = require("crypto");

const { pool, waitForDatabase } = require("./db");
const { isValidCPF, onlyDigits } = require("./utils/cpf");
const { buildAvailability } = require("./utils/availability");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// --- Helpers de acesso a dados (MySQL) ---

async function getAllProfessionals() {
  const [rows] = await pool.query("SELECT * FROM professionals ORDER BY name");
  return rows;
}

async function getProfessionalById(id) {
  const [rows] = await pool.query(
    "SELECT * FROM professionals WHERE id = :id",
    { id }
  );
  return rows[0] || null;
}

async function getBookedSlots(professionalId) {
  const [rows] = await pool.query(
    `SELECT appointment_date AS date, appointment_time AS time
     FROM appointments
     WHERE professional_id = :professionalId AND status = 'agendado'`,
    { professionalId }
  );
  return rows;
}

/**
 * GET /api/specialties
 */
app.get("/api/specialties", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT specialty AS name, COUNT(*) AS total
       FROM professionals
       GROUP BY specialty
       ORDER BY specialty`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao carregar especialidades." });
  }
});

/**
 * GET /api/professionals
 * Filtros opcionais: ?specialty=X&name=Y
 */
app.get("/api/professionals", async (req, res) => {
  try {
    const { specialty, name } = req.query;
    const conditions = [];
    const params = {};

    if (specialty) {
      conditions.push("specialty = :specialty");
      params.specialty = specialty;
    }
    if (name) {
      conditions.push("name LIKE :name");
      params.name = `%${name}%`;
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const [rows] = await pool.query(
      `SELECT * FROM professionals ${where} ORDER BY name`,
      params
    );

    res.json({ total: rows.length, professionals: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao carregar profissionais." });
  }
});

/**
 * GET /api/professionals/:id
 */
app.get("/api/professionals/:id", async (req, res) => {
  try {
    const professional = await getProfessionalById(req.params.id);
    if (!professional) {
      return res.status(404).json({ error: "Profissional não encontrado." });
    }
    res.json(professional);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao carregar profissional." });
  }
});

/**
 * GET /api/professionals/:id/availability
 */
app.get("/api/professionals/:id/availability", async (req, res) => {
  try {
    const professional = await getProfessionalById(req.params.id);
    if (!professional) {
      return res.status(404).json({ error: "Profissional não encontrado." });
    }

    const bookedSlots = await getBookedSlots(professional.id);
    const availability = buildAvailability(bookedSlots);
    res.json({ professional, availability });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao carregar disponibilidade." });
  }
});

/**
 * POST /api/appointments
 * Body: { professionalId, patientName, cpf, date, time }
 */
app.post("/api/appointments", async (req, res) => {
  const { professionalId, patientName, cpf, date, time } = req.body || {};

  if (!professionalId || !patientName || !cpf || !date || !time) {
    return res.status(400).json({
      error: "Campos obrigatórios: professionalId, patientName, cpf, date, time.",
    });
  }

  if (!isValidCPF(cpf)) {
    return res.status(400).json({ error: "CPF inválido." });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [professionalRows] = await connection.query(
      "SELECT * FROM professionals WHERE id = :id FOR UPDATE",
      { id: professionalId }
    );
    const professional = professionalRows[0];
    if (!professional) {
      await connection.rollback();
      return res.status(404).json({ error: "Profissional não encontrado." });
    }

    const [conflictRows] = await connection.query(
      `SELECT id FROM appointments
       WHERE professional_id = :professionalId
         AND appointment_date = :date
         AND appointment_time = :time
         AND status = 'agendado'`,
      { professionalId, date, time }
    );
    if (conflictRows.length > 0) {
      await connection.rollback();
      return res.status(409).json({ error: "Esse horário acabou de ser reservado. Escolha outro." });
    }

    const id = crypto.randomUUID();
    const cpfDigits = onlyDigits(cpf);

    await connection.query(
      `INSERT INTO appointments
         (id, professional_id, patient_name, cpf, appointment_date, appointment_time, status)
       VALUES (:id, :professionalId, :patientName, :cpf, :date, :time, 'agendado')`,
      { id, professionalId, patientName: patientName.trim(), cpf: cpfDigits, date, time }
    );

    await connection.commit();

    res.status(201).json({
      id,
      professionalId: professional.id,
      professionalName: professional.name,
      specialty: professional.specialty,
      patientName: patientName.trim(),
      cpf: cpfDigits,
      date,
      time,
      status: "agendado",
    });
  } catch (err) {
    await connection.rollback();
    console.error(err);
    res.status(500).json({ error: "Erro ao criar agendamento." });
  } finally {
    connection.release();
  }
});

/**
 * GET /api/appointments?cpf=...
 */
app.get("/api/appointments", async (req, res) => {
  const { cpf } = req.query;

  if (!cpf) {
    return res.status(400).json({ error: "Informe o parâmetro cpf." });
  }
  if (!isValidCPF(cpf)) {
    return res.status(400).json({ error: "CPF inválido." });
  }

  try {
    const [rows] = await pool.query(
      `SELECT a.id, a.professional_id AS professionalId, p.name AS professionalName,
              p.specialty, a.patient_name AS patientName, a.cpf,
              a.appointment_date AS date, a.appointment_time AS time, a.status
       FROM appointments a
       JOIN professionals p ON p.id = a.professional_id
       WHERE a.cpf = :cpf
       ORDER BY a.appointment_date, a.appointment_time`,
      { cpf: onlyDigits(cpf) }
    );

    res.json({ total: rows.length, appointments: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao consultar agendamentos." });
  }
});

/**
 * DELETE /api/appointments/:id
 * Body: { cpf }
 */
app.delete("/api/appointments/:id", async (req, res) => {
  const { cpf } = req.body || {};
  if (!cpf) {
    return res.status(400).json({ error: "Informe o CPF para cancelar o agendamento." });
  }

  try {
    const [rows] = await pool.query(
      "SELECT * FROM appointments WHERE id = :id",
      { id: req.params.id }
    );
    const appointment = rows[0];

    if (!appointment) {
      return res.status(404).json({ error: "Agendamento não encontrado." });
    }
    if (appointment.cpf !== onlyDigits(cpf)) {
      return res.status(403).json({ error: "CPF não corresponde ao agendamento." });
    }
    if (appointment.status === "cancelado") {
      return res.status(409).json({ error: "Este agendamento já está cancelado." });
    }

    await pool.query(
      `UPDATE appointments
       SET status = 'cancelado', canceled_at = NOW()
       WHERE id = :id`,
      { id: req.params.id }
    );

    res.json({ message: "Agendamento cancelado com sucesso." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao cancelar agendamento." });
  }
});

async function start() {
  await waitForDatabase();
  app.listen(PORT, () => {
    console.log(`Clinica Viva Bem API rodando em http://localhost:${PORT}`);
  });
}

start();
