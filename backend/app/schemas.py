from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional


class UserCreate(BaseModel):
    email: str = Field(max_length=254, pattern=r"^\s*[^@\s]+@[^@\s]+\.[^@\s]+\s*$")
    password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    id: int
    email: str
    created_at: datetime
    terms_accepted: bool
    privacy_accepted: bool
    
    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    refresh_token: str
    image_token: str
    token_type: str


class SockResponse(BaseModel):
    id: int
    user_sequence_id: int
    image_path: str
    is_matched: bool
    created_at: datetime
    color_palette: Optional[str] = None  # JSON array of hex color codes
    is_processing_complete: bool = False  # Whether background removal and color extraction is complete
    has_cutout: bool = False  # False when the sock could not be told apart from its background
    cutout_angle: Optional[int] = None
    
    class Config:
        from_attributes = True


class SockMatch(BaseModel):
    sock_id: int
    similarity: float
    
    class Config:
        from_attributes = True


class MatchCreate(BaseModel):
    sock1_id: int
    sock2_id: int


class SuggestedSock(BaseModel):
    id: int
    user_sequence_id: int
    
    class Config:
        from_attributes = True


class SuggestedPair(BaseModel):
    sock1: SuggestedSock
    sock2: SuggestedSock
    similarity: float


class MatchResponse(BaseModel):
    id: int
    user_sequence_id: int
    sock1_id: int
    sock2_id: int
    matched_at: datetime
    sock1: SockResponse
    sock2: SockResponse
    
    class Config:
        from_attributes = True
