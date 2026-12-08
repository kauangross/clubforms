require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
const pool = require('../backend/src/config/database');

const CATALOG_SEEDS = ['001_body_regions.sql'];
const DEMO_SEEDS = ['002_demo_athletes.sql'];

async function applySeeds(filenames) {
  try {
    for (const filename of filenames) {
      const sql = await fs.readFile(
        path.join(__dirname, '..', 'database', 'seeds', filename),
        'utf8'
      );
      await pool.query(sql);
      console.log(`Seed aplicado: ${filename}`);
    }
  } catch (error) {
    console.error('Falha ao aplicar seeds:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  applySeeds(CATALOG_SEEDS);
}

module.exports = { applySeeds, CATALOG_SEEDS, DEMO_SEEDS };
