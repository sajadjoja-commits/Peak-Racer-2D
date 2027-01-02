class_name VehicleController
extends RefCounted

# Bulletproof 8-substep 2-Axle Spring-Damper Vehicle Physics with:
# - Exact hub-midpoint pivot matching 3D VehicleBuilder (zero pitch/offset drift!)
# - Hard non-penetration wheel floor constraint (car NEVER sinks/clips through road!)
# - Realistic terrain-following suspension (NO uncontrollable front nose-lift wheelie!)
# - Crisp mid-air stunt flip control only when genuinely airborne
# - Solo racing (AI Rival removed per user request)

var pos := Vector2(4.0, 2.0) # Exact world-space midpoint of front/rear wheel hubs!
var vel := Vector2.ZERO
var angle := 0.0
var omega := 0.0
var airborne := false
var wheel_spin := 0.0
var speed_kmh := 0.0
var rpm := 0.14
var throttle_smooth := 0.0
var braking_active := false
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

# Juicy suspension squash/pitch feel (applied ONLY to visual body_pivot, never destabilizing wheels!)
var squash_y := 1.0
var squash_vel := 0.0
var body_pitch_vis := 0.0
var rear_wheel_off := 0.0
var front_wheel_off := 0.0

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

	var wr := float(_cfg["wheel_r"])
	var wb := float(_cfg["wheelbase"]) * 0.5
	var g_r := terrain.get_surface_y(4.0 - wb)
	var g_f := terrain.get_surface_y(4.0 + wb)
	angle = atan2(g_f - g_r, wb * 2.0)
	pos = Vector2(4.0, (g_r + g_f) * 0.5 + wr)
	vel = Vector2.ZERO
	omega = 0.0
	airborne = false
	wheel_spin = 0.0
	speed_kmh = 0.0
	rpm = 0.14
	throttle_smooth = 0.0
	braking_active = false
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
	body_pitch_vis = 0.0
	rear_wheel_off = 0.0
	front_wheel_off = 0.0
	_out_of_fuel_timer = 0.0

func revive(terrain: TerrainWorld) -> void:
	crashed = false
	game_over_reason = ""
	fuel = max_fuel
	time_remaining = maxf(time_remaining, 22.0)
	_out_of_fuel_timer = 0.0
	var wr := float(_cfg["wheel_r"])
	var wb := float(_cfg["wheelbase"]) * 0.5
	var g_r := terrain.get_surface_y(pos.x - wb)
	var g_f := terrain.get_surface_y(pos.x + wb)
	angle = atan2(g_f - g_r, wb * 2.0)
	pos.y = maxf(terrain.get_surface_y(pos.x), (g_r + g_f) * 0.5) + wr + 0.35
	vel = Vector2(5.5, 0.5)
	omega = 0.0
	shield_timer = 3.2
	rollcage_charges = int(_stats["rollcage_charges"])
	slow_mo_timer = 0.0
	slow_mo_intensity = 0.0
	current_time_scale = 1.0

