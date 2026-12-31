package com.celluloid.app.data

import com.celluloid.app.model.Formatters
import com.celluloid.app.model.MovieLog
import com.celluloid.app.model.MovieLogDraft
import com.celluloid.app.model.UserPreference
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import kotlinx.coroutines.tasks.await
import java.time.Instant

class CelluloidRepository(
    val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance(
        FirebaseApp.getInstance(),
        DATABASE_ID
    ),
) {
    companion object {
        const val DATABASE_ID = "celluloid-db"
        private const val LOGS_COLLECTION = "movie_logs"
        private const val PREFS_COLLECTION = "user_preferences"
    }

    fun observeMovieLogs(
        ownerId: String,
        onData: (List<MovieLog>) -> Unit,
        onError: (String) -> Unit,
    ): ListenerRegistration {
        return db.collection(LOGS_COLLECTION)
            .whereEqualTo("ownerId", ownerId)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    onError(error.message ?: "Failed to load movie logs")
                    return@addSnapshotListener
                }
                val docs = snapshot?.documents ?: emptyList()
                val logs = docs.map { doc ->
                    MovieLog(
                        id = doc.id,
                        ownerId = doc.getString("ownerId") ?: ownerId,
                        title = doc.getString("title") ?: "",
                        releaseYear = (doc.getLong("releaseYear") ?: 0L).toInt(),
                        watchedDate = doc.getString("watchedDate") ?: "",
                        watchedYear = (doc.getLong("watchedYear") ?: 0L).toInt(),
                        rating = doc.getDouble("rating") ?: 0.0,
                        review = doc.getString("review") ?: "",
                        director = doc.getString("director") ?: "",
                        posterUrl = doc.getString("posterUrl") ?: "",
                        backdropUrl = doc.getString("backdropUrl") ?: "",
                        runtimeMinutes = (doc.getLong("runtimeMinutes") ?: 0L).toInt(),
                        genres = (doc.get("genres") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList(),
                        tags = (doc.get("tags") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList(),
                        tmdbId = (doc.getLong("tmdbId") ?: 0L).toInt(),
                        rewatch = doc.getBoolean("rewatch") ?: false,
                        liked = doc.getBoolean("liked") ?: false,
                        createdAt = doc.getString("createdAt") ?: "",
                        updatedAt = doc.getString("updatedAt") ?: "",
                    )
                }.sortedWith(
                    compareByDescending<MovieLog> { it.watchedDate }
                        .thenByDescending { it.createdAt }
                )
                onData(logs)
            }
    }

    fun observePreferences(
        ownerId: String,
        onData: (UserPreference) -> Unit,
        onError: (String) -> Unit,
    ): ListenerRegistration {
        return db.collection(PREFS_COLLECTION)
            .document(ownerId)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    onError(error.message ?: "Failed to load preferences")
                    return@addSnapshotListener
                }
                if (snap == null || !snap.exists()) {
                    onData(UserPreference(ownerId = ownerId, annualGoal = 52, tmdbApiKey = ""))
                    return@addSnapshotListener
                }
                onData(
                    UserPreference(
                        ownerId = ownerId,
                        annualGoal = (snap.getLong("annualGoal") ?: 52L).toInt(),
                        tmdbApiKey = snap.getString("tmdbApiKey") ?: "",
                        updatedAt = snap.getString("updatedAt") ?: "",
                    )
                )
            }
    }

    suspend fun createMovieLog(ownerId: String, draft: MovieLogDraft) {
        val now = Instant.now().toString()
        val payload = buildPayload(ownerId, draft, createdAt = now, updatedAt = now)
        db.collection(LOGS_COLLECTION).add(payload).await()
    }

    suspend fun updateMovieLog(logId: String, ownerId: String, createdAt: String, draft: MovieLogDraft) {
        val payload = buildPayload(ownerId, draft, createdAt = createdAt, updatedAt = Instant.now().toString())
        db.collection(LOGS_COLLECTION).document(logId).set(payload).await()
    }

    suspend fun deleteMovieLog(logId: String) {
        db.collection(LOGS_COLLECTION).document(logId).delete().await()
    }

    suspend fun savePreferences(ownerId: String, annualGoal: Int, tmdbApiKey: String) {
        val payload = hashMapOf(
            "ownerId" to ownerId,
            "annualGoal" to annualGoal.coerceIn(0, 1000),
            "tmdbApiKey" to tmdbApiKey.trim().take(300),
            "updatedAt" to Instant.now().toString(),
        )
        db.collection(PREFS_COLLECTION).document(ownerId).set(payload).await()
    }

    private fun buildPayload(
        ownerId: String,
        draft: MovieLogDraft,
        createdAt: String,
        updatedAt: String,
    ): HashMap<String, Any> {
        val watchedDate = Formatters.normalizeDate(draft.watchedDate)
        val watchedYear = Formatters.extractYear(watchedDate)
        val releaseYear = if (draft.releaseYear in 1888..2100) draft.releaseYear else 0
        val genres = draft.genres.map { it.trim().take(40) }.filter { it.isNotEmpty() }.distinct().take(10)
        val tags = draft.tags.map { it.trim().lowercase().take(40) }.filter { it.isNotEmpty() }.distinct().take(15)

        return hashMapOf(
            "ownerId" to ownerId,
            "title" to draft.title.trim().take(200),
            "releaseYear" to releaseYear,
            "watchedDate" to watchedDate,
            "watchedYear" to watchedYear,
            "rating" to Formatters.snapHalfStar(draft.rating),
            "review" to draft.review.trim().take(5000),
            "director" to draft.director.trim().take(150),
            "posterUrl" to Formatters.sanitizeHttpsUrl(draft.posterUrl),
            "backdropUrl" to Formatters.sanitizeHttpsUrl(draft.backdropUrl),
            "runtimeMinutes" to draft.runtimeMinutes.coerceIn(0, 1500),
            "genres" to genres,
            "tags" to tags,
            "tmdbId" to draft.tmdbId.coerceIn(0, 99999999),
            "rewatch" to draft.rewatch,
            "liked" to draft.liked,
            "createdAt" to createdAt,
            "updatedAt" to updatedAt,
        )
    }
}
