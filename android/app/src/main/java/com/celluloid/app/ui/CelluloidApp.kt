package com.celluloid.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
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
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.offset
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
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LocalMovies
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Place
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
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDefaults
import androidx.compose.material3.DatePickerDialog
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
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.celluloid.app.R
import com.celluloid.app.model.DuplicateScanResult
import com.celluloid.app.model.Formatters
import com.celluloid.app.model.MovieLog
import com.celluloid.app.model.MovieLogDraft
import com.celluloid.app.model.TheaterDetails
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
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CelluloidApp(viewModel: CelluloidViewModel) {
    val state by viewModel.uiState.collectAsState()
    var showLogSheet by remember { mutableStateOf(false) }
    var editingLog by remember { mutableStateOf<MovieLog?>(null) }
    var selectedLog by remember { mutableStateOf<MovieLog?>(null) }
    var inspectingStubLog by remember { mutableStateOf<MovieLog?>(null) }
    var showSettings by remember { mutableStateOf(false) }
    var showAccount by remember { mutableStateOf(false) }
    var connectInput by remember(state.serverUrl) { mutableStateOf(state.serverUrl) }

    // Atmospheric TMDB backdrop from active year (matching web)
    val heroBackdropUrl = remember(state.yearScopedLogs, state.logs) {
        state.yearScopedLogs.firstOrNull { it.liked && it.backdropUrl.isNotBlank() }?.backdropUrl
            ?: state.yearScopedLogs.firstOrNull { it.backdropUrl.isNotBlank() }?.backdropUrl
            ?: state.logs.firstOrNull { it.backdropUrl.isNotBlank() }?.backdropUrl
            ?: ""
    }

    Box(modifier = Modifier.fillMaxSize().background(ObsidianBg)) {
        if (heroBackdropUrl.isNotBlank()) {
            Box(modifier = Modifier.fillMaxWidth().height(340.dp)) {
                AsyncImage(
                    model = heroBackdropUrl,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize().alpha(0.24f),
                )
                Box(
                    modifier = Modifier.fillMaxSize().background(
                        Brush.verticalGradient(
                            colors = listOf(
                                ObsidianBg.copy(alpha = 0.35f),
                                ObsidianBg.copy(alpha = 0.72f),
                                ObsidianBg,
                            )
                        )
                    )
                )
            }
        }

        Scaffold(
            containerColor = Color.Transparent,
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = ObsidianBg.copy(alpha = 0.72f),
                        titleContentColor = WarmIvory,
                    ),
                    title = {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(RoundedCornerShape(9.dp))
                                    .background(ObsidianBg)
                                    .border(1.dp, HairlineBorder, RoundedCornerShape(9.dp)),
                                contentAlignment = Alignment.Center,
                            ) {
                                Image(
                                    painter = painterResource(id = R.drawable.ic_launcher_foreground),
                                    contentDescription = "Celluloid",
                                    modifier = Modifier.fillMaxSize(),
                                )
                            }
                            Column {
                                Text(
                                    text = "Celluloid",
                                    style = MaterialTheme.typography.headlineMedium,
                                    color = WarmIvory,
                                )
                                state.currentUser?.let { u ->
                                    Text(
                                        text = "${u.displayName} · @${u.username}",
                                        color = MutedText,
                                        fontFamily = FontFamily.Monospace,
                                        fontSize = 11.sp,
                                    )
                                }
                            }
                        }
                    },
                    actions = {
                        if (state.authenticated) {
                            IconButton(onClick = { viewModel.refreshArchive() }) {
                                Icon(Icons.Default.Refresh, contentDescription = "Refresh", tint = SecondaryText)
                            }
                            IconButton(onClick = { showAccount = true }) {
                                Icon(Icons.Default.AccountCircle, contentDescription = "Account & Security", tint = WarmIvory)
                            }
                        }
                        IconButton(onClick = { showSettings = true }) {
                            Icon(Icons.Default.Settings, contentDescription = "Settings", tint = SecondaryText)
                        }
                    },
                )
            },
            floatingActionButton = {
                if (state.authenticated) {
                    FloatingActionButton(
                        onClick = {
                            editingLog = null
                            showLogSheet = true
                        },
                        shape = CircleShape,
                        containerColor = CelluloidAmber,
                        contentColor = ObsidianBg,
                    ) {
                        Icon(Icons.Default.Add, contentDescription = "Log film")
                    }
                }
            },
        ) { innerPadding ->
            if (!state.serverReachable || !state.authenticated) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                        .consumeWindowInsets(innerPadding)
                        .imePadding()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 18.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    state.errorMessage?.let { err ->
                        Surface(
                            color = CinemaCrimson.copy(alpha = 0.14f),
                            shape = RoundedCornerShape(12.dp),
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

                    state.statusMessage?.let { msg ->
                        Surface(
                            color = ElevatedSurface,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, HairlineBorder),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(msg, color = WarmIvory, modifier = Modifier.weight(1f), fontSize = 13.sp)
                                IconButton(onClick = { viewModel.clearMessage() }) {
                                    Icon(Icons.Default.Close, contentDescription = "Dismiss", tint = SecondaryText)
                                }
                            }
                        }
                    }

                    if (!state.serverReachable) {
                        Surface(
                            color = ElevatedSurface,
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(1.dp, HairlineBorder),
                            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                        ) {
                            Column(
                                modifier = Modifier.padding(22.dp),
                                verticalArrangement = Arrangement.spacedBy(14.dp),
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
                                    keyboardOptions = KeyboardOptions(
                                        keyboardType = KeyboardType.Uri,
                                        imeAction = ImeAction.Done,
                                    ),
                                    keyboardActions = KeyboardActions(
                                        onDone = {
                                            if (!state.loading && connectInput.isNotBlank()) {
                                                viewModel.connectServer(connectInput)
                                            }
                                        }
                                    ),
                                    modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                                )
                                Button(
                                    onClick = { viewModel.connectServer(connectInput) },
                                    enabled = !state.loading,
                                    shape = CircleShape,
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = CelluloidAmber,
                                        contentColor = ObsidianBg,
                                    ),
                                    modifier = Modifier.fillMaxWidth().height(48.dp),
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
                    } else {
                        AuthFlowCard(state = state, viewModel = viewModel)
                    }

                    Spacer(Modifier.height(24.dp))
                }
            } else {
                // Larger poster-forward 2-column cinema grid on phones (adapts wider on tablets)
                LazyVerticalGrid(
                    columns = GridCells.Adaptive(minSize = 152.dp),
                    contentPadding = PaddingValues(
                        start = 18.dp,
                        end = 18.dp,
                        top = innerPadding.calculateTopPadding() + 6.dp,
                        bottom = innerPadding.calculateBottomPadding() + 92.dp,
                    ),
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                    verticalArrangement = Arrangement.spacedBy(20.dp),
                    modifier = Modifier
                        .fillMaxSize()
                        .consumeWindowInsets(innerPadding)
                        .imePadding(),
                ) {
                    state.errorMessage?.let { err ->
                        item(span = { GridItemSpan(maxLineSpan) }) {
                            Surface(
                                color = CinemaCrimson.copy(alpha = 0.14f),
                                shape = RoundedCornerShape(12.dp),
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

                    state.statusMessage?.let { msg ->
                        item(span = { GridItemSpan(maxLineSpan) }) {
                            Surface(
                                color = ElevatedSurface,
                                shape = RoundedCornerShape(12.dp),
                                border = BorderStroke(1.dp, HairlineBorder),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(msg, color = WarmIvory, modifier = Modifier.weight(1f), fontSize = 13.sp)
                                    IconButton(onClick = { viewModel.clearMessage() }) {
                                        Icon(Icons.Default.Close, contentDescription = "Dismiss", tint = SecondaryText)
                                    }
                                }
                            }
                        }
                    }

                // Editorial Underline Year Rail
                item(span = { GridItemSpan(maxLineSpan) }) {
                    Column {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            item {
                                UnderlineYearTab(
                                    label = "All Years",
                                    count = state.logs.size,
                                    selected = state.selectedYear == null,
                                    onClick = { viewModel.selectYear(null) },
                                )
                            }
                            items(state.yearCounts) { (year, count) ->
                                UnderlineYearTab(
                                    label = year.toString(),
                                    count = count,
                                    selected = state.selectedYear == year,
                                    onClick = { viewModel.selectYear(year) },
                                )
                            }
                        }
                        HorizontalDivider(color = HairlineBorder)
                    }
                }

                // Unboxed Editorial Yearly Summary
                item(span = { GridItemSpan(maxLineSpan) }) {
                    UnboxedYearlySummary(
                        selectedYear = state.selectedYear,
                        logs = state.yearScopedLogs,
                        annualGoal = state.settings.annualGoal,
                        monthlyCounts = state.monthlyCounts,
                        selectedMonth = state.selectedMonth,
                        onToggleMonth = { viewModel.toggleMonth(it) },
                    )
                }

                // Pill Search & Filter Controls
                item(span = { GridItemSpan(maxLineSpan) }) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(
                            value = state.searchQuery,
                            onValueChange = { viewModel.setSearchQuery(it) },
                            placeholder = { Text("Filter by title, director, theater, or review...", color = MutedText) },
                            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = MutedText) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = CircleShape,
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            LazyRow(
                                modifier = Modifier.weight(1f),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                item {
                                    FilterChip(
                                        selected = state.venueFilter == "theater",
                                        onClick = { viewModel.toggleVenueFilter("theater") },
                                        shape = CircleShape,
                                        label = { Text("Theater", fontSize = 12.sp) },
                                        colors = FilterChipDefaults.filterChipColors(
                                            selectedContainerColor = CelluloidAmber,
                                            selectedLabelColor = ObsidianBg,
                                        ),
                                    )
                                }
                                item {
                                    FilterChip(
                                        selected = state.venueFilter == "home",
                                        onClick = { viewModel.toggleVenueFilter("home") },
                                        shape = CircleShape,
                                        label = { Text("Home", fontSize = 12.sp) },
                                        colors = FilterChipDefaults.filterChipColors(
                                            selectedContainerColor = CelluloidAmber,
                                            selectedLabelColor = ObsidianBg,
                                        ),
                                    )
                                }
                                item {
                                    FilterChip(
                                        selected = state.onlyFavorites,
                                        onClick = { viewModel.toggleFavorites() },
                                        shape = CircleShape,
                                        label = { Text("Favorites", fontSize = 12.sp) },
                                        colors = FilterChipDefaults.filterChipColors(
                                            selectedContainerColor = CelluloidAmber,
                                            selectedLabelColor = ObsidianBg,
                                        ),
                                    )
                                }
                                item {
                                    FilterChip(
                                        selected = state.onlyRewatches,
                                        onClick = { viewModel.toggleRewatches() },
                                        shape = CircleShape,
                                        label = { Text("Rewatches", fontSize = 12.sp) },
                                        colors = FilterChipDefaults.filterChipColors(
                                            selectedContainerColor = CelluloidAmber,
                                            selectedLabelColor = ObsidianBg,
                                        ),
                                    )
                                }
                            }
                            Row {
                                IconButton(onClick = { viewModel.setLayout(ViewLayout.GRID) }) {
                                    Icon(
                                        Icons.Default.GridView,
                                        contentDescription = "Poster Grid",
                                        tint = if (state.viewLayout == ViewLayout.GRID) WarmIvory else MutedText,
                                    )
                                }
                                IconButton(onClick = { viewModel.setLayout(ViewLayout.JOURNAL) }) {
                                    Icon(
                                        Icons.Default.ViewList,
                                        contentDescription = "Journal View",
                                        tint = if (state.viewLayout == ViewLayout.JOURNAL) WarmIvory else MutedText,
                                    )
                                }
                                IconButton(onClick = { viewModel.setLayout(ViewLayout.SCRAPBOOK) }) {
                                    Icon(
                                        Icons.Default.ConfirmationNumber,
                                        contentDescription = "Ticket Stub Scrapbook",
                                        tint = if (state.viewLayout == ViewLayout.SCRAPBOOK) WarmIvory else MutedText,
                                    )
                                }
                            }
                        }
                    }
                }

                if (state.viewLayout == ViewLayout.SCRAPBOOK) {
                    val stubLogs = state.visibleLogs.filter { it.ticketStubUrl.isNotBlank() }
                    val theaterCount = stubLogs.mapNotNull {
                        it.theaterName.trim().lowercase().takeIf { name -> name.isNotEmpty() }
                    }.toSet().size
                    val theaterWithoutStub = state.visibleLogs
                        .filter { it.ticketStubUrl.isBlank() && it.venue == "theater" }
                        .take(8)
                    val backfillLogs = if (theaterWithoutStub.isNotEmpty()) {
                        theaterWithoutStub
                    } else {
                        state.visibleLogs.filter { it.ticketStubUrl.isBlank() }.take(8)
                    }

                    item(span = { GridItemSpan(maxLineSpan) }) {
                        ScrapbookHeaderCard(
                            stubCount = stubLogs.size,
                            theaterCount = theaterCount,
                            selectedYear = state.selectedYear,
                            onScanNew = {
                                editingLog = null
                                showLogSheet = true
                            },
                        )
                    }

                    if (stubLogs.isEmpty()) {
                        item(span = { GridItemSpan(maxLineSpan) }) {
                            ScrapbookEmptyCard(
                                selectedYear = state.selectedYear,
                                onScanNew = {
                                    editingLog = null
                                    showLogSheet = true
                                },
                            )
                        }
                    } else {
                        val indexedStubs = stubLogs.withIndex().toList()
                        items(
                            indexedStubs,
                            key = { "stub_${it.value.id}" },
                            span = { GridItemSpan(maxLineSpan) },
                        ) { (idx, log) ->
                            ScrapbookTicketCard(
                                log = log,
                                serialNumber = stubLogs.size - idx,
                                viewModel = viewModel,
                                onInspectStub = { inspectingStubLog = log },
                                onOpenDetail = { selectedLog = log },
                            )
                        }
                    }

                    if (backfillLogs.isNotEmpty()) {
                        item(span = { GridItemSpan(maxLineSpan) }) {
                            ScrapbookBackfillCard(
                                logsWithoutStub = backfillLogs,
                                hasTheaterMatches = theaterWithoutStub.isNotEmpty(),
                                onAttachStub = { log ->
                                    editingLog = log
                                    showLogSheet = true
                                },
                            )
                        }
                    }
                } else if (state.visibleLogs.isEmpty()) {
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
        }
    }

    inspectingStubLog?.let { stubLog ->
        TicketStubFullscreenDialog(
            log = stubLog,
            viewModel = viewModel,
            onDismiss = { inspectingStubLog = null },
            onOpenDetail = { selectedLog = stubLog },
        )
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
            viewModel = viewModel,
            hasGoogleMapsConfigured = state.settings.hasGoogleMapsKey,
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
            isAdmin = state.currentUser?.role == "admin",
            authenticated = state.authenticated,
            logs = state.logs,
            viewModel = viewModel,
            hasServerTmdbKey = state.settings.hasServerTmdbKey,
            hasSavedGoogleMapsKey = state.settings.hasSavedGoogleMapsKey,
            hasServerGoogleMapsKey = state.settings.hasServerGoogleMapsKey,
            onDismiss = { showSettings = false },
            onSave = { url, goal, tmdbKey, googleMapsKey, clearGoogleMapsKey ->
                viewModel.saveSettings(
                    serverUrl = url,
                    annualGoal = goal,
                    tmdbApiKey = tmdbKey,
                    googleMapsApiKey = googleMapsKey,
                    clearGoogleMapsApiKey = clearGoogleMapsKey,
                ) { showSettings = false }
            },
        )
    }

    if (showAccount && state.authenticated) {
        AccountSheet(
            state = state,
            viewModel = viewModel,
            onDismiss = { showAccount = false },
        )
    }
}

