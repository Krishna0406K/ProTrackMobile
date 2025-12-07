// ============================================================================
// ProTrack Mobile - System Test Script
// ============================================================================
// This script tests all components of the ProTrack Mobile system
// Run: node test-system.js
// ============================================================================

const { Pool } = require('pg');
const bcrypt = require('bcrypt');
require('dotenv').config({ path: './backend/.env' });

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(70));
  log(title, 'cyan');
  console.log('='.repeat(70));
}

async function testDatabase() {
  logSection('🗄️  Testing Database Connection');
  
  const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'protrack_mobile',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD,
  });

  try {
    // Test connection
    const result = await pool.query('SELECT NOW()');
    log('✅ Database connection successful', 'green');
    log(`   Connected at: ${result.rows[0].now}`, 'blue');

    // Check PostGIS extension
    const postgisCheck = await pool.query(
      "SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'postgis') AS has_postgis"
    );
    if (postgisCheck.rows[0].has_postgis) {
      log('✅ PostGIS extension installed', 'green');
    } else {
      log('❌ PostGIS extension NOT installed', 'red');
      log('   Run: CREATE EXTENSION postgis;', 'yellow');
    }

    // Check tables
    const tables = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);
    
    log(`✅ Found ${tables.rows.length} tables:`, 'green');
    tables.rows.forEach(row => {
      log(`   - ${row.table_name}`, 'blue');
    });

    // Check users
    const users = await pool.query('SELECT user_id, full_name, email, role, is_active FROM users');
    log(`✅ Found ${users.rows.length} users:`, 'green');
    users.rows.forEach(user => {
      log(`   - ${user.full_name} (${user.email}) - ${user.role} - ${user.is_active ? 'Active' : 'Inactive'}`, 'blue');
    });

    // Test password hashing
    log('\n🔐 Testing Password Authentication:', 'cyan');
    for (const user of users.rows) {
      const isValid = await bcrypt.compare('admin123', user.password_hash);
      if (isValid) {
        log(`✅ ${user.email} - Password hash valid`, 'green');
      } else {
        log(`❌ ${user.email} - Password hash INVALID`, 'red');
        log(`   Run this SQL to fix:`, 'yellow');
        log(`   UPDATE users SET password_hash = '$2b$10$kYFgis7H5XU/kFw5CZLAm.dRNBykmNpLJcjpLD5G/FkvxlgJsmmYu' WHERE email = '${user.email}';`, 'yellow');
      }
    }

    // Check tasks
    const tasks = await pool.query('SELECT COUNT(*) as count FROM tasks');
    log(`\n📋 Found ${tasks.rows[0].count} tasks in database`, tasks.rows[0].count > 0 ? 'green' : 'yellow');
    if (tasks.rows[0].count === 0) {
      log('   No tasks found. Add sample tasks using the SQL in SETUP_GUIDE.md', 'yellow');
    }

    await pool.end();
    return true;
  } catch (error) {
    log(`❌ Database test failed: ${error.message}`, 'red');
    log(`   Check your .env file in backend/ directory`, 'yellow');
    log(`   Current settings:`, 'yellow');
    log(`   - DB_HOST: ${process.env.DB_HOST || 'localhost'}`, 'yellow');
    log(`   - DB_PORT: ${process.env.DB_PORT || 5432}`, 'yellow');
    log(`   - DB_NAME: ${process.env.DB_NAME || 'protrack_mobile'}`, 'yellow');
    log(`   - DB_USER: ${process.env.DB_USER || 'postgres'}`, 'yellow');
    await pool.end();
    return false;
  }
}

async function testBackendAPI() {
  logSection('🔧 Testing Backend API');
  
  const http = require('http');
  
  return new Promise((resolve) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path: '/health',
      method: 'GET',
      timeout: 3000
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode === 200) {
          log('✅ Backend API is running', 'green');
          log(`   Response: ${data}`, 'blue');
          
          // Test login endpoint
          testLogin().then(resolve);
        } else {
          log(`❌ Backend API returned status ${res.statusCode}`, 'red');
          resolve(false);
        }
      });
    });

    req.on('error', (error) => {
      log('❌ Backend API is NOT running', 'red');
      log(`   Error: ${error.message}`, 'red');
      log('   Start the backend with: cd backend && node api_server.js', 'yellow');
      resolve(false);
    });

    req.on('timeout', () => {
      log('❌ Backend API request timed out', 'red');
      req.destroy();
      resolve(false);
    });

    req.end();
  });
}

