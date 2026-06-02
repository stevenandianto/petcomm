# PetCommerce Android (Kotlin + Compose)

Implements the mobile designs from slides 27–39. This is a scaffold: theme, data
models, Retrofit API client, the Welcome screen (slide 27), and a navigation graph
mapping every remaining screen.

## Open
Open `mobile-android/` in Android Studio (Giraffe+). Create a standard Compose
app module if generating fresh Gradle files, then drop these sources under
`app/src/main/java/id/petcommerce/app/`.

## Add to `build.gradle` (app)
```kotlin
dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.06.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.9.0")
    implementation("androidx.navigation:navigation-compose:2.7.7")
    implementation("com.squareup.retrofit2:retrofit:2.11.0")
    implementation("com.squareup.retrofit2:converter-moshi:2.11.0")
}
```

## Backend URL
`PetCommerceApi.BASE_URL` uses `10.0.2.2` to reach the host's localhost from the
emulator.

## To build out
`MainActivity.kt` lists every screen (slides 28–39) as a `composable` with a TODO.
Follow the `WelcomeScreen.kt` pattern, reusing `PcColors` and the theme.
