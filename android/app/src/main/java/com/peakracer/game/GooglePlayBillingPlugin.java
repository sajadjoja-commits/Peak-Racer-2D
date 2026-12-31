package com.peakracer.game;

import android.app.Activity;
import android.util.Log;
import androidx.annotation.NonNull;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Native Google Play Billing Library 7.x Capacitor plugin for Peak Racer 2D.
 * Handles consumable Gem packs (auto-consume) and permanent entitlements (auto-acknowledge).
 */
@CapacitorPlugin(name = "GooglePlayBilling")
public class GooglePlayBillingPlugin extends Plugin implements PurchasesUpdatedListener {
    private static final String TAG = "PeakRacerBilling";
    private static final Set<String> CONSUMABLE_IDS = new HashSet<>(
        Arrays.asList("gems_pack_small", "gems_pack_medium", "gems_pack_large")
    );

    private BillingClient billingClient;
    private volatile boolean isConnected = false;
    private PluginCall pendingPurchaseCall = null;
    private String pendingProductId = null;

    @Override
    public void load() {
        super.load();
        ensureClient();
    }

    private synchronized void ensureClient() {
        if (billingClient != null) return;
        PendingPurchasesParams pendingParams = PendingPurchasesParams.newBuilder()
            .enableOneTimeProducts()
            .build();
        billingClient = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(pendingParams)
            .build();
    }

    private void connectThen(Runnable onReady, PluginCall errorCall) {
        ensureClient();
        if (isConnected && billingClient.isReady()) {
            onReady.run();
            return;
        }
        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    isConnected = true;
                    onReady.run();
                } else {
                    isConnected = false;
                    Log.w(TAG, "Billing setup failed: " + result.getDebugMessage());
                    if (errorCall != null) {
                        errorCall.reject("Google Play Billing unavailable: " + result.getDebugMessage());
                    }
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                isConnected = false;
            }
        });
    }

    @PluginMethod
    public void configure(PluginCall call) {
        connectThen(
            () -> {
                JSObject res = new JSObject();
                res.put("connected", true);
                call.resolve(res);
            },
            call
        );
    }

    @PluginMethod
    public void purchaseProduct(PluginCall call) {
        final String productId = call.getString("productId");
        if (productId == null || productId.trim().isEmpty()) {
            call.reject("Missing productId");
            return;
        }
        if (pendingPurchaseCall != null) {
            call.reject("Another purchase is already in progress");
            return;
        }

        connectThen(
            () -> {
                QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(productId)
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build();
                QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                    .setProductList(Collections.singletonList(product))
                    .build();

                billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsList) -> {
                    if (
                        billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK ||
                        productDetailsList == null ||
                        productDetailsList.isEmpty()
                    ) {
                        call.reject(
                            "Product not found in Google Play Console (" + productId + "): " +
                            billingResult.getDebugMessage()
                        );
                        return;
                    }

                    final ProductDetails details = productDetailsList.get(0);
                    final Activity activity = getActivity();
                    if (activity == null) {
                        call.reject("Activity unavailable");
                        return;
                    }

                    pendingPurchaseCall = call;
                    pendingProductId = productId;

                    BillingFlowParams.ProductDetailsParams pdp = BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(details)
                        .build();
                    BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                        .setProductDetailsParamsList(Collections.singletonList(pdp))
                        .build();

                    activity.runOnUiThread(() -> {
                        BillingResult launchResult = billingClient.launchBillingFlow(activity, flowParams);
                        if (launchResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                            PluginCall failed = pendingPurchaseCall;
                            pendingPurchaseCall = null;
                            pendingProductId = null;
                            if (failed != null) {
                                failed.reject("Launch billing failed: " + launchResult.getDebugMessage());
                            }
                        }
                    });
                });
            },
            call
        );
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, List<Purchase> purchases) {
        final PluginCall call = pendingPurchaseCall;
        final String requestedProduct = pendingProductId;
        pendingPurchaseCall = null;
        pendingProductId = null;

        if (call == null) return;

        int code = billingResult.getResponseCode();
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            call.reject("USER_CANCELED");
            return;
        }
        if (code != BillingClient.BillingResponseCode.OK || purchases == null || purchases.isEmpty()) {
            call.reject("Purchase error (" + code + "): " + billingResult.getDebugMessage());
            return;
        }

        Purchase matched = purchases.get(0);
        for (Purchase p : purchases) {
            if (requestedProduct != null && p.getProducts().contains(requestedProduct)) {
                matched = p;
                break;
            }
        }

        if (matched.getPurchaseState() != Purchase.PurchaseState.PURCHASED) {
            call.reject("Purchase pending confirmation");
            return;
        }

        final String orderId = matched.getOrderId() != null ? matched.getOrderId() : matched.getPurchaseToken();
        final String prod = requestedProduct != null
            ? requestedProduct
            : (matched.getProducts().isEmpty() ? "" : matched.getProducts().get(0));

        if (CONSUMABLE_IDS.contains(prod)) {
            ConsumeParams consumeParams = ConsumeParams.newBuilder()
                .setPurchaseToken(matched.getPurchaseToken())
                .build();
            billingClient.consumeAsync(consumeParams, (consumeRes, token) -> {
                JSObject out = new JSObject();
                out.put("purchased", true);
                out.put("transactionId", orderId);
                call.resolve(out);
            });
        } else if (!matched.isAcknowledged()) {
            AcknowledgePurchaseParams ackParams = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(matched.getPurchaseToken())
                .build();
            billingClient.acknowledgePurchase(ackParams, (ackRes) -> {
                JSObject out = new JSObject();
                out.put("purchased", true);
                out.put("transactionId", orderId);
                call.resolve(out);
            });
        } else {
            JSObject out = new JSObject();
            out.put("purchased", true);
            out.put("transactionId", orderId);
            call.resolve(out);
        }
    }

    @PluginMethod
    public void restorePurchases(PluginCall call) {
        connectThen(
            () -> {
                QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build();
                billingClient.queryPurchasesAsync(params, (billingResult, purchasesList) -> {
                    JSArray ids = new JSArray();
                    if (
                        billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK &&
                        purchasesList != null
                    ) {
                        for (Purchase p : purchasesList) {
                            if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                                for (String pid : p.getProducts()) {
                                    ids.put(pid);
                                }
                            }
                        }
                    }
                    JSObject res = new JSObject();
                    res.put("productIds", ids);
                    call.resolve(res);
                });
            },
            call
        );
    }
}
