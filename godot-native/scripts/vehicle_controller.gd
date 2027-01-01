class_name VehicleController
extends RefCounted

# Deterministic 6-substep 2.5D/3D spring-damper suspension vehicle physics + stunts + hazards + AI rival.

var pos := Vector2(4.0, 2.5)
var vel := Vector2.ZERO
var angle := 0.0
var omega := 0.0
var airborne := false
var wheel_spin := 0.0
var speed_kmh := 0.0
var rpm := 0.14
var throttle_smooth := 0.0
var nitro_charge := 1.0
var nitro_active := false
var fuel := 100.0
var max_fuel := 100.0
var distance_m := 0
var run_coins := 0
var run_gems := 0
var total_flips := 0
var combo_mult := 1
var combo_timer := 0.0
var shield_timer := 0.0
var rollcage_charges := 0
var time_remaining := 30.0
var crashed := false
var victory := false
var game_over_reason := ""
var hazard_alert := ""
var hazard_alert_timer := 0.0
var stunt_banner_title := ""
var stunt_banner_sub := ""
var stunt_banner_timer := 0.0

# Flip tracking & Cinematic Slow-Mo Action Cam
var air_time := 0.0
var air_rot_accum := 0.0
var slow_mo_timer := 0.0
var slow_mo_cooldown := 0.0
var slow_mo_intensity := 0.0
var current_time_scale := 1.0

# Squash & stretch spring for juicy landings
var squash_y := 1.0
var squash_vel := 0.0

# Live 3D AI Rival Car racing in parallel lane (z = -2.1)
var rival_active := false
var rival_x := 10.0
var rival_y := 0.0
var rival_angle := 0.0
var rival_vx := 0.0
var rival_beat_awarded := false

var _stats: Dictionary = {}
var _cfg: Dictionary = {}
var _biome: Dictionary = {}
var _gadget := "nitro"
var _out_of_fuel_timer := 0.0

func reset(vehicle_id: String, biome_id: String, game_mode: String, terrain: TerrainWorld) -> void:
	_cfg = GameData.VEHICLES[vehicle_id]
	_stats = GameData.get_effective_stats(vehicle_id)
	_biome = GameData.BIOMES[biome_id]
	_gadget = String(GameData.save.get("equipped_gadget", "nitro"))

	pos = Vector2(4.0, terrain.get_surface_y(4.0) + float(_cfg["wheel_r"]) + 0.35)
	vel = Vector2.ZERO
	angle = 0.0
	omega = 0.0
	airborne = false
	wheel_spin = 0.0
	speed_kmh = 0.0
	rpm = 0.14
	throttle_smooth = 0.0
	nitro_charge = 1.0
	nitro_active = false
	max_fuel = float(_stats["max_fuel"])
	fuel = max_fuel
	distance_m = 0
	run_coins = 0
	run_gems = 0
	total_flips = 0
	combo_mult = 1
	combo_timer = 0.0
	shield_timer = 0.0
	rollcage_charges = int(_stats["rollcage_charges"])
	time_remaining = 32.0
	crashed = false
	victory = false
	game_over_reason = ""
	hazard_alert = ""
	hazard_alert_timer = 0.0
	stunt_banner_title = ""
	stunt_banner_sub = ""
	stunt_banner_timer = 0.0
	air_time = 0.0
	air_rot_accum = 0.0
	slow_mo_timer = 0.0
	slow_mo_cooldown = 0.0
	slow_mo_intensity = 0.0
	current_time_scale = 1.0
	squash_y = 1.0
	squash_vel = 0.0
	_out_of_fuel_timer = 0.0

	rival_active = (game_mode == "stages" or game_mode == "hazards")
	rival_x = 9.5
	rival_y = terrain.get_surface_y(rival_x)
	rival_angle = 0.0
	rival_vx = 10.0
	rival_beat_awarded = false

func revive(terrain: TerrainWorld) -> void:
	crashed = false
	game_over_reason = ""
	fuel = max_fuel
	time_remaining = maxf(time_remaining, 22.0)
	_out_of_fuel_timer = 0.0
	pos.y = terrain.get_surface_y(pos.x) + float(_cfg["wheel_r"]) + 1.2
	vel = Vector2(6.0, 2.0)
	angle = 0.0
	omega = 0.0
	shield_timer = 3.2
	rollcage_charges = int(_stats["rollcage_charges"])
	slow_mo_timer = 0.0
	slow_mo_intensity = 0.0
	current_time_scale = 1.0

