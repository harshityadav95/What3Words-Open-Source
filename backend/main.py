from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List, Optional

# Support running as a package (uvicorn backend.main:app) and as a module in tests (pytest from backend/)
try:
    from .database import SessionLocal, engine, get_db
    from . import models
    from .schemas import (
        CoordsRequest, WordsRequest, WordsResponse, CoordsResponse,
        AutosuggestRequest, AutosuggestResponse, FavoriteCreate, FavoriteResponse, HistoryCreate, HistoryResponse,
        ConvertResponseV3, AutosuggestResponseV3, CoordinatesModel, SquareModel, AutosuggestSuggestionV3
    )
    from .geocoding import lat_lng_to_words, words_to_lat_lng, autosuggest, get_nearest_place_and_country, get_grid_cell_bounds
except ImportError:
    # Fallback for direct execution/import without package context
    from database import SessionLocal, engine, get_db
    import models
    from schemas import (
        CoordsRequest, WordsRequest, WordsResponse, CoordsResponse,
        AutosuggestRequest, AutosuggestResponse, FavoriteCreate, FavoriteResponse, HistoryCreate, HistoryResponse,
        ConvertResponseV3, AutosuggestResponseV3, CoordinatesModel, SquareModel, AutosuggestSuggestionV3
    )
    from geocoding import lat_lng_to_words, words_to_lat_lng, autosuggest, get_nearest_place_and_country, get_grid_cell_bounds

# Initialize database tables
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="What3Words Clone API", version="1.0.0")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.post("/convert-coords", response_model=WordsResponse)
def convert_coords_to_words(request: CoordsRequest, db: Session = Depends(get_db)):
    """Convert latitude and longitude to three words"""
    try:
        word1, word2, word3 = lat_lng_to_words(request.latitude, request.longitude, request.mode)
        # Log to history
        hist = models.History(
            latitude=request.latitude,
            longitude=request.longitude,
            word1=word1,
            word2=word2,
            word3=word3,
            mode=request.mode
        )
        db.add(hist)
        db.commit()
        return WordsResponse(word1=word1, word2=word2, word3=word3)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/convert-words", response_model=CoordsResponse)
def convert_words_to_coords(request: WordsRequest, db: Session = Depends(get_db)):
    """Convert three words to latitude and longitude"""
    try:
        lat, lng = words_to_lat_lng(request.word1, request.word2, request.word3, request.mode)
        # Log to history
        hist = models.History(
            latitude=lat,
            longitude=lng,
            word1=request.word1.lower(),
            word2=request.word2.lower(),
            word3=request.word3.lower(),
            mode=request.mode
        )
        db.add(hist)
        db.commit()
        return CoordsResponse(latitude=lat, longitude=lng)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/autosuggest", response_model=AutosuggestResponse)
def get_autosuggestions(request: AutosuggestRequest):
    """Retrieve autocomplete and search-as-you-type suggestions ranked by distance"""
    try:
        suggestions = autosuggest(
            query=request.query,
            focus_lat=request.focus_latitude,
            focus_lng=request.focus_longitude,
            mode=request.mode
        )
        return AutosuggestResponse(suggestions=suggestions)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.get("/favorites", response_model=List[FavoriteResponse])
def list_favorites(db: Session = Depends(get_db)):
    """Get all saved favorite locations"""
    return db.query(models.Favorite).order_by(models.Favorite.created_at.desc()).all()

@app.post("/favorites", response_model=FavoriteResponse)
def create_favorite(fav: FavoriteCreate, db: Session = Depends(get_db)):
    """Save a new favorite location"""
    # Check if already exists by words and mode
    existing = db.query(models.Favorite).filter(
        models.Favorite.word1 == fav.word1.lower(),
        models.Favorite.word2 == fav.word2.lower(),
        models.Favorite.word3 == fav.word3.lower(),
        models.Favorite.mode == fav.mode
    ).first()
    if existing:
        # Update name
        existing.name = fav.name
        db.commit()
        db.refresh(existing)
        return existing
        
    db_fav = models.Favorite(
        latitude=fav.latitude,
        longitude=fav.longitude,
        word1=fav.word1.lower(),
        word2=fav.word2.lower(),
        word3=fav.word3.lower(),
        name=fav.name,
        mode=fav.mode
    )
    db.add(db_fav)
    db.commit()
    db.refresh(db_fav)
    return db_fav

@app.delete("/favorites/{fav_id}")
def delete_favorite(fav_id: int, db: Session = Depends(get_db)):
    """Delete a favorite location"""
    db_fav = db.query(models.Favorite).filter(models.Favorite.id == fav_id).first()
    if not db_fav:
        raise HTTPException(status_code=404, detail="Favorite not found")
    db.delete(db_fav)
    db.commit()
    return {"message": "Favorite deleted successfully"}

@app.get("/history", response_model=List[HistoryResponse])
def get_search_history(db: Session = Depends(get_db), limit: int = 15):
    """Retrieve recent queries, ordered by most recent first"""
    return db.query(models.History).order_by(models.History.queried_at.desc()).limit(limit).all()

