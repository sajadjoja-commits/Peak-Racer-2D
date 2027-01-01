extends Node

# Production Unity Ads & Google Play Billing 7.1.1 Bridge
const UNITY_GAME_ID := "800565711"
const PLACEMENT_REWARDED := "BP_Rewarded_Android"
const PLACEMENT_INTERSTITIAL := "BP_Interstitial_Android"
const UNITY_TEST_MODE := false # Live Production Mode!

const INTERSTITIAL_EVERY_RUNS := 4
const INTERSTITIAL_COOLDOWN_MS := 120000
const FREE_GEM_COOLDOWN_MS := 60000

signal rewarded_ad_finished(rewarded: bool, message: String)
signal purchase_finished(success: bool, product_id: String, message: String)

var _plugin: Object = null
var _runs_since_interstitial := 0
var _last_ad_ms := 0
var _last_free_gem_ms := 0
var _pending_reward_cb: Callable
var _pending_purchase_cb: Callable

func _ready() -> void:
	if Engine.has_singleton("PeakRacerNative"):
		_plugin = Engine.get_singleton("PeakRacerNative")
		if _plugin.has_signal("on_rewarded_result"):
			_plugin.connect("on_rewarded_result", _on_native_rewarded)
		if _plugin.has_signal("on_purchase_result"):
			_plugin.connect("on_purchase_result", _on_native_purchase)
		if _plugin.has_method("initializeAll"):
			_plugin.call("initializeAll", UNITY_GAME_ID, PLACEMENT_REWARDED, PLACEMENT_INTERSTITIAL, UNITY_TEST_MODE)

func vibrate(ms: int) -> void:
	if not bool(GameData.save.get("settings", {}).get("haptics", true)):
		return
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(ms)

func get_free_gem_cooldown_sec() -> int:
	if _last_free_gem_ms <= 0:
		return 0
	var elapsed := Time.get_ticks_msec() - _last_free_gem_ms
	return maxi(0, int(ceil(float(FREE_GEM_COOLDOWN_MS - elapsed) / 1000.0)))

func mark_free_gem_claimed() -> void:
	_last_free_gem_ms = Time.get_ticks_msec()

func show_rewarded_ad(cb: Callable) -> void:
	_pending_reward_cb = cb
	if _plugin and _plugin.has_method("showRewardedAd"):
		_plugin.call("showRewardedAd", PLACEMENT_REWARDED)
	else:
		# Desktop / Editor preview graceful fallback
		_last_ad_ms = Time.get_ticks_msec()
		if cb.is_valid():
			cb.call(true, "تم منح المكافأة بنجاح!")
		rewarded_ad_finished.emit(true, "تم منح المكافأة بنجاح!")

func maybe_show_interstitial_on_exit() -> void:
	if bool(GameData.save.get("remove_ads_owned", false)):
		return
	_runs_since_interstitial += 1
	var now := Time.get_ticks_msec()
	if _runs_since_interstitial < INTERSTITIAL_EVERY_RUNS:
		return
	if _last_ad_ms > 0 and (now - _last_ad_ms) < INTERSTITIAL_COOLDOWN_MS:
		return
	_runs_since_interstitial = 0
	_last_ad_ms = now
	if _plugin and _plugin.has_method("showInterstitialAd"):
		_plugin.call("showInterstitialAd", PLACEMENT_INTERSTITIAL)

func purchase_product(product_id: String, cb: Callable) -> void:
	_pending_purchase_cb = cb
	if _plugin and _plugin.has_method("purchaseProduct"):
		_plugin.call("purchaseProduct", product_id)
	else:
		var msg := GameData.apply_purchase(product_id)
		if cb.is_valid():
			cb.call(true, product_id, msg)
		purchase_finished.emit(true, product_id, msg)

func restore_purchases(cb: Callable) -> void:
	if _plugin and _plugin.has_method("restorePurchases"):
		_plugin.call("restorePurchases")
	if cb.is_valid():
		cb.call("تمت مزامنة مشتريات حساب Google Play")

func _on_native_rewarded(rewarded: bool, msg: String) -> void:
	if rewarded:
		_last_ad_ms = Time.get_ticks_msec()
	if _pending_reward_cb.is_valid():
		_pending_reward_cb.call(rewarded, msg)
	rewarded_ad_finished.emit(rewarded, msg)

func _on_native_purchase(success: bool, product_id: String, msg: String) -> void:
	if success:
		var final_msg := GameData.apply_purchase(product_id)
		if _pending_purchase_cb.is_valid():
			_pending_purchase_cb.call(true, product_id, final_msg)
		purchase_finished.emit(true, product_id, final_msg)
	else:
		if _pending_purchase_cb.is_valid():
			_pending_purchase_cb.call(false, product_id, msg)
		purchase_finished.emit(false, product_id, msg)
