// ============================================================================
// ProTrack Mobile - Express API Server with PostGIS Integration
// ============================================================================
// This server handles all API endpoints for the ProTrack Mobile platform,
// including geo-verified attendance, task management, and compliance checks.
//
// Dependencies:
// npm install express pg cors body-parser bcrypt jsonwebtoken dotenv
//
// Environment Variables (.env file):
// DB_HOST=localhost
// DB_PORT=5432
// DB_NAME=protrack_mobile
// DB_USER=postgres
// DB_PASSWORD=your_password
// JWT_SECRET=your_jwt_secret_key
// PORT=3000
//
// Start Server: node api_server.js
// ============================================================================

const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
require('dotenv').config();

// ============================================================================
// SERVER CONFIGURATION
// ============================================================================
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware setup
// CORS configuration - allow all origins for development (restrict in production)
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning'],
  credentials: false
}));

// Handle ngrok browser warning bypass
app.use((req, res, next) => {
  // Bypass ngrok browser warning for API requests
  if (req.headers['ngrok-skip-browser-warning']) {
    res.setHeader('ngrok-skip-browser-warning', 'true');
  }
  next();
});

app.use(bodyParser.json({ limit: '10mb' })); // Support large photo uploads
app.use(bodyParser.urlencoded({ extended: true }));

// Request logging middleware for debugging
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  if (req.body && Object.keys(req.body).length > 0 && req.path !== '/api/location/ping') {
    console.log('Request body:', JSON.stringify(req.body, null, 2));
  }
  next();
});

// ============================================================================
// DATABASE CONNECTION POOL
// ============================================================================
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'protrack_mobile',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  max: 20, // Maximum number of connections in pool
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Test database connection on startup
pool.query('SELECT NOW()', (err, res) => {
  if (err) {
    console.error('❌ Database connection failed:', err.message);
    process.exit(1);
  }
  console.log('✅ Database connected successfully at', res.rows[0].now);
});

// ============================================================================
// JWT AUTHENTICATION MIDDLEWARE
// ============================================================================
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, process.env.JWT_SECRET || 'dev_secret_key', (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user; // Attach user data to request
    next();
  });
};

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Creates a PostGIS POINT geography from latitude and longitude
 * @param {number} lat - Latitude
 * @param {number} lng - Longitude
 * @returns {string} PostGIS geography constructor
 */
const createGeoPoint = (lat, lng) => {
  return `ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography`;
};

/**
 * Calculates distance between two geography points using PostGIS ST_Distance
 * Returns distance in meters
 */
const calculateDistance = async (point1Lat, point1Lng, point2Lat, point2Lng) => {
  const query = `
    SELECT ST_Distance(
      ${createGeoPoint(point1Lat, point1Lng)},
      ${createGeoPoint(point2Lat, point2Lng)}
    ) AS distance_meters
  `;
  const result = await pool.query(query);
  return parseFloat(result.rows[0].distance_meters);
};

// ============================================================================
// AUTHENTICATION ENDPOINTS
// ============================================================================

/**
 * POST /api/auth/login
 * Authenticates user and returns JWT token
 */
