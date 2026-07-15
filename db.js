const mysql = require("mysql2/promise");

const {
  DB_HOST = "localhost",
  DB_PORT = 3306,
  DB_USER = "clinica_user",
  DB_PASSWORD = "clinica_pass",
  DB_NAME = "clinica_viva_bem",
} = process.env;

const pool = mysql.createPool({
  host: DB_HOST,
  port: Number(DB_PORT),
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  namedPlaceholders: true,
  dateStrings: true, // retorna DATE como string "YYYY-MM-DD" em vez de objeto Date
  charset: "utf8mb4",
});

/**
 * Aguarda o banco de dados ficar disponível, tentando reconectar algumas vezes.
 * Útil no ambiente Docker, onde o container da aplicação pode subir antes do
 * MySQL estar totalmente pronto para aceitar conexões.
 */
async function waitForDatabase(retries = 15, delayMs = 2000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const connection = await pool.getConnection();
      await connection.ping();
      connection.release();
      console.log("Conectado ao banco de dados MySQL.");
      return;
    } catch (err) {
      console.log(
        `Aguardando banco de dados (tentativa ${attempt}/${retries})...`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw new Error("Não foi possível conectar ao banco de dados MySQL.");
}

module.exports = { pool, waitForDatabase };
