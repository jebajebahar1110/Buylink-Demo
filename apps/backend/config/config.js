const fs = require('node:fs');
require('dotenv').config();

function buildDatabaseConfig(env = process.env) {
  const config = {
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    dialect: 'mariadb',
    logging: false
  };

  if (env.DB_SSL === 'true') {
    const ssl = {
      rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED !== 'false'
    };
    if (env.DB_SSL_CA_FILE) {
      ssl.ca = fs.readFileSync(env.DB_SSL_CA_FILE, 'utf8');
    }
    config.dialectOptions = { ssl };
  }

  return config;
}

const commonConfig = buildDatabaseConfig();

const exportsObject = {
  development: { ...commonConfig },
  test: { ...commonConfig },
  production: { ...commonConfig }
};
Object.defineProperty(exportsObject, 'buildDatabaseConfig', {
  value: buildDatabaseConfig,
  enumerable: false
});

module.exports = exportsObject;
