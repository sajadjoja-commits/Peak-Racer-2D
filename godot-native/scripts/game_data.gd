extends Node

const SAVE_PATH := "user://peak_racer_native_v4.json"
const MAX_UPGRADE_LEVEL := 10

const GAME_MODE_ORDER := ["stages", "hazards", "endless", "time_attack"]
const GAME_MODES := {
	"stages": {"id": "stages", "name": "المراحل", "subtitle": "سباق جبلي نقي بلا مخاطر · أكمل المرحلة لفتح التالية"},
	"hazards": {"id": "hazards", "name": "تحدي المخاطر", "subtitle": "جسور منهارة، أنهار، صخور وبراكين · +50% عملات إضافية"},
	"endless": {"id": "endless", "name": "اللعب المفتوح", "subtitle": "مسار لا نهائي لأبعد مسافة ممكنة"},
	"time_attack": {"id": "time_attack", "name": "سباق الوقت", "subtitle": "بوابات +10 ثوانٍ في سباق ضد الزمن"},
}

const BIOME_ORDER := [
	"highlands", "desert", "baghdad", "dubai", "kurdistan",
	"snow", "cairo", "volcano", "tokyo", "forest"
]

const BIOMES := {
	"highlands": {
		"id": "highlands", "name": "المرتفعات الخضراء", "stage_length": 600,
		"gem_unlock": 4, "gravity": 21.5, "grip": 1.0, "roughness": 0.85,
		"sky_top": Color(0.16, 0.44, 0.85), "sky_horizon": Color(0.62, 0.84, 0.98),
		"fog_color": Color(0.58, 0.78, 0.94), "sun_color": Color(1.0, 0.96, 0.84),
		"sun_energy": 1.35, "sun_pitch": -34.0,
		"road_color": Color(0.28, 0.56, 0.24), "dirt_color": Color(0.38, 0.24, 0.14),
		"accent": Color(0.22, 0.78, 0.36), "weather": "clear", "landmark": "pines"
	},
	"desert": {
		"id": "desert", "name": "الصحراء الذهبية", "stage_length": 750,
		"gem_unlock": 5, "gravity": 21.2, "grip": 0.92, "roughness": 0.95,
		"sky_top": Color(0.86, 0.42, 0.16), "sky_horizon": Color(0.99, 0.78, 0.42),
		"fog_color": Color(0.95, 0.74, 0.46), "sun_color": Color(1.0, 0.88, 0.62),
		"sun_energy": 1.5, "sun_pitch": -24.0,
		"road_color": Color(0.82, 0.62, 0.32), "dirt_color": Color(0.58, 0.34, 0.16),
		"accent": Color(0.96, 0.65, 0.14), "weather": "dust", "landmark": "mesas"
	},
	"baghdad": {
		"id": "baghdad", "name": "بغداد العريقة", "stage_length": 900,
		"gem_unlock": 6, "gravity": 21.5, "grip": 0.98, "roughness": 0.92,
		"sky_top": Color(0.45, 0.19, 0.32), "sky_horizon": Color(0.96, 0.56, 0.30),
		"fog_color": Color(0.84, 0.50, 0.32), "sun_color": Color(1.0, 0.84, 0.48),
		"sun_energy": 1.4, "sun_pitch": -18.0,
		"road_color": Color(0.66, 0.54, 0.36), "dirt_color": Color(0.44, 0.27, 0.16),
		"accent": Color(0.98, 0.76, 0.18), "weather": "dust", "landmark": "baghdad"
	},
	"dubai": {
		"id": "dubai", "name": "دبي ليلاً", "stage_length": 1050,
		"gem_unlock": 7, "gravity": 21.6, "grip": 1.05, "roughness": 0.88,
		"sky_top": Color(0.05, 0.09, 0.22), "sky_horizon": Color(0.28, 0.22, 0.42),
		"fog_color": Color(0.18, 0.18, 0.34), "sun_color": Color(1.0, 0.85, 0.55),
		"sun_energy": 1.05, "sun_pitch": -28.0,
		"road_color": Color(0.22, 0.25, 0.32), "dirt_color": Color(0.16, 0.15, 0.22),
		"accent": Color(0.98, 0.75, 0.22), "weather": "clear", "landmark": "dubai"
	},
	"kurdistan": {
		"id": "kurdistan", "name": "جبال كردستان", "stage_length": 1200,
		"gem_unlock": 8, "gravity": 21.8, "grip": 0.96, "roughness": 1.08,
		"sky_top": Color(0.12, 0.36, 0.68), "sky_horizon": Color(0.64, 0.82, 0.95),
		"fog_color": Color(0.54, 0.72, 0.86), "sun_color": Color(1.0, 0.95, 0.85),
		"sun_energy": 1.35, "sun_pitch": -36.0,
		"road_color": Color(0.32, 0.52, 0.28), "dirt_color": Color(0.36, 0.32, 0.28),
		"accent": Color(0.16, 0.82, 0.58), "weather": "clear", "landmark": "kurdistan"
	},
	"snow": {
		"id": "snow", "name": "القمم الثلجية", "stage_length": 1350,
		"gem_unlock": 9, "gravity": 21.4, "grip": 0.76, "roughness": 0.92,
		"sky_top": Color(0.16, 0.32, 0.54), "sky_horizon": Color(0.76, 0.89, 0.98),
		"fog_color": Color(0.74, 0.86, 0.95), "sun_color": Color(0.92, 0.97, 1.0),
		"sun_energy": 1.25, "sun_pitch": -30.0,
		"road_color": Color(0.84, 0.91, 0.97), "dirt_color": Color(0.34, 0.44, 0.56),
		"accent": Color(0.38, 0.82, 0.99), "weather": "snow", "landmark": "snow"
	},
	"cairo": {
		"id": "cairo", "name": "القاهرة والأهرامات", "stage_length": 1450,
		"gem_unlock": 10, "gravity": 21.5, "grip": 0.94, "roughness": 1.0,
		"sky_top": Color(0.72, 0.34, 0.16), "sky_horizon": Color(0.98, 0.72, 0.36),
		"fog_color": Color(0.92, 0.68, 0.38), "sun_color": Color(1.0, 0.86, 0.54),
		"sun_energy": 1.48, "sun_pitch": -22.0,
		"road_color": Color(0.78, 0.58, 0.30), "dirt_color": Color(0.52, 0.32, 0.16),
		"accent": Color(0.96, 0.74, 0.22), "weather": "dust", "landmark": "cairo"
	},
	"volcano": {
		"id": "volcano", "name": "فوهة البركان", "stage_length": 1600,
		"gem_unlock": 12, "gravity": 22.0, "grip": 0.95, "roughness": 1.15,
		"sky_top": Color(0.22, 0.05, 0.04), "sky_horizon": Color(0.68, 0.22, 0.08),
		"fog_color": Color(0.45, 0.15, 0.08), "sun_color": Color(1.0, 0.56, 0.24),
		"sun_energy": 1.25, "sun_pitch": -25.0,
		"road_color": Color(0.22, 0.19, 0.20), "dirt_color": Color(0.14, 0.09, 0.09),
		"accent": Color(0.98, 0.38, 0.12), "weather": "embers", "landmark": "volcano"
	},
	"tokyo": {
		"id": "tokyo", "name": "طوكيو الليلية", "stage_length": 1750,
		"gem_unlock": 14, "gravity": 21.8, "grip": 1.06, "roughness": 0.98,
		"sky_top": Color(0.05, 0.06, 0.18), "sky_horizon": Color(0.24, 0.12, 0.38),
		"fog_color": Color(0.14, 0.10, 0.26), "sun_color": Color(0.75, 0.84, 1.0),
		"sun_energy": 0.95, "sun_pitch": -32.0,
		"road_color": Color(0.16, 0.18, 0.26), "dirt_color": Color(0.10, 0.11, 0.17),
		"accent": Color(0.22, 0.78, 0.98), "weather": "sakura", "landmark": "tokyo"
	},
	"forest": {
		"id": "forest", "name": "الغابة الاستوائية", "stage_length": 1900,
		"gem_unlock": 15, "gravity": 21.6, "grip": 0.92, "roughness": 1.12,
		"sky_top": Color(0.08, 0.34, 0.36), "sky_horizon": Color(0.46, 0.74, 0.62),
		"fog_color": Color(0.36, 0.62, 0.52), "sun_color": Color(0.94, 0.98, 0.82),
		"sun_energy": 1.25, "sun_pitch": -38.0,
		"road_color": Color(0.26, 0.42, 0.20), "dirt_color": Color(0.28, 0.19, 0.11),
		"accent": Color(0.16, 0.84, 0.46), "weather": "rain", "landmark": "forest"
	},
}

