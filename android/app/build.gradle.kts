import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "com.fluvi.app"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlin {
        compilerOptions {
            jvmTarget.set(JvmTarget.JVM_17)
        }
    }

    defaultConfig {
        applicationId = "com.fluvi.app"
        minSdk = 24
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }
}

flutter {
    source = "../.."
}

dependencies {
    implementation(project(":fluvi-core"))
    implementation(project(":wa-lockscreen"))
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1")
    // Flutter's Android embedding pins the debug runtime to runner 1.2.0.
    // Keep the production RuntimeShader smoke on that compatible AndroidX
    // test family rather than relying on Gradle's inconsistent resolution.
    androidTestImplementation("androidx.test:runner:1.2.0")
    androidTestImplementation("androidx.test.ext:junit:1.1.1")
    androidTestImplementation("androidx.test:core:1.2.0")
}

// Resolve Robolectric 4.14.1's test SDK (34) and resource SDK (35) through
// Gradle's cached Maven Central resolver before starting the test JVM.
val robolectricSdkDir = layout.buildDirectory.dir("robolectric-sdks")
val robolectricSdks = listOf("14-robolectric-10818077-i7", "15-robolectric-12650502-i7").map { sdk ->
    // Resolve separately so version conflict resolution doesn't discard API 34.
    configurations.detachedConfiguration(
        dependencies.create("org.robolectric:android-all-instrumented:$sdk@jar")
    )
}
val prepareRobolectricSdks by tasks.registering(Sync::class) {
    from(robolectricSdks)
    into(robolectricSdkDir)
}

tasks.withType<Test>().configureEach {
    dependsOn(prepareRobolectricSdks)
    inputs.dir(robolectricSdkDir)
    systemProperty("robolectric.dependency.dir", robolectricSdkDir.get().asFile.absolutePath)
}

tasks.configureEach {
    if (name in setOf("packageProfile", "packageRelease", "bundleRelease")) {
        doFirst {
            check(System.getenv("FLUVI_R49_AUTOMATED_HARNESS") == "true") {
                "Use scripts/build-r50-android.sh for a Fluvi product APK."
            }
        }
    }
}
