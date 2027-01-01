package com.celluloid.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.StarHalf
import androidx.compose.material.icons.filled.StarOutline
import androidx.compose.material.icons.filled.ViewList
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.celluloid.app.model.Formatters
import com.celluloid.app.model.MovieLog
import com.celluloid.app.model.MovieLogDraft
import com.celluloid.app.ui.theme.CardSurface
import com.celluloid.app.ui.theme.CelluloidAmber
import com.celluloid.app.ui.theme.CinemaCrimson
import com.celluloid.app.ui.theme.ElevatedSurface
import com.celluloid.app.ui.theme.HairlineBorder
import com.celluloid.app.ui.theme.MutedText
import com.celluloid.app.ui.theme.ObsidianBg
import com.celluloid.app.ui.theme.SecondaryText
import com.celluloid.app.ui.theme.WarmIvory
import kotlinx.coroutines.launch
import java.time.LocalDate

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CelluloidApp(viewModel: CelluloidViewModel) {
    val state by viewModel.uiState.collectAsState()
    var showLogSheet by remember { mutableStateOf(false) }
    var editingLog by remember { mutableStateOf<MovieLog?>(null) }
    var selectedLog by remember { mutableStateOf<MovieLog?>(null) }
    var showSettings by remember { mutableStateOf(false) }
    var connectInput by remember(state.serverUrl) { mutableStateOf(state.serverUrl) }

    Scaffold(
        containerColor = ObsidianBg,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = ObsidianBg,
                    titleContentColor = WarmIvory,
                ),
                title = {
                    Text(
                        text = "Celluloid",
                        style = MaterialTheme.typography.headlineMedium,
                        color = WarmIvory,
                    )
                },
                actions = {
                    if (state.serverUrl.isNotBlank()) {
                        IconButton(onClick = { viewModel.refreshArchive() }) {
                            Icon(Icons.Default.Refresh, contentDescription = "Refresh", tint = SecondaryText)
                        }
                    }
                    IconButton(onClick = { showSettings = true }) {
                        Icon(Icons.Default.Settings, contentDescription = "Settings", tint = SecondaryText)
                    }
                },
            )
        },
        floatingActionButton = {
            if (state.connected) {
                FloatingActionButton(
                    onClick = {
                        editingLog = null
                        showLogSheet = true
                    },
                    containerColor = CelluloidAmber,
                    contentColor = ObsidianBg,
                ) {
                    Icon(Icons.Default.Add, contentDescription = "Log film")
                }
            }
        },
    ) { innerPadding ->
        LazyVerticalGrid(
            columns = GridCells.Adaptive(minSize = 112.dp),
            contentPadding = PaddingValues(
                start = 16.dp,
                end = 16.dp,
                top = innerPadding.calculateTopPadding() + 4.dp,
                bottom = innerPadding.calculateBottomPadding() + 88.dp,
            ),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            state.errorMessage?.let { err ->
                item(span = { GridItemSpan(maxLineSpan) }) {
                    Surface(
                        color = CinemaCrimson.copy(alpha = 0.14f),
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, CinemaCrimson.copy(alpha = 0.35f)),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(err, color = WarmIvory, modifier = Modifier.weight(1f), fontSize = 13.sp)
                            IconButton(onClick = { viewModel.clearMessage() }) {
                                Icon(Icons.Default.Close, contentDescription = "Dismiss", tint = WarmIvory)
                            }
                        }
                    }
                }
            }

            if (!state.connected) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    Surface(
                        color = ElevatedSurface,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, HairlineBorder),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Text(
                                text = "Connect to Your Server",
                                style = MaterialTheme.typography.headlineMedium,
                                color = WarmIvory,
                            )
                            Text(
                                text = "Enter your Celluloid server address on Tailscale (for example, http://100.x.y.z:8080 or https://celluloid.your-tailnet.ts.net).",
                                color = SecondaryText,
                                fontSize = 13.sp,
                            )
                            OutlinedTextField(
                                value = connectInput,
                                onValueChange = { connectInput = it },
                                label = { Text("Tailscale Server URL") },
                                placeholder = { Text("http://100.x.y.z:8080") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Button(
                                onClick = { viewModel.connectServer(connectInput) },
                                enabled = !state.loading,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = CelluloidAmber,
                                    contentColor = ObsidianBg,
                                ),
                                modifier = Modifier.fillMaxWidth().height(46.dp),
                            ) {
                                if (state.loading) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp,
                                        color = ObsidianBg,
                                    )
                                } else {
                                    Text("Connect", fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }
                    }
                }
                return@LazyVerticalGrid
            }

            // Year Rail
            item(span = { GridItemSpan(maxLineSpan) }) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    item {
                        YearTabChip(
                            label = "All Years",
                            count = state.logs.size,
                            selected = state.selectedYear == null,
                            onClick = { viewModel.selectYear(null) },
                        )
                    }
                    items(state.yearCounts) { (year, count) ->
                        YearTabChip(
                            label = year.toString(),
                            count = count,
                            selected = state.selectedYear == year,
                            onClick = { viewModel.selectYear(year) },
                        )
                    }
                }
            }

            // Yearly Summary Card
            item(span = { GridItemSpan(maxLineSpan) }) {
                YearlySummaryCard(
                    selectedYear = state.selectedYear,
                    logs = state.yearScopedLogs,
                    annualGoal = state.settings.annualGoal,
                    monthlyCounts = state.monthlyCounts,
                    selectedMonth = state.selectedMonth,
                    onToggleMonth = { viewModel.toggleMonth(it) },
                )
            }

            // Search & Filter Controls
            item(span = { GridItemSpan(maxLineSpan) }) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = state.searchQuery,
                        onValueChange = { viewModel.setSearchQuery(it) },
                        placeholder = { Text("Filter by title, director, or review...", color = MutedText) },
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = MutedText) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp),
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(
                                selected = state.onlyFavorites,
                                onClick = { viewModel.toggleFavorites() },
                                label = { Text("Favorites", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = CelluloidAmber.copy(alpha = 0.16f),
                                    selectedLabelColor = CelluloidAmber,
                                ),
                            )
                            FilterChip(
                                selected = state.onlyRewatches,
                                onClick = { viewModel.toggleRewatches() },
                                label = { Text("Rewatches", fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = CelluloidAmber.copy(alpha = 0.16f),
                                    selectedLabelColor = CelluloidAmber,
                                ),
                            )
                        }
                        Row {
                            IconButton(onClick = { viewModel.setLayout(ViewLayout.GRID) }) {
                                Icon(
                                    Icons.Default.GridView,
                                    contentDescription = "Poster Grid",
                                    tint = if (state.viewLayout == ViewLayout.GRID) CelluloidAmber else MutedText,
                                )
                            }
                            IconButton(onClick = { viewModel.setLayout(ViewLayout.JOURNAL) }) {
                                Icon(
                                    Icons.Default.ViewList,
                                    contentDescription = "Journal View",
                                    tint = if (state.viewLayout == ViewLayout.JOURNAL) CelluloidAmber else MutedText,
                                )
                            }
                        }
                    }
                }
            }

            if (state.visibleLogs.isEmpty()) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 48.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(
                                text = state.selectedYear?.let { "No films logged in $it" } ?: "Your archive is empty",
                                style = MaterialTheme.typography.headlineMedium,
                                color = WarmIvory,
                            )
                            Spacer(Modifier.height(6.dp))
                            Text(
                                text = "Tap + to log a film and start tracking your year.",
                                color = SecondaryText,
                                fontSize = 13.sp,
                            )
                        }
                    }
                }
            } else if (state.viewLayout == ViewLayout.GRID) {
                items(state.visibleLogs, key = { it.id }) { log ->
                    PosterGridCard(log = log, onClick = { selectedLog = log })
                }
            } else {
                items(state.visibleLogs, key = { it.id }, span = { GridItemSpan(maxLineSpan) }) { log ->
                    JournalRowCard(log = log, onClick = { selectedLog = log })
                }
            }
        }
    }

    if (showLogSheet) {
        LogFilmSheet(
            existingLog = editingLog,
            viewModel = viewModel,
            onDismiss = {
                showLogSheet = false
                editingLog = null
            },
        )
    }

    selectedLog?.let { log ->
        FilmDetailSheet(
            log = log,
            onDismiss = { selectedLog = null },
            onEdit = {
                selectedLog = null
                editingLog = log
                showLogSheet = true
            },
            onDelete = {
                viewModel.deleteMovie(log.id) { selectedLog = null }
            },
        )
    }

    if (showSettings) {
        SettingsSheet(
            initialServerUrl = state.serverUrl,
            initialGoal = state.settings.annualGoal,
            initialTmdbKey = state.settings.tmdbApiKey,
            hasServerTmdbKey = state.settings.hasServerTmdbKey,
            onDismiss = { showSettings = false },
            onSave = { url, goal, key ->
                viewModel.saveSettings(url, goal, key) { showSettings = false }
            },
        )
    }
}

