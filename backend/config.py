import os

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DB_PATH = os.path.join(BASE_DIR, 'datapipeline.db')

class Config:
    SECRET_KEY = os.getenv('SECRET_KEY', 'smart_data_pipeline_secret_key_2026')
    DATABASE_URL = os.getenv('DATABASE_URL', f'sqlite:///{DB_PATH}')
    SQLALCHEMY_DATABASE_URI = DATABASE_URL
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    UPLOAD_FOLDER = os.path.abspath(os.getenv('UPLOAD_FOLDER', os.path.join(os.path.dirname(__file__), 'uploads')))
    MAX_CONTENT_LENGTH = 100 * 1024 * 1024  # 100MB max file size
    KAFKA_BOOTSTRAP_SERVERS = os.getenv('KAFKA_BOOTSTRAP_SERVERS', 'localhost:9092')
    AIRFLOW_URL = os.getenv('AIRFLOW_URL', 'http://localhost:8080')

