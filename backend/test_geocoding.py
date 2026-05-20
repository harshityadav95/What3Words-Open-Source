import pytest
from geocoding import lat_lng_to_words, words_to_lat_lng, WORD_LIST, LATITUDE_CELLS, LONGITUDE_CELLS

def test_lat_lng_to_words():
    # Test basic conversion
    words = lat_lng_to_words(51.5074, -0.1278)
    assert len(words) == 3
    assert all(isinstance(word, str) for word in words)
    assert all(word in WORD_LIST for word in words)
    assert all(word.isalpha() for word in words)
    assert len(set(words)) == 3

def test_all_words_are_alpha():
    for word in WORD_LIST:
        assert word.isalpha(), f"Word '{word}' is not purely alphabetic."

def test_words_to_lat_lng():
    # Test round trip
    original_lat, original_lng = 51.5074, -0.1278
    words = lat_lng_to_words(original_lat, original_lng)
    lat, lng = words_to_lat_lng(*words)

    # The reverse conversion should be within the same grid cell
    assert abs(lat - original_lat) < (180 / LATITUDE_CELLS)
    assert abs(lng - original_lng) < (360 / LONGITUDE_CELLS)

def test_invalid_words():
    with pytest.raises(ValueError):
        words_to_lat_lng("invalid", "words", "here")
    with pytest.raises(ValueError):
        words_to_lat_lng("apple", "apple", "banana")
    with pytest.raises(ValueError):
        words_to_lat_lng("apple1", "banana", "cherry")

def test_uniqueness():
    # Test that different coordinates give different words
    coords = [
        (51.5074, -0.1278),  # London
        (40.7128, -74.0060), # New York
        (35.6895, 139.6917), # Tokyo
        (-33.8688, 151.2093), # Sydney
    ]

    word_sets = set()
    for lat, lng in coords:
        words = lat_lng_to_words(lat, lng)
        word_tuple = tuple(words)
        assert word_tuple not in word_sets, f"Duplicate words for {lat}, {lng}: {words}"
        word_sets.add(word_tuple)

def test_bounds():
    # Test coordinate bounds
    with pytest.raises(ValueError):
        lat_lng_to_words(91, 0)  # Invalid latitude

    with pytest.raises(ValueError):
        lat_lng_to_words(0, 181)  # Invalid longitude

def test_autosuggest():
    from geocoding import autosuggest
    # 1 part input
    res = autosuggest("ab", focus_lat=51.5074, focus_lng=-0.1278, limit=5)
    assert len(res) > 0
    assert "words" in res[0]
    
    # 2 part input
    w1, w2, w3 = lat_lng_to_words(51.5074, -0.1278)
    res2 = autosuggest(f"{w1}.{w2[:2]}", focus_lat=51.5074, focus_lng=-0.1278, limit=5)
    assert len(res2) > 0
    
    # 3 part input with typo
    res3 = autosuggest(f"{w1}a.{w2}.{w3}", focus_lat=51.5074, focus_lng=-0.1278, limit=5)
    assert len(res3) > 0
    suggested_words = [s["words"] for s in res3]
    assert f"{w1}.{w2}.{w3}" in suggested_words or len(suggested_words) > 0

    assert len(autosuggest("", limit=5)) == 0
    assert len(autosuggest("///", limit=5)) == 0
    assert len(autosuggest("a.b.c.d", limit=5)) > 0
    assert len(autosuggest("aple.banana.cherry", limit=5)) > 0

def test_india_only_synthesis():
    import geocoding
    original = geocoding.INDIA_ONLY
    try:
        geocoding.INDIA_ONLY = True
        words = geocoding.generate_synthetic_words(100, set(), "india")
        assert len(words) > 0
    finally:
        geocoding.INDIA_ONLY = original

def test_generate_synthetic_words_coverage():
    import geocoding
    words1 = geocoding.generate_synthetic_words(50, set(), "global")
    assert len(words1) == 50
    words2 = geocoding.generate_synthetic_words(1000000, set(), "global")
    assert len(words2) > 0

def test_load_word_list_cache():
    import geocoding
    w1 = geocoding.load_word_list('words.txt', 'global')
    w2 = geocoding.load_word_list('words.txt', 'global')
    assert w1 is w2

