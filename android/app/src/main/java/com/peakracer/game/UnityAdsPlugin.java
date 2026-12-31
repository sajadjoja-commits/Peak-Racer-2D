package com.peakracer.game;

import android.app.Activity;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.unity3d.ads.IUnityAdsInitializationListener;
import com.unity3d.ads.IUnityAdsLoadListener;
import com.unity3d.ads.IUnityAdsShowListener;
import com.unity3d.ads.UnityAds;
import com.unity3d.ads.UnityAdsLoadOptions;
import com.unity3d.ads.UnityAdsShowOptions;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "UnityAds")
public class UnityAdsPlugin extends Plugin {

    private static final String TAG = "PeakRacerUnityAds";
    public static final String DEFAULT_GAME_ID = "800565711";
    public static final String DEFAULT_REWARDED_PLACEMENT = "BP_Rewarded_Android";
    public static final String DEFAULT_INTERSTITIAL_PLACEMENT = "BP_Interstitial_Android";
    public static final boolean DEFAULT_TEST_MODE = false;

    private final Set<String> loadedPlacements = ConcurrentHashMap.newKeySet();

    @PluginMethod
    public void initialize(PluginCall call) {
        final String gameId = call.getString("gameId", DEFAULT_GAME_ID);
        final boolean testMode = Boolean.TRUE.equals(call.getBoolean("testMode", DEFAULT_TEST_MODE));

        if (UnityAds.isInitialized()) {
            JSObject result = new JSObject();
            result.put("initialized", true);
            result.put("gameId", gameId);
            result.put("testMode", testMode);
            result.put("version", UnityAds.getVersion());
            call.resolve(result);
            return;
        }

        final AtomicBoolean settled = new AtomicBoolean(false);
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity is unavailable for Unity Ads initialization", "NO_ACTIVITY");
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                UnityAds.setDebugMode(testMode);
                UnityAds.initialize(
                    getContext().getApplicationContext(),
                    gameId,
                    testMode,
                    new IUnityAdsInitializationListener() {
                        @Override
                        public void onInitializationComplete() {
                            Log.i(
                                TAG,
                                "Unity Ads initialized (gameId=" +
                                gameId +
                                ", testMode=" +
                                testMode +
                                ", sdk=" +
                                UnityAds.getVersion() +
                                ")"
                            );
                            if (settled.compareAndSet(false, true)) {
                                JSObject result = new JSObject();
                                result.put("initialized", true);
                                result.put("gameId", gameId);
                                result.put("testMode", testMode);
                                result.put("version", UnityAds.getVersion());
                                call.resolve(result);
                            }
                        }

                        @Override
                        public void onInitializationFailed(
                            UnityAds.UnityAdsInitializationError error,
                            String message
                        ) {
                            String errText = error + ": " + message;
                            Log.e(TAG, "Unity Ads initialization failed: " + errText);
                            if (settled.compareAndSet(false, true)) {
                                call.reject("INIT_" + error.name() + ": " + message, error.name());
                            }
                        }
                    }
                );
            } catch (Exception ex) {
                Log.e(TAG, "Unity Ads initialize exception", ex);
                if (settled.compareAndSet(false, true)) {
                    call.reject("INIT_EXCEPTION: " + ex.getMessage(), ex);
                }
            }
        });
    }

    @PluginMethod
    public void load(PluginCall call) {
        final String placementId = call.getString("placementId", DEFAULT_REWARDED_PLACEMENT);
        if (!UnityAds.isInitialized()) {
            call.reject("NOT_INITIALIZED: Unity Ads SDK not initialized yet", "NOT_INITIALIZED");
            return;
        }

        if (loadedPlacements.contains(placementId)) {
            JSObject result = new JSObject();
            result.put("loaded", true);
            result.put("alreadyLoaded", true);
            result.put("placementId", placementId);
            call.resolve(result);
            return;
        }

        final AtomicBoolean settled = new AtomicBoolean(false);
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity is unavailable for Unity Ads load", "NO_ACTIVITY");
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                UnityAds.load(
                    placementId,
                    new UnityAdsLoadOptions(),
                    new IUnityAdsLoadListener() {
                        @Override
                        public void onUnityAdsAdLoaded(String loadedPlacementId) {
                            loadedPlacements.add(loadedPlacementId);
                            Log.i(TAG, "Ad loaded: " + loadedPlacementId);
                            if (settled.compareAndSet(false, true)) {
                                JSObject result = new JSObject();
                                result.put("loaded", true);
                                result.put("alreadyLoaded", false);
                                result.put("placementId", loadedPlacementId);
                                call.resolve(result);
                            }
                        }

                        @Override
                        public void onUnityAdsFailedToLoad(
                            String failedPlacementId,
                            UnityAds.UnityAdsLoadError error,
                            String message
                        ) {
                            loadedPlacements.remove(failedPlacementId);
                            String errText = failedPlacementId + " [" + error + "]: " + message;
                            Log.e(TAG, "Ad failed to load: " + errText);
                            if (settled.compareAndSet(false, true)) {
                                call.reject(error.name() + " (" + failedPlacementId + "): " + message, error.name());
                            }
                        }
                    }
                );
            } catch (Exception ex) {
                loadedPlacements.remove(placementId);
                Log.e(TAG, "Unity Ads load exception", ex);
                if (settled.compareAndSet(false, true)) {
                    call.reject("LOAD_EXCEPTION: " + ex.getMessage(), ex);
                }
            }
        });
    }

    @PluginMethod
    public void show(PluginCall call) {
        final String placementId = call.getString("placementId", DEFAULT_REWARDED_PLACEMENT);
        if (!UnityAds.isInitialized()) {
            call.reject("NOT_INITIALIZED: Unity Ads SDK not initialized yet", "NOT_INITIALIZED");
            return;
        }

        final Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity is unavailable for Unity Ads show", "NO_ACTIVITY");
            return;
        }

        final AtomicBoolean settled = new AtomicBoolean(false);
        activity.runOnUiThread(() -> {
            if (!loadedPlacements.contains(placementId)) {
                // Auto-load once if placement was not preloaded yet, then immediately display
                UnityAds.load(
                    placementId,
                    new UnityAdsLoadOptions(),
                    new IUnityAdsLoadListener() {
                        @Override
                        public void onUnityAdsAdLoaded(String loadedPlacementId) {
                            loadedPlacements.add(loadedPlacementId);
                            presentLoadedAd(activity, loadedPlacementId, settled, call);
                        }

                        @Override
                        public void onUnityAdsFailedToLoad(
                            String failedPlacementId,
                            UnityAds.UnityAdsLoadError error,
                            String message
                        ) {
                            loadedPlacements.remove(failedPlacementId);
                            Log.e(TAG, "Ad auto-load failed before show: " + failedPlacementId + " [" + error + "] " + message);
                            if (settled.compareAndSet(false, true)) {
                                call.reject(error.name() + " (" + failedPlacementId + "): " + message, error.name());
                            }
                        }
                    }
                );
                return;
            }
            presentLoadedAd(activity, placementId, settled, call);
        });
    }

    private void presentLoadedAd(
        Activity activity,
        String placementId,
        AtomicBoolean settled,
        PluginCall call
    ) {
        loadedPlacements.remove(placementId);
        try {
            UnityAds.show(
                activity,
                placementId,
                new UnityAdsShowOptions(),
                new IUnityAdsShowListener() {
                    @Override
                    public void onUnityAdsShowFailure(
                        String failedPlacementId,
                        UnityAds.UnityAdsShowError error,
                        String message
                    ) {
                        String errText = failedPlacementId + " [" + error + "]: " + message;
                        Log.e(TAG, "Ad failed to show: " + errText);
                        if (settled.compareAndSet(false, true)) {
                            call.reject("SHOW_" + error.name() + " (" + failedPlacementId + "): " + message, error.name());
                        }
                    }

                    @Override
                    public void onUnityAdsShowStart(String startedPlacementId) {
                        Log.i(TAG, "Ad started: " + startedPlacementId);
                    }

                    @Override
                    public void onUnityAdsShowClick(String clickedPlacementId) {
                        Log.i(TAG, "Ad clicked: " + clickedPlacementId);
                    }

                    @Override
                    public void onUnityAdsShowComplete(
                        String completedPlacementId,
                        UnityAds.UnityAdsShowCompletionState state
                    ) {
                        boolean completed =
                            state == UnityAds.UnityAdsShowCompletionState.COMPLETED;
                        Log.i(
                            TAG,
                            "Ad completed: " + completedPlacementId + " state=" + state.name()
                        );
                        if (settled.compareAndSet(false, true)) {
                            JSObject result = new JSObject();
                            result.put("shown", true);
                            result.put("placementId", completedPlacementId);
                            result.put("state", state.name());
                            result.put("rewarded", completed);
                            call.resolve(result);
                        }
                    }
                }
            );
        } catch (Exception ex) {
            Log.e(TAG, "Unity Ads show exception", ex);
            if (settled.compareAndSet(false, true)) {
                call.reject("SHOW_EXCEPTION: " + ex.getMessage(), ex);
            }
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject result = new JSObject();
        result.put("initialized", UnityAds.isInitialized());
        result.put("supported", UnityAds.isSupported());
        result.put("version", UnityAds.getVersion());
        result.put("gameId", DEFAULT_GAME_ID);
        result.put("rewardedPlacement", DEFAULT_REWARDED_PLACEMENT);
        result.put("interstitialPlacement", DEFAULT_INTERSTITIAL_PLACEMENT);
        result.put("testMode", DEFAULT_TEST_MODE);
        result.put("rewardedLoaded", loadedPlacements.contains(DEFAULT_REWARDED_PLACEMENT));
        result.put("interstitialLoaded", loadedPlacements.contains(DEFAULT_INTERSTITIAL_PLACEMENT));
        call.resolve(result);
    }
}