@Composable
private fun UnderlineYearTab(label: String, count: Int, selected: Boolean, onClick: () -> Unit) {
    Column(
        modifier = Modifier
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(
            modifier = Modifier.padding(top = 8.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(
                text = label,
                color = if (selected) WarmIvory else MutedText,
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium,
                fontFamily = FontFamily.Monospace,
            )
            Text(
                text = count.toString(),
                color = if (selected) SecondaryText else MutedText,
                fontSize = 11.sp,
                fontFamily = FontFamily.Monospace,
            )
        }
        Box(
            modifier = Modifier
                .width(36.dp)
                .height(2.dp)
                .background(if (selected) WarmIvory else Color.Transparent),
        )
    }
}

@Composable
private fun UnboxedYearlySummary(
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
    val inTheaters = logs.count { it.venue == "theater" }
    val favorites = logs.count { it.liked }
    val rewatches = logs.count { it.rewatch }
    val maxMonth = (monthlyCounts.maxOrNull() ?: 1).coerceAtLeast(1)

    Column(
        modifier = Modifier.fillMaxWidth().padding(top = 6.dp, bottom = 4.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Row(
            verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                text = selectedYear?.toString() ?: "All Time",
                style = MaterialTheme.typography.displaySmall,
                fontSize = 54.sp,
                lineHeight = 52.sp,
                color = WarmIvory,
            )
            Text(
                text = "${logs.size} ${if (logs.size == 1) "film" else "films"}",
                color = SecondaryText,
                fontFamily = FontFamily.Monospace,
                fontSize = 14.sp,
                modifier = Modifier.padding(bottom = 8.dp),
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
                        "${logs.size} / $annualGoal · ${(progress * 100).toInt()}%",
                        color = SecondaryText,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 12.sp,
                    )
                }
                LinearProgressIndicator(
                    progress = { progress },
                    modifier = Modifier.fillMaxWidth().height(3.dp).clip(CircleShape),
                    color = WarmIvory,
                    trackColor = Color.White.copy(alpha = 0.14f),
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            MetricStat("AVG", Formatters.formatRating(avgRating))
            MetricStat("TIME", Formatters.formatRuntime(totalMinutes))
            MetricStat("THEATER", inTheaters.toString())
            MetricStat("FAVS", favorites.toString())
            MetricStat("REWATCH", rewatches.toString())
        }

        // Sleek 12-Month Cadence Bars with counts above active months
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text("MONTHLY CADENCE", color = MutedText, fontSize = 10.sp, letterSpacing = 1.sp)
                Text(
                    if (selectedMonth != null) "Tap bar to clear" else "Tap a month to filter",
                    color = MutedText,
                    fontSize = 11.sp,
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth().height(78.dp),
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                verticalAlignment = Alignment.Bottom,
            ) {
                monthlyCounts.forEachIndexed { idx, count ->
                    val fraction = if (count == 0) 0.08f else (count.toFloat() / maxMonth.toFloat()).coerceAtLeast(0.2f)
                    val isSelected = selectedMonth == idx
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .clickable { onToggleMonth(idx) },
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Bottom,
                    ) {
                        Text(
                            text = if (count > 0) count.toString() else "",
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace,
                            color = if (isSelected) WarmIvory else MutedText,
                        )
                        Spacer(Modifier.height(3.dp))
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .weight(1f),
                            contentAlignment = Alignment.BottomCenter,
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(0.82f)
                                    .fillMaxHeight(fraction)
                                    .clip(RoundedCornerShape(topStart = 3.dp, topEnd = 3.dp))
                                    .background(
                                        when {
                                            isSelected -> WarmIvory
                                            count > 0 -> Color.White.copy(alpha = 0.28f)
                                            else -> Color.White.copy(alpha = 0.08f)
                                        }
                                    )
                            )
                        }
                        Spacer(Modifier.height(5.dp))
                        Text(
                            text = Formatters.MONTHS_SHORT[idx],
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace,
                            color = if (isSelected) WarmIvory else MutedText,
                            fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal,
                        )
                    }
                }
            }
        }
        HorizontalDivider(color = HairlineBorder)
    }
}