app.post('/api/auth/login', async (req, res) => {
  try {
    console.log('Login attempt received:', { email: req.body.email, hasPassword: !!req.body.password });
    
    const { email, password } = req.body;

    if (!email || !password) {
      console.log('Login failed: Missing email or password');
      return res.status(400).json({ error: 'Email and password required' });
    }

    // Fetch user from database
    const userQuery = 'SELECT * FROM users WHERE email = $1 AND is_active = TRUE';
    const result = await pool.query(userQuery, [email]);

    if (result.rows.length === 0) {
      console.log('Login failed: User not found or inactive:', email);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = result.rows[0];
    console.log('User found:', { userId: user.user_id, email: user.email, role: user.role });

    // Verify password
    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    
    if (!passwordMatch) {
      console.log('Login failed: Password mismatch for user:', email);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate JWT token
    const token = jwt.sign(
      { 
        userId: user.user_id, 
        email: user.email, 
        role: user.role 
      },
      process.env.JWT_SECRET || 'dev_secret_key',
      { expiresIn: '24h' }
    );

    console.log('Login successful for user:', email);

    res.json({
      success: true,
      token,
      user: {
        userId: user.user_id,
        fullName: user.full_name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ 
      error: 'Authentication failed',
      message: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

/**
 * POST /api/auth/register
 * Registers a new employee user
 */
app.post('/api/auth/register', async (req, res) => {
  try {
    const { fullName, email, password, phoneNumber } = req.body;

    // Validate required fields
    if (!fullName || !email || !password) {
      return res.status(400).json({ error: 'Full name, email, and password are required' });
    }

    // Check if user already exists
    const existingUser = await pool.query('SELECT user_id FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Insert new user
    const insertQuery = `
      INSERT INTO users (full_name, email, password_hash, role, phone_number, is_active)
      VALUES ($1, $2, $3, 'employee', $4, TRUE)
      RETURNING user_id, full_name, email, role
    `;
    
    const result = await pool.query(insertQuery, [fullName, email, passwordHash, phoneNumber || null]);
    const newUser = result.rows[0];

    // Generate JWT token
    const token = jwt.sign(
      { 
        userId: newUser.user_id, 
        email: newUser.email, 
        role: newUser.role 
      },
      process.env.JWT_SECRET || 'dev_secret_key',
      { expiresIn: '24h' }
    );

    console.log('User registered successfully:', email);

    res.status(201).json({
      success: true,
      token,
      user: {
        userId: newUser.user_id,
        fullName: newUser.full_name,
        email: newUser.email,
        role: newUser.role
      }
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// ============================================================================
// ATTENDANCE ENDPOINTS
// ============================================================================

/**
 * POST /api/attendance/punch-in
 * Records employee punch-in with geo-location, photo, and mock location detection
 */
app.post('/api/attendance/punch-in', authenticateToken, async (req, res) => {
  try {
    const { latitude, longitude, deviceInfo, isMockLocationDetected, photoBase64 } = req.body;
    const userId = req.user.userId;

    // Validate required fields
    if (!latitude || !longitude) {
      return res.status(400).json({ error: 'Location coordinates required' });
    }

    // Require photo for punch-in
    if (!photoBase64) {
      return res.status(400).json({ error: 'Photo is required for attendance verification' });
    }

    // Block punch-in if mock location is detected
    if (isMockLocationDetected === true) {
      return res.status(403).json({ 
        error: 'Mock location detected',
        message: 'Please disable Mock Locations in Developer Settings'
      });
    }

    // Check if user is already punched in
    const checkQuery = `
      SELECT log_id FROM attendance_logs 
      WHERE user_id = $1 
      AND punch_type = 'in' 
      AND DATE(punch_time) = CURRENT_DATE
      AND NOT EXISTS (
        SELECT 1 FROM attendance_logs 
        WHERE user_id = $1 
        AND punch_type = 'out' 
        AND punch_time > attendance_logs.punch_time
      )
    `;
    const checkResult = await pool.query(checkQuery, [userId]);

    if (checkResult.rows.length > 0) {
      return res.status(400).json({ error: 'Already punched in today' });
    }

    // In production, upload photo to cloud storage (AWS S3, Cloudinary, etc.)
    // For now, we'll store the base64 data (not recommended for production)
    const photoUrl = photoBase64; // In production: upload and get URL

    // Insert punch-in record with photo
    const insertQuery = `
      INSERT INTO attendance_logs 
      (user_id, punch_type, punch_geopoint, device_info, is_mock_location_detected, notes)
      VALUES ($1, 'in', ${createGeoPoint(latitude, longitude)}, $2, $3, $4)
      RETURNING log_id, punch_time
    `;
    
    const result = await pool.query(insertQuery, [
      userId, 
      JSON.stringify({ ...deviceInfo, photoUrl }),
      isMockLocationDetected || false,
      `Photo captured at punch-in`
    ]);

    res.json({
      success: true,
      message: 'Punch-in recorded successfully with photo verification',
      logId: result.rows[0].log_id,
      punchTime: result.rows[0].punch_time
    });

  } catch (error) {
    console.error('Punch-in error:', error);
    res.status(500).json({ error: 'Failed to record punch-in' });
  }
});

/**
 * GET /api/attendance/status
 * Check if user is currently punched in
 */
app.get('/api/attendance/status', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;

    const query = `
      SELECT 
        log_id,
        punch_time,
        punch_type
      FROM attendance_logs 
      WHERE user_id = $1 
      AND DATE(punch_time) = CURRENT_DATE
      ORDER BY punch_time DESC
      LIMIT 1
    `;
    
    const result = await pool.query(query, [userId]);

    if (result.rows.length === 0) {
      return res.json({
        success: true,
        isPunchedIn: false,
        punchInTime: null
      });
    }

    const lastLog = result.rows[0];
    const isPunchedIn = lastLog.punch_type === 'in';

    res.json({
      success: true,
      isPunchedIn: isPunchedIn,
      punchInTime: isPunchedIn ? lastLog.punch_time : null
    });

  } catch (error) {
    console.error('Attendance status error:', error);
    res.status(500).json({ error: 'Failed to fetch attendance status' });
  }
});

/**
 * POST /api/attendance/punch-out
 * Records employee punch-out with geo-location
 */
app.post('/api/attendance/punch-out', authenticateToken, async (req, res) => {
  try {
    const { latitude, longitude, deviceInfo } = req.body;
    const userId = req.user.userId;

    if (!latitude || !longitude) {
      return res.status(400).json({ error: 'Location coordinates required' });
    }

    // Insert punch-out record
    const insertQuery = `
      INSERT INTO attendance_logs 
      (user_id, punch_type, punch_geopoint, device_info)
      VALUES ($1, 'out', ${createGeoPoint(latitude, longitude)}, $2)
      RETURNING log_id, punch_time
    `;
    
    const result = await pool.query(insertQuery, [
      userId, 
      JSON.stringify(deviceInfo || {})
    ]);

    res.json({
      success: true,
      message: 'Punch-out recorded successfully',
      logId: result.rows[0].log_id,
      punchTime: result.rows[0].punch_time
    });

  } catch (error) {
    console.error('Punch-out error:', error);
    res.status(500).json({ error: 'Failed to record punch-out' });
  }
});

// ============================================================================
// TASK MANAGEMENT ENDPOINTS
// ============================================================================

/**
 * GET /api/tasks/my-tasks
 * Retrieves all tasks assigned to the authenticated user
 */
app.get('/api/tasks/my-tasks', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;

    const query = `
      SELECT 
        task_id,
        title,
        description,
        ST_Y(target_geopoint::geometry) AS target_latitude,
        ST_X(target_geopoint::geometry) AS target_longitude,
        target_address,
        status,
        priority,
        due_date,
        started_at,
        completed_at,
        created_at
      FROM tasks
      WHERE assigned_to = $1
      ORDER BY 
        CASE priority 
          WHEN 'high' THEN 1 
          WHEN 'medium' THEN 2 
          WHEN 'low' THEN 3 
        END,
        due_date ASC NULLS LAST
    `;

    const result = await pool.query(query, [userId]);

    res.json({
      success: true,
      tasks: result.rows
    });

  } catch (error) {
    console.error('Fetch tasks error:', error);
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

/**
 * POST /api/tasks/start
 * Marks a task as in-progress and records start time
 */
app.post('/api/tasks/start', authenticateToken, async (req, res) => {
  try {
    const { taskId } = req.body;
    const userId = req.user.userId;

    if (!taskId) {
      return res.status(400).json({ error: 'Task ID required' });
    }

    const updateQuery = `
      UPDATE tasks 
      SET status = 'in_progress', started_at = CURRENT_TIMESTAMP
      WHERE task_id = $1 AND assigned_to = $2 AND status = 'assigned'
      RETURNING task_id, started_at
    `;

    const result = await pool.query(updateQuery, [taskId, userId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found or already started' });
    }

    res.json({
      success: true,
      message: 'Task started',
      taskId: result.rows[0].task_id,
      startedAt: result.rows[0].started_at
    });

  } catch (error) {
    console.error('Start task error:', error);
    res.status(500).json({ error: 'Failed to start task' });
  }
});

/**
 * POST /api/tasks/complete
 * CRITICAL ENDPOINT: Submits task completion proof with GEO-COMPLIANCE CHECK
 * This endpoint implements the PostGIS distance calculation to verify
 * that the employee is within 50 meters of the target location
 */
app.post('/api/tasks/complete', authenticateToken, async (req, res) => {
  const client = await pool.connect(); // Use transaction for data consistency

  try {
    const { taskId, latitude, longitude, photoUrl, notes, isMockLocationDetected } = req.body;
    const userId = req.user.userId;

    // Validate required fields
    if (!taskId || !latitude || !longitude) {
      return res.status(400).json({ error: 'Task ID and location required' });
    }

    // Block submission if mock location is detected
    if (isMockLocationDetected === true) {
      return res.status(403).json({ 
        error: 'Mock location detected',
        message: 'Please disable Mock Locations in Developer Settings'
      });
    }

    await client.query('BEGIN');

    // Fetch task target location
    const taskQuery = `
      SELECT 
        task_id,
        ST_Y(target_geopoint::geometry) AS target_latitude,
        ST_X(target_geopoint::geometry) AS target_longitude,
        status
      FROM tasks
      WHERE task_id = $1 AND assigned_to = $2
    `;
    
    const taskResult = await client.query(taskQuery, [taskId, userId]);

    if (taskResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Task not found or not assigned to you' });
    }

    const task = taskResult.rows[0];

    if (task.status === 'completed') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Task already completed' });
    }

    // ========================================================================
    // CORE GEO-COMPLIANCE CHECK: Calculate distance using PostGIS ST_Distance
    // ========================================================================
    const distanceQuery = `
      SELECT ST_Distance(
        ${createGeoPoint(task.target_latitude, task.target_longitude)},
        ${createGeoPoint(latitude, longitude)}
      ) AS distance_meters
    `;
    
    const distanceResult = await client.query(distanceQuery);
    const distanceToTarget = parseFloat(distanceResult.rows[0].distance_meters);

    // Compliance threshold: 50 meters
    const COMPLIANCE_THRESHOLD_METERS = 50;
    const isGeoCompliant = distanceToTarget <= COMPLIANCE_THRESHOLD_METERS;

    // Insert task proof record
    const proofQuery = `
      INSERT INTO task_proofs 
      (task_id, user_id, proof_geopoint, distance_to_target_m, is_geo_compliant, photo_url, notes)
      VALUES (
        $1, $2, 
        ${createGeoPoint(latitude, longitude)},
        $3, $4, $5, $6
      )
      RETURNING proof_id, submitted_at
    `;

    const proofResult = await client.query(proofQuery, [
      taskId,
      userId,
      distanceToTarget.toFixed(2),
      isGeoCompliant,
      photoUrl || null,
      notes || null
    ]);

    // Update task status based on compliance
    let newTaskStatus;
    if (isGeoCompliant) {
      newTaskStatus = 'pending_verification'; // Awaiting supervisor approval
    } else {
      newTaskStatus = 'rejected'; // Auto-rejected due to geo-compliance failure
    }

    const updateTaskQuery = `
      UPDATE tasks 
      SET status = $1, completed_at = CURRENT_TIMESTAMP
      WHERE task_id = $2
    `;
    
    await client.query(updateTaskQuery, [newTaskStatus, taskId]);

    await client.query('COMMIT');

    // Return detailed response
    res.json({
      success: true,
      message: isGeoCompliant 
        ? 'Task proof submitted successfully' 
        : 'Task rejected: You are too far from the target location',
      proofId: proofResult.rows[0].proof_id,
      submittedAt: proofResult.rows[0].submitted_at,
      geoCompliance: {
        isCompliant: isGeoCompliant,
        distanceToTargetMeters: distanceToTarget.toFixed(2),
        thresholdMeters: COMPLIANCE_THRESHOLD_METERS
      },
      taskStatus: newTaskStatus
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Task completion error:', error);
    res.status(500).json({ error: 'Failed to submit task proof' });
  } finally {
    client.release();
  }
});

// ============================================================================
// LOCATION TRACKING ENDPOINTS
// ============================================================================

/**
 * POST /api/location/ping
 * Records periodic GPS location pings with adaptive tracking mode
 */
app.post('/api/location/ping', authenticateToken, async (req, res) => {
  try {
    const { latitude, longitude, taskId, trackingMode, accuracy, speed, batteryLevel, isMockLocationDetected } = req.body;
    const userId = req.user.userId;

    if (!latitude || !longitude || !trackingMode) {
      return res.status(400).json({ error: 'Location and tracking mode required' });
    }

    // Validate tracking mode
    if (!['idle', 'active_task'].includes(trackingMode)) {
      return res.status(400).json({ error: 'Invalid tracking mode' });
    }

    const insertQuery = `
      INSERT INTO location_pings 
      (user_id, task_id, ping_geopoint, tracking_mode, accuracy_meters, speed_mps, battery_level, is_mock_location_detected)
      VALUES (
        $1, $2, 
        ${createGeoPoint(latitude, longitude)},
        $3, $4, $5, $6, $7
      )
      RETURNING ping_id, ping_time
    `;

    const result = await pool.query(insertQuery, [
      userId,
      taskId || null,
      trackingMode,
      accuracy || null,
      speed || null,
      batteryLevel || null,
      isMockLocationDetected || false
    ]);

    res.json({
      success: true,
      pingId: result.rows[0].ping_id,
      pingTime: result.rows[0].ping_time
    });

  } catch (error) {
    console.error('Location ping error:', error);
    res.status(500).json({ error: 'Failed to record location' });
  }
});

// ============================================================================
// ADMIN DASHBOARD ENDPOINTS
// ============================================================================

/**
 * GET /api/admin/tasks/verification
 * Retrieves all task proofs with geo-compliance data for admin verification
 */
app.get('/api/admin/tasks/verification', authenticateToken, async (req, res) => {
  try {
    // Verify admin/supervisor role
    if (req.user.role !== 'admin' && req.user.role !== 'supervisor') {
      return res.status(403).json({ error: 'Access denied: Supervisor role required' });
    }

    const query = `
      SELECT 
        tp.proof_id,
        tp.task_id,
        t.title AS task_title,
        u.full_name AS employee_name,
        u.email AS employee_email,
        tp.distance_to_target_m,
        tp.is_geo_compliant,
        CASE 
          WHEN tp.is_geo_compliant THEN 'Verified'
          ELSE 'Non-Compliant'
        END AS compliance_status,
        tp.photo_url,
        tp.notes,
        tp.submitted_at,
        t.target_address,
        t.status AS task_status,
        ST_Y(t.target_geopoint::geometry) AS target_latitude,
        ST_X(t.target_geopoint::geometry) AS target_longitude,
        ST_Y(tp.proof_geopoint::geometry) AS proof_latitude,
        ST_X(tp.proof_geopoint::geometry) AS proof_longitude
      FROM task_proofs tp
      INNER JOIN tasks t ON tp.task_id = t.task_id
      INNER JOIN users u ON tp.user_id = u.user_id
      ORDER BY tp.submitted_at DESC
      LIMIT 100
    `;

    const result = await pool.query(query);

    res.json({
      success: true,
      verificationReports: result.rows
    });

  } catch (error) {
    console.error('Fetch verification reports error:', error);
    res.status(500).json({ error: 'Failed to fetch verification data' });
  }
});

/**
 * GET /api/admin/attendance/photos
 * Retrieves attendance records with photos for verification
 */
app.get('/api/admin/attendance/photos', authenticateToken, async (req, res) => {
  try {
    // Verify admin/supervisor role
    if (req.user.role !== 'admin' && req.user.role !== 'supervisor') {
      return res.status(403).json({ error: 'Access denied: Supervisor role required' });
    }

    const query = `
      SELECT 
        al.log_id,
        al.user_id,
        u.full_name AS employee_name,
        u.email AS employee_email,
        al.punch_type,
        al.punch_time,
        ST_Y(al.punch_geopoint::geometry) AS latitude,
        ST_X(al.punch_geopoint::geometry) AS longitude,
        al.device_info,
        al.is_mock_location_detected,
        al.notes
      FROM attendance_logs al
      INNER JOIN users u ON al.user_id = u.user_id
      WHERE al.punch_type = 'in'
      AND DATE(al.punch_time) >= CURRENT_DATE - INTERVAL '7 days'
      ORDER BY al.punch_time DESC
      LIMIT 100
    `;

    const result = await pool.query(query);

    // Extract photo URLs from device_info
    const attendanceRecords = result.rows.map(record => {
      let photoUrl = null;
      try {
        const deviceInfo = typeof record.device_info === 'string' 
          ? JSON.parse(record.device_info) 
          : record.device_info;
        photoUrl = deviceInfo?.photoUrl || null;
      } catch (e) {
        console.error('Error parsing device_info:', e);
      }

      return {
        ...record,
        photoUrl,
        device_info: undefined // Remove from response
      };
    });

    res.json({
      success: true,
      attendanceRecords
    });

  } catch (error) {
    console.error('Fetch attendance photos error:', error);
    res.status(500).json({ error: 'Failed to fetch attendance records' });
  }
});

/**
 * GET /api/admin/dashboard/stats
 * Retrieves high-level statistics for admin dashboard
 */
app.get('/api/admin/dashboard/stats', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'supervisor') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const statsQuery = `
      SELECT 
        (SELECT COUNT(*) FROM users WHERE role = 'employee' AND is_active = TRUE) AS active_employees,
        (SELECT COUNT(*) FROM tasks WHERE status = 'in_progress') AS tasks_in_progress,
        (SELECT COUNT(*) FROM tasks WHERE status = 'pending_verification') AS tasks_pending,
        (SELECT COUNT(*) FROM task_proofs WHERE is_geo_compliant = FALSE) AS non_compliant_submissions,
        (SELECT COUNT(*) FROM attendance_logs WHERE DATE(punch_time) = CURRENT_DATE AND punch_type = 'in') AS today_punch_ins
    `;

    const result = await pool.query(statsQuery);

    res.json({
      success: true,
      stats: result.rows[0]
    });

  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
});

/**
 * GET /api/admin/employees/active
 * Get list of employees who punched in today
 */
app.get('/api/admin/employees/active', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'supervisor') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const query = `
      SELECT DISTINCT
        u.user_id,
        u.full_name,
        u.email,
        u.phone_number,
        al.punch_time
      FROM users u
      INNER JOIN attendance_logs al ON u.user_id = al.user_id
      WHERE u.role = 'employee'
      AND u.is_active = TRUE
      AND al.punch_type = 'in'
      AND DATE(al.punch_time) = CURRENT_DATE
      AND NOT EXISTS (
        SELECT 1 FROM attendance_logs al2
        WHERE al2.user_id = u.user_id
        AND al2.punch_type = 'out'
        AND al2.punch_time > al.punch_time
      )
      ORDER BY al.punch_time DESC
    `;

    const result = await pool.query(query);

    res.json({
      success: true,
      employees: result.rows
    });
  } catch (error) {
    console.error('Fetch active employees error:', error);
    res.status(500).json({ error: 'Failed to fetch active employees' });
  }
});

/**
 * POST /api/admin/tasks/assign
 * Assign a new task to an employee
 */
app.post('/api/admin/tasks/assign', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'supervisor') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const {
      title,
      description,
      assignedTo,
      clientName,
      targetAddress,
      targetLatitude,
      targetLongitude,
      priority,
      dueDate,
      createdBy
    } = req.body;

    // Validate required fields
    if (!title || !assignedTo || !targetLatitude || !targetLongitude) {
      return res.status(400).json({ error: 'Title, assigned employee, and target location are required' });
    }

    const insertQuery = `
      INSERT INTO tasks (
        assigned_to,
        created_by,
        title,
        description,
        target_geopoint,
        target_address,
        priority,
        due_date,
        status
      ) VALUES (
        $1, $2, $3, $4,
        ${createGeoPoint(targetLatitude, targetLongitude)},
        $5, $6, $7, 'assigned'
      )
      RETURNING task_id, created_at
    `;

    const result = await pool.query(insertQuery, [
      assignedTo,
      createdBy || req.user.userId,
      title,
      description || '',
      targetAddress || '',
      priority || 'medium',
      dueDate || null
    ]);

    // Store client name in task metadata (you can add a client_name column to tasks table)
    if (clientName) {
      await pool.query(
        'UPDATE tasks SET description = $1 WHERE task_id = $2',
        [`Client: ${clientName}\n\n${description || ''}`, result.rows[0].task_id]
      );
    }

    res.json({
      success: true,
      message: 'Task assigned successfully',
      taskId: result.rows[0].task_id,
      createdAt: result.rows[0].created_at
    });
  } catch (error) {
    console.error('Task assignment error:', error);
    res.status(500).json({ error: 'Failed to assign task' });
  }
});

/**
 * GET /api/admin/tasks/all
 * Get all tasks with employee details
 */
app.get('/api/admin/tasks/all', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'supervisor') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const query = `
      SELECT 
        t.task_id,
        t.title,
        t.description,
        t.status,
        t.priority,
        t.due_date,
        t.created_at,
        t.started_at,
        t.completed_at,
        t.target_address,
        ST_Y(t.target_geopoint::geometry) AS target_latitude,
        ST_X(t.target_geopoint::geometry) AS target_longitude,
        u.full_name AS employee_name,
        u.email AS employee_email,
        u.user_id AS employee_id,
        creator.full_name AS created_by_name
      FROM tasks t
      INNER JOIN users u ON t.assigned_to = u.user_id
      LEFT JOIN users creator ON t.created_by = creator.user_id
      ORDER BY t.created_at DESC
      LIMIT 100
    `;

    const result = await pool.query(query);

    res.json({
      success: true,
      tasks: result.rows
    });
  } catch (error) {
    console.error('Fetch all tasks error:', error);
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

/**
 * GET /api/admin/tasks/locations
 * Get real-time locations of employees working on tasks
 */
app.get('/api/admin/tasks/locations', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'supervisor') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const query = `
      SELECT DISTINCT ON (lp.user_id)
        lp.user_id,
        u.full_name AS employee_name,
        lp.task_id,
        t.title AS task_title,
        ST_Y(lp.ping_geopoint::geometry) AS current_latitude,
        ST_X(lp.ping_geopoint::geometry) AS current_longitude,
        lp.ping_time,
        lp.tracking_mode,
        lp.accuracy_meters,
        lp.speed_mps
      FROM location_pings lp
      INNER JOIN users u ON lp.user_id = u.user_id
      LEFT JOIN tasks t ON lp.task_id = t.task_id
      WHERE lp.ping_time >= CURRENT_TIMESTAMP - INTERVAL '1 hour'
      ORDER BY lp.user_id, lp.ping_time DESC
    `;

    const result = await pool.query(query);

    res.json({
      success: true,
      locations: result.rows
    });
  } catch (error) {
    console.error('Fetch task locations error:', error);
    res.status(500).json({ error: 'Failed to fetch task locations' });
  }
});

// ============================================================================
// HEALTH CHECK ENDPOINT
// ============================================================================
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    service: 'ProTrack Mobile API'
  });
});

