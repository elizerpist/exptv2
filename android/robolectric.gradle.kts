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
