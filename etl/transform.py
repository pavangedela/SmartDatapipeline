import pandas as pd

def transform_independent(cleaned_datasets):
    """
    Mode 1: Dynamic Independent Processing.
    Prepares cleaned DataFrames individually for dynamic SQL dynamic table creation.
    """
    transformed = {}
    for file_name, data in cleaned_datasets.items():
        df = data['df'].copy()
        
        # Convert timestamp/datetime columns to ISO string format for SQL compatibility
        for col in df.select_dtypes(include=['datetime64', 'datetime']).columns:
            df[col] = df[col].astype(str)

        transformed[file_name] = {
            'df': df,
            'metrics': data.get('metrics', {}),
            'columns': list(df.columns)
        }
    return transformed

def transform_with_relationships(cleaned_datasets, confirmed_relationships):
    """
    Mode 2: Dynamic Relationship-Based Processing.
    Joins datasets based on user-confirmed relationships while keeping individual datasets intact.
    """
    transformed = transform_independent(cleaned_datasets)
    
    if not confirmed_relationships:
        return transformed

    # Group relationships and construct joined views
    for rel in confirmed_relationships:
        src_file = rel['source_file']
        tgt_file = rel['target_file']
        src_col = rel['source_column']
        tgt_col = rel['target_column']

        if src_file in cleaned_datasets and tgt_file in cleaned_datasets:
            df_src = cleaned_datasets[src_file]['df']
            df_tgt = cleaned_datasets[tgt_file]['df']

            if src_col in df_src.columns and tgt_col in df_tgt.columns:
                try:
                    joined_df = pd.merge(
                        df_src,
                        df_tgt,
                        left_on=src_col,
                        right_on=tgt_col,
                        how='inner',
                        suffixes=(f"_{src_file.split('.')[0]}", f"_{tgt_file.split('.')[0]}")
                    )
                    
                    joined_key = f"joined_{src_file.split('.')[0]}_{tgt_file.split('.')[0]}.csv"
                    transformed[joined_key] = {
                        'df': joined_df,
                        'metrics': {
                            'total_rows': len(joined_df),
                            'clean_rows': len(joined_df),
                            'duplicate_rows': int(joined_df.duplicated().sum()),
                            'missing_values': int(joined_df.isna().sum().sum()),
                            'invalid_rows': 0
                        },
                        'columns': list(joined_df.columns)
                    }
                except Exception as e:
                    print(f"Error merging {src_file} and {tgt_file}: {str(e)}")

    return transformed
