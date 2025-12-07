#!/usr/bin/env node
// ============================================================================
// ProTrack Mobile - ngrok Connection Test
// ============================================================================
// This script tests the ngrok connection and all endpoints
// Usage: node test-ngrok-connection.js [ngrok-url]
// ============================================================================

const http = require('http');
const https = require('https');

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

function makeRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    
    const requestOptions = {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
        ...options.headers
      },
      timeout: 10000
    };

    const req = protocol.request(url, requestOptions, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data
        });
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    if (options.body) {
      req.write(JSON.stringify(options.body));
    }

    req.end();
  });
}

async function getNgrokUrl() {
  try {
    const response = await makeRequest('http://localhost:4040/api/tunnels');
    const tunnels = JSON.parse(response.body);
    
    if (tunnels.tunnels && tunnels.tunnels.length > 0) {
      const httpsTunnel = tunnels.tunnels.find(t => t.public_url.startsWith('https://'));
      return httpsTunnel ? httpsTunnel.public_url : null;
    }
    return null;
  } catch (error) {
    return null;
  }
}

async function testHealthEndpoint(baseUrl) {
  log('\n[1/5] Testing Health Endpoint...', 'cyan');
  
  try {
    const response = await makeRequest(`${baseUrl}/health`);
    
    if (response.statusCode === 200) {
      const data = JSON.parse(response.body);
      log('✅ Health check passed', 'green');
      log(`   Status: ${data.status}`, 'blue');
      log(`   Service: ${data.service}`, 'blue');
      log(`   Timestamp: ${data.timestamp}`, 'blue');
      return true;
    } else {
      log(`❌ Health check failed with status ${response.statusCode}`, 'red');
      return false;
    }
  } catch (error) {
    log(`❌ Health check failed: ${error.message}`, 'red');
    return false;
  }
}

async function testTestEndpoint(baseUrl) {
  log('\n[2/5] Testing API Test Endpoint...', 'cyan');
  
  try {
    const response = await makeRequest(`${baseUrl}/api/test`);
    
    if (response.statusCode === 200) {
      const data = JSON.parse(response.body);
      log('✅ Test endpoint passed', 'green');
      log(`   Message: ${data.message}`, 'blue');
      return true;
    } else {
      log(`❌ Test endpoint failed with status ${response.statusCode}`, 'red');
      return false;
    }
  } catch (error) {
    log(`❌ Test endpoint failed: ${error.message}`, 'red');
    return false;
  }
}

async function testLoginEndpoint(baseUrl) {
  log('\n[3/5] Testing Login Endpoint...', 'cyan');
  
  const testUsers = [
    { email: 'alice@protrack.com', name: 'Alice (Employee)' },
    { email: 'supervisor@protrack.com', name: 'Supervisor' },
    { email: 'admin@protrack.com', name: 'Admin' }
  ];

  let allPassed = true;

  for (const user of testUsers) {
    try {
      const response = await makeRequest(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        body: {
          email: user.email,
          password: 'admin123'
        }
      });

      if (response.statusCode === 200) {
        const data = JSON.parse(response.body);
        if (data.success) {
          log(`✅ ${user.name} login successful`, 'green');
        } else {
          log(`❌ ${user.name} login failed: ${data.error}`, 'red');
          allPassed = false;
        }
      } else {
        log(`❌ ${user.name} login failed with status ${response.statusCode}`, 'red');
        allPassed = false;
      }
    } catch (error) {
      log(`❌ ${user.name} login failed: ${error.message}`, 'red');
      allPassed = false;
    }
  }

  return allPassed;
}

async function testCORS(baseUrl) {
  log('\n[4/5] Testing CORS Configuration...', 'cyan');
  
  try {
    const response = await makeRequest(`${baseUrl}/health`, {
      headers: {
        'Origin': 'http://localhost:3001'
      }
    });

    const corsHeader = response.headers['access-control-allow-origin'];
    if (corsHeader) {
      log('✅ CORS is configured', 'green');
      log(`   Access-Control-Allow-Origin: ${corsHeader}`, 'blue');
      return true;
    } else {
      log('⚠️  CORS header not found', 'yellow');
      return false;
    }
  } catch (error) {
    log(`❌ CORS test failed: ${error.message}`, 'red');
    return false;
  }
}

async function testResponseTime(baseUrl) {
  log('\n[5/5] Testing Response Time...', 'cyan');
  
  const tests = [];
  const iterations = 5;

  for (let i = 0; i < iterations; i++) {
    const start = Date.now();
    try {
      await makeRequest(`${baseUrl}/health`);
      const duration = Date.now() - start;
      tests.push(duration);
    } catch (error) {
      log(`❌ Request ${i + 1} failed: ${error.message}`, 'red');
    }
  }

  if (tests.length > 0) {
    const avg = tests.reduce((a, b) => a + b, 0) / tests.length;
    const min = Math.min(...tests);
    const max = Math.max(...tests);

    log(`✅ Response time test completed`, 'green');
    log(`   Average: ${avg.toFixed(0)}ms`, 'blue');
    log(`   Min: ${min}ms`, 'blue');
    log(`   Max: ${max}ms`, 'blue');

    if (avg < 500) {
      log(`   Performance: Excellent`, 'green');
    } else if (avg < 1000) {
      log(`   Performance: Good`, 'blue');
    } else if (avg < 2000) {
      log(`   Performance: Fair`, 'yellow');
    } else {
      log(`   Performance: Slow`, 'red');
    }

    return true;
  }

  return false;
}

