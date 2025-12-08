-- ============================================================================
-- ProTrack Mobile - Credit Score System Migration
-- ============================================================================
-- This migration adds credit score functionality to existing databases
-- Run this if you already have the database set up
--
-- Execution: psql -U postgres -d protrack_mobile -f migration_credit_score.sql
-- ============================================================================

-- Add credit score columns to task_proofs table
ALTER TABLE task_proofs 
ADD COLUMN IF NOT EXISTS credit_score INTEGER,
ADD COLUMN IF NOT EXISTS credit_breakdown JSONB;

-- Add time window columns to tasks table
ALTER TABLE tasks
ADD COLUMN IF NOT EXISTS start_time TIME,
ADD COLUMN IF NOT EXISTS end_time TIME;

-- Add comments for new columns
COMMENT ON COLUMN task_proofs.credit_score IS 'Credit points earned for task completion based on difficulty and efficiency';
COMMENT ON COLUMN task_proofs.credit_breakdown IS 'JSON breakdown of credit calculation (base, bonus, difficulty, time)';
COMMENT ON COLUMN tasks.start_time IS 'Task time window start (e.g., 12:00 for noon)';
COMMENT ON COLUMN tasks.end_time IS 'Task time window end (e.g., 16:00 for 4pm)';

-- Create index for credit score queries
CREATE INDEX IF NOT EXISTS idx_task_proofs_credit_score ON task_proofs(credit_score);

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================
-- Run these to verify the migration was successful:

-- Check if columns were added
-- SELECT column_name, data_type FROM information_schema.columns 
-- WHERE table_name = 'task_proofs' AND column_name IN ('credit_score', 'credit_breakdown');

-- SELECT column_name, data_type FROM information_schema.columns 
-- WHERE table_name = 'tasks' AND column_name IN ('start_time', 'end_time');

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================

SELECT 'Credit Score System Migration Completed Successfully!' AS status;
