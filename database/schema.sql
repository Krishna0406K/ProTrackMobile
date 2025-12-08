-- ============================================================================
-- ProTrack Mobile - PostgreSQL Database Schema with PostGIS
-- ============================================================================
-- This script creates the complete database structure for the ProTrack Mobile
-- Field Force Management SaaS platform.
--
-- Prerequisites:
-- - PostgreSQL 12+ installed
-- - PostGIS extension available
--
-- Execution: psql -U postgres -d protrack_mobile -f schema.sql
-- createdb -U postgres protrack_mobile

-- ============================================================================

-- Enable PostGIS extension for geospatial operations
CREATE EXTENSION IF NOT EXISTS postgis;

-- ============================================================================
-- TABLE: users
-- Stores employee and supervisor user accounts
-- ============================================================================
CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('employee', 'supervisor', 'admin')),
    phone_number VARCHAR(20),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Index for faster user lookups by email
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);

-- ============================================================================
-- TABLE: attendance_logs
-- Records employee punch-in/punch-out events with geo-verification
-- ============================================================================
CREATE TABLE attendance_logs (
    log_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    punch_type VARCHAR(10) NOT NULL CHECK (punch_type IN ('in', 'out')),
    punch_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    punch_geopoint GEOGRAPHY(Point, 4326) NOT NULL,
    device_info JSONB, -- Stores device details: model, OS, app version
    is_mock_location_detected BOOLEAN DEFAULT FALSE,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance optimization
CREATE INDEX idx_attendance_user_id ON attendance_logs(user_id);
CREATE INDEX idx_attendance_punch_time ON attendance_logs(punch_time);
CREATE INDEX idx_attendance_geopoint ON attendance_logs USING GIST(punch_geopoint);

-- ============================================================================
-- TABLE: tasks
-- Stores field tasks assigned to employees with target locations
-- ============================================================================
CREATE TABLE tasks (
    task_id SERIAL PRIMARY KEY,
    assigned_to INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    created_by INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    target_geopoint GEOGRAPHY(Point, 4326) NOT NULL, -- Expected location for task completion
    target_address TEXT,
    status VARCHAR(20) DEFAULT 'assigned' CHECK (
        status IN ('assigned', 'in_progress', 'completed', 'rejected', 'pending_verification')
    ),
    priority VARCHAR(10) DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
    due_date TIMESTAMP,
    start_time TIME, -- Task time window start (e.g., 12:00)
    end_time TIME, -- Task time window end (e.g., 16:00)
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for task queries
CREATE INDEX idx_tasks_assigned_to ON tasks(assigned_to);
CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_tasks_due_date ON tasks(due_date);
CREATE INDEX idx_tasks_target_geopoint ON tasks USING GIST(target_geopoint);

-- ============================================================================
-- TABLE: task_proofs
-- Stores proof submissions (photos, notes, location) for task completion
-- ============================================================================
CREATE TABLE task_proofs (
    proof_id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES tasks(task_id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    proof_geopoint GEOGRAPHY(Point, 4326) NOT NULL, -- Actual location where proof was submitted
    distance_to_target_m NUMERIC(10, 2), -- Calculated distance from target in meters
    is_geo_compliant BOOLEAN DEFAULT FALSE, -- TRUE if within 50m threshold
    photo_url TEXT, -- URL/path to uploaded proof photo
    notes TEXT,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    verified_by INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    verified_at TIMESTAMP,
    verification_notes TEXT,
    credit_score INTEGER, -- Credit points earned for task completion
    credit_breakdown JSONB -- Detailed breakdown of credit calculation
);

-- Indexes for proof verification queries
CREATE INDEX idx_task_proofs_task_id ON task_proofs(task_id);
CREATE INDEX idx_task_proofs_user_id ON task_proofs(user_id);
CREATE INDEX idx_task_proofs_geo_compliant ON task_proofs(is_geo_compliant);
CREATE INDEX idx_task_proofs_geopoint ON task_proofs USING GIST(proof_geopoint);

-- ============================================================================
-- TABLE: location_pings
-- Stores periodic GPS location updates from mobile app (adaptive tracking)
-- ============================================================================
CREATE TABLE location_pings (
    ping_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    task_id INTEGER REFERENCES tasks(task_id) ON DELETE SET NULL, -- NULL if idle
    ping_geopoint GEOGRAPHY(Point, 4326) NOT NULL,
    ping_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    tracking_mode VARCHAR(20) NOT NULL CHECK (tracking_mode IN ('idle', 'active_task')),
    accuracy_meters NUMERIC(6, 2), -- GPS accuracy reported by device
    speed_mps NUMERIC(6, 2), -- Speed in meters per second
    battery_level INTEGER, -- Battery percentage (0-100)
    is_mock_location_detected BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for location tracking analytics
CREATE INDEX idx_location_pings_user_id ON location_pings(user_id);
CREATE INDEX idx_location_pings_task_id ON location_pings(task_id);
CREATE INDEX idx_location_pings_time ON location_pings(ping_time);
CREATE INDEX idx_location_pings_geopoint ON location_pings USING GIST(ping_geopoint);

-- ============================================================================
-- SAMPLE DATA: Insert default admin user
-- Password: admin123 (hashed with bcrypt)
-- ============================================================================
INSERT INTO users (full_name, email, password_hash, role) VALUES
('System Admin', 'admin@protrack.com', '$2b$10$kYFgis7H5XU/kFw5CZLAm.dRNBykmNpLJcjpLD5G/FkvxlgJsmmYu', 'admin'),
('John Supervisor', 'supervisor@protrack.com', '$2b$10$kYFgis7H5XU/kFw5CZLAm.dRNBykmNpLJcjpLD5G/FkvxlgJsmmYu', 'supervisor'),
('Alice Field', 'alice@protrack.com', '$2b$10$kYFgis7H5XU/kFw5CZLAm.dRNBykmNpLJcjpLD5G/FkvxlgJsmmYu', 'employee');

-- ============================================================================
-- FUNCTION: Update timestamp on record modification
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to tasks table
CREATE TRIGGER update_tasks_updated_at
BEFORE UPDATE ON tasks
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Apply trigger to users table
CREATE TRIGGER update_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- VIEW: Geo-Compliance Report for Admin Dashboard
-- ============================================================================
CREATE OR REPLACE VIEW v_geo_compliance_report AS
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
    tp.submitted_at,
    t.target_address,
    ST_AsText(t.target_geopoint::geometry) AS target_location,
    ST_AsText(tp.proof_geopoint::geometry) AS proof_location
FROM task_proofs tp
INNER JOIN tasks t ON tp.task_id = t.task_id
INNER JOIN users u ON tp.user_id = u.user_id
ORDER BY tp.submitted_at DESC;

-- ============================================================================
-- COMMENTS: Documentation for database objects
-- ============================================================================
COMMENT ON TABLE users IS 'Stores user accounts for employees, supervisors, and admins';
COMMENT ON TABLE attendance_logs IS 'Records punch-in/out events with geo-verification';
COMMENT ON TABLE tasks IS 'Field tasks with target locations and completion status';
COMMENT ON TABLE task_proofs IS 'Proof submissions with geo-compliance verification';
COMMENT ON TABLE location_pings IS 'Adaptive GPS tracking data (idle vs active modes)';
COMMENT ON VIEW v_geo_compliance_report IS 'Pre-aggregated view for admin dashboard verification reports';

-- ============================================================================
-- END OF SCHEMA
-- ============================================================================