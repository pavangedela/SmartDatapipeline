# Smart Data Pipeline Automation System

> **A Generic, Dynamic, Event-Driven CSV Data Pipeline Automation Platform**

---

## 📌 Executive Summary

The **Smart Data Pipeline Automation System** is an enterprise-grade Data Engineering platform designed to dynamically process **arbitrary CSV datasets** from any business domain. 

Unlike traditional pipelines that are hard-coded for specific business entities (e.g., customers, orders, or students), this platform is **100% configuration-driven**. It allows users to define custom pipelines with any number of expected CSV files, upload them in **any order**, and automatically trigger end-to-end Airflow ETL execution as soon as all required files arrive.

---

## 🏗️ Architecture & System Flow

```
┌──────────────┐      REST API     ┌────────────────────────┐
│  React UI    │ ────────────────► │       Flask API        │
└──────────────┘                   └───────────┬────────────┘
                                               │
                                               ▼
                              ┌──────────────────────────────────┐
                              │  File Storage + Postgres Meta    │
                              └────────────────┬─────────────────┘
                                               │
                                               ▼
                                   ┌──────────────────────┐
                                   │  Kafka Event Topic   │
                                   │ dataset_upload_events│
                                   └───────────┬──────────┘
                                               │
                                               ▼
                                   ┌──────────────────────┐
                                   │    Kafka Consumer    │
                                   └───────────┬──────────┘
                                               │ (Check Completeness)
                                 ┌─────────────┴─────────────┐
                                 │                           │
                        [Files Missing]             [All Files Present]
                         Status: WAITING               Status: READY
                                                             │
                                                             ▼
                                                    ┌──────────────────┐
                                                    │   Airflow DAG    │
                                                    └────────┬─────────┘
                                                             │
                                                             ▼
                                                    ┌──────────────────┐
                                                    │   Pandas ETL     │
                                                    │    (10 Stages)   │
                                                    └────────┬─────────┘
                                                             │
                                                             ▼
                                                    ┌──────────────────┐
                                                    │ Postgres Dynamic │
                                                    │  Dataset Tables  │
                                                    └──────────────────┘
```

---

## ⚡ Key Features

1. **Domain-Agnostic & Schema-Independent**: Accepts any number of CSV files, any column structure, and any business domain without source code modification.
2. **Event-Driven File Completeness Detection**:
   - Publishes `DATASET_UPLOADED` events to Apache Kafka.
   - Evaluates missing vs expected files.
   - Remains in `WAITING_FOR_FILES` until the final file arrives, then transitions to `READY` and triggers Apache Airflow automatically.
3. **10-Stage Dynamic Pandas ETL Engine**:
   - `check_required_files` → `discover_csv_files` → `extract_data` → `validate_data` → `profile_data` → `clean_data` → `transform_data` → `load_data` → `generate_quality_report` → `update_pipeline_status`.
4. **Data Quality Profiling & Scoring**:
   - Computes missing values, duplicate rows, clean rows, and quality percentage score `(Clean Rows / Total Rows) * 100`.
5. **Candidate Relationship Detector**:
   - Auto-detects potential primary/foreign key relationships across datasets based on column names (e.g., `student_id` or `product_id`) and value overlaps.
6. **Dual Transformation Modes**:
   - **Mode 1 (Independent Processing)**: Loads each dataset into an isolated dynamic table `pipeline_<id>_<slug>`.
   - **Mode 2 (Relationship-Based Processing)**: Automatically joins datasets with user-confirmed relationships.
7. **Modern React Dashboard**:
   - Dark mode / glassmorphism interface built with Vite, Axios, and Recharts.
   - Interactive data table browser with live search, sorting, pagination, and CSV download.

---

## 🛠️ Technology Stack

| Tier | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite, Javascript, Axios, Recharts, Lucide Icons, Vanilla CSS (Glassmorphism Design) |
| **Backend** | Python 3.11, Flask, Flask-CORS, SQLAlchemy, Werkzeug |
| **Database** | PostgreSQL 15, SQLite fallback |
| **Messaging** | Apache Kafka, Apache Zookeeper, `kafka-python-ng` |
| **Orchestration** | Apache Airflow 2.8 |
| **Data Engine** | Python 3, Pandas, NumPy, Chardet |
| **Containers** | Docker, Docker Compose |

---

## 📂 Project Structure