@app.post("/history", response_model=HistoryResponse)
def add_to_history(hist: HistoryCreate, db: Session = Depends(get_db)):
    """Add a query directly to history"""
    db_hist = models.History(
        latitude=hist.latitude,
        longitude=hist.longitude,
        word1=hist.word1.lower(),
        word2=hist.word2.lower(),
        word3=hist.word3.lower(),
        mode=hist.mode
    )
    db.add(db_hist)
    db.commit()
    db.refresh(db_hist)
    return db_hist

@app.delete("/history")
def clear_search_history(db: Session = Depends(get_db)):
    """Clear all search history"""
    db.query(models.History).delete()
    db.commit()
    return {"message": "Search history cleared successfully"}

@app.get("/v3/convert-to-3wa", response_model=ConvertResponseV3)
def convert_to_3wa(
    coordinates: str,
    language: str = "en",
    mode: str = "global",
    db: Session = Depends(get_db)
):
    """Convert latitude and longitude coordinates to a 3-word address (API v3 style)"""
    try:
        parts = coordinates.split(",")
        if len(parts) != 2:
            raise HTTPException(status_code=400, detail="Invalid coordinates format. Expected 'latitude,longitude'.")
        
        try:
            lat = float(parts[0].strip())
            lng = float(parts[1].strip())
        except ValueError:
            raise HTTPException(status_code=400, detail="Coordinates must be numbers.")

        word1, word2, word3 = lat_lng_to_words(lat, lng, mode)
        nearest_place, country = get_nearest_place_and_country(lat, lng, mode)
        bounds = get_grid_cell_bounds(lat, lng)

        # Log to history
        hist = models.History(
            latitude=lat,
            longitude=lng,
            word1=word1,
            word2=word2,
            word3=word3,
            mode=mode
        )
        db.add(hist)
        db.commit()

        words_str = f"{word1}.{word2}.{word3}"
        return ConvertResponseV3(
            country=country,
            square=SquareModel(
                southwest=CoordinatesModel(lat=bounds["southwest"]["lat"], lng=bounds["southwest"]["lng"]),
                northeast=CoordinatesModel(lat=bounds["northeast"]["lat"], lng=bounds["northeast"]["lng"])
            ),
            nearestPlace=nearest_place,
            coordinates=CoordinatesModel(lat=lat, lng=lng),
            words=words_str,
            language=language,
            map=f"https://w3w.co/{words_str}"
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.get("/v3/convert-to-coordinates", response_model=ConvertResponseV3)
def convert_to_coordinates(
    words: str,
    mode: str = "global",
    db: Session = Depends(get_db)
):
    """Convert three words to latitude and longitude coordinates (API v3 style)"""
    try:
        clean_words = words.lower().strip()
        if clean_words.startswith("///"):
            clean_words = clean_words[3:]
        parts = [p.strip() for p in clean_words.split(".") if p.strip()]
        if len(parts) != 3:
            raise HTTPException(status_code=400, detail="Invalid 3-word format. Expected 'word1.word2.word3'.")

        lat, lng = words_to_lat_lng(parts[0], parts[1], parts[2], mode)
        nearest_place, country = get_nearest_place_and_country(lat, lng, mode)
        bounds = get_grid_cell_bounds(lat, lng)

        # Log to history
        hist = models.History(
            latitude=lat,
            longitude=lng,
            word1=parts[0],
            word2=parts[1],
            word3=parts[2],
            mode=mode
        )
        db.add(hist)
        db.commit()

        words_str = f"{parts[0]}.{parts[1]}.{parts[2]}"
        return ConvertResponseV3(
            country=country,
            square=SquareModel(
                southwest=CoordinatesModel(lat=bounds["southwest"]["lat"], lng=bounds["southwest"]["lng"]),
                northeast=CoordinatesModel(lat=bounds["northeast"]["lat"], lng=bounds["northeast"]["lng"])
            ),
            nearestPlace=nearest_place,
            coordinates=CoordinatesModel(lat=lat, lng=lng),
            words=words_str,
            language="en",
            map=f"https://w3w.co/{words_str}"
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.get("/v3/autosuggest", response_model=AutosuggestResponseV3)
def get_autosuggest_v3(
    input: str,
    focus: Optional[str] = None,
    mode: str = "global"
):
    """Retrieve autocomplete suggestions (API v3 style)"""
    try:
        focus_lat = None
        focus_lng = None
        if focus:
            focus_parts = focus.split(",")
            if len(focus_parts) == 2:
                try:
                    focus_lat = float(focus_parts[0].strip())
                    focus_lng = float(focus_parts[1].strip())
                except ValueError:
                    pass

        raw_suggestions = autosuggest(
            query=input,
            focus_lat=focus_lat,
            focus_lng=focus_lng,
            mode=mode
        )

        suggestions = []
        for i, s in enumerate(raw_suggestions):
            s_lat = s["latitude"]
            s_lng = s["longitude"]
            nearest_place, country = get_nearest_place_and_country(s_lat, s_lng, mode)
            suggestions.append(AutosuggestSuggestionV3(
                country=country,
                nearestPlace=nearest_place,
                words=s["words"],
                distanceToFocusKm=s["distance_km"],
                language="en",
                rank=i + 1
            ))

        return AutosuggestResponseV3(suggestions=suggestions)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.get("/")
def read_root():
    return {"message": "What3Words Clone API"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8081)