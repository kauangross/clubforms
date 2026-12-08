const { applySeeds, CATALOG_SEEDS, DEMO_SEEDS } = require('./seed');

applySeeds([...CATALOG_SEEDS, ...DEMO_SEEDS]);
