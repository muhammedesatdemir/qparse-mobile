package expo.modules.qsliceunityads

import com.unity3d.ads.IUnityAdsInitializationListener
import com.unity3d.ads.IUnityAdsLoadListener
import com.unity3d.ads.IUnityAdsShowListener
import com.unity3d.ads.UnityAds
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Thin bridge to the Unity Ads SDK. Each call settles exactly once: it resolves on success and rejects with a
 * coded error on any SDK failure, so the JS side can treat every failure as "no ad".
 */
class QsliceUnityAdsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("QsliceUnityAds")

    Function("isAvailable") { true }

    AsyncFunction("initialize") { gameId: String, testMode: Boolean, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("ERR_UNITY_CONTEXT", "The app context is not available.", null)
      } else if (UnityAds.isInitialized()) {
        promise.resolve(null)
      } else {
        UnityAds.initialize(context, gameId, testMode, object : IUnityAdsInitializationListener {
          override fun onInitializationComplete() = promise.resolve(null)
          override fun onInitializationFailed(error: UnityAds.UnityAdsInitializationError?, message: String?) =
            promise.reject("ERR_UNITY_INIT", "${error ?: "UNKNOWN"}: ${message ?: ""}", null)
        })
      }
    }

    AsyncFunction("load") { placementId: String, promise: Promise ->
      UnityAds.load(placementId, object : IUnityAdsLoadListener {
        override fun onUnityAdsAdLoaded(placement: String?) = promise.resolve(null)
        override fun onUnityAdsFailedToLoad(placement: String?, error: UnityAds.UnityAdsLoadError?, message: String?) =
          promise.reject("ERR_UNITY_LOAD", "${error ?: "UNKNOWN"}: ${message ?: ""}", null)
      })
    }

    // Resolves "completed" (reward earned) or "skipped" (closed early). Show failures reject.
    AsyncFunction("show") { placementId: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_UNITY_ACTIVITY", "No foreground activity to show the ad in.", null)
      } else {
        UnityAds.show(activity, placementId, object : IUnityAdsShowListener {
          override fun onUnityAdsShowFailure(placement: String?, error: UnityAds.UnityAdsShowError?, message: String?) =
            promise.reject("ERR_UNITY_SHOW", "${error ?: "UNKNOWN"}: ${message ?: ""}", null)
          override fun onUnityAdsShowStart(placement: String?) {}
          override fun onUnityAdsShowClick(placement: String?) {}
          override fun onUnityAdsShowComplete(placement: String?, state: UnityAds.UnityAdsShowCompletionState?) =
            promise.resolve(if (state == UnityAds.UnityAdsShowCompletionState.COMPLETED) "completed" else "skipped")
        })
      }
    }
  }
}
