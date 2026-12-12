
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker


# 自動讀取 backend/.env
env_path = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=env_path)


# 從環境變數取得 PostgreSQL 連線網址
DATABASE_URL = os.getenv("DATABASE_URL")


# 定義 SQLAlchemy 資料表基礎類別
class Base(DeclarativeBase):
    pass


# 初始化資料庫連線
engine = None
SessionLocal = None

if DATABASE_URL:
    # 相容 PostgreSQL 常見連線網址格式
    if DATABASE_URL.startswith("postgres://"):
        DATABASE_URL = DATABASE_URL.replace(
            "postgres://",
            "postgresql+psycopg://",
            1
        )
    elif DATABASE_URL.startswith("postgresql://"):
        DATABASE_URL = DATABASE_URL.replace(
            "postgresql://",
            "postgresql+psycopg://",
            1
        )

    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True
    )

    SessionLocal = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False
    )


# 提供 API 使用的資料庫 Session
def get_db():
    if SessionLocal is None:
        raise RuntimeError(
            "DATABASE_URL is not configured."
        )

    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()
