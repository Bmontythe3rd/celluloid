package com.celluloid.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.VpnKey
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.focus.onFocusEvent
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.celluloid.app.ui.theme.CardSurface
import com.celluloid.app.ui.theme.CelluloidAmber
import com.celluloid.app.ui.theme.CinemaCrimson
import com.celluloid.app.ui.theme.ElevatedSurface
import com.celluloid.app.ui.theme.HairlineBorder
import com.celluloid.app.ui.theme.MutedText
import com.celluloid.app.ui.theme.ObsidianBg
import com.celluloid.app.ui.theme.SecondaryText
import com.celluloid.app.ui.theme.WarmIvory
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun Modifier.bringIntoViewWhenImeOpens(): Modifier {
    val bringIntoViewRequester = remember { BringIntoViewRequester() }
    val scope = rememberCoroutineScope()
    var isFocused by remember { mutableStateOf(false) }
    val imeBottom = WindowInsets.ime.getBottom(LocalDensity.current)

    LaunchedEffect(isFocused, imeBottom) {
        if (isFocused && imeBottom > 0) {
            delay(80)
            bringIntoViewRequester.bringIntoView()
        }
    }

    return this
        .bringIntoViewRequester(bringIntoViewRequester)
        .onFocusEvent { state ->
            isFocused = state.isFocused
            if (state.isFocused) {
                scope.launch {
                    delay(150)
                    bringIntoViewRequester.bringIntoView()
                }
            }
        }
}

