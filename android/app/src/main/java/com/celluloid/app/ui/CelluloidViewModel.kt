package com.celluloid.app.ui

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.celluloid.app.data.CelluloidApiClient
import com.celluloid.app.model.Formatters
import com.celluloid.app.model.MovieLog
import com.celluloid.app.model.MovieLogDraft
import com.celluloid.app.model.SearchMovieResult
import com.celluloid.app.model.TheaterDetails
import com.celluloid.app.model.TheaterSuggestion
import com.celluloid.app.model.UserSettings
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.util.UUID

enum class ViewLayout { GRID, JOURNAL }

data class CelluloidUiState(
    val serverUrl: String = "",
    val connected: Boolean = false,
    val loading: Boolean = false,
    val logs: List<MovieLog> = emptyList(),
    val settings: UserSettings = UserSettings(),
    val selectedYear: Int? = LocalDate.now().year,
    val selectedMonth: Int? = null,
    val viewLayout: ViewLayout = ViewLayout.GRID,
    val searchQuery: String = "",
    val venueFilter: String = "",
    val onlyFavorites: Boolean = false,
    val onlyRewatches: Boolean = false,
    val catalogResults: List<SearchMovieResult> = emptyList(),
    val catalogSearching: Boolean = false,
    val theaterSuggestions: List<TheaterSuggestion> = emptyList(),
    val theaterSearching: Boolean = false,
    val theaterError: String? = null,
    val errorMessage: String? = null,
    val statusMessage: String? = null,
) {
    val yearCounts: List<Pair<Int, Int>>
        get() {
            val map = linkedMapOf<Int, Int>()
            map[LocalDate.now().year] = 0
            for (log in logs) {
                if (log.watchedYear >= 1900) {
                    map[log.watchedYear] = (map[log.watchedYear] ?: 0) + 1
                }
            }
            return map.entries.sortedByDescending { it.key }.map { it.key to it.value }
        }

    val yearScopedLogs: List<MovieLog>
        get() = if (selectedYear == null) logs else logs.filter { it.watchedYear == selectedYear }

    val monthlyCounts: List<Int>
        get() {
            val counts = IntArray(12)
            for (log in yearScopedLogs) {
                counts[Formatters.extractMonthIndex(log.watchedDate)]++
            }
            return counts.toList()
        }

    val visibleLogs: List<MovieLog>
        get() {
            val q = searchQuery.trim().lowercase()
            return yearScopedLogs.filter { log ->
                val matchMonth =
                    selectedMonth == null || Formatters.extractMonthIndex(log.watchedDate) == selectedMonth
                val matchVenue = venueFilter.isEmpty() || log.venue == venueFilter
                val matchFav = !onlyFavorites || log.liked
                val matchRewatch = !onlyRewatches || log.rewatch
                val matchQuery = q.isEmpty() ||
                    log.title.lowercase().contains(q) ||
                    log.director.lowercase().contains(q) ||
                    log.theaterName.lowercase().contains(q) ||
                    log.review.lowercase().contains(q) ||
                    log.tags.any { it.lowercase().contains(q) }
                matchMonth && matchVenue && matchFav && matchRewatch && matchQuery
            }
        }
}

class CelluloidViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = application.getSharedPreferences("celluloid_prefs", Context.MODE_PRIVATE)
    private val api = CelluloidApiClient()
    private var searchJob: Job? = null
    private var theaterSearchJob: Job? = null
    private var theaterSessionToken: String? = null

    private val _uiState = MutableStateFlow(
        CelluloidUiState(serverUrl = prefs.getString("server_url", "") ?: "")
    )
    val uiState: StateFlow<CelluloidUiState> = _uiState.asStateFlow()

    init {
        if (_uiState.value.serverUrl.isNotBlank()) {
            refreshArchive()
        }
    }

    fun connectServer(rawUrl: String, onConnected: (() -> Unit)? = null) {
        val normalized = api.normalizeBaseUrl(rawUrl)
        if (normalized.isBlank()) {
            _uiState.update { it.copy(errorMessage = "Enter your Tailscale server URL (e.g. http://100.x.y.z:8080).") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, errorMessage = null) }
            runCatching {
                val ok = api.checkHealth(normalized)
                if (!ok) throw IllegalStateException("Server did not respond with a healthy status.")
                prefs.edit().putString("server_url", normalized).apply()
                val logs = api.fetchLogs(normalized)
                val settings = api.fetchSettings(normalized)
                Triple(normalized, logs, settings)
            }.onSuccess { (url, logs, settings) ->
                _uiState.update {
                    it.copy(
                        serverUrl = url,
                        connected = true,
                        loading = false,
                        logs = logs,
                        settings = settings,
                        statusMessage = "Connected to $url",
                    )
                }
                onConnected?.invoke()
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        loading = false,
                        connected = false,
                        errorMessage = err.message ?: "Could not reach Celluloid server over Tailscale.",
                    )
                }
            }
        }
    }

    fun refreshArchive() {
        val url = _uiState.value.serverUrl
        if (url.isBlank()) return
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, errorMessage = null) }
            runCatching {
                val logs = api.fetchLogs(url)
                val settings = api.fetchSettings(url)
                logs to settings
            }.onSuccess { (logs, settings) ->
                _uiState.update {
                    it.copy(
                        connected = true,
                        loading = false,
                        logs = logs,
                        settings = settings,
                    )
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        loading = false,
                        connected = false,
                        errorMessage = err.message ?: "Could not reach Celluloid server.",
                    )
                }
            }
        }
    }

    fun selectYear(year: Int?) {
        _uiState.update { it.copy(selectedYear = year, selectedMonth = null) }
    }

    fun toggleMonth(monthIndex: Int) {
        _uiState.update {
            it.copy(selectedMonth = if (it.selectedMonth == monthIndex) null else monthIndex)
        }
    }

    fun setLayout(layout: ViewLayout) {
        _uiState.update { it.copy(viewLayout = layout) }
    }

    fun setSearchQuery(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
    }

    fun toggleVenueFilter(venue: String) {
        _uiState.update {
            it.copy(venueFilter = if (it.venueFilter == venue) "" else venue)
        }
    }

    fun toggleFavorites() {
        _uiState.update { it.copy(onlyFavorites = !it.onlyFavorites) }
    }

    fun toggleRewatches() {
        _uiState.update { it.copy(onlyRewatches = !it.onlyRewatches) }
    }

    fun clearMessage() {
        _uiState.update { it.copy(errorMessage = null, statusMessage = null) }
    }

    fun searchCatalog(query: String) {
        searchJob?.cancel()
        val url = _uiState.value.serverUrl
        if (url.isBlank() || query.trim().length < 2) {
            _uiState.update { it.copy(catalogResults = emptyList(), catalogSearching = false) }
            return
        }
        searchJob = viewModelScope.launch {
            delay(260)
            _uiState.update { it.copy(catalogSearching = true) }
            val results = runCatching { api.searchMovies(url, query) }.getOrDefault(emptyList())
            _uiState.update { it.copy(catalogResults = results, catalogSearching = false) }
        }
    }

    fun searchTheaters(query: String) {
        theaterSearchJob?.cancel()
        val state = _uiState.value
        val url = state.serverUrl
        if (url.isBlank() || !state.settings.hasGoogleMapsKey || query.trim().length < 2) {
            _uiState.update {
                it.copy(
                    theaterSuggestions = emptyList(),
                    theaterSearching = false,
                    theaterError = null,
                )
            }
            return
        }
        val token = theaterSessionToken ?: UUID.randomUUID().toString().also {
            theaterSessionToken = it
        }
        theaterSearchJob = viewModelScope.launch {
            delay(280)
            _uiState.update { it.copy(theaterSearching = true, theaterError = null) }
            runCatching { api.autocompleteTheaters(url, query, token) }
                .onSuccess { suggestions ->
                    _uiState.update {
                        it.copy(
                            theaterSuggestions = suggestions,
                            theaterSearching = false,
                            theaterError = null,
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            theaterSuggestions = emptyList(),
                            theaterSearching = false,
                            theaterError = err.message ?: "Google Maps theater lookup failed.",
                        )
                    }
                }
        }
    }

    fun clearTheaterSearch() {
        theaterSearchJob?.cancel()
        theaterSessionToken = null
        _uiState.update {
            it.copy(
                theaterSuggestions = emptyList(),
                theaterSearching = false,
                theaterError = null,
            )
        }
    }

    suspend fun fetchTheaterDetails(placeId: String, finishSession: Boolean = false): Result<TheaterDetails> {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || placeId.isBlank()) {
            return Result.failure(IllegalStateException("Server URL or Place ID missing"))
        }
        val token = if (finishSession) {
            val existing = theaterSessionToken
            theaterSessionToken = null
            existing
        } else {
            null
        }
        return runCatching { api.fetchTheaterDetails(url, placeId, token) }
    }

    suspend fun enrichSelection(item: SearchMovieResult): SearchMovieResult {
        val url = _uiState.value.serverUrl
        if (url.isNotBlank() && item.source == "tmdb" && item.tmdbId > 0) {
            return api.fetchTmdbDetails(url, item.tmdbId) ?: item
        }
        return item
    }

    fun saveMovie(existing: MovieLog?, draft: MovieLogDraft, onDone: () -> Unit) {
        val url = _uiState.value.serverUrl
        if (url.isBlank()) {
            _uiState.update { it.copy(errorMessage = "Connect to your Tailscale Celluloid server first.") }
            return
        }
        viewModelScope.launch {
            runCatching {
                if (existing != null) {
                    api.updateLog(url, existing.id, draft)
                } else {
                    api.createLog(url, draft)
                }
            }.onSuccess { saved ->
                _uiState.update { state ->
                    val nextLogs = if (existing != null) {
                        state.logs.map { if (it.id == saved.id) saved else it }
                    } else {
                        (listOf(saved) + state.logs).sortedWith(
                            compareByDescending<MovieLog> { it.watchedDate }
                                .thenByDescending { it.createdAt }
                        )
                    }
                    state.copy(
                        logs = nextLogs,
                        selectedYear = if (existing == null) saved.watchedYear else state.selectedYear,
                        selectedMonth = if (existing == null) null else state.selectedMonth,
                    )
                }
                onDone()
            }.onFailure { err ->
                _uiState.update { it.copy(errorMessage = err.message ?: "Could not save film.") }
            }
        }
    }

    fun deleteMovie(logId: String, onDone: () -> Unit) {
        val url = _uiState.value.serverUrl
        if (url.isBlank()) return
        viewModelScope.launch {
            runCatching { api.deleteLog(url, logId) }
                .onSuccess {
                    _uiState.update { it.copy(logs = it.logs.filterNot { log -> log.id == logId }) }
                    onDone()
                }
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = err.message ?: "Could not delete film.") }
                }
        }
    }

    fun saveSettings(
        serverUrl: String,
        annualGoal: Int,
        tmdbApiKey: String,
        googleMapsApiKey: String? = null,
        clearGoogleMapsApiKey: Boolean = false,
        onDone: () -> Unit,
    ) {
        val normalized = api.normalizeBaseUrl(serverUrl)
        if (normalized.isBlank()) {
            _uiState.update { it.copy(errorMessage = "Server URL cannot be empty.") }
            return
        }
        viewModelScope.launch {
            runCatching {
                prefs.edit().putString("server_url", normalized).apply()
                val updatedSettings = api.saveSettings(
                    baseUrl = normalized,
                    annualGoal = annualGoal,
                    tmdbApiKey = tmdbApiKey,
                    googleMapsApiKey = googleMapsApiKey,
                    clearGoogleMapsApiKey = clearGoogleMapsApiKey,
                )
                val logs = api.fetchLogs(normalized)
                Triple(normalized, updatedSettings, logs)
            }.onSuccess { (url, updatedSettings, logs) ->
                _uiState.update {
                    it.copy(
                        serverUrl = url,
                        connected = true,
                        settings = updatedSettings,
                        logs = logs,
                        statusMessage = "Settings saved to server.",
                    )
                }
                onDone()
            }.onFailure { err ->
                _uiState.update {
                    it.copy(errorMessage = err.message ?: "Could not save settings to server.")
                }
            }
        }
    }
}