```
SmartDatapipeline/
├── frontend/                  # React 18 + Vite UI
│   ├── src/
│   │   ├── components/        # Sidebar, StatusBadge
│   │   ├── pages/             # Dashboard, CreatePipeline, UploadFiles, MyPipelines,
│   │   │                      # PipelineMonitor, DataQuality, ProcessedData, History, Relationships
│   │   ├── services/          # Axios API Client
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── package.json
│   ├── vite.config.js
│   └── Dockerfile
├── backend/                   # Flask REST API & Kafka Integration
│   ├── app.py                 # App entrypoint
│   ├── config.py              # App environment config
│   ├── db.py                  # Database engine & sessions
│   ├── models/                # SQLAlchemy ORM models
│   ├── routes/                # Flask REST Endpoints
│   ├── kafka_service/         # Kafka Producer, Consumer & Completeness logic
│   ├── uploads/               # Storage directory for uploaded CSVs
│   ├── requirements.txt
│   └── Dockerfile
├── etl/                       # Generic Pandas Data Engine
│   ├── extract.py             # Schema & encoding discovery
│   ├── validate.py            # DataFrame validation
│   ├── profile.py            # Null & duplicate statistical profiling
│   ├── clean.py              # Whitespace, type conversion & drop empty rows
│   ├── transform.py          # Mode 1 (Independent) & Mode 2 (Join)
│   ├── load.py               # Dynamic DDL creation & load into Postgres
│   ├── quality.py            # Quality score calculation
│   ├── relationship_detector.py # Candidate PK/FK linker
│   └── orchestrator.py       # Master 10-stage runner
├── airflow/                   # Apache Airflow Orchestration
│   ├── dags/
│   │   └── smart_dynamic_data_pipeline.py
│   └── Dockerfile
├── database/
│   └── init.sql               # PostgreSQL initial schema script
├── sample_data/               # Pre-populated test domain suites
│   ├── sales_domain/          # customers.csv, orders.csv, products.csv, payments.csv, inventory.csv
│   └── university_domain/     # students.csv, teachers.csv, attendance.csv, marks.csv
├── scripts/
│   └── test_pipeline.py       # Multi-domain automated test script
├── docker-compose.yml         # Container orchestration manifest
├── .env.example
├── .gitignore
└── README.md
```

---

## 🗄️ Database Metadata Design

The platform uses generic metadata tables to manage pipelines dynamically without assuming business schemas:

1. `pipelines`: Metadata for defined pipelines (`id`, `name`, `expected_file_count`, `transformation_mode`, `status`).
2. `pipeline_expected_files`: Expected filenames per pipeline (`pipeline_id`, `file_name`).
3. `uploaded_files`: Tracking uploaded CSV files (`pipeline_id`, `file_name`, `file_path`, `row_count`, `column_count`).
4. `dataset_columns`: Extracted column metadata (`uploaded_file_id`, `column_name`, `data_type`, `sample_values`).
5. `pipeline_runs`: Execution logs (`pipeline_id`, `status`, `current_stage`, `records_processed`, `duration`).
6. `pipeline_run_stages`: Stage-by-stage progress breakdown (`run_id`, `stage_name`, `status`, `error_message`).
7. `data_quality_results`: Quality metrics (`run_id`, `file_name`, `clean_rows`, `quality_score`).
8. `detected_relationships`: Candidate PK/FK relationship mappings (`source_file`, `source_column`, `target_file`, `target_column`).
9. **Dynamic Data Tables**: Generated on-demand named `pipeline_<id>_<slug>` (e.g. `pipeline_1_customers`, `pipeline_1_orders`).

---

