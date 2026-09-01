# R8 rules for release builds.
#
# Retrofit and Moshi both ship consumer rules, but the ones below cover the parts
# that break silently rather than loudly: a stripped generic signature turns a
# Retrofit interface into a runtime crash on first call, and that is exactly the
# kind of failure a release build ships with because debug never minifies.

# Retrofit reads the generic return type of every method by reflection.
-keepattributes Signature, InnerClasses, EnclosingMethod
-keepattributes RuntimeVisibleAnnotations, RuntimeVisibleParameterAnnotations
-keepattributes AnnotationDefault

-keep,allowobfuscation,allowshrinking interface retrofit2.Call
-keep,allowobfuscation,allowshrinking class kotlin.coroutines.Continuation

# The API interface itself: its annotations are the wire contract.
-keep,allowobfuscation interface id.petcommerce.app.network.PetCommerceApi { *; }

# Moshi codegen emits a *JsonAdapter next to each model and finds it by name.
-keep class id.petcommerce.app.data.** { *; }
-keep class **JsonAdapter { <init>(...); }
-keepclassmembers class * {
    @com.squareup.moshi.FromJson <methods>;
    @com.squareup.moshi.ToJson <methods>;
}

# OkHttp's platform shims reference JVM-only classes that are absent on Android.
-dontwarn okhttp3.internal.platform.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
