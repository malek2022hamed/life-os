# Rules for R8 (release builds shrink and rename the Java code; see build.gradle).
# Capacitor, its plugins and the Google sign-in plugin bring their own rules, and AppIconPlugin is
# kept by Capacitor's rule for every Plugin. Only what they miss belongs here.

# Crash reports keep line numbers (Play turns the names back with the mapping inside the bundle).
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# The sign-in plugin mentions Facebook, which this app leaves out (capacitor.config.ts).
-dontwarn com.facebook.**
