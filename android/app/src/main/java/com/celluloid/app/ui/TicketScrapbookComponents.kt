package com.celluloid.app.ui

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DocumentScanner
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.FileProvider
import coil.compose.AsyncImage
import coil.request.ImageRequest
import com.celluloid.app.model.Formatters
import com.celluloid.app.model.MovieLog
import com.celluloid.app.ui.theme.CardSurface
import com.celluloid.app.ui.theme.CelluloidAmber
import com.celluloid.app.ui.theme.CinemaCrimson
import com.celluloid.app.ui.theme.ElevatedSurface
import com.celluloid.app.ui.theme.HairlineBorder
import com.celluloid.app.ui.theme.MutedText
import com.celluloid.app.ui.theme.ObsidianBg
import com.celluloid.app.ui.theme.SecondaryText
import com.celluloid.app.ui.theme.WarmIvory
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import kotlinx.coroutines.launch
import java.io.File
import java.util.UUID

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

@Composable
fun TicketStubImage(
    ticketStubUrl: String,
    viewModel: CelluloidViewModel,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    contentScale: ContentScale = ContentScale.Fit,
) {
    val context = LocalContext.current
    val fullUrl = remember(ticketStubUrl, viewModel.uiState.value.serverUrl) {
        viewModel.resolveTicketImageUrl(ticketStubUrl)
    }
    val token = viewModel.getAuthToken()
    val request = remember(fullUrl, token) {
        ImageRequest.Builder(context)
            .data(fullUrl)
            .apply {
                if (token.isNotBlank()) {
                    addHeader("Authorization", "Bearer $token")
                }
            }
            .crossfade(true)
            .build()
    }
    AsyncImage(
        model = request,
        contentDescription = contentDescription,
        contentScale = contentScale,
        modifier = modifier,
    )
}

