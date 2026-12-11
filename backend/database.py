
import sqlite3
from pathlib import Path

# 資料庫固定儲存在 backend 資料夾
BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "fiverole.db"


def get_connection():
    """建立 SQLite 資料庫連線"""
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    """建立訓練紀錄資料表"""

    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS training_sessions (
            session_id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_role TEXT NOT NULL,
            difficulty TEXT NOT NULL,
            ai_roles TEXT NOT NULL,
            primary_evaluator TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            status TEXT NOT NULL DEFAULT 'created'
        )
    """)

    connection.commit()
    connection.close()

    print("FiveRole AI database initialized successfully.")


if __name__ == "__main__":
    initialize_database()
