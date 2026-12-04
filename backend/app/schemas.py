"""Pydantic request models for the MDIP API.
"""

from typing import List, Optional

from pydantic import BaseModel, Field


class CopilotHistoryItem(BaseModel):
    role: str
    text: str


class CopilotQuery(BaseModel):
    question: Optional[str] = None
    message: Optional[str] = None
    role: Optional[str] = "Operations Manager"
    active_role: Optional[str] = None
    history: List[CopilotHistoryItem] = []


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
