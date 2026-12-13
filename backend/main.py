import os
import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from database import get_db
from models import DiscussionSession, DiscussionMessage
from ai_service import (
    generate_agent_message,
    generate_discussion_topic
)


app = FastAPI(
    title="FiveRole AI API",
    description="Five-Role AI Agent Training System",
    version="0.4.0"
)


# ==========================================
# CORS 設定
# ==========================================

frontend_origins = os.getenv(
    "FRONTEND_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173"
)

allowed_origins = [
    origin.strip()
    for origin in frontend_origins.split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==========================================
# 角色與難度設定
# ==========================================

ROLES = [
    "Starter",
    "Moderator",
    "Supporter",
    "Arguer",
    "Summarizer"
]

DIFFICULTIES = {
    "beginner": "初級",
    "intermediate": "中級",
    "advanced": "高級"
}


# ==========================================
# Pydantic 資料格式
# ==========================================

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


class DiscussionTurnRequest(BaseModel):
    student_role: Literal[
        "Starter",
        "Moderator",
        "Supporter",
        "Arguer",
        "Summarizer"
    ]

    turn_index: int = Field(ge=0)

    total_rounds: int = Field(ge=1, le=10)


class SessionCreateRequest(BaseModel):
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

    topic: str | None = Field(
        default=None,
        max_length=500
    )

    total_rounds: int = Field(
        default=2,
        ge=1,
        le=10
    )


class MessageCreateRequest(BaseModel):
    turn_index: int = Field(ge=0)

    speaker_role: Literal[
        "Starter",
        "Moderator",
        "Supporter",
        "Arguer",
        "Summarizer"
    ]

    content: str = Field(
        min_length=1,
        max_length=10000
    )


class AgentGenerateRequest(BaseModel):
    turn_index: int = Field(ge=0)


# ==========================================
# 基本 API
# ==========================================

@app.get("/")
def home():
    return {
        "message": "Welcome to FiveRole AI",
        "version": "0.4.0"
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "online",
        "system": "FiveRole AI",
        "message": "Backend is running successfully"
    }


# ==========================================
# 訓練設定 API
# ==========================================

@app.post("/api/training/config")
def create_training_config(config: TrainingConfig):

    student_role = config.student_role

    ai_roles = [
        role for role in ROLES
        if role != student_role
    ]

    difficulty_name = DIFFICULTIES[config.difficulty]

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


# ==========================================
# 中央討論控制器
# ==========================================

@app.post("/api/discussion/next-turn")
def get_next_turn(request: DiscussionTurnRequest):

    total_turns = len(ROLES) * request.total_rounds

    if request.turn_index >= total_turns:
        return {
            "status": "completed",
            "message": "Discussion has been completed",
            "is_finished": True,
            "speaker_role": None,
            "speaker_type": None,
            "round_number": request.total_rounds,
            "turn_in_round": None,
            "next_turn_index": None
        }

    role_index = request.turn_index % len(ROLES)

    speaker_role = ROLES[role_index]

    speaker_type = (
        "student"
        if speaker_role == request.student_role
        else "ai"
    )

    round_number = (
        request.turn_index // len(ROLES)
    ) + 1

    turn_in_round = role_index + 1

    return {
        "status": "success",
        "message": "Next speaker determined successfully",
        "is_finished": False,
        "speaker_role": speaker_role,
        "speaker_type": speaker_type,
        "round_number": round_number,
        "turn_in_round": turn_in_round,
        "next_turn_index": request.turn_index + 1
    }


# ==========================================
# 建立討論 Session
# ==========================================

@app.post("/api/sessions")
def create_session(
    request: SessionCreateRequest,
    db: Session = Depends(get_db)
):

    # 1. 決定本場討論題目
    custom_topic = (
        request.topic.strip()
        if request.topic and request.topic.strip()
        else None
    )

    if custom_topic:
        topic = custom_topic

    else:
        try:
            topic = generate_discussion_topic(
                difficulty=request.difficulty
            )

        except Exception as error:
            print(
                f"Gemini topic generation error: "
                f"{type(error).__name__}: {error}"
            )

            raise HTTPException(
                status_code=502,
                detail=(
                    "Failed to generate discussion topic. "
                    "Please try again."
                )
            )

    # 2. 建立 Session
    session_id = str(uuid.uuid4())

    new_session = DiscussionSession(
        id=session_id,
        student_role=request.student_role,
        difficulty=request.difficulty,
        difficulty_name=DIFFICULTIES[request.difficulty],
        topic=topic,
        total_rounds=request.total_rounds,
        status="active"
    )

    # 3. 儲存至資料庫
    try:
        db.add(new_session)
        db.commit()
        db.refresh(new_session)

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to create discussion session"
        )

    # 4. 回傳建立結果
    return {
        "status": "success",
        "message": "Discussion session created successfully",
        "session": {
            "id": new_session.id,
            "student_role": new_session.student_role,
            "difficulty": new_session.difficulty,
            "difficulty_name": new_session.difficulty_name,
            "topic": new_session.topic,
            "total_rounds": new_session.total_rounds,
            "status": new_session.status,
            "created_at": new_session.created_at
        }
    }