async function checkLocalBackend() {
  log('\n🔍 Checking local backend...', 'cyan');
  
  try {
    const response = await makeRequest('http://localhost:3000/health');
    if (response.statusCode === 200) {
      log('✅ Local backend is running', 'green');
      return true;
    }
  } catch (error) {
    log('❌ Local backend is NOT running', 'red');
    log('   Start it with: cd backend && node api_server.js', 'yellow');
    return false;
  }
}

async function checkNgrokTunnel() {
  log('\n🔍 Checking ngrok tunnel...', 'cyan');
  
  try {
    const url = await getNgrokUrl();
    if (url) {
      log('✅ ngrok tunnel is active', 'green');
      log(`   URL: ${url}`, 'blue');
      return url;
    } else {
      log('❌ ngrok tunnel is NOT active', 'red');
      log('   Start it with: ngrok http 3000', 'yellow');
      return null;
    }
  } catch (error) {
    log('❌ Could not connect to ngrok', 'red');
    log('   Make sure ngrok is running', 'yellow');
    return null;
  }
}

async function main() {
  console.clear();
  log('╔════════════════════════════════════════════════════════════════════╗', 'cyan');
  log('║         ProTrack Mobile - ngrok Connection Test                   ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════════════╝', 'cyan');

  // Check local backend first
  const backendRunning = await checkLocalBackend();
  if (!backendRunning) {
    log('\n❌ Cannot proceed without backend running', 'red');
    process.exit(1);
  }

  // Get ngrok URL
  let ngrokUrl = process.argv[2];
  
  if (!ngrokUrl) {
    ngrokUrl = await checkNgrokTunnel();
    if (!ngrokUrl) {
      log('\n❌ Cannot proceed without ngrok tunnel', 'red');
      log('\nUsage: node test-ngrok-connection.js [ngrok-url]', 'yellow');
      log('Example: node test-ngrok-connection.js https://abc123.ngrok-free.app', 'yellow');
      process.exit(1);
    }
  }

  // Remove trailing slash
  ngrokUrl = ngrokUrl.replace(/\/$/, '');

  log(`\n🌐 Testing ngrok URL: ${ngrokUrl}`, 'cyan');
  log('═'.repeat(70), 'cyan');

  // Run all tests
  const results = {
    health: await testHealthEndpoint(ngrokUrl),
    test: await testTestEndpoint(ngrokUrl),
    login: await testLoginEndpoint(ngrokUrl),
    cors: await testCORS(ngrokUrl),
    performance: await testResponseTime(ngrokUrl)
  };

  // Summary
  log('\n═'.repeat(70), 'cyan');
  log('📊 Test Summary', 'cyan');
  log('═'.repeat(70), 'cyan');

  const tests = [
    { name: 'Health Endpoint', result: results.health },
    { name: 'Test Endpoint', result: results.test },
    { name: 'Login Endpoint', result: results.login },
    { name: 'CORS Configuration', result: results.cors },
    { name: 'Performance', result: results.performance }
  ];

  tests.forEach(test => {
    const status = test.result ? '✅ PASS' : '❌ FAIL';
    const color = test.result ? 'green' : 'red';
    log(`${test.name.padEnd(25)} ${status}`, color);
  });

  const passedCount = Object.values(results).filter(r => r).length;
  const totalCount = Object.keys(results).length;

  log('\n═'.repeat(70), 'cyan');
  log(`Results: ${passedCount}/${totalCount} tests passed`, passedCount === totalCount ? 'green' : 'yellow');
  log('═'.repeat(70), 'cyan');

  if (passedCount === totalCount) {
    log('\n🎉 All tests passed! Your ngrok connection is working perfectly.', 'green');
    log('\nYour API is accessible at:', 'cyan');
    log(`${ngrokUrl}/api`, 'blue');
    log('\nNext steps:', 'cyan');
    log('1. Update mobile app API URL:', 'blue');
    log(`   node update-api-urls.js ${ngrokUrl}`, 'blue');
    log('2. Or manually update:', 'blue');
    log(`   employee_app/ProTrackMobile/App.js`, 'blue');
    log(`   protrack-admin/src/App.js`, 'blue');
  } else {
    log('\n⚠️  Some tests failed. Please check the errors above.', 'yellow');
    log('\nCommon issues:', 'cyan');
    log('• Backend not running: cd backend && node api_server.js', 'blue');
    log('• Database not connected: Check .env file', 'blue');
    log('• ngrok tunnel expired: Restart ngrok', 'blue');
    log('• Wrong password hashes: Run database update script', 'blue');
  }

  console.log();
}

main().catch(error => {
  log(`\n❌ Test error: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