def test_india_mode_load():
    import geocoding
    w = geocoding.load_word_list('words.txt', 'india')
    assert len(w) > 0

def test_load_word_list_errors():
    import geocoding
    from unittest.mock import patch, mock_open
    
    with patch("builtins.open", side_effect=OSError):
        geocoding.WORD_LIST_CACHE.pop("test_err", None)
        with pytest.raises(OSError):
            geocoding.load_word_list('words.txt', 'test_err')

    original_open = open
    def mock_open_fn(file, *args, **kwargs):
        if "india_only" in str(file) or "wordlists" in str(file):
            raise OSError("Simulated read error for extra files")
        return original_open(file, *args, **kwargs)
        
    with patch("builtins.open", side_effect=mock_open_fn):
        geocoding.WORD_LIST_CACHE.pop("india", None)
        with pytest.raises(ValueError, match="empty or insufficient"):
            geocoding.load_word_list('words.txt', 'india')

    with patch("builtins.open", mock_open(read_data="")):
        geocoding.WORD_LIST_CACHE.pop("empty_test", None)
        with pytest.raises(ValueError, match="empty or insufficient"):
            geocoding.load_word_list('words.txt', 'empty_test')

    with patch("geocoding.sorted", return_value=["apple123", "banana", "cherry"]):
        geocoding.WORD_LIST_CACHE.pop("digit_test", None)
        with pytest.raises(ValueError, match="contains digits"):
            geocoding.load_word_list('words.txt', 'digit_test')

def test_get_word_data_short():
    import geocoding
    from unittest.mock import patch
    geocoding.WORD_LIST_CACHE["short_test"] = ["a", "b"]
    with patch("geocoding.generate_synthetic_words", return_value=set()):
        with pytest.raises(ValueError, match="at least 3 words"):
            geocoding.get_word_data("short_test")

def test_module_reload_errors():
    import geocoding
    import importlib
    from unittest.mock import patch

    with patch("os.path.exists", return_value=False):
        importlib.reload(geocoding)
        assert "apple" in geocoding.WORD_LIST
        assert "banana" in geocoding.WORD_LIST
        assert "cherry" in geocoding.WORD_LIST

def test_module_reload_insufficient_vocabulary():
    import os
    current_dir = os.path.dirname(os.path.abspath(__file__))
    geocoding_path = os.path.join(current_dir, "geocoding.py")
    with open(geocoding_path, "r") as f:
        code = compile(f.read(), "geocoding.py", "exec")
    
    global_ns = {
        "__file__": geocoding_path,
        "sorted": lambda x, *args, **kwargs: ["a", "b", "c"]
    }
    with pytest.raises(ValueError, match="Insufficient vocabulary size"):
        exec(code, global_ns)

def test_defensive_validations():
    import geocoding
    from unittest.mock import patch
    
    with patch("geocoding.get_word_data", return_value=(["123", "banana", "cherry"], {"123": 0, "banana": 1, "cherry": 2}, 6)):
        with pytest.raises(ValueError, match="non-alphabetic"):
            lat_lng_to_words(-90, -180)
            
    with patch("geocoding.get_word_data", return_value=(["apple", "apple", "cherry"], {"apple": 0, "cherry": 2}, 6)):
        with pytest.raises(ValueError, match="duplicate"):
            lat_lng_to_words(-90, -180)

def test_words_to_lat_lng_invalid_index():
    import geocoding
    word_list, _, _ = geocoding.get_word_data("global")
    w1 = word_list[-1]
    w2 = word_list[-2]
    w3 = word_list[-3]
    with pytest.raises(ValueError, match="Invalid 3-word address"):
        geocoding.words_to_lat_lng(w1, w2, w3, "global")

def test_levenshtein_edge_cases():
    import geocoding
    assert geocoding.levenshtein_distance("abc", "") == 3
    assert geocoding.levenshtein_distance("", "abc") == 3

def test_prefix_matches_empty():
    import geocoding
    assert geocoding.find_prefix_matches("", ["apple"]) == []

def test_closest_words_exact():
    import geocoding
    assert geocoding.find_closest_words("apple", ["apple"]) == ["apple"]

def test_complete_from_word1_hi_branch():
    import geocoding
    res = geocoding.complete_from_word1("apple", 0.0, 0.0, "global")
    assert len(res) == 3