const VEHICLE_ORDER := [
	"buggy", "rally", "monster", "cyber_gt", "titan_6x6", "desert_beast", "peak_rocket"
]

const VEHICLES := {
	"buggy": {
		"id": "buggy", "name": "عربة الصحراء", "cost": 0, "gem_cost": 0,
		"perk_id": "eco_climber", "perk_name": "التوازن المرن", "perk_accent": Color(0.98, 0.62, 0.18),
		"primary": Color(0.94, 0.42, 0.12), "secondary": Color(0.18, 0.22, 0.28), "accent": Color(0.98, 0.80, 0.16),
		"max_speed": 26.0, "accel": 20.0, "grip": 1.0, "suspension": 1.0, "wheel_r": 0.58, "wheelbase": 2.4, "axles": 2,
		"speed_pct": 54, "torque_pct": 50, "grip_pct": 58, "pro_only": false
	},
	"rally": {
		"id": "rally", "name": "سيارة الرالي", "cost": 1800, "gem_cost": 5,
		"perk_id": "turbo_landing", "perk_name": "هبوط التوربو", "perk_accent": Color(0.22, 0.78, 0.98),
		"primary": Color(0.12, 0.46, 0.92), "secondary": Color(0.92, 0.95, 0.99), "accent": Color(0.98, 0.24, 0.36),
		"max_speed": 30.5, "accel": 23.5, "grip": 1.12, "suspension": 1.08, "wheel_r": 0.55, "wheelbase": 2.55, "axles": 2,
		"speed_pct": 72, "torque_pct": 66, "grip_pct": 76, "pro_only": false
	},
	"monster": {
		"id": "monster", "name": "الوحش الضخم", "cost": 3800, "gem_cost": 8,
		"perk_id": "snow_crawler", "perk_name": "قاهر الجليد", "perk_accent": Color(0.98, 0.78, 0.18),
		"primary": Color(0.84, 0.16, 0.22), "secondary": Color(0.16, 0.19, 0.25), "accent": Color(0.98, 0.82, 0.16),
		"max_speed": 28.0, "accel": 25.0, "grip": 1.24, "suspension": 1.26, "wheel_r": 0.82, "wheelbase": 2.75, "axles": 2,
		"speed_pct": 65, "torque_pct": 84, "grip_pct": 88, "pro_only": false
	},
	"cyber_gt": {
		"id": "cyber_gt", "name": "سايبر جي تي", "cost": 6500, "gem_cost": 11,
		"perk_id": "cyber_overdrive", "perk_name": "دفعة السايبر", "perk_accent": Color(0.22, 0.88, 0.98),
		"primary": Color(0.11, 0.15, 0.24), "secondary": Color(0.06, 0.09, 0.16), "accent": Color(0.96, 0.28, 0.66),
		"max_speed": 35.0, "accel": 27.5, "grip": 1.18, "suspension": 1.12, "wheel_r": 0.54, "wheelbase": 2.68, "axles": 2,
		"speed_pct": 90, "torque_pct": 78, "grip_pct": 82, "pro_only": false
	},
	"titan_6x6": {
		"id": "titan_6x6", "name": "تايتان المدرّع 6×6", "cost": 11000, "gem_cost": 16,
		"perk_id": "hazard_armor", "perk_name": "درع المخاطر", "perk_accent": Color(0.98, 0.46, 0.16),
		"primary": Color(0.18, 0.22, 0.28), "secondary": Color(0.10, 0.13, 0.18), "accent": Color(0.98, 0.48, 0.12),
		"max_speed": 31.5, "accel": 28.5, "grip": 1.32, "suspension": 1.32, "wheel_r": 0.68, "wheelbase": 3.25, "axles": 3,
		"speed_pct": 78, "torque_pct": 95, "grip_pct": 96, "pro_only": false
	},
	"desert_beast": {
		"id": "desert_beast", "name": "الوحش الصحراوي PRO", "cost": 15000, "gem_cost": 20,
		"perk_id": "gold_rollcage", "perk_name": "درع القفص الذهبي", "perk_accent": Color(0.99, 0.80, 0.18),
		"primary": Color(0.12, 0.12, 0.15), "secondary": Color(0.24, 0.20, 0.14), "accent": Color(0.98, 0.78, 0.18),
		"max_speed": 34.0, "accel": 29.0, "grip": 1.28, "suspension": 1.28, "wheel_r": 0.72, "wheelbase": 2.8, "axles": 2,
		"speed_pct": 88, "torque_pct": 92, "grip_pct": 92, "pro_only": true
	},
	"peak_rocket": {
		"id": "peak_rocket", "name": "صاروخ القمم", "cost": 24000, "gem_cost": 28,
		"perk_id": "aero_lift", "perk_name": "أجنحة الرفع الجوي", "perk_accent": Color(0.32, 0.82, 1.0),
		"primary": Color(0.92, 0.95, 0.99), "secondary": Color(0.12, 0.18, 0.30), "accent": Color(0.16, 0.78, 0.98),
		"max_speed": 39.0, "accel": 32.0, "grip": 1.15, "suspension": 1.18, "wheel_r": 0.56, "wheelbase": 2.95, "axles": 2,
		"speed_pct": 100, "torque_pct": 96, "grip_pct": 84, "pro_only": false
	},
}

