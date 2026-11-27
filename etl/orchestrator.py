import os
import time
import json
import traceback
from sqlalchemy import create_engine, text

from etl.extract import discover_files
from etl.validate import validate_dataframe
from etl.profile import profile_dataframe
from etl.clean import clean_dataframe
from etl.relationship_detector import detect_relationships
from etl.transform import transform_independent, transform_with_relationships
from etl.load import load_dataframe_to_postgres, sanitize_table_name
from etl.quality import generate_quality_summary

def run_pipeline_etl(pipeline_id, file_paths, db_url, transformation_mode='INDEPENDENT', confirmed_relationships=None, run_id=None):
    """
    Master dynamic ETL execution flow.
    Runs 10 pipeline stages:
    1. check_required_files
    2. discover_csv_files
    3. extract_data
    4. validate_data
    5. profile_data
    6. clean_data
    7. transform_data
    8. load_data
    9. generate_quality_report
    10. update_pipeline_status
    """
    engine = create_engine(db_url)
    
    # Ensure tables exist
    try:
        from models.pipeline import Base
        Base.metadata.create_all(bind=engine)
    except Exception as ex:
        pass

    stages_log = []
    def update_stage(stage_name, status, err=None):
        stages_log.append({
            'stage_name': stage_name,
            'status': status,
            'error_message': str(err) if err else None,
            'timestamp': time.time()
        })
        if run_id:
            try:
                with engine.begin() as conn:
                    conn.execute(text("""
                        UPDATE pipeline_runs SET current_stage = :stage WHERE id = :run_id
                    """), {'stage': stage_name, 'run_id': run_id})
                    
                    conn.execute(text("""
                        INSERT INTO pipeline_run_stages (run_id, stage_name, status, started_at, completed_at, error_message)
                        VALUES (:run_id, :stage, :status, CURRENT_TIMESTAMP, 
                                CASE WHEN :status IN ('SUCCESS', 'FAILED') THEN CURRENT_TIMESTAMP ELSE NULL END, :err)
                    """), {'run_id': run_id, 'stage': stage_name, 'status': status, 'err': str(err) if err else None})
            except Exception as ex:
                print(f"Notice: Stage log note: {ex}")

    try:
        # Stage 1: check_required_files
        update_stage('check_required_files', 'RUNNING')
        for fp in file_paths:
            if not os.path.exists(fp):
                raise FileNotFoundError(f"Missing required file on disk: {fp}")
        update_stage('check_required_files', 'SUCCESS')

        # Stage 2: discover_csv_files
        update_stage('discover_csv_files', 'RUNNING')
        discovered = discover_files(file_paths)
        update_stage('discover_csv_files', 'SUCCESS')

        # Stage 3: extract_data
        update_stage('extract_data', 'RUNNING')
        # Extracted DataFrames are already in `discovered`
        update_stage('extract_data', 'SUCCESS')

        # Stage 4: validate_data
        update_stage('validate_data', 'RUNNING')
        for fname, data in discovered.items():
            valid, issues = validate_dataframe(data['df'], fname)
            if not valid:
                raise ValueError(f"Validation failed for {fname}: {', '.join(issues)}")
        update_stage('validate_data', 'SUCCESS')

        # Stage 5: profile_data
        update_stage('profile_data', 'RUNNING')
        profiles = {}
        for fname, data in discovered.items():
            profiles[fname] = profile_dataframe(data['df'], fname)
        update_stage('profile_data', 'SUCCESS')

        # Stage 6: clean_data
        update_stage('clean_data', 'RUNNING')
        cleaned_datasets = {}
        metrics_dict = {}
        for fname, data in discovered.items():
            cleaned_df, metrics = clean_dataframe(data['df'], fname)
            cleaned_datasets[fname] = {
                'df': cleaned_df,
                'metrics': metrics
            }
            metrics_dict[fname] = metrics
        update_stage('clean_data', 'SUCCESS')

        # Detect candidate relationships
        detected_rels = detect_relationships(discovered)
        if detected_rels:
            try:
                with engine.begin() as conn:
                    for rel in detected_rels:
                        # Check existing
                        existing = conn.execute(text("""
                            SELECT id FROM detected_relationships 
                            WHERE pipeline_id = :pid AND source_file = :sf AND source_column = :sc AND target_file = :tf AND target_column = :tc
                        """), {
                            'pid': pipeline_id, 'sf': rel['source_file'], 'sc': rel['source_column'], 'tf': rel['target_file'], 'tc': rel['target_column']
                        }).fetchone()
                        
                        if not existing:
                            conn.execute(text("""
                                INSERT INTO detected_relationships (pipeline_id, source_file, source_column, target_file, target_column, confidence_score)
                                VALUES (:pid, :sf, :sc, :tf, :tc, :cs)
                            """), {
                                'pid': pipeline_id,
                                'sf': rel['source_file'],
                                'sc': rel['source_column'],
                                'tf': rel['target_file'],
                                'tc': rel['target_column'],
                                'cs': rel['confidence_score']
                            })
            except Exception as ex:
                print(f"Notice: Relationship persistence note: {ex}")

        # Stage 7: transform_data
        update_stage('transform_data', 'RUNNING')
        if transformation_mode == 'RELATIONSHIP_JOIN' and confirmed_relationships:
            transformed_datasets = transform_with_relationships(cleaned_datasets, confirmed_relationships)
        else:
            transformed_datasets = transform_independent(cleaned_datasets)
        update_stage('transform_data', 'SUCCESS')

        # Stage 8: load_data
        update_stage('load_data', 'RUNNING')
        total_records_processed = 0
        for fname, t_data in transformed_datasets.items():
            table_name = sanitize_table_name(pipeline_id, fname)
            records_loaded, created_table = load_dataframe_to_postgres(t_data['df'], table_name, engine)
            total_records_processed += records_loaded
        update_stage('load_data', 'SUCCESS')

        # Stage 9: generate_quality_report
        update_stage('generate_quality_report', 'RUNNING')
        quality_summary = generate_quality_summary(metrics_dict)
        
        if run_id:
            with engine.begin() as conn:
                for rep in quality_summary['file_reports']:
                    # Get uploaded_file_id
                    res = conn.execute(text("""
                        SELECT id FROM uploaded_files WHERE pipeline_id = :pid AND file_name = :fname
                    """), {'pid': pipeline_id, 'fname': rep['file_name']}).fetchone()
                    
                    uf_id = res[0] if res else None

                    conn.execute(text("""
                        INSERT INTO data_quality_results 
                        (run_id, uploaded_file_id, file_name, total_rows, duplicate_rows, missing_values, invalid_rows, clean_rows, quality_score, metrics_json)
                        VALUES (:run_id, :uf_id, :fname, :total_rows, :duplicate_rows, :missing_values, :invalid_rows, :clean_rows, :quality_score, :metrics)
                    """), {
                        'run_id': run_id,
                        'uf_id': uf_id,
                        'fname': rep['file_name'],
                        'total_rows': rep['total_rows'],
                        'duplicate_rows': rep['duplicate_rows'],
                        'missing_values': rep['missing_values'],
                        'invalid_rows': rep['invalid_rows'],
                        'clean_rows': rep['clean_rows'],
                        'quality_score': rep['quality_score'],
                        'metrics': json.dumps(rep)
                    })
        update_stage('generate_quality_report', 'SUCCESS')

        # Stage 10: update_pipeline_status
        update_stage('update_pipeline_status', 'RUNNING')
        if run_id:
            with engine.begin() as conn:
                conn.execute(text("""
                    UPDATE pipeline_runs 
                    SET status = 'SUCCESS', current_stage = 'Completed', completed_at = CURRENT_TIMESTAMP, 
                        files_processed = :fc, records_processed = :rc
                    WHERE id = :run_id
                """), {'run_id': run_id, 'fc': len(file_paths), 'rc': total_records_processed})

                conn.execute(text("""
                    UPDATE pipelines SET status = 'SUCCESS', updated_at = CURRENT_TIMESTAMP WHERE id = :pid
                """), {'pid': pipeline_id})

        update_stage('update_pipeline_status', 'SUCCESS')

        return {
            'status': 'SUCCESS',
            'records_processed': total_records_processed,
            'quality_summary': quality_summary,
            'stages_log': stages_log
        }

    except Exception as err:
        err_msg = traceback.format_exc()
        update_stage('pipeline_execution', 'FAILED', err=err)
        if run_id:
            try:
                with engine.begin() as conn:
                    conn.execute(text("""
                        UPDATE pipeline_runs 
                        SET status = 'FAILED', current_stage = 'Failed', completed_at = CURRENT_TIMESTAMP, error_message = :err
                        WHERE id = :run_id
                    """), {'run_id': run_id, 'err': str(err)})

                    conn.execute(text("""
                        UPDATE pipelines SET status = 'FAILED', updated_at = CURRENT_TIMESTAMP WHERE id = :pid
                    """), {'pid': pipeline_id})
            except Exception:
                pass
        return {
            'status': 'FAILED',
            'error': str(err),
            'traceback': err_msg,
            'stages_log': stages_log
        }
