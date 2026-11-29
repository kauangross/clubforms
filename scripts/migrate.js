require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
// Mesma conexão da aplicação: respeita DATABASE_URL e DB_SSL do .env.
const pool = require('../backend/src/config/database');

async function main() {
  let client;
  try {
    client = await pool.connect();
  } catch (error) {
    console.error('Não foi possível conectar ao PostgreSQL:', error.message);
    console.error('Confira DATABASE_URL e DB_SSL no .env e se o banco está no ar.');
    process.exitCode = 1;
    await pool.end();
    return;
  }

  try {
    await client.query('BEGIN');
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const directory = path.join(__dirname, '..', 'database', 'migrations');
    const files = (await fs.readdir(directory)).filter((name) => name.endsWith('.sql')).sort();

    for (const filename of files) {
      const alreadyApplied = await client.query(
        'SELECT 1 FROM schema_migrations WHERE filename = $1',
        [filename]
      );
      if (alreadyApplied.rowCount) {
        console.log(`Já aplicada: ${filename}`);
        continue;
      }

      const sql = await fs.readFile(path.join(directory, filename), 'utf8');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
      console.log(`Aplicada: ${filename}`);
    }

    await client.query('COMMIT');
    console.log('Migrações concluídas.');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Falha ao executar migrações:', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
