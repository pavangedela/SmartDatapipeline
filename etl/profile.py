import pandas as pd
import numpy as np

def profile_dataframe(df, file_name):
    """
    Generates dynamic statistical profiling metrics for any arbitrary DataFrame.
    """
    if df is None:
        return {}

    total_rows = len(df)
    total_cols = len(df.columns)
    missing_cells = int(df.isna().sum().sum())
    duplicate_rows = int(df.duplicated().sum())

    column_profiles = {}
    for col in df.columns:
        col_series = df[col]
        non_null_count = int(col_series.count())
        null_count = int(col_series.isna().sum())
        unique_count = int(col_series.nunique())
        
        # Sample non-null values
        sample_vals = col_series.dropna().head(5).tolist()
        sample_vals = [str(v) for v in sample_vals]

        column_profiles[str(col)] = {
            'data_type': str(col_series.dtype),
            'non_null_count': non_null_count,
            'null_count': null_count,
            'null_percentage': round((null_count / total_rows * 100), 2) if total_rows > 0 else 0,
            'unique_count': unique_count,
            'sample_values': sample_vals
        }

    return {
        'file_name': file_name,
        'total_rows': total_rows,
        'total_columns': total_cols,
        'total_missing_values': missing_cells,
        'duplicate_rows': duplicate_rows,
        'column_profiles': column_profiles
    }
