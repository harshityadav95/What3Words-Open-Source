# What3Words Open Source Clone

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Backend Status](https://img.shields.io/badge/Backend-FastAPI-blue.svg)](https://fastapi.tiangolo.com)
[![Frontend Status](https://img.shields.io/badge/Frontend-Next.js-black.svg)](https://nextjs.org)
[![Coverage](https://img.shields.io/badge/Coverage-93%25-green.svg)](#tests)
[![Package Manager](https://img.shields.io/badge/PackageManager-uv%20%26%20pnpm-purple.svg)](#quick-start)

An open-source, fully deterministic What3Words-style geocoding system. This project divides the entire surface of the Earth into a grid of approximately **3x3 meter squares** and assigns a unique, non-repeating three-word address to each square. 

The project consists of a high-performance **FastAPI backend** (using SQLite & SQLAlchemy) and a modern **Next.js frontend** featuring an interactive Leaflet map, address auto-suggestions, search history, and favorite locations management.

---

## Architecture Overview

```mermaid
graph TD
    Client[Next.js Web Frontend] <-->|HTTP API / v3 API| API[FastAPI Backend]
    API <-->|SQLAlchemy ORM| DB[(SQLite Database)]
    API -.->|Uniform Permutations| WordList[words.txt Dictionary]
```

- **Frontend**: Next.js (TypeScript, React Leaflet, Tailwind CSS)
- **Backend**: FastAPI (Python 3.10+, Pydantic v2, SQLAlchemy)
- **Database**: SQLite (persistent local storage for search history and favorites)
- **Grid Indexing**: Deterministic coordinate mapping using uniform mathematical permutations of a 40,000-word vocabulary.

---

## Features

- **Deterministic Address Mapping**: Converts latitude/longitude to a unique three-word address and vice-versa, without database lookups for coordinates.
- **Enriched Word Vocabulary**: Leverages a curated dictionary of **40,000 unique lowercase ASCII English words** (4-8 characters) sampled uniformly to guarantee grid capacity and prevent syllable/word repetition.
- **API v3 Parity**: Exposes endpoints compatible with the official What3Words v3 API spec (returning `square` bounds, `nearestPlace`, `country` ISO codes, and `rank`).
- **Interactive Map**: Click on any location on the Leaflet map to immediately resolve its three-word address.
- **Search Auto-suggestions**: Real-time autocomplete suggestions as you type.
- **Bookmarks & Query History**: Save your favorite spots and view your search history directly on the sidebar.

---

## Prerequisites

Ensure you have the following installed on your machine:
- **Python**: `>= 3.10`
- **Node.js**: `>= 18`
- **uv**: Modern, ultra-fast Python package manager (Recommended)
- **pnpm**: Fast, disk space efficient JS package manager (Recommended)

---

## Quick Start

### 1. Clone the Repository
```bash
git clone https://github.com/harshityadav95/What3Words-Open-Source.git
cd What3Words-Open-Source
```

### 2. Backend Setup
The backend uses **uv** to manage virtual environments and dependencies.
```bash
cd backend
# Create virtual environment and install dependencies
uv sync

# Run the FastAPI server in development mode
uv run uvicorn main:app --host 127.0.0.1 --port 8081 --reload
```
The API documentation will be available at [http://127.0.0.1:8081/docs](http://127.0.0.1:8081/docs).

### 3. Frontend Setup
The frontend uses **pnpm** for package installation and execution.
```bash
cd ../frontend
# Install dependencies
pnpm install

# Run the Next.js dev server
pnpm dev
```
The interactive application will run at [http://localhost:3000](http://localhost:3000).

---

## API Documentation

### What3Words API v3 Endpoints (Recommended)

#### 1. Convert Coordinates to 3-Word Address
* **Route**: `GET /v3/convert-to-3wa`
* **Query Parameters**:
  - `coordinates` (string, required): `latitude,longitude` (e.g., `51.5074,-0.1278`)
  - `language` (string, optional): Language code (default: `en`)
  - `mode` (string, optional): Geocoding mode (`global` or `india`, default: `global`)
* **Response**:
  ```json
  {
    "country": "GB",
    "square": {
      "southwest": { "lat": 51.507386, "lng": -0.127814 },
      "northeast": { "lat": 51.507413, "lng": -0.127786 }
    },
    "nearestPlace": "London",
    "coordinates": { "lat": 51.5074, "lng": -0.1278 },
    "words": "word1.word2.word3",
    "language": "en",
    "map": "https://w3w.co/word1.word2.word3"
  }
  ```

#### 2. Convert 3-Word Address to Coordinates
* **Route**: `GET /v3/convert-to-coordinates`
* **Query Parameters**:
  - `words` (string, required): Three-word address, optionally prefixed with `///` (e.g., `///apple.banana.cherry`)
  - `mode` (string, optional): Geocoding mode (`global` or `india`, default: `global`)
* **Response**: Matches the schema of `/v3/convert-to-3wa`.

#### 3. Autocomplete / Auto-suggestions
* **Route**: `GET /v3/autosuggest`
* **Query Parameters**:
  - `input` (string, required): Partial or full 3-word query (e.g., `apple.banana.c`)
  - `focus` (string, optional): Bias suggestions near coordinates `latitude,longitude`
  - `mode` (string, optional): Geocoding mode (`global` or `india`, default: `global`)
* **Response**:
  ```json
  {
    "suggestions": [
      {
        "country": "GB",
        "nearestPlace": "London",
        "words": "apple.banana.cherry",
        "distanceToFocusKm": 12.4,
        "language": "en",
        "rank": 1
      }
    ]
  }
  ```

### Utility & Persistence Endpoints
* `GET /favorites`: Retrieve bookmarked locations.
* `POST /favorites`: Add a location to favorites.
* `DELETE /favorites/{fav_id}`: Remove a bookmarked location.
* `GET /history`: Fetch recent queries.
* `DELETE /history`: Clear search history logs.

---

## Technical Architecture & Core Logic

### 1. The Global 3x3m Grid
The Earth is mapped deterministically to a flat projection dividing longitude (`-180` to `+180`) and latitude (`-90` to `+90`) using a grid size of:
- **Latitude Cells**: `266,432`
- **Longitude Cells**: `532,864`
This forms a matrix of `141,972,709,248` (141.9 Billion) unique cells.

### 2. Permutations Formula
Given a wordlist size $N = 40,000$ (as defined in `backend/words.txt`), the total unique combinations of 3 distinct words is computed as:
$$P(N, 3) = N \times (N - 1) \times (N - 2)$$
$$40,000 \times 39,999 \times 39,998 = 63,993,600,160,000 \text{ combinations}$$
Since $63.9 \text{ Trillion} \gg 141.9 \text{ Billion}$, the vocabulary size is more than sufficient to assign a unique, non-repeating three-word combination to every 3x3m square on Earth.

---

## Contributing Guidelines

We welcome contributions from the open-source community! To ensure high code quality, please adhere to the following workflow:

### 1. Coding Style & Linting
- **Backend (Python)**: Follow PEP 8 guidelines. Write clear docstrings for public classes and functions.
- **Frontend (TypeScript)**: Run the linter to verify formatting before proposing changes:
  ```bash
  cd frontend
  pnpm lint
  ```

### 2. Running Tests
We enforce a strict test coverage target of **over 90%** for all geocoding logic and routes.
To run backend unit and integration tests:
```bash
cd backend
# Run all tests with coverage report
uv run pytest --cov=. --cov-report=term-missing
```

### 3. Modifying Wordlists
- Additional regional dictionaries or translations can be placed in `backend/wordlists/`.
- Ensure each word is lowercase, contains only ASCII alphabetic characters (`a-z`), and is placed on a new line.

### 4. Submitting a Pull Request
1. Fork the project.
2. Create your feature branch (`git checkout -b feature/AmazingFeature`).
3. Commit your changes with descriptive messages (`git commit -m 'Add new language support'`).
4. Push to the branch (`git push origin feature/AmazingFeature`).
5. Open a Pull Request on GitHub.

---

## License

Distributed under the MIT License. See [LICENSE](LICENSE) for more details.