const SKIN_ORDER := ["stock", "crimson", "cyber", "gold", "emerald", "midnight", "sunset"]
const SKINS := {
	"stock": {"id": "stock", "name": "الطلاء الأصلي", "cost": 0, "gem_cost": 0, "primary": null, "accent": null},
	"crimson": {"id": "crimson", "name": "لهب قرمزي", "cost": 600, "gem_cost": 2, "primary": Color(0.86, 0.14, 0.22), "accent": Color(1.0, 0.78, 0.18)},
	"cyber": {"id": "cyber", "name": "نيون سايبر", "cost": 900, "gem_cost": 3, "primary": Color(0.10, 0.14, 0.26), "accent": Color(0.18, 0.92, 0.98)},
	"gold": {"id": "gold", "name": "ملكي ذهبي", "cost": 1600, "gem_cost": 5, "primary": Color(0.95, 0.74, 0.16), "accent": Color(0.99, 0.96, 0.82)},
	"emerald": {"id": "emerald", "name": "زمرد السباق", "cost": 800, "gem_cost": 2, "primary": Color(0.08, 0.58, 0.36), "accent": Color(0.62, 0.98, 0.72)},
	"midnight": {"id": "midnight", "name": "شبح الليل", "cost": 1100, "gem_cost": 3, "primary": Color(0.09, 0.10, 0.15), "accent": Color(0.68, 0.34, 0.98)},
	"sunset": {"id": "sunset", "name": "غروب بغداد", "cost": 1200, "gem_cost": 4, "primary": Color(0.92, 0.36, 0.18), "accent": Color(0.99, 0.82, 0.28)},
}