func step(dt: float, gas: bool, brake: bool, nitro: bool, terrain: TerrainWorld, game_mode: String) -> Dictionary:
	var events := {"impact": false, "boost": false, "crash": false, "victory": false, "game_over": false}

	# Timers
	if shield_timer > 0.0:
		shield_timer = maxf(0.0, shield_timer - dt)
	if combo_timer > 0.0:
		combo_timer = maxf(0.0, combo_timer - dt)
		if combo_timer <= 0.0:
			combo_mult = 1
	if hazard_alert_timer > 0.0:
		hazard_alert_timer = maxf(0.0, hazard_alert_timer - dt)
		if hazard_alert_timer <= 0.0:
			hazard_alert = ""
	if stunt_banner_timer > 0.0:
		stunt_banner_timer = maxf(0.0, stunt_banner_timer - dt)
		if stunt_banner_timer <= 0.0:
			stunt_banner_title = ""
			stunt_banner_sub = ""
	if slow_mo_cooldown > 0.0:
		slow_mo_cooldown = maxf(0.0, slow_mo_cooldown - dt)
	if slow_mo_timer > 0.0:
		slow_mo_timer = maxf(0.0, slow_mo_timer - dt)
		slow_mo_intensity = lerpf(slow_mo_intensity, 1.0, clampf(dt * 12.0, 0.0, 1.0))
	else:
		slow_mo_intensity = lerpf(slow_mo_intensity, 0.0, clampf(dt * 10.0, 0.0, 1.0))
	current_time_scale = lerpf(1.0, 0.36, slow_mo_intensity)

	var sim_dt := dt * (0.28 if crashed else current_time_scale)

	# Squash-stretch spring
	squash_vel += (1.0 - squash_y) * 140.0 * dt
	squash_vel *= exp(-12.0 * dt)
	squash_y = clampf(squash_y + squash_vel * dt, 0.72, 1.24)

	var can_drive := (not crashed) and (not victory) and (fuel > 0.0)
	var target_thr := (1.0 if gas else 0.0) - (1.0 if brake else 0.0)
	if not can_drive:
		target_thr = 0.0
	throttle_smooth = lerpf(throttle_smooth, target_thr, clampf(dt * 10.0, 0.0, 1.0))

	# Nitro charge & activation
	if can_drive and nitro and _gadget == "nitro" and nitro_charge > 0.04:
		nitro_active = true
		nitro_charge = maxf(0.0, nitro_charge - 0.38 * float(_stats["nitro_burn_scale"]) * sim_dt)
	else:
		nitro_active = false
		nitro_charge = minf(1.0, nitro_charge + 0.09 * sim_dt)

	# Fuel consumption
	if not crashed and not victory:
		var burn := (1.15 + (1.45 if gas else 0.0) + (0.9 if nitro_active else 0.0)) * float(_stats["fuel_burn_scale"])
		fuel = maxf(0.0, fuel - burn * sim_dt)

	# Time Attack countdown
	if game_mode == "time_attack" and not crashed and not victory:
		time_remaining = maxf(0.0, time_remaining - dt)
		if time_remaining <= 0.0:
			game_over_reason = "time"
			events["game_over"] = true

	# Multi-substep deterministic 2-wheel spring-damper physics
	var substeps := 6
	var h := sim_dt / float(substeps)
	var gravity := float(_biome["gravity"])
	var grip := float(_stats["grip"]) * float(_biome["grip"])
	if String(_cfg["perk_id"]) == "snow_crawler" and String(_biome["id"]) == "snow":
		grip *= 1.32
	var max_spd := float(_stats["max_speed"]) * (1.36 if nitro_active else 1.0)
	var accel := float(_stats["accel"]) * (1.65 if nitro_active else 1.0)
	var wb := float(_cfg["wheelbase"]) * 0.5
	var wr := float(_cfg["wheel_r"])

	var was_airborne := airborne
	var any_grounded := false

	for _s in range(substeps):
		# Gravity (+ Glider / Aero Lift reduction while airborne)
		var g_eff := gravity
		if airborne and bool(_stats["aero_lift"]) and vel.y < 0.0:
			g_eff *= 0.62
		vel.y -= g_eff * h

		# Nitro forward thrust along car heading
		if nitro_active:
			vel.x += cos(angle) * 26.0 * h
			vel.y += sin(angle) * 14.0 * h

		# Rear & Front wheel contact queries
		var rear_x := pos.x - cos(angle) * wb
		var front_x := pos.x + cos(angle) * wb
		var rear_y := pos.y - sin(angle) * wb - wr
		var front_y := pos.y + sin(angle) * wb - wr

		var g_rear := terrain.get_surface_y(rear_x)
		var g_front := terrain.get_surface_y(front_x)
		var pen_rear := g_rear - rear_y
		var pen_front := g_front - front_y
		var grounded_count := 0

		if pen_rear > 0.0:
			grounded_count += 1
			var n_r := terrain.get_surface_normal(rear_x)
			pos.y += pen_rear * 0.52
			var vn := vel.dot(n_r)
			if vn < 0.0:
				vel -= n_r * vn * 0.85
			omega -= pen_rear * 12.5 * h

		if pen_front > 0.0:
			grounded_count += 1
			var n_f := terrain.get_surface_normal(front_x)
			pos.y += pen_front * 0.52
			var vn := vel.dot(n_f)
			if vn < 0.0:
				vel -= n_f * vn * 0.85
			omega += pen_front * 12.5 * h

		if grounded_count > 0:
			any_grounded = true
			var surf_n := terrain.get_surface_normal(pos.x)
			var tangent := Vector2(surf_n.y, -surf_n.x)
			var target_ang := atan2(tangent.y, tangent.x)
			var ang_diff := wrapf(target_ang - angle, -PI, PI)

			# Check inverted head-impact crash (unless Shield or Rollcage saves player!)
			if absf(ang_diff) > 2.25 and not crashed and not victory:
				if shield_timer > 0.0:
					angle = target_ang
					omega = 0.0
					vel.y = maxf(vel.y, 4.0)
				elif rollcage_charges > 0:
					rollcage_charges -= 1
					shield_timer = 2.6
					angle = target_ang
					omega = 0.0
					pos.y += 1.0
					vel.y = 6.5
					_show_stunt("درع القفص الذهبي!", "تم إنقاذك تلقائياً")
					AudioMgr.play_stunt()
					NativeBridge.vibrate(45)
				else:
					crashed = true
					game_over_reason = "flipped"
					events["crash"] = true
					AudioMgr.play_crash()
					NativeBridge.vibrate(120)
			else:
				# Suspension alignment spring
				omega += ang_diff * (18.0 * float(_stats["suspension"])) * h
				omega *= exp(-7.5 * h)

			# Drive & brake forces along road slope
			if can_drive:
				var spd_along := vel.dot(tangent)
				if gas and spd_along < max_spd:
					vel += tangent * (accel * grip) * h
				elif brake:
					if spd_along > 1.2:
						vel -= tangent * (accel * 1.45 * grip) * h
					elif spd_along > -9.0:
						vel -= tangent * (accel * 0.72 * grip) * h

			# Subtle rolling drag
			vel.x *= exp(-0.22 * h)
		else:
			# Mid-air pitch control (Gas pitches nose UP for Backflip, Brake pitches nose DOWN for Frontflip!)
			if can_drive:
				if gas:
					omega += 9.8 * h
				if brake:
					omega -= 9.8 * h
			omega = clampf(omega, -7.2, 7.2)
			omega *= exp(-0.8 * h)

		# Air drag & position integration
		vel.x = clampf(vel.x, -12.0, max_spd * 1.35)
		pos += vel * h
		pos.x = maxf(1.5, pos.x)
		angle += omega * h

	airborne = not any_grounded
	wheel_spin += (vel.x / maxf(0.3, wr)) * sim_dt
	speed_kmh = absf(vel.x) * 4.6
	rpm = clampf(0.16 + speed_kmh / 185.0 + (0.28 if nitro_active else 0.0), 0.12, 1.0)
	distance_m = maxi(distance_m, int(maxf(0.0, pos.x - 4.0)))

	# Stunt tracking & Flip Slow-Mo Action Cam!
	if airborne and not crashed:
		air_time += sim_dt
		air_rot_accum += omega * sim_dt
		if absf(air_rot_accum) >= TAU * 0.85 and slow_mo_timer <= 0.0 and slow_mo_cooldown <= 0.0:
			slow_mo_timer = 0.85
			slow_mo_cooldown = 4.2
			AudioMgr.play_stunt()
			NativeBridge.vibrate(35)
	elif was_airborne and not airborne and not crashed:
		# Just landed!
		squash_y = 0.78
		if absf(vel.y) > 8.0:
			AudioMgr.play_thud()
			NativeBridge.vibrate(30)
			events["impact"] = true
		var flips := int(floor(absf(air_rot_accum) / (TAU * 0.78)))
		var bonus := 0
		var lbl := ""
		if flips > 0:
			total_flips += flips
			combo_mult = mini(5, combo_mult + flips)
			combo_timer = 5.5
			bonus += flips * 120 * combo_mult
			lbl = ("شقلبة خلفية ×%d!" % flips) if air_rot_accum > 0 else ("شقلبة أمامية ×%d!" % flips)
			nitro_charge = minf(1.0, nitro_charge + 0.35)
		elif air_time >= 1.15:
			combo_mult = mini(5, combo_mult + 1)
			combo_timer = 5.0
			bonus += 80 * combo_mult
			lbl = "قفزة عالية!"
		if String(_cfg["perk_id"]) == "turbo_landing" and air_time >= 0.45:
			vel.x += 5.5
			nitro_charge = minf(1.0, nitro_charge + 0.22)
		if bonus > 0:
			run_coins += bonus
			_show_stunt(lbl, "+%d عملة (×%d)" % [bonus, combo_mult])
			AudioMgr.play_stunt()
			NativeBridge.vibrate(40)
		air_time = 0.0
		air_rot_accum = 0.0

	# Collectibles & Interactive World Entities
	var magnet_r := 6.5 if _gadget == "magnet" else 2.2
	for c in terrain.coins:
		if c["collected"]:
			continue
		var d := pos.distance_to(Vector2(float(c["x"]), float(c["y"])))
		if d < magnet_r:
			c["collected"] = true
			(c["node"] as Node3D).visible = false
			run_coins += int(c["val"]) * combo_mult
			AudioMgr.play_coin()
	for f in terrain.fuels:
		if f["collected"]:
			continue
		if pos.distance_to(Vector2(float(f["x"]), float(f["y"]))) < 2.6:
			f["collected"] = true
			(f["node"] as Node3D).visible = false
			fuel = max_fuel
			AudioMgr.play_fuel()
			NativeBridge.vibrate(25)
			_show_stunt("وقود ممتلئ!", "100%")
	for g in terrain.gems:
		if g["collected"]:
			continue
		if pos.distance_to(Vector2(float(g["x"]), float(g["y"]))) < 2.7:
			g["collected"] = true
			(g["node"] as Node3D).visible = false
			run_gems += 1
			GameData.save["gems"] = int(GameData.save["gems"]) + 1
			AudioMgr.play_gem()
			NativeBridge.vibrate(35)
			_show_stunt("جوهرة نادرة!", "+1 جوهرة ♦")

	# Boost Ramps
	for rm in terrain.ramps:
		if not rm["triggered"] and pos.x >= float(rm["x"]) + 1.0 and pos.x <= float(rm["x"]) + float(rm["len"]) + 0.8 and absf(pos.y - float(rm["y0"])) < 3.0:
			rm["triggered"] = true
			var boost_mul := 1.18 if String(_cfg["perk_id"]) == "cyber_overdrive" else 1.0
			vel.x = maxf(vel.x + 9.5 * boost_mul, float(_stats["max_speed"]) * 1.15)
			vel.y = maxf(vel.y, 8.8 * boost_mul)
			nitro_charge = minf(1.0, nitro_charge + 0.25)
			combo_mult = mini(5, combo_mult + 1)
			combo_timer = 5.5
			events["boost"] = true
			AudioMgr.play_boost()
			NativeBridge.vibrate(40)
			_show_stunt("منصة تسريع!", "نيترو +25%% · ×%d" % combo_mult)

	# Breakable Crates
	for cr in terrain.crates:
		if not cr["smashed"] and pos.distance_to(Vector2(float(cr["x"]), float(cr["y"]))) < 2.1:
			cr["smashed"] = true
			(cr["node"] as Node3D).visible = false
			var bonus := 35 * combo_mult
			run_coins += bonus
			nitro_charge = minf(1.0, nitro_charge + 0.12)
			AudioMgr.play_thud()
			NativeBridge.vibrate(25)
			_show_stunt("تحطيم!", "+%d عملة" % bonus)

	# Time Attack Checkpoints
	for ch in terrain.checkpoints:
		if not ch["passed"] and pos.x >= float(ch["x"]):
			ch["passed"] = true
			time_remaining += 10.0
			AudioMgr.play_stunt()
			NativeBridge.vibrate(30)
			_show_stunt("بوابة توقيت!", "+10 ثوانٍ")

	# Extreme Hazards Physics (Collapsing Bridges, Flowing Rivers, Falling Boulders, Lava Geysers!)
	var h_resist := 1.0 - float(_stats["hazard_resist"])
	for br in terrain.bridges:
		if br["collapsing"] and pos.x >= float(br["start_x"]) - 10.0 and pos.x <= float(br["end_x"]) + 2.0:
			if pos.x < float(br["start_x"]):
				_set_hazard_alert("جسر ينهار أمامك!")
			for pl in br["planks"]:
				var px := (pl["node"] as Node3D).position.x
				if not pl["triggered"] and pos.x > px + 1.1:
					pl["triggered"] = true

	for rv in terrain.rivers:
		if pos.x >= float(rv["start_x"]) and pos.x <= float(rv["end_x"]) and pos.y < float(rv["water_y"]) + 1.2:
			vel.x *= exp(-(1.8 * h_resist) * sim_dt)
			_set_hazard_alert("عبور نهر جارٍ!")

	for bd in terrain.boulders:
		if bd["active"] and not bd["hit"]:
			if pos.x < float(bd["x"]) and float(bd["x"]) - pos.x < 18.0:
				_set_hazard_alert("صخور جبلية تتساقط!")
			if pos.distance_to(Vector2(float(bd["x"]), float(bd["y"]))) < 2.1:
				bd["hit"] = true
				vel.x *= lerpf(0.55, 0.92, float(_stats["hazard_resist"]))
				vel.y += 4.5 * h_resist
				AudioMgr.play_thud()
				NativeBridge.vibrate(55)
				events["impact"] = true

	for lg in terrain.lava_geysers:
		if absf(float(lg["x"]) - pos.x) < 16.0 and float(lg["phase"]) >= 2.2:
			_set_hazard_alert("فوهة حمم بركانية!")
		if lg["erupting"] and float(lg["hit_cd"]) <= 0.0 and absf(pos.x - float(lg["x"])) < 1.9 and pos.y < float(lg["y"]) + 5.6:
			lg["hit_cd"] = 1.4
			vel.y = maxf(vel.y, 11.5 * h_resist)
			vel.x *= lerpf(0.65, 0.95, float(_stats["hazard_resist"]))
			AudioMgr.play_thud()
			NativeBridge.vibrate(65)
			events["impact"] = true

	# AI Rival Racer Update (rubber-banded competitive pace on parallel 3D lane!)
	if rival_active and not victory:
		var delta_x := pos.x - rival_x
		var base_pace := float(_stats["max_speed"]) * 0.78
		var target_rv := clampf(base_pace + delta_x * 0.14, 9.0, float(_stats["max_speed"]) * 1.05)
		rival_vx = lerpf(rival_vx, target_rv, clampf(sim_dt * 2.5, 0.0, 1.0))
		rival_x += rival_vx * sim_dt
		rival_y = terrain.get_surface_y(rival_x)
		var rn := terrain.get_surface_normal(rival_x)
		rival_angle = lerpf(rival_angle, atan2(-rn.x, rn.y), clampf(sim_dt * 8.0, 0.0, 1.0))

	# Finish Line Victory!
	if terrain.has_finish and not victory and not crashed and pos.x >= terrain.stage_length:
		victory = true
		game_over_reason = "victory"
		events["victory"] = true
		if rival_active and not rival_beat_awarded and pos.x >= rival_x:
			rival_beat_awarded = true
			run_coins += 250
			_show_stunt("انتصار + هزيمة المنافس!", "+250 عملة إضافية")
		else:
			_show_stunt("اكتملت المرحلة!", "عبور خط النهاية")
		AudioMgr.play_stunt()
		NativeBridge.vibrate(80)

	# Out-of-fuel coasting timeout
	if not crashed and not victory and fuel <= 0.0:
		_out_of_fuel_timer += dt * (1.0 if absf(vel.x) < 2.2 else 0.45)
		if _out_of_fuel_timer >= 2.8:
			game_over_reason = "fuel"
			events["game_over"] = true

	return events

func _show_stunt(title: String, sub: String) -> void:
	stunt_banner_title = title
	stunt_banner_sub = sub
	stunt_banner_timer = 1.6

func _set_hazard_alert(msg: String) -> void:
	hazard_alert = msg
	hazard_alert_timer = 1.4