## 📡 REST API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/pipelines` | Create dynamic pipeline definition & expected filenames |
| `GET` | `/api/pipelines` | List all pipelines with upload progress & status |
| `GET` | `/api/pipelines/<id>` | Get single pipeline details & completeness status |
| `DELETE` | `/api/pipelines/<id>` | Delete pipeline & associated dynamic tables |
| `POST` | `/api/pipelines/<id>/files` | Upload CSV file (validates format, size, encoding, duplicate) |
| `GET` | `/api/pipelines/<id>/files` | List uploaded files for a pipeline |
| `GET` | `/api/pipelines/<id>/status` | Get live 10-stage pipeline execution status |
| `GET` | `/api/pipelines/<id>/quality` | Get latest data quality reports & metrics |
| `GET` | `/api/pipelines/<id>/runs` | Get execution run history |
| `POST` | `/api/pipelines/<id>/retry` | Manually re-trigger pipeline ETL execution |
| `GET` | `/api/pipelines/<id>/relationships` | Get detected CSV column relationships |
| `POST` | `/api/pipelines/<id>/relationships/confirm` | Confirm relationship join mode |
| `GET` | `/api/datasets` | List all processed dynamic database tables |
| `GET` | `/api/datasets/<table_name>` | Query table rows with search, pagination & sorting |
| `GET` | `/api/datasets/<table_name>/download` | Download processed dataset as CSV |
| `GET` | `/api/dashboard/stats` | Global platform summary metrics |

---

## 🚀 How to Run the Platform

### Option 1: Docker Compose (Full Stack with Kafka & Airflow)

1. Clone or navigate to the repository directory.
2. Copy environment file:
   ```bash
   cp .env.example .env
   ```
3. Start all services via Docker Compose:
   ```bash
   docker-compose up --build -d
   ```
4. Access the web applications:
   - **React Dashboard**: [http://localhost:3000](http://localhost:3000)
   - **Flask API**: [http://localhost:5000/api/dashboard/stats](http://localhost:5000/api/dashboard/stats)
   - **Apache Airflow**: [http://localhost:8080](http://localhost:8080) (Credentials: `admin` / `admin`)

---

### Option 2: Local Development Mode (Lightweight Standalone)

1. **Install Backend Dependencies**:
   ```bash
   python -m pip install flask flask-cors sqlalchemy pandas chardet kafka-python-ng requests werkzeug python-dotenv
   ```

2. **Start Flask Backend Server**:
   ```bash
   cd backend
   python app.py
   ```
   *(Backend runs on `http://localhost:5000`)*

3. **Install & Start React Frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   *(Frontend runs on `http://localhost:3000`)*

4. **Run Multi-Domain Automated ETL Test Suite**:
   ```bash
   python scripts/test_pipeline.py
   ```

---

## 🧪 Demonstration Walkthrough

### Step 1: Create a Pipeline
1. Open the UI at `http://localhost:3000`.
2. Click **Create Pipeline**.
3. Use the **Sales Pipeline Preset**:
   - **Pipeline Name**: `Sales Data 2026`
   - **Expected Files**: `customers.csv`, `orders.csv`, `products.csv`, `payments.csv`, `inventory.csv`.
4. Click **Save Pipeline Configuration**.

### Step 2: Out-of-Order File Upload
1. Navigate to **Upload Files**.
2. Select `Sales Data 2026`.
3. Upload `customers.csv` → Progress: `1/5` (`WAITING_FOR_FILES`).
4. Upload `orders.csv` → Progress: `2/5` (`WAITING_FOR_FILES`).
5. Upload `products.csv` → Progress: `3/5` (`WAITING_FOR_FILES`).
6. Upload `payments.csv` → Progress: `4/5` (`WAITING_FOR_FILES` - Missing: `inventory.csv`).
7. Upload `inventory.csv` → Progress: `5/5` (`READY`).

### Step 3: Automatic Execution & Monitoring
- As soon as `inventory.csv` arrives:
  - Status automatically transitions from `WAITING_FOR_FILES` → `READY` → `RUNNING` → `SUCCESS`.
  - Open **Pipeline Monitor** to watch the 10 stages execute live in real-time.

### Step 4: Data Quality & Processed Data Inspection
- Click **Data Quality** to view Quality Score, null value counts, duplicate rows, and clean row percentages.
- Click **Processed Data** to query the dynamically created PostgreSQL tables (`pipeline_1_customers`, `pipeline_1_orders`, etc.), filter records using search, and download clean CSVs.

---

## 🎯 Verification with Different Business Domains

To prove domain-independence, test with completely different datasets:

- **University Domain**: Create pipeline with `students.csv`, `teachers.csv`, `attendance.csv`, `marks.csv`.
- **HR Domain**: Create pipeline with `employees.csv`, `departments.csv`, `salary.csv`, `attendance.csv`.
- **Banking Domain**: Create pipeline with `accounts.csv`, `transactions.csv`, `loans.csv`.

*The platform executes all domains seamlessly without modifying a single line of source code!*
