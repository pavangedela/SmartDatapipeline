import re
import pandas as pd
import numpy as np

def sanitize_column_name(col_name):
    """Convert column names to sanitized lower_snake_case identifiers."""
    col_str = str(col_name).strip()
    col_str = re.sub(r'[^\w\s]', '_', col_str)
    col_str = re.sub(r'\s+', '_', col_str)
    col_str = re.sub(r'_+', '_', col_str)
    col_str = col_str.strip('_').lower()
    return col_str if col_str else 'col_unnamed'

def clean_dataframe(df, file_name):
    """
    Domain-agnostic pandas cleaning pipeline.
    Cleans column names, removes empty rows/cols, trims string values,
    infers numeric/datetime types, drops exact duplicates, and computes quality counts.
    """
    if df is None or df.empty:
        return df, {
            'total_rows': 0,
            'duplicate_rows': 0,
            'missing_values': 0,
            'invalid_rows': 0,
            'clean_rows': 0
        }

    initial_row_count = len(df)
    
    # 1. Standardize column names
    col_map = {col: sanitize_column_name(col) for col in df.columns}
    
    # Handle duplicate sanitized column names
    seen = {}
    unique_col_map = {}
    for orig, san in col_map.items():
        if san in seen:
            seen[san] += 1
            unique_col_map[orig] = f"{san}_{seen[san]}"
        else:
            seen[san] = 0
            unique_col_map[orig] = san
            
    df = df.rename(columns=unique_col_map)

    # 2. Remove completely empty columns and rows
    df = df.dropna(how='all', axis=1)
    df = df.dropna(how='all', axis=0)

    # 3. Trim whitespace for object/string columns
    for col in df.select_dtypes(include=['object', 'string']).columns:
        df[col] = df[col].astype(str).str.strip()
        df[col] = df[col].replace({'nan': np.nan, 'None': np.nan, 'null': np.nan, '': np.nan, 'N/A': np.nan, 'n/a': np.nan})

    # 4. Infer dynamic numeric columns (e.g. "$1,250.50" or " 42 ")
    for col in df.select_dtypes(include=['object']).columns:
        # Check if non-null values look numeric
        sample = df[col].dropna()
        if not sample.empty:
            # Strip currency symbols and commas to check numeric potential
            cleaned_sample = sample.astype(str).str.replace(r'[\$,]', '', regex=True)
            numeric_converted = pd.to_numeric(cleaned_sample, errors='coerce')
            if numeric_converted.notna().sum() / len(sample) > 0.8:
                cleaned_full = df[col].astype(str).str.replace(r'[\$,]', '', regex=True)
                df[col] = pd.to_numeric(cleaned_full, errors='coerce')

    # 5. Infer dynamic datetime columns
    for col in df.select_dtypes(include=['object']).columns:
        if 'date' in col or 'time' in col or 'created' in col or 'updated' in col:
            try:
                date_converted = pd.to_datetime(df[col], errors='coerce')
                if date_converted.notna().sum() > 0:
                    df[col] = date_converted
            except Exception:
                pass

    # 6. Duplicate detection and removal
    duplicate_count = int(df.duplicated().sum())
    df = df.drop_duplicates().reset_index(drop=True)

    # 7. Count metrics
    missing_value_count = int(df.isna().sum().sum())
    
    # Rows with missing values or invalid conversions are flagged
    rows_with_nulls = int(df.isna().any(axis=1).sum())
    clean_row_count = len(df) - rows_with_nulls

    metrics = {
        'total_rows': initial_row_count,
        'duplicate_rows': duplicate_count,
        'missing_values': missing_value_count,
        'invalid_rows': rows_with_nulls,
        'clean_rows': max(0, clean_row_count)
    }

    return df, metrics