async function testLogin() {
  log('\n🔐 Testing Login Endpoint:', 'cyan');
  
  const http = require('http');
  
  const testUsers = [
    { email: 'alice@protrack.com', name: 'Alice (Employee)' },
    { email: 'supervisor@protrack.com', name: 'Supervisor' },
    { email: 'admin@protrack.com', name: 'Admin' }
  ];

  for (const testUser of testUsers) {
    await new Promise((resolve) => {
      const postData = JSON.stringify({
        email: testUser.email,
        password: 'admin123'
      });

      const options = {
        hostname: 'localhost',
        port: 3000,
        path: '/api/auth/login',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        },
        timeout: 3000
      };

      const req = http.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          try {
            const response = JSON.parse(data);
            if (response.success) {
              log(`✅ ${testUser.name} login successful`, 'green');
            } else {
              log(`❌ ${testUser.name} login failed: ${response.error}`, 'red');
            }
          } catch (e) {
            log(`❌ ${testUser.name} login failed: Invalid response`, 'red');
          }
          resolve();
        });
      });

      req.on('error', (error) => {
        log(`❌ ${testUser.name} login failed: ${error.message}`, 'red');
        resolve();
      });

      req.on('timeout', () => {
        log(`❌ ${testUser.name} login timed out`, 'red');
        req.destroy();
        resolve();
      });

      req.write(postData);
      req.end();
    });
  }
}

async function checkFiles() {
  logSection('📁 Checking Project Files');
  
  const fs = require('fs');
  const path = require('path');
  
  const requiredFiles = [
    { path: 'backend/api_server.js', name: 'Backend API Server' },
    { path: 'backend/package.json', name: 'Backend Package Config' },
    { path: 'backend/.env', name: 'Backend Environment Config' },
    { path: 'database/schema.sql', name: 'Database Schema' },
    { path: 'protrack-admin/src/App.js', name: 'Admin Dashboard App' },
    { path: 'protrack-admin/package.json', name: 'Admin Package Config' },
    { path: 'employee_app/ProTrackMobile/App.js', name: 'Mobile App' },
    { path: 'employee_app/ProTrackMobile/package.json', name: 'Mobile Package Config' }
  ];

  let allFilesExist = true;
  
  for (const file of requiredFiles) {
    if (fs.existsSync(file.path)) {
      log(`✅ ${file.name}`, 'green');
      
      // Check API URLs in config files
      if (file.path.includes('App.js')) {
        const content = fs.readFileSync(file.path, 'utf8');
        const apiUrlMatch = content.match(/API_BASE_URL\s*=\s*['"]([^'"]+)['"]/);
        if (apiUrlMatch) {
          log(`   API URL: ${apiUrlMatch[1]}`, 'blue');
        }
      }
    } else {
      log(`❌ ${file.name} - NOT FOUND`, 'red');
      allFilesExist = false;
    }
  }
  
  return allFilesExist;
}

async function checkDependencies() {
  logSection('📦 Checking Dependencies');
  
  const fs = require('fs');
  const { execSync } = require('child_process');
  
  const projects = [
    { path: 'backend', name: 'Backend' },
    { path: 'protrack-admin', name: 'Admin Dashboard' },
    { path: 'employee_app/ProTrackMobile', name: 'Mobile App' }
  ];

  for (const project of projects) {
    const nodeModulesPath = `${project.path}/node_modules`;
    if (fs.existsSync(nodeModulesPath)) {
      log(`✅ ${project.name} - Dependencies installed`, 'green');
    } else {
      log(`❌ ${project.name} - Dependencies NOT installed`, 'red');
      log(`   Run: cd ${project.path} && npm install`, 'yellow');
    }
  }
}

async function main() {
  console.clear();
  log('╔════════════════════════════════════════════════════════════════════╗', 'cyan');
  log('║         ProTrack Mobile - System Test & Verification              ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════════════╝', 'cyan');
  
  const filesOk = await checkFiles();
  await checkDependencies();
  const dbOk = await testDatabase();
  const apiOk = await testBackendAPI();
  
  logSection('📊 Test Summary');
  
  log(`Files Check:        ${filesOk ? '✅ PASS' : '❌ FAIL'}`, filesOk ? 'green' : 'red');
  log(`Database Check:     ${dbOk ? '✅ PASS' : '❌ FAIL'}`, dbOk ? 'green' : 'red');
  log(`Backend API Check:  ${apiOk ? '✅ PASS' : '❌ FAIL'}`, apiOk ? 'green' : 'red');
  
  console.log('\n' + '='.repeat(70));
  
  if (filesOk && dbOk && apiOk) {
    log('\n🎉 All tests passed! Your system is ready to use.', 'green');
    log('\nNext steps:', 'cyan');
    log('1. Start admin dashboard: cd protrack-admin && npm start', 'blue');
    log('2. Start mobile app: cd employee_app/ProTrackMobile && expo start', 'blue');
  } else {
    log('\n⚠️  Some tests failed. Please fix the issues above.', 'yellow');
    log('\nRefer to SETUP_GUIDE.md for detailed setup instructions.', 'blue');
  }
  
  console.log('\n');
}

main().catch(error => {
  log(`\n❌ Test script error: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
