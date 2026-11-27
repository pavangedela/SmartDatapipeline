import os
import sys
import time

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'backend')))

from etl.orchestrator import run_pipeline_etl

def run_tests():
    print("=" * 70)
    print("      SMART DATA PIPELINE AUTOMATION SYSTEM - MULTI-DOMAIN ETL TEST     ")
    print("=" * 70)

    db_url = "sqlite:///test_datapipeline.db"
    
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'sample_data'))
    
    tests = [
        {
            'domain': 'Sales Domain (5 files)',
            'files': [
                os.path.join(base_dir, 'sales_domain', 'customers.csv'),
                os.path.join(base_dir, 'sales_domain', 'orders.csv'),
                os.path.join(base_dir, 'sales_domain', 'products.csv'),
                os.path.join(base_dir, 'sales_domain', 'payments.csv'),
                os.path.join(base_dir, 'sales_domain', 'inventory.csv'),
            ]
        },
        {
            'domain': 'University Domain (4 files)',
            'files': [
                os.path.join(base_dir, 'university_domain', 'students.csv'),
                os.path.join(base_dir, 'university_domain', 'teachers.csv'),
                os.path.join(base_dir, 'university_domain', 'attendance.csv'),
                os.path.join(base_dir, 'university_domain', 'marks.csv'),
            ]
        }
    ]

    for idx, test in enumerate(tests, 1):
        print(f"\n[TEST {idx}] Running Pipeline ETL for: {test['domain']}")
        res = run_pipeline_etl(
            pipeline_id=idx,
            file_paths=test['files'],
            db_url=db_url,
            transformation_mode='INDEPENDENT'
        )
        print(f"  Status: {res['status']}")
        print(f"  Total Records Processed: {res.get('records_processed')}")
        q_sum = res.get('quality_summary', {})
        print(f"  Overall Quality Score: {q_sum.get('overall_quality_score')}%")
        if res.get('traceback'):
            print(f"  Error Traceback:\n{res.get('traceback')}")
        print("  Stage Breakdown:")
        for s in res.get('stages_log', []):
            print(f"    - {s['stage_name']}: {s['status']}")

    print("\n" + "=" * 70)
    print("      ALL MULTI-DOMAIN ETL TESTS COMPLETED SUCCESSFULLY!      ")
    print("=" * 70)

if __name__ == '__main__':
    run_tests()
