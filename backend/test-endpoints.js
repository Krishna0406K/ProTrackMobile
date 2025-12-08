// ============================================================================
// Backend Endpoints Test Script
// ============================================================================
// This script tests all critical endpoints to diagnose issues
// Run: node test-endpoints.js
// ============================================================================

const http = require('http');

const API_BASE_URL = 'http://localhost:3000';

// Test endpoints
const endpoints = [
  { method: 'GET', path: '/health', requiresAuth: false },
  { method: 'GET', path: '/api/test', requiresAuth: false },
  { method: 'POST', path: '/api/auth/login', requiresAuth: false, body: { email: 'alice@protrack.com', password: 'admin123' } }
];

console.log('============================================================================');
console.log('BACKEND ENDPOINTS TEST');
console.log('============================================================================\n');
console.log('Testing backend at:', API_BASE_URL);
console.log('');

// Test function
async function testEndpoint(endpoint) {
  return new Promise((resolve) => {
    const url = new URL(endpoint.path, API_BASE_URL);
    
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: endpoint.method,
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        const contentType = res.headers['content-type'] || '';
        const isJson = contentType.includes('application/json');
        
        console.log(`\n📍 ${endpoint.method} ${endpoint.path}`);
        console.log('─'.repeat(60));
        console.log('Status:', res.statusCode);
        console.log('Content-Type:', contentType);
        
        if (isJson) {
          try {
            const jsonData = JSON.parse(data);
            console.log('Response:', JSON.stringify(jsonData, null, 2));
            console.log('✅ Valid JSON response');
          } catch (e) {
            console.log('❌ Invalid JSON:', data.substring(0, 200));
          }
        } else {
          console.log('⚠️  Not JSON response');
          console.log('Response preview:', data.substring(0, 200));
        }
        
        resolve({ success: res.statusCode === 200 && isJson });
      });
    });

    req.on('error', (error) => {
      console.log(`\n📍 ${endpoint.method} ${endpoint.path}`);
      console.log('─'.repeat(60));
      console.log('❌ Connection failed:', error.message);
      console.log('');
      console.log('Possible causes:');
      console.log('1. Backend server is not running');
      console.log('2. Wrong port (check if server is on port 3000)');
      console.log('3. Firewall blocking connection');
      console.log('');
      console.log('To start backend: cd backend && node api_server.js');
      resolve({ success: false });
    });

    // Send request body if provided
    if (endpoint.body) {
      req.write(JSON.stringify(endpoint.body));
    }

    req.end();
  });
}

// Run tests
async function runTests() {
  let successCount = 0;
  let failCount = 0;

  for (const endpoint of endpoints) {
    const result = await testEndpoint(endpoint);
    if (result.success) {
      successCount++;
    } else {
      failCount++;
    }
    
    // Wait a bit between requests
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('TEST SUMMARY');
  console.log('='.repeat(60));
  console.log(`✅ Successful: ${successCount}/${endpoints.length}`);
  console.log(`❌ Failed: ${failCount}/${endpoints.length}`);
  console.log('');

  if (successCount === endpoints.length) {
    console.log('🎉 All endpoints working correctly!');
    console.log('✅ Backend is ready for mobile app connection.');
    console.log('');
    console.log('Next steps:');
    console.log('1. Find your computer\'s IP address:');
    console.log('   - Windows: ipconfig');
    console.log('   - Mac/Linux: ifconfig');
    console.log('2. Update API_BASE_URL in mobile app:');
    console.log('   - File: employee_app/ProTrackMobile/App.js');
    console.log('   - Change: http://192.168.1.170:3000/api');
    console.log('   - To: http://YOUR_IP:3000/api');
    console.log('3. Restart mobile app');
  } else if (successCount > 0) {
    console.log('⚠️  Some endpoints failed. Check errors above.');
  } else {
    console.log('❌ Backend is not responding!');
    console.log('');
    console.log('To fix:');
    console.log('1. Start backend server:');
    console.log('   cd backend');
    console.log('   node api_server.js');
    console.log('2. Check if PostgreSQL is running');
    console.log('3. Verify .env configuration');
  }
  console.log('');
}

// Run tests
runTests().catch(error => {
  console.error('\n❌ Fatal error:', error.message);
  process.exit(1);
});
