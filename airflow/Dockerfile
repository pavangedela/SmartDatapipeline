FROM apache/airflow:2.8.1-python3.11

USER root
RUN apt-get update && apt-get install -y gcc libpq-dev && rm -rf /var/lib/apt/lists/*

USER airflow
RUN pip install pandas numpy sqlalchemy psycopg2-binary chardet requests kafka-python-ng
