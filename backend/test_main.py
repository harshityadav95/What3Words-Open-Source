from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_convert_coords():
    response = client.post("/convert-coords", json={"latitude": 51.5074, "longitude": -0.1278})
    assert response.status_code == 200
    data = response.json()
    assert "word1" in data
    assert "word2" in data
    assert "word3" in data

def test_convert_words():
    # First get some words
    response = client.post("/convert-coords", json={"latitude": 51.5074, "longitude": -0.1278})
    words = response.json()
    
    # Then convert back
    response = client.post("/convert-words", json={
        "word1": words["word1"],
        "word2": words["word2"],
        "word3": words["word3"]
    })
    assert response.status_code == 200
    data = response.json()
    assert "latitude" in data
    assert "longitude" in data

def test_invalid_coords():
    response = client.post("/convert-coords", json={"latitude": 100, "longitude": -0.1278})
    assert response.status_code == 400

def test_invalid_words():
    response = client.post("/convert-words", json={"word1": "invalid", "word2": "words", "word3": "here"})
    assert response.status_code == 400

def test_autosuggest_endpoint():
    response = client.post("/autosuggest", json={"query": "apple.banana.c", "focus_latitude": 51.5074, "focus_longitude": -0.1278})
    assert response.status_code == 200
    data = response.json()
    assert "suggestions" in data

def test_favorites_endpoints():
    fav_data = {
        "latitude": 51.5074,
        "longitude": -0.1278,
        "word1": "apple",
        "word2": "banana",
        "word3": "cherry",
        "name": "London Office",
        "mode": "global"
    }
    response = client.post("/favorites", json=fav_data)
    assert response.status_code == 200
    fav = response.json()
    assert fav["name"] == "London Office"
    assert "id" in fav
    
    response = client.get("/favorites")
    assert response.status_code == 200
    favs = response.json()
    assert len(favs) > 0
    
    response = client.delete(f"/favorites/{fav['id']}")
    assert response.status_code == 200
    assert response.json()["message"] == "Favorite deleted successfully"

def test_history_endpoints():
    client.post("/convert-coords", json={"latitude": 51.5074, "longitude": -0.1278})
    
    response = client.get("/history")
    assert response.status_code == 200
    history = response.json()
    assert len(history) > 0
    
    response = client.delete("/history")
    assert response.status_code == 200
    
    response = client.get("/history")
    assert response.status_code == 200
    assert len(response.json()) == 0

def test_favorite_already_exists():
    fav_data_1 = {
        "latitude": 51.5074,
        "longitude": -0.1278,
        "word1": "apple",
        "word2": "banana",
        "word3": "cherry",
        "name": "London Office 1",
        "mode": "global"
    }
    response1 = client.post("/favorites", json=fav_data_1)
    assert response1.status_code == 200
    id1 = response1.json()["id"]

    fav_data_2 = {
        "latitude": 51.5074,
        "longitude": -0.1278,
        "word1": "apple",
        "word2": "banana",
        "word3": "cherry",
        "name": "London Office 2",
        "mode": "global"
    }
    response2 = client.post("/favorites", json=fav_data_2)
    assert response2.status_code == 200
    assert response2.json()["id"] == id1
    assert response2.json()["name"] == "London Office 2"

    client.delete(f"/favorites/{id1}")

def test_delete_favorite_not_found():
    response = client.delete("/favorites/99999")
    assert response.status_code == 404

def test_add_to_history_route():
    hist_data = {
        "latitude": 10.0,
        "longitude": 20.0,
        "word1": "apple",
        "word2": "banana",
        "word3": "cherry",
        "mode": "global"
    }
    response = client.post("/history", json=hist_data)
    assert response.status_code == 200
    assert response.json()["word1"] == "apple"

def test_read_root():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {"message": "What3Words Clone API"}

def test_convert_words_exception():
    from unittest.mock import patch
    with patch("main.words_to_lat_lng", side_effect=RuntimeError("Generic Error")):
        response = client.post("/convert-words", json={"word1": "apple", "word2": "banana", "word3": "cherry"})
        assert response.status_code == 500

