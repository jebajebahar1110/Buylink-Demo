const db = require('./models');

(async () => {
  try {
    await db.NextCycleDemands.count();
    const response = await fetch('http://127.0.0.1:5000/api/v1/health');
    if (!response.ok) process.exitCode = 1;
  } finally {
    await db.sequelize.close();
  }
})().catch(() => { process.exitCode = 1; });
