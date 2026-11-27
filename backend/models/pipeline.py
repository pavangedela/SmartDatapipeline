from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, ForeignKey, Numeric, JSON, BigInteger
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()

class Pipeline(Base):
    __tablename__ = 'pipelines'

    id = Column(Integer, primary_key=True)
    name = Column(String(255), nullable=False, unique=True)
    description = Column(Text)
    expected_file_count = Column(Integer, nullable=False)
    transformation_mode = Column(String(50), default='INDEPENDENT')
    status = Column(String(50), default='WAITING_FOR_FILES')
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    expected_files = relationship('PipelineExpectedFile', backref='pipeline', cascade='all, delete-orphan')
    uploaded_files = relationship('UploadedFile', backref='pipeline', cascade='all, delete-orphan')
    runs = relationship('PipelineRun', backref='pipeline', cascade='all, delete-orphan')
    relationships = relationship('DetectedRelationship', backref='pipeline', cascade='all, delete-orphan')

class PipelineExpectedFile(Base):
    __tablename__ = 'pipeline_expected_files'

    id = Column(Integer, primary_key=True)
    pipeline_id = Column(Integer, ForeignKey('pipelines.id', ondelete='CASCADE'), nullable=False)
    file_name = Column(String(255), nullable=False)
    required = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class UploadedFile(Base):
    __tablename__ = 'uploaded_files'

    id = Column(Integer, primary_key=True)
    pipeline_id = Column(Integer, ForeignKey('pipelines.id', ondelete='CASCADE'), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(512), nullable=False)
    file_size = Column(BigInteger, nullable=False)
    row_count = Column(Integer, default=0)
    column_count = Column(Integer, default=0)
    upload_status = Column(String(50), default='UPLOADED')
    uploaded_at = Column(DateTime, default=datetime.utcnow)

    columns = relationship('DatasetColumn', backref='uploaded_file', cascade='all, delete-orphan')

class DatasetColumn(Base):
    __tablename__ = 'dataset_columns'

    id = Column(Integer, primary_key=True)
    uploaded_file_id = Column(Integer, ForeignKey('uploaded_files.id', ondelete='CASCADE'), nullable=False)
    column_name = Column(String(255), nullable=False)
    data_type = Column(String(100), nullable=False)
    nullable = Column(Boolean, default=True)
    sample_values = Column(JSON)
    created_at = Column(DateTime, default=datetime.utcnow)

class PipelineRun(Base):
    __tablename__ = 'pipeline_runs'

    id = Column(Integer, primary_key=True)
    pipeline_id = Column(Integer, ForeignKey('pipelines.id', ondelete='CASCADE'), nullable=False)
    status = Column(String(50), default='RUNNING')
    current_stage = Column(String(100), default='check_required_files')
    started_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime)
    files_processed = Column(Integer, default=0)
    records_processed = Column(Integer, default=0)
    error_message = Column(Text)

    stages = relationship('PipelineRunStage', backref='run', cascade='all, delete-orphan')
    quality_results = relationship('DataQualityResult', backref='run', cascade='all, delete-orphan')

class PipelineRunStage(Base):
    __tablename__ = 'pipeline_run_stages'

    id = Column(Integer, primary_key=True)
    run_id = Column(Integer, ForeignKey('pipeline_runs.id', ondelete='CASCADE'), nullable=False)
    stage_name = Column(String(100), nullable=False)
    status = Column(String(50), default='PENDING')
    started_at = Column(DateTime)
    completed_at = Column(DateTime)
    error_message = Column(Text)

class DataQualityResult(Base):
    __tablename__ = 'data_quality_results'

    id = Column(Integer, primary_key=True)
    run_id = Column(Integer, ForeignKey('pipeline_runs.id', ondelete='CASCADE'), nullable=False)
    uploaded_file_id = Column(Integer, ForeignKey('uploaded_files.id', ondelete='CASCADE'))
    file_name = Column(String(255), nullable=False)
    total_rows = Column(Integer, default=0)
    duplicate_rows = Column(Integer, default=0)
    missing_values = Column(Integer, default=0)
    invalid_rows = Column(Integer, default=0)
    clean_rows = Column(Integer, default=0)
    quality_score = Column(Numeric(5, 2), default=100.00)
    metrics_json = Column(JSON)
    created_at = Column(DateTime, default=datetime.utcnow)

class DetectedRelationship(Base):
    __tablename__ = 'detected_relationships'

    id = Column(Integer, primary_key=True)
    pipeline_id = Column(Integer, ForeignKey('pipelines.id', ondelete='CASCADE'), nullable=False)
    source_file = Column(String(255), nullable=False)
    source_column = Column(String(255), nullable=False)
    target_file = Column(String(255), nullable=False)
    target_column = Column(String(255), nullable=False)
    confidence_score = Column(Numeric(5, 2), default=0.0)
    confirmed = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