const GADGET_ORDER := ["nitro", "magnet", "glider"]
const GADGETS := {
	"nitro": {"id": "nitro", "name": "توربو نيترو", "desc": "اندفاع ناري فائق السرعة", "cost": 0},
	"magnet": {"id": "magnet", "name": "مغناطيس العملات", "desc": "جذب تلقائي للعملات والوقود", "cost": 900},
	"glider": {"id": "glider", "name": "أجنحة الطيران", "desc": "تحليق أطول وهبوط ناعم", "cost": 1200},
}

const UPGRADE_ORDER := ["engine", "suspension", "tires", "fuel", "awd"]
const UPGRADE_META := {
	"engine": {"name": "المحرك", "base_cost": 120},
	"suspension": {"name": "نظام التعليق", "base_cost": 100},
	"tires": {"name": "الإطارات", "base_cost": 110},
	"fuel": {"name": "خزان الوقود", "base_cost": 100},
	"awd": {"name": "الدفع الرباعي", "base_cost": 130},
}

const STORE_PRODUCTS := {
	"gems_pack_small": {"id": "gems_pack_small", "title": "حزمة الجواهر الصغيرة", "gems": 50, "price": "$0.99", "consumable": true},
	"gems_pack_medium": {"id": "gems_pack_medium", "title": "حزمة الجواهر المتوسطة", "gems": 150, "price": "$2.49", "consumable": true},
	"gems_pack_large": {"id": "gems_pack_large", "title": "خزنة الجواهر الكبرى", "gems": 400, "price": "$4.99", "consumable": true},
	"remove_ads": {"id": "remove_ads", "title": "إزالة الإعلانات البينية للأبد", "gems": 0, "price": "$1.99", "consumable": false},
	"pro_bundle_car": {"id": "pro_bundle_car", "title": "حزمة الوحش الصحراوي PRO + 100 جوهرة", "gems": 100, "price": "$3.99", "consumable": false},
}

