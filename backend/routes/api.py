import os
import re
import json
import pandas as pd
from flask import Blueprint, request, jsonify, send_file, current_app
from werkzeug.utils import secure_filename
from sqlalchemy import text, inspect

from db import db_session, engine
from models.pipeline import Pipeline, PipelineExpectedFile, UploadedFile, DatasetColumn, PipelineRun, PipelineRunStage, DataQualityResult, DetectedRelationship
from kafka_service.kafka_manager import publish_upload_event, check_pipeline_file_completeness, trigger_airflow_or_run_etl
from etl.extract import read_csv

api_bp = Blueprint('api', __name__, url_prefix='/api')

ALLOWED_EXTENSIONS = {'csv'}

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

@api_bp.route('/pipelines', methods=['POST'])
def create_pipeline():
    """Create a new dynamic pipeline configuration with expected files."""
    data = request.get_json() or {}
    name = data.get('name', '').strip()
    description = data.get('description', '').strip()
    expected_files = data.get('expected_files', [])

    if not name:
        return jsonify({'error': 'Pipeline name is required'}), 400

    if not expected_files or not isinstance(expected_files, list):
        return jsonify({'error': 'At least one expected file must be specified'}), 400

    # Sanitize expected filenames
    clean_files = []
    for f in expected_files:
        fn = str(f).strip()
        if fn:
            if not fn.lower().endswith('.csv'):
                fn = f"{fn}.csv"
            clean_files.append(fn)

    if not clean_files:
        return jsonify({'error': 'Invalid expected files list'}), 400

    existing = db_session.query(Pipeline).filter_by(name=name).first()
    if existing:
        return jsonify({'error': f"Pipeline with name '{name}' already exists"}), 400

    pipeline = Pipeline(
        name=name,
        description=description,
        expected_file_count=len(clean_files),
        status='WAITING_FOR_FILES'
    )
    db_session.add(pipeline)
    db_session.flush()

    for fn in clean_files:
        exp_file = PipelineExpectedFile(pipeline_id=pipeline.id, file_name=fn)
        db_session.add(exp_file)

    db_session.commit()

    return jsonify({
        'message': 'Pipeline created successfully',
        'pipeline': {
            'id': pipeline.id,
            'name': pipeline.name,
            'description': pipeline.description,
            'expected_file_count': pipeline.expected_file_count,
            'expected_files': clean_files,
            'status': pipeline.status,
            'created_at': pipeline.created_at.isoformat()
        }
    }), 201

@api_bp.route('/pipelines', methods=['GET'])
def list_pipelines():
    """Get list of all created pipelines with upload progress."""
    pipelines = db_session.query(Pipeline).order_by(Pipeline.created_at.desc()).all()
    result = []
    for p in pipelines:
        uploaded_count = len(p.uploaded_files)
        expected_names = [f.file_name for f in p.expected_files]
        uploaded_names = [f.file_name for f in p.uploaded_files]
        exp_lower = set(f.lower() for f in expected_names)
        up_lower = set(f.lower() for f in uploaded_names)
        missing_names = [f for f in expected_names if f.lower() not in up_lower]

        result.append({
            'id': p.id,
            'name': p.name,
            'description': p.description,
            'expected_file_count': p.expected_file_count,
            'uploaded_file_count': uploaded_count,
            'expected_files': expected_names,
            'uploaded_files': uploaded_names,
            'missing_files': missing_names,
            'status': p.status,
            'transformation_mode': p.transformation_mode,
            'created_at': p.created_at.isoformat(),
            'updated_at': p.updated_at.isoformat()
        })

    return jsonify({'pipelines': result})

@api_bp.route('/pipelines/<int:pipeline_id>', methods=['GET'])
def get_pipeline(pipeline_id):
    """Get single pipeline details and file completeness."""
    p = db_session.query(Pipeline).get(pipeline_id)
    if not p:
        return jsonify({'error': 'Pipeline not found'}), 404

    expected_names = [f.file_name for f in p.expected_files]
    uploaded_files = [{
        'id': u.id,
        'file_name': u.file_name,
        'file_size': u.file_size,
        'row_count': u.row_count,
        'column_count': u.column_count,
        'upload_status': u.upload_status,
        'uploaded_at': u.uploaded_at.isoformat()
    } for u in p.uploaded_files]

    uploaded_names = [u['file_name'] for u in uploaded_files]
    up_lower = set(f.lower() for f in uploaded_names)
    missing_names = [f for f in expected_names if f.lower() not in up_lower]

    latest_run = db_session.query(PipelineRun).filter_by(pipeline_id=p.id).order_by(PipelineRun.started_at.desc()).first()
    run_info = None
    if latest_run:
        run_info = {
            'id': latest_run.id,
            'status': latest_run.status,
            'current_stage': latest_run.current_stage,
            'started_at': latest_run.started_at.isoformat(),
            'completed_at': latest_run.completed_at.isoformat() if latest_run.completed_at else None,
            'records_processed': latest_run.records_processed,
            'error_message': latest_run.error_message
        }

    return jsonify({
        'pipeline': {
            'id': p.id,
            'name': p.name,
            'description': p.description,
            'expected_file_count': p.expected_file_count,
            'uploaded_file_count': len(uploaded_files),
            'expected_files': expected_names,
            'uploaded_files': uploaded_files,
            'missing_files': missing_names,
            'status': p.status,
            'transformation_mode': p.transformation_mode,
            'latest_run': run_info,
            'created_at': p.created_at.isoformat()
        }
    })

