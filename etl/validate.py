import os
import pandas as pd

def validate_dataframe(df, file_name):
    """
    Generic validation of an extracted pandas DataFrame.
    Checks for file non-emptiness, valid structure, and corrupt headers.
    """
    issues = []
    
    if df is None:
        return False, ["DataFrame is None"]
        
    if df.empty and len(df.columns) == 0:
        issues.append(f"{file_name} is completely empty (0 rows, 0 columns).")

    if len(df.columns) == 0:
        issues.append(f"{file_name} has no columns.")
        
    # Check for unnamed/corrupted header columns
    unnamed_cols = [c for c in df.columns if str(c).startswith("Unnamed:")]
    if len(unnamed_cols) == len(df.columns):
        issues.append(f"{file_name} header is invalid or missing standard columns.")

    # Check for duplicate column names
    if len(df.columns) != len(set(df.columns)):
        issues.append(f"{file_name} contains duplicate column headers.")

    is_valid = len(issues) == 0
    return is_valid, issues