# ==========================================
# 儲存討論訊息（學生訊息及一般訊息）
# ==========================================

@app.post("/api/sessions/{session_id}/messages")
def create_message(
    session_id: str,
    request: MessageCreateRequest,
    db: Session = Depends(get_db)
):

    discussion = db.get(DiscussionSession, session_id)

    if discussion is None:
        raise HTTPException(
            status_code=404,
            detail="Discussion session not found"
        )

    if discussion.status != "active":
        raise HTTPException(
            status_code=400,
            detail="Discussion session is not active"
        )

    total_turns = len(ROLES) * discussion.total_rounds

    if request.turn_index >= total_turns:
        raise HTTPException(
            status_code=400,
            detail="Discussion has already reached its turn limit"
        )

    expected_role = ROLES[
        request.turn_index % len(ROLES)
    ]

    if request.speaker_role != expected_role:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid speaker. Expected {expected_role}"
        )

    existing_message = db.query(DiscussionMessage).filter(
        DiscussionMessage.session_id == session_id,
        DiscussionMessage.turn_index == request.turn_index
    ).first()

    if existing_message is not None:
        raise HTTPException(
            status_code=409,
            detail="This turn has already been recorded"
        )

    # 確認是否輪到目前的學生發言
    if request.speaker_role != discussion.student_role:
        raise HTTPException(
            status_code=400,
            detail="AI messages must use the generate API"
        )

    # 確認前面的回合都已完成
    message_count = db.query(DiscussionMessage).filter(
        DiscussionMessage.session_id == session_id
    ).count()

    if request.turn_index != message_count:
        raise HTTPException(
            status_code=409,
            detail="Previous turns must be recorded first"
        )

    speaker_type = "student"

    round_number = (
        request.turn_index // len(ROLES)
    ) + 1

    content = request.content.strip()

    if not content:
        raise HTTPException(
            status_code=422,
            detail="Message content cannot be empty"
        )

    new_message = DiscussionMessage(
        session_id=session_id,
        turn_index=request.turn_index,
        round_number=round_number,
        speaker_role=request.speaker_role,
        speaker_type=speaker_type,
        content=content
    )

    try:
        db.add(new_message)
        db.commit()
        db.refresh(new_message)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to save discussion message"
        )

    return {
        "status": "success",
        "message": "Discussion message saved successfully",
        "data": {
            "id": new_message.id,
            "session_id": new_message.session_id,
            "turn_index": new_message.turn_index,
            "round_number": new_message.round_number,
            "speaker_role": new_message.speaker_role,
            "speaker_type": new_message.speaker_type,
            "content": new_message.content,
            "created_at": new_message.created_at
        }
    }


# ==========================================
# 新增：Gemini AI Agent 動態發言 API
# ==========================================