@api_bp.route('/pipelines/<int:pipeline_id>', methods=['DELETE'])
def delete_pipeline(pipeline_id):
    """Delete a pipeline and clean up associated files and dynamic database tables."""
    p = db_session.query(Pipeline).get(pipeline_id)
    if not p:
        return jsonify({'error': 'Pipeline not found'}), 404

    # Drop dynamic DB tables created for this pipeline
    try:
        insp = inspect(engine)
        table_names = insp.get_table_names()
        prefix = f"pipeline_{pipeline_id}_"
        for tbl in table_names:
            if tbl.startswith(prefix):
                with engine.begin() as conn:
                    conn.execute(text(f'DROP TABLE IF EXISTS "{tbl}" CASCADE;'))
    except Exception as ex:
        print(f"Error dropping dynamic tables: {ex}")

    # Remove upload directory
    pipeline_dir = os.path.join(current_app.config['UPLOAD_FOLDER'], str(pipeline_id))
    if os.path.exists(pipeline_dir):
        import shutil
        shutil.rmtree(pipeline_dir, ignore_errors=True)

    db_session.delete(p)
    db_session.commit()

    return jsonify({'message': 'Pipeline deleted successfully'})

@api_bp.route('/pipelines/<int:pipeline_id>/files', methods=['POST'])
def upload_file(pipeline_id):
    """Upload dynamic CSV file for a given pipeline with strict validations."""
    p = db_session.query(Pipeline).get(pipeline_id)
    if not p:
        return jsonify({'error': 'Pipeline not found'}), 404

    if 'file' not in request.files:
        return jsonify({'error': 'No file parameter in request'}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400

    filename = secure_filename(file.filename)
    if not allowed_file(filename):
        return jsonify({'error': 'Invalid file format. Only .csv files are supported.'}), 400

    # Validate against expected file names
    expected_names = [ef.file_name.lower() for ef in p.expected_files]
    if filename.lower() not in expected_names:
        return jsonify({
            'error': f"Filename '{filename}' does not match any expected file names for this pipeline. Expected: {', '.join(expected_names)}"
        }), 400

    pipeline_dir = os.path.join(current_app.config['UPLOAD_FOLDER'], str(pipeline_id))
    os.makedirs(pipeline_dir, exist_ok=True)
    file_path = os.path.join(pipeline_dir, filename)

    # Save file
    file.save(file_path)

    # Validate size and non-emptiness
    file_size = os.path.getsize(file_path)
    if file_size == 0:
        os.remove(file_path)
        return jsonify({'error': 'Uploaded file is empty (0 bytes)'}), 400

    # Parse and inspect with Pandas
    try:
        df, encoding = read_csv(file_path)
        if df is None or df.empty:
            return jsonify({'error': 'Uploaded file contains no valid rows or columns'}), 400
    except Exception as e:
        if os.path.exists(file_path):
            os.remove(file_path)
        return jsonify({'error': f"Failed to parse CSV file: {str(e)}"}), 400

    row_count = len(df)
    col_count = len(df.columns)

    # Check for existing upload record and overwrite / update
    existing_file = db_session.query(UploadedFile).filter_by(pipeline_id=pipeline_id, file_name=filename).first()
    if existing_file:
        existing_file.file_path = file_path
        existing_file.file_size = file_size
        existing_file.row_count = row_count
        existing_file.column_count = col_count
        existing_file.upload_status = 'UPLOADED'
        upload_record = existing_file
    else:
        upload_record = UploadedFile(
            pipeline_id=pipeline_id,
            file_name=filename,
            file_path=file_path,
            file_size=file_size,
            row_count=row_count,
            column_count=col_count,
            upload_status='UPLOADED'
        )
        db_session.add(upload_record)

    db_session.flush()

    # Store dataset column metadata
    db_session.query(DatasetColumn).filter_by(uploaded_file_id=upload_record.id).delete()
    for col in df.columns:
        col_series = df[col].dropna()
        samples = col_series.head(3).astype(str).tolist() if not col_series.empty else []
        db_session.add(DatasetColumn(
            uploaded_file_id=upload_record.id,
            column_name=str(col),
            data_type=str(df[col].dtype),
            sample_values=samples
        ))

    db_session.commit()

    # Publish Kafka event & check completeness
    publish_upload_event(p.id, p.name, filename, file_path)

    return jsonify({
        'message': f"File '{filename}' uploaded successfully",
        'file': {
            'id': upload_record.id,
            'file_name': filename,
            'file_size': file_size,
            'row_count': row_count,
            'column_count': col_count,
            'encoding': encoding,
            'status': upload_record.upload_status
        }
    }), 201

@api_bp.route('/pipelines/<int:pipeline_id>/files', methods=['GET'])
def list_pipeline_files(pipeline_id):
    """List uploaded files for a pipeline."""
    files = db_session.query(UploadedFile).filter_by(pipeline_id=pipeline_id).all()
    result = [{
        'id': f.id,
        'file_name': f.file_name,
        'file_size': f.file_size,
        'row_count': f.row_count,
        'column_count': f.column_count,
        'upload_status': f.upload_status,
        'uploaded_at': f.uploaded_at.isoformat()
    } for f in files]
    return jsonify({'files': result})

@api_bp.route('/pipelines/<int:pipeline_id>/status', methods=['GET'])
def get_pipeline_status(pipeline_id):
    """Get live pipeline execution status, current stage, and stage history."""
    p = db_session.query(Pipeline).get(pipeline_id)
    if not p:
        return jsonify({'error': 'Pipeline not found'}), 404

    latest_run = db_session.query(PipelineRun).filter_by(pipeline_id=p.id).order_by(PipelineRun.started_at.desc()).first()
    
    stages = []
    if latest_run:
        stage_objs = db_session.query(PipelineRunStage).filter_by(run_id=latest_run.id).order_by(PipelineRunStage.id.asc()).all()
        stages = [{
            'stage_name': s.stage_name,
            'status': s.status,
            'started_at': s.started_at.isoformat() if s.started_at else None,
            'completed_at': s.completed_at.isoformat() if s.completed_at else None,
            'error_message': s.error_message
        } for s in stage_objs]

    return jsonify({
        'pipeline_id': p.id,
        'pipeline_name': p.name,
        'status': p.status,
        'run': {
            'id': latest_run.id,
            'status': latest_run.status,
            'current_stage': latest_run.current_stage,
            'started_at': latest_run.started_at.isoformat(),
            'completed_at': latest_run.completed_at.isoformat() if latest_run.completed_at else None,
            'records_processed': latest_run.records_processed,
            'error_message': latest_run.error_message,
            'stages': stages
        } if latest_run else None
    })

@api_bp.route('/pipelines/<int:pipeline_id>/quality', methods=['GET'])
def get_pipeline_quality(pipeline_id):
    """Get data quality metrics and reports for the latest run of a pipeline."""
    p = db_session.query(Pipeline).get(pipeline_id)
    if not p:
        return jsonify({'error': 'Pipeline not found'}), 404

    latest_run = db_session.query(PipelineRun).filter_by(pipeline_id=p.id, status='SUCCESS').order_by(PipelineRun.started_at.desc()).first()
    if not latest_run:
        # Check any run
        latest_run = db_session.query(PipelineRun).filter_by(pipeline_id=p.id).order_by(PipelineRun.started_at.desc()).first()

    if not latest_run:
        return jsonify({'quality': None, 'message': 'No pipeline run completed yet'})

    quality_records = db_session.query(DataQualityResult).filter_by(run_id=latest_run.id).all()
    
    reports = []
    total_rows = 0
    clean_rows = 0
    missing_vals = 0
    dup_rows = 0
    invalid_rows = 0

    for q in quality_records:
        total_rows += q.total_rows
        clean_rows += q.clean_rows
        missing_vals += q.missing_values
        dup_rows += q.duplicate_rows
        invalid_rows += q.invalid_rows

        reports.append({
            'file_name': q.file_name,
            'total_rows': q.total_rows,
            'clean_rows': q.clean_rows,
            'duplicate_rows': q.duplicate_rows,
            'missing_values': q.missing_values,
            'invalid_rows': q.invalid_rows,
            'quality_score': float(q.quality_score)
        })

    overall_score = round((clean_rows / total_rows * 100), 2) if total_rows > 0 else 100.0

    return jsonify({
        'quality': {
            'run_id': latest_run.id,
            'overall_quality_score': overall_score,
            'total_rows': total_rows,
            'clean_rows': clean_rows,
            'missing_values': missing_vals,
            'duplicate_rows': dup_rows,
            'invalid_rows': invalid_rows,
            'file_reports': reports
        }
    })

@api_bp.route('/pipelines/<int:pipeline_id>/relationships', methods=['GET'])
def get_pipeline_relationships(pipeline_id):
    """Get candidate relationships detected across pipeline files."""
    rels = db_session.query(DetectedRelationship).filter_by(pipeline_id=pipeline_id).all()
    result = [{
        'id': r.id,
        'source_file': r.source_file,
        'source_column': r.source_column,
        'target_file': r.target_file,
        'target_column': r.target_column,
        'confidence_score': float(r.confidence_score),
        'confirmed': r.confirmed
    } for r in rels]
    return jsonify({'relationships': result})

@api_bp.route('/pipelines/<int:pipeline_id>/relationships/confirm', methods=['POST'])
def confirm_relationship(pipeline_id):
    """Confirm or toggle relationship processing mode."""
    p = db_session.query(Pipeline).get(pipeline_id)
    if not p:
        return jsonify({'error': 'Pipeline not found'}), 404

    data = request.get_json() or {}
    relationship_id = data.get('relationship_id')
    confirmed = data.get('confirmed', True)

    if relationship_id:
        rel = db_session.query(DetectedRelationship).get(relationship_id)
        if rel and rel.pipeline_id == pipeline_id:
            rel.confirmed = confirmed
            db_session.commit()

    # Set pipeline mode
    p.transformation_mode = 'RELATIONSHIP_JOIN' if confirmed else 'INDEPENDENT'
    db_session.commit()

    return jsonify({
        'message': f"Pipeline transformation mode updated to {p.transformation_mode}",
        'transformation_mode': p.transformation_mode
    })

@api_bp.route('/pipelines/<int:pipeline_id>/runs', methods=['GET'])
def get_pipeline_runs(pipeline_id):
    """Get history of execution runs for a pipeline."""
    runs = db_session.query(PipelineRun).filter_by(pipeline_id=pipeline_id).order_by(PipelineRun.started_at.desc()).all()
    result = []
    for r in runs:
        duration_sec = None
        if r.started_at and r.completed_at:
            duration_sec = int((r.completed_at - r.started_at).total_seconds())

        result.append({
            'id': r.id,
            'status': r.status,
            'current_stage': r.current_stage,
            'started_at': r.started_at.isoformat(),
            'completed_at': r.completed_at.isoformat() if r.completed_at else None,
            'duration_seconds': duration_sec,
            'files_processed': r.files_processed,
            'records_processed': r.records_processed,
            'error_message': r.error_message
        })
    return jsonify({'runs': result})

@api_bp.route('/pipelines/<int:pipeline_id>/retry', methods=['POST'])
def retry_pipeline(pipeline_id):
    """Manually re-trigger pipeline ETL execution."""
    p = db_session.query(Pipeline).get(pipeline_id)
    if not p:
        return jsonify({'error': 'Pipeline not found'}), 404

    uploaded = db_session.query(UploadedFile).filter_by(pipeline_id=pipeline_id).all()
    if len(uploaded) < p.expected_file_count:
        return jsonify({
            'error': f"Cannot retry pipeline. Only {len(uploaded)}/{p.expected_file_count} files uploaded."
        }), 400

    file_paths = [u.file_path for u in uploaded]

    p.status = 'READY'
    db_session.commit()

    # Create new run
    run = PipelineRun(pipeline_id=p.id, status='RUNNING', current_stage='check_required_files')
    db_session.add(run)
    db_session.commit()

    trigger_airflow_or_run_etl(p.id, file_paths, current_app.config['DATABASE_URL'], p.transformation_mode, run.id)

    return jsonify({
        'message': 'Pipeline retry initiated successfully',
        'run_id': run.id
    })

@api_bp.route('/datasets', methods=['GET'])
def list_datasets():
    """List all dynamically created processed PostgreSQL tables."""
    try:
        insp = inspect(engine)
        all_tables = insp.get_table_names()
        dynamic_tables = [t for t in all_tables if t.startswith('pipeline_') and not t in [
            'pipelines', 'pipeline_expected_files', 'uploaded_files', 'dataset_columns',
            'pipeline_runs', 'pipeline_run_stages', 'data_quality_results', 'detected_relationships'
        ]]
        
        result = []
        for t in dynamic_tables:
            with engine.connect() as conn:
                count_res = conn.execute(text(f'SELECT COUNT(*) FROM "{t}"')).fetchone()
                cnt = count_res[0] if count_res else 0
            result.append({
                'table_name': t,
                'record_count': cnt
            })

        return jsonify({'datasets': result})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@api_bp.route('/datasets/<string:table_name>', methods=['GET'])
def get_dataset_data(table_name):
    """Query records from a dynamic table with pagination, search, and sorting."""
    # Sanitize table name to prevent SQL injection
    clean_table = re.sub(r'[^\w]', '_', table_name).lower()
    
    insp = inspect(engine)
    if clean_table not in insp.get_table_names():
        return jsonify({'error': f"Table '{table_name}' does not exist"}), 404

    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 25, type=int)
    search = request.args.get('search', '').strip()
    sort_by = request.args.get('sort_by', 'id').strip()
    order = request.args.get('order', 'asc').strip().lower()

    offset = (page - 1) * per_page

    with engine.connect() as conn:
        # Get columns
        columns_info = insp.get_columns(clean_table)
        col_names = [c['name'] for c in columns_info]

        where_clause = ""
        params = {}
        if search:
            # Build text search across columns
            search_conditions = [f'"{c}"::text ILIKE :search' for c in col_names if c != 'id']
            if search_conditions:
                where_clause = " WHERE " + " OR ".join(search_conditions)
                params['search'] = f"%{search}%"

        # Count total
        count_sql = f'SELECT COUNT(*) FROM "{clean_table}"{where_clause}'
        total_records = conn.execute(text(count_sql), params).fetchone()[0]

        # Fetch page data
        safe_sort = sort_by if sort_by in col_names else 'id'
        safe_order = 'DESC' if order == 'desc' else 'ASC'
        
        data_sql = f'SELECT * FROM "{clean_table}"{where_clause} ORDER BY "{safe_sort}" {safe_order} LIMIT {per_page} OFFSET {offset}'
        rows = conn.execute(text(data_sql), params).fetchall()

        records = [dict(zip(col_names, r)) for r in rows]

    return jsonify({
        'table_name': clean_table,
        'columns': col_names,
        'total_records': total_records,
        'page': page,
        'per_page': per_page,
        'total_pages': (total_records + per_page - 1) // per_page if per_page > 0 else 1,
        'records': records
    })

