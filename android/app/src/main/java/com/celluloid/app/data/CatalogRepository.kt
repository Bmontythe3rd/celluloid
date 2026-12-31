package com.celluloid.app.data

import com.celluloid.app.model.SearchMovieResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

class CatalogRepository {
    private val tmdbPosterBase = "https://image.tmdb.org/t/p/w500"
    private val tmdbBackdropBase = "https://image.tmdb.org/t/p/w1280"

    suspend fun searchMovies(query: String, tmdbApiKey: String): List<SearchMovieResult> =
        withContext(Dispatchers.IO) {
            val trimmed = query.trim()
            if (trimmed.length < 2) return@withContext emptyList()

            val key = tmdbApiKey.trim()
            if (key.isNotEmpty()) {
                runCatching { searchTmdb(trimmed, key) }.getOrElse { searchItunes(trimmed) }
            } else {
                searchItunes(trimmed)
            }
        }

    suspend fun fetchTmdbDetails(tmdbId: Int, tmdbApiKey: String): SearchMovieResult? =
        withContext(Dispatchers.IO) {
            val key = tmdbApiKey.trim()
            if (tmdbId <= 0 || key.isEmpty()) return@withContext null
            runCatching {
                val isBearer = key.contains('.') || key.length > 60
                val urlStr = buildString {
                    append("https://api.themoviedb.org/3/movie/$tmdbId?append_to_response=credits&language=en-US")
                    if (!isBearer) append("&api_key=${URLEncoder.encode(key, "UTF-8")}")
                }
                val json = JSONObject(fetchJson(urlStr, if (isBearer) key else null))
                val crew = json.optJSONObject("credits")?.optJSONArray("crew")
                val directors = mutableListOf<String>()
                if (crew != null) {
                    for (i in 0 until crew.length()) {
                        val person = crew.getJSONObject(i)
                        if (person.optString("job") == "Director") {
                            val name = person.optString("name")
                            if (name.isNotBlank()) directors.add(name)
                        }
                    }
                }
                val genresArr = json.optJSONArray("genres")
                val genres = mutableListOf<String>()
                if (genresArr != null) {
                    for (i in 0 until genresArr.length().coerceAtMost(6)) {
                        val gName = genresArr.getJSONObject(i).optString("name")
                        if (gName.isNotBlank()) genres.add(gName)
                    }
                }
                val posterPath = json.optString("poster_path", "")
                val backdropPath = json.optString("backdrop_path", "")
                val releaseDate = json.optString("release_date", "")
                SearchMovieResult(
                    source = "tmdb",
                    tmdbId = json.optInt("id", tmdbId),
                    title = json.optString("title", "").trim(),
                    releaseYear = releaseDate.take(4).toIntOrNull() ?: 0,
                    director = directors.take(2).joinToString(", "),
                    posterUrl = if (posterPath.isNotBlank() && posterPath != "null") "$tmdbPosterBase$posterPath" else "",
                    backdropUrl = if (backdropPath.isNotBlank() && backdropPath != "null") "$tmdbBackdropBase$backdropPath" else "",
                    runtimeMinutes = json.optInt("runtime", 0),
                    genres = genres,
                )
            }.getOrNull()
        }

    private fun searchTmdb(query: String, key: String): List<SearchMovieResult> {
        val isBearer = key.contains('.') || key.length > 60
        val encoded = URLEncoder.encode(query, "UTF-8")
        val urlStr = buildString {
            append("https://api.themoviedb.org/3/search/movie?query=$encoded&include_adult=false&language=en-US&page=1")
            if (!isBearer) append("&api_key=${URLEncoder.encode(key, "UTF-8")}")
        }
        val json = JSONObject(fetchJson(urlStr, if (isBearer) key else null))
        val results = json.optJSONArray("results") ?: return emptyList()
        val list = mutableListOf<SearchMovieResult>()
        for (i in 0 until results.length().coerceAtMost(10)) {
            val m = results.getJSONObject(i)
            val posterPath = m.optString("poster_path", "")
            val backdropPath = m.optString("backdrop_path", "")
            val releaseDate = m.optString("release_date", "")
            list.add(
                SearchMovieResult(
                    source = "tmdb",
                    tmdbId = m.optInt("id", 0),
                    title = m.optString("title", "").trim(),
                    releaseYear = releaseDate.take(4).toIntOrNull() ?: 0,
                    director = "",
                    posterUrl = if (posterPath.isNotBlank() && posterPath != "null") "$tmdbPosterBase$posterPath" else "",
                    backdropUrl = if (backdropPath.isNotBlank() && backdropPath != "null") "$tmdbBackdropBase$backdropPath" else "",
                    runtimeMinutes = 0,
                    genres = emptyList(),
                )
            )
        }
        return list
    }

    private fun searchItunes(query: String): List<SearchMovieResult> {
        val encoded = URLEncoder.encode(query, "UTF-8")
        val urlStr = "https://itunes.apple.com/search?term=$encoded&media=movie&entity=movie&limit=10"
        val json = JSONObject(fetchJson(urlStr, null))
        val results = json.optJSONArray("results") ?: return emptyList()
        val list = mutableListOf<SearchMovieResult>()
        for (i in 0 until results.length()) {
            val item = results.getJSONObject(i)
            val releaseDate = item.optString("releaseDate", "")
            val rawArt = item.optString("artworkUrl100", "")
            val posterUrl = rawArt.replace(Regex("100x100bb\\.(jpg|png|webp)$", RegexOption.IGNORE_CASE), "600x900bb.jpg")
            val millis = item.optLong("trackTimeMillis", 0L)
            val genre = item.optString("primaryGenreName", "")
            list.add(
                SearchMovieResult(
                    source = "catalog",
                    tmdbId = 0,
                    title = item.optString("trackName", "").trim(),
                    releaseYear = releaseDate.take(4).toIntOrNull() ?: 0,
                    director = item.optString("artistName", "").trim(),
                    posterUrl = posterUrl,
                    backdropUrl = "",
                    runtimeMinutes = if (millis > 0L) (millis / 60000L).toInt() else 0,
                    genres = if (genre.isNotBlank()) listOf(genre) else emptyList(),
                )
            )
        }
        return list
    }

    private fun fetchJson(urlString: String, bearerToken: String?): String {
        val conn = (URL(urlString).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 8000
            readTimeout = 8000
            setRequestProperty("Accept", "application/json")
            if (bearerToken != null) {
                setRequestProperty("Authorization", "Bearer $bearerToken")
            }
        }
        try {
            if (conn.responseCode !in 200..299) {
                throw IllegalStateException("Catalog request failed (${conn.responseCode})")
            }
            return conn.inputStream.bufferedReader().use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }
}