@app.post("/api/sessions/{session_id}/generate")
def generate_agent_turn(
    session_id: str,
    request: AgentGenerateRequest,
    db: Session = Depends(get_db)
):

    # 1. 讀取討論 Session
    discussion = db.get(DiscussionSession, session_id)

    if discussion is None:
        raise HTTPException(
            status_code=404,
            detail="Discussion session not found"
        )

    # 2. 確認 Session 狀態
    if discussion.status != "active":
        raise HTTPException(
            status_code=400,
            detail="Discussion session is not active"
        )

    # 3. 確認討論主題
    if not discussion.topic or not discussion.topic.strip():
        raise HTTPException(
            status_code=400,
            detail="Discussion topic is required"
        )

    # 4. 確認回合是否超出限制
    total_turns = len(ROLES) * discussion.total_rounds

    if request.turn_index >= total_turns:
        raise HTTPException(
            status_code=400,
            detail="Discussion has already reached its turn limit"
        )

    # 5. 判斷目前應該發言的角色
    expected_role = ROLES[
        request.turn_index % len(ROLES)
    ]

    # 6. 確認這個回合不是學生的角色
    if expected_role == discussion.student_role:
        raise HTTPException(
            status_code=400,
            detail="This turn belongs to the student, not an AI Agent"
        )

    # 7. 檢查是否已經有這個回合的訊息
    existing_message = db.query(DiscussionMessage).filter(
        DiscussionMessage.session_id == session_id,
        DiscussionMessage.turn_index == request.turn_index
    ).first()

    if existing_message is not None:
        raise HTTPException(
            status_code=409,
            detail="This turn has already been recorded"
        )

    # 8. 確認前面的回合都已經完成
    messages = db.query(DiscussionMessage).filter(
        DiscussionMessage.session_id == session_id
    ).order_by(
        DiscussionMessage.turn_index
    ).all()

    if request.turn_index != len(messages):
        raise HTTPException(
            status_code=409,
            detail="Previous turns must be recorded first"
        )

    # 9. 建立討論歷史
    history = [
        {
            "speaker_role": message.speaker_role,
            "speaker_type": message.speaker_type,
            "content": message.content
        }
        for message in messages
    ]

    # 10. 呼叫 Gemini 產生 AI Agent 發言
    try:
        generated_content = generate_agent_message(
            topic=discussion.topic,
            difficulty=discussion.difficulty,
            role=expected_role,
            history=history
        )

    except Exception as error:
        print(
            f"Gemini generation error: {type(error).__name__}: {error}"
        )

        raise HTTPException(
            status_code=502,
            detail="AI Agent generation failed. Please try again."
        )

    # 11. 確認 Gemini 是否有產生有效內容
    generated_content = generated_content.strip()

    if not generated_content:
        raise HTTPException(
            status_code=502,
            detail="AI Agent returned empty content"
        )

    # 12. 建立 AI 訊息
    round_number = (
        request.turn_index // len(ROLES)
    ) + 1

    new_message = DiscussionMessage(
        session_id=session_id,
        turn_index=request.turn_index,
        round_number=round_number,
        speaker_role=expected_role,
        speaker_type="ai",
        content=generated_content
    )

    # 13. 將 AI 發言儲存至 Neon
    try:
        db.add(new_message)
        db.commit()
        db.refresh(new_message)

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to save AI Agent message"
        )

    # 14. 回傳生成結果
    return {
        "status": "success",
        "message": "AI Agent message generated successfully",
        "data": {
            "id": new_message.id,
            "session_id": new_message.session_id,
            "turn_index": new_message.turn_index,
            "round_number": new_message.round_number,
            "speaker_role": new_message.speaker_role,
            "speaker_type": new_message.speaker_type,
            "content": new_message.content,
            "created_at": new_message.created_at
        }
    }


# ==========================================
# 讀取討論 Session 與歷史訊息
# ==========================================

@app.get("/api/sessions/{session_id}")
def get_session(
    session_id: str,
    db: Session = Depends(get_db)
):

    discussion = db.get(DiscussionSession, session_id)

    if discussion is None:
        raise HTTPException(
            status_code=404,
            detail="Discussion session not found"
        )

    messages = db.query(DiscussionMessage).filter(
        DiscussionMessage.session_id == session_id
    ).order_by(
        DiscussionMessage.turn_index
    ).all()

    return {
        "status": "success",
        "session": {
            "id": discussion.id,
            "student_role": discussion.student_role,
            "difficulty": discussion.difficulty,
            "difficulty_name": discussion.difficulty_name,
            "topic": discussion.topic,
            "total_rounds": discussion.total_rounds,
            "status": discussion.status,
            "created_at": discussion.created_at,
            "completed_at": discussion.completed_at
        },
        "messages": [
            {
                "id": message.id,
                "turn_index": message.turn_index,
                "round_number": message.round_number,
                "speaker_role": message.speaker_role,
                "speaker_type": message.speaker_type,
                "content": message.content,
                "created_at": message.created_at
            }
            for message in messages
        ]
    }


# ==========================================
# 完成討論 Session
# ==========================================

@app.post("/api/sessions/{session_id}/complete")
def complete_session(
    session_id: str,
    db: Session = Depends(get_db)
):

    discussion = db.get(DiscussionSession, session_id)

    if discussion is None:
        raise HTTPException(
            status_code=404,
            detail="Discussion session not found"
        )

    if discussion.status == "completed":
        return {
            "status": "success",
            "message": "Discussion session is already completed",
            "session_id": discussion.id,
            "session_status": discussion.status
        }

    messages = db.query(DiscussionMessage).filter(
        DiscussionMessage.session_id == session_id
    ).order_by(
        DiscussionMessage.turn_index
    ).all()

    expected_count = len(ROLES) * discussion.total_rounds

    actual_indexes = [
        message.turn_index
        for message in messages
    ]

    expected_indexes = list(range(expected_count))

    if actual_indexes != expected_indexes:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Cannot complete discussion. "
                f"Expected {expected_count} consecutive messages, "
                f"but found {len(messages)} messages."
            )
        )

    discussion.status = "completed"
    discussion.completed_at = datetime.now(timezone.utc)

    try:
        db.commit()
        db.refresh(discussion)

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to complete discussion session"
        )

    return {
        "status": "success",
        "message": "Discussion session completed successfully",
        "session_id": discussion.id,
        "session_status": discussion.status,
        "completed_at": discussion.completed_at
    }
