def calculate_quality_score(metrics):
    """
    Computes data quality percentage score based on clean rows, total rows, nulls, and duplicates.
    Quality Score = (Clean Rows / Total Rows) * 100
    """
    total_rows = metrics.get('total_rows', 0)
    clean_rows = metrics.get('clean_rows', 0)

    if total_rows == 0:
        return 100.0

    score = round((clean_rows / total_rows) * 100.0, 2)
    return max(0.0, min(100.0, score))

def generate_quality_summary(file_metrics_dict):
    """
    Computes global data quality statistics across all files processed in a pipeline run.
    """
    total_records = 0
    total_clean = 0
    total_duplicates = 0
    total_missing = 0
    total_invalid = 0
    file_reports = []

    for file_name, metrics in file_metrics_dict.items():
        rows = metrics.get('total_rows', 0)
        clean = metrics.get('clean_rows', 0)
        dups = metrics.get('duplicate_rows', 0)
        missing = metrics.get('missing_values', 0)
        invalid = metrics.get('invalid_rows', 0)
        score = calculate_quality_score(metrics)

        total_records += rows
        total_clean += clean
        total_duplicates += dups
        total_missing += missing
        total_invalid += invalid

        file_reports.append({
            'file_name': file_name,
            'total_rows': rows,
            'clean_rows': clean,
            'duplicate_rows': dups,
            'missing_values': missing,
            'invalid_rows': invalid,
            'quality_score': score
        })

    overall_score = calculate_quality_score({
        'total_rows': total_records,
        'clean_rows': total_clean
    })

    return {
        'overall_quality_score': overall_score,
        'total_records': total_records,
        'total_clean_records': total_clean,
        'total_duplicate_rows': total_duplicates,
        'total_missing_values': total_missing,
        'total_invalid_rows': total_invalid,
        'file_reports': file_reports
    }
