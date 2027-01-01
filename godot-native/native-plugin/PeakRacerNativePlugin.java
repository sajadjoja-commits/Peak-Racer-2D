package com.peakracer.game;

import android.app.Activity;
import android.util.ArraySet;
import android.util.Log;
import androidx.annotation.NonNull;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.unity3d.ads.IUnityAdsInitializationListener;
import com.unity3d.ads.IUnityAdsLoadListener;
import com.unity3d.ads.IUnityAdsShowListener;
import com.unity3d.ads.UnityAds;
import com.unity3d.ads.UnityAdsLoadOptions;
import com.unity3d.ads.UnityAdsShowOptions;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.godotengine.godot.Godot;
import org.godotengine.godot.plugin.GodotPlugin;
import org.godotengine.godot.plugin.SignalInfo;
import org.godotengine.godot.plugin.UsedByGodot;

public class PeakRacerNativePlugin extends GodotPlugin implements PurchasesUpdatedListener {
    private static final String TAG = "PeakRacerNative";
    private static final Set<String> CONSUMABLES = new HashSet<>(Arrays.asList(
        "gems_pack_small", "gems_pack_medium", "gems_pack_large"
    ));

    private final Set<String> loadedPlacements = ConcurrentHashMap.newKeySet();
    private BillingClient billingClient;
    private String pendingProductId = "";

    public PeakRacerNativePlugin(Godot godot) {
        super(godot);
    }

    @NonNull
    @Override
    public String getPluginName() {
        return "PeakRacerNative";
    }

    @NonNull
    @Override
    public Set<SignalInfo> getPluginSignals() {
        Set<SignalInfo> signals = new ArraySet<>();
        signals.add(new SignalInfo("on_rewarded_result", Boolean.class, String.class));
        signals.add(new SignalInfo("on_purchase_result", Boolean.class, String.class, String.class));
        return signals;
    }

