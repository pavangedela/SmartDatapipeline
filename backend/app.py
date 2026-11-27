import os
import sys
from flask import Flask
from flask_cors import CORS

# Add root directory to python path for etl modules
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from config import Config
from db import db_session, init_db
from routes.api import api_bp
from kafka_service.kafka_manager import start_kafka_consumer

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    # Enable CORS for React frontend
    CORS(app, resources={r"/api/*": {"origins": "*"}})

    # Register blueprints
    app.register_blueprint(api_bp)

    @app.teardown_appcontext
    def shutdown_session(exception=None):
        db_session.remove()

    @app.route('/')
    def index():
        return {
            'system': 'Smart Data Pipeline Automation System API',
            'version': '1.0.0',
            'status': 'OPERATIONAL'
        }

    # Initialize DB tables
    with app.app_context():
        try:
            init_db()
        except Exception as e:
            print(f"Notice: Database init note: {e}")

    # Start background Kafka consumer thread
    start_kafka_consumer()

    return app

app = create_app()

if __name__ == '__main__':
    port = int(os.getenv('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=True)
