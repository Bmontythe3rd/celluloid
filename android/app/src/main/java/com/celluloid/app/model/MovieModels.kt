package com.celluloid.app.model

import java.time.Instant
import java.time.LocalDate
import java.util.Locale
import kotlin.math.roundToInt

data class MovieLog(
    val id: String = "",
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
    val venue: String = "",
    val theaterName: String = "",
    val theaterPlaceId: String = "",
    val ticketStubUrl: String = "",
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
    val venue: String = "",
    val theaterName: String = "",
    val theaterPlaceId: String = "",
    val ticketStubUrl: String = "",
    val rewatch: Boolean = false,
    val liked: Boolean = false,
)

data class UserSettings(
    val annualGoal: Int = 52,
    val tmdbApiKey: String = "",
    val hasTmdbConfigured: Boolean = false,
    val hasServerTmdbKey: Boolean = false,
    val hasGoogleMapsKey: Boolean = false,
    val hasSavedGoogleMapsKey: Boolean = false,
    val hasServerGoogleMapsKey: Boolean = false,
    val allowSelfRegistration: Boolean = false,
)

data class AuthUser(
    val id: String = "",
    val username: String = "",
    val displayName: String = "",
    val bio: String = "",
    val role: String = "member",
    val annualGoal: Int = 52,
    val totpEnabled: Boolean = false,
    val recoveryCodesRemaining: Int = 0,
    val passkeyCount: Int = 0,
    val securityKeyCount: Int = 0,
    val has2fa: Boolean = false,
    val disabled: Boolean = false,
    val logCount: Int = 0,
)

data class AuthStatus(
    val needsSetup: Boolean = false,
    val orphanLogCount: Int = 0,
    val allowSelfRegistration: Boolean = false,
    val authenticated: Boolean = false,
    val user: AuthUser? = null,
)

data class PasskeyInfo(
    val id: String,
    val name: String,
    val keyType: String,
    val transports: List<String> = emptyList(),
    val createdAt: String = "",
    val lastUsedAt: String = "",
)

data class Pending2fa(
    val challengeId: String,
    val totpEnabled: Boolean,
    val webauthnEnabled: Boolean,
    val username: String,
    val displayName: String,
)

data class LoginResult(
    val requires2fa: Boolean = false,
    val pending2fa: Pending2fa? = null,
    val user: AuthUser? = null,
    val token: String = "",
)

data class TotpSetupData(
    val manualSecret: String,
    val otpauthUri: String,
)

data class AppLoginStart(
    val requestId: String,
    val pollSecret: String,
)

data class TheaterSuggestion(
    val placeId: String,
    val name: String,
    val secondaryText: String,
    val fullText: String,
)

data class TheaterDetails(
    val placeId: String,
    val name: String,
    val formattedAddress: String,
    val mapsUrl: String,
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

data class EnrichLogsResult(
    val scanned: Int,
    val updated: Int,
    val unchanged: Int,
    val failed: Int,
    val source: String,
    val logs: List<MovieLog>,
)

data class DuplicateGroup(
    val key: String,
    val title: String,
    val releaseYear: Int,
    val keep: MovieLog,
    val duplicates: List<MovieLog>,
)

data class DuplicateScanResult(
    val groupCount: Int,
    val duplicateCount: Int,
    val groups: List<DuplicateGroup>,
)

data class RemoveDuplicatesResult(
    val removed: Int,
    val groupsCleaned: Int,
    val logs: List<MovieLog>,
)

object Formatters {
    val MONTHS_SHORT = listOf("J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D")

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
        return String.format(Locale.US, "%.1f", rating)
    }
}
