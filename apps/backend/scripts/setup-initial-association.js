'use strict';

require('dotenv').config();

const readline = require('readline');
const bcrypt = require('bcryptjs');
const db = require('../models');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function ask(question) {
  return new Promise(resolve => {
    rl.question(question, answer => resolve(answer.trim()));
  });
}

async function main() {
  let transaction;

  try {
    console.log('\n======================================');
    console.log(' BuyLink Initial Database Setup');
    console.log('======================================\n');

    const associationCode = await ask('Association code: ');
    const associationName = await ask('Association name: ');
    const registrationNumber = await ask('Registration number (optional): ');
    const associationEmail = await ask('Association email (optional): ');
    const associationPhone = await ask('Association phone (optional): ');
    const associationAddress = await ask('Association address (optional): ');

    const fullName = await ask('\nAdministrator full name: ');
    const adminEmail = (await ask('Administrator email: ')).toLowerCase();

    const password = await ask('Administrator password (minimum 12 characters): ');
    const confirmPassword = await ask('Confirm password: ');

    if (!associationCode || !associationName || !fullName || !adminEmail) {
      throw new Error('Required fields cannot be empty.');
    }

    if (password.length < 12 || password !== confirmPassword) {
      throw new Error('Password must be at least 12 characters and both entries must match.');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const roleDefinitions = [
      ['ASSOCIATION_ADMIN', 'Association Administrator'],
      ['PURCHASING_OFFICER', 'Purchasing Officer'],
      ['FINANCE_OFFICER', 'Finance Officer'],
      ['ASSOCIATION_COMMITTEE', 'Association Committee'],
      ['SHOP_OWNER', 'Shop Owner']
    ];

    transaction = await db.sequelize.transaction();

    // Create or reuse the initial association.
    const [association, associationCreated] =
      await db.Associations.findOrCreate({
        where: { association_code: associationCode },
        defaults: {
          association_name: associationName,
          registration_number: registrationNumber || null,
          email: associationEmail || null,
          phone: associationPhone || null,
          address: associationAddress || null,
          status: 'ACTIVE'
        },
        transaction
      });

    if (
      !associationCreated &&
      association.association_name !== associationName
    ) {
      throw new Error(
        'Association code already exists with a different name. Setup stopped.'
      );
    }

    // Create or reuse the five system roles.
    const roles = {};

    for (const [code, name] of roleDefinitions) {
      const [role] = await db.Roles.findOrCreate({
        where: { role_code: code },
        defaults: {
          role_name: name,
          description: name,
          is_system_role: true,
          status: 'ACTIVE'
        },
        transaction
      });

      if (role.status !== 'ACTIVE') {
        throw new Error(`Role ${code} is not active. Setup stopped.`);
      }

      roles[code] = role;
    }

    // Do not overwrite an existing account or its password.
    const existingUser = await db.Users.findOne({
      where: { email: adminEmail },
      transaction
    });

    let admin;

    if (existingUser) {
      if (String(existingUser.association_id) !== String(association.id)) {
        throw new Error(
          'Administrator email already belongs to another association.'
        );
      }

      admin = existingUser;
      console.log('\nExisting administrator account found; password unchanged.');
    } else {
      admin = await db.Users.create({
        association_id: association.id,
        full_name: fullName,
        email: adminEmail,
        password_hash: passwordHash,
        status: 'ACTIVE'
      }, { transaction });
    }

    // Assign Association Administrator role.
    await db.UserRoles.findOrCreate({
      where: {
        user_id: admin.id,
        role_id: roles.ASSOCIATION_ADMIN.id
      },
      defaults: {
        user_id: admin.id,
        role_id: roles.ASSOCIATION_ADMIN.id,
        assigned_by: null,
        assigned_at: new Date()
      },
      transaction
    });

    await transaction.commit();
    transaction = null;

    console.log('\n======================================');
    console.log(' INITIAL SETUP COMPLETED');
    console.log('======================================');
    console.log('Association ID:', association.id);
    console.log('Association:', association.association_name);
    console.log('Administrator ID:', admin.id);
    console.log('Administrator email:', admin.email);
    console.log('System roles:', roleDefinitions.length);
    console.log('Administrator role: ASSOCIATION_ADMIN');
    console.log('\nPassword stored as a bcrypt hash.');
    console.log('No database schema changes were made.');
    console.log('======================================\n');

  } catch (error) {
    if (transaction) {
      await transaction.rollback();
    }

    console.error('\nINITIAL SETUP FAILED:', error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await db.sequelize.close();
  }
}

main();
