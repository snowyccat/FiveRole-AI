
import os
from typing import Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel


app = FastAPI(
    title="FiveRole AI API",
    description="Five-Role AI Agent Training System",
    version="0.2.0"
)


# 從環境變數讀取允許連線的前端網址
# 本機開發時，預設允許 Vite 開發伺服器
frontend_origins = os.getenv(
    "FRONTEND_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173"
)

allowed_origins = [
    origin.strip()
    for origin in frontend_origins.split(",")
    if origin.strip()
]


# 允許 React 前端連接後端
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# 五種討論角色
ROLES = [
    "Starter",
    "Moderator",
    "Supporter",
    "Arguer",
    "Summarizer"
]


# 三種訓練難度
DIFFICULTIES = {
    "beginner": "初級",
    "intermediate": "中級",
    "advanced": "高級"
}


# 訓練設定的資料格式
class TrainingConfig(BaseModel):
    student_role: Literal[
        "Starter",
        "Moderator",
        "Supporter",
        "Arguer",
        "Summarizer"
    ]

    difficulty: Literal[
        "beginner",
        "intermediate",
        "advanced"
    ]


@app.get("/")
def home():
    return {
        "message": "Welcome to FiveRole AI",
        "version": "0.2.0"
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "online",
        "system": "FiveRole AI",
        "message": "Backend is running successfully"
    }


# 接收學生的訓練設定
@app.post("/api/training/config")
def create_training_config(config: TrainingConfig):

    # 找出學生選擇的角色
    student_role = config.student_role

    # 其餘四種角色由 AI Agent 負責
    ai_roles = [
        role for role in ROLES
        if role != student_role
    ]

    # 找出難度的中文名稱
    difficulty_name = DIFFICULTIES[config.difficulty]

    # 回傳訓練設定
    return {
        "status": "success",
        "message": "Training configuration created successfully",
        "training_config": {
            "student_role": student_role,
            "difficulty": config.difficulty,
            "difficulty_name": difficulty_name,
            "ai_roles": ai_roles,
            "primary_evaluator": f"{student_role} AI Agent"
        }
    }