@Composable
private fun MetricStat(label: String, value: String) {
    Column {
        Text(value, color = WarmIvory, fontFamily = FontFamily.Monospace, fontSize = 17.sp, fontWeight = FontWeight.Medium)
        Text(label, color = MutedText, fontSize = 10.sp, letterSpacing = 1.sp)
    }
}

@Composable
private fun PosterGridCard(log: MovieLog, onClick: () -> Unit) {
    Column(modifier = Modifier.clickable(onClick = onClick)) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(2f / 3f)
                .clip(RoundedCornerShape(12.dp))
                .background(CardSurface)
                .border(1.dp, Color.White.copy(alpha = 0.1f), RoundedCornerShape(12.dp)),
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
                    modifier = Modifier.fillMaxSize().padding(14.dp),
                    verticalArrangement = Arrangement.Center,
                ) {
                    if (log.releaseYear > 0) {
                        Text(
                            log.releaseYear.toString(),
                            color = SecondaryText,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 11.sp,
                        )
                    }
                    Text(
                        log.title,
                        fontFamily = FontFamily.Serif,
                        color = WarmIvory,
                        fontSize = 21.sp,
                        lineHeight = 23.sp,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (log.director.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            log.director,
                            color = MutedText,
                            fontSize = 11.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }

            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(Color.Transparent, Color(0xEC080809))
                        )
                    )
                    .padding(horizontal = 10.dp, vertical = 8.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    StarRow(rating = log.rating, starSize = 12)
                    Row(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (log.venue == "theater") {
                            Icon(
                                Icons.Default.LocalMovies,
                                contentDescription = "Movie Theater",
                                tint = WarmIvory,
                                modifier = Modifier.size(12.dp),
                            )
                        } else if (log.venue == "home") {
                            Icon(
                                Icons.Default.Home,
                                contentDescription = "At Home",
                                tint = SecondaryText,
                                modifier = Modifier.size(12.dp),
                            )
                        }
                        if (log.rewatch) {
                            Icon(
                                Icons.Default.Replay,
                                contentDescription = "Rewatch",
                                tint = SecondaryText,
                                modifier = Modifier.size(12.dp),
                            )
                        }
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
        }
        Spacer(Modifier.height(8.dp))
        Text(
            text = log.title,
            color = WarmIvory,
            fontSize = 14.sp,
            fontWeight = FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            text = buildString {
                if (log.releaseYear > 0) append("${log.releaseYear} · ")
                append(log.watchedDate)
            },
            color = MutedText,
            fontFamily = FontFamily.Monospace,
            fontSize = 11.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun JournalRowCard(log: MovieLog, onClick: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(vertical = 8.dp),
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalAlignment = Alignment.Top,
        ) {
            Box(
                modifier = Modifier
                    .width(52.dp)
                    .height(78.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(CardSurface)
                    .border(1.dp, HairlineBorder, RoundedCornerShape(8.dp)),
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
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                    Text(
                        log.title,
                        color = WarmIvory,
                        fontWeight = FontWeight.Medium,
                        fontSize = 15.5.sp,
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
                        if (log.venue == "theater" && log.theaterName.isNotBlank()) append(" · ${log.theaterName}")
                    },
                    color = SecondaryText,
                    fontSize = 12.sp,
                )
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StarRow(rating = log.rating, starSize = 13)
                    if (log.venue == "theater") Icon(Icons.Default.LocalMovies, null, tint = WarmIvory, modifier = Modifier.size(13.dp))
                    if (log.venue == "home") Icon(Icons.Default.Home, null, tint = SecondaryText, modifier = Modifier.size(13.dp))
                    if (log.liked) Icon(Icons.Default.Favorite, null, tint = CinemaCrimson, modifier = Modifier.size(13.dp))
                    if (log.rewatch) Icon(Icons.Default.Replay, null, tint = SecondaryText, modifier = Modifier.size(13.dp))
                }
                if (log.review.isNotBlank()) {
                    Text(log.review, color = SecondaryText, fontSize = 13.sp, lineHeight = 19.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        HorizontalDivider(color = HairlineBorder)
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
            val tint = if (rating >= i - 0.5) WarmIvory else Color.White.copy(alpha = 0.2f)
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
    val uriHandler = LocalUriHandler.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var step by remember { mutableStateOf(if (existingLog != null) "details" else "search") }
    var showMetadata by remember { mutableStateOf(existingLog != null) }
    var searchQuery by remember { mutableStateOf("") }
    var title by remember { mutableStateOf(existingLog?.title ?: "") }
    var director by remember { mutableStateOf(existingLog?.director ?: "") }
    var releaseYear by remember { mutableStateOf(existingLog?.releaseYear?.takeIf { it > 0 }?.toString() ?: "") }
    var watchedDate by remember { mutableStateOf(existingLog?.watchedDate ?: LocalDate.now().toString()) }
    var runtimeText by remember { mutableStateOf(existingLog?.runtimeMinutes?.takeIf { it > 0 }?.toString() ?: "") }
    var posterUrl by remember { mutableStateOf(existingLog?.posterUrl ?: "") }
    var backdropUrl by remember { mutableStateOf(existingLog?.backdropUrl ?: "") }
    var tmdbId by remember { mutableIntStateOf(existingLog?.tmdbId ?: 0) }
    var genres by remember { mutableStateOf(existingLog?.genres ?: emptyList()) }
    var rating by remember { mutableDoubleStateOf(existingLog?.rating ?: 0.0) }
    var venue by remember { mutableStateOf(existingLog?.venue ?: "") }
    var theaterName by remember { mutableStateOf(existingLog?.theaterName ?: "") }
    var theaterPlaceId by remember { mutableStateOf(existingLog?.theaterPlaceId ?: "") }
    var ticketStubUrl by remember { mutableStateOf(existingLog?.ticketStubUrl ?: "") }
    var selectedTheaterDetails by remember { mutableStateOf<TheaterDetails?>(null) }
    var loadingTheaterDetail by remember { mutableStateOf(false) }
    var theaterDetailError by remember { mutableStateOf<String?>(null) }
    var liked by remember { mutableStateOf(existingLog?.liked ?: false) }
    var rewatch by remember { mutableStateOf(existingLog?.rewatch ?: false) }
    var tagsText by remember { mutableStateOf(existingLog?.tags?.joinToString(", ") ?: "") }
    var review by remember { mutableStateOf(existingLog?.review ?: "") }

    DisposableEffect(Unit) {
        onDispose { viewModel.clearTheaterSearch() }
    }

    LaunchedEffect(venue, theaterPlaceId, state.settings.hasGoogleMapsKey) {
        if (
            venue == "theater" &&
            theaterPlaceId.isNotBlank() &&
            state.settings.hasGoogleMapsKey &&
            selectedTheaterDetails?.placeId != theaterPlaceId
        ) {
            loadingTheaterDetail = true
            theaterDetailError = null
            viewModel.fetchTheaterDetails(theaterPlaceId, finishSession = false)
                .onSuccess { details -> selectedTheaterDetails = details }
                .onFailure { err ->
                    theaterDetailError = err.message ?: "Could not load live theater details."
                }
            loadingTheaterDetail = false
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = ElevatedSurface,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                text = when {
                    existingLog != null -> "Edit Watch Entry"
                    step == "search" -> "Log a Film"
                    else -> "Record Viewing"
                },
                style = MaterialTheme.typography.headlineMedium,
                color = WarmIvory,
            )

            if (step == "search") {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = {
                        searchQuery = it
                        viewModel.searchCatalog(it)
                    },
                    placeholder = { Text("Search TMDB — e.g. Dune, Past Lives, Heat...") },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = MutedText) },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                if (state.catalogSearching) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = WarmIvory)
                        Text("Searching catalog...", color = SecondaryText, fontSize = 12.sp)
                    }
                }

                // Visual 3-Column Poster Grid Picker (matching web redesign)
                if (state.catalogResults.isNotEmpty()) {
                    val rows = state.catalogResults.take(9).chunked(3)
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        rows.forEach { rowItems ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                rowItems.forEach { result ->
                                    Column(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clickable {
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
                                                    showMetadata = false
                                                    step = "details"
                                                }
                                            },
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .aspectRatio(2f / 3f)
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(CardSurface)
                                                .border(1.dp, HairlineBorder, RoundedCornerShape(8.dp)),
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            if (result.posterUrl.isNotBlank()) {
                                                AsyncImage(
                                                    model = result.posterUrl,
                                                    contentDescription = result.title,
                                                    contentScale = ContentScale.Crop,
                                                    modifier = Modifier.fillMaxSize(),
                                                )
                                            } else {
                                                Icon(Icons.Default.Movie, contentDescription = null, tint = MutedText)
                                            }
                                        }
                                        Spacer(Modifier.height(5.dp))
                                        Text(
                                            result.title,
                                            color = WarmIvory,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Medium,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                            lineHeight = 15.sp,
                                        )
                                        Text(
                                            if (result.releaseYear > 0) result.releaseYear.toString() else "—",
                                            color = MutedText,
                                            fontFamily = FontFamily.Monospace,
                                            fontSize = 11.sp,
                                        )
                                    }
                                }
                                repeat(3 - rowItems.size) {
                                    Spacer(Modifier.weight(1f))
                                }
                            }
                        }
                    }
                }

                HorizontalDivider(color = HairlineBorder)
                OutlinedButton(
                    onClick = {
                        if (searchQuery.isNotBlank() && title.isBlank()) title = searchQuery.trim()
                        showMetadata = true
                        step = "details"
                    },
                    shape = CircleShape,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Enter Film Manually", color = WarmIvory)
                }
                Spacer(Modifier.height(24.dp))
                return@Column
            }

            // Atmospheric Selected Film Strip
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(CardSurface)
                    .border(1.dp, HairlineBorder, RoundedCornerShape(12.dp)),
            ) {
                if (backdropUrl.isNotBlank()) {
                    AsyncImage(
                        model = backdropUrl,
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.matchParentSize().alpha(0.22f),
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth().padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        modifier = Modifier
                            .width(44.dp)
                            .height(66.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .background(ElevatedSurface),
                        contentAlignment = Alignment.Center,
                    ) {
                        if (posterUrl.isNotBlank()) {
                            AsyncImage(
                                model = posterUrl,
                                contentDescription = null,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize(),
                            )
                        } else {
                            Icon(Icons.Default.Movie, contentDescription = null, tint = MutedText)
                        }
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            title.ifBlank { "Manual Entry" },
                            style = MaterialTheme.typography.headlineMedium,
                            fontSize = 22.sp,
                            color = WarmIvory,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            buildString {
                                append(if (releaseYear.isNotBlank()) releaseYear else "Year optional")
                                if (director.isNotBlank()) append(" · $director")
                                if (runtimeText.isNotBlank()) append(" · ${runtimeText}m")
                            },
                            color = SecondaryText,
                            fontSize = 12.sp,
                        )
                    }
                    if (existingLog == null) {
                        TextButton(onClick = { step = "search" }) {
                            Text("Change", color = WarmIvory)
                        }
                    }
                }
            }

            var showDatePicker by remember { mutableStateOf(false) }
            val parsedWatchedDate = remember(watchedDate) {
                runCatching { LocalDate.parse(Formatters.normalizeDate(watchedDate)) }
                    .getOrElse { LocalDate.now() }
            }
            val formattedWatchedDate = remember(parsedWatchedDate) {
                parsedWatchedDate.format(DateTimeFormatter.ofPattern("MMMM d, yyyy", Locale.US))
            }

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Watched Date (sorts into year archive)", color = SecondaryText, fontSize = 12.sp)
                Surface(
                    color = CardSurface,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, HairlineBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { showDatePicker = true },
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                Icons.Default.CalendarToday,
                                contentDescription = "Pick watched date",
                                tint = SecondaryText,
                                modifier = Modifier.size(16.dp),
                            )
                            Text(
                                formattedWatchedDate,
                                color = WarmIvory,
                                fontSize = 15.sp,
                                fontWeight = FontWeight.Medium,
                            )
                        }
                        Text(
                            parsedWatchedDate.toString(),
                            color = MutedText,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 12.sp,
                        )
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    val todayStr = LocalDate.now().toString()
                    val yesterdayStr = LocalDate.now().minusDays(1).toString()
                    FilterChip(
                        selected = watchedDate == todayStr,
                        onClick = { watchedDate = todayStr },
                        shape = CircleShape,
                        label = { Text("Today", fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = WarmIvory,
                            selectedLabelColor = ObsidianBg,
                        ),
                    )
                    FilterChip(
                        selected = watchedDate == yesterdayStr,
                        onClick = { watchedDate = yesterdayStr },
                        shape = CircleShape,
                        label = { Text("Yesterday", fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = WarmIvory,
                            selectedLabelColor = ObsidianBg,
                        ),
                    )
                    FilterChip(
                        selected = false,
                        onClick = { showDatePicker = true },
                        shape = CircleShape,
                        label = { Text("Open Calendar", fontSize = 12.sp) },
                    )
                }
            }

            if (showDatePicker) {
                val initialMillis = remember(parsedWatchedDate) {
                    parsedWatchedDate.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
                }
                val datePickerState = rememberDatePickerState(
                    initialSelectedDateMillis = initialMillis,
                    initialDisplayedMonthMillis = initialMillis,
                )
                DatePickerDialog(
                    onDismissRequest = { showDatePicker = false },
                    colors = DatePickerDefaults.colors(containerColor = ElevatedSurface),
                    confirmButton = {
                        TextButton(
                            onClick = {
                                datePickerState.selectedDateMillis?.let { millis ->
                                    watchedDate = Instant.ofEpochMilli(millis)
                                        .atZone(ZoneOffset.UTC)
                                        .toLocalDate()
                                        .toString()
                                }
                                showDatePicker = false
                            },
                        ) {
                            Text("Select", color = WarmIvory, fontWeight = FontWeight.SemiBold)
                        }
                    },
                    dismissButton = {
                        TextButton(onClick = { showDatePicker = false }) {
                            Text("Cancel", color = SecondaryText)
                        }
                    },
                ) {
                    DatePicker(
                        state = datePickerState,
                        colors = DatePickerDefaults.colors(
                            containerColor = ElevatedSurface,
                            titleContentColor = SecondaryText,
                            headlineContentColor = WarmIvory,
                            weekdayContentColor = MutedText,
                            subheadContentColor = SecondaryText,
                            navigationContentColor = WarmIvory,
                            yearContentColor = SecondaryText,
                            currentYearContentColor = WarmIvory,
                            selectedYearContentColor = ObsidianBg,
                            selectedYearContainerColor = WarmIvory,
                            dayContentColor = WarmIvory,
                            selectedDayContentColor = ObsidianBg,
                            selectedDayContainerColor = WarmIvory,
                            todayContentColor = WarmIvory,
                            todayDateBorderColor = WarmIvory,
                        ),
                    )
                }
            }

            // Half-Star Rating Selector
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    "Rating: ${if (rating > 0.0) Formatters.formatRating(rating) else "Unrated"}",
                    color = SecondaryText,
                    fontSize = 12.sp,
                )
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    val steps = listOf(0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0)
                    items(steps) { stepVal ->
                        FilterChip(
                            selected = rating == stepVal,
                            onClick = { rating = stepVal },
                            shape = CircleShape,
                            label = {
                                Text(
                                    if (stepVal == 0.0) "None" else Formatters.formatRating(stepVal),
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 12.sp,
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = WarmIvory,
                                selectedLabelColor = ObsidianBg,
                            ),
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Where did you watch it?", color = SecondaryText, fontSize = 12.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    FilterChip(
                        selected = venue == "home",
                        onClick = {
                            venue = if (venue == "home") "" else "home"
                            theaterName = ""
                            theaterPlaceId = ""
                            selectedTheaterDetails = null
                            theaterDetailError = null
                            viewModel.clearTheaterSearch()
                        },
                        shape = CircleShape,
                        label = { Text("At Home") },
                        leadingIcon = {
                            Icon(Icons.Default.Home, contentDescription = null, modifier = Modifier.size(16.dp))
                        },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = WarmIvory,
                            selectedLabelColor = ObsidianBg,
                            selectedLeadingIconColor = ObsidianBg,
                        ),
                    )
                    FilterChip(
                        selected = venue == "theater",
                        onClick = {
                            if (venue == "theater") {
                                venue = ""
                                theaterName = ""
                                theaterPlaceId = ""
                                selectedTheaterDetails = null
                                theaterDetailError = null
                                viewModel.clearTheaterSearch()
                            } else {
                                venue = "theater"
                            }
                        },
                        shape = CircleShape,
                        label = { Text("Movie Theater") },
                        leadingIcon = {
                            Icon(Icons.Default.LocalMovies, contentDescription = null, modifier = Modifier.size(16.dp))
                        },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = WarmIvory,
                            selectedLabelColor = ObsidianBg,
                            selectedLeadingIconColor = ObsidianBg,
                        ),
                    )
                }
            }

            if (venue == "theater") {
                Surface(
                    color = CardSurface,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, HairlineBorder),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            if (state.settings.hasGoogleMapsKey) "Movie Theater (Google Maps Lookup)" else "Movie Theater (optional)",
                            color = SecondaryText,
                            fontSize = 11.5.sp,
                        )
                        if (theaterPlaceId.isNotBlank()) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Icon(
                                    Icons.Default.Place,
                                    contentDescription = null,
                                    tint = WarmIvory,
                                    modifier = Modifier.padding(top = 2.dp).size(18.dp),
                                )
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text(
                                        selectedTheaterDetails?.name?.ifBlank { theaterName } ?: theaterName.ifBlank { "Selected Theater" },
                                        color = WarmIvory,
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Medium,
                                    )
                                    if (loadingTheaterDetail) {
                                        Text(
                                            "Loading live address from Google Maps...",
                                            color = SecondaryText,
                                            fontSize = 12.sp,
                                        )
                                    } else {
                                        selectedTheaterDetails?.formattedAddress?.takeIf { it.isNotBlank() }?.let { addr ->
                                            Text(addr, color = SecondaryText, fontSize = 12.sp)
                                        }
                                        selectedTheaterDetails?.mapsUrl?.takeIf { it.isNotBlank() }?.let { mapsUrl ->
                                            TextButton(
                                                onClick = { runCatching { uriHandler.openUri(mapsUrl) } },
                                                contentPadding = PaddingValues(0.dp),
                                            ) {
                                                Icon(Icons.Default.OpenInNew, contentDescription = null, modifier = Modifier.size(13.dp), tint = WarmIvory)
                                                Spacer(Modifier.width(4.dp))
                                                Text("View on Google Maps", color = WarmIvory, fontSize = 12.sp)
                                            }
                                        }
                                    }
                                }
                                IconButton(
                                    onClick = {
                                        theaterName = ""
                                        theaterPlaceId = ""
                                        selectedTheaterDetails = null
                                        theaterDetailError = null
                                        viewModel.clearTheaterSearch()
                                    }
                                ) {
                                    Icon(Icons.Default.Close, contentDescription = "Clear theater", tint = SecondaryText)
                                }
                            }
                        } else {
                            OutlinedTextField(
                                value = theaterName,
                                onValueChange = { next ->
                                    theaterName = next
                                    theaterPlaceId = ""
                                    selectedTheaterDetails = null
                                    theaterDetailError = null
                                    viewModel.searchTheaters(next)
                                },
                                placeholder = {
                                    Text(
                                        if (state.settings.hasGoogleMapsKey) {
                                            "Search Google Maps — e.g. AMC Lincoln Square..."
                                        } else {
                                            "Type theater name (or add Google Maps key in Settings)"
                                        },
                                        fontSize = 13.sp,
                                    )
                                },
                                leadingIcon = {
                                    Icon(Icons.Default.Place, contentDescription = null, tint = MutedText)
                                },
                                trailingIcon = if (state.theaterSearching) {
                                    {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(16.dp),
                                            strokeWidth = 2.dp,
                                            color = WarmIvory,
                                        )
                                    }
                                } else {
                                    null
                                },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                            )

                            if (state.theaterSuggestions.isNotEmpty()) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(ObsidianBg)
                                        .border(1.dp, HairlineBorder, RoundedCornerShape(8.dp)),
                                ) {
                                    state.theaterSuggestions.forEachIndexed { idx, suggestion ->
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable {
                                                    theaterName = suggestion.name
                                                    theaterPlaceId = suggestion.placeId
                                                    theaterDetailError = null
                                                    viewModel.clearTheaterSearch()
                                                    scope.launch {
                                                        loadingTheaterDetail = true
                                                        viewModel.fetchTheaterDetails(suggestion.placeId, finishSession = true)
                                                            .onSuccess { details ->
                                                                selectedTheaterDetails = details
                                                                if (details.name.isNotBlank()) {
                                                                    theaterName = details.name
                                                                }
                                                            }
                                                            .onFailure { err ->
                                                                theaterDetailError = err.message ?: "Could not load live theater details."
                                                            }
                                                        loadingTheaterDetail = false
                                                    }
                                                }
                                                .padding(horizontal = 12.dp, vertical = 10.dp),
                                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            Icon(
                                                Icons.Default.Place,
                                                contentDescription = null,
                                                tint = SecondaryText,
                                                modifier = Modifier.padding(top = 2.dp).size(15.dp),
                                            )
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    suggestion.name,
                                                    color = WarmIvory,
                                                    fontSize = 13.sp,
                                                    fontWeight = FontWeight.Medium,
                                                )
                                                if (suggestion.secondaryText.isNotBlank()) {
                                                    Text(
                                                        suggestion.secondaryText,
                                                        color = SecondaryText,
                                                        fontSize = 11.5.sp,
                                                    )
                                                }
                                            }
                                        }
                                        if (idx < state.theaterSuggestions.lastIndex) {
                                            HorizontalDivider(color = HairlineBorder)
                                        }
                                    }
                                }
                            }
                        }

                        val activeError = theaterDetailError ?: state.theaterError
                        if (!activeError.isNullOrBlank()) {
                            Text(activeError, color = CinemaCrimson, fontSize = 12.sp)
                        }
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                FilterChip(
                    selected = liked,
                    onClick = { liked = !liked },
                    shape = CircleShape,
                    label = { Text("Favorite") },
                    leadingIcon = {
                        Icon(
                            if (liked) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                            contentDescription = null,
                            tint = if (liked) CinemaCrimson else SecondaryText,
                            modifier = Modifier.size(16.dp),
                        )
                    },
                )
                FilterChip(
                    selected = rewatch,
                    onClick = { rewatch = !rewatch },
                    shape = CircleShape,
                    label = { Text("Rewatch") },
                    leadingIcon = {
                        Icon(Icons.Default.Replay, contentDescription = null, modifier = Modifier.size(16.dp))
                    },
                )
            }

            TicketStubCaptureSection(
                ticketStubUrl = ticketStubUrl,
                viewModel = viewModel,
                onTicketStubChanged = { nextUrl ->
                    ticketStubUrl = nextUrl
                    if (nextUrl.isNotBlank() && venue.isBlank()) {
                        venue = "theater"
                    }
                },
            )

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

            // Collapsible Film Metadata Drawer
            TextButton(onClick = { showMetadata = !showMetadata }) {
                Icon(
                    if (showMetadata) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                    contentDescription = null,
                    tint = SecondaryText,
                )
                Spacer(Modifier.width(4.dp))
                Text(
                    if (showMetadata) "Hide film metadata" else "Edit film metadata (title, director, year)",
                    color = SecondaryText,
                    fontSize = 12.sp,
                )
            }

            if (showMetadata) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Title *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = director,
                        onValueChange = { director = it },
                        label = { Text("Director") },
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
                OutlinedTextField(
                    value = runtimeText,
                    onValueChange = { runtimeText = it },
                    label = { Text("Runtime (minutes)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }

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
                        venue = venue,
                        theaterName = if (venue == "theater") theaterName else "",
                        theaterPlaceId = if (venue == "theater") theaterPlaceId else "",
                        ticketStubUrl = ticketStubUrl,
                        rewatch = rewatch,
                        liked = liked,
                    )
                    viewModel.saveMovie(existingLog, draft) { onDismiss() }
                },
                shape = CircleShape,
                colors = ButtonDefaults.buttonColors(containerColor = WarmIvory, contentColor = ObsidianBg),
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
    viewModel: CelluloidViewModel,
    hasGoogleMapsConfigured: Boolean,
    onDismiss: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val uriHandler = LocalUriHandler.current
    var theaterDetails by remember(log.id, log.theaterPlaceId) { mutableStateOf<TheaterDetails?>(null) }
    var loadingTheater by remember(log.id, log.theaterPlaceId) { mutableStateOf(false) }
    var theaterError by remember(log.id, log.theaterPlaceId) { mutableStateOf<String?>(null) }
    var showTicketLightbox by remember(log.id, log.ticketStubUrl) { mutableStateOf(false) }

    LaunchedEffect(log.id, log.venue, log.theaterPlaceId, hasGoogleMapsConfigured) {
        theaterDetails = null
        theaterError = null
        if (log.venue == "theater" && log.theaterPlaceId.isNotBlank() && hasGoogleMapsConfigured) {
            loadingTheater = true
            viewModel.fetchTheaterDetails(log.theaterPlaceId, finishSession = false)
                .onSuccess { details -> theaterDetails = details }
                .onFailure { err ->
                    theaterError = err.message ?: "Could not load live theater details from Google Maps."
                }
            loadingTheater = false
        } else {
            loadingTheater = false
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = ElevatedSurface,
        dragHandle = null,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState()),
        ) {
            // Full-bleed Edge-to-Edge TMDB Backdrop Hero
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(if (log.backdropUrl.isNotBlank()) 200.dp else 96.dp)
                    .background(CardSurface),
            ) {
                if (log.backdropUrl.isNotBlank()) {
                    AsyncImage(
                        model = log.backdropUrl,
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize().alpha(0.65f),
                    )
                }
                Box(
                    modifier = Modifier.fillMaxSize().background(
                        Brush.verticalGradient(
                            colors = listOf(
                                Color.Black.copy(alpha = 0.25f),
                                ElevatedSurface.copy(alpha = 0.55f),
                                ElevatedSurface,
                            )
                        )
                    )
                )
                Surface(
                    color = Color.Black.copy(alpha = 0.6f),
                    shape = CircleShape,
                    border = BorderStroke(1.dp, Color.White.copy(alpha = 0.14f)),
                    modifier = Modifier.align(Alignment.TopStart).padding(16.dp),
                ) {
                    Text(
                        "${log.watchedYear} ARCHIVE",
                        color = SecondaryText,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                }
                IconButton(
                    onClick = onDismiss,
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(10.dp)
                        .clip(CircleShape)
                        .background(Color.Black.copy(alpha = 0.55f)),
                ) {
                    Icon(Icons.Default.Close, contentDescription = "Close", tint = WarmIvory)
                }
            }

            // Floating Overlapping Poster + Title Header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .offset(y = (-42).dp)
                    .padding(horizontal = 20.dp),
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                verticalAlignment = Alignment.Bottom,
            ) {
                Box(
                    modifier = Modifier
                        .width(102.dp)
                        .aspectRatio(2f / 3f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(CardSurface)
                        .border(1.dp, Color.White.copy(alpha = 0.18f), RoundedCornerShape(10.dp)),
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
                    Text(
                        log.title,
                        style = MaterialTheme.typography.headlineMedium,
                        fontSize = 28.sp,
                        lineHeight = 30.sp,
                        color = WarmIvory,
                    )
                    Text(
                        buildString {
                            if (log.releaseYear > 0) append("${log.releaseYear}")
                            if (log.director.isNotBlank()) {
                                if (isNotEmpty()) append(" · ")
                                append(log.director)
                            }
                            if (log.runtimeMinutes > 0) {
                                if (isNotEmpty()) append(" · ")
                                append(Formatters.formatRuntime(log.runtimeMinutes))
                            }
                        },
                        color = SecondaryText,
                        fontSize = 13.sp,
                    )
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .offset(y = (-24).dp)
                    .padding(horizontal = 20.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                // Watch Stamp Strip
                HorizontalDivider(color = HairlineBorder)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        buildString {
                            append("Watched ${log.watchedDate}")
                            when (log.venue) {
                                "theater" -> append(" · Movie Theater")
                                "home" -> append(" · At Home")
                            }
                        },
                        color = SecondaryText,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 12.sp,
                        modifier = Modifier.weight(1f),
                    )
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StarRow(rating = log.rating, starSize = 16)
                        if (log.liked) Icon(Icons.Default.Favorite, null, tint = CinemaCrimson, modifier = Modifier.size(15.dp))
                        if (log.rewatch) Icon(Icons.Default.Replay, null, tint = SecondaryText, modifier = Modifier.size(15.dp))
                    }
                }
                HorizontalDivider(color = HairlineBorder)

                // Live Google Maps Theater Details (fetched on demand from Place ID)
                if (log.venue == "theater" && (log.theaterName.isNotBlank() || log.theaterPlaceId.isNotBlank())) {
                    Surface(
                        color = CardSurface,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, HairlineBorder),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.Top,
                            ) {
                                Icon(
                                    Icons.Default.Place,
                                    contentDescription = null,
                                    tint = SecondaryText,
                                    modifier = Modifier.padding(top = 2.dp).size(16.dp),
                                )
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text(
                                        theaterDetails?.name?.ifBlank { log.theaterName }
                                            ?: log.theaterName.ifBlank { "Movie Theater" },
                                        color = WarmIvory,
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Medium,
                                    )
                                    if (loadingTheater) {
                                        Text(
                                            "Loading live theater address from Google Maps...",
                                            color = SecondaryText,
                                            fontSize = 12.sp,
                                        )
                                    } else {
                                        theaterDetails?.formattedAddress?.takeIf { it.isNotBlank() }?.let { addr ->
                                            Text(addr, color = SecondaryText, fontSize = 12.sp)
                                        }
                                        theaterError?.let { err ->
                                            Text(err, color = CinemaCrimson, fontSize = 12.sp)
                                        }
                                    }
                                }
                            }
                            theaterDetails?.mapsUrl?.takeIf { it.isNotBlank() }?.let { mapsUrl ->
                                OutlinedButton(
                                    onClick = { runCatching { uriHandler.openUri(mapsUrl) } },
                                    shape = CircleShape,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Icon(Icons.Default.OpenInNew, contentDescription = null, tint = WarmIvory, modifier = Modifier.size(15.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("View on Google Maps", color = WarmIvory, fontSize = 13.sp)
                                }
                            }
                        }
                    }
                }

                // Attached Ticket Stub (Scrapbook Artifact)
                if (log.ticketStubUrl.isNotBlank()) {
                    Surface(
                        color = CardSurface,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, HairlineBorder),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { showTicketLightbox = true },
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Icon(
                                        Icons.Default.ConfirmationNumber,
                                        contentDescription = null,
                                        tint = SecondaryText,
                                        modifier = Modifier.size(13.dp),
                                    )
                                    Text(
                                        "TICKET STUB",
                                        color = SecondaryText,
                                        fontFamily = FontFamily.Monospace,
                                        fontSize = 10.5.sp,
                                        letterSpacing = 1.sp,
                                    )
                                }
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Icon(
                                        Icons.Default.Fullscreen,
                                        contentDescription = null,
                                        tint = SecondaryText,
                                        modifier = Modifier.size(13.dp),
                                    )
                                    Text(
                                        "Tap to inspect",
                                        color = SecondaryText,
                                        fontSize = 11.sp,
                                    )
                                }
                            }
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(210.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(Color(0xFF060607))
                                    .padding(8.dp),
                                contentAlignment = Alignment.Center,
                            ) {
                                TicketStubImage(
                                    ticketStubUrl = log.ticketStubUrl,
                                    viewModel = viewModel,
                                    contentDescription = "${log.title} ticket stub",
                                    modifier = Modifier.fillMaxSize(),
                                    contentScale = ContentScale.Fit,
                                )
                            }
                        }
                    }
                }

                if (log.review.isNotBlank()) {
                    Text(
                        log.review,
                        color = WarmIvory.copy(alpha = 0.92f),
                        fontSize = 15.sp,
                        lineHeight = 25.sp,
                    )
                } else {
                    Text(
                        "No review written for this viewing yet.",
                        color = MutedText,
                        fontSize = 13.sp,
                    )
                }

                if (log.tags.isNotEmpty()) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(log.tags) { tag ->
                            Surface(
                                color = CardSurface,
                                shape = CircleShape,
                                border = BorderStroke(1.dp, HairlineBorder),
                            ) {
                                Text(
                                    "#$tag",
                                    color = SecondaryText,
                                    fontSize = 12.sp,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                )
                            }
                        }
                    }
                }

                HorizontalDivider(color = HairlineBorder)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    OutlinedButton(onClick = onDelete, shape = CircleShape) {
                        Icon(Icons.Default.Delete, contentDescription = null, tint = CinemaCrimson, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Delete", color = CinemaCrimson)
                    }
                    Button(
                        onClick = onEdit,
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(containerColor = WarmIvory, contentColor = ObsidianBg),
                    ) {
                        Icon(Icons.Default.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Edit Entry", fontWeight = FontWeight.SemiBold)
                    }
                }
                Spacer(Modifier.height(12.dp))
            }
        }
    }

    if (showTicketLightbox && log.ticketStubUrl.isNotBlank()) {
        TicketStubFullscreenDialog(
            log = log,
            viewModel = viewModel,
            onDismiss = { showTicketLightbox = false },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SettingsSheet(
    initialServerUrl: String,
    initialGoal: Int,
    initialTmdbKey: String,
    isAdmin: Boolean,
    authenticated: Boolean,
    logs: List<MovieLog>,
    viewModel: CelluloidViewModel,
    hasServerTmdbKey: Boolean,
    hasSavedGoogleMapsKey: Boolean,
    hasServerGoogleMapsKey: Boolean,
    onDismiss: () -> Unit,
    onSave: (String, Int, String?, String?, Boolean) -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    var serverUrl by remember { mutableStateOf(initialServerUrl) }
    var goalText by remember { mutableStateOf(initialGoal.toString()) }
    var tmdbKey by remember { mutableStateOf(initialTmdbKey) }
    var googleMapsKey by remember { mutableStateOf("") }

    var enriching by remember { mutableStateOf(false) }
    var scanningDups by remember { mutableStateOf(false) }
    var removingDups by remember { mutableStateOf(false) }
    var dupResult by remember { mutableStateOf<DuplicateScanResult?>(null) }
    var maintenanceStatus by remember { mutableStateOf<String?>(null) }
    var maintenanceError by remember { mutableStateOf<String?>(null) }

    val missingMetadataCount = remember(logs) {
        logs.count { l ->
            l.posterUrl.isBlank() ||
                l.backdropUrl.isBlank() ||
                l.director.isBlank() ||
                l.runtimeMinutes <= 0 ||
                l.genres.isEmpty() ||
                l.tmdbId <= 0
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = ElevatedSurface,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .imePadding()
                .verticalScroll(rememberScrollState())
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
            if (isAdmin) {
                OutlinedTextField(
                    value = tmdbKey,
                    onValueChange = { tmdbKey = it },
                    label = { Text("TMDB API Key or Read Access Token (server-wide)") },
                    placeholder = {
                        Text(if (hasServerTmdbKey) "Active via server env var" else "Paste TMDB key")
                    },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = googleMapsKey,
                    onValueChange = { googleMapsKey = it },
                    label = { Text("Google Maps API Key — Theater Search (server-wide)") },
                    placeholder = {
                        Text(
                            when {
                                hasSavedGoogleMapsKey -> "Saved on server — paste to replace"
                                hasServerGoogleMapsKey -> "Active via server GOOGLE_MAPS_API_KEY env var"
                                else -> "Paste Google Maps Places API (New) key"
                            }
                        )
                    },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth(),
                )
                if (hasSavedGoogleMapsKey) {
                    TextButton(
                        onClick = {
                            onSave(serverUrl, goalText.toIntOrNull() ?: 52, tmdbKey, null, true)
                        },
                        contentPadding = PaddingValues(0.dp),
                    ) {
                        Text("Clear saved Google Maps API key", color = SecondaryText, fontSize = 12.sp)
                    }
                }
            }
            Text(
                if (isAdmin) {
                    "Saved on your Celluloid server so all users across Web and Android share the same TMDB metadata and server-side Google Maps theater lookup."
                } else {
                    "Your annual movie goal is saved to your personal profile. Server-wide TMDB & Google Maps keys are managed by an administrator."
                },
                color = SecondaryText,
                fontSize = 12.sp,
            )
            Button(
                onClick = {
                    onSave(
                        serverUrl,
                        goalText.toIntOrNull() ?: 52,
                        if (isAdmin) tmdbKey else null,
                        if (isAdmin) googleMapsKey.trim().takeIf { it.isNotEmpty() } else null,
                        false,
                    )
                },
                shape = CircleShape,
                colors = ButtonDefaults.buttonColors(containerColor = WarmIvory, contentColor = ObsidianBg),
                modifier = Modifier.fillMaxWidth().height(48.dp),
            ) {
                Text("Save & Sync", fontWeight = FontWeight.SemiBold)
            }

            if (authenticated) {
                HorizontalDivider(color = HairlineBorder)
                Text(
                    text = "ARCHIVE MAINTENANCE",
                    color = SecondaryText,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                    letterSpacing = 1.sp,
                )

                // 1. Scan & Update Posters & Metadata
                Surface(
                    color = CardSurface,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, HairlineBorder),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(
                            "Scan & Update Posters & Metadata",
                            color = WarmIvory,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            if (missingMetadataCount > 0) {
                                "$missingMetadataCount film${if (missingMetadataCount == 1) "" else "s"} missing posters or metadata (e.g. from CSV imports)."
                            } else {
                                "All ${logs.size} logged films have posters and metadata."
                            },
                            color = SecondaryText,
                            fontSize = 12.sp,
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Button(
                                onClick = {
                                    maintenanceError = null
                                    maintenanceStatus = null
                                    enriching = true
                                    scope.launch {
                                        viewModel.enrichArchiveMetadata(forceAll = false)
                                            .onSuccess { res ->
                                                val src = if (res.source == "tmdb") "TMDB" else "catalog"
                                                maintenanceStatus = if (res.scanned == 0) {
                                                    "All films already have posters and metadata."
                                                } else {
                                                    "Updated ${res.updated} of ${res.scanned} films via $src" +
                                                        if (res.failed > 0) " (${res.failed} unmatched)." else "."
                                                }
                                            }
                                            .onFailure { err ->
                                                maintenanceError = err.message ?: "Metadata scan failed."
                                            }
                                        enriching = false
                                    }
                                },
                                enabled = !enriching && logs.isNotEmpty() && missingMetadataCount > 0,
                                shape = CircleShape,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = WarmIvory,
                                    contentColor = ObsidianBg,
                                ),
                                modifier = Modifier.weight(1f),
                            ) {
                                if (enriching) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(15.dp),
                                        strokeWidth = 2.dp,
                                        color = ObsidianBg,
                                    )
                                } else {
                                    Text("Update Missing ($missingMetadataCount)", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                }
                            }
                            OutlinedButton(
                                onClick = {
                                    maintenanceError = null
                                    maintenanceStatus = null
                                    enriching = true
                                    scope.launch {
                                        viewModel.enrichArchiveMetadata(forceAll = true)
                                            .onSuccess { res ->
                                                val src = if (res.source == "tmdb") "TMDB" else "catalog"
                                                maintenanceStatus = "Refreshed ${res.updated} of ${res.scanned} films via $src."
                                            }
                                            .onFailure { err ->
                                                maintenanceError = err.message ?: "Metadata refresh failed."
                                            }
                                        enriching = false
                                    }
                                },
                                enabled = !enriching && logs.isNotEmpty(),
                                shape = CircleShape,
                            ) {
                                Icon(Icons.Default.Refresh, contentDescription = null, tint = WarmIvory, modifier = Modifier.size(14.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Refresh All", color = WarmIvory, fontSize = 12.sp)
                            }
                        }
                    }
                }

                // 2. Duplicate Cleaner (Preserves Rewatches)
                Surface(
                    color = CardSurface,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, HairlineBorder),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(
                            "Remove Duplicate Entries (Non-Rewatches)",
                            color = WarmIvory,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            "Scans for repeated films not marked as Rewatch. Keeps the richest entry and merges any missing review, rating, or ticket stub.",
                            color = SecondaryText,
                            fontSize = 12.sp,
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            OutlinedButton(
                                onClick = {
                                    maintenanceError = null
                                    maintenanceStatus = null
                                    scanningDups = true
                                    scope.launch {
                                        viewModel.scanArchiveDuplicates()
                                            .onSuccess { res ->
                                                dupResult = res
                                                if (res.duplicateCount == 0) {
                                                    maintenanceStatus = "No non-rewatch duplicates found."
                                                }
                                            }
                                            .onFailure { err ->
                                                maintenanceError = err.message ?: "Duplicate scan failed."
                                            }
                                        scanningDups = false
                                    }
                                },
                                enabled = !scanningDups && !removingDups && logs.size >= 2,
                                shape = CircleShape,
                                modifier = Modifier.weight(1f),
                            ) {
                                Text(
                                    if (scanningDups) "Scanning..." else "Scan Duplicates",
                                    color = WarmIvory,
                                    fontSize = 12.sp,
                                )
                            }

                            val dupCount = dupResult?.duplicateCount ?: 0
                            if (dupCount > 0) {
                                Button(
                                    onClick = {
                                        maintenanceError = null
                                        maintenanceStatus = null
                                        removingDups = true
                                        scope.launch {
                                            viewModel.removeArchiveDuplicates(mergeMetadata = true)
                                                .onSuccess { res ->
                                                    dupResult = DuplicateScanResult(0, 0, emptyList())
                                                    maintenanceStatus =
                                                        "Removed ${res.removed} duplicate${if (res.removed == 1) "" else "s"} across ${res.groupsCleaned} film${if (res.groupsCleaned == 1) "" else "s"} (rewatches kept)."
                                                }
                                                .onFailure { err ->
                                                    maintenanceError = err.message ?: "Failed to remove duplicates."
                                                }
                                            removingDups = false
                                        }
                                    },
                                    enabled = !removingDups,
                                    shape = CircleShape,
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = CinemaCrimson,
                                        contentColor = WarmIvory,
                                    ),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Icon(Icons.Default.Delete, contentDescription = null, modifier = Modifier.size(14.dp))
                                    Spacer(Modifier.width(5.dp))
                                    Text(
                                        if (removingDups) "Removing..." else "Remove ($dupCount)",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                            }
                        }

                        dupResult?.takeIf { it.duplicateCount > 0 }?.let { scan ->
                            HorizontalDivider(color = HairlineBorder)
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                scan.groups.take(8).forEach { group ->
                                    Surface(
                                        color = ObsidianBg,
                                        shape = RoundedCornerShape(8.dp),
                                        border = BorderStroke(1.dp, HairlineBorder),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Column(modifier = Modifier.padding(10.dp)) {
                                            Text(
                                                text = if (group.releaseYear > 0) "${group.title} (${group.releaseYear})" else group.title,
                                                color = WarmIvory,
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.Medium,
                                            )
                                            Text(
                                                text = "Keep ${group.keep.watchedDate} · Remove ${group.duplicates.size} duplicate${if (group.duplicates.size == 1) "" else "s"}",
                                                color = SecondaryText,
                                                fontFamily = FontFamily.Monospace,
                                                fontSize = 11.sp,
                                            )
                                        }
                                    }
                                }
                                if (scan.groups.size > 8) {
                                    Text(
                                        "+ ${scan.groups.size - 8} more duplicate groups",
                                        color = MutedText,
                                        fontSize = 11.sp,
                                    )
                                }
                            }
                        }
                    }
                }

                maintenanceStatus?.let { msg ->
                    Text(msg, color = WarmIvory, fontSize = 12.5.sp)
                }
                maintenanceError?.let { err ->
                    Text(err, color = CinemaCrimson, fontSize = 12.5.sp)
                }
            }

            Spacer(Modifier.height(24.dp))
        }
    }
}
