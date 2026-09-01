// Root build file. Plugin versions are declared here with `apply false` and applied
// per-module, so every module resolves the same toolchain version.
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.ksp) apply false
}
