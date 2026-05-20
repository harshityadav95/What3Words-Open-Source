from pydantic import BaseModel
from typing import Literal, List, Optional
from datetime import datetime

class CoordsRequest(BaseModel):
    latitude: float
    longitude: float
    mode: Literal["global", "india"] = "global"

class WordsRequest(BaseModel):
    word1: str
    word2: str
    word3: str
    mode: Literal["global", "india"] = "global"

class WordsResponse(BaseModel):
    word1: str
    word2: str
    word3: str

class CoordsResponse(BaseModel):
    latitude: float
    longitude: float

class AutosuggestRequest(BaseModel):
    query: str
    focus_latitude: Optional[float] = None
    focus_longitude: Optional[float] = None
    mode: Literal["global", "india"] = "global"

class AutosuggestSuggestion(BaseModel):
    words: str
    latitude: float
    longitude: float
    distance_km: Optional[float] = None

class AutosuggestResponse(BaseModel):
    suggestions: List[AutosuggestSuggestion]

class FavoriteBase(BaseModel):
    latitude: float
    longitude: float
    word1: str
    word2: str
    word3: str
    name: str
    mode: Literal["global", "india"] = "global"

class FavoriteCreate(FavoriteBase):
    pass

class FavoriteResponse(FavoriteBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True

class HistoryCreate(BaseModel):
    latitude: float
    longitude: float
    word1: str
    word2: str
    word3: str
    mode: Literal["global", "india"] = "global"

class HistoryResponse(BaseModel):
    id: int
    latitude: float
    longitude: float
    word1: str
    word2: str
    word3: str
    mode: str
    queried_at: datetime

    class Config:
        from_attributes = True

class CoordinatesModel(BaseModel):
    lng: float
    lat: float

class SquareModel(BaseModel):
    southwest: CoordinatesModel
    northeast: CoordinatesModel

class ConvertResponseV3(BaseModel):
    country: str
    square: SquareModel
    nearestPlace: str
    coordinates: CoordinatesModel
    words: str
    language: str
    map: str

class AutosuggestSuggestionV3(BaseModel):
    country: str
    nearestPlace: str
    words: str
    distanceToFocusKm: Optional[float] = None
    language: str
    rank: int

class AutosuggestResponseV3(BaseModel):
    suggestions: List[AutosuggestSuggestionV3]