@Composable
private fun YearTabChip(label: String, count: Int, selected: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(8.dp),
        color = if (selected) CardSurface else ElevatedSurface,
        border = BorderStroke(1.dp, if (selected) CelluloidAmber.copy(alpha = 0.5f) else HairlineBorder),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 13.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(7.dp),
        ) {
            Text(
                text = label,
                color = if (selected) WarmIvory else SecondaryText,
                fontSize = 13.sp,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                fontFamily = FontFamily.Monospace,
            )
            Text(
                text = count.toString(),
                color = if (selected) CelluloidAmber else MutedText,
                fontSize = 11.sp,
                fontFamily = FontFamily.Monospace,
            )
        }
    }
}

@Composable
private fun YearlySummaryCard(
    selectedYear: Int?,
    logs: List<MovieLog>,
    annualGoal: Int,
    monthlyCounts: List<Int>,
    selectedMonth: Int?,
    onToggleMonth: (Int) -> Unit,
) {
    val rated = logs.filter { it.rating > 0.0 }
    val avgRating = if (rated.isNotEmpty()) rated.map { it.rating }.average() else 0.0
    val totalMinutes = logs.sumOf { it.runtimeMinutes }
    val favorites = logs.count { it.liked }
    val rewatches = logs.count { it.rewatch }
    val maxMonth = (monthlyCounts.maxOrNull() ?: 1).coerceAtLeast(1)

    Surface(
        color = ElevatedSurface,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, HairlineBorder),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = selectedYear?.toString() ?: "All Time",
                    style = MaterialTheme.typography.displaySmall,
                    color = WarmIvory,
                )
                Text(
                    text = "${logs.size} ${if (logs.size == 1) "film" else "films"}",
                    color = CelluloidAmber,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 14.sp,
                    modifier = Modifier.padding(bottom = 6.dp),
                )
            }

            if (selectedYear != null && annualGoal > 0) {
                val progress = (logs.size.toFloat() / annualGoal.toFloat()).coerceIn(0f, 1f)
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text("Annual goal", color = SecondaryText, fontSize = 12.sp)
                        Text(
                            "${logs.size} / $annualGoal",
                            color = SecondaryText,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 12.sp,
                        )
                    }
                    LinearProgressIndicator(
                        progress = { progress },
                        modifier = Modifier.fillMaxWidth().height(5.dp).clip(CircleShape),
                        color = CelluloidAmber,
                        trackColor = Color.White.copy(alpha = 0.08f),
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                MetricStat("AVG", Formatters.formatRating(avgRating))
                MetricStat("TIME", Formatters.formatRuntime(totalMinutes))
                MetricStat("FAVS", favorites.toString())
                MetricStat("REWATCH", rewatches.toString())
            }

            HorizontalDivider(color = HairlineBorder)

            Row(
                modifier = Modifier.fillMaxWidth().height(64.dp),
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                verticalAlignment = Alignment.Bottom,
            ) {
                monthlyCounts.forEachIndexed { idx, count ->
                    val fraction = if (count == 0) 0.08f else (count.toFloat() / maxMonth.toFloat()).coerceAtLeast(0.18f)
                    val isSelected = selectedMonth == idx
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .clickable { onToggleMonth(idx) },
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Bottom,
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .weight(1f)
                                .clip(RoundedCornerShape(4.dp))
                                .background(Color.White.copy(alpha = 0.03f)),
                            contentAlignment = Alignment.BottomCenter,
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .fillMaxHeight(fraction)
                                    .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                                    .background(
                                        when {
                                            isSelected -> CelluloidAmber
                                            count > 0 -> CelluloidAmber.copy(alpha = 0.45f)
                                            else -> Color.White.copy(alpha = 0.08f)
                                        }
                                    )
                            )
                        }
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = Formatters.MONTHS_SHORT[idx],
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace,
                            color = if (isSelected) CelluloidAmber else MutedText,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MetricStat(label: String, value: String) {
    Column {
        Text(value, color = WarmIvory, fontFamily = FontFamily.Monospace, fontSize = 15.sp, fontWeight = FontWeight.Medium)
        Text(label, color = MutedText, fontSize = 10.sp, letterSpacing = 0.8.sp)
    }
}

