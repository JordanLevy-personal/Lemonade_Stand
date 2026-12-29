import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// The key that every update must share. It lives outside the repository.
val signing = Properties().apply {
    val file = File(System.getProperty("user.home"), ".marketweek/signing.properties")
    if (file.exists()) file.inputStream().use(::load)
}
val generated = rootDir.resolve("../output/android")

android {
    namespace = "xyz.jordanlevy.marketweek"
    compileSdk { version = release(37) { minorApiLevel = 2 } }
    defaultConfig {
        applicationId = "xyz.jordanlevy.marketweek"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1.0"
        // A test build can use a room service on this computer, after `adb reverse tcp:3111 tcp:3111`:
        // -ProomServer=ws://127.0.0.1:3111/ws/market. Android 17 keeps apps off local network addresses.
        val rooms = providers.gradleProperty("roomServer").getOrElse("wss://jordanlevy.xyz/ws/market")
        buildConfigField("String", "ROOM_SERVER", "\"$rooms\"")
    }
    signingConfigs {
        if (signing.containsKey("storeFile")) create("release") {
            storeFile = file(signing.getProperty("storeFile"))
            storePassword = signing.getProperty("password")
            keyAlias = signing.getProperty("alias")
            keyPassword = signing.getProperty("password")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("release")
        }
    }
    // Phones only need ARM. The debug build keeps every kind for emulators.
    buildTypes.getByName("release").ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { compose = true; buildConfig = true }
    // npm run prepare:android writes the engine, art and sound here.
    sourceSets.getByName("main") {
        assets.directories.add(generated.resolve("assets").path)
        res.directories.add(generated.resolve("res").path)
    }
    testOptions.unitTests.isReturnDefaultValues = true
}

// Tests run on this computer, so they need the desktop build of QuickJS.
configurations.matching { it.name.endsWith("UnitTestRuntimeClasspath") }.configureEach {
    exclude(group = "io.github.dokar3", module = "quickjs-kt-android")
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.12.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended:1.7.8")
    implementation("androidx.activity:activity-compose:1.13.1")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.1")
    implementation("androidx.core:core-ktx:1.20.0")
    implementation("androidx.media3:media3-exoplayer:1.11.2")
    implementation("com.squareup.okhttp3:okhttp:5.5.1")
    implementation("io.github.dokar3:quickjs-kt-android:1.1.4")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.13.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.11.0")
    testImplementation("io.github.dokar3:quickjs-kt-jvm:1.1.4")
}

tasks.withType<Test>().configureEach {
    maxParallelForks = 4
    systemProperty("engine", generated.resolve("assets/engine.js").path)
    systemProperty("rooms", rootDir.resolve("../ios/Tests/rooms.json").path)
    inputs.file(generated.resolve("assets/engine.js"))
    inputs.file(rootDir.resolve("../ios/Tests/rooms.json"))
}
