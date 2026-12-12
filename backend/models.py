
from datetime import datetime, timezone

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


class DiscussionSession(Base):
    __tablename__ = "discussion_sessions"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True
    )

    student_role: Mapped[str] = mapped_column(
        String(30),
        nullable=False
    )

    difficulty: Mapped[str] = mapped_column(
        String(30),
        nullable=False
    )

    difficulty_name: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )

    topic: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    total_rounds: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="active"
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc)
    )

    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    messages: Mapped[list["DiscussionMessage"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="DiscussionMessage.turn_index"
    )


class DiscussionMessage(Base):
    __tablename__ = "discussion_messages"

    __table_args__ = (
        UniqueConstraint(
            "session_id",
            "turn_index",
            name="uq_session_turn_index"
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True
    )

    session_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("discussion_sessions.id"),
        nullable=False,
        index=True
    )

    turn_index: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    round_number: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    speaker_role: Mapped[str] = mapped_column(
        String(30),
        nullable=False
    )

    speaker_type: Mapped[str] = mapped_column(
        String(10),
        nullable=False
    )

    content: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc)
    )

    session: Mapped["DiscussionSession"] = relationship(
        back_populates="messages"
    )
