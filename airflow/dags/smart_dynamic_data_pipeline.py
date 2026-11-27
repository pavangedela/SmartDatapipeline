"""
Smart Dynamic Data Pipeline - Airflow DAG
Domain-Agnostic, Event-Driven CSV Data Orchestrator
"""

from datetime import datetime, timedelta
import os
import sys

# Add root directory to python path for ETL imports
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))

from airflow import DAG
from airflow.operators.python import PythonOperator
from airflow.utils.dates import days_ago

default_args = {
    'owner': 'data_engineering_team',
    'depends_on_past': False,
    'email_on_failure': False,
    'email_on_retry': False,
    'retries': 1,
    'retry_delay': timedelta(seconds=30),
}

dag = DAG(
    'smart_dynamic_data_pipeline',
    default_args=default_args,
    description='Generic, Event-Driven Dynamic CSV Data Pipeline Orchestrator',
    schedule_interval=None,  # Triggered dynamically by Kafka consumer / REST API
    start_date=days_ago(1),
    catchup=False,
    tags=['dynamic', 'csv', 'event_driven', 'data_engineering'],
)

def execute_etl_stage(stage_name, **kwargs):
    """
    Executes specific stage or triggers the complete dynamic ETL orchestrator.
    Pipeline ID is passed dynamically via dag_run.conf['pipeline_id'].
    """
    dag_run = kwargs.get('dag_run')
    conf = dag_run.conf if dag_run else {}
    pipeline_id = conf.get('pipeline_id')
    run_id = conf.get('run_id')

    if not pipeline_id:
        raise ValueError("Missing 'pipeline_id' in Airflow DAG execution conf.")

    db_url = os.getenv('DATABASE_URL', 'postgresql://postgres:postgres@localhost:5432/datapipeline')
    
    # Import ORM / DB access to query expected uploaded files
    from sqlalchemy import create_engine, text
    engine = create_engine(db_url)
    
    with engine.connect() as conn:
        res = conn.execute(text("SELECT file_path FROM uploaded_files WHERE pipeline_id = :pid"), {'pid': pipeline_id}).fetchall()
        file_paths = [r[0] for r in res]
        
        mode_res = conn.execute(text("SELECT transformation_mode FROM pipelines WHERE id = :pid"), {'pid': pipeline_id}).fetchone()
        t_mode = mode_res[0] if mode_res else 'INDEPENDENT'

    if not file_paths:
        raise ValueError(f"No uploaded files found for pipeline_id={pipeline_id}")

    from etl.orchestrator import run_pipeline_etl
    
    print(f"Airflow Task Executing Stage [{stage_name}] for Pipeline ID={pipeline_id}")
    
    if stage_name == 'update_pipeline_status':
        # Execute master orchestrator run
        result = run_pipeline_etl(
            pipeline_id=pipeline_id,
            file_paths=file_paths,
            db_url=db_url,
            transformation_mode=t_mode,
            run_id=run_id
        )
        if result.get('status') != 'SUCCESS':
            raise Exception(f"Pipeline ETL failed: {result.get('error')}")

stage_names = [
    'check_required_files',
    'discover_csv_files',
    'extract_data',
    'validate_data',
    'profile_data',
    'clean_data',
    'transform_data',
    'load_data',
    'generate_quality_report',
    'update_pipeline_status'
]

tasks = []
for name in stage_names:
    t = PythonOperator(
        task_id=name,
        python_callable=execute_etl_stage,
        op_kwargs={'stage_name': name},
        dag=dag,
    )
    tasks.append(t)

# Chain 10 stages sequentially
for i in range(len(tasks) - 1):
    tasks[i] >> tasks[i + 1]