@Composable
private fun PosterGridCard(log: MovieLog, onClick: () -> Unit) {
    Column(modifier = Modifier.clickable(onClick = onClick)) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(2f / 3f)
                .clip(RoundedCornerShape(10.dp))
                .background(CardSurface)
                .border(1.dp, HairlineBorder, RoundedCornerShape(10.dp)),
        ) {
            if (log.posterUrl.isNotBlank()) {
                AsyncImage(
                    model = log.posterUrl,
                    contentDescription = log.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                Column(
                    modifier = Modifier.fillMaxSize().padding(10.dp),
                    verticalArrangement = Arrangement.Center,
                ) {
                    if (log.releaseYear > 0) {
                        Text(
                            log.releaseYear.toString(),
                            color = CelluloidAmber,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 10.sp,
                        )
                    }
                    Text(
                        log.title,
                        fontFamily = FontFamily.Serif,
                        color = WarmIvory,
                        fontSize = 17.sp,
                        lineHeight = 19.sp,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(Color.Transparent, Color(0xE80A0B0D))
                        )
                    )
                    .padding(horizontal = 8.dp, vertical = 6.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    StarRow(rating = log.rating, starSize = 11)
                    if (log.liked) {
                        Icon(
                            Icons.Default.Favorite,
                            contentDescription = "Favorite",
                            tint = CinemaCrimson,
                            modifier = Modifier.size(12.dp),
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(6.dp))
        Text(
            text = log.title,
            color = WarmIvory,
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            text = log.watchedDate,
            color = MutedText,
            fontFamily = FontFamily.Monospace,
            fontSize = 11.sp,
        )
    }
}

@Composable
private fun JournalRowCard(log: MovieLog, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        color = ElevatedSurface,
        shape = RoundedCornerShape(10.dp),
        border = BorderStroke(1.dp, HairlineBorder),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.Top,
        ) {
            Box(
                modifier = Modifier
                    .width(46.dp)
                    .height(68.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(CardSurface),
                contentAlignment = Alignment.Center,
            ) {
                if (log.posterUrl.isNotBlank()) {
                    AsyncImage(
                        model = log.posterUrl,
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                } else {
                    Icon(Icons.Default.Movie, contentDescription = null, tint = MutedText)
                }
            }
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        log.title,
                        color = WarmIvory,
                        fontWeight = FontWeight.Medium,
                        fontSize = 15.sp,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                    if (log.releaseYear > 0) {
                        Text(log.releaseYear.toString(), color = MutedText, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                    }
                }
                Text(
                    text = buildString {
                        append(log.watchedDate)
                        if (log.director.isNotBlank()) append(" · ${log.director}")
                    },
                    color = SecondaryText,
                    fontSize = 12.sp,
                )
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StarRow(rating = log.rating, starSize = 13)
                    if (log.liked) Icon(Icons.Default.Favorite, null, tint = CinemaCrimson, modifier = Modifier.size(13.dp))
                    if (log.rewatch) Icon(Icons.Default.Replay, null, tint = CelluloidAmber, modifier = Modifier.size(13.dp))
                }
                if (log.review.isNotBlank()) {
                    Text(log.review, color = SecondaryText, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

@Composable
private fun StarRow(rating: Double, starSize: Int) {
    if (rating <= 0.0) {
        Text("—", color = MutedText, fontSize = 11.sp)
        return
    }
    Row(horizontalArrangement = Arrangement.spacedBy(1.dp)) {
        for (i in 1..5) {
            val icon = when {
                rating >= i -> Icons.Default.Star
                rating >= i - 0.5 -> Icons.Default.StarHalf
                else -> Icons.Default.StarOutline
            }
            val tint = if (rating >= i - 0.5) CelluloidAmber else Color.White.copy(alpha = 0.2f)
            Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(starSize.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LogFilmSheet(
    existingLog: MovieLog?,
    viewModel: CelluloidViewModel,
    onDismiss: () -> Unit,
) {
    val state by viewModel.uiState.collectAsState()
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var searchQuery by remember { mutableStateOf("") }
    var title by remember { mutableStateOf(existingLog?.title ?: "") }
    var director by remember { mutableStateOf(existingLog?.director ?: "") }
    var releaseYear by remember { mutableStateOf(existingLog?.releaseYear?.takeIf { it > 0 }?.toString() ?: "") }
    var watchedDate by remember { mutableStateOf(existingLog?.watchedDate ?: LocalDate.now().toString()) }
    var runtimeText by remember { mutableStateOf(existingLog?.runtimeMinutes?.takeIf { it > 0 }?.toString() ?: "") }
    var posterUrl by remember { mutableStateOf(existingLog?.posterUrl ?: "") }
    var backdropUrl by remember { mutableStateOf(existingLog?.backdropUrl ?: "") }
    var tmdbId by remember { mutableStateOf(existingLog?.tmdbId ?: 0) }
    var genres by remember { mutableStateOf(existingLog?.genres ?: emptyList()) }
    var rating by remember { mutableDoubleStateOf(existingLog?.rating ?: 0.0) }
    var liked by remember { mutableStateOf(existingLog?.liked ?: false) }
    var rewatch by remember { mutableStateOf(existingLog?.rewatch ?: false) }
    var tagsText by remember { mutableStateOf(existingLog?.tags?.joinToString(", ") ?: "") }
    var review by remember { mutableStateOf(existingLog?.review ?: "") }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = ElevatedSurface,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = if (existingLog != null) "Edit Watch Entry" else "Log a Film",
                style = MaterialTheme.typography.headlineMedium,
                color = WarmIvory,
            )

            if (existingLog == null) {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = {
                        searchQuery = it
                        viewModel.searchCatalog(it)
                    },
                    label = { Text("Search movies (auto-fills poster & credits)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                if (state.catalogSearching) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = CelluloidAmber)
                        Text("Searching catalog...", color = SecondaryText, fontSize = 12.sp)
                    }
                }
                if (state.catalogResults.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        state.catalogResults.take(5).forEach { result ->
                            Surface(
                                onClick = {
                                    scope.launch {
                                        val enriched = viewModel.enrichSelection(result)
                                        title = enriched.title
                                        director = enriched.director
                                        releaseYear = enriched.releaseYear.takeIf { it > 0 }?.toString() ?: ""
                                        runtimeText = enriched.runtimeMinutes.takeIf { it > 0 }?.toString() ?: ""
                                        posterUrl = enriched.posterUrl
                                        backdropUrl = enriched.backdropUrl
                                        tmdbId = enriched.tmdbId
                                        genres = enriched.genres
                                        searchQuery = ""
                                        viewModel.searchCatalog("")
                                    }
                                },
                                color = CardSurface,
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier.padding(10.dp),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    if (result.posterUrl.isNotBlank()) {
                                        AsyncImage(
                                            model = result.posterUrl,
                                            contentDescription = null,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier.size(width = 32.dp, height = 48.dp).clip(RoundedCornerShape(4.dp)),
                                        )
                                    }
                                    Column {
                                        Text(result.title, color = WarmIvory, fontWeight = FontWeight.Medium, fontSize = 14.sp)
                                        Text(
                                            "${if (result.releaseYear > 0) result.releaseYear else "—"} ${if (result.director.isNotBlank()) "· ${result.director}" else ""}",
                                            color = SecondaryText,
                                            fontSize = 12.sp,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                label = { Text("Title *") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = watchedDate,
                    onValueChange = { watchedDate = it },
                    label = { Text("Watched Date (YYYY-MM-DD)") },
                    singleLine = true,
                    modifier = Modifier.weight(1.3f),
                )
                OutlinedTextField(
                    value = releaseYear,
                    onValueChange = { releaseYear = it },
                    label = { Text("Year") },
                    singleLine = true,
                    modifier = Modifier.weight(0.7f),
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = director,
                    onValueChange = { director = it },
                    label = { Text("Director") },
                    singleLine = true,
                    modifier = Modifier.weight(1.3f),
                )
                OutlinedTextField(
                    value = runtimeText,
                    onValueChange = { runtimeText = it },
                    label = { Text("Runtime (m)") },
                    singleLine = true,
                    modifier = Modifier.weight(0.7f),
                )
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Rating: ${if (rating > 0.0) Formatters.formatRating(rating) else "Unrated"}", color = SecondaryText, fontSize = 12.sp)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    val steps = listOf(0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0)
                    items(steps) { step ->
                        FilterChip(
                            selected = rating == step,
                            onClick = { rating = step },
                            label = {
                                Text(
                                    if (step == 0.0) "None" else Formatters.formatRating(step),
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 12.sp,
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = CelluloidAmber,
                                selectedLabelColor = ObsidianBg,
                            ),
                        )
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                FilterChip(
                    selected = liked,
                    onClick = { liked = !liked },
                    label = { Text("Favorite") },
                    leadingIcon = {
                        Icon(
                            if (liked) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                        )
                    },
                )
                FilterChip(
                    selected = rewatch,
                    onClick = { rewatch = !rewatch },
                    label = { Text("Rewatch") },
                    leadingIcon = {
                        Icon(Icons.Default.Replay, contentDescription = null, modifier = Modifier.size(16.dp))
                    },
                )
            }

            OutlinedTextField(
                value = review,
                onValueChange = { review = it },
                label = { Text("Review / Notes") },
                minLines = 3,
                maxLines = 6,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = tagsText,
                onValueChange = { tagsText = it },
                label = { Text("Tags (comma separated)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            Button(
                onClick = {
                    if (title.isBlank()) return@Button
                    val draft = MovieLogDraft(
                        title = title,
                        releaseYear = releaseYear.toIntOrNull() ?: 0,
                        watchedDate = watchedDate,
                        rating = rating,
                        review = review,
                        director = director,
                        posterUrl = posterUrl,
                        backdropUrl = backdropUrl,
                        runtimeMinutes = runtimeText.toIntOrNull() ?: 0,
                        genres = genres,
                        tags = tagsText.split(",").map { it.trim() }.filter { it.isNotEmpty() },
                        tmdbId = tmdbId,
                        rewatch = rewatch,
                        liked = liked,
                    )
                    viewModel.saveMovie(existingLog, draft) { onDismiss() }
                },
                colors = ButtonDefaults.buttonColors(containerColor = CelluloidAmber, contentColor = ObsidianBg),
                modifier = Modifier.fillMaxWidth().height(48.dp),
            ) {
                Text(
                    if (existingLog != null) "Save Changes" else "Save to Log",
                    fontWeight = FontWeight.SemiBold,
                )
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FilmDetailSheet(
    log: MovieLog,
    onDismiss: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
) {
    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = ElevatedSurface) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (log.backdropUrl.isNotBlank()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(150.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(CardSurface),
                ) {
                    AsyncImage(
                        model = log.backdropUrl,
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(
                                Brush.verticalGradient(
                                    colors = listOf(Color.Transparent, ElevatedSurface.copy(alpha = 0.88f))
                                )
                            )
                    )
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Box(
                    modifier = Modifier
                        .width(86.dp)
                        .aspectRatio(2f / 3f)
                        .clip(RoundedCornerShape(8.dp))
                        .background(CardSurface),
                    contentAlignment = Alignment.Center,
                ) {
                    if (log.posterUrl.isNotBlank()) {
                        AsyncImage(
                            model = log.posterUrl,
                            contentDescription = log.title,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                        )
                    } else {
                        Icon(Icons.Default.Movie, contentDescription = null, tint = MutedText)
                    }
                }
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(log.title, style = MaterialTheme.typography.headlineMedium, color = WarmIvory)
                    Text(
                        buildString {
                            if (log.releaseYear > 0) append("${log.releaseYear} · ")
                            if (log.director.isNotBlank()) append(log.director)
                        },
                        color = SecondaryText,
                        fontSize = 13.sp,
                    )
                    Text("Watched ${log.watchedDate}", color = MutedText, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StarRow(rating = log.rating, starSize = 16)
                        if (log.liked) Icon(Icons.Default.Favorite, null, tint = CinemaCrimson, modifier = Modifier.size(15.dp))
                        if (log.rewatch) Icon(Icons.Default.Replay, null, tint = CelluloidAmber, modifier = Modifier.size(15.dp))
                    }
                }
            }

            if (log.review.isNotBlank()) {
                HorizontalDivider(color = HairlineBorder)
                Text(log.review, color = WarmIvory, fontSize = 14.sp, lineHeight = 22.sp)
            }

            HorizontalDivider(color = HairlineBorder)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                OutlinedButton(onClick = onDelete) {
                    Icon(Icons.Default.Delete, contentDescription = null, tint = CinemaCrimson, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Delete", color = CinemaCrimson)
                }
                Button(
                    onClick = onEdit,
                    colors = ButtonDefaults.buttonColors(containerColor = CelluloidAmber, contentColor = ObsidianBg),
                ) {
                    Icon(Icons.Default.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Edit")
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SettingsSheet(
    initialServerUrl: String,
    initialGoal: Int,
    initialTmdbKey: String,
    hasServerTmdbKey: Boolean,
    onDismiss: () -> Unit,
    onSave: (String, Int, String) -> Unit,
) {
    var serverUrl by remember { mutableStateOf(initialServerUrl) }
    var goalText by remember { mutableStateOf(initialGoal.toString()) }
    var tmdbKey by remember { mutableStateOf(initialTmdbKey) }

    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = ElevatedSurface) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text("Server & Archive Settings", style = MaterialTheme.typography.headlineMedium, color = WarmIvory)
            OutlinedTextField(
                value = serverUrl,
                onValueChange = { serverUrl = it },
                label = { Text("Tailscale Server URL") },
                placeholder = { Text("http://100.x.y.z:8080") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = goalText,
                onValueChange = { goalText = it },
                label = { Text("Annual Movie Goal (0 to hide)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = tmdbKey,
                onValueChange = { tmdbKey = it },
                label = { Text("TMDB API Key or Read Access Token (optional)") },
                placeholder = {
                    Text(if (hasServerTmdbKey) "Active via server env var" else "Paste TMDB key")
                },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Text(
                "Saved on your Celluloid server so both Web and Android share the exact same watch archive and TMDB configuration.",
                color = SecondaryText,
                fontSize = 12.sp,
            )
            Button(
                onClick = { onSave(serverUrl, goalText.toIntOrNull() ?: 52, tmdbKey) },
                colors = ButtonDefaults.buttonColors(containerColor = CelluloidAmber, contentColor = ObsidianBg),
                modifier = Modifier.fillMaxWidth().height(48.dp),
            ) {
                Text("Save & Sync", fontWeight = FontWeight.SemiBold)
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}
