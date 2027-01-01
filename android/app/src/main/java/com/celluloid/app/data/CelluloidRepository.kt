package com.celluloid.app.data

import com.celluloid.app.model.Formatters
import com.celluloid.app.model.MovieLog
import com.celluloid.app.model.MovieLogDraft
import com.celluloid.app.model.SearchMovieResult
import com.celluloid.app.model.TheaterDetails
import com.celluloid.app.model.TheaterSuggestion
import com.celluloid.app.model.UserSettings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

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

    suspend fun fetchLogs(baseUrl: String): List<MovieLog> = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val json = requestJson("GET", "$normalized/api/logs")
        val arr = json.optJSONArray("logs") ?: JSONArray()
        val list = mutableListOf<MovieLog>()
        for (i in 0 until arr.length()) {
            list.add(parseMovieLog(arr.getJSONObject(i)))
        }
        list
    }

    suspend fun createLog(baseUrl: String, draft: MovieLogDraft): MovieLog = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val json = requestJson("POST", "$normalized/api/logs", draftToJson(draft))
        parseMovieLog(json.getJSONObject("log"))
    }

    suspend fun updateLog(baseUrl: String, logId: String, draft: MovieLogDraft): MovieLog =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val encodedId = URLEncoder.encode(logId, "UTF-8")
            val json = requestJson("PUT", "$normalized/api/logs/$encodedId", draftToJson(draft))
            parseMovieLog(json.getJSONObject("log"))
        }

    suspend fun deleteLog(baseUrl: String, logId: String) = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val encodedId = URLEncoder.encode(logId, "UTF-8")
        requestJson("DELETE", "$normalized/api/logs/$encodedId")
    }

    suspend fun fetchSettings(baseUrl: String): UserSettings = withContext(Dispatchers.IO) {
        val normalized = normalizeBaseUrl(baseUrl)
        val json = requestJson("GET", "$normalized/api/settings")
        parseSettings(json)
    }

    suspend fun saveSettings(
        baseUrl: String,
        annualGoal: Int,
        tmdbApiKey: String,
        googleMapsApiKey: String? = null,
        clearGoogleMapsApiKey: Boolean = false,
    ): UserSettings =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val body = JSONObject().apply {
                put("annualGoal", annualGoal.coerceIn(0, 1000))
                put("tmdbApiKey", tmdbApiKey.trim().take(300))
                if (clearGoogleMapsApiKey) {
                    put("clearGoogleMapsApiKey", true)
                } else if (!googleMapsApiKey.isNullOrBlank()) {
                    put("googleMapsApiKey", googleMapsApiKey.trim().take(300))
                }
            }
            val json = requestJson("PUT", "$normalized/api/settings", body)
            parseSettings(json)
        }

    suspend fun searchMovies(baseUrl: String, query: String): List<SearchMovieResult> =
        withContext(Dispatchers.IO) {
            val normalized = normalizeBaseUrl(baseUrl)
            val encoded = URLEncoder.encode(query.trim(), "UTF-8")
            val json = requestJson("GET", "$normalized/api/movies/search?q=$encoded")
            val arr = json.optJSONArray("results") ?: JSONArray()
            val results = mutableListOf<SearchMovieResult>()
            for (i in 0 until arr.length()) {
                results.add(parseSearchResult(arr.getJSONObject(i)))
            }
            results
        }

    suspend fun fetchTmdbDetails(baseUrl: String, tmdbId: Int): SearchMovieResult? =
        withContext(Dispatchers.IO) {
            if (tmdbId <= 0) return@withContext null
            val normalized = normalizeBaseUrl(baseUrl)
            runCatching {
                val json = requestJson("GET", "$normalized/api/movies/tmdb/$tmdbId")
                parseSearchResult(json)
            }.getOrNull()
        }

    suspend fun autocompleteTheaters(
        baseUrl: String,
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
        val json = requestJson("POST", "$normalized/api/theaters/autocomplete", body)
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
        val json = requestJson("GET", "$normalized/api/theaters/$encodedPlaceId$qs")
        TheaterDetails(
            placeId = json.optString("placeId", placeId),
            name = json.optString("name", ""),
            formattedAddress = json.optString("formattedAddress", ""),
            mapsUrl = json.optString("mapsUrl", ""),
        )
    }

    private fun parseSettings(json: JSONObject): UserSettings = UserSettings(
        annualGoal = json.optInt("annualGoal", 52),
        tmdbApiKey = json.optString("tmdbApiKey", ""),
        hasServerTmdbKey = json.optBoolean("hasServerTmdbKey", false),
        hasGoogleMapsKey = json.optBoolean("hasGoogleMapsKey", false),
        hasSavedGoogleMapsKey = json.optBoolean("hasSavedGoogleMapsKey", false),
        hasServerGoogleMapsKey = json.optBoolean("hasServerGoogleMapsKey", false),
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

    private fun requestJson(method: String, urlStr: String, body: JSONObject? = null): JSONObject {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 8000
            readTimeout = 10000
            setRequestProperty("Accept", "application/json")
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
