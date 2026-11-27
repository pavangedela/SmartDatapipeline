import os
import pandas as pd

def detect_relationships(discovered_datasets):
    """
    Detects potential relationships (candidate primary key / foreign key links)
    across arbitrary datasets dynamically.
    Returns list of candidate relationships.
    """
    relationships = []
    dataset_names = list(discovered_datasets.keys())

    for i in range(len(dataset_names)):
        for j in range(i + 1, len(dataset_names)):
            file1 = dataset_names[i]
            file2 = dataset_names[j]
            
            df1 = discovered_datasets[file1]['df']
            df2 = discovered_datasets[file2]['df']
            
            cols1 = set(df1.columns)
            cols2 = set(df2.columns)
            
            # Common columns
            common_cols = cols1.intersection(cols2)
            
            for col in common_cols:
                # Ignore non-id generic column names unless ending in _id or key
                col_lower = str(col).lower()
                if not (col_lower.endswith('_id') or col_lower.endswith('id') or col_lower.endswith('_code') or col_lower.endswith('_key')):
                    continue
                
                s1 = set(df1[col].dropna().astype(str).unique())
                s2 = set(df2[col].dropna().astype(str).unique())
                
                if not s1 or not s2:
                    continue
                    
                overlap = len(s1.intersection(s2))
                min_len = min(len(s1), len(s2))
                
                if min_len > 0:
                    confidence = round((overlap / min_len) * 100, 2)
                else:
                    confidence = 0.0

                if confidence > 10.0 or overlap > 0:
                    # Determine source (potential parent table with more unique keys)
                    if len(s1) >= len(s2):
                        src_file, src_col = file1, col
                        tgt_file, tgt_col = file2, col
                    else:
                        src_file, src_col = file2, col
                        tgt_file, tgt_col = file1, col

                    relationships.append({
                        'source_file': src_file,
                        'source_column': src_col,
                        'target_file': tgt_file,
                        'target_column': tgt_col,
                        'confidence_score': confidence,
                        'description': f"Possible Relationship: {src_file}.{src_col} ──► {tgt_file}.{tgt_col}"
                    })

    return relationships
