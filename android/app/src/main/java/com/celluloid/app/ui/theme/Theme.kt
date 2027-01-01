package com.celluloid.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val ObsidianBg = Color(0xFF080809)
val ElevatedSurface = Color(0xFF0F0F12)
val CardSurface = Color(0xFF16161A)
val HairlineBorder = Color(0x14FFFFFF)
val WarmIvory = Color(0xFFF5F5F7)
val SecondaryText = Color(0xFF9C9CA6)
val MutedText = Color(0xFF5C5C66)
val CelluloidAmber = Color(0xFFFFFFFF) // Pure monochrome white primary accent
val CinemaCrimson = Color(0xFFE55353)

private val CelluloidDarkColors = darkColorScheme(
    primary = CelluloidAmber,
    onPrimary = ObsidianBg,
    secondary = WarmIvory,
    onSecondary = ObsidianBg,
    background = ObsidianBg,
    onBackground = WarmIvory,
    surface = ElevatedSurface,
    onSurface = WarmIvory,
    surfaceVariant = CardSurface,
    onSurfaceVariant = SecondaryText,
    outline = HairlineBorder,
    error = CinemaCrimson,
    onError = WarmIvory,
)

private val CelluloidTypography = Typography(
    displaySmall = TextStyle(
        fontFamily = FontFamily.Serif,
        fontWeight = FontWeight.Normal,
        fontSize = 42.sp,
        lineHeight = 44.sp,
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.Serif,
        fontWeight = FontWeight.Normal,
        fontSize = 26.sp,
        lineHeight = 30.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 15.sp,
        lineHeight = 20.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
)

@Composable
fun CelluloidTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = CelluloidDarkColors,
        typography = CelluloidTypography,
        content = content,
    )
}
