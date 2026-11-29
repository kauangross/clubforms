// Ambiente de demonstração: catálogo obrigatório + atletas fictícios.
// Em uma base com atletas reais, use apenas `npm run db:seed`.
const { applySeeds, CATALOG_SEEDS, DEMO_SEEDS } = require('./seed');

applySeeds([...CATALOG_SEEDS, ...DEMO_SEEDS]);
