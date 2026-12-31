package com.celluloid.app.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.celluloid.app.data.CatalogRepository
import com.celluloid.app.data.CelluloidRepository
import com.celluloid.app.model.Formatters
import com.celluloid.app.model.MovieLog
import com.celluloid.app.model.MovieLogDraft
import com.celluloid.app.model.PREVIEW_LOGS
import com.celluloid.app.model.SearchMovieResult
import com.celluloid.app.model.UserPreference
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.ListenerRegistration
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate

enum class ViewLayout { GRID, JOURNAL }

data class CelluloidUiState(
    val user: FirebaseUser? = null,
    val logs: List<MovieLog> = emptyList(),
    val preferences: UserPreference = UserPreference(),
    val selectedYear: Int? = LocalDate.now().year, // null means All Years
    val selectedMonth: Int? = null,
    val viewLayout: ViewLayout = ViewLayout.GRID,
    val searchQuery: String = "",
    val onlyFavorites: Boolean = false,
    val onlyRewatches: Boolean = false,
    val catalogResults: List<SearchMovieResult> = emptyList(),
    val catalogSearching: Boolean = false,
    val errorMessage: String? = null,
    val statusMessage: String? = null,
) {
    val isPreview: Boolean get() = user == null
    val activeLogs: List<MovieLog> get() = if (isPreview) PREVIEW_LOGS else logs

    val yearCounts: List<Pair<Int, Int>>
        get() {
            val map = linkedMapOf<Int, Int>()
            map[LocalDate.now().year] = 0
            for (log in activeLogs) {
                if (log.watchedYear >= 1900) {
                    map[log.watchedYear] = (map[log.watchedYear] ?: 0) + 1
                }
            }
            return map.entries.sortedByDescending { it.key }.map { it.key to it.value }
        }

    val yearScopedLogs: List<MovieLog>
        get() = if (selectedYear == null) activeLogs else activeLogs.filter { it.watchedYear == selectedYear }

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
                val matchMonth = selectedMonth == null || Formatters.extractMonthIndex(log.watchedDate) == selectedMonth
                val matchFav = !onlyFavorites || log.liked
                val matchRewatch = !onlyRewatches || log.rewatch
                val matchQuery = q.isEmpty() ||
                    log.title.lowercase().contains(q) ||
                    log.director.lowercase().contains(q) ||
                    log.review.lowercase().contains(q) ||
                    log.tags.any { it.lowercase().contains(q) }
                matchMonth && matchFav && matchRewatch && matchQuery
            }
        }
}

class CelluloidViewModel(
    private val repo: CelluloidRepository = CelluloidRepository(),
    private val catalogRepo: CatalogRepository = CatalogRepository(),
) : ViewModel() {

    private val _uiState = MutableStateFlow(CelluloidUiState(user = repo.auth.currentUser))
    val uiState: StateFlow<CelluloidUiState> = _uiState.asStateFlow()

    private var logsListener: ListenerRegistration? = null
    private var prefsListener: ListenerRegistration? = null
    private var searchJob: Job? = null

    private val authListener = FirebaseAuth.AuthStateListener { firebaseAuth ->
        val nextUser = firebaseAuth.currentUser
        detachListeners()
        _uiState.update {
            it.copy(
                user = nextUser,
                logs = if (nextUser == null) emptyList() else it.logs,
                preferences = if (nextUser == null) UserPreference() else it.preferences,
                errorMessage = null,
            )
        }
        if (nextUser != null) {
            attachListeners(nextUser.uid)
        }
    }

    init {
        repo.auth.addAuthStateListener(authListener)
        repo.auth.currentUser?.let { attachListeners(it.uid) }
    }

    private fun attachListeners(uid: String) {
        logsListener = repo.observeMovieLogs(
            ownerId = uid,
            onData = { logs -> _uiState.update { it.copy(logs = logs, errorMessage = null) } },
            onError = { err -> _uiState.update { it.copy(errorMessage = err) } },
        )
        prefsListener = repo.observePreferences(
            ownerId = uid,
            onData = { prefs -> _uiState.update { it.copy(preferences = prefs) } },
            onError = { err -> _uiState.update { it.copy(errorMessage = err) } },
        )
    }

    private fun detachListeners() {
        logsListener?.remove()
        prefsListener?.remove()
        logsListener = null
        prefsListener = null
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

    fun toggleFavorites() {
        _uiState.update { it.copy(onlyFavorites = !it.onlyFavorites) }
    }

    fun toggleRewatches() {
        _uiState.update { it.copy(onlyRewatches = !it.onlyRewatches) }
    }

    fun clearMessage() {
        _uiState.update { it.copy(errorMessage = null, statusMessage = null) }
    }

    fun reportError(message: String) {
        _uiState.update { it.copy(errorMessage = message) }
    }

    fun searchCatalog(query: String) {
        searchJob?.cancel()
        if (query.trim().length < 2) {
            _uiState.update { it.copy(catalogResults = emptyList(), catalogSearching = false) }
            return
        }
        searchJob = viewModelScope.launch {
            delay(260)
            _uiState.update { it.copy(catalogSearching = true) }
            val key = _uiState.value.preferences.tmdbApiKey
            val results = catalogRepo.searchMovies(query, key)
            _uiState.update { it.copy(catalogResults = results, catalogSearching = false) }
        }
    }

    suspend fun enrichSelection(item: SearchMovieResult): SearchMovieResult {
        val key = _uiState.value.preferences.tmdbApiKey
        if (item.source == "tmdb" && item.tmdbId > 0 && key.isNotBlank()) {
            return catalogRepo.fetchTmdbDetails(item.tmdbId, key) ?: item
        }
        return item
    }

    fun saveMovie(existing: MovieLog?, draft: MovieLogDraft, onDone: () -> Unit) {
        val uid = repo.auth.currentUser?.uid
        if (uid == null) {
            _uiState.update { it.copy(errorMessage = "Sign in with Google to save films to your archive.") }
            return
        }
        viewModelScope.launch {
            runCatching {
                if (existing != null) {
                    repo.updateMovieLog(existing.id, uid, existing.createdAt, draft)
                } else {
                    repo.createMovieLog(uid, draft)
                    _uiState.update {
                        it.copy(
                            selectedYear = Formatters.extractYear(draft.watchedDate),
                            selectedMonth = null,
                        )
                    }
                }
            }.onSuccess {
                onDone()
            }.onFailure { err ->
                _uiState.update { it.copy(errorMessage = err.message ?: "Could not save film.") }
            }
        }
    }

    fun deleteMovie(logId: String, onDone: () -> Unit) {
        if (repo.auth.currentUser == null) return
        viewModelScope.launch {
            runCatching { repo.deleteMovieLog(logId) }
                .onSuccess { onDone() }
                .onFailure { err -> _uiState.update { it.copy(errorMessage = err.message) } }
        }
    }

    fun savePreferences(annualGoal: Int, tmdbApiKey: String, onDone: () -> Unit) {
        val uid = repo.auth.currentUser?.uid
        if (uid == null) {
            _uiState.update { it.copy(errorMessage = "Sign in with Google to save settings.") }
            return
        }
        viewModelScope.launch {
            runCatching { repo.savePreferences(uid, annualGoal, tmdbApiKey) }
                .onSuccess {
                    _uiState.update { it.copy(statusMessage = "Settings synced across devices.") }
                    onDone()
                }
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = err.message ?: "Could not save settings.") }
                }
        }
    }

    fun signOut() {
        repo.auth.signOut()
    }

    override fun onCleared() {
        super.onCleared()
        repo.auth.removeAuthStateListener(authListener)
        detachListeners()
    }
}