@Composable
fun TicketStubCaptureSection(
    ticketStubUrl: String,
    viewModel: CelluloidViewModel,
    onTicketStubChanged: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var enhanceScan by remember { mutableStateOf(true) }
    var uploading by remember { mutableStateOf(false) }
    var uploadError by remember { mutableStateOf<String?>(null) }
    var pendingCameraUri by remember { mutableStateOf<Uri?>(null) }

    fun handlePickedUri(uri: Uri?, applyEnhance: Boolean = enhanceScan) {
        if (uri == null) return
        uploadError = null
        uploading = true
        scope.launch {
            viewModel.uploadTicketStubFromUri(uri, enhanceScan = applyEnhance)
                .onSuccess { uploadedUrl ->
                    onTicketStubChanged(uploadedUrl)
                }
                .onFailure { err ->
                    uploadError = err.message ?: "Failed to upload ticket stub photo."
                }
            uploading = false
        }
    }

    // 1. Live Document Scanner (Google ML Kit: auto edge detection, perspective straighten & crop)
    val scannerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartIntentSenderForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val scanResult = GmsDocumentScanningResult.fromActivityResultIntent(result.data)
            val scannedUri = scanResult?.pages?.firstOrNull()?.imageUri
            if (scannedUri != null) {
                // ML Kit already flattens, crops, and cleans the scanned stub
                handlePickedUri(scannedUri, applyEnhance = false)
            }
        }
    }

    fun launchDocumentScanner() {
        uploadError = null
        val activity = context.findActivity()
        if (activity == null) {
            uploadError = "Unable to launch scanner right now. Try Take Photo instead."
            return
        }
        val options = GmsDocumentScannerOptions.Builder()
            .setGalleryImportAllowed(true)
            .setPageLimit(1)
            .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
            .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
            .build()
        val scanner = GmsDocumentScanning.getClient(options)
        scanner.getStartScanIntent(activity)
            .addOnSuccessListener { intentSender ->
                scannerLauncher.launch(IntentSenderRequest.Builder(intentSender).build())
            }
            .addOnFailureListener { err ->
                uploadError = (err.message ?: "Document scanner unavailable on this device.") +
                    " You can use Take Photo or Gallery instead."
            }
    }

    // 2. Standard Camera Photo Capture
    val cameraLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture()
    ) { success ->
        val uri = pendingCameraUri
        pendingCameraUri = null
        if (success && uri != null) {
            handlePickedUri(uri, applyEnhance = enhanceScan)
        }
    }

    // 3. Gallery Image Picker
    val galleryLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri ->
        handlePickedUri(uri, applyEnhance = enhanceScan)
    }

    fun launchCameraCapture() {
        uploadError = null
        runCatching {
            val dir = File(context.cacheDir, "ticket_captures").apply { mkdirs() }
            val tempFile = File(dir, "stub_${UUID.randomUUID()}.jpg")
            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                tempFile,
            )
            pendingCameraUri = uri
            cameraLauncher.launch(uri)
        }.onFailure { err ->
            uploadError = err.message ?: "Could not open camera."
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "TICKET STUB (SCRAPBOOK)",
                color = SecondaryText,
                fontSize = 11.sp,
                fontFamily = FontFamily.Monospace,
                letterSpacing = 1.sp,
            )
            FilterChip(
                selected = enhanceScan,
                onClick = { enhanceScan = !enhanceScan },
                shape = CircleShape,
                leadingIcon = {
                    Icon(
                        Icons.Default.AutoAwesome,
                        contentDescription = null,
                        modifier = Modifier.size(13.dp),
                    )
                },
                label = {
                    Text(
                        if (enhanceScan) "Photo Enhance" else "Original",
                        fontSize = 11.sp,
                    )
                },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = WarmIvory.copy(alpha = 0.14f),
                    selectedLabelColor = WarmIvory,
                    selectedLeadingIconColor = WarmIvory,
                ),
            )
        }

        Surface(
            color = ObsidianBg,
            shape = RoundedCornerShape(12.dp),
            border = BorderStroke(1.dp, HairlineBorder),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier.padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (uploading) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.padding(vertical = 8.dp),
                    ) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp,
                            color = WarmIvory,
                        )
                        Text(
                            "Processing & saving ticket stub...",
                            color = WarmIvory,
                            fontSize = 13.sp,
                        )
                    }
                } else if (ticketStubUrl.isNotBlank()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(190.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(Color(0xFF050506))
                            .border(1.dp, HairlineBorder, RoundedCornerShape(8.dp))
                            .padding(8.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        TicketStubImage(
                            ticketStubUrl = ticketStubUrl,
                            viewModel = viewModel,
                            contentDescription = "Attached ticket stub",
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Fit,
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        OutlinedButton(
                            onClick = { launchDocumentScanner() },
                            shape = CircleShape,
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(Icons.Default.DocumentScanner, contentDescription = null, tint = WarmIvory, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(5.dp))
                            Text("Rescan", color = WarmIvory, fontSize = 11.5.sp)
                        }
                        OutlinedButton(
                            onClick = { launchCameraCapture() },
                            shape = CircleShape,
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(Icons.Default.CameraAlt, contentDescription = null, tint = WarmIvory, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(5.dp))
                            Text("Photo", color = WarmIvory, fontSize = 11.5.sp)
                        }
                        OutlinedButton(
                            onClick = { galleryLauncher.launch("image/*") },
                            shape = CircleShape,
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(Icons.Default.PhotoLibrary, contentDescription = null, tint = WarmIvory, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(5.dp))
                            Text("Gallery", color = WarmIvory, fontSize = 11.5.sp)
                        }
                        IconButton(onClick = { onTicketStubChanged("") }) {
                            Icon(Icons.Default.Delete, contentDescription = "Remove ticket stub", tint = CinemaCrimson)
                        }
                    }
                } else {
                    Button(
                        onClick = { launchDocumentScanner() },
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = WarmIvory,
                            contentColor = ObsidianBg,
                        ),
                        modifier = Modifier.fillMaxWidth().height(42.dp),
                    ) {
                        Icon(Icons.Default.DocumentScanner, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Scan Ticket Stub", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        OutlinedButton(
                            onClick = { launchCameraCapture() },
                            shape = CircleShape,
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(Icons.Default.CameraAlt, contentDescription = null, tint = WarmIvory, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Take Photo", color = WarmIvory, fontSize = 12.sp)
                        }
                        OutlinedButton(
                            onClick = { galleryLauncher.launch("image/*") },
                            shape = CircleShape,
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(Icons.Default.PhotoLibrary, contentDescription = null, tint = WarmIvory, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Gallery", color = WarmIvory, fontSize = 12.sp)
                        }
                    }
                    Text(
                        text = "Scan Ticket Stub auto-detects edges, flattens perspective, and cleans paper stubs — or take a regular photo / pick from gallery.",
                        color = MutedText,
                        fontSize = 12.sp,
                    )
                }

                uploadError?.let { err ->
                    Text(err, color = CinemaCrimson, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
fun ScrapbookHeaderCard(
    stubCount: Int,
    theaterCount: Int,
    selectedYear: Int?,
    onScanNew: () -> Unit,
) {
    Surface(
        color = ElevatedSurface,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, HairlineBorder),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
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
                        text = "${selectedYear?.toString() ?: "ALL-TIME"} · TICKET SCRAPBOOK",
                        color = SecondaryText,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 10.sp,
                        letterSpacing = 1.sp,
                    )
                }
                Text(
                    text = "$stubCount ${if (stubCount == 1) "Stub" else "Stubs"}" +
                        if (theaterCount > 0) " · $theaterCount ${if (theaterCount == 1) "Theater" else "Theaters"}" else "",
                    style = MaterialTheme.typography.titleMedium,
                    color = WarmIvory,
                )
            }
            Spacer(Modifier.width(10.dp))
            Button(
                onClick = onScanNew,
                shape = CircleShape,
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = WarmIvory,
                    contentColor = ObsidianBg,
                ),
            ) {
                Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(6.dp))
                Text("Scan Stub", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
fun ScrapbookTicketCard(
    log: MovieLog,
    serialNumber: Int,
    viewModel: CelluloidViewModel,
    onInspectStub: () -> Unit,
    onOpenDetail: () -> Unit,
) {
    Surface(
        color = CardSurface,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, HairlineBorder),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            // Archival darkroom stub stage
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(220.dp)
                    .background(Color(0xFF060607))
                    .clickable { onInspectStub() }
                    .padding(14.dp),
            ) {
                TicketStubImage(
                    ticketStubUrl = log.ticketStubUrl,
                    viewModel = viewModel,
                    contentDescription = "${log.title} ticket stub",
                    modifier = Modifier.fillMaxSize(),
                    contentScale = ContentScale.Fit,
                )
                Surface(
                    color = ObsidianBg.copy(alpha = 0.78f),
                    shape = CircleShape,
                    border = BorderStroke(1.dp, HairlineBorder),
                    modifier = Modifier.align(Alignment.TopStart),
                ) {
                    Text(
                        text = "NO. ${serialNumber.toString().padStart(3, '0')}",
                        color = SecondaryText,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 10.sp,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                    )
                }
                Surface(
                    color = ObsidianBg.copy(alpha = 0.78f),
                    shape = CircleShape,
                    border = BorderStroke(1.dp, HairlineBorder),
                    modifier = Modifier.align(Alignment.TopEnd),
                ) {
                    Icon(
                        Icons.Default.Fullscreen,
                        contentDescription = "Inspect ticket stub",
                        tint = WarmIvory,
                        modifier = Modifier.padding(6.dp).size(15.dp),
                    )
                }
            }

            // Perforated stub divider with side notches
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(16.dp)
                    .background(CardSurface),
                contentAlignment = Alignment.Center,
            ) {
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val y = size.height / 2f
                    drawLine(
                        color = Color(0x33FFFFFF),
                        start = Offset(14.dp.toPx(), y),
                        end = Offset(size.width - 14.dp.toPx(), y),
                        strokeWidth = 1.dp.toPx(),
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f), 0f),
                    )
                    drawCircle(
                        color = ObsidianBg,
                        radius = 8.dp.toPx(),
                        center = Offset(0f, y),
                    )
                    drawCircle(
                        color = ObsidianBg,
                        radius = 8.dp.toPx(),
                        center = Offset(size.width, y),
                    )
                }
            }

            // Film metadata footer
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onOpenDetail() }
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (log.posterUrl.isNotBlank()) {
                        AsyncImage(
                            model = log.posterUrl,
                            contentDescription = null,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .width(34.dp)
                                .aspectRatio(2f / 3f)
                                .clip(RoundedCornerShape(4.dp))
                                .border(1.dp, HairlineBorder, RoundedCornerShape(4.dp)),
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = log.title,
                            style = MaterialTheme.typography.titleMedium,
                            color = WarmIvory,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(
                                    Icons.Default.CalendarToday,
                                    contentDescription = null,
                                    tint = MutedText,
                                    modifier = Modifier.size(11.dp),
                                )
                                Text(
                                    text = log.watchedDate,
                                    color = SecondaryText,
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 11.sp,
                                )
                            }
                            if (log.theaterName.isNotBlank()) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                                ) {
                                    Icon(
                                        Icons.Default.Place,
                                        contentDescription = null,
                                        tint = MutedText,
                                        modifier = Modifier.size(11.dp),
                                    )
                                    Text(
                                        text = log.theaterName,
                                        color = SecondaryText,
                                        fontSize = 11.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        if (log.rating > 0.0) {
                            Icon(
                                Icons.Default.Star,
                                contentDescription = null,
                                tint = CelluloidAmber,
                                modifier = Modifier.size(13.dp),
                            )
                            Text(
                                text = Formatters.formatRating(log.rating),
                                color = WarmIvory,
                                fontFamily = FontFamily.Monospace,
                                fontSize = 11.5.sp,
                            )
                        }
                        if (log.liked) {
                            Icon(
                                Icons.Default.Favorite,
                                contentDescription = "Favorite",
                                tint = CinemaCrimson,
                                modifier = Modifier.size(13.dp),
                            )
                        }
                    }
                    Text(
                        text = "OPEN LOG →",
                        color = MutedText,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 10.sp,
                        letterSpacing = 0.8.sp,
                    )
                }
            }
        }
    }
}

