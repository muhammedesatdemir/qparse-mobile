# R8 rules applied to every app that includes this module (survives `expo prebuild`).

# ML Kit creates its component registrars by reflection from manifest metadata. The rule shipped with
# firebase-components keeps the classes but, under R8 full mode, not their constructors. Without them
# `TextRecognition.getClient()` throws a NullPointerException in release builds only.
-keep class * implements com.google.firebase.components.ComponentRegistrar {
  public <init>();
}