    @UsedByGodot
    public void initializeAll(String gameId, String rewardedPlacement, String interstitialPlacement, boolean testMode) {
        Activity activity = getActivity();
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            // 1. Initialize Unity Ads 4.22.0 (Live Production Mode when testMode == false)
            if (!UnityAds.isInitialized()) {
                UnityAds.setDebugMode(testMode);
                UnityAds.initialize(activity.getApplicationContext(), gameId, testMode, new IUnityAdsInitializationListener() {
                    @Override
                    public void onInitializationComplete() {
                        Log.i(TAG, "Unity Ads initialized (production=" + (!testMode) + ")");
                        preloadAd(rewardedPlacement);
                        preloadAd(interstitialPlacement);
                    }
                    @Override
                    public void onInitializationFailed(UnityAds.UnityAdsInitializationError err, String msg) {
                        Log.e(TAG, "Unity Ads init failed: " + err + " " + msg);
                    }
                });
            }
            // 2. Initialize Google Play Billing Library 7.1.1
            if (billingClient == null) {
                billingClient = BillingClient.newBuilder(activity.getApplicationContext())
                    .setListener(this)
                    .enablePendingPurchases()
                    .build();
                billingClient.startConnection(new BillingClientStateListener() {
                    @Override
                    public void onBillingSetupFinished(@NonNull BillingResult res) {
                        Log.i(TAG, "Play Billing connected: " + res.getResponseCode());
                    }
                    @Override
                    public void onBillingServiceDisconnected() {
                        Log.w(TAG, "Play Billing disconnected");
                    }
                });
            }
        });
    }

    private void preloadAd(String placementId) {
        UnityAds.load(placementId, new UnityAdsLoadOptions(), new IUnityAdsLoadListener() {
            @Override
            public void onUnityAdsAdLoaded(String id) {
                loadedPlacements.add(id);
            }
            @Override
            public void onUnityAdsFailedToLoad(String id, UnityAds.UnityAdsLoadError err, String msg) {
                loadedPlacements.remove(id);
            }
        });
    }

    @UsedByGodot
    public void showRewardedAd(String placementId) {
        Activity activity = getActivity();
        if (activity == null || !UnityAds.isInitialized()) {
            emitSignal("on_rewarded_result", false, "تعذّر تحميل الإعلان حالياً، حاول بعد قليل.");
            return;
        }
        activity.runOnUiThread(() -> {
            if (!loadedPlacements.contains(placementId)) {
                UnityAds.load(placementId, new UnityAdsLoadOptions(), new IUnityAdsLoadListener() {
                    @Override
                    public void onUnityAdsAdLoaded(String id) {
                        loadedPlacements.add(id);
                        presentAd(activity, id, true);
                    }
                    @Override
                    public void onUnityAdsFailedToLoad(String id, UnityAds.UnityAdsLoadError err, String msg) {
                        emitSignal("on_rewarded_result", false, "لا يتوفر إعلان حالياً، حاول مجدداً.");
                    }
                });
            } else {
                presentAd(activity, placementId, true);
            }
        });
    }

    @UsedByGodot
    public void showInterstitialAd(String placementId) {
        Activity activity = getActivity();
        if (activity == null || !UnityAds.isInitialized()) return;
        activity.runOnUiThread(() -> {
            if (loadedPlacements.contains(placementId)) {
                presentAd(activity, placementId, false);
            } else {
                preloadAd(placementId);
            }
        });
    }

    private void presentAd(Activity activity, String placementId, boolean isRewarded) {
        loadedPlacements.remove(placementId);
        UnityAds.show(activity, placementId, new UnityAdsShowOptions(), new IUnityAdsShowListener() {
            @Override
            public void onUnityAdsShowFailure(String id, UnityAds.UnityAdsShowError err, String msg) {
                preloadAd(id);
                if (isRewarded) {
                    emitSignal("on_rewarded_result", false, "تعذّر عرض الإعلان.");
                }
            }
            @Override
            public void onUnityAdsShowStart(String id) {}
            @Override
            public void onUnityAdsShowClick(String id) {}
            @Override
            public void onUnityAdsShowComplete(String id, UnityAds.UnityAdsShowCompletionState state) {
                preloadAd(id);
                if (isRewarded) {
                    boolean rewarded = (state == UnityAds.UnityAdsShowCompletionState.COMPLETED);
                    emitSignal("on_rewarded_result", rewarded, rewarded ? "تم منح المكافأة!" : "لم يكتمل الإعلان.");
                }
            }
        });
    }

    @UsedByGodot
    public void purchaseProduct(String productId) {
        Activity activity = getActivity();
        if (activity == null || billingClient == null || !billingClient.isReady()) {
            emitSignal("on_purchase_result", false, productId, "خدمة الدفع Google Play غير جاهزة حالياً.");
            return;
        }
        pendingProductId = productId;
        QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(productId)
            .setProductType(BillingClient.ProductType.INAPP)
            .build();
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
            .setProductList(Collections.singletonList(product))
            .build();
        billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsList) -> {
            if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK || productDetailsList.isEmpty()) {
                emitSignal("on_purchase_result", false, productId, "المنتج غير متوفر حالياً في Google Play.");
                return;
            }
            ProductDetails details = productDetailsList.get(0);
            BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(
                    BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details).build()
                ))
                .build();
            activity.runOnUiThread(() -> billingClient.launchBillingFlow(activity, flowParams));
        });
    }

    @UsedByGodot
    public void restorePurchases() {
        if (billingClient == null || !billingClient.isReady()) return;
        QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.INAPP)
            .build();
        billingClient.queryPurchasesAsync(params, (res, purchases) -> {
            if (res.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                for (Purchase p : purchases) {
                    if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                        for (String pid : p.getProducts()) {
                            handleVerifiedPurchase(p, pid);
                        }
                    }
                }
            }
        });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult res, List<Purchase> purchases) {
        if (res.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) {
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    for (String pid : p.getProducts()) {
                        handleVerifiedPurchase(p, pid);
                    }
                }
            }
        } else if (res.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED) {
            emitSignal("on_purchase_result", false, pendingProductId, "تم إلغاء عملية الشراء.");
        } else {
            emitSignal("on_purchase_result", false, pendingProductId, "تعذّر إتمام الشراء عبر Google Play.");
        }
    }

    private void handleVerifiedPurchase(Purchase purchase, String productId) {
        if (CONSUMABLES.contains(productId)) {
            ConsumeParams cp = ConsumeParams.newBuilder().setPurchaseToken(purchase.getPurchaseToken()).build();
            billingClient.consumeAsync(cp, (r, token) ->
                emitSignal("on_purchase_result", r.getResponseCode() == BillingClient.BillingResponseCode.OK, productId, "تمت إضافة الجواهر بنجاح!")
            );
        } else if (!purchase.isAcknowledged()) {
            AcknowledgePurchaseParams ap = AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.getPurchaseToken()).build();
            billingClient.acknowledgePurchase(ap, r ->
                emitSignal("on_purchase_result", r.getResponseCode() == BillingClient.BillingResponseCode.OK, productId, "تم تفعيل المشتريات الدائمة بنجاح!")
            );
        } else {
            emitSignal("on_purchase_result", true, productId, "تمت استعادة المشتريات!");
        }
    }
}