@api_bp.route('/datasets/<string:table_name>/download', methods=['GET'])
def download_dataset_csv(table_name):
    """Download processed dataset as a CSV file."""
    clean_table = re.sub(r'[^\w]', '_', table_name).lower()
    insp = inspect(engine)
    if clean_table not in insp.get_table_names():
        return jsonify({'error': f"Table '{table_name}' does not exist"}), 404

    df = pd.read_sql_table(clean_table, engine)
    
    tmp_path = os.path.join(current_app.config['UPLOAD_FOLDER'], f"{clean_table}.csv")
    df.to_csv(tmp_path, index=False)

    return send_file(tmp_path, as_attachment=True, download_name=f"{clean_table}.csv", mimetype='text/csv')

@api_bp.route('/csv-transform', methods=['POST'])
def csv_transform():
    """
    Standalone CSV upload + clean + transform endpoint.
    Accepts a CSV file, applies data cleaning and transformation,
    saves the cleaned output, and returns a session_id for download.
    """
    import uuid, io
    from datetime import datetime

    if 'file' not in request.files:
        return jsonify({'error': 'No file parameter in request'}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400

    filename = secure_filename(file.filename)
    if not allowed_file(filename):
        return jsonify({'error': 'Only .csv files are supported'}), 400

    # Read options from form data
    options = {
        'drop_duplicates': request.form.get('drop_duplicates', 'true').lower() == 'true',
        'fill_missing': request.form.get('fill_missing', 'true').lower() == 'true',
        'missing_strategy': request.form.get('missing_strategy', 'mean'),  # mean / median / mode / drop / empty
        'strip_whitespace': request.form.get('strip_whitespace', 'true').lower() == 'true',
        'standardize_columns': request.form.get('standardize_columns', 'true').lower() == 'true',
        'convert_types': request.form.get('convert_types', 'true').lower() == 'true',
        'remove_outliers': request.form.get('remove_outliers', 'false').lower() == 'true',
    }

    try:
        content = file.read()
        # Try multiple encodings
        for enc in ('utf-8', 'latin-1', 'cp1252'):
            try:
                df = pd.read_csv(io.BytesIO(content), encoding=enc)
                break
            except Exception:
                continue
        else:
            return jsonify({'error': 'Unable to parse CSV with any supported encoding'}), 400
    except Exception as e:
        return jsonify({'error': f'Failed to read CSV: {str(e)}'}), 400

    if df is None or df.empty:
        return jsonify({'error': 'CSV file contains no data'}), 400

    # ---- Track transformation stats ----
    original_rows = len(df)
    original_cols = len(df.columns)
    report = []

    # 1. Standardize column names
    if options['standardize_columns']:
        old_cols = list(df.columns)
        df.columns = (
            df.columns.str.strip()
                      .str.lower()
                      .str.replace(r'\s+', '_', regex=True)
                      .str.replace(r'[^\w]', '_', regex=True)
                      .str.replace(r'__+', '_', regex=True)
                      .str.strip('_')
        )
        renamed = [(o, n) for o, n in zip(old_cols, df.columns) if o != n]
        if renamed:
            report.append({'step': 'Standardize Column Names', 'detail': f'{len(renamed)} columns renamed', 'icon': 'columns'})

    # 2. Strip whitespace from string columns
    if options['strip_whitespace']:
        str_cols = df.select_dtypes(include='object').columns
        for col in str_cols:
            df[col] = df[col].astype(str).str.strip()
            df[col] = df[col].replace('nan', pd.NA)
        if len(str_cols) > 0:
            report.append({'step': 'Strip Whitespace', 'detail': f'Trimmed {len(str_cols)} text columns', 'icon': 'trim'})

    # 3. Convert numeric types
    if options['convert_types']:
        converted = 0
        for col in df.columns:
            if df[col].dtype == object:
                try:
                    df[col] = pd.to_numeric(df[col], errors='raise')
                    converted += 1
                except Exception:
                    try:
                        df[col] = pd.to_datetime(df[col], errors='raise', infer_datetime_format=True)
                        converted += 1
                    except Exception:
                        pass
        if converted:
            report.append({'step': 'Type Conversion', 'detail': f'{converted} columns auto-converted to numeric/datetime', 'icon': 'types'})

    # 4. Handle missing values
    missing_before = int(df.isnull().sum().sum())
    if options['fill_missing'] and missing_before > 0:
        strategy = options['missing_strategy']
        num_cols = df.select_dtypes(include='number').columns
        cat_cols = df.select_dtypes(exclude='number').columns

        if strategy == 'drop':
            before = len(df)
            df.dropna(inplace=True)
            dropped = before - len(df)
            report.append({'step': 'Drop Missing Rows', 'detail': f'{dropped} rows with nulls removed', 'icon': 'nulls'})
        elif strategy == 'mean':
            df[num_cols] = df[num_cols].fillna(df[num_cols].mean())
            df[cat_cols] = df[cat_cols].fillna('')
            report.append({'step': 'Fill Missing (Mean)', 'detail': f'{missing_before} null values filled with column mean for numeric, empty string for text', 'icon': 'nulls'})
        elif strategy == 'median':
            df[num_cols] = df[num_cols].fillna(df[num_cols].median())
            df[cat_cols] = df[cat_cols].fillna('')
            report.append({'step': 'Fill Missing (Median)', 'detail': f'{missing_before} null values filled with column median', 'icon': 'nulls'})
        elif strategy == 'mode':
            for col in df.columns:
                mode_val = df[col].mode()
                if not mode_val.empty:
                    df[col] = df[col].fillna(mode_val[0])
            report.append({'step': 'Fill Missing (Mode)', 'detail': f'{missing_before} null values filled with column mode', 'icon': 'nulls'})
        else:
            df.fillna('', inplace=True)
            report.append({'step': 'Fill Missing (Empty)', 'detail': f'{missing_before} null values replaced with empty string', 'icon': 'nulls'})

    # 5. Remove duplicates
    dup_count = 0
    if options['drop_duplicates']:
        dup_count = int(df.duplicated().sum())
        if dup_count > 0:
            df.drop_duplicates(inplace=True)
            report.append({'step': 'Remove Duplicates', 'detail': f'{dup_count} duplicate rows removed', 'icon': 'duplicates'})

    # 6. Remove outliers (IQR method on numeric columns)
    outlier_rows_removed = 0
    if options['remove_outliers']:
        num_cols = df.select_dtypes(include='number').columns
        before = len(df)
        for col in num_cols:
            Q1 = df[col].quantile(0.25)
            Q3 = df[col].quantile(0.75)
            IQR = Q3 - Q1
            if IQR > 0:
                df = df[(df[col] >= Q1 - 1.5 * IQR) & (df[col] <= Q3 + 1.5 * IQR)]
        outlier_rows_removed = before - len(df)
        if outlier_rows_removed > 0:
            report.append({'step': 'Remove Outliers (IQR)', 'detail': f'{outlier_rows_removed} outlier rows removed', 'icon': 'outliers'})

    # Reset index after cleaning
    df.reset_index(drop=True, inplace=True)

    # ---- Save cleaned CSV ----
    session_id = str(uuid.uuid4())
    cleaned_dir = os.path.join(current_app.config['UPLOAD_FOLDER'], 'cleaned')
    os.makedirs(cleaned_dir, exist_ok=True)
    cleaned_filename = f"cleaned_{session_id}_{filename}"
    cleaned_path = os.path.join(cleaned_dir, cleaned_filename)
    df.to_csv(cleaned_path, index=False)

    # ---- Build column stats ----
    col_stats = []
    for col in df.columns:
        series = df[col]
        stat = {
            'name': col,
            'dtype': str(series.dtype),
            'null_count': int(series.isnull().sum()),
            'unique_count': int(series.nunique()),
            'sample': series.dropna().head(3).astype(str).tolist()
        }
        if pd.api.types.is_numeric_dtype(series):
            stat['min'] = round(float(series.min()), 4) if not series.empty else None
            stat['max'] = round(float(series.max()), 4) if not series.empty else None
            stat['mean'] = round(float(series.mean()), 4) if not series.empty else None
        col_stats.append(stat)

    return jsonify({
        'session_id': session_id,
        'original_filename': filename,
        'cleaned_filename': cleaned_filename,
        'stats': {
            'original_rows': original_rows,
            'original_cols': original_cols,
            'cleaned_rows': len(df),
            'cleaned_cols': len(df.columns),
            'rows_removed': original_rows - len(df),
            'missing_values_found': missing_before,
            'duplicates_removed': dup_count,
            'outliers_removed': outlier_rows_removed
        },
        'transformation_report': report,
        'columns': col_stats,
        'preview': df.head(10).astype(str).to_dict(orient='records')
    })


@api_bp.route('/csv-transform/<string:session_id>/download', methods=['GET'])
def csv_transform_download(session_id):
    """Download a cleaned CSV file by session_id."""
    if not re.match(r'^[a-f0-9\-]{36}$', session_id):
        return jsonify({'error': 'Invalid session ID'}), 400

    cleaned_dir = os.path.join(current_app.config['UPLOAD_FOLDER'], 'cleaned')
    # Find file starting with cleaned_{session_id}_
    if not os.path.exists(cleaned_dir):
        return jsonify({'error': 'No cleaned files directory found'}), 404

    matches = [f for f in os.listdir(cleaned_dir) if f.startswith(f'cleaned_{session_id}_')]
    if not matches:
        return jsonify({'error': 'Cleaned file not found or expired'}), 404

    file_path = os.path.join(cleaned_dir, matches[0])
    # Extract the original filename from the saved name
    orig_name = matches[0].replace(f'cleaned_{session_id}_', 'cleaned_')
    return send_file(file_path, as_attachment=True, download_name=orig_name, mimetype='text/csv')


@api_bp.route('/dashboard/stats', methods=['GET'])
def get_dashboard_stats():
    """Get rich dashboard metrics for business-grade overview."""
    # ── Core KPIs ──────────────────────────────────────────────
    total_pipelines = db_session.query(Pipeline).count()
    waiting_pipelines = db_session.query(Pipeline).filter_by(status='WAITING_FOR_FILES').count()
    running_pipelines = db_session.query(Pipeline).filter(
        Pipeline.status.in_(['READY', 'RUNNING', 'VALIDATING', 'PROCESSING', 'LOADING'])
    ).count()
    success_runs = db_session.query(PipelineRun).filter_by(status='SUCCESS').count()
    failed_runs  = db_session.query(PipelineRun).filter_by(status='FAILED').count()
    total_runs   = db_session.query(PipelineRun).count()
    total_files  = db_session.query(UploadedFile).count()

    # Success rate
    success_rate = round((success_runs / total_runs * 100), 1) if total_runs > 0 else 0.0

    # Total records processed
    records_res   = db_session.query(PipelineRun.records_processed).filter_by(status='SUCCESS').all()
    total_records = sum([r[0] for r in records_res if r[0]])

    # Average quality score
    quality_res = db_session.query(DataQualityResult.quality_score).all()
    avg_quality = round(sum([float(q[0]) for q in quality_res]) / len(quality_res), 2) if quality_res else 100.0

    # Total rows cleaned / removed / duplicate / missing
    total_clean_rows   = sum(q.clean_rows   for q in db_session.query(DataQualityResult).all())
    total_dup_rows     = sum(q.duplicate_rows  for q in db_session.query(DataQualityResult).all())
    total_missing      = sum(q.missing_values  for q in db_session.query(DataQualityResult).all())
    total_invalid      = sum(q.invalid_rows    for q in db_session.query(DataQualityResult).all())
    total_raw_rows     = sum(q.total_rows      for q in db_session.query(DataQualityResult).all())

    # ── Recent Runs (last 6) ───────────────────────────────────
    recent_runs_q = (
        db_session.query(PipelineRun, Pipeline.name)
        .join(Pipeline, PipelineRun.pipeline_id == Pipeline.id)
        .order_by(PipelineRun.started_at.desc())
        .limit(6)
        .all()
    )
    recent_runs = []
    for run, pipeline_name in recent_runs_q:
        duration = None
        if run.started_at and run.completed_at:
            duration = int((run.completed_at - run.started_at).total_seconds())
        recent_runs.append({
            'run_id':        run.id,
            'pipeline_name': pipeline_name,
            'status':        run.status,
            'started_at':    run.started_at.isoformat(),
            'completed_at':  run.completed_at.isoformat() if run.completed_at else None,
            'duration_sec':  duration,
            'records':       run.records_processed or 0,
            'error_message': run.error_message
        })

    # ── Per-Pipeline Quality Scores ────────────────────────────
    pipelines_all = db_session.query(Pipeline).order_by(Pipeline.created_at.desc()).all()
    pipeline_quality = []
    for p in pipelines_all:
        # Get latest successful run quality
        latest_run = (
            db_session.query(PipelineRun)
            .filter_by(pipeline_id=p.id, status='SUCCESS')
            .order_by(PipelineRun.started_at.desc())
            .first()
        )
        score = None
        clean_rows = 0
        total_rows = 0
        if latest_run:
            qrs = db_session.query(DataQualityResult).filter_by(run_id=latest_run.id).all()
            if qrs:
                score = round(sum(float(q.quality_score) for q in qrs) / len(qrs), 1)
                clean_rows = sum(q.clean_rows for q in qrs)
                total_rows = sum(q.total_rows for q in qrs)
        pipeline_quality.append({
            'pipeline_id':   p.id,
            'pipeline_name': p.name,
            'status':        p.status,
            'quality_score': score,
            'clean_rows':    clean_rows,
            'total_rows':    total_rows,
            'run_count':     len(p.runs),
            'file_count':    len(p.uploaded_files),
            'updated_at':    p.updated_at.isoformat()
        })

    # ── Recent Activity Feed (last 8 events) ───────────────────
    activity = []
    # Recent uploads
    recent_uploads = (
        db_session.query(UploadedFile, Pipeline.name)
        .join(Pipeline, UploadedFile.pipeline_id == Pipeline.id)
        .order_by(UploadedFile.uploaded_at.desc())
        .limit(4).all()
    )
    for uf, pname in recent_uploads:
        activity.append({
            'type':    'upload',
            'message': f"'{uf.file_name}' uploaded to pipeline '{pname}'",
            'detail':  f"{uf.row_count} rows · {round(uf.file_size/1024,1)} KB",
            'time':    uf.uploaded_at.isoformat(),
            'status':  'success'
        })
    # Recent run completions
    recent_complete = (
        db_session.query(PipelineRun, Pipeline.name)
        .join(Pipeline, PipelineRun.pipeline_id == Pipeline.id)
        .filter(PipelineRun.status.in_(['SUCCESS', 'FAILED']))
        .order_by(PipelineRun.completed_at.desc())
        .limit(4).all()
    )
    for run, pname in recent_complete:
        activity.append({
            'type':    'run',
            'message': f"Pipeline '{pname}' {run.status.lower()}",
            'detail':  f"{run.records_processed or 0} records processed",
            'time':    run.completed_at.isoformat() if run.completed_at else run.started_at.isoformat(),
            'status':  'success' if run.status == 'SUCCESS' else 'error'
        })
    # Sort combined activity by time desc, take latest 8
    activity.sort(key=lambda x: x['time'], reverse=True)
    activity = activity[:8]

    return jsonify({
        # KPIs
        'total_pipelines':       total_pipelines,
        'waiting_pipelines':     waiting_pipelines,
        'running_pipelines':     running_pipelines,
        'success_runs':          success_runs,
        'failed_runs':           failed_runs,
        'total_runs':            total_runs,
        'success_rate':          success_rate,
        'total_files_uploaded':  total_files,
        'total_records_processed': total_records,
        'average_quality_score': avg_quality,
        # Data quality breakdown
        'data_issues': {
            'total_raw_rows':   total_raw_rows,
            'total_clean_rows': total_clean_rows,
            'duplicate_rows':   total_dup_rows,
            'missing_values':   total_missing,
            'invalid_rows':     total_invalid,
        },
        # Detailed lists
        'recent_runs':      recent_runs,
        'pipeline_quality': pipeline_quality,
        'activity_feed':    activity,
    })