@Composable
fun AuthFlowCard(
    state: CelluloidUiState,
    viewModel: CelluloidViewModel,
) {
    val uriHandler = LocalUriHandler.current
    val focusManager = LocalFocusManager.current
    val authStatus = state.authStatus
    val pending2fa = state.pending2fa

    var registerMode by remember { mutableStateOf(false) }
    var username by remember { mutableStateOf("") }
    var displayName by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var totpCode by remember { mutableStateOf("") }
    var localError by remember { mutableStateOf<String?>(null) }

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
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = state.serverUrl,
                    color = MutedText,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                    modifier = Modifier.weight(1f),
                )
                TextButton(onClick = { viewModel.disconnectServer() }) {
                    Text("Change Server", color = SecondaryText, fontSize = 12.sp)
                }
            }

            when {
                authStatus?.needsSetup == true -> {
                    fun submitSetup() {
                        if (password.length < 8) {
                            localError = "Password must be at least 8 characters."
                        } else if (password != confirmPassword) {
                            localError = "Passwords do not match."
                        } else if (!state.loading && username.isNotBlank() && password.isNotBlank()) {
                            focusManager.clearFocus()
                            viewModel.setupOwner(username, displayName.ifBlank { username }, password)
                        }
                    }

                    Text(
                        text = "Create Owner Account",
                        style = MaterialTheme.typography.headlineMedium,
                        color = WarmIvory,
                    )
                    Text(
                        text = if (authStatus.orphanLogCount > 0) {
                            "${authStatus.orphanLogCount} existing logged films will automatically transfer to this owner profile."
                        } else {
                            "Set up the administrator profile for this Celluloid server."
                        },
                        color = SecondaryText,
                        fontSize = 13.sp,
                    )
                    OutlinedTextField(
                        value = username,
                        onValueChange = { username = it; localError = null },
                        label = { Text("Username") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                        keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                        modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                    )
                    OutlinedTextField(
                        value = displayName,
                        onValueChange = { displayName = it },
                        label = { Text("Display Name") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                        keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                        modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                    )
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it; localError = null },
                        label = { Text("Password (min 8 chars)") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Password,
                            imeAction = ImeAction.Next,
                        ),
                        keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                        modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                    )
                    OutlinedTextField(
                        value = confirmPassword,
                        onValueChange = { confirmPassword = it; localError = null },
                        label = { Text("Confirm Password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Password,
                            imeAction = ImeAction.Done,
                        ),
                        keyboardActions = KeyboardActions(onDone = { submitSetup() }),
                        modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                    )
                    localError?.let { Text(it, color = CinemaCrimson, fontSize = 12.sp) }
                    Button(
                        onClick = { submitSetup() },
                        enabled = !state.loading && username.isNotBlank() && password.isNotBlank(),
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(containerColor = CelluloidAmber, contentColor = ObsidianBg),
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                    ) {
                        Text("Create Owner Account", fontWeight = FontWeight.SemiBold)
                    }
                }

                pending2fa != null -> {
                    Text(
                        text = "Two-Factor Verification",
                        style = MaterialTheme.typography.headlineMedium,
                        color = WarmIvory,
                    )
                    Text(
                        text = "Signing in as ${pending2fa.displayName} (@${pending2fa.username})",
                        color = SecondaryText,
                        fontSize = 13.sp,
                    )
                    if (pending2fa.totpEnabled) {
                        OutlinedTextField(
                            value = totpCode,
                            onValueChange = { totpCode = it },
                            label = { Text("6-digit Authenticator or Recovery Code") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                            keyboardActions = KeyboardActions(
                                onDone = {
                                    if (!state.loading && totpCode.isNotBlank()) {
                                        focusManager.clearFocus()
                                        viewModel.verifyLoginTotp(totpCode)
                                    }
                                }
                            ),
                            modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                        )
                        Button(
                            onClick = {
                                focusManager.clearFocus()
                                viewModel.verifyLoginTotp(totpCode)
                            },
                            enabled = !state.loading && totpCode.isNotBlank(),
                            shape = CircleShape,
                            colors = ButtonDefaults.buttonColors(containerColor = WarmIvory, contentColor = ObsidianBg),
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                        ) {
                            Text("Verify Code", fontWeight = FontWeight.SemiBold)
                        }
                    }
                    if (pending2fa.webauthnEnabled) {
                        OutlinedButton(
                            onClick = {
                                viewModel.startBrowserPasskeyLogin { url ->
                                    runCatching { uriHandler.openUri(url) }
                                }
                            },
                            shape = CircleShape,
                            modifier = Modifier.fillMaxWidth().height(46.dp),
                        ) {
                            Icon(Icons.Default.Key, contentDescription = null, tint = WarmIvory, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Verify with Passkey / FIDO2 Key (Browser)", color = WarmIvory)
                        }
                    }
                    TextButton(onClick = { viewModel.cancel2fa(); totpCode = "" }) {
                        Text("Back to Sign In", color = SecondaryText)
                    }
                }

                state.browserAuthPending -> {
                    Text(
                        text = "Approve in Browser",
                        style = MaterialTheme.typography.headlineMedium,
                        color = WarmIvory,
                    )
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = WarmIvory)
                        Text(
                            "Complete Passkey or FIDO2 security key sign-in in your browser, then tap \"Approve Android Sign-In\".",
                            color = SecondaryText,
                            fontSize = 13.sp,
                        )
                    }
                    OutlinedButton(
                        onClick = { viewModel.cancelBrowserPasskeyLogin() },
                        shape = CircleShape,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Cancel", color = WarmIvory)
                    }
                }

                registerMode && authStatus?.allowSelfRegistration == true -> {
                    fun submitRegister() {
                        if (password.length < 8) {
                            localError = "Password must be at least 8 characters."
                        } else if (password != confirmPassword) {
                            localError = "Passwords do not match."
                        } else if (!state.loading && username.isNotBlank() && password.isNotBlank()) {
                            focusManager.clearFocus()
                            viewModel.registerAccount(username, displayName.ifBlank { username }, password)
                        }
                    }

                    Text(
                        text = "Create Profile",
                        style = MaterialTheme.typography.headlineMedium,
                        color = WarmIvory,
                    )
                    OutlinedTextField(
                        value = username,
                        onValueChange = { username = it; localError = null },
                        label = { Text("Username") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                        keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                        modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                    )
                    OutlinedTextField(
                        value = displayName,
                        onValueChange = { displayName = it },
                        label = { Text("Display Name") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                        keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                        modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                    )
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it; localError = null },
                        label = { Text("Password (min 8 chars)") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Password,
                            imeAction = ImeAction.Next,
                        ),
                        keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                        modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                    )
                    OutlinedTextField(
                        value = confirmPassword,
                        onValueChange = { confirmPassword = it; localError = null },
                        label = { Text("Confirm Password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Password,
                            imeAction = ImeAction.Done,
                        ),
                        keyboardActions = KeyboardActions(onDone = { submitRegister() }),
                        modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                    )
                    localError?.let { Text(it, color = CinemaCrimson, fontSize = 12.sp) }
                    Button(
                        onClick = { submitRegister() },
                        enabled = !state.loading && username.isNotBlank() && password.isNotBlank(),
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(containerColor = WarmIvory, contentColor = ObsidianBg),
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                    ) {
                        Text("Create Account", fontWeight = FontWeight.SemiBold)
                    }
                    TextButton(onClick = { registerMode = false }) {
                        Text("Already have an account? Sign In", color = SecondaryText)
                    }
                }

                else -> {
                    Text(
                        text = "Sign In",
                        style = MaterialTheme.typography.headlineMedium,
                        color = WarmIvory,
                    )
                    OutlinedTextField(
                        value = username,
                        onValueChange = { username = it },
                        label = { Text("Username") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                        keyboardActions = KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) }),
                        modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                    )
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text("Password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Password,
                            imeAction = ImeAction.Done,
                        ),
                        keyboardActions = KeyboardActions(
                            onDone = {
                                if (!state.loading && username.isNotBlank() && password.isNotBlank()) {
                                    focusManager.clearFocus()
                                    viewModel.loginWithPassword(username, password)
                                }
                            }
                        ),
                        modifier = Modifier.fillMaxWidth().bringIntoViewWhenImeOpens(),
                    )
                    Button(
                        onClick = {
                            focusManager.clearFocus()
                            viewModel.loginWithPassword(username, password)
                        },
                        enabled = !state.loading && username.isNotBlank() && password.isNotBlank(),
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(containerColor = WarmIvory, contentColor = ObsidianBg),
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                    ) {
                        if (state.loading) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = ObsidianBg)
                        } else {
                            Text("Sign In", fontWeight = FontWeight.SemiBold)
                        }
                    }

                    HorizontalDivider(color = HairlineBorder)

                    OutlinedButton(
                        onClick = {
                            viewModel.startBrowserPasskeyLogin { url ->
                                runCatching { uriHandler.openUri(url) }
                            }
                        },
                        enabled = !state.loading,
                        shape = CircleShape,
                        modifier = Modifier.fillMaxWidth().height(46.dp),
                    ) {
                        Icon(Icons.Default.Fingerprint, contentDescription = null, tint = WarmIvory, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Passkey / FIDO2 Key (Browser)", color = WarmIvory)
                    }
                    Text(
                        "Uses your phone's browser for native Passkey and USB/NFC FIDO2 security key sign-in (works over Tailscale HTTPS).",
                        color = MutedText,
                        fontSize = 11.5.sp,
                    )

                    if (authStatus?.allowSelfRegistration == true) {
                        TextButton(onClick = { registerMode = true }) {
                            Text("Create a New Profile", color = SecondaryText)
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AccountSheet(
    state: CelluloidUiState,
    viewModel: CelluloidViewModel,
    onDismiss: () -> Unit,
) {
    val user = state.currentUser ?: return
    val isAdmin = user.role == "admin"
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val uriHandler = LocalUriHandler.current
    val clipboard = LocalClipboardManager.current

    var activeTab by remember { mutableStateOf("profile") }

    // Profile fields
    var displayName by remember(user.displayName) { mutableStateOf(user.displayName) }
    var bio by remember(user.bio) { mutableStateOf(user.bio) }
    var goalText by remember(user.annualGoal) { mutableStateOf(user.annualGoal.toString()) }
    var currentPwd by remember { mutableStateOf("") }
    var newPwd by remember { mutableStateOf("") }

    // TOTP fields
    var totpVerifyCode by remember { mutableStateOf("") }
    var disableTotpPwd by remember { mutableStateOf("") }
    var disableTotpCode by remember { mutableStateOf("") }

    // Admin create user fields
    var newUsername by remember { mutableStateOf("") }
    var newUserDisplay by remember { mutableStateOf("") }
    var newUserPwd by remember { mutableStateOf("") }
    var newUserAdmin by remember { mutableStateOf(false) }

    LaunchedEffect(activeTab) {
        if (activeTab == "security") {
            viewModel.loadAccountSecurity()
        } else if (activeTab == "users" && isAdmin) {
            viewModel.loadAdminUsers()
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
                text = "Account & Security",
                style = MaterialTheme.typography.headlineMedium,
                color = WarmIvory,
            )
            Text(
                text = "${user.displayName} · @${user.username} · ${user.role.uppercase()}",
                color = SecondaryText,
                fontFamily = FontFamily.Monospace,
                fontSize = 12.sp,
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = activeTab == "profile",
                    onClick = { activeTab = "profile" },
                    shape = CircleShape,
                    label = { Text("Profile", fontSize = 12.sp) },
                    leadingIcon = { Icon(Icons.Default.Person, null, modifier = Modifier.size(15.dp)) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = WarmIvory,
                        selectedLabelColor = ObsidianBg,
                        selectedLeadingIconColor = ObsidianBg,
                    ),
                )
                FilterChip(
                    selected = activeTab == "security",
                    onClick = { activeTab = "security" },
                    shape = CircleShape,
                    label = { Text("2FA & Keys", fontSize = 12.sp) },
                    leadingIcon = { Icon(Icons.Default.Security, null, modifier = Modifier.size(15.dp)) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = WarmIvory,
                        selectedLabelColor = ObsidianBg,
                        selectedLeadingIconColor = ObsidianBg,
                    ),
                )
                if (isAdmin) {
                    FilterChip(
                        selected = activeTab == "users",
                        onClick = { activeTab = "users" },
                        shape = CircleShape,
                        label = { Text("Users", fontSize = 12.sp) },
                        leadingIcon = { Icon(Icons.Default.PersonAdd, null, modifier = Modifier.size(15.dp)) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = WarmIvory,
                            selectedLabelColor = ObsidianBg,
                            selectedLeadingIconColor = ObsidianBg,
                        ),
                    )
                }
            }

            HorizontalDivider(color = HairlineBorder)

            when (activeTab) {
                "profile" -> {
                    OutlinedTextField(
                        value = displayName,
                        onValueChange = { displayName = it },
                        label = { Text("Display Name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = bio,
                        onValueChange = { bio = it },
                        label = { Text("Profile Bio (optional)") },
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
                    Button(
                        onClick = {
                            viewModel.updateProfile(displayName, bio, goalText.toIntOrNull() ?: 52) {}
                        },
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(containerColor = WarmIvory, contentColor = ObsidianBg),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Save Profile", fontWeight = FontWeight.SemiBold)
                    }

                    HorizontalDivider(color = HairlineBorder)
                    Text("Change Password", color = WarmIvory, fontWeight = FontWeight.Medium, fontSize = 14.sp)
                    OutlinedTextField(
                        value = currentPwd,
                        onValueChange = { currentPwd = it },
                        label = { Text("Current Password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = newPwd,
                        onValueChange = { newPwd = it },
                        label = { Text("New Password (min 8 chars)") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedButton(
                        onClick = {
                            viewModel.changePassword(currentPwd, newPwd) {
                                currentPwd = ""
                                newPwd = ""
                            }
                        },
                        enabled = currentPwd.isNotEmpty() && newPwd.length >= 8,
                        shape = CircleShape,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Update Password", color = WarmIvory)
                    }

                    HorizontalDivider(color = HairlineBorder)
                    OutlinedButton(
                        onClick = {
                            viewModel.logout()
                            onDismiss()
                        },
                        shape = CircleShape,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Default.Logout, null, tint = CinemaCrimson, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Sign Out", color = CinemaCrimson)
                    }
                }

                "security" -> {
                    Text(
                        "Authenticator App (TOTP 2FA): ${if (user.totpEnabled) "ENABLED" else "OFF"}",
                        color = WarmIvory,
                        fontWeight = FontWeight.Medium,
                        fontSize = 14.sp,
                    )

                    if (!user.totpEnabled && state.totpSetup == null) {
                        Button(
                            onClick = { viewModel.startTotpSetup() },
                            shape = CircleShape,
                            colors = ButtonDefaults.buttonColors(containerColor = WarmIvory, contentColor = ObsidianBg),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("Set Up TOTP 2FA", fontWeight = FontWeight.SemiBold)
                        }
                    }

                    state.totpSetup?.let { setup ->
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
                                Text("Add to your Authenticator App:", color = SecondaryText, fontSize = 12.sp)
                                OutlinedButton(
                                    onClick = { runCatching { uriHandler.openUri(setup.otpauthUri) } },
                                    shape = CircleShape,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Icon(Icons.Default.OpenInNew, null, tint = WarmIvory, modifier = Modifier.size(15.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Open in Authenticator App", color = WarmIvory)
                                }
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Text(
                                        setup.manualSecret,
                                        color = WarmIvory,
                                        fontFamily = FontFamily.Monospace,
                                        fontSize = 12.sp,
                                        modifier = Modifier.weight(1f),
                                    )
                                    IconButton(onClick = { clipboard.setText(AnnotatedString(setup.manualSecret)) }) {
                                        Icon(Icons.Default.ContentCopy, "Copy secret", tint = SecondaryText)
                                    }
                                }
                                OutlinedTextField(
                                    value = totpVerifyCode,
                                    onValueChange = { totpVerifyCode = it },
                                    label = { Text("Enter 6-digit code to activate") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                Button(
                                    onClick = {
                                        viewModel.enableTotp(totpVerifyCode)
                                        totpVerifyCode = ""
                                    },
                                    enabled = totpVerifyCode.trim().length >= 6,
                                    shape = CircleShape,
                                    colors = ButtonDefaults.buttonColors(containerColor = WarmIvory, contentColor = ObsidianBg),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Text("Activate TOTP 2FA", fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }
                    }

                    if (state.recoveryCodes.isNotEmpty()) {
                        Surface(
                            color = CardSurface,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, WarmIvory.copy(alpha = 0.35f)),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Text("Save Your Single-Use Recovery Codes", color = WarmIvory, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                Text(
                                    state.recoveryCodes.joinToString("   "),
                                    color = WarmIvory,
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 12.5.sp,
                                )
                                OutlinedButton(
                                    onClick = { clipboard.setText(AnnotatedString(state.recoveryCodes.joinToString("\n"))) },
                                    shape = CircleShape,
                                ) {
                                    Icon(Icons.Default.ContentCopy, null, tint = WarmIvory, modifier = Modifier.size(14.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Copy All Codes", color = WarmIvory, fontSize = 12.sp)
                                }
                            }
                        }
                    }

                    if (user.totpEnabled) {
                        Text(
                            "Recovery codes remaining: ${user.recoveryCodesRemaining}",
                            color = SecondaryText,
                            fontSize = 12.sp,
                        )
                        OutlinedTextField(
                            value = disableTotpPwd,
                            onValueChange = { disableTotpPwd = it },
                            label = { Text("Password (to disable TOTP)") },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = disableTotpCode,
                            onValueChange = { disableTotpCode = it },
                            label = { Text("Or 6-digit TOTP code") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedButton(
                            onClick = {
                                viewModel.disableTotp(disableTotpPwd, disableTotpCode)
                                disableTotpPwd = ""
                                disableTotpCode = ""
                            },
                            enabled = disableTotpPwd.isNotEmpty() || disableTotpCode.isNotBlank(),
                            shape = CircleShape,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("Disable TOTP 2FA", color = CinemaCrimson)
                        }
                    }

                    HorizontalDivider(color = HairlineBorder)
                    Text(
                        "Passkeys & FIDO2 Security Keys (${state.passkeys.size})",
                        color = WarmIvory,
                        fontWeight = FontWeight.Medium,
                        fontSize = 14.sp,
                    )
                    Text(
                        "Enroll new Passkeys or USB/NFC FIDO2 hardware keys from your browser over Tailscale HTTPS, and manage or revoke them here.",
                        color = SecondaryText,
                        fontSize = 12.sp,
                    )
                    OutlinedButton(
                        onClick = { runCatching { uriHandler.openUri(state.serverUrl) } },
                        shape = CircleShape,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Default.VpnKey, null, tint = WarmIvory, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Enroll Passkey / FIDO2 Key in Browser", color = WarmIvory)
                    }

                    state.passkeys.forEach { pk ->
                        Surface(
                            color = CardSurface,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, HairlineBorder),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(pk.name, color = WarmIvory, fontSize = 13.5.sp, fontWeight = FontWeight.Medium)
                                    Text(
                                        "${if (pk.keyType == "security_key") "FIDO2 KEY" else "PASSKEY"} · Added ${pk.createdAt.take(10)}",
                                        color = SecondaryText,
                                        fontFamily = FontFamily.Monospace,
                                        fontSize = 11.sp,
                                    )
                                }
                                IconButton(onClick = { viewModel.deletePasskey(pk.id) }) {
                                    Icon(Icons.Default.Delete, "Remove key", tint = CinemaCrimson)
                                }
                            }
                        }
                    }
                }

                "users" -> if (isAdmin) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Self-Registration", color = WarmIvory, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                            Text("Allow new users to sign up themselves", color = SecondaryText, fontSize = 12.sp)
                        }
                        FilterChip(
                            selected = state.settings.allowSelfRegistration,
                            onClick = { viewModel.toggleSelfRegistration(!state.settings.allowSelfRegistration) },
                            shape = CircleShape,
                            label = { Text(if (state.settings.allowSelfRegistration) "Enabled" else "Disabled", fontSize = 12.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = WarmIvory,
                                selectedLabelColor = ObsidianBg,
                            ),
                        )
                    }

                    HorizontalDivider(color = HairlineBorder)
                    Text("Add New User", color = WarmIvory, fontWeight = FontWeight.Medium, fontSize = 14.sp)
                    OutlinedTextField(
                        value = newUsername,
                        onValueChange = { newUsername = it },
                        label = { Text("Username *") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = newUserDisplay,
                        onValueChange = { newUserDisplay = it },
                        label = { Text("Display Name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = newUserPwd,
                        onValueChange = { newUserPwd = it },
                        label = { Text("Initial Password (8+ chars) *") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = !newUserAdmin,
                            onClick = { newUserAdmin = false },
                            shape = CircleShape,
                            label = { Text("Member") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = WarmIvory,
                                selectedLabelColor = ObsidianBg,
                            ),
                        )
                        FilterChip(
                            selected = newUserAdmin,
                            onClick = { newUserAdmin = true },
                            shape = CircleShape,
                            label = { Text("Admin") },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = WarmIvory,
                                selectedLabelColor = ObsidianBg,
                            ),
                        )
                    }
                    Button(
                        onClick = {
                            viewModel.adminCreateUser(
                                username = newUsername,
                                displayName = newUserDisplay.ifBlank { newUsername },
                                password = newUserPwd,
                                role = if (newUserAdmin) "admin" else "member",
                            ) {
                                newUsername = ""
                                newUserDisplay = ""
                                newUserPwd = ""
                                newUserAdmin = false
                            }
                        },
                        enabled = newUsername.isNotBlank() && newUserPwd.length >= 8,
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(containerColor = WarmIvory, contentColor = ObsidianBg),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Add User", fontWeight = FontWeight.SemiBold)
                    }

                    HorizontalDivider(color = HairlineBorder)
                    Text("All Users (${state.adminUsers.size})", color = WarmIvory, fontWeight = FontWeight.Medium, fontSize = 14.sp)
                    state.adminUsers.forEach { u ->
                        Surface(
                            color = CardSurface,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, HairlineBorder),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Text(
                                    "${u.displayName} (@${u.username}) · ${u.role.uppercase()}${if (u.disabled) " · DISABLED" else ""}",
                                    color = WarmIvory,
                                    fontSize = 13.5.sp,
                                    fontWeight = FontWeight.Medium,
                                )
                                Text(
                                    "${u.logCount} films · ${if (u.totpEnabled) "TOTP ON" else "No TOTP"} · ${u.passkeyCount + u.securityKeyCount} keys",
                                    color = SecondaryText,
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 11.sp,
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    TextButton(
                                        onClick = { viewModel.adminToggleRole(u) },
                                        contentPadding = PaddingValues(horizontal = 8.dp),
                                    ) {
                                        Text(if (u.role == "admin") "Make Member" else "Make Admin", color = WarmIvory, fontSize = 12.sp)
                                    }
                                    if (u.id != user.id) {
                                        TextButton(
                                            onClick = { viewModel.adminToggleDisabled(u) },
                                            contentPadding = PaddingValues(horizontal = 8.dp),
                                        ) {
                                            Text(if (u.disabled) "Enable" else "Disable", color = SecondaryText, fontSize = 12.sp)
                                        }
                                        TextButton(
                                            onClick = { viewModel.adminDeleteUser(u) },
                                            contentPadding = PaddingValues(horizontal = 8.dp),
                                        ) {
                                            Text("Delete", color = CinemaCrimson, fontSize = 12.sp)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(24.dp))
        }
    }
}
