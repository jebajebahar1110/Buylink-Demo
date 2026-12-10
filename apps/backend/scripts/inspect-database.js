require('dotenv').config();

const { Sequelize } = require('sequelize');
const fs = require('fs');
const path = require('path');

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    dialect: 'mariadb',
    logging: false
  }
);

async function inspectDatabase() {
  try {
    await sequelize.authenticate();

    const [tables] = await sequelize.query(`
      SELECT TABLE_NAME, ENGINE, TABLE_COLLATION
      FROM INFORMATION_SCHEMA.TABLES
      WHERE TABLE_SCHEMA = ?
      AND TABLE_TYPE = 'BASE TABLE'
      ORDER BY TABLE_NAME
    `, { replacements: [process.env.DB_NAME] });

    const [columns] = await sequelize.query(`
      SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE,
             IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY, EXTRA
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = ?
      ORDER BY TABLE_NAME, ORDINAL_POSITION
    `, { replacements: [process.env.DB_NAME] });

    const [indexes] = await sequelize.query(`
      SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE,
             COLUMN_NAME, SEQ_IN_INDEX
      FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = ?
      ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX
    `, { replacements: [process.env.DB_NAME] });

    const [foreignKeys] = await sequelize.query(`
      SELECT TABLE_NAME, COLUMN_NAME, CONSTRAINT_NAME,
             REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
      FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = ?
      AND REFERENCED_TABLE_NAME IS NOT NULL
      ORDER BY TABLE_NAME, CONSTRAINT_NAME
    `, { replacements: [process.env.DB_NAME] });

    const report = {
      database: process.env.DB_NAME,
      generatedAt: new Date().toISOString(),
      tableCount: tables.length,
      columnCount: columns.length,
      tables,
      columns,
      indexes,
      foreignKeys
    };

    const outputDir = path.join(__dirname, '..', 'reports');
    fs.mkdirSync(outputDir, { recursive: true });

    const outputPath = path.join(outputDir, 'current-db-schema.json');

    fs.writeFileSync(outputPath, JSON.stringify(report, null, 2));

    console.log('Database inspection completed!');
    console.log('Tables:', tables.length);
    console.log('Columns:', columns.length);
    console.log('Indexes:', indexes.length);
    console.log('Foreign keys:', foreignKeys.length);
    console.log('Report:', outputPath);

  } catch (error) {
    console.error('Inspection failed:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

inspectDatabase();
