// Script to add admin user with email: admin123@gmail.com and password: 12345
const bcrypt = require('bcrypt');
const { Pool } = require('pg');
require('dotenv').config({ path: './backend/.env' });

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'protrack_mobile',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '12345',
});

async function addAdminUser() {
  try {
    console.log('Generating password hash for "12345"...');
    const passwordHash = await bcrypt.hash('12345', 10);
    console.log('Hash generated:', passwordHash);

    console.log('\nChecking if user already exists...');
    const checkResult = await pool.query(
      'SELECT user_id FROM users WHERE email = $1',
      ['admin123@gmail.com']
    );

    if (checkResult.rows.length > 0) {
      console.log('User already exists! Updating password...');
      await pool.query(
        'UPDATE users SET password_hash = $1, role = $2 WHERE email = $3',
        [passwordHash, 'admin', 'admin123@gmail.com']
      );
      console.log('✅ Password updated successfully!');
    } else {
      console.log('Creating new admin user...');
      await pool.query(
        'INSERT INTO users (full_name, email, password_hash, role, is_active) VALUES ($1, $2, $3, $4, $5)',
        ['Admin User', 'admin123@gmail.com', passwordHash, 'admin', true]
      );
      console.log('✅ Admin user created successfully!');
    }

    console.log('\n========================================');
    console.log('Admin Login Credentials:');
    console.log('========================================');
    console.log('Email: admin123@gmail.com');
    console.log('Password: 12345');
    console.log('Role: admin');
    console.log('========================================\n');

    await pool.end();
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

addAdminUser();
