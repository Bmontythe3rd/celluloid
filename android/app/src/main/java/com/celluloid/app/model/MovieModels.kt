package com.celluloid.app.model

import java.time.Instant
import java.time.LocalDate
import kotlin.math.roundToInt

data class MovieLog(
    val id: String = "",
    val ownerId: String = "",
    val title: String = "",
    val releaseYear: Int = 0,
    val watchedDate: String = LocalDate.now().toString(),
    val watchedYear: Int = LocalDate.now().year,
    val rating: Double = 0.0,
    val review: String = "",
    val director: String = "",
    val posterUrl: String = "",
    val backdropUrl: String = "",
    val runtimeMinutes: Int = 0,
    val genres: List<String> = emptyList(),
    val tags: List<String> = emptyList(),
    val tmdbId: Int = 0,
    val rewatch: Boolean = false,
    val liked: Boolean = false,
    val createdAt: String = Instant.now().toString(),
    val updatedAt: String = Instant.now().toString(),
)

data class MovieLogDraft(
    val title: String = "",
    val releaseYear: Int = 0,
    val watchedDate: String = LocalDate.now().toString(),
    val rating: Double = 0.0,
    val review: String = "",
    val director: String = "",
    val posterUrl: String = "",
    val backdropUrl: String = "",
    val runtimeMinutes: Int = 0,
    val genres: List<String> = emptyList(),
    val tags: List<String> = emptyList(),
    val tmdbId: Int = 0,
    val rewatch: Boolean = false,
    val liked: Boolean = false,
)

data class UserPreference(
    val ownerId: String = "",
    val annualGoal: Int = 52,
    val tmdbApiKey: String = "",
    val updatedAt: String = "",
)

data class SearchMovieResult(
    val source: String,
    val tmdbId: Int,
    val title: String,
    val releaseYear: Int,
    val director: String,
    val posterUrl: String,
    val backdropUrl: String,
    val runtimeMinutes: Int,
    val genres: List<String>,
)

object Formatters {
    val MONTHS_SHORT = listOf("J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D")
    val MONTHS_LONG = listOf(
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    )

    private val ISO_DATE_REGEX = Regex("^[0-9]{4}-[0-9]{2}-[0-9]{2}$")

    fun normalizeDate(raw: String): String {
        val trimmed = raw.trim()
        return if (ISO_DATE_REGEX.matches(trimmed)) trimmed else LocalDate.now().toString()
    }

    fun extractYear(isoDate: String): Int {
        val norm = normalizeDate(isoDate)
        return norm.substring(0, 4).toIntOrNull()?.coerceIn(1900, 2100) ?: LocalDate.now().year
    }

    fun extractMonthIndex(isoDate: String): Int {
        val norm = normalizeDate(isoDate)
        return ((norm.substring(5, 7).toIntOrNull() ?: 1) - 1).coerceIn(0, 11)
    }

    fun snapHalfStar(rating: Double): Double {
        if (rating <= 0.0 || rating.isNaN()) return 0.0
        return ((rating * 2.0).roundToInt() / 2.0).coerceIn(0.0, 5.0)
    }

    fun sanitizeHttpsUrl(url: String): String {
        val trimmed = url.trim().take(1000)
        return if (trimmed.startsWith("https://")) trimmed else ""
    }

    fun formatRuntime(totalMinutes: Int): String {
        if (totalMinutes <= 0) return "—"
        val hours = totalMinutes / 60
        val mins = totalMinutes % 60
        return when {
            hours == 0 -> "${mins}m"
            mins == 0 -> "${hours}h"
            else -> "${hours}h ${mins}m"
        }
    }

    fun formatRating(rating: Double): String {
        if (rating <= 0.0) return "—"
        return String.format("%.1f", rating)
    }
}

val PREVIEW_LOGS = listOf(
    MovieLog(
        id = "preview-1",
        ownerId = "preview",
        title = "In the Mood for Love",
        releaseYear = 2000,
        watchedDate = "2026-12-18",
        watchedYear = 2026,
        rating = 5.0,
        review = "Every hallway glance feels suspended in amber. Christopher Doyle frames restraint like an ache you can hear in the stairwell rain.",
        director = "Wong Kar-wai",
        runtimeMinutes = 98,
        genres = listOf("Drama", "Romance"),
        tags = listOf("35mm", "rewatch"),
        tmdbId = 843,
        rewatch = true,
        liked = true,
    ),
    MovieLog(
        id = "preview-2",
        ownerId = "preview",
        title = "Past Lives",
        releaseYear = 2023,
        watchedDate = "2026-11-09",
        watchedYear = 2026,
        rating = 4.5,
        review = "Quietly devastating without ever raising its voice.",
        director = "Celine Song",
        runtimeMinutes = 106,
        genres = listOf("Drama", "Romance"),
        tags = listOf("theater"),
        tmdbId = 666277,
        rewatch = false,
        liked = true,
    ),
    MovieLog(
        id = "preview-3",
        ownerId = "preview",
        title = "Arrival",
        releaseYear = 2016,
        watchedDate = "2026-08-22",
        watchedYear = 2026,
        rating = 5.0,
        review = "A sci-fi mystery that turns into a meditation on grief and memory.",
        director = "Denis Villeneuve",
        runtimeMinutes = 116,
        genres = listOf("Science Fiction", "Drama"),
        tags = listOf("late-night"),
        tmdbId = 329865,
        rewatch = true,
        liked = true,
    ),
    MovieLog(
        id = "preview-4",
        ownerId = "preview",
        title = "Paris, Texas",
        releaseYear = 1984,
        watchedDate = "2025-10-03",
        watchedYear = 2025,
        rating = 5.0,
        review = "Neon desert greens, Ry Cooder slide guitar, and the most heartbreaking phone call in cinema.",
        director = "Wim Wenders",
        runtimeMinutes = 145,
        genres = listOf("Drama"),
        tags = listOf("4k-restoration"),
        tmdbId = 655,
        rewatch = false,
        liked = true,
    ),
)