// Connection test endpoint
app.get('/api/test', (req, res) => {
  res.json({
    success: true,
    message: 'Backend is connected and responding',
    timestamp: new Date().toISOString(),
    headers: {
      origin: req.headers.origin,
      'user-agent': req.headers['user-agent']
    }
  });
});

// ============================================================================
// ERROR HANDLING MIDDLEWARE
// ============================================================================
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// ============================================================================
// START SERVER
// ============================================================================
app.listen(PORT, () => {
  console.log(`
  ============================================================================
  🚀 ProTrack Mobile API Server Running
  ============================================================================
  Port: ${PORT}
  Environment: ${process.env.NODE_ENV || 'development'}
  Database: ${process.env.DB_NAME || 'protrack_mobile'}
  
  Available Endpoints:
  - POST   /api/auth/login
  - POST   /api/attendance/punch-in
  - POST   /api/attendance/punch-out
  - GET    /api/tasks/my-tasks
  - POST   /api/tasks/start
  - POST   /api/tasks/complete (with geo-compliance check)
  - POST   /api/location/ping
  - GET    /api/admin/tasks/verification
  - GET    /api/admin/dashboard/stats
  - GET    /health
  ============================================================================
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, closing server gracefully...');
  pool.end(() => {
    console.log('Database pool closed');
    process.exit(0);
  });
});