var save: Dictionary = {}

func _ready() -> void:
	load_save()

func create_default_save() -> Dictionary:
	var upgrades := {}
	var skins := {}
	for v_id in VEHICLE_ORDER:
		upgrades[v_id] = {"engine": 1, "suspension": 1, "tires": 1, "fuel": 1, "awd": 1}
		skins[v_id] = "stock"
	var best_by_biome := {}
	var stars_by_biome := {}
	for b_id in BIOME_ORDER:
		best_by_biome[b_id] = 0
		stars_by_biome[b_id] = 0
	return {
		"coins": 300,
		"gems": 5,
		"selected_mode": "stages",
		"selected_biome": "highlands",
		"selected_vehicle": "buggy",
		"equipped_gadget": "nitro",
		"unlocked_biomes": ["highlands", "desert", "baghdad"],
		"completed_biomes": [],
		"unlocked_vehicles": ["buggy"],
		"unlocked_skins": ["stock"],
		"unlocked_gadgets": ["nitro"],
		"equipped_skins": skins,
		"upgrades": upgrades,
		"best_distance": 0,
		"best_by_biome": best_by_biome,
		"stars_by_biome": stars_by_biome,
		"remove_ads_owned": false,
		"last_daily_claim": "",
		"daily_streak": 0,
		"missions_day": "",
		"missions": {},
		"settings": {
			"sfx_volume": 0.85,
			"music_volume": 0.55,
			"muted": false,
			"haptics": true,
			"camera_mode": 0, # 0=Side 2.5D, 1=Chase 3D, 2=Cockpit 3D
			"quality": 2, # 0=Low, 1=Med, 2=High
		}
	}

func load_save() -> void:
	save = create_default_save()
	if FileAccess.file_exists(SAVE_PATH):
		var txt := FileAccess.get_file_as_string(SAVE_PATH)
		var parsed = JSON.parse_string(txt)
		if typeof(parsed) == TYPE_DICTIONARY:
			for k in parsed.keys():
				if save.has(k):
					if typeof(save[k]) == TYPE_DICTIONARY and typeof(parsed[k]) == TYPE_DICTIONARY:
						for sub_k in parsed[k].keys():
							save[k][sub_k] = parsed[k][sub_k]
					else:
						save[k] = parsed[k]
	_ensure_daily_missions()
	persist()

func persist() -> void:
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(save))
		f.close()

func reset_save() -> void:
	save = create_default_save()
	_ensure_daily_missions()
	persist()

func get_today_key() -> String:
	var d := Time.get_date_dict_from_system()
	return "%04d-%02d-%02d" % [d["year"], d["month"], d["day"]]

func _ensure_daily_missions() -> void:
	var today := get_today_key()
	if save.get("missions_day", "") != today or save.get("missions", {}).is_empty():
		save["missions_day"] = today
		save["missions"] = {
			"dist": {"title": "اقطع 500 متر في السباقات", "target": 500, "progress": 0, "coins": 350, "gems": 1, "claimed": false},
			"flips": {"title": "نفّذ 3 شقلبات في الهواء", "target": 3, "progress": 0, "coins": 400, "gems": 2, "claimed": false},
			"coins": {"title": "اجمع 250 عملة ذهبية", "target": 250, "progress": 0, "coins": 300, "gems": 1, "claimed": false},
		}

