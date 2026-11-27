import os
import pandas as pd
import chardet

def detect_file_encoding(file_path):
    """Detect text encoding of a CSV file safely."""
    try:
        with open(file_path, 'rb') as f:
            raw = f.read(50000)
            result = chardet.detect(raw)
            encoding = result.get('encoding')
            return encoding if encoding else 'utf-8'
    except Exception:
        return 'utf-8'

def read_csv(file_path, nrows=None):
    """
    Generic domain-agnostic CSV reader with encoding fallback and dynamic parsing.
    """
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")

    encoding = detect_file_encoding(file_path)
    encodings_to_try = [encoding, 'utf-8', 'iso-8859-1', 'cp1252', 'latin1']

    for enc in encodings_to_try:
        try:
            df = pd.read_csv(file_path, encoding=enc, nrows=nrows, on_bad_lines='skip')
            return df, enc
        except Exception:
            continue

    # Final attempt with standard fallback
    df = pd.read_csv(file_path, encoding_errors='ignore', nrows=nrows)
    return df, 'utf-8-ignore'

def discover_files(file_paths):
    """
    Discovers metadata for a set of arbitrary CSV files.
    Returns dictionary mapping filename to DataFrame and metadata.
    """
    discovered = {}
    for file_path in file_paths:
        file_name = os.path.basename(file_path)
        df, encoding = read_csv(file_path)
        discovered[file_name] = {
            'df': df,
            'file_name': file_name,
            'file_path': file_path,
            'file_size': os.path.getsize(file_path),
            'row_count': len(df),
            'column_count': len(df.columns),
            'columns': list(df.columns),
            'encoding': encoding,
            'dtypes': {col: str(dtype) for col, dtype in df.dtypes.items()}
        }
    return discovered
