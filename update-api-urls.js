#!/usr/bin/env node
// ============================================================================
// ProTrack Mobile - API URL Update Script
// ============================================================================
// This script automatically updates API URLs in both apps
// Usage: node update-api-urls.js <ngrok-url>
// Example: node update-api-urls.js https://abc123.ngrok-free.app
// ============================================================================

const fs = require('fs');
const path = require('path');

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

function updateFile(filePath, searchPattern, newUrl) {
  try {
    if (!fs.existsSync(filePath)) {
      log(`❌ File not found: ${filePath}`, 'red');
      return false;
    }

    let content = fs.readFileSync(filePath, 'utf8');
    const originalContent = content;

    // Replace the API_BASE_URL
    const regex = new RegExp(`(const\\s+API_BASE_URL\\s*=\\s*['"])([^'"]+)(['"])`, 'g');
    content = content.replace(regex, `$1${newUrl}/api$3`);

    if (content === originalContent) {
      log(`⚠️  No changes made to: ${filePath}`, 'yellow');
      log(`   Pattern not found or URL already correct`, 'yellow');
      return false;
    }

    fs.writeFileSync(filePath, content, 'utf8');
    log(`✅ Updated: ${filePath}`, 'green');
    log(`   New URL: ${newUrl}/api`, 'blue');
    return true;
  } catch (error) {
    log(`❌ Error updating ${filePath}: ${error.message}`, 'red');
    return false;
  }
}

async function getNgrokUrl() {
  try {
    const http = require('http');
    
    return new Promise((resolve, reject) => {
      const req = http.get('http://localhost:4040/api/tunnels', (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const tunnels = JSON.parse(data);
            if (tunnels.tunnels && tunnels.tunnels.length > 0) {
              const httpsTunnel = tunnels.tunnels.find(t => t.public_url.startsWith('https://'));
              if (httpsTunnel) {
                resolve(httpsTunnel.public_url);
              } else {
                reject(new Error('No HTTPS tunnel found'));
              }
            } else {
              reject(new Error('No tunnels found'));
            }
          } catch (e) {
            reject(e);
          }
        });
      });

      req.on('error', reject);
      req.setTimeout(3000, () => {
        req.destroy();
        reject(new Error('Timeout'));
      });
    });
  } catch (error) {
    return null;
  }
}

async function main() {
  console.clear();
  log('╔════════════════════════════════════════════════════════════════════╗', 'cyan');
  log('║         ProTrack Mobile - API URL Update Tool                     ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════════════╝', 'cyan');
  console.log();

  let ngrokUrl = process.argv[2];

  // If no URL provided, try to get it from ngrok API
  if (!ngrokUrl) {
    log('No URL provided. Attempting to retrieve from ngrok...', 'yellow');
    try {
      ngrokUrl = await getNgrokUrl();
      if (ngrokUrl) {
        log(`✅ Found ngrok URL: ${ngrokUrl}`, 'green');
      }
    } catch (error) {
      log(`❌ Could not retrieve ngrok URL: ${error.message}`, 'red');
      log('', 'reset');
      log('Usage: node update-api-urls.js <ngrok-url>', 'yellow');
      log('Example: node update-api-urls.js https://abc123.ngrok-free.app', 'yellow');
      log('', 'reset');
      log('Or start ngrok first: ngrok http 3000', 'yellow');
      process.exit(1);
    }
  }

  // Validate URL
  if (!ngrokUrl.startsWith('http://') && !ngrokUrl.startsWith('https://')) {
    log('❌ Invalid URL. Must start with http:// or https://', 'red');
    process.exit(1);
  }

  // Remove trailing slash if present
  ngrokUrl = ngrokUrl.replace(/\/$/, '');

  // Warn if using HTTP instead of HTTPS
  if (ngrokUrl.startsWith('http://') && !ngrokUrl.includes('localhost')) {
    log('⚠️  WARNING: Using HTTP instead of HTTPS', 'yellow');
    log('   For production, use HTTPS URL from ngrok', 'yellow');
    console.log();
  }

  log(`Updating API URLs to: ${ngrokUrl}/api`, 'cyan');
  console.log();

  const files = [
    {
      path: 'employee_app/ProTrackMobile/App.js',
      name: 'Mobile App'
    },
    {
      path: 'protrack-admin/src/App.js',
      name: 'Admin Dashboard'
    }
  ];

  let successCount = 0;
  for (const file of files) {
    if (updateFile(file.path, 'API_BASE_URL', ngrokUrl)) {
      successCount++;
    }
  }

  console.log();
  log('═'.repeat(70), 'cyan');
  
  if (successCount === files.length) {
    log('✅ All files updated successfully!', 'green');
    console.log();
    log('Next steps:', 'cyan');
    log('1. Restart admin dashboard: cd protrack-admin && npm start', 'blue');
    log('2. Restart mobile app: cd employee_app/ProTrackMobile && expo start --clear', 'blue');
    console.log();
    log('Test your connection:', 'cyan');
    log(`curl ${ngrokUrl}/health`, 'blue');
  } else if (successCount > 0) {
    log(`⚠️  Partially updated (${successCount}/${files.length} files)`, 'yellow');
  } else {
    log('❌ No files were updated', 'red');
  }

  console.log();
}

main().catch(error => {
  log(`\n❌ Error: ${error.message}`, 'red');
  process.exit(1);
});