func step(dt: float, gas: bool, brake: bool, nitro: bool, terrain: TerrainWorld, game_mode: String) -> Dictionary:
	var events := {"impact": false, "boost": false, "crash": false, "victory": false, "game_over": false, "smashed": false, "smashed_pos": Vector3.ZERO}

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

	var safe_dt := minf(dt, 0.05)
	var sim_dt := safe_dt * (0.28 if crashed else current_time_scale)

	# Visual body suspension spring (squash on landing + subtle squat/dive under throttle/brake)
	squash_vel += (1.0 - squash_y) * 140.0 * safe_dt
	squash_vel *= exp(-12.0 * safe_dt)
	squash_y = clampf(squash_y + squash_vel * safe_dt, 0.78, 1.16)

	var can_drive := (not crashed) and (not victory) and (fuel > 0.0)
	braking_active = can_drive and brake
	var target_thr := (1.0 if gas else 0.0) - (1.0 if brake else 0.0)
	if not can_drive:
		target_thr = 0.0
	throttle_smooth = lerpf(throttle_smooth, target_thr, clampf(safe_dt * 10.0, 0.0, 1.0))

	# Subtle realistic chassis squat on accel / nose dive on brake (VISUAL ONLY on body_pivot!)
	var target_vis_pitch := 0.0
	if not airborne and can_drive:
		target_vis_pitch = clampf(throttle_smooth * 0.045 + (0.03 if nitro_active else 0.0), -0.045, 0.065)
	body_pitch_vis = lerpf(body_pitch_vis, target_vis_pitch, clampf(safe_dt * 9.0, 0.0, 1.0))

	# Nitro charge & activation
	if can_drive and nitro and _gadget == "nitro" and nitro_charge > 0.04:
		nitro_active = true
		nitro_charge = maxf(0.0, nitro_charge - 0.38 * float(_stats["nitro_burn_scale"]) * sim_dt)
	else:
		nitro_active = false
		nitro_charge = minf(1.0, nitro_charge + 0.09 * sim_dt)

	# Fuel consumption
	if not crashed and not victory:
		var burn := (1.05 + (1.35 if gas else 0.0) + (0.85 if nitro_active else 0.0)) * float(_stats["fuel_burn_scale"])
		fuel = maxf(0.0, fuel - burn * sim_dt)

	# Time Attack countdown
	if game_mode == "time_attack" and not crashed and not victory:
		time_remaining = maxf(0.0, time_remaining - safe_dt)
		if time_remaining <= 0.0:
			game_over_reason = "time"
			events["game_over"] = true

	# 8-Substep Grounded 2-Axle Spring-Damper Physics (ZERO sinking, ZERO uncontrollable wheelie!)
	var substeps := 8
	var h := sim_dt / float(substeps)
	var gravity := float(_biome["gravity"])
	var grip := float(_stats["grip"]) * float(_biome["grip"])
	if String(_cfg["perk_id"]) == "snow_crawler" and String(_biome["id"]) == "snow":
		grip *= 1.32
	var max_spd := float(_stats["max_speed"]) * (1.36 if nitro_active else 1.0)
	var accel := float(_stats["accel"]) * (1.60 if nitro_active else 1.0)
	var wb := float(_cfg["wheelbase"]) * 0.5
	var wr := float(_cfg["wheel_r"])
	var susp_k := clampf(float(_stats["suspension"]), 0.85, 1.8)

	var was_airborne := airborne
	var grounded_substeps := 0
	var max_impact_vy := 0.0

	for _s in range(substeps):
		# Gravity (+ Glider / Aero Lift while descending in air)
		var g_eff := gravity
		if airborne and bool(_stats["aero_lift"]) and vel.y < 0.0:
			g_eff *= 0.62
		vel.y -= g_eff * h

		# Integrate position & angle first, then enforce exact wheel-surface contacts!
		pos += vel * h
		pos.x = maxf(2.0, pos.x)
		angle += omega * h

		# Compute exact rear & front wheel hub positions
		var ca := cos(angle)
		var sa := sin(angle)
		var rear_x := pos.x - ca * wb
		var front_x := pos.x + ca * wb
		var rear_hub_y := pos.y - sa * wb
		var front_hub_y := pos.y + sa * wb

		var g_rear := terrain.get_surface_y(rear_x)
		var g_front := terrain.get_surface_y(front_x)
		var g_mid := terrain.get_surface_y(pos.x)

		# Exact vertical clearance from tire bottom to road surface (pen > 0 means touching/penetrating!)
		var pen_r := (g_rear + wr) - rear_hub_y
		var pen_f := (g_front + wr) - front_hub_y
		var pen_m := (g_mid + wr * 0.92) - pos.y

		var chord_ang := atan2(g_front - g_rear, maxf(0.4, front_x - rear_x))
		var ang_diff := wrapf(chord_ang - angle, -PI, PI)

		var rear_hit := pen_r >= -0.06
		var front_hit := pen_f >= -0.06
		var mid_hit := pen_m > 0.0

		if rear_hit or front_hit or mid_hit:
			grounded_substeps += 1
			if vel.y < -max_impact_vy:
				max_impact_vy = -vel.y

			# Check inverted roof-impact crash (only if truly upside down > 125 deg)
			if absf(ang_diff) > 2.20 and not crashed and not victory:
				if shield_timer > 0.0:
					angle = chord_ang
					omega = 0.0
					vel.y = maxf(vel.y, 2.5)
				elif rollcage_charges > 0:
					rollcage_charges -= 1
					shield_timer = 2.6
					angle = chord_ang
					omega = 0.0
					pos.y = maxf(g_mid, (g_rear + g_front) * 0.5) + wr + 0.45
					vel.y = 4.5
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
				# Smooth, grounded terrain-contour alignment (NO front nose lift!)
				if rear_hit and front_hit:
					# Both wheels planted — critically damped pitch lock to road chord!
					angle = lerp_angle(angle, chord_ang, clampf(h * 18.0 * susp_k, 0.0, 0.85))
					omega = lerpf(omega, 0.0, clampf(h * 16.0, 0.0, 0.9))
				else:
					# Single wheel contact (cresting hill or landing) — gently guide other wheel down
					omega += ang_diff * (22.0 * susp_k) * h
					omega *= exp(-9.5 * h)
					# Prevent accidental nose-up flip when climbing steep hills
					angle = clampf(angle, chord_ang - 0.65, chord_ang + 0.55) if not was_airborne else angle

			# Recompute hub positions after pitch alignment and enforce HARD non-penetration!
			ca = cos(angle)
			sa = sin(angle)
			var req_y_r := g_rear + wr + sa * wb
			var req_y_f := g_front + wr - sa * wb
			var req_y_m := g_mid + wr
			var min_pos_y := maxf(maxf(req_y_r, req_y_f), req_y_m)

			if pos.y < min_pos_y:
				pos.y = min_pos_y
				var surf_n := Vector2(-sin(chord_ang), cos(chord_ang))
				var vn := vel.dot(surf_n)
				if vn < 0.0:
					vel -= surf_n * vn # Absorb downward velocity smoothly without pogo bounce!

			# Gentle downward suction over small crests so tires hug the road realistically
			if rear_hit and front_hit and vel.y > 0.0 and vel.y < 3.2:
				var tangent_g := Vector2(cos(chord_ang), sin(chord_ang))
				var proj_v := vel.dot(tangent_g)
				vel = vel.lerp(tangent_g * proj_v, clampf(h * 10.0, 0.0, 0.6))

			# Drive, Brake & Nitro forces strictly ALONG the road tangent!
			var tangent := Vector2(cos(chord_ang), sin(chord_ang))
			if can_drive:
				var spd_along := vel.dot(tangent)
				if nitro_active:
					vel += tangent * (24.0 * grip) * h
				if gas and spd_along < max_spd:
					vel += tangent * (accel * grip) * h
				elif brake:
					if spd_along > 1.0:
						vel -= tangent * (accel * 1.65 * grip) * h
					elif spd_along > -9.5:
						vel -= tangent * (accel * 0.78 * grip) * h

			# Realistic rolling resistance
			vel *= exp(-0.18 * h)
		else:
			# Genuinely airborne: smooth aerodynamic pitch stabilization on small hops (<0.36s),
			# and controlled stunt rotation only on sustained big jumps so normal driving NEVER wheelies/flips!
			if nitro_active:
				vel.x += cos(angle) * 18.0 * h
				vel.y += sin(angle) * 5.0 * h
			if can_drive and air_time > 0.36:
				if gas:
					omega += 3.8 * h
				if brake:
					omega -= 4.2 * h
				omega = clampf(omega, -3.6, 3.6)
				omega *= exp(-1.8 * h)
			else:
				# Gentle aerodynamic leveling toward flight tangent on small bumps & ramp launches
				var flight_ang := clampf(atan2(vel.y, maxf(6.0, absf(vel.x))) * 0.45, -0.35, 0.32)
				angle = lerp_angle(angle, flight_ang, clampf(h * 5.5, 0.0, 0.35))
				omega *= exp(-6.0 * h)

		vel.x = clampf(vel.x, -11.0, max_spd * 1.32)

	# Visual per-wheel suspension travel (subtle compression over road contour)
	var final_ca := cos(angle)
	var final_sa := sin(angle)
	var r_gap := (pos.y - final_sa * wb - wr) - terrain.get_surface_y(pos.x - final_ca * wb)
	var f_gap := (pos.y + final_sa * wb - wr) - terrain.get_surface_y(pos.x + final_ca * wb)
	rear_wheel_off = lerpf(rear_wheel_off, clampf(-r_gap * 0.35, -0.14, 0.12), clampf(safe_dt * 16.0, 0.0, 1.0))
	front_wheel_off = lerpf(front_wheel_off, clampf(-f_gap * 0.35, -0.14, 0.12), clampf(safe_dt * 16.0, 0.0, 1.0))

	airborne = (grounded_substeps == 0) and (minf(r_gap, f_gap) > 0.22)
	wheel_spin += (vel.x / maxf(0.3, wr)) * sim_dt
	speed_kmh = absf(vel.x) * 4.6
	rpm = clampf(0.16 + speed_kmh / 185.0 + (0.28 if nitro_active else 0.0), 0.12, 1.0)
	distance_m = maxi(distance_m, int(maxf(0.0, pos.x - 4.0)))

	# Stunt tracking & Flip Slow-Mo Action Cam
	if airborne and not crashed:
		air_time += sim_dt
		air_rot_accum += omega * sim_dt
		if absf(air_rot_accum) >= TAU * 0.85 and slow_mo_timer <= 0.0 and slow_mo_cooldown <= 0.0:
			slow_mo_timer = 0.85
			slow_mo_cooldown = 4.2
			AudioMgr.play_stunt()
			NativeBridge.vibrate(35)
	elif was_airborne and not airborne and not crashed:
		squash_y = 0.82
		if max_impact_vy > 7.5:
			AudioMgr.play_thud()
			NativeBridge.vibrate(28)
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
			vel.x += 5.0
			nitro_charge = minf(1.0, nitro_charge + 0.22)
		var mode_coin_mult := 1.5 if game_mode == "hazards" else 1.0
		if bonus > 0:
			bonus = int(round(float(bonus) * mode_coin_mult))
			run_coins += bonus
			_show_stunt(lbl, "+%d عملة (×%d)" % [bonus, combo_mult])
			AudioMgr.play_stunt()
			NativeBridge.vibrate(40)
		air_time = 0.0
		air_rot_accum = 0.0

	# Collectibles & Interactive World Entities (+50% coins in Extreme Hazards mode!)
	var coin_mult_mode := 1.5 if game_mode == "hazards" else 1.0
	var pull_r := 7.8 if _gadget == "magnet" else 3.4
	var collect_r := 2.4 if _gadget == "magnet" else 1.95
	for c in terrain.coins:
		if c["collected"]:
			continue
		var c_node := c["node"] as Node3D
		var c_pos := Vector2(c_node.position.x, c_node.position.y)
		var d := pos.distance_to(c_pos)
		if d < collect_r:
			c["collected"] = true
			c_node.visible = false
			run_coins += int(round(float(int(c["val"]) * combo_mult) * coin_mult_mode))
			AudioMgr.play_coin()
		elif d < pull_r:
			# Smooth 3D magnetic arc pull toward vehicle!
			var p_rate := clampf(safe_dt * (11.5 if _gadget == "magnet" else 7.5), 0.0, 0.85)
			c_node.position = c_node.position.lerp(Vector3(pos.x, pos.y + 0.4, 0.0), p_rate)
	for f in terrain.fuels:
		if f["collected"]:
			continue
		if pos.distance_to(Vector2(float(f["x"]), float(f["y"]))) < 2.6:
			f["collected"] = true
			(f["node"] as Node3D).visible = false
			fuel = max_fuel
			AudioMgr.play_fuel()
			NativeBridge.vibrate(25)
			_show_stunt("وقود ممتلئ!", "100%%")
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
			_show_stunt("جوهرة نادرة!", "+1 جوهرة")

	# Boost Ramps
	for rm in terrain.ramps:
		if not rm["triggered"] and pos.x >= float(rm["x"]) + 1.0 and pos.x <= float(rm["x"]) + float(rm["len"]) + 0.8 and absf(pos.y - float(rm["y0"])) < 3.0:
			rm["triggered"] = true
			var boost_mul := 1.16 if String(_cfg["perk_id"]) == "cyber_overdrive" else 1.0
			vel.x = maxf(vel.x + 8.5 * boost_mul, float(_stats["max_speed"]) * 1.12)
			vel.y = maxf(vel.y, 7.6 * boost_mul)
			nitro_charge = minf(1.0, nitro_charge + 0.25)
			combo_mult = mini(5, combo_mult + 1)
			combo_timer = 5.5
			events["boost"] = true
			AudioMgr.play_boost()
			NativeBridge.vibrate(40)
			_show_stunt("منصة تسريع!", "نيترو +25%% · ×%d" % combo_mult)

	# Breakable Crates (emits 3D shatter position for flying wood splinters!)
	for cr in terrain.crates:
		if not cr["smashed"] and pos.distance_to(Vector2(float(cr["x"]), float(cr["y"]))) < 2.2:
			cr["smashed"] = true
			(cr["node"] as Node3D).visible = false
			var bonus := int(round(float(35 * combo_mult) * coin_mult_mode))
			run_coins += bonus
			nitro_charge = minf(1.0, nitro_charge + 0.12)
			events["smashed"] = true
			events["smashed_pos"] = Vector3(float(cr["x"]), float(cr["y"]), 0.0)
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

	# Extreme Hazards Physics (Collapsing Bridges, Flowing Rivers, Falling Boulders, Lava Geysers)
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
			vel.x *= exp(-(1.7 * h_resist) * sim_dt)
			_set_hazard_alert("عبور نهر جارٍ!")

	for bd in terrain.boulders:
		if bd["active"] and not bd["hit"]:
			if pos.x < float(bd["x"]) and float(bd["x"]) - pos.x < 18.0:
				_set_hazard_alert("صخور جبلية تتساقط!")
			if pos.distance_to(Vector2(float(bd["x"]), float(bd["y"]))) < 2.1:
				bd["hit"] = true
				vel.x *= lerpf(0.58, 0.92, float(_stats["hazard_resist"]))
				vel.y += 3.8 * h_resist
				AudioMgr.play_thud()
				NativeBridge.vibrate(55)
				events["impact"] = true

	for lg in terrain.lava_geysers:
		if absf(float(lg["x"]) - pos.x) < 16.0 and float(lg["phase"]) >= 2.2:
			_set_hazard_alert("فوهة حمم بركانية!")
		if lg["erupting"] and float(lg["hit_cd"]) <= 0.0 and absf(pos.x - float(lg["x"])) < 1.9 and pos.y < float(lg["y"]) + 5.6:
			lg["hit_cd"] = 1.4
			vel.y = maxf(vel.y, 10.2 * h_resist)
			vel.x *= lerpf(0.68, 0.95, float(_stats["hazard_resist"]))
			AudioMgr.play_thud()
			NativeBridge.vibrate(65)
			events["impact"] = true

	# Finish Line Victory!
	if terrain.has_finish and not victory and not crashed and pos.x >= terrain.stage_length:
		victory = true
		game_over_reason = "victory"
		events["victory"] = true
		_show_stunt("اكتملت المرحلة!", "عبور خط النهاية")
		AudioMgr.play_stunt()
		NativeBridge.vibrate(80)

	# Out-of-fuel coasting timeout
	if not crashed and not victory and fuel <= 0.0:
		_out_of_fuel_timer += safe_dt * (1.0 if absf(vel.x) < 2.2 else 0.45)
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
