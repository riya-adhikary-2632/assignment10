import { useEffect, useRef, useState } from 'react';
import './App.css';

// Replace with your free OMDb API key from https://www.omdbapi.com/
const OMDB_API_KEY = 'YOUR_OMDB_API_KEY';
const FAVORITES_STORAGE_KEY = 'ms_favorites_v1';
const DEBOUNCE_DELAY_MS = 450;

const FALLBACK_POSTER =
  'https://via.placeholder.com/300x445/1e293b/e2e8f0?text=No+Poster';

function App() {
  const [searchInput, setSearchInput] = useState('Inception');
  const [debouncedQuery, setDebouncedQuery] = useState('Inception');
  const [page, setPage] = useState(1);

  const [movies, setMovies] = useState([]);
  const [totalResults, setTotalResults] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Selected movie full details + ratings
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState('');

  // Favorites persisted in localStorage
  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage read errors
    }
    return [];
  });

  // Search optimization cache (key -> { movies, totalResults })
  const searchCacheRef = useRef({});
  const detailsCacheRef = useRef({});

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage write errors
    }
  }, [favorites]);

  // Debouncing search input
  useEffect(() => {
    const timer = setTimeout(() => {
      const cleaned = searchInput.trim();
      setDebouncedQuery(cleaned || 'Inception');
      setPage(1);
    }, DEBOUNCE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [searchInput]);

  // Fetch movies list with search optimization & request cancellation
  useEffect(() => {
    const query = debouncedQuery.trim();
    if (!query) {
      setMovies([]);
      setTotalResults(0);
      setError('');
      return;
    }

    if (!OMDB_API_KEY || OMDB_API_KEY === 'YOUR_OMDB_API_KEY') {
      setError('Please add your OMDb API key in App.jsx to search movies.');
      setMovies([]);
      setTotalResults(0);
      return;
    }

    const cacheKey = `${query.toLowerCase()}::page=${page}`;
    if (searchCacheRef.current[cacheKey]) {
      const cached = searchCacheRef.current[cacheKey];
      setMovies(cached.movies);
      setTotalResults(cached.totalResults);
      setError('');
      return;
    }

    const controller = new AbortController();

    const loadMovies = async () => {
      setLoading(true);
      setError('');

      try {
        const url = `https://www.omdbapi.com/?apikey=${encodeURIComponent(
          OMDB_API_KEY
        )}&s=${encodeURIComponent(query)}&page=${page}`;

        const res = await fetch(url, { signal: controller.signal });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(`Request failed with status ${res.status}`);
        }

        if (data.Response === 'False') {
          setMovies([]);
          setTotalResults(0);
          setError(data.Error || 'No movies found.');
        } else {
          const list = Array.isArray(data.Search) ? data.Search : [];
          const count = parseInt(data.totalResults || '0', 10) || 0;
          searchCacheRef.current[cacheKey] = {
            movies: list,
            totalResults: count,
          };
          setMovies(list);
          setTotalResults(count);
          setError('');
        }
      } catch (err) {
        if (err.name === 'AbortError') return;
        setMovies([]);
        setTotalResults(0);
        setError(err.message || 'Failed to fetch movies from OMDb API.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadMovies();
    return () => controller.abort();
  }, [debouncedQuery, page]);

  // Fetch full movie details & ratings by imdbID
  const handleSelectMovie = async (imdbID) => {
    if (!imdbID) return;

    if (detailsCacheRef.current[imdbID]) {
      setSelectedMovie(detailsCacheRef.current[imdbID]);
      setDetailsError('');
      return;
    }

    if (!OMDB_API_KEY || OMDB_API_KEY === 'YOUR_OMDB_API_KEY') {
      setDetailsError('Please add your OMDb API key in App.jsx.');
      return;
    }

    setDetailsLoading(true);
    setDetailsError('');

    try {
      const url = `https://www.omdbapi.com/?apikey=${encodeURIComponent(
        OMDB_API_KEY
      )}&i=${encodeURIComponent(imdbID)}&plot=full`;

      const res = await fetch(url);
      const data = await res.json();

      if (!res.ok || data.Response === 'False') {
        throw new Error(data.Error || 'Unable to load movie details.');
      }

      detailsCacheRef.current[imdbID] = data;
      setSelectedMovie(data);
    } catch (err) {
      setDetailsError(err.message || 'Error loading movie details.');
    } finally {
      setDetailsLoading(false);
    }
  };

  const isFavorite = (imdbID) =>
    favorites.some((fav) => fav.imdbID === imdbID);

  const handleToggleFavorite = (movieObj) => {
    if (!movieObj || !movieObj.imdbID) return;

    setFavorites((prev) => {
      const exists = prev.some((item) => item.imdbID === movieObj.imdbID);
      if (exists) {
        return prev.filter((item) => item.imdbID !== movieObj.imdbID);
      }
      return [
        {
          imdbID: movieObj.imdbID,
          Title: movieObj.Title,
          Year: movieObj.Year,
          Type: movieObj.Type || 'movie',
          Poster: movieObj.Poster,
          imdbRating: movieObj.imdbRating || 'N/A',
        },
        ...prev,
      ];
    });
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const cleaned = searchInput.trim() || 'Inception';
    setDebouncedQuery(cleaned);
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(totalResults / 10));

  return (
    <div className="ms-app">
      <header className="ms-header">
        <div>
          <h1>Movie Search Application</h1>
          <p>
            Search movies via OMDb API with debouncing, ratings, pagination &amp;
            favorites
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="ms-search-form">
          <input
            type="search"
            placeholder="Search movies (e.g., Avengers, Inception)..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Search movies"
          />
          <button type="submit">Search</button>
        </form>
      </header>

      <main className="ms-main">
        {/* Favorites Strip: Select from Favorites */}
        <section className="panel-box favorites-section">
          <div className="panel-head-row">
            <h2>Favorites ({favorites.length})</h2>
            <span className="hint-text">Click any favorite to view details</span>
          </div>

          {favorites.length === 0 ? (
            <p className="empty-hint">
              No favorite movies yet. Click &ldquo;+ Favorite&rdquo; on any movie
              card or details view.
            </p>
          ) : (
            <div className="favorites-list">
              {favorites.map((fav) => (
                <div key={fav.imdbID} className="fav-chip">
                  <button
                    type="button"
                    className="fav-select-btn"
                    onClick={() => handleSelectMovie(fav.imdbID)}
                  >
                    <img
                      src={
                        fav.Poster && fav.Poster !== 'N/A'
                          ? fav.Poster
                          : FALLBACK_POSTER
                      }
                      alt={fav.Title}
                      className="fav-thumb"
                    />
                    <span className="fav-title">{fav.Title}</span>
                    <span className="fav-year">({fav.Year})</span>
                  </button>
                  <button
                    type="button"
                    className="fav-remove-btn"
                    aria-label={`Remove ${fav.Title} from favorites`}
                    onClick={() => handleToggleFavorite(fav)}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Movie Details & Ratings Panel */}
        {(detailsLoading || detailsError || selectedMovie) && (
          <section className="panel-box details-panel">
            <div className="panel-head-row">
              <h2>Movie Details &amp; Ratings</h2>
              <button
                type="button"
                className="btn-close-details"
                onClick={() => {
                  setSelectedMovie(null);
                  setDetailsError('');
                }}
              >
                Close
              </button>
            </div>

            {detailsLoading && (
              <div className="status-inline">
                <div className="spinner-sm" aria-hidden="true"></div>
                <span>Loading movie details...</span>
              </div>
            )}

            {detailsError && <p className="error-text">{detailsError}</p>}

            {!detailsLoading && !detailsError && selectedMovie && (
              <div className="details-grid">
                <img
                  src={
                    selectedMovie.Poster && selectedMovie.Poster !== 'N/A'
                      ? selectedMovie.Poster
                      : FALLBACK_POSTER
                  }
                  alt={selectedMovie.Title}
                  className="detail-poster"
                />

                <div className="detail-info">
                  <div className="detail-title-row">
                    <div>
                      <h3>
                        {selectedMovie.Title} ({selectedMovie.Year})
                      </h3>
                      <p className="sub-meta">
                        {selectedMovie.Genre} • {selectedMovie.Runtime} • Rated:{' '}
                        {selectedMovie.Rated}
                      </p>
                    </div>

                    <button
                      type="button"
                      className={
                        isFavorite(selectedMovie.imdbID)
                          ? 'btn-fav active'
                          : 'btn-fav'
                      }
                      onClick={() => handleToggleFavorite(selectedMovie)}
                    >
                      {isFavorite(selectedMovie.imdbID)
                        ? '★ Favorited'
                        : '+ Add to Favorites'}
                    </button>
                  </div>

                  <p className="plot-text">{selectedMovie.Plot}</p>

                  <div className="meta-pairs">
                    <p>
                      <strong>Director:</strong> {selectedMovie.Director}
                    </p>
                    <p>
                      <strong>Actors:</strong> {selectedMovie.Actors}
                    </p>
                    <p>
                      <strong>IMDb Rating:</strong> ⭐{' '}
                      {selectedMovie.imdbRating || 'N/A'}/10 (
                      {selectedMovie.imdbVotes || '0'} votes)
                    </p>
                    <p>
                      <strong>Released:</strong> {selectedMovie.Released}
                    </p>
                  </div>

                  {Array.isArray(selectedMovie.Ratings) &&
                    selectedMovie.Ratings.length > 0 && (
                      <div className="ratings-box">
                        <h4>Ratings</h4>
                        <div className="ratings-tags">
                          {selectedMovie.Ratings.map((r) => (
                            <div key={r.Source} className="rating-badge">
                              <span>{r.Source}</span>
                              <strong>{r.Value}</strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Search Results & Pagination */}
        <section className="panel-box">
          <div className="panel-head-row">
            <h2>
              Results for &ldquo;{debouncedQuery}&rdquo;{' '}
              {totalResults > 0 ? `(${totalResults})` : ''}
            </h2>
            <span className="hint-text">
              Page {page} of {totalPages}
            </span>
          </div>

          {loading ? (
            <div className="loading-box">
              <div className="spinner-lg" aria-hidden="true"></div>
              <p>Searching movies...</p>
            </div>
          ) : error ? (
            <div className="error-box" role="alert">
              <p>{error}</p>
            </div>
          ) : movies.length === 0 ? (
            <p className="empty-hint">No movies found.</p>
          ) : (
            <>
              <div className="movies-grid">
                {movies.map((movie) => {
                  const fav = isFavorite(movie.imdbID);
                  return (
                    <article key={movie.imdbID} className="movie-card">
                      <img
                        src={
                          movie.Poster && movie.Poster !== 'N/A'
                            ? movie.Poster
                            : FALLBACK_POSTER
                        }
                        alt={movie.Title}
                        className="movie-poster"
                        onClick={() => handleSelectMovie(movie.imdbID)}
                      />

                      <div className="movie-card-body">
                        <span className="type-badge">{movie.Type}</span>
                        <h3 onClick={() => handleSelectMovie(movie.imdbID)}>
                          {movie.Title}
                        </h3>
                        <p className="movie-year">Year: {movie.Year}</p>
                      </div>

                      <div className="movie-card-actions">
                        <button
                          type="button"
                          className="btn-details"
                          onClick={() => handleSelectMovie(movie.imdbID)}
                        >
                          Details &amp; Ratings
                        </button>
                        <button
                          type="button"
                          className={fav ? 'btn-fav active' : 'btn-fav'}
                          onClick={() => handleToggleFavorite(movie)}
                        >
                          {fav ? '★ Saved' : '+ Favorite'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="pagination-bar">
                  <button
                    type="button"
                    className="page-btn"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    ← Previous
                  </button>

                  <span className="page-indicator">
                    Page <strong>{page}</strong> of <strong>{totalPages}</strong>
                  </span>

                  <button
                    type="button"
                    className="page-btn"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next →
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;