func record_run_progress(dist: int, flips: int, run_coins: int, biome_id: String, won: bool) -> Dictionary:
	save["coins"] = int(save["coins"]) + run_coins
	save["best_distance"] = max(int(save["best_distance"]), dist)
	var prev_b := int(save["best_by_biome"].get(biome_id, 0))
	save["best_by_biome"][biome_id] = max(prev_b, dist)

	var m: Dictionary = save["missions"]
	if m.has("dist"):
		m["dist"]["progress"] = min(int(m["dist"]["target"]), int(m["dist"]["progress"]) + dist)
	if m.has("flips"):
		m["flips"]["progress"] = min(int(m["flips"]["target"]), int(m["flips"]["progress"]) + flips)
	if m.has("coins"):
		m["coins"]["progress"] = min(int(m["coins"]["target"]), int(m["coins"]["progress"]) + run_coins)

	var unlocked_next := ""
	var next_biome_id := ""
	var stars := 0
	var bonus_coins := 0
	var bonus_gems := 0
	if won:
		stars = 1
		if run_coins >= 150 or flips >= 1:
			stars = 2
		if run_coins >= 350 or flips >= 3:
			stars = 3
		if not save.has("stars_by_biome") or typeof(save["stars_by_biome"]) != TYPE_DICTIONARY:
			save["stars_by_biome"] = {}
		save["stars_by_biome"][biome_id] = maxi(int(save["stars_by_biome"].get(biome_id, 0)), stars)

		var comp: Array = save["completed_biomes"]
		var first_clear := not comp.has(biome_id)
		if first_clear:
			comp.append(biome_id)
			bonus_coins = 450 + stars * 50
			bonus_gems = 2
		else:
			bonus_coins = 200 + stars * 30
			bonus_gems = 1
		save["coins"] = int(save["coins"]) + bonus_coins
		save["gems"] = int(save["gems"]) + bonus_gems

		var idx := BIOME_ORDER.find(biome_id)
		if idx >= 0 and idx + 1 < BIOME_ORDER.size():
			next_biome_id = BIOME_ORDER[idx + 1]
			if not save["unlocked_biomes"].has(next_biome_id):
				save["unlocked_biomes"].append(next_biome_id)
				unlocked_next = next_biome_id
	persist()
	return {
		"unlocked_next": unlocked_next,
		"next_biome_id": next_biome_id,
		"stars": stars,
		"bonus_coins": bonus_coins,
		"bonus_gems": bonus_gems,
	}

func get_upgrade_cost(key: String, level: int) -> int:
	var base: int = int(UPGRADE_META[key]["base_cost"])
	return int(round(base * pow(1.42, level - 1)))

func get_effective_stats(vehicle_id: String) -> Dictionary:
	var cfg: Dictionary = VEHICLES[vehicle_id]
	var upg: Dictionary = save["upgrades"].get(vehicle_id, {"engine": 1, "suspension": 1, "tires": 1, "fuel": 1, "awd": 1})
	var eng := int(upg.get("engine", 1))
	var susp := int(upg.get("suspension", 1))
	var tire := int(upg.get("tires", 1))
	var fuel_lvl := int(upg.get("fuel", 1))
	var awd := int(upg.get("awd", 1))
	var perk: String = cfg["perk_id"]
	return {
		"max_speed": float(cfg["max_speed"]) + (eng - 1) * 1.45 + (awd - 1) * 0.45,
		"accel": float(cfg["accel"]) + (eng - 1) * 1.5 + (awd - 1) * 0.8,
		"grip": float(cfg["grip"]) + (tire - 1) * 0.065 + (awd - 1) * 0.035,
		"suspension": float(cfg["suspension"]) + (susp - 1) * 0.06,
		"max_fuel": 100.0 + (fuel_lvl - 1) * 12.0,
		"fuel_burn_scale": 0.85 if perk == "eco_climber" else 1.0,
		"nitro_burn_scale": 0.65 if perk == "cyber_overdrive" else 1.0,
		"hazard_resist": 0.70 if perk == "hazard_armor" else 0.0,
		"rollcage_charges": 2 if perk == "hazard_armor" else (1 if perk == "gold_rollcage" else 0),
		"aero_lift": perk == "aero_lift" or save.get("equipped_gadget", "nitro") == "glider",
	}

func apply_skin_colors(vehicle_id: String, skin_id: String) -> Dictionary:
	var v: Dictionary = VEHICLES[vehicle_id]
	var s: Dictionary = SKINS.get(skin_id, SKINS["stock"])
	return {
		"primary": s["primary"] if s["primary"] != null else v["primary"],
		"secondary": v["secondary"],
		"accent": s["accent"] if s["accent"] != null else v["accent"],
	}

func apply_purchase(product_id: String) -> String:
	if not STORE_PRODUCTS.has(product_id):
		return ""
	var p: Dictionary = STORE_PRODUCTS[product_id]
	save["gems"] = int(save["gems"]) + int(p["gems"])
	if product_id == "remove_ads":
		save["remove_ads_owned"] = true
	elif product_id == "pro_bundle_car":
		if not save["unlocked_vehicles"].has("desert_beast"):
			save["unlocked_vehicles"].append("desert_beast")
		save["selected_vehicle"] = "desert_beast"
		save["upgrades"]["desert_beast"] = {"engine": 10, "suspension": 10, "tires": 10, "fuel": 10, "awd": 10}
	persist()
	return "تم تفعيل: " + String(p["title"])