@Composable
fun ScrapbookEmptyCard(
    selectedYear: Int?,
    onScanNew: () -> Unit,
) {
    Surface(
        color = ElevatedSurface,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, HairlineBorder),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(26.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(
                Icons.Default.ConfirmationNumber,
                contentDescription = null,
                tint = WarmIvory,
                modifier = Modifier.size(32.dp),
            )
            Text(
                text = if (selectedYear == null) {
                    "Your Ticket Stub Scrapbook is empty"
                } else {
                    "No ticket stubs scanned in $selectedYear"
                },
                style = MaterialTheme.typography.titleMedium,
                color = WarmIvory,
            )
            Text(
                text = "Snap a photo or choose an image of your movie ticket stub when logging a film to build your personal stub archive.",
                color = SecondaryText,
                fontSize = 13.sp,
            )
            Spacer(Modifier.height(4.dp))
            Button(
                onClick = onScanNew,
                shape = CircleShape,
                colors = ButtonDefaults.buttonColors(
                    containerColor = WarmIvory,
                    contentColor = ObsidianBg,
                ),
            ) {
                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text("Log Film & Scan Stub", fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
fun ScrapbookBackfillCard(
    logsWithoutStub: List<MovieLog>,
    hasTheaterMatches: Boolean,
    onAttachStub: (MovieLog) -> Unit,
) {
    if (logsWithoutStub.isEmpty()) return
    Surface(
        color = ElevatedSurface,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, HairlineBorder),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                text = if (hasTheaterMatches) {
                    "THEATER VISITS MISSING A STUB"
                } else {
                    "ATTACH A STUB TO A LOGGED FILM"
                },
                color = SecondaryText,
                fontFamily = FontFamily.Monospace,
                fontSize = 10.5.sp,
                letterSpacing = 0.8.sp,
            )
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(logsWithoutStub, key = { it.id }) { log ->
                    OutlinedButton(
                        onClick = { onAttachStub(log) },
                        shape = CircleShape,
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                    ) {
                        Icon(
                            Icons.Default.CameraAlt,
                            contentDescription = null,
                            tint = WarmIvory,
                            modifier = Modifier.size(13.dp),
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = log.title,
                            color = WarmIvory,
                            fontSize = 12.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun TicketStubFullscreenDialog(
    log: MovieLog,
    viewModel: CelluloidViewModel,
    onDismiss: () -> Unit,
    onOpenDetail: (() -> Unit)? = null,
) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xF2040405))
                .clickable { onDismiss() }
                .padding(20.dp),
        ) {
            IconButton(
                onClick = onDismiss,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .background(ElevatedSurface, CircleShape),
            ) {
                Icon(Icons.Default.Close, contentDescription = "Close", tint = WarmIvory)
            }

            Column(
                modifier = Modifier
                    .align(Alignment.Center)
                    .fillMaxWidth()
                    .clickable(enabled = false) {},
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(440.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0xFF080809))
                        .border(1.dp, HairlineBorder, RoundedCornerShape(12.dp))
                        .padding(10.dp),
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

                Surface(
                    color = ElevatedSurface,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, HairlineBorder),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = log.title,
                                style = MaterialTheme.typography.titleMedium,
                                color = WarmIvory,
                            )
                            Text(
                                text = buildString {
                                    append(log.watchedDate)
                                    if (log.theaterName.isNotBlank()) {
                                        append(" · ")
                                        append(log.theaterName)
                                    }
                                },
                                color = SecondaryText,
                                fontFamily = FontFamily.Monospace,
                                fontSize = 11.5.sp,
                            )
                        }
                        if (onOpenDetail != null) {
                            Spacer(Modifier.width(10.dp))
                            OutlinedButton(
                                onClick = {
                                    onDismiss()
                                    onOpenDetail()
                                },
                                shape = CircleShape,
                            ) {
                                Text("View Entry", color = WarmIvory, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}
