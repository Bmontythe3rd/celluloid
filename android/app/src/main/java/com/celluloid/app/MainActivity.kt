package com.celluloid.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import com.celluloid.app.ui.CelluloidApp
import com.celluloid.app.ui.CelluloidViewModel
import com.celluloid.app.ui.theme.CelluloidTheme

class MainActivity : ComponentActivity() {
    private val viewModel: CelluloidViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            CelluloidTheme {
                CelluloidApp(viewModel = viewModel)
            }
        }
    }
}