def test_autosuggest_exception():
    from unittest.mock import patch
    with patch("main.autosuggest", side_effect=RuntimeError("Autosuggest Error")):
        response = client.post("/autosuggest", json={"query": "apple"})
        assert response.status_code == 400

def test_v3_convert_to_3wa():
    # Test valid coords
    response = client.get("/v3/convert-to-3wa", params={"coordinates": "51.5074,-0.1278"})
    assert response.status_code == 200
    data = response.json()
    assert "words" in data
    assert "country" in data
    assert "square" in data
    assert "nearestPlace" in data
    assert "coordinates" in data
    assert "language" in data
    assert "map" in data
    assert data["coordinates"]["lat"] == 51.5074
    assert data["coordinates"]["lng"] == -0.1278

    # Test invalid coordinates format
    response = client.get("/v3/convert-to-3wa", params={"coordinates": "51.5074"})
    assert response.status_code == 400

    # Test non-numeric coordinates
    response = client.get("/v3/convert-to-3wa", params={"coordinates": "lat,lng"})
    assert response.status_code == 400

    # Test invalid latitude
    response = client.get("/v3/convert-to-3wa", params={"coordinates": "100.0,-0.1278"})
    assert response.status_code == 400

def test_v3_convert_to_coordinates():
    # First get a valid 3-word address from v3 API
    response = client.get("/v3/convert-to-3wa", params={"coordinates": "51.5074,-0.1278"})
    words = response.json()["words"]

    # Convert back to coordinates
    response = client.get("/v3/convert-to-coordinates", params={"words": words})
    assert response.status_code == 200
    data = response.json()
    assert "coordinates" in data
    assert "square" in data
    assert "nearestPlace" in data
    assert "country" in data

    # Try with leading triple slashes
    response = client.get("/v3/convert-to-coordinates", params={"words": f"///{words}"})
    assert response.status_code == 200

    # Test invalid format
    response = client.get("/v3/convert-to-coordinates", params={"words": "apple.banana"})
    assert response.status_code == 400

    # Test non-existent words
    response = client.get("/v3/convert-to-coordinates", params={"words": "x1y2z3.a1b2c3.d1e2f3"})
    assert response.status_code == 400

def test_v3_autosuggest():
    response = client.get("/v3/autosuggest", params={"input": "apple.banana.c", "focus": "51.5074,-0.1278"})
    assert response.status_code == 200
    data = response.json()
    assert "suggestions" in data
    assert len(data["suggestions"]) > 0
    s = data["suggestions"][0]
    assert "words" in s
    assert "country" in s
    assert "nearestPlace" in s
    assert "distanceToFocusKm" in s
    assert "rank" in s

    # Test without focus
    response = client.get("/v3/autosuggest", params={"input": "apple.banana.c"})
    assert response.status_code == 200

    # Test with invalid focus format
    response = client.get("/v3/autosuggest", params={"input": "apple.banana.c", "focus": "invalid,focus"})
    assert response.status_code == 200

def test_v3_autosuggest_exception():
    from unittest.mock import patch
    with patch("main.autosuggest", side_effect=RuntimeError("Autosuggest Error")):
        response = client.get("/v3/autosuggest", params={"input": "apple"})
        assert response.status_code == 400

def test_main_package_import():
    import sys
    import importlib
    from unittest.mock import patch

    original_package = getattr(importlib.import_module("main"), "__package__", None)
    
    sys.modules["backend"] = sys.modules[__name__]
    import main
    main.__package__ = "backend"
    try:
        importlib.reload(main)
    except Exception:
        pass
        
    main.__package__ = original_package

def test_main_block():
    import os
    from unittest.mock import patch
    with patch("uvicorn.run") as mock_run:
        current_dir = os.path.dirname(os.path.abspath(__file__))
        main_path = os.path.join(current_dir, "main.py")
        with open(main_path, "r") as f:
            code = compile(f.read(), "main.py", "exec")
        
        global_ns = {
            "__name__": "__main__",
            "__file__": main_path,
        }
        exec(code, global_ns)
        mock_run.assert_called_once()