-- Smart Data Pipeline Automation System Database Schema
-- Generic, configuration-driven schema for multi-domain CSV data pipeline platform

CREATE TABLE IF NOT EXISTS pipelines (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    expected_file_count INT NOT NULL,
    transformation_mode VARCHAR(50) DEFAULT 'INDEPENDENT', -- INDEPENDENT or RELATIONSHIP_JOIN
    status VARCHAR(50) DEFAULT 'WAITING_FOR_FILES',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pipeline_expected_files (
    id SERIAL PRIMARY KEY,
    pipeline_id INT REFERENCES pipelines(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    required BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(pipeline_id, file_name)
);

CREATE TABLE IF NOT EXISTS uploaded_files (
    id SERIAL PRIMARY KEY,
    pipeline_id INT REFERENCES pipelines(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(512) NOT NULL,
    file_size BIGINT NOT NULL,
    row_count INT DEFAULT 0,
    column_count INT DEFAULT 0,
    upload_status VARCHAR(50) DEFAULT 'UPLOADED',
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(pipeline_id, file_name)
);

CREATE TABLE IF NOT EXISTS dataset_columns (
    id SERIAL PRIMARY KEY,
    uploaded_file_id INT REFERENCES uploaded_files(id) ON DELETE CASCADE,
    column_name VARCHAR(255) NOT NULL,
    data_type VARCHAR(100) NOT NULL,
    nullable BOOLEAN DEFAULT TRUE,
    sample_values JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pipeline_runs (
    id SERIAL PRIMARY KEY,
    pipeline_id INT REFERENCES pipelines(id) ON DELETE CASCADE,
    status VARCHAR(50) DEFAULT 'RUNNING',
    current_stage VARCHAR(100) DEFAULT 'check_required_files',
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    files_processed INT DEFAULT 0,
    records_processed INT DEFAULT 0,
    error_message TEXT
);

CREATE TABLE IF NOT EXISTS pipeline_run_stages (
    id SERIAL PRIMARY KEY,
    run_id INT REFERENCES pipeline_runs(id) ON DELETE CASCADE,
    stage_name VARCHAR(100) NOT NULL,
    status VARCHAR(50) DEFAULT 'PENDING', -- PENDING, RUNNING, SUCCESS, FAILED
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    error_message TEXT
);

CREATE TABLE IF NOT EXISTS data_quality_results (
    id SERIAL PRIMARY KEY,
    run_id INT REFERENCES pipeline_runs(id) ON DELETE CASCADE,
    uploaded_file_id INT REFERENCES uploaded_files(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    total_rows INT DEFAULT 0,
    duplicate_rows INT DEFAULT 0,
    missing_values INT DEFAULT 0,
    invalid_rows INT DEFAULT 0,
    clean_rows INT DEFAULT 0,
    quality_score NUMERIC(5,2) DEFAULT 100.00,
    metrics_json JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS detected_relationships (
    id SERIAL PRIMARY KEY,
    pipeline_id INT REFERENCES pipelines(id) ON DELETE CASCADE,
    source_file VARCHAR(255) NOT NULL,
    source_column VARCHAR(255) NOT NULL,
    target_file VARCHAR(255) NOT NULL,
    target_column VARCHAR(255) NOT NULL,
    confidence_score NUMERIC(5,2) DEFAULT 0.0,
    confirmed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_expected_files_pipeline ON pipeline_expected_files(pipeline_id);
CREATE INDEX IF NOT EXISTS idx_uploaded_files_pipeline ON uploaded_files(pipeline_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_runs_pipeline ON pipeline_runs(pipeline_id);
CREATE INDEX IF NOT EXISTS idx_quality_results_run ON data_quality_results(run_id);
