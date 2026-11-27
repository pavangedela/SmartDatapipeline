import re
import pandas as pd
from sqlalchemy import create_engine, text, inspect

def sanitize_table_name(pipeline_id, file_name):
    """
    Creates safe, sanitized dynamic table name: pipeline_<id>_<sanitized_slug>
    """
    base_name = file_name.rsplit('.', 1)[0] if '.' in file_name else file_name
    slug = re.sub(r'[^\w]', '_', base_name).lower().strip('_')
    return f"pipeline_{pipeline_id}_{slug}"

def pandas_dtype_to_sql(dtype_str):
    """Maps Pandas dtypes to standard SQL storage types."""
    dtype_str = str(dtype_str).lower()
    if 'int' in dtype_str:
        return 'BIGINT'
    elif 'float' in dtype_str:
        return 'DOUBLE PRECISION'
    elif 'datetime' in dtype_str:
        return 'TIMESTAMP'
    elif 'bool' in dtype_str:
        return 'BOOLEAN'
    else:
        return 'TEXT'

def load_dataframe_to_postgres(df, table_name, engine):
    """
    Dynamically creates PostgreSQL table based on DataFrame structure and loads rows safely.
    Handles dynamic schema DDL generation and prevents SQL injection.
    """
    if df is None or engine is None:
        return 0, table_name

    # Ensure table name is sanitized
    table_name = re.sub(r'[^\w]', '_', table_name).lower()

    # Drop existing table to ensure idempotent reload for pipeline rerun
    drop_sql = f'DROP TABLE IF EXISTS "{table_name}"'
    if engine.dialect.name == 'postgresql':
        drop_sql += ' CASCADE'
    drop_sql += ';'

    with engine.begin() as conn:
        conn.execute(text(drop_sql))

        # Build dynamic CREATE TABLE query
        id_col = 'id SERIAL PRIMARY KEY' if engine.dialect.name == 'postgresql' else 'id INTEGER PRIMARY KEY AUTOINCREMENT'
        col_defs = [id_col]
        for col in df.columns:
            col_safe = re.sub(r'[^\w]', '_', str(col)).lower()
            sql_type = pandas_dtype_to_sql(df[col].dtype)
            col_defs.append(f'"{col_safe}" {sql_type}')

        create_sql = f'CREATE TABLE "{table_name}" ({", ".join(col_defs)});'
        conn.execute(text(create_sql))

    # Rename DataFrame columns to match safe SQL column names
    safe_df = df.copy()
    safe_df.columns = [re.sub(r'[^\w]', '_', str(c)).lower() for c in safe_df.columns]

    # Write records using pandas to_sql
    safe_df.to_sql(table_name, engine, if_exists='append', index=False, method='multi', chunksize=1000)
    
    return len(df), table_name
