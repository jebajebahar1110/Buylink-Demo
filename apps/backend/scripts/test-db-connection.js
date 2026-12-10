if (process.env.NODE_TEST_CONTEXT || process.env.BUYLINK_ALLOW_LIVE_DB_TEST !== '1') {
  console.error('Live database test requires direct invocation and BUYLINK_ALLOW_LIVE_DB_TEST=1.');
  process.exit(1);
}

require('dotenv').config();

const { Sequelize } = require('sequelize');

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    dialect: process.env.DB_DIALECT,
    logging: false
  }
);

async function testConnection() {
  try {
    await sequelize.authenticate();
    console.log('Database connection successful!');

    const [results] = await sequelize.query(
      'SELECT VERSION() AS version, DATABASE() AS database_name'
    );

    console.log('Database:', results[0].database_name);
    console.log('Version:', results[0].version);
  } catch (error) {
    console.error('Database connection failed:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

testConnection();
