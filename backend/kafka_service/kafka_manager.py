import os
import json
import time
import threading
from datetime import datetime
from sqlalchemy import create_engine, text

KAFKA_BOOTSTRAP_SERVERS = os.getenv('KAFKA_BOOTSTRAP_SERVERS', 'localhost:9092')
KAFKA_TOPIC = 'dataset_upload_events'

_producer = None

def get_kafka_producer():
    """Initializes Kafka producer with graceful fallback if broker is offline."""
    global _producer
    if _producer is not None:
        return _producer
    try:
        from kafka import KafkaProducer
        _producer = KafkaProducer(
            bootstrap_servers=KAFKA_BOOTSTRAP_SERVERS,
            value_serializer=lambda v: json.dumps(v).encode('utf-8'),
            request_timeout_ms=3000
        )
        print(f"Connected to Kafka Broker at {KAFKA_BOOTSTRAP_SERVERS}")
        return _producer
    except Exception as e:
        print(f"Kafka Producer connection info: Broker at {KAFKA_BOOTSTRAP_SERVERS} unavailable ({e}). Using direct event trigger.")
        return None

def publish_upload_event(pipeline_id, pipeline_name, file_name, file_path):
    """Publishes DATASET_UPLOADED event to Kafka and executes completeness check."""
    payload = {
        'pipeline_id': pipeline_id,
        'pipeline_name': pipeline_name,
        'file_name': file_name,
        'file_path': file_path,
        'event_type': 'DATASET_UPLOADED',
        'timestamp': datetime.utcnow().isoformat()
    }
    
    producer = get_kafka_producer()
    if producer:
        try:
            producer.send(KAFKA_TOPIC, payload)
            producer.flush()
            print(f"[Kafka Event Published] Topic={KAFKA_TOPIC}: {payload}")
        except Exception as e:
            print(f"Failed to publish to Kafka: {e}")
            
    # Always invoke completeness check synchronously / in-process as fallback
    check_pipeline_file_completeness(pipeline_id)

def check_pipeline_file_completeness(pipeline_id):
    """
    Generic File Completeness Logic:
    1. Query expected files for pipeline_id.
    2. Query uploaded files for pipeline_id.
    3. If all expected files uploaded -> update status to READY -> Trigger Airflow / ETL.
    """
    BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    DB_PATH = os.path.join(BASE_DIR, 'datapipeline.db')
    db_url = os.getenv('DATABASE_URL', f'sqlite:///{DB_PATH}')
    engine = create_engine(db_url)
    
    with engine.begin() as conn:
        # Get expected files
        expected_res = conn.execute(text("""
            SELECT file_name FROM pipeline_expected_files WHERE pipeline_id = :pid
        """), {'pid': pipeline_id}).fetchall()
        expected_files = set(r[0].strip().lower() for r in expected_res)

        # Get uploaded files
        uploaded_res = conn.execute(text("""
            SELECT file_name, file_path FROM uploaded_files WHERE pipeline_id = :pid
        """), {'pid': pipeline_id}).fetchall()
        uploaded_dict = {r[0].strip().lower(): r[1] for r in uploaded_res}
        uploaded_files = set(uploaded_dict.keys())

        pipeline_res = conn.execute(text("""
            SELECT name, transformation_mode FROM pipelines WHERE id = :pid
        """), {'pid': pipeline_id}).fetchone()
        
        if not pipeline_res:
            return

        pipeline_name, t_mode = pipeline_res[0], pipeline_res[1]

        missing_files = expected_files - uploaded_files
        
        print(f"[Completeness Check] Pipeline ID={pipeline_id} ({pipeline_name}): {len(uploaded_files)}/{len(expected_files)} files uploaded.")
        if missing_files:
            print(f"  Missing files: {missing_files}")
            conn.execute(text("""
                UPDATE pipelines SET status = 'WAITING_FOR_FILES', updated_at = CURRENT_TIMESTAMP WHERE id = :pid
            """), {'pid': pipeline_id})
        else:
            print(f"  Status: ALL REQUIRED FILES PRESENT -> READY! Triggering Airflow / direct ETL execution...")
            conn.execute(text("""
                UPDATE pipelines SET status = 'READY', updated_at = CURRENT_TIMESTAMP WHERE id = :pid
            """), {'pid': pipeline_id})
            
            # Create a new pipeline run log cleanly without RETURNING clause syntax errors
            conn.execute(text("""
                INSERT INTO pipeline_runs (pipeline_id, status, current_stage, started_at)
                VALUES (:pid, 'RUNNING', 'check_required_files', CURRENT_TIMESTAMP)
            """), {'pid': pipeline_id})

            run_res = conn.execute(text("""
                SELECT id FROM pipeline_runs WHERE pipeline_id = :pid ORDER BY id DESC LIMIT 1
            """), {'pid': pipeline_id}).fetchone()
            
            run_id = run_res[0] if run_res else None

            # Attempt triggering via Airflow REST API or asynchronous background ETL thread
            trigger_airflow_or_run_etl(pipeline_id, list(uploaded_dict.values()), db_url, t_mode, run_id)

def trigger_airflow_or_run_etl(pipeline_id, file_paths, db_url, t_mode, run_id):
    """Triggers Airflow REST API if available, else executes ETL in background thread."""
    airflow_url = os.getenv('AIRFLOW_URL', 'http://localhost:8080')
    import requests
    
    try:
        url = f"{airflow_url}/api/v1/dags/smart_dynamic_data_pipeline/dagRuns"
        resp = requests.post(url, json={
            'conf': {'pipeline_id': pipeline_id, 'run_id': run_id}
        }, auth=('admin', 'admin'), timeout=2)
        if resp.status_code in [200, 201]:
            print(f"Successfully triggered Airflow DAG for pipeline_id={pipeline_id}")
            return
    except Exception:
        print("Airflow REST API unavailable or running standalone. Falling back to direct ETL engine execution.")

    # Execute direct in background thread so API call returns immediately
    def _worker():
        from etl.orchestrator import run_pipeline_etl
        run_pipeline_etl(pipeline_id, file_paths, db_url, t_mode, run_id=run_id)

    threading.Thread(target=_worker, daemon=True).start()

def start_kafka_consumer():
    """Background listener for Kafka topic dataset_upload_events."""
    def _consumer_loop():
        try:
            from kafka import KafkaConsumer
            consumer = KafkaConsumer(
                KAFKA_TOPIC,
                bootstrap_servers=KAFKA_BOOTSTRAP_SERVERS,
                group_id='pipeline_completeness_group',
                value_deserializer=lambda m: json.loads(m.decode('utf-8')),
                auto_offset_reset='earliest'
            )
            print(f"Kafka Consumer started listening on topic '{KAFKA_TOPIC}'...")
            for msg in consumer:
                data = msg.value
                pid = data.get('pipeline_id')
                if pid:
                    print(f"[Kafka Consumer Received Event] Pipeline ID={pid}, File={data.get('file_name')}")
                    check_pipeline_file_completeness(pid)
        except Exception as e:
            print(f"Kafka Consumer stopped/unavailable: {e}")

    threading.Thread(target=_consumer_loop, daemon=True).start()
