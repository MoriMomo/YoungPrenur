"""Pydantic request models for the MDIP API.
"""

from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class CopilotHistoryItem(BaseModel):
    role: Literal["user", "assistant", "you", "copilot", "model"]
    text: str = Field(min_length=1, max_length=4000)


class CopilotQuery(BaseModel):
    question: Optional[str] = Field(None, max_length=2000)
    message: Optional[str] = Field(None, max_length=2000)
    role: Optional[str] = Field("Operations Manager", max_length=64)
    active_role: Optional[str] = Field(None, max_length=64)
    history: List[CopilotHistoryItem] = Field(default=[], max_length=20)


class FlagActionPayload(BaseModel):
    action_id: str
    decision: Optional[str] = "AUTHORIZED"
    notes: Optional[str] = Field("", max_length=1000)


class SopDocumentPayload(BaseModel):
    doc_code: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=200)
    clause: str = Field(min_length=1, max_length=200)
    keywords: List[str] = Field(default=[], max_length=20)
    excerpt: str = Field(min_length=1, max_length=4000)
