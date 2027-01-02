package com.celluloid.app.data

import com.celluloid.app.model.AppLoginStart
import com.celluloid.app.model.AuthStatus
import com.celluloid.app.model.AuthUser
import com.celluloid.app.model.DuplicateGroup
import com.celluloid.app.model.DuplicateScanResult
import com.celluloid.app.model.EnrichLogsResult
import com.celluloid.app.model.Formatters
import com.celluloid.app.model.LoginResult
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
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

class UnauthorizedException(message: String) : IllegalStateException(message)

class CelluloidApiClient {
    fun normalizeBaseUrl(raw: String): String {
        val trimmed = raw.trim().trimEnd('/')
        if (trimmed.isEmpty()) return ""
        return if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            trimmed
        } else {
            "http://$trimmed"
        }
    }

    suspend fun checkHealth(baseUrl: String): Boolean = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        if (normalized.isEmpty()) return@withContext false
        val json = requestJson("GET", "$normalized/api/health")
        json.optString("status") == "ok"
    }

    suspend fun fetchAuthStatus(baseUrl: String, token: String? = null): AuthStatus =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val json = requestJson("GET", "$normalized/api/auth/status", token = token)
            val userObj = json.optJSONObject("user")
            AuthStatus(
                needsSetup = json.optBoolean("needsSetup", false),
                orphanLogCount = json.optInt("orphanLogCount", 0),
                allowSelfRegistration = json.optBoolean("allowSelfRegistration", false),
                authenticated = json.optBoolean("authenticated", false),
                user = userObj?.let { parseAuthUser(it) },
            )
        }

    suspend fun setupOwner(
        baseUrl: String,
        username: String,
        displayName: String,
        password: String,
    ): Pair<AuthUser, String> = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply {
            put("username", username.trim())
            put("displayName", displayName.trim())
            put("password", password)
        }
        val json = requestJson("POST", "$normalized/api/auth/setup", body)
        parseAuthUser(json.getJSONObject("user")) to json.optString("token", "")
    }

    suspend fun registerAccount(
        baseUrl: String,
        username: String,
        displayName: String,
        password: String,
    ): Pair<AuthUser, String> = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply {
            put("username", username.trim())
            put("displayName", displayName.trim())
            put("password", password)
        }
        val json = requestJson("POST", "$normalized/api/auth/register", body)
        parseAuthUser(json.getJSONObject("user")) to json.optString("token", "")
    }

    suspend fun loginWithPassword(
        baseUrl: String,
        username: String,
        password: String,
    ): LoginResult = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply {
            put("username", username.trim())
            put("password", password)
        }
        val json = requestJson("POST", "$normalized/api/auth/login", body)
        if (json.optBoolean("requires2fa", false)) {
            val methods = json.optJSONObject("methods")
            val userObj = json.optJSONObject("user")
            LoginResult(
                requires2fa = true,
                pending2fa = Pending2fa(
                    challengeId = json.optString("challengeId", ""),
                    totpEnabled = methods?.optBoolean("totp", false) ?: false,
                    webauthnEnabled = methods?.optBoolean("webauthn", false) ?: false,
                    username = userObj?.optString("username", username.trim()) ?: username.trim(),
                    displayName = userObj?.optString("displayName", username.trim()) ?: username.trim(),
                ),
            )
        } else {
            LoginResult(
                requires2fa = false,
                user = parseAuthUser(json.getJSONObject("user")),
                token = json.optString("token", ""),
            )
        }
    }

    suspend fun verifyLoginTotp(
        baseUrl: String,
        challengeId: String,
        code: String,
    ): Pair<AuthUser, String> = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply {
            put("challengeId", challengeId)
            put("code", code.trim())
        }
        val json = requestJson("POST", "$normalized/api/auth/login/totp", body)
        parseAuthUser(json.getJSONObject("user")) to json.optString("token", "")
    }

    suspend fun startAppLogin(baseUrl: String): AppLoginStart = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val json = requestJson("POST", "$normalized/api/auth/app-login/start", JSONObject())
        AppLoginStart(
            requestId = json.getString("requestId"),
            pollSecret = json.getString("pollSecret"),
        )
    }

    suspend fun exchangeAppLogin(
        baseUrl: String,
        requestId: String,
        pollSecret: String,
    ): Pair<AuthUser, String>? = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply {
            put("requestId", requestId)
            put("pollSecret", pollSecret)
        }
        val json = requestJson("POST", "$normalized/api/auth/app-login/exchange", body)
        if (json.optString("status") == "approved") {
            parseAuthUser(json.getJSONObject("user")) to json.optString("token", "")
        } else {
            null
        }
    }

    suspend fun logout(baseUrl: String, token: String?) = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        runCatching {
            requestJson("POST", "$normalized/api/auth/logout", JSONObject(), token = token)
        }
    }

    suspend fun fetchAccountDetails(
        baseUrl: String,
        token: String,
    ): Pair<AuthUser, List<PasskeyInfo>> = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val json = requestJson("GET", "$normalized/api/auth/me", token = token)
        val user = parseAuthUser(json.getJSONObject("user"))
        val pkArr = json.optJSONArray("passkeys") ?: JSONArray()
        val keys = mutableListOf<PasskeyInfo>()
        for (i in 0 until pkArr.length()) {
            val obj = pkArr.getJSONObject(i)
            keys.add(
                PasskeyInfo(
                    id = obj.optString("id", ""),
                    name = obj.optString("name", ""),
                    keyType = obj.optString("keyType", "passkey"),
                    transports = parseStringList(obj.optJSONArray("transports")),
                    createdAt = obj.optString("createdAt", ""),
                    lastUsedAt = obj.optString("lastUsedAt", ""),
                )
            )
        }
        user to keys
    }

    suspend fun updateProfile(
        baseUrl: String,
        token: String,
        displayName: String,
        bio: String,
        annualGoal: Int,
    ): AuthUser = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply {
            put("displayName", displayName.trim())
            put("bio", bio.trim())
            put("annualGoal", annualGoal.coerceIn(0, 1000))
        }
        val json = requestJson("PUT", "$normalized/api/auth/profile", body, token = token)
        parseAuthUser(json.getJSONObject("user"))
    }

    suspend fun changePassword(
        baseUrl: String,
        token: String,
        currentPassword: String,
        newPassword: String,
    ) = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply {
            put("currentPassword", currentPassword)
            put("newPassword", newPassword)
        }
        requestJson("POST", "$normalized/api/auth/password", body, token = token)
    }

    suspend fun startTotpSetup(baseUrl: String, token: String): TotpSetupData =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val json = requestJson("POST", "$normalized/api/auth/totp/setup", JSONObject(), token = token)
            TotpSetupData(
                manualSecret = json.optString("manualSecret", ""),
                otpauthUri = json.optString("otpauthUri", ""),
            )
        }

    suspend fun enableTotp(
        baseUrl: String,
        token: String,
        code: String,
    ): Pair<AuthUser, List<String>> = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply { put("code", code.trim()) }
        val json = requestJson("POST", "$normalized/api/auth/totp/enable", body, token = token)
        val user = parseAuthUser(json.getJSONObject("user"))
        val codes = parseStringList(json.optJSONArray("recoveryCodes"))
        user to codes
    }

    suspend fun disableTotp(
        baseUrl: String,
        token: String,
        password: String,
        code: String,
    ): AuthUser = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply {
            if (password.isNotEmpty()) put("password", password)
            if (code.isNotBlank()) put("code", code.trim())
        }
        val json = requestJson("POST", "$normalized/api/auth/totp/disable", body, token = token)
        parseAuthUser(json.getJSONObject("user"))
    }

    suspend fun deletePasskey(baseUrl: String, token: String, keyId: String): AuthUser =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val encoded = URLEncoder.encode(keyId, "UTF-8")
            val json = requestJson("DELETE", "$normalized/api/auth/webauthn/keys/$encoded", token = token)
            parseAuthUser(json.getJSONObject("user"))
        }

    // Admin User Management
    suspend fun fetchAdminUsers(baseUrl: String, token: String): List<AuthUser> =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val json = requestJson("GET", "$normalized/api/admin/users", token = token)
            val arr = json.optJSONArray("users") ?: JSONArray()
            val list = mutableListOf<AuthUser>()
            for (i in 0 until arr.length()) {
                list.add(parseAuthUser(arr.getJSONObject(i)))
            }
            list
        }

    suspend fun adminCreateUser(
        baseUrl: String,
        token: String,
        username: String,
        displayName: String,
        password: String,
        role: String,
    ): AuthUser = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply {
            put("username", username.trim())
            put("displayName", displayName.trim())
            put("password", password)
            put("role", role)
        }
        val json = requestJson("POST", "$normalized/api/admin/users", body, token = token)
        parseAuthUser(json.getJSONObject("user"))
    }

    suspend fun adminUpdateUser(
        baseUrl: String,
        token: String,
        userId: String,
        role: String? = null,
        disabled: Boolean? = null,
        newPassword: String? = null,
    ): AuthUser = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val encoded = URLEncoder.encode(userId, "UTF-8")
        val body = JSONObject().apply {
            if (role != null) put("role", role)
            if (disabled != null) put("disabled", disabled)
            if (!newPassword.isNullOrEmpty()) put("newPassword", newPassword)
        }
        val json = requestJson("PATCH", "$normalized/api/admin/users/$encoded", body, token = token)
        parseAuthUser(json.getJSONObject("user"))
    }

    suspend fun adminDeleteUser(baseUrl: String, token: String, userId: String) =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val encoded = URLEncoder.encode(userId, "UTF-8")
            requestJson("DELETE", "$normalized/api/admin/users/$encoded", token = token)
        }

    // Movie Logs & Settings (Authenticated)
    suspend fun fetchLogs(baseUrl: String, token: String): List<MovieLog> = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val json = requestJson("GET", "$normalized/api/logs", token = token)
        val arr = json.optJSONArray("logs") ?: JSONArray()
        val list = mutableListOf<MovieLog>()
        for (i in 0 until arr.length()) {
            list.add(parseMovieLog(arr.getJSONObject(i)))
        }
        list
    }

    suspend fun createLog(baseUrl: String, token: String, draft: MovieLogDraft): MovieLog =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val json = requestJson("POST", "$normalized/api/logs", draftToJson(draft), token = token)
            parseMovieLog(json.getJSONObject("log"))
        }

    suspend fun updateLog(baseUrl: String, token: String, logId: String, draft: MovieLogDraft): MovieLog =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val encodedId = URLEncoder.encode(logId, "UTF-8")
            val json = requestJson("PUT", "$normalized/api/logs/$encodedId", draftToJson(draft), token = token)
            parseMovieLog(json.getJSONObject("log"))
        }

    suspend fun deleteLog(baseUrl: String, token: String, logId: String) = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val encodedId = URLEncoder.encode(logId, "UTF-8")
        requestJson("DELETE", "$normalized/api/logs/$encodedId", token = token)
    }

    suspend fun fetchSettings(baseUrl: String, token: String): UserSettings = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val json = requestJson("GET", "$normalized/api/settings", token = token)
        parseSettings(json)
    }

    suspend fun saveSettings(
        baseUrl: String,
        token: String,
        annualGoal: Int? = null,
        tmdbApiKey: String? = null,
        googleMapsApiKey: String? = null,
        clearGoogleMapsApiKey: Boolean = false,
        allowSelfRegistration: Boolean? = null,
    ): UserSettings =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val body = JSONObject().apply {
                if (annualGoal != null) put("annualGoal", annualGoal.coerceIn(0, 1000))
                if (tmdbApiKey != null) put("tmdbApiKey", tmdbApiKey.trim().take(300))
                if (clearGoogleMapsApiKey) {
                    put("clearGoogleMapsApiKey", true)
                } else if (!googleMapsApiKey.isNullOrBlank()) {
                    put("googleMapsApiKey", googleMapsApiKey.trim().take(300))
                }
                if (allowSelfRegistration != null) {
                    put("allowSelfRegistration", allowSelfRegistration)
                }
            }
            val json = requestJson("PUT", "$normalized/api/settings", body, token = token)
            parseSettings(json)
        }

    suspend fun searchMovies(baseUrl: String, token: String, query: String): List<SearchMovieResult> =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val encoded = URLEncoder.encode(query.trim(), "UTF-8")
            val json = requestJson("GET", "$normalized/api/movies/search?q=$encoded", token = token)
            val arr = json.optJSONArray("results") ?: JSONArray()
            val results = mutableListOf<SearchMovieResult>()
            for (i in 0 until arr.length()) {
                results.add(parseSearchResult(arr.getJSONObject(i)))
            }
            results
        }

    suspend fun fetchTmdbDetails(baseUrl: String, token: String, tmdbId: Int): SearchMovieResult? =
        withContext(Dispatchers.IO) {
            if (tmdbId <= 0) return@withContext null
            val normalized = normalizeBaseUrl(baseUrl)
            runCatching {
                val json = requestJson("GET", "$normalized/api/movies/tmdb/$tmdbId", token = token)
                parseSearchResult(json)
            }.getOrNull()
        }

    suspend fun autocompleteTheaters(
        baseUrl: String,
        token: String,
        input: String,
        sessionToken: String? = null,
    ): List<TheaterSuggestion> = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply {
            put("input", input.trim())
            if (!sessionToken.isNullOrBlank()) {
                put("sessionToken", sessionToken.trim())
            }
        }
        val json = requestJson("POST", "$normalized/api/theaters/autocomplete", body, token = token)
        val arr = json.optJSONArray("suggestions") ?: JSONArray()
        val list = mutableListOf<TheaterSuggestion>()
        for (i in 0 until arr.length()) {
            val obj = arr.getJSONObject(i)
            val placeId = obj.optString("placeId", "")
            if (placeId.isNotBlank()) {
                list.add(
                    TheaterSuggestion(
                        placeId = placeId,
                        name = obj.optString("name", ""),
                        secondaryText = obj.optString("secondaryText", ""),
                        fullText = obj.optString("fullText", ""),
                    )
                )
            }
        }
        list
    }

    suspend fun fetchTheaterDetails(
        baseUrl: String,
        token: String,
        placeId: String,
        sessionToken: String? = null,
    ): TheaterDetails = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val encodedPlaceId = URLEncoder.encode(placeId.trim(), "UTF-8")
        val qs = if (!sessionToken.isNullOrBlank()) {
            "?sessionToken=${URLEncoder.encode(sessionToken.trim(), "UTF-8")}"
        } else {
            ""
        }
        val json = requestJson("GET", "$normalized/api/theaters/$encodedPlaceId$qs", token = token)
        TheaterDetails(
            placeId = json.optString("placeId", placeId),
            name = json.optString("name", ""),
            formattedAddress = json.optString("formattedAddress", ""),
            mapsUrl = json.optString("mapsUrl", ""),
        )
    }

    suspend fun uploadTicketStub(
        baseUrl: String,
        token: String,
        imageDataUrl: String,
    ): String = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply {
            put("imageData", imageDataUrl)
        }
        val json = try {
            requestJson(
                method = "POST",
                urlStr = "$normalized/api/tickets/upload",
                body = body,
                token = token,
                readTimeoutMs = 25000,
            )
        } catch (err: IllegalStateException) {
            if (err.message?.contains("HTTP 404") == true) {
                throw IllegalStateException(
                    "Your Celluloid server doesn't have ticket uploads yet. Run 'git pull origin main && sudo docker compose up -d --build' on your server and try again."
                )
            }
            throw err
        }
        val url = json.optString("ticketStubUrl", "")
        if (url.isBlank()) {
            throw IllegalStateException("Server did not return a ticket stub URL.")
        }
        url
    }

    suspend fun enrichLogs(
        baseUrl: String,
        token: String,
        forceAll: Boolean = false,
    ): EnrichLogsResult = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply { put("forceAll", forceAll) }
        val json = try {
            requestJson(
                method = "POST",
                urlStr = "$normalized/api/logs/enrich",
                body = body,
                token = token,
                readTimeoutMs = 120000,
            )
        } catch (err: IllegalStateException) {
            if (err.message?.contains("HTTP 404") == true) {
                throw IllegalStateException(
                    "Your Celluloid server doesn't have metadata scanning yet. Pull main and rebuild Docker on your server first."
                )
            }
            throw err
        }
        val arr = json.optJSONArray("logs") ?: JSONArray()
        val parsedLogs = mutableListOf<MovieLog>()
        for (i in 0 until arr.length()) {
            parsedLogs.add(parseMovieLog(arr.getJSONObject(i)))
        }
        EnrichLogsResult(
            scanned = json.optInt("scanned", 0),
            updated = json.optInt("updated", 0),
            unchanged = json.optInt("unchanged", 0),
            failed = json.optInt("failed", 0),
            source = json.optString("source", "catalog"),
            logs = parsedLogs,
        )
    }

    suspend fun scanDuplicates(
        baseUrl: String,
        token: String,
    ): DuplicateScanResult = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val json = try {
            requestJson("GET", "$normalized/api/logs/duplicates", token = token)
        } catch (err: IllegalStateException) {
            if (err.message?.contains("HTTP 404") == true) {
                throw IllegalStateException(
                    "Your Celluloid server doesn't have duplicate scanning yet. Pull main and rebuild Docker on your server first."
                )
            }
            throw err
        }
        val groupsArr = json.optJSONArray("groups") ?: JSONArray()
        val groups = mutableListOf<DuplicateGroup>()
        for (i in 0 until groupsArr.length()) {
            val g = groupsArr.getJSONObject(i)
            val keep = parseMovieLog(g.getJSONObject("keep"))
            val dupsArr = g.optJSONArray("duplicates") ?: JSONArray()
            val dups = mutableListOf<MovieLog>()
            for (j in 0 until dupsArr.length()) {
                dups.add(parseMovieLog(dupsArr.getJSONObject(j)))
            }
            groups.add(
                DuplicateGroup(
                    key = g.optString("key", keep.id),
                    title = g.optString("title", keep.title),
                    releaseYear = g.optInt("releaseYear", keep.releaseYear),
                    keep = keep,
                    duplicates = dups,
                )
            )
        }
        DuplicateScanResult(
            groupCount = json.optInt("groupCount", groups.size),
            duplicateCount = json.optInt("duplicateCount", groups.sumOf { it.duplicates.size }),
            groups = groups,
        )
    }

    suspend fun removeDuplicates(
        baseUrl: String,
        token: String,
        mergeMetadata: Boolean = true,
    ): RemoveDuplicatesResult = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val body = JSONObject().apply { put("mergeMetadata", mergeMetadata) }
        val json = requestJson(
            method = "POST",
            urlStr = "$normalized/api/logs/duplicates/remove",
            body = body,
            token = token,
            readTimeoutMs = 30000,
        )
        val arr = json.optJSONArray("logs") ?: JSONArray()
        val parsedLogs = mutableListOf<MovieLog>()
        for (i in 0 until arr.length()) {
            parsedLogs.add(parseMovieLog(arr.getJSONObject(i)))
        }
        RemoveDuplicatesResult(
            removed = json.optInt("removed", 0),
            groupsCleaned = json.optInt("groupsCleaned", 0),
            logs = parsedLogs,
        )
    }

    private fun parseAuthUser(obj: JSONObject): AuthUser = AuthUser(
        id = obj.optString("id", ""),
        username = obj.optString("username", ""),
        displayName = obj.optString("displayName", ""),
        bio = obj.optString("bio", ""),
        role = obj.optString("role", "member"),
        annualGoal = obj.optInt("annualGoal", 52),
        totpEnabled = obj.optBoolean("totpEnabled", false),
        recoveryCodesRemaining = obj.optInt("recoveryCodesRemaining", 0),
        passkeyCount = obj.optInt("passkeyCount", 0),
        securityKeyCount = obj.optInt("securityKeyCount", 0),
        has2fa = obj.optBoolean("has2fa", false),
        disabled = obj.optBoolean("disabled", false),
        logCount = obj.optInt("logCount", 0),
    )

    private fun parseSettings(json: JSONObject): UserSettings = UserSettings(
        annualGoal = json.optInt("annualGoal", 52),
        tmdbApiKey = json.optString("tmdbApiKey", ""),
        hasTmdbConfigured = json.optBoolean("hasTmdbConfigured", false),
        hasServerTmdbKey = json.optBoolean("hasServerTmdbKey", false),
        hasGoogleMapsKey = json.optBoolean("hasGoogleMapsKey", false),
        hasSavedGoogleMapsKey = json.optBoolean("hasSavedGoogleMapsKey", false),
        hasServerGoogleMapsKey = json.optBoolean("hasServerGoogleMapsKey", false),
        allowSelfRegistration = json.optBoolean("allowSelfRegistration", false),
    )

    private fun draftToJson(draft: MovieLogDraft): JSONObject {
        val watchedDate = Formatters.normalizeDate(draft.watchedDate)
        return JSONObject().apply {
            put("title", draft.title.trim().take(200))
            put("releaseYear", draft.releaseYear)
            put("watchedDate", watchedDate)
            put("watchedYear", Formatters.extractYear(watchedDate))
            put("rating", Formatters.snapHalfStar(draft.rating))
            put("review", draft.review.trim().take(5000))
            put("director", draft.director.trim().take(150))
            put("posterUrl", draft.posterUrl.trim().take(1000))
            put("backdropUrl", draft.backdropUrl.trim().take(1000))
            put("runtimeMinutes", draft.runtimeMinutes.coerceIn(0, 1500))
            put("genres", JSONArray(draft.genres))
            put("tags", JSONArray(draft.tags))
            put("tmdbId", draft.tmdbId.coerceAtLeast(0))
            put("venue", draft.venue)
            put("theaterName", if (draft.venue == "theater") draft.theaterName.trim().take(200) else "")
            put("theaterPlaceId", if (draft.venue == "theater") draft.theaterPlaceId.trim().take(256) else "")
            put("ticketStubUrl", draft.ticketStubUrl.trim().take(200))
            put("rewatch", draft.rewatch)
            put("liked", draft.liked)
        }
    }

    private fun parseMovieLog(obj: JSONObject): MovieLog = MovieLog(
        id = obj.optString("id", ""),
        title = obj.optString("title", ""),
        releaseYear = obj.optInt("releaseYear", 0),
        watchedDate = obj.optString("watchedDate", ""),
        watchedYear = obj.optInt("watchedYear", 0),
        rating = obj.optDouble("rating", 0.0),
        review = obj.optString("review", ""),
        director = obj.optString("director", ""),
        posterUrl = obj.optString("posterUrl", ""),
        backdropUrl = obj.optString("backdropUrl", ""),
        runtimeMinutes = obj.optInt("runtimeMinutes", 0),
        genres = parseStringList(obj.optJSONArray("genres")),
        tags = parseStringList(obj.optJSONArray("tags")),
        tmdbId = obj.optInt("tmdbId", 0),
        venue = obj.optString("venue", ""),
        theaterName = obj.optString("theaterName", ""),
        theaterPlaceId = obj.optString("theaterPlaceId", ""),
        ticketStubUrl = obj.optString("ticketStubUrl", ""),
        rewatch = obj.optBoolean("rewatch", false),
        liked = obj.optBoolean("liked", false),
        createdAt = obj.optString("createdAt", ""),
        updatedAt = obj.optString("updatedAt", ""),
    )

    private fun parseSearchResult(obj: JSONObject): SearchMovieResult = SearchMovieResult(
        source = obj.optString("source", "catalog"),
        tmdbId = obj.optInt("tmdbId", 0),
        title = obj.optString("title", ""),
        releaseYear = obj.optInt("releaseYear", 0),
        director = obj.optString("director", ""),
        posterUrl = obj.optString("posterUrl", ""),
        backdropUrl = obj.optString("backdropUrl", ""),
        runtimeMinutes = obj.optInt("runtimeMinutes", 0),
        genres = parseStringList(obj.optJSONArray("genres")),
    )

    private fun parseStringList(arr: JSONArray?): List<String> {
        if (arr == null) return emptyList()
        val list = mutableListOf<String>()
        for (i in 0 until arr.length()) {
            val s = arr.optString(i, "")
            if (s.isNotBlank()) list.add(s)
        }
        return list
    }

    private fun requestJson(
        method: String,
        urlStr: String,
        body: JSONObject? = null,
        token: String? = null,
        readTimeoutMs: Int = 10000,
    ): JSONObject {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 8000
            readTimeout = readTimeoutMs
            setRequestProperty("Accept", "application/json")
            if (!token.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $token")
            }
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }
        try {
            if (body != null) {
                conn.outputStream.use { os ->
                    os.write(body.toString().toByteArray(Charsets.UTF_8))
                }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
            val parsed = runCatching { JSONObject(text) }.getOrElse { JSONObject() }
            if (code == 401) {
                val msg = parsed.optString("error").ifBlank { "Authentication required." }
                throw UnauthorizedException(msg)
            }
            if (code !in 200..299) {
                val msg = parsed.optString("error").ifBlank { "Server returned HTTP $code" }
                throw IllegalStateException(msg)
            }
            return parsed
        } finally {
            conn.disconnect()
        }
    }
}
