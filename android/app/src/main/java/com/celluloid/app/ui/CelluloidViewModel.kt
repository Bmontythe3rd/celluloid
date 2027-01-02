package com.celluloid.app.ui

import android.app.Application
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.media.ExifInterface
import android.net.Uri
import android.util.Base64
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.celluloid.app.data.CelluloidApiClient
import com.celluloid.app.data.UnauthorizedException
import com.celluloid.app.model.AuthStatus
import com.celluloid.app.model.AuthUser
import com.celluloid.app.model.DuplicateScanResult
import com.celluloid.app.model.EnrichLogsResult
import com.celluloid.app.model.Formatters
import com.celluloid.app.model.MovieLog
import com.celluloid.app.model.MovieLogDraft
import com.celluloid.app.model.PasskeyInfo
import com.celluloid.app.model.Pending2fa
import com.celluloid.app.model.RemoveDuplicatesResult
import com.celluloid.app.model.SearchMovieResult
import com.celluloid.app.model.TheaterDetails
import com.celluloid.app.model.TheaterSuggestion
import com.celluloid.app.model.TotpSetupData
import com.celluloid.app.model.UserSettings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.time.LocalDate
import java.util.UUID
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

enum class ViewLayout { GRID, JOURNAL, SCRAPBOOK }

data class CelluloidUiState(
    val serverUrl: String = "",
    val serverReachable: Boolean = false,
    val authStatus: AuthStatus? = null,
    val currentUser: AuthUser? = null,
    val pending2fa: Pending2fa? = null,
    val browserAuthPending: Boolean = false,
    val loading: Boolean = false,
    val logs: List<MovieLog> = emptyList(),
    val settings: UserSettings = UserSettings(),
    val passkeys: List<PasskeyInfo> = emptyList(),
    val totpSetup: TotpSetupData? = null,
    val recoveryCodes: List<String> = emptyList(),
    val adminUsers: List<AuthUser> = emptyList(),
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
    val authenticated: Boolean
        get() = serverReachable && currentUser != null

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
    private var browserAuthPollJob: Job? = null
    private var theaterSessionToken: String? = null

    private var authToken: String = prefs.getString("auth_token", "") ?: ""

    private val _uiState = MutableStateFlow(
        CelluloidUiState(serverUrl = prefs.getString("server_url", "") ?: "")
    )
    val uiState: StateFlow<CelluloidUiState> = _uiState.asStateFlow()

    init {
        if (_uiState.value.serverUrl.isNotBlank()) {
            connectServer(_uiState.value.serverUrl)
        }
    }

    private fun saveToken(token: String) {
        authToken = token
        prefs.edit().putString("auth_token", token).apply()
    }

    private fun clearToken() {
        authToken = ""
        prefs.edit().remove("auth_token").apply()
    }

    private fun handleError(err: Throwable, fallback: String) {
        if (err is UnauthorizedException) {
            clearToken()
            _uiState.update {
                it.copy(
                    loading = false,
                    currentUser = null,
                    logs = emptyList(),
                    errorMessage = err.message ?: "Session expired. Please sign in again.",
                )
            }
        } else {
            _uiState.update {
                it.copy(
                    loading = false,
                    errorMessage = err.message ?: fallback,
                )
            }
        }
    }

    fun connectServer(rawUrl: String, onConnected: (() -> Unit)? = null) {
        val normalized = api.normalizeBaseUrl(rawUrl)
        if (normalized.isBlank()) {
            _uiState.update {
                it.copy(errorMessage = "Enter your Tailscale server URL (e.g. http://100.x.y.z:8080).")
            }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, errorMessage = null) }
            runCatching {
                val ok = api.checkHealth(normalized)
                if (!ok) throw IllegalStateException("Server did not respond with a healthy status.")
                if (normalized != _uiState.value.serverUrl) {
                    clearToken()
                }
                prefs.edit().putString("server_url", normalized).apply()
                val status = api.fetchAuthStatus(normalized, authToken.takeIf { it.isNotBlank() })
                if (status.authenticated && status.user != null && authToken.isNotBlank()) {
                    val logs = api.fetchLogs(normalized, authToken)
                    val settings = api.fetchSettings(normalized, authToken)
                    Triple(status, logs, settings)
                } else {
                    if (!status.authenticated) clearToken()
                    Triple(status, emptyList<MovieLog>(), UserSettings())
                }
            }.onSuccess { (status, logs, settings) ->
                _uiState.update {
                    it.copy(
                        serverUrl = normalized,
                        serverReachable = true,
                        authStatus = status,
                        currentUser = if (status.authenticated) status.user else null,
                        pending2fa = null,
                        loading = false,
                        logs = logs,
                        settings = settings,
                    )
                }
                onConnected?.invoke()
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        loading = false,
                        serverReachable = false,
                        currentUser = null,
                        errorMessage = err.message ?: "Could not reach Celluloid server over Tailscale.",
                    )
                }
            }
        }
    }

    fun disconnectServer() {
        browserAuthPollJob?.cancel()
        clearToken()
        _uiState.update {
            it.copy(
                serverReachable = false,
                authStatus = null,
                currentUser = null,
                pending2fa = null,
                browserAuthPending = false,
                logs = emptyList(),
                errorMessage = null,
            )
        }
    }

    private suspend fun finishSignIn(url: String, user: AuthUser, token: String) {
        saveToken(token)
        val logs = api.fetchLogs(url, token)
        val settings = api.fetchSettings(url, token)
        _uiState.update {
            it.copy(
                serverReachable = true,
                authStatus = AuthStatus(
                    needsSetup = false,
                    orphanLogCount = 0,
                    allowSelfRegistration = settings.allowSelfRegistration,
                    authenticated = true,
                    user = user,
                ),
                currentUser = user,
                pending2fa = null,
                browserAuthPending = false,
                loading = false,
                logs = logs,
                settings = settings,
                errorMessage = null,
            )
        }
    }

    fun setupOwner(username: String, displayName: String, password: String) {
        val url = _uiState.value.serverUrl
        if (url.isBlank()) return
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, errorMessage = null) }
            runCatching {
                val (user, token) = api.setupOwner(url, username, displayName, password)
                finishSignIn(url, user, token)
            }.onFailure { err -> handleError(err, "Owner setup failed.") }
        }
    }

    fun registerAccount(username: String, displayName: String, password: String) {
        val url = _uiState.value.serverUrl
        if (url.isBlank()) return
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, errorMessage = null) }
            runCatching {
                val (user, token) = api.registerAccount(url, username, displayName, password)
                finishSignIn(url, user, token)
            }.onFailure { err -> handleError(err, "Registration failed.") }
        }
    }

    fun loginWithPassword(username: String, password: String) {
        val url = _uiState.value.serverUrl
        if (url.isBlank()) return
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, errorMessage = null) }
            runCatching {
                val res = api.loginWithPassword(url, username, password)
                if (res.requires2fa && res.pending2fa != null) {
                    _uiState.update {
                        it.copy(
                            loading = false,
                            pending2fa = res.pending2fa,
                            errorMessage = null,
                        )
                    }
                } else if (res.user != null && res.token.isNotBlank()) {
                    finishSignIn(url, res.user, res.token)
                } else {
                    throw IllegalStateException("Unexpected login response from server.")
                }
            }.onFailure { err -> handleError(err, "Sign-in failed.") }
        }
    }

    fun verifyLoginTotp(code: String) {
        val url = _uiState.value.serverUrl
        val challengeId = _uiState.value.pending2fa?.challengeId ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, errorMessage = null) }
            runCatching {
                val (user, token) = api.verifyLoginTotp(url, challengeId, code)
                finishSignIn(url, user, token)
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        loading = false,
                        errorMessage = err.message ?: "Invalid authenticator or recovery code.",
                    )
                }
            }
        }
    }

    fun cancel2fa() {
        _uiState.update { it.copy(pending2fa = null, errorMessage = null) }
    }

    // Browser-handoff Passkey / FIDO2 hardware key login for self-hosted Tailscale
    fun startBrowserPasskeyLogin(onOpenUrl: (String) -> Unit) {
        val url = _uiState.value.serverUrl
        if (url.isBlank()) return
        browserAuthPollJob?.cancel()
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, errorMessage = null) }
            runCatching { api.startAppLogin(url) }
                .onSuccess { start ->
                    val browserUrl = "$url/?appAuth=${start.requestId}"
                    _uiState.update {
                        it.copy(
                            loading = false,
                            browserAuthPending = true,
                            errorMessage = null,
                        )
                    }
                    onOpenUrl(browserUrl)
                    browserAuthPollJob = viewModelScope.launch {
                        repeat(90) {
                            delay(2000)
                            if (!isActive) return@launch
                            val exchange = runCatching {
                                api.exchangeAppLogin(url, start.requestId, start.pollSecret)
                            }
                            val approved = exchange.getOrNull()
                            if (approved != null) {
                                runCatching { finishSignIn(url, approved.first, approved.second) }
                                    .onFailure { err -> handleError(err, "Could not complete browser sign-in.") }
                                return@launch
                            }
                            if (exchange.isFailure) {
                                _uiState.update {
                                    it.copy(
                                        browserAuthPending = false,
                                        errorMessage = exchange.exceptionOrNull()?.message
                                            ?: "Browser Passkey/FIDO2 sign-in expired.",
                                    )
                                }
                                return@launch
                            }
                        }
                        _uiState.update {
                            it.copy(
                                browserAuthPending = false,
                                errorMessage = "Passkey / FIDO2 browser sign-in timed out. Tap to try again.",
                            )
                        }
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            loading = false,
                            browserAuthPending = false,
                            errorMessage = err.message ?: "Could not start Passkey sign-in.",
                        )
                    }
                }
        }
    }

    fun cancelBrowserPasskeyLogin() {
        browserAuthPollJob?.cancel()
        _uiState.update { it.copy(browserAuthPending = false) }
    }

    fun logout() {
        val url = _uiState.value.serverUrl
        val currentTok = authToken
        browserAuthPollJob?.cancel()
        viewModelScope.launch {
            if (url.isNotBlank()) {
                api.logout(url, currentTok.takeIf { it.isNotBlank() })
            }
            clearToken()
            val status = if (url.isNotBlank()) {
                runCatching { api.fetchAuthStatus(url, null) }.getOrNull()
            } else {
                null
            }
            _uiState.update {
                it.copy(
                    authStatus = status ?: it.authStatus?.copy(authenticated = false, user = null),
                    currentUser = null,
                    pending2fa = null,
                    browserAuthPending = false,
                    logs = emptyList(),
                    passkeys = emptyList(),
                    totpSetup = null,
                    recoveryCodes = emptyList(),
                    adminUsers = emptyList(),
                )
            }
        }
    }

    fun refreshArchive() {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, errorMessage = null) }
            runCatching {
                val logs = api.fetchLogs(url, authToken)
                val settings = api.fetchSettings(url, authToken)
                val (user, keys) = api.fetchAccountDetails(url, authToken)
                Triple(logs, settings, user to keys)
            }.onSuccess { (logs, settings, account) ->
                _uiState.update {
                    it.copy(
                        loading = false,
                        logs = logs,
                        settings = settings,
                        currentUser = account.first,
                        passkeys = account.second,
                    )
                }
            }.onFailure { err -> handleError(err, "Could not reach Celluloid server.") }
        }
    }

    fun loadAccountSecurity() {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.fetchAccountDetails(url, authToken) }
                .onSuccess { (user, keys) ->
                    _uiState.update { it.copy(currentUser = user, passkeys = keys) }
                }
                .onFailure { err -> handleError(err, "Could not load account security details.") }
        }
    }

    fun updateProfile(displayName: String, bio: String, annualGoal: Int, onDone: () -> Unit) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.updateProfile(url, authToken, displayName, bio, annualGoal) }
                .onSuccess { updated ->
                    _uiState.update {
                        it.copy(
                            currentUser = updated,
                            settings = it.settings.copy(annualGoal = updated.annualGoal),
                            statusMessage = "Profile updated.",
                        )
                    }
                    onDone()
                }
                .onFailure { err -> handleError(err, "Could not update profile.") }
        }
    }

    fun changePassword(currentPassword: String, newPassword: String, onDone: () -> Unit) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.changePassword(url, authToken, currentPassword, newPassword) }
                .onSuccess {
                    _uiState.update { it.copy(statusMessage = "Password updated.") }
                    onDone()
                }
                .onFailure { err -> handleError(err, "Could not change password.") }
        }
    }

    fun startTotpSetup() {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.startTotpSetup(url, authToken) }
                .onSuccess { setup ->
                    _uiState.update { it.copy(totpSetup = setup, recoveryCodes = emptyList()) }
                }
                .onFailure { err -> handleError(err, "Could not start TOTP setup.") }
        }
    }

    fun enableTotp(code: String) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.enableTotp(url, authToken, code) }
                .onSuccess { (user, codes) ->
                    _uiState.update {
                        it.copy(
                            currentUser = user,
                            totpSetup = null,
                            recoveryCodes = codes,
                            statusMessage = "TOTP 2FA enabled! Save your recovery codes.",
                        )
                    }
                }
                .onFailure { err -> handleError(err, "TOTP code did not match.") }
        }
    }

    fun disableTotp(password: String, code: String) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.disableTotp(url, authToken, password, code) }
                .onSuccess { user ->
                    _uiState.update {
                        it.copy(
                            currentUser = user,
                            recoveryCodes = emptyList(),
                            statusMessage = "TOTP 2FA disabled.",
                        )
                    }
                }
                .onFailure { err -> handleError(err, "Could not disable TOTP.") }
        }
    }

    fun deletePasskey(keyId: String) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.deletePasskey(url, authToken, keyId) }
                .onSuccess { user ->
                    _uiState.update {
                        it.copy(
                            currentUser = user,
                            passkeys = it.passkeys.filterNot { pk -> pk.id == keyId },
                        )
                    }
                }
                .onFailure { err -> handleError(err, "Could not remove key.") }
        }
    }

    fun loadAdminUsers() {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank() || _uiState.value.currentUser?.role != "admin") return
        viewModelScope.launch {
            runCatching { api.fetchAdminUsers(url, authToken) }
                .onSuccess { users -> _uiState.update { it.copy(adminUsers = users) } }
                .onFailure { err -> handleError(err, "Could not load users.") }
        }
    }

    fun adminCreateUser(username: String, displayName: String, password: String, role: String, onDone: () -> Unit) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.adminCreateUser(url, authToken, username, displayName, password, role) }
                .onSuccess { created ->
                    _uiState.update {
                        it.copy(
                            adminUsers = it.adminUsers + created,
                            statusMessage = "Created profile @${created.username}",
                        )
                    }
                    onDone()
                }
                .onFailure { err -> handleError(err, "Could not create user.") }
        }
    }

    fun adminToggleRole(user: AuthUser) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        val nextRole = if (user.role == "admin") "member" else "admin"
        viewModelScope.launch {
            runCatching { api.adminUpdateUser(url, authToken, user.id, role = nextRole) }
                .onSuccess { updated ->
                    _uiState.update { state ->
                        state.copy(
                            adminUsers = state.adminUsers.map {
                                if (it.id == user.id) updated.copy(logCount = it.logCount) else it
                            }
                        )
                    }
                }
                .onFailure { err -> handleError(err, "Could not update role.") }
        }
    }

    fun adminToggleDisabled(user: AuthUser) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.adminUpdateUser(url, authToken, user.id, disabled = !user.disabled) }
                .onSuccess { updated ->
                    _uiState.update { state ->
                        state.copy(
                            adminUsers = state.adminUsers.map {
                                if (it.id == user.id) updated.copy(logCount = it.logCount) else it
                            }
                        )
                    }
                }
                .onFailure { err -> handleError(err, "Could not update user status.") }
        }
    }

    fun adminDeleteUser(user: AuthUser) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.adminDeleteUser(url, authToken, user.id) }
                .onSuccess {
                    _uiState.update { state ->
                        state.copy(adminUsers = state.adminUsers.filterNot { it.id == user.id })
                    }
                }
                .onFailure { err -> handleError(err, "Could not delete user.") }
        }
    }

    fun toggleSelfRegistration(allow: Boolean) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.saveSettings(url, authToken, allowSelfRegistration = allow) }
                .onSuccess { updated -> _uiState.update { it.copy(settings = updated) } }
                .onFailure { err -> handleError(err, "Could not update registration setting.") }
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
        if (url.isBlank() || authToken.isBlank() || query.trim().length < 2) {
            _uiState.update { it.copy(catalogResults = emptyList(), catalogSearching = false) }
            return
        }
        searchJob = viewModelScope.launch {
            delay(260)
            _uiState.update { it.copy(catalogSearching = true) }
            val results = runCatching { api.searchMovies(url, authToken, query) }.getOrDefault(emptyList())
            _uiState.update { it.copy(catalogResults = results, catalogSearching = false) }
        }
    }

    fun searchTheaters(query: String) {
        theaterSearchJob?.cancel()
        val state = _uiState.value
        val url = state.serverUrl
        if (url.isBlank() || authToken.isBlank() || !state.settings.hasGoogleMapsKey || query.trim().length < 2) {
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
            runCatching { api.autocompleteTheaters(url, authToken, query, token) }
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
        if (url.isBlank() || authToken.isBlank() || placeId.isBlank()) {
            return Result.failure(IllegalStateException("Server URL or Place ID missing"))
        }
        val token = if (finishSession) {
            val existing = theaterSessionToken
            theaterSessionToken = null
            existing
        } else {
            null
        }
        return runCatching { api.fetchTheaterDetails(url, authToken, placeId, token) }
    }

    suspend fun enrichSelection(item: SearchMovieResult): SearchMovieResult {
        val url = _uiState.value.serverUrl
        if (url.isNotBlank() && authToken.isNotBlank() && item.source == "tmdb" && item.tmdbId > 0) {
            return api.fetchTmdbDetails(url, authToken, item.tmdbId) ?: item
        }
        return item
    }

    fun saveMovie(existing: MovieLog?, draft: MovieLogDraft, onDone: () -> Unit) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) {
            _uiState.update { it.copy(errorMessage = "Please sign in first.") }
            return
        }
        viewModelScope.launch {
            runCatching {
                if (existing != null) {
                    api.updateLog(url, authToken, existing.id, draft)
                } else {
                    api.createLog(url, authToken, draft)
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
            }.onFailure { err -> handleError(err, "Could not save film.") }
        }
    }

    fun deleteMovie(logId: String, onDone: () -> Unit) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) return
        viewModelScope.launch {
            runCatching { api.deleteLog(url, authToken, logId) }
                .onSuccess {
                    _uiState.update { it.copy(logs = it.logs.filterNot { log -> log.id == logId }) }
                    onDone()
                }
                .onFailure { err -> handleError(err, "Could not delete film.") }
        }
    }

    fun saveSettings(
        serverUrl: String,
        annualGoal: Int,
        tmdbApiKey: String? = null,
        googleMapsApiKey: String? = null,
        clearGoogleMapsApiKey: Boolean = false,
        onDone: () -> Unit,
    ) {
        val normalized = api.normalizeBaseUrl(serverUrl)
        if (normalized.isBlank()) {
            _uiState.update { it.copy(errorMessage = "Server URL cannot be empty.") }
            return
        }
        if (normalized != _uiState.value.serverUrl) {
            connectServer(normalized, onConnected = onDone)
            return
        }
        if (authToken.isBlank()) {
            connectServer(normalized, onConnected = onDone)
            return
        }
        viewModelScope.launch {
            runCatching {
                val updatedSettings = api.saveSettings(
                    baseUrl = normalized,
                    token = authToken,
                    annualGoal = annualGoal,
                    tmdbApiKey = tmdbApiKey,
                    googleMapsApiKey = googleMapsApiKey,
                    clearGoogleMapsApiKey = clearGoogleMapsApiKey,
                )
                val logs = api.fetchLogs(normalized, authToken)
                updatedSettings to logs
            }.onSuccess { (updatedSettings, logs) ->
                _uiState.update {
                    it.copy(
                        settings = updatedSettings,
                        currentUser = it.currentUser?.copy(annualGoal = updatedSettings.annualGoal),
                        logs = logs,
                        statusMessage = "Settings saved to server.",
                    )
                }
                onDone()
            }.onFailure { err -> handleError(err, "Could not save settings to server.") }
        }
    }

    fun getAuthToken(): String = authToken

    fun resolveTicketImageUrl(rawPath: String): String {
        val trimmed = rawPath.trim()
        if (trimmed.isEmpty()) return ""
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed
        val base = api.normalizeBaseUrl(_uiState.value.serverUrl)
        if (base.isEmpty()) return ""
        return if (trimmed.startsWith("/")) "$base$trimmed" else "$base/$trimmed"
    }

    suspend fun uploadTicketStubFromUri(
        uri: Uri,
        enhanceScan: Boolean = true,
    ): Result<String> = withContext(Dispatchers.IO) {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) {
            return@withContext Result.failure(IllegalStateException("Not connected to server."))
        }
        runCatching {
            val resolver = getApplication<Application>().contentResolver

            // 1. Read EXIF orientation if available
            val rotationDegrees = runCatching {
                resolver.openInputStream(uri)?.use { stream ->
                    when (ExifInterface(stream).getAttributeInt(
                        ExifInterface.TAG_ORIENTATION,
                        ExifInterface.ORIENTATION_NORMAL,
                    )) {
                        ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                        ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                        ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                        else -> 0f
                    }
                } ?: 0f
            }.getOrDefault(0f)

            // 2. Probe dimensions first so high-MP camera images are subsampled safely
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            resolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, bounds)
            }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                throw IllegalStateException("Could not decode selected photo.")
            }

            val maxDim = 1600
            var sampleSize = 1
            while (max(bounds.outWidth / sampleSize, bounds.outHeight / sampleSize) > maxDim * 2) {
                sampleSize *= 2
            }

            val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            val decoded = resolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, decodeOpts)
            } ?: throw IllegalStateException("Could not read selected photo.")

            // 3. Apply EXIF rotation if needed
            val oriented = if (rotationDegrees != 0f) {
                val matrix = Matrix().apply { postRotate(rotationDegrees) }
                Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true).also {
                    if (it != decoded) decoded.recycle()
                }
            } else {
                decoded
            }

            // 4. Downscale smoothly to max 1600px on longest edge
            val scale = min(1f, maxDim.toFloat() / max(oriented.width, oriented.height).toFloat())
            val targetW = max(1, (oriented.width * scale).roundToInt())
            val targetH = max(1, (oriented.height * scale).roundToInt())
            val scaled = if (scale < 1f) {
                Bitmap.createScaledBitmap(oriented, targetW, targetH, true).also {
                    if (it != oriented) oriented.recycle()
                }
            } else {
                oriented
            }

            // 5. Optional subtle scan enhancement (crisp paper contrast for printed stubs)
            val finalBitmap = if (enhanceScan) {
                val out = Bitmap.createBitmap(scaled.width, scaled.height, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(out)
                val c = 1.16f
                val t = (-0.5f * c + 0.5f) * 255f + 6f
                val cm = ColorMatrix(
                    floatArrayOf(
                        c, 0f, 0f, 0f, t,
                        0f, c, 0f, 0f, t,
                        0f, 0f, c, 0f, t,
                        0f, 0f, 0f, 1f, 0f,
                    )
                )
                val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
                    colorFilter = ColorMatrixColorFilter(cm)
                }
                canvas.drawBitmap(scaled, 0f, 0f, paint)
                scaled.recycle()
                out
            } else {
                scaled
            }

            val bytes = ByteArrayOutputStream().use { baos ->
                finalBitmap.compress(Bitmap.CompressFormat.JPEG, 86, baos)
                finalBitmap.recycle()
                baos.toByteArray()
            }

            val dataUrl = "data:image/jpeg;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
            api.uploadTicketStub(url, authToken, dataUrl)
        }
    }

    suspend fun enrichArchiveMetadata(forceAll: Boolean = false): Result<EnrichLogsResult> {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) {
            return Result.failure(IllegalStateException("Not connected to server."))
        }
        return runCatching {
            api.enrichLogs(url, authToken, forceAll)
        }.onSuccess { result ->
            _uiState.update { it.copy(logs = result.logs) }
        }
    }

    suspend fun scanArchiveDuplicates(): Result<DuplicateScanResult> {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) {
            return Result.failure(IllegalStateException("Not connected to server."))
        }
        return runCatching {
            api.scanDuplicates(url, authToken)
        }
    }

    suspend fun removeArchiveDuplicates(mergeMetadata: Boolean = true): Result<RemoveDuplicatesResult> {
        val url = _uiState.value.serverUrl
        if (url.isBlank() || authToken.isBlank()) {
            return Result.failure(IllegalStateException("Not connected to server."))
        }
        return runCatching {
            api.removeDuplicates(url, authToken, mergeMetadata)
        }.onSuccess { result ->
            _uiState.update { it.copy(logs = result.logs) }
        }
    }
}
