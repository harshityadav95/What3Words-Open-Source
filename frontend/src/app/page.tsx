'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';

// Dynamically import Leaflet Map component to avoid SSR window reference issues
const MapComponent = dynamic(() => import('../components/MapComponent'), { ssr: false });

import 'leaflet/dist/leaflet.css';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:8081';

interface Suggestion {
  words: string;
  latitude: number;
  longitude: number;
  distance_km: number | null;
}

interface GridLocation {
  id: number;
  word1: string;
  word2: string;
  word3: string;
  latitude: number;
  longitude: number;
  name?: string;
}

export default function Home() {
  const [mode, setMode] = useState<'global' | 'india'>('global');
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [selectedCoords, setSelectedCoords] = useState<[number, number] | null>(null);
  const [activeWords, setActiveWords] = useState('');

  // Sidebar Tabs
  const [activeTab, setActiveTab] = useState<'favorites' | 'history' | 'convert'>('favorites');
  const [favorites, setFavorites] = useState<GridLocation[]>([]);
  const [history, setHistory] = useState<GridLocation[]>([]);

  // Direct Conversion Inputs
  const [directLat, setDirectLat] = useState('');
  const [directLng, setDirectLng] = useState('');
  const [directW1, setDirectW1] = useState('');
  const [directW2, setDirectW2] = useState('');
  const [directW3, setDirectW3] = useState('');

  // Modals & UI status
  const [favoriteName, setFavoriteName] = useState('');
  const [isSavingFavorite, setIsSavingFavorite] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Toast Helper
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  // Fetch initial data
  useEffect(() => {
    fetchFavorites();
    fetchHistory();
  }, []);

  // Deep linking: parse query address if present in URL
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const addr = params.get('addr');
      const paramMode = params.get('mode') as 'global' | 'india' || 'global';
      if (addr) {
        const parts = addr.toLowerCase().replace('///', '').split('.');
        if (parts.length === 3) {
          setMode(paramMode);
          convertWords(parts[0], parts[1], parts[2], paramMode);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchFavorites = async () => {
    try {
      const res = await fetch(`${API_BASE}/favorites`);
      if (res.ok) {
        const data = await res.json();
        setFavorites(data);
      }
    } catch (e) {
      console.error('Error fetching favorites:', e);
    }
  };

  const fetchHistory = async () => {
    try {
      const res = await fetch(`${API_BASE}/history`);
      if (res.ok) {
        const data = await res.json();
        setHistory(data);
      }
    } catch (e) {
      console.error('Error fetching history:', e);
    }
  };

  // Search autocomplete handler
  const handleSearchChange = async (val: string) => {
    setSearchQuery(val);
    const cleanVal = val.startsWith('///') ? val.slice(3) : val;
    if (!cleanVal.trim()) {
      setSuggestions([]);
      return;
    }

    // Pass focus coordinates (map center) if available to rank suggestions close to view
    const focusLat = selectedCoords ? selectedCoords[0] : 51.5074;
    const focusLng = selectedCoords ? selectedCoords[1] : -0.1278;

    try {
      const res = await fetch(`${API_BASE}/autosuggest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: cleanVal,
          focus_latitude: focusLat,
          focus_longitude: focusLng,
          mode,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSuggestions(data.suggestions || []);
      }
    } catch (e) {
      console.error('Autosuggest connection error:', e);
    }
  };

  // Select a suggestions from list
  const selectSuggestion = (words: string, lat: number, lng: number) => {
    setSelectedCoords([lat, lng]);
    setActiveWords(words);
    setSearchQuery(`///${words}`);
    setSuggestions([]);
    
    // Save search query into history
    addSearchToHistory(lat, lng, words);
  };

  // Helper to add explicit search selection to history
  const addSearchToHistory = async (lat: number, lng: number, words: string) => {
    const parts = words.split('.');
    if (parts.length !== 3) return;
    try {
      await fetch(`${API_BASE}/history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: lat,
          longitude: lng,
          word1: parts[0],
          word2: parts[1],
          word3: parts[2],
          mode,
        }),
      });
      fetchHistory();
    } catch (e) {
      console.error('Error writing to history:', e);
    }
  };

  // Handle map click snaped locations
  const handleLocationSelect = async (lat: number, lng: number) => {
    setSelectedCoords([lat, lng]);
    try {
      const res = await fetch(`${API_BASE}/convert-coords`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: lat, longitude: lng, mode }),
      });
      if (res.ok) {
        const data = await res.json();
        const words = `${data.word1}.${data.word2}.${data.word3}`;
        setActiveWords(words);
        setSearchQuery(`///${words}`);
        fetchHistory();
      }
    } catch (e) {
      console.error('Error converting coordinates:', e);
    }
  };

  // Convert 3 words to coordinates manually
  const convertWords = async (w1: string, w2: string, w3: string, paramMode?: 'global' | 'india') => {
    const activeMode = paramMode || mode;
    if (!w1.trim() || !w2.trim() || !w3.trim()) {
      showToast('All three words are required', 'error');
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/convert-words`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          word1: w1.trim().toLowerCase(),
          word2: w2.trim().toLowerCase(),
          word3: w3.trim().toLowerCase(),
          mode: activeMode,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        const formattedWords = `${w1.trim()}.${w2.trim()}.${w3.trim()}`;
        setSelectedCoords([data.latitude, data.longitude]);
        setActiveWords(formattedWords);
        setSearchQuery(`///${formattedWords}`);
        showToast('Coordinates found!', 'success');
        fetchHistory();
      } else {
        showToast(data.detail || 'Failed to locate words', 'error');
      }
    } catch {
      showToast('Error connecting to API server', 'error');
    }
  };

  // Convert lat/lng to words manually
  const convertCoords = async () => {
    const latVal = parseFloat(directLat);
    const lngVal = parseFloat(directLng);
    if (isNaN(latVal) || latVal < -90 || latVal > 90) {
      showToast('Latitude must be between -90 and 90', 'error');
      return;
    }
    if (isNaN(lngVal) || lngVal < -180 || lngVal > 180) {
      showToast('Longitude must be between -180 and 180', 'error');
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/convert-coords`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: latVal, longitude: lngVal, mode }),
      });
      const data = await res.json();
      if (res.ok) {
        const words = `${data.word1}.${data.word2}.${data.word3}`;
        setSelectedCoords([latVal, lngVal]);
        setActiveWords(words);
        setSearchQuery(`///${words}`);
        showToast('Grid cell loaded!', 'success');
        fetchHistory();
      } else {
        showToast(data.detail || 'Conversion failed', 'error');
      }
    } catch {
      showToast('Error connecting to API server', 'error');
    }
  };

  // Favorites logic
  const saveFavorite = async () => {
    if (!activeWords || !selectedCoords) return;
    const parts = activeWords.split('.');
    if (parts.length !== 3) return;

    try {
      const res = await fetch(`${API_BASE}/favorites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: selectedCoords[0],
          longitude: selectedCoords[1],
          word1: parts[0],
          word2: parts[1],
          word3: parts[2],
          name: favoriteName.trim() || `Location: ${activeWords}`,
          mode,
        }),
      });
      if (res.ok) {
        setFavoriteName('');
        setIsSavingFavorite(false);
        showToast('Saved to favorites!', 'success');
        fetchFavorites();
      } else {
        showToast('Could not save favorite', 'error');
      }
    } catch {
      showToast('Connection error', 'error');
    }
  };

  const deleteFavorite = async (id: number) => {
    try {
      const res = await fetch(`${API_BASE}/favorites/${id}`, { method: 'DELETE' });
      if (res.ok) {
        showToast('Favorite removed', 'info');
        fetchFavorites();
      }
    } catch {
      showToast('Error removing favorite', 'error');
    }
  };

  const clearHistory = async () => {
    try {
      const res = await fetch(`${API_BASE}/history`, { method: 'DELETE' });
      if (res.ok) {
        showToast('Search history cleared', 'info');
        fetchHistory();
      }
    } catch {
      showToast('Error clearing history', 'error');
    }
  };

  // Copy shareable deep link to clipboard
  const copyShareLink = () => {
    if (!activeWords) return;
    const shareUrl = `${window.location.origin}?addr=${activeWords}&mode=${mode}`;
    navigator.clipboard.writeText(shareUrl)
      .then(() => showToast('Share link copied to clipboard!', 'success'))
      .catch(() => showToast('Failed to copy link', 'error'));
  };

  return (
    <div className="flex flex-col md:flex-row h-screen w-screen overflow-hidden bg-slate-900 text-slate-100 font-sans">
      
      {/* Toast Alert */}
      {toast && (
        <div className={`fixed top-4 right-4 z-[9999] px-4 py-3 rounded-lg shadow-2xl transition-all duration-300 text-sm font-semibold border flex items-center gap-2 animate-bounce
          ${toast.type === 'success' ? 'bg-emerald-950 text-emerald-300 border-emerald-500' : ''}
          ${toast.type === 'error' ? 'bg-rose-950 text-rose-300 border-rose-500' : ''}
          ${toast.type === 'info' ? 'bg-sky-950 text-sky-300 border-sky-500' : ''}
        `}>
          <span>{toast.message}</span>
        </div>
      )}

      {/* Left Sidebar Pane */}
      <aside className="w-full md:w-[420px] bg-slate-950 border-b md:border-b-0 md:border-r border-slate-800 flex flex-col h-[50vh] md:h-full z-[1000] shrink-0">
        
        {/* Title Brand Header */}
        <header className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold tracking-tight text-rose-600">{"///"}</span>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-rose-500 to-amber-500 bg-clip-text text-transparent">
              what3words
            </h1>
            <span className="text-[10px] text-slate-500 border border-slate-800 px-1.5 py-0.5 rounded uppercase font-semibold">
              Clone
            </span>
          </div>
          
          {/* Mode Selector Toggle Switch */}
          <div className="flex bg-slate-900 p-0.5 rounded-full border border-slate-800 text-xs font-semibold relative">
            <button
              onClick={() => {
                setMode('global');
                setSuggestions([]);
              }}
              className={`px-3 py-1 rounded-full transition-all duration-200 ${
                mode === 'global' ? 'bg-rose-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              Global
            </button>
            <button
              onClick={() => {
                setMode('india');
                setSuggestions([]);
              }}
              className={`px-3 py-1 rounded-full transition-all duration-200 ${
                mode === 'india' ? 'bg-rose-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              India
            </button>
          </div>
        </header>

        {/* Search Bar Container */}
        <div className="p-4 border-b border-slate-800 relative bg-slate-950/60 backdrop-blur-md">
          <div className="relative flex items-center">
            <span className="absolute left-4 text-rose-600 font-bold text-lg select-none">{"///"}</span>
            <input
              type="text"
              placeholder="index.word.address or search..."
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full bg-slate-900 text-white placeholder-slate-500 pl-11 pr-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent transition-all text-sm font-semibold"
            />
          </div>

          {/* Autocomplete Suggestions Box */}
          {suggestions.length > 0 && (
            <ul className="absolute left-4 right-4 mt-2 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden max-h-60 overflow-y-auto z-[2000] divide-y divide-slate-800/50 backdrop-blur-xl">
              {suggestions.map((item, idx) => (
                <li key={idx}>
                  <button
                    onClick={() => selectSuggestion(item.words, item.latitude, item.longitude)}
                    className="w-full px-4 py-3 hover:bg-slate-850 flex items-center justify-between text-left group transition-all"
                  >
                    <div>
                      <span className="text-rose-600 font-bold mr-1">{"///"}</span>
                      <span className="text-slate-100 font-semibold group-hover:text-rose-500 transition-colors text-sm">
                        {item.words}
                      </span>
                    </div>
                    {item.distance_km !== null && (
                      <span className="text-xs text-slate-500 font-mono">
                        ~{item.distance_km.toFixed(1)} km
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Active Address Action Area (Glassmorphism card) */}
        {activeWords && selectedCoords && (
          <div className="p-4 bg-slate-950/80 border-b border-slate-800">
            <div className="bg-gradient-to-b from-rose-950/30 to-slate-900/50 rounded-2xl p-4 border border-rose-500/20 shadow-lg relative overflow-hidden group">
              <div className="absolute -top-12 -right-12 w-24 h-24 bg-rose-500/10 rounded-full blur-xl group-hover:bg-rose-500/20 transition-all duration-500"></div>
              
              <p className="text-[10px] text-rose-400 font-bold uppercase tracking-wider mb-1">Active Address</p>
              <h2 className="text-xl font-bold text-rose-500 font-mono tracking-tight flex items-center">
                <span className="text-rose-600 select-none mr-1.5">{"///"}</span>
                {activeWords}
              </h2>
              
              <p className="text-xs text-slate-400 mt-1.5 font-mono">
                {selectedCoords[0].toFixed(6)}, {selectedCoords[1].toFixed(6)}
              </p>

              {/* Action Buttons */}
              <div className="flex gap-2 mt-4">
                <button
                  onClick={() => setIsSavingFavorite(true)}
                  className="flex-1 bg-rose-600/20 text-rose-300 border border-rose-500/30 hover:bg-rose-600 hover:text-white px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.907c.961 0 1.36 1.237.588 1.81l-3.974 2.886a1 1 0 00-.364 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.886a1 1 0 00-1.176 0l-3.976 2.886c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.364-1.118L2.98 9.42c-.772-.572-.373-1.81.588-1.81h4.906a1 1 0 00.951-.69l1.519-4.674z" />
                  </svg>
                  Favorite
                </button>
                <button
                  onClick={copyShareLink}
                  className="flex-1 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 10.742l4.887 2.443m0 0a3.499 3.499 0 104.888-2.443 3.5 3.5 0 00-4.888 2.443zm-4.887 0a3.499 3.499 0 11-4.888-2.443 3.5 3.5 0 014.888 2.443z" />
                  </svg>
                  Share
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Favorite Saving Input Field */}
        {isSavingFavorite && (
          <div className="p-4 bg-slate-950 border-b border-slate-800 animate-fadeIn">
            <h3 className="text-xs font-bold text-rose-400 mb-2 uppercase">Save favorite location</h3>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Name (e.g. Home, Office)"
                value={favoriteName}
                onChange={(e) => setFavoriteName(e.target.value)}
                className="flex-1 bg-slate-900 text-white pl-3 pr-2 py-2 rounded-lg border border-slate-800 focus:outline-none focus:ring-1 focus:ring-rose-500 text-xs font-semibold"
              />
              <button
                onClick={saveFavorite}
                className="bg-rose-600 hover:bg-rose-755 text-white px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer"
              >
                Save
              </button>
              <button
                onClick={() => setIsSavingFavorite(false)}
                className="bg-slate-900 text-slate-400 hover:text-white px-3 py-2 rounded-lg text-xs border border-slate-800 transition-all cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Navigation Tabs Header */}
        <nav className="flex border-b border-slate-800 bg-slate-950 text-xs font-bold shrink-0">
          <button
            onClick={() => setActiveTab('favorites')}
            className={`flex-1 py-3 text-center transition-all ${
              activeTab === 'favorites' ? 'text-rose-500 border-b-2 border-rose-500' : 'text-slate-400 hover:text-white'
            }`}
          >
            Favorites ({favorites.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex-1 py-3 text-center transition-all ${
              activeTab === 'history' ? 'text-rose-500 border-b-2 border-rose-500' : 'text-slate-400 hover:text-white'
            }`}
          >
            Recents ({history.length})
          </button>
          <button
            onClick={() => setActiveTab('convert')}
            className={`flex-1 py-3 text-center transition-all ${
              activeTab === 'convert' ? 'text-rose-500 border-b-2 border-rose-500' : 'text-slate-400 hover:text-white'
            }`}
          >
            Convert
          </button>
        </nav>

        {/* Sidebar Content Area */}
        <div className="flex-1 overflow-y-auto bg-slate-950/40 p-4">
          
          {/* Tab 1: Favorites List */}
          {activeTab === 'favorites' && (
            <div className="space-y-3">
              {favorites.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-sm">
                  No saved places yet. Mark a cell and click &quot;Favorite&quot; to save.
                </div>
              ) : (
                favorites.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between group hover:border-rose-500/30 transition-all duration-200"
                  >
                    <button
                      onClick={() => {
                        setSelectedCoords([item.latitude, item.longitude]);
                        setActiveWords(`${item.word1}.${item.word2}.${item.word3}`);
                        setSearchQuery(`///${item.word1}.${item.word2}.${item.word3}`);
                      }}
                      className="flex-1 text-left"
                    >
                      <p className="font-semibold text-slate-100 text-sm">{item.name}</p>
                      <p className="font-mono text-rose-500 text-xs mt-1">
                        {"///"}{item.word1}.{item.word2}.{item.word3}
                      </p>
                    </button>
                    <button
                      onClick={() => deleteFavorite(item.id)}
                      className="text-slate-500 hover:text-rose-500 p-1.5 rounded-lg hover:bg-slate-800 transition-all"
                      title="Remove Favorite"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 2: Search History List */}
          {activeTab === 'history' && (
            <div className="space-y-3">
              {history.length > 0 && (
                <div className="flex justify-end mb-2">
                  <button
                    onClick={clearHistory}
                    className="text-xs text-rose-500 hover:text-rose-400 font-semibold cursor-pointer"
                  >
                    Clear History
                  </button>
                </div>
              )}
              {history.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-sm">
                  Search history is empty.
                </div>
              ) : (
                history.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSelectedCoords([item.latitude, item.longitude]);
                      setActiveWords(`${item.word1}.${item.word2}.${item.word3}`);
                      setSearchQuery(`///${item.word1}.${item.word2}.${item.word3}`);
                    }}
                    className="w-full p-3 bg-slate-900 border border-slate-800 hover:border-rose-500/20 rounded-xl text-left flex flex-col transition-all duration-200"
                  >
                    <span className="font-mono text-rose-500 text-sm">
                      {"///"}{item.word1}.{item.word2}.{item.word3}
                    </span>
                    <span className="text-[10px] text-slate-500 mt-1 font-mono">
                      {item.latitude.toFixed(6)}, {item.longitude.toFixed(6)}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {/* Tab 3: Direct Conversion Input Panel */}
          {activeTab === 'convert' && (
            <div className="space-y-6">
              
              {/* Coordinates to Words Form */}
              <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
                <h3 className="text-xs font-bold text-rose-500 uppercase tracking-wider mb-3">Coords to Words</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] text-slate-500 font-bold uppercase mb-1">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="e.g. 51.5074"
                      value={directLat}
                      onChange={(e) => setDirectLat(e.target.value)}
                      className="w-full bg-slate-950 text-white placeholder-slate-700 px-3 py-2 rounded-lg border border-slate-800 focus:outline-none focus:ring-1 focus:ring-rose-500 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 font-bold uppercase mb-1">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="e.g. -0.1278"
                      value={directLng}
                      onChange={(e) => setDirectLng(e.target.value)}
                      className="w-full bg-slate-950 text-white placeholder-slate-700 px-3 py-2 rounded-lg border border-slate-800 focus:outline-none focus:ring-1 focus:ring-rose-500 text-xs font-semibold"
                    />
                  </div>
                  <button
                    onClick={convertCoords}
                    className="w-full bg-rose-600 hover:bg-rose-700 text-white py-2 rounded-lg text-xs font-bold transition-all cursor-pointer"
                  >
                    Locate Coordinate Grid
                  </button>
                </div>
              </div>

              {/* Words to Coordinates Form */}
              <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
                <h3 className="text-xs font-bold text-rose-500 uppercase tracking-wider mb-3">Words to Coords</h3>
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[9px] text-slate-550 font-bold uppercase mb-1">Word 1</label>
                      <input
                        type="text"
                        placeholder="index"
                        value={directW1}
                        onChange={(e) => setDirectW1(e.target.value)}
                        className="w-full bg-slate-950 text-white placeholder-slate-700 px-2 py-2 rounded-lg border border-slate-800 focus:outline-none focus:ring-1 focus:ring-rose-500 text-xs text-center font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] text-slate-550 font-bold uppercase mb-1">Word 2</label>
                      <input
                        type="text"
                        placeholder="word"
                        value={directW2}
                        onChange={(e) => setDirectW2(e.target.value)}
                        className="w-full bg-slate-950 text-white placeholder-slate-700 px-2 py-2 rounded-lg border border-slate-800 focus:outline-none focus:ring-1 focus:ring-rose-500 text-xs text-center font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] text-slate-550 font-bold uppercase mb-1">Word 3</label>
                      <input
                        type="text"
                        placeholder="address"
                        value={directW3}
                        onChange={(e) => setDirectW3(e.target.value)}
                        className="w-full bg-slate-950 text-white placeholder-slate-700 px-2 py-2 rounded-lg border border-slate-800 focus:outline-none focus:ring-1 focus:ring-rose-500 text-xs text-center font-semibold"
                      />
                    </div>
                  </div>
                  <button
                    onClick={() => convertWords(directW1, directW2, directW3)}
                    className="w-full bg-rose-600 hover:bg-rose-700 text-white py-2 rounded-lg text-xs font-bold transition-all cursor-pointer"
                  >
                    Locate 3 Words
                  </button>
                </div>
              </div>

            </div>
          )}

        </div>
        
        {/* Footer info */}
        <footer className="p-3 border-t border-slate-800 text-[10px] text-slate-600 text-center shrink-0">
          Open-Source clone mapping 3m grid cells worldwide.
        </footer>
      </aside>

      {/* Right Map Pane */}
      <main className="flex-1 h-[50vh] md:h-full relative z-0">
        <MapComponent
          onLocationSelect={handleLocationSelect}
          selectedCoords={selectedCoords}
          words={activeWords}
        />
      </main>

    </div>
  );
}