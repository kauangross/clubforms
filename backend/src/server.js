require('dotenv').config();
const app = require('./app');
const { checkDatabaseReady } = require('./services/startup-check');

const port = Number(process.env.PORT || 3000);

async function start() {
  let readiness;
  try {
    readiness = await checkDatabaseReady();
  } catch (error) {
    console.error('Não foi possível conectar ao PostgreSQL:', error.message);
    process.exit(1);
  }

  if (!readiness.ok) {
    console.error(readiness.message);
    process.exit(1);
  }

  app.listen(port, () => {
    console.log(`ClubForms disponível em http://localhost:${port}`);
  });
}

start();
