extends Node3D

enum Phase { TITLE, GARAGE, STAGES, SHOP, REWARDS, SETTINGS, PLAYING, PAUSED, GAMEOVER }

const SHADER_SKY := preload("res://shaders/sky_clouds.gdshader")

var phase: Phase = Phase.TITLE
var terrain: TerrainWorld
var sim: VehicleController
var world_env: WorldEnvironment
var sky_mat: ShaderMaterial
var sun_light: DirectionalLight3D
var fill_light: DirectionalLight3D
var cam: Camera3D

# 3D Vehicle assembly & Enclosed Garage Studio
var player_veh: Dictionary = {}
var turntable_node: Node3D
var garage_studio_node: Node3D
var _garage_yaw := 0.62
var _garage_pitch := 0.24
var _garage_dragging := false
var _garage_last_ptr := Vector2.ZERO
var _garage_tab := "upgrades"

# Multi-touch & keyboard inputs
var in_gas := false
var in_brake := false
var in_nitro := false
var _touch_gas := false
var _touch_brake := false
var _touch_nitro := false

# Camera & effects state
var camera_mode := 0 # 0=Side 2.5D, 1=Chase 3D, 2=Cockpit 3D
var _cam_shake := 0.0
var _elapsed := 0.0
var _end_delay := 0.0
var _last_back_ms := 0
var _victory_doubled := false
var _last_run_result: Dictionary = {}

# Lightweight pooled soft-billboard 3D particles (ZERO white cubes!)
var _fx_pool: Array[Dictionary] = []
var _weather_nodes: Array[Dictionary] = []
var _mat_fx_dust: StandardMaterial3D
var _mat_fx_nitro: StandardMaterial3D
var _mat_fx_water: StandardMaterial3D
var _mat_fx_wood: StandardMaterial3D
var _mat_fx_gold: StandardMaterial3D

# UI CanvasLayer & Panels
var ui_layer: CanvasLayer
var title_panel: Control
var garage_panel: Control
var modal_overlay: Control
var hud_panel: Control
var toast_label: Label
var _toast_timer := 0.0

# Live HUD references
var hud_fuel_bar: ProgressBar
var hud_fuel_lbl: Label
var hud_dist_lbl: Label
var hud_coins_lbl: Label
var hud_stage_bar: ProgressBar
var hud_stage_lbl: Label
var hud_combo_lbl: Label
var hud_hazard_lbl: Label
var hud_stunt_box: PanelContainer
var hud_stunt_title: Label
var hud_stunt_sub: Label
var hud_speed_lbl: Label
var hud_rpm_bar: ProgressBar
var hud_nitro_bar: ProgressBar
var hud_cam_btn: Button
var hud_mute_btn: Button
var hud_time_lbl: Label
var hud_perk_lbl: Label
var _hud_accum := 0.0

func _ready() -> void:
	randomize()
	camera_mode = int(GameData.save.get("settings", {}).get("camera_mode", 0))
	_setup_3d_world()
	_setup_ui()
	_rebuild_scene_for_selection()
	_set_phase(Phase.TITLE)

	if "--capture" in OS.get_cmdline_user_args():
		_run_visual_capture_suite()

func _setup_3d_world() -> void:
	world_env = WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	sky_mat = ShaderMaterial.new()
	sky_mat.shader = SHADER_SKY
	sky.sky_material = sky_mat
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.ambient_light_energy = 0.54
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 0.96
	env.glow_enabled = true
	env.glow_intensity = 0.34
	env.glow_bloom = 0.07
	env.glow_hdr_threshold = 1.42
	env.fog_enabled = true
	env.fog_density = 0.0026
	env.fog_sky_affect = 0.22
	world_env.environment = env
	add_child(world_env)

	sun_light = DirectionalLight3D.new()
	sun_light.shadow_enabled = true
	sun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun_light.directional_shadow_blend_splits = true
	sun_light.directional_shadow_max_distance = 92.0
	sun_light.shadow_bias = 0.035
	sun_light.shadow_blur = 1.6
	add_child(sun_light)

	fill_light = DirectionalLight3D.new()
	fill_light.light_energy = 0.26
	fill_light.light_color = Color(0.76, 0.88, 1.0)
	fill_light.rotation_degrees = Vector3(-28, 145, 0)
	add_child(fill_light)

	cam = Camera3D.new()
	cam.fov = 52.0
	cam.far = 420.0
	add_child(cam)
	cam.make_current()

	terrain = TerrainWorld.new()
	add_child(terrain)

	sim = VehicleController.new()

	# Build Enclosed 3D AAA Garage Studio Showroom + Rotating Pedestal + ReflectionProbe!
	_build_garage_studio()

	# Soft radial billboard particles (dust, fiery nitro, river spray, shattered wood & gold confetti!)
	_mat_fx_dust = PbrMaterials.make_particle_mat(Color(0.84, 0.76, 0.62, 0.62))
	_mat_fx_nitro = PbrMaterials.make_particle_mat(Color(0.32, 0.88, 1.0, 0.92), 2.8)
	_mat_fx_water = PbrMaterials.make_particle_mat(Color(0.68, 0.94, 1.0, 0.78), 0.3)
	_mat_fx_wood = PbrMaterials.make_particle_mat(Color(0.76, 0.52, 0.26, 0.94), 0.15)
	_mat_fx_gold = PbrMaterials.make_particle_mat(Color(1.0, 0.84, 0.22, 0.98), 2.6)

	var fx_mesh := QuadMesh.new()
	fx_mesh.size = Vector2(0.55, 0.55)
	for _i in range(56):
		var mi := MeshInstance3D.new()
		mi.mesh = fx_mesh
		mi.visible = false
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)
		_fx_pool.append({"node": mi, "vel": Vector3.ZERO, "life": 0.0, "max_life": 0.5})

	# Soft ambient 3D weather sprites (delicate snow / sakura / embers / rain — NEVER cubes!)
	var w_mesh := QuadMesh.new()
	w_mesh.size = Vector2(0.24, 0.24)
	for _i in range(30):
		var wi := MeshInstance3D.new()
		wi.mesh = w_mesh
		wi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(wi)
		_weather_nodes.append({"node": wi, "off": Vector3(randf_range(-16, 20), randf_range(0, 12), randf_range(-6, 5)), "ph": randf() * TAU})

func _build_garage_studio() -> void:
	garage_studio_node = Node3D.new()
	garage_studio_node.visible = false
	add_child(garage_studio_node)

	# 1. Glossy Epoxy Workshop Floor (28x28m)
	var floor_mi := MeshInstance3D.new()
	var fl_m := PlaneMesh.new(); fl_m.size = Vector2(28.0, 28.0)
	floor_mi.mesh = fl_m
	floor_mi.material_override = PbrMaterials.get_garage_floor_material()
	floor_mi.position = Vector3(0, -0.11, 0)
	garage_studio_node.add_child(floor_mi)

	# 2. Enclosed Ribbed Architectural Studio Walls (4 sides + dark ceiling)
	var wall_mat := PbrMaterials.get_garage_wall_material()
	var wall_specs := [
		[Vector3(28.0, 11.0, 0.4), Vector3(0, 5.2, -11.5)],
		[Vector3(28.0, 11.0, 0.4), Vector3(0, 5.2, 11.5)],
		[Vector3(0.4, 11.0, 24.0), Vector3(-13.5, 5.2, 0)],
		[Vector3(0.4, 11.0, 24.0), Vector3(13.5, 5.2, 0)],
		[Vector3(28.0, 0.4, 24.0), Vector3(0, 10.6, 0)],
	]
	for ws in wall_specs:
		var wm := MeshInstance3D.new()
		var bm := BoxMesh.new(); bm.size = ws[0]
		wm.mesh = bm; wm.material_override = wall_mat; wm.position = ws[1]
		garage_studio_node.add_child(wm)

	# 3. Studio LED Accent Strips along back/side walls & Overhead Softbox Light Bars
	var mat_led_cyan := StandardMaterial3D.new()
	mat_led_cyan.albedo_color = Color(0.28, 0.86, 1.0)
	mat_led_cyan.emission_enabled = true; mat_led_cyan.emission = Color(0.18, 0.80, 1.0); mat_led_cyan.emission_energy_multiplier = 2.4
	var mat_led_white := StandardMaterial3D.new()
	mat_led_white.albedo_color = Color(1.0, 0.98, 0.95)
	mat_led_white.emission_enabled = true; mat_led_white.emission = Color(0.95, 0.98, 1.0); mat_led_white.emission_energy_multiplier = 2.8
	var mat_led_amber := StandardMaterial3D.new()
	mat_led_amber.albedo_color = Color(1.0, 0.72, 0.16)
	mat_led_amber.emission_enabled = true; mat_led_amber.emission = Color(1.0, 0.68, 0.14); mat_led_amber.emission_energy_multiplier = 2.2

	for x_off: float in [-7.5, -2.5, 2.5, 7.5]:
		var strip := MeshInstance3D.new()
		var sm := BoxMesh.new(); sm.size = Vector3(0.16, 7.5, 0.16)
		strip.mesh = sm; strip.material_override = mat_led_cyan if int(absf(x_off)) % 5 == 2 else mat_led_amber
		strip.position = Vector3(x_off, 4.0, -11.2)
		garage_studio_node.add_child(strip)

	for z_off: float in [-3.4, 0.0, 3.4]:
		var softbox := MeshInstance3D.new()
		var sbm := BoxMesh.new(); sbm.size = Vector3(9.5, 0.14, 0.68)
		softbox.mesh = sbm; softbox.material_override = mat_led_white
		softbox.position = Vector3(0, 7.8, z_off)
		garage_studio_node.add_child(softbox)

	# 4. Studio Overhead Key SpotLight + Cool Cyan Rim Light + Subtle Warm Accent Light + ReflectionProbe
	var key_spot := SpotLight3D.new()
	key_spot.light_color = Color(0.96, 0.98, 1.0)
	key_spot.light_energy = 5.4
	key_spot.spot_range = 18.0
	key_spot.spot_angle = 50.0
	key_spot.position = Vector3(0.8, 7.4, 2.2)
	key_spot.rotation_degrees = Vector3(-72, 0, 0)
	garage_studio_node.add_child(key_spot)

	var rim_l := OmniLight3D.new()
	rim_l.light_color = Color(0.24, 0.82, 1.0)
	rim_l.light_energy = 2.9
	rim_l.omni_range = 15.0
	rim_l.position = Vector3(-4.5, 3.0, -4.0)
	garage_studio_node.add_child(rim_l)

	var warm_l := OmniLight3D.new()
	warm_l.light_color = Color(0.92, 0.86, 0.78)
	warm_l.light_energy = 1.2
	warm_l.omni_range = 14.0
	warm_l.position = Vector3(5.2, 2.6, 3.6)
	garage_studio_node.add_child(warm_l)

	var probe := ReflectionProbe.new()
	probe.size = Vector3(26.0, 11.0, 22.0)
	probe.position = Vector3(0.0, 4.0, 0.0)
	probe.intensity = 1.15
	probe.update_mode = ReflectionProbe.UPDATE_ONCE
	garage_studio_node.add_child(probe)

	# 5. Sleek Rotating 3D Showroom Turntable Pedestal
	turntable_node = Node3D.new()
	var ring := MeshInstance3D.new()
	var rm := CylinderMesh.new()
	rm.top_radius = 3.30; rm.bottom_radius = 3.42; rm.height = 0.22; rm.radial_segments = 48
	ring.mesh = rm; ring.material_override = mat_led_cyan
	turntable_node.add_child(ring)

	var disc := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 3.12; cm.bottom_radius = 3.18; cm.height = 0.26; cm.radial_segments = 48
	disc.mesh = cm
	var disc_mat := StandardMaterial3D.new()
	disc_mat.albedo_color = Color(0.06, 0.09, 0.14)
	disc_mat.metallic = 0.88
	disc_mat.roughness = 0.16
	disc_mat.clearcoat_enabled = true
	disc_mat.clearcoat = 0.8
	disc.material_override = disc_mat
	disc.position.y = 0.02
	turntable_node.add_child(disc)
	garage_studio_node.add_child(turntable_node)

func _apply_biome_atmosphere(biome_id: String) -> void:
	var b: Dictionary = GameData.BIOMES[biome_id]
	var env := world_env.environment
	var is_night := biome_id in ["dubai", "tokyo"]

	sky_mat.set_shader_parameter("sky_top_color", b["sky_top"])
	sky_mat.set_shader_parameter("sky_mid_color", (b["sky_top"] as Color).lerp(b["sky_horizon"], 0.52))
	sky_mat.set_shader_parameter("sky_horizon_color", b["sky_horizon"])
	sky_mat.set_shader_parameter("ground_color", (b["fog_color"] as Color).darkened(0.28))
	sky_mat.set_shader_parameter("sun_tint", b["sun_color"])
	sky_mat.set_shader_parameter("star_intensity", 1.0 if is_night else 0.0)
	sky_mat.set_shader_parameter("cloud_coverage", 0.34 if is_night else (0.28 if biome_id in ["desert", "cairo"] else 0.56))
	if biome_id in ["baghdad", "desert", "cairo"]:
		sky_mat.set_shader_parameter("cloud_lit_color", Color(1.0, 0.88, 0.66))
		sky_mat.set_shader_parameter("cloud_shadow_color", Color(0.62, 0.36, 0.32))
	elif biome_id == "volcano":
		sky_mat.set_shader_parameter("cloud_lit_color", Color(0.82, 0.36, 0.18))
		sky_mat.set_shader_parameter("cloud_shadow_color", Color(0.18, 0.07, 0.06))
	elif is_night:
		sky_mat.set_shader_parameter("cloud_lit_color", Color(0.28, 0.30, 0.48))
		sky_mat.set_shader_parameter("cloud_shadow_color", Color(0.08, 0.10, 0.18))
	else:
		sky_mat.set_shader_parameter("cloud_lit_color", Color(1.0, 0.99, 0.96))
		sky_mat.set_shader_parameter("cloud_shadow_color", Color(0.54, 0.66, 0.82))

	env.fog_light_color = b["fog_color"]
	env.fog_density = 0.0040 if biome_id in ["volcano", "forest", "snow"] else 0.0022
	env.ambient_light_energy = 0.42 if is_night else 0.54

	var q := int(GameData.save.get("settings", {}).get("quality", 2))
	env.glow_enabled = (q >= 1)
	sun_light.light_color = b["sun_color"]
	sun_light.light_energy = float(b["sun_energy"]) * (0.72 if is_night else 0.88)
	sun_light.rotation_degrees = Vector3(float(b["sun_pitch"]), -38.0, 0.0)
	sun_light.shadow_enabled = (q >= 1)

	# Tint tire dust material to match active biome road surface!
	var dust_col := Color(0.76, 0.68, 0.56, 0.55)
	if biome_id in ["desert", "cairo", "baghdad"]:
		dust_col = Color(0.88, 0.72, 0.44, 0.60)
	elif biome_id == "snow":
		dust_col = Color(0.92, 0.96, 1.0, 0.65)
	elif biome_id == "volcano":
		dust_col = Color(0.32, 0.24, 0.22, 0.65)
	elif is_night:
		dust_col = Color(0.55, 0.62, 0.72, 0.35)
	_mat_fx_dust.albedo_color = dust_col

	# Soft feathered weather sprites (invisible in "clear" sunny biomes to avoid floating dots!)
	var w_type: String = b["weather"]
	var show_weather := (q >= 1) and (w_type != "clear")
	var w_mat: StandardMaterial3D
	var w_scale := Vector3.ONE
	match w_type:
		"sakura":
			w_mat = PbrMaterials.make_particle_mat(Color(1.0, 0.72, 0.86, 0.88), 0.8)
			w_scale = Vector3(0.85, 0.55, 1.0)
		"embers":
			w_mat = PbrMaterials.make_particle_mat(Color(1.0, 0.52, 0.14, 0.95), 2.8)
			w_scale = Vector3(0.65, 0.65, 1.0)
		"snow":
			w_mat = PbrMaterials.make_particle_mat(Color(0.95, 0.98, 1.0, 0.78))
			w_scale = Vector3(0.75, 0.75, 1.0)
		"rain":
			w_mat = PbrMaterials.make_particle_mat(Color(0.68, 0.88, 1.0, 0.52))
			w_scale = Vector3(0.22, 2.6, 1.0)
		_:
			w_mat = PbrMaterials.make_particle_mat(Color(1.0, 0.86, 0.58, 0.32))
			w_scale = Vector3(0.55, 0.55, 1.0)

	for wn in _weather_nodes:
		var mi := wn["node"] as MeshInstance3D
		mi.material_override = w_mat
		mi.scale = w_scale
		mi.visible = show_weather

func _rebuild_scene_for_selection() -> void:
	var b_id: String = GameData.save["selected_biome"]
	var v_id: String = GameData.save["selected_vehicle"]
	var mode: String = GameData.save["selected_mode"]
	var skin_id: String = GameData.save["equipped_skins"].get(v_id, "stock")
	var gadget_id: String = GameData.save["equipped_gadget"]

	_apply_biome_atmosphere(b_id)
	terrain.setup(b_id, mode)
	sim.reset(v_id, b_id, mode, terrain)

	if player_veh.has("root") and is_instance_valid(player_veh["root"]):
		(player_veh["root"] as Node3D).queue_free()
	if player_veh.has("contact_shadow") and is_instance_valid(player_veh["contact_shadow"]):
		(player_veh["contact_shadow"] as Node3D).queue_free()
	player_veh = VehicleBuilder.build_vehicle_3d(v_id, skin_id, gadget_id, b_id, phase == Phase.GARAGE)
	add_child(player_veh["root"])
	add_child(player_veh["contact_shadow"])

	_sync_3d_vehicles(0.0)

func _sync_3d_vehicles(dt: float) -> void:
	if not player_veh.has("root"):
		return
	var pr := player_veh["root"] as Node3D
	# Exact hub-midpoint placement matching VehicleController 1:1 (ZERO clipping/pivot drift!)
	pr.position = Vector3(sim.pos.x, sim.pos.y, 0.0)
	pr.rotation = Vector3(0.0, 0.0, sim.angle)

	var bp := player_veh["body_pivot"] as Node3D
	bp.scale = Vector3(1.0 + (1.0 - sim.squash_y) * 0.30, sim.squash_y, 1.0)
	var idle_bob := sin(_elapsed * 5.5) * 0.025 if phase != Phase.PLAYING else 0.0
	bp.position.y = float(player_veh["base_body_y"]) + idle_bob
	bp.rotation.z = sim.body_pitch_vis if phase == Phase.PLAYING else 0.0

	# Animated G-force driver helmet lean + landing nod!
	var dp: Node3D = player_veh.get("driver_pivot", null)
	if dp != null:
		var target_lean := 0.0
		if phase == Phase.PLAYING:
			target_lean = clampf(-sim.throttle_smooth * 0.20 - (0.14 if sim.nitro_active else 0.0) + (1.0 - sim.squash_y) * 0.65, -0.30, 0.26)
		else:
			target_lean = sin(_elapsed * 2.4) * 0.05
		dp.rotation.z = lerpf(dp.rotation.z, target_lean, clampf(maxf(dt, 0.016) * 10.0, 0.0, 1.0))

	# Soft AO Ground Contact Shadow directly beneath car (hugs road slope & fades when airborne!)
	var cs: MeshInstance3D = player_veh.get("contact_shadow", null)
	if cs != null and is_instance_valid(cs):
		var wr := float(player_veh.get("wheel_r", 0.58))
		if phase == Phase.GARAGE:
			cs.position = Vector3(sim.pos.x, sim.pos.y - wr + 0.025, 0.0)
			cs.rotation = Vector3.ZERO
			cs.scale = Vector3(1.0, 1.0, 1.0)
			cs.visible = true
		else:
			var sy := terrain.get_surface_y(sim.pos.x)
			var sy_f := terrain.get_surface_y(sim.pos.x + 1.2)
			var sy_r := terrain.get_surface_y(sim.pos.x - 1.2)
			var alt := maxf(0.0, (sim.pos.y - wr) - sy)
			var fade := clampf(1.0 - alt / 4.2, 0.0, 1.0)
			cs.visible = fade > 0.04
			cs.position = Vector3(sim.pos.x, sy + 0.045, 0.0)
			cs.rotation = Vector3(0.0, 0.0, atan2(sy_f - sy_r, 2.4))
			var sc_s := lerpf(0.55, 1.05, fade)
			cs.scale = Vector3(sc_s, 1.0, sc_s)

	# Spin all 4 (or 6 for Titan 6x6!) real 3D wheels + animate live per-axle suspension bounce!
	var spin_dir := -sim.wheel_spin if phase == Phase.PLAYING else -_elapsed * 2.0
	for w in player_veh["rear_wheels"]:
		var wn := w as Node3D
		wn.rotation.z = spin_dir
		wn.position.y = sim.rear_wheel_off if phase == Phase.PLAYING else 0.0
	for w in player_veh["front_wheels"]:
		var wn := w as Node3D
		wn.rotation.z = spin_dir
		wn.position.y = sim.front_wheel_off if phase == Phase.PLAYING else 0.0

	# Dynamic Brake Taillight Flare when braking!
	var tail_mat: StandardMaterial3D = player_veh.get("mat_taillight", null)
	if tail_mat != null:
		tail_mat.emission_energy_multiplier = 6.2 if (sim.braking_active and phase == Phase.PLAYING) else 2.2

	# Glowing Nitro flame cone
	var nf := player_veh["nitro_flame"] as Node3D
	nf.visible = sim.nitro_active and phase == Phase.PLAYING
	if nf.visible:
		var pulse := 0.85 + sin(_elapsed * 42.0) * 0.25
		nf.scale = Vector3(pulse, 0.9 + pulse * 0.15, 0.9 + pulse * 0.15)

	# Flowing 3D scarf animation
	var scarf_arr: Array = player_veh["scarf_nodes"]
	for i in range(scarf_arr.size()):
		var sn := scarf_arr[i] as Node3D
		sn.rotation.z = sin(_elapsed * 14.0 - float(i) * 0.85) * (0.14 + clampf(sim.speed_kmh / 160.0, 0.0, 0.25))

func _spawn_fx(world_pos: Vector3, vel: Vector3, mat: Material, life := 0.45) -> void:
	for p in _fx_pool:
		if float(p["life"]) <= 0.0:
			var mi := p["node"] as MeshInstance3D
			mi.position = world_pos
			mi.material_override = mat
			mi.scale = Vector3.ONE
			mi.visible = true
			p["vel"] = vel
			p["life"] = life
			p["max_life"] = life
			return

func _update_fx_and_weather(dt: float) -> void:
	for p in _fx_pool:
		if float(p["life"]) > 0.0:
			p["life"] -= dt
			var mi := p["node"] as MeshInstance3D
			if float(p["life"]) <= 0.0:
				mi.visible = false
			else:
				var v: Vector3 = p["vel"]
				v.y -= 9.5 * dt
				p["vel"] = v
				mi.position += v * dt
				var sc := clampf(float(p["life"]) / float(p["max_life"]), 0.1, 1.0)
				mi.scale = Vector3.ONE * sc

	# Ambient biome 3D weather around camera
	var w_type: String = GameData.BIOMES[GameData.save["selected_biome"]]["weather"]
	for wn in _weather_nodes:
		var mi := wn["node"] as MeshInstance3D
		if not mi.visible:
			continue
		var off: Vector3 = wn["off"]
		if w_type == "embers":
			off.y += 2.8 * dt
			off.x += sin(_elapsed * 3.0 + float(wn["ph"])) * 1.4 * dt
			if off.y > 12.0: off.y = -1.0
		elif w_type == "rain":
			off.y -= 14.0 * dt
			off.x -= 3.5 * dt
			if off.y < -2.0: off.y = 12.0; off.x = randf_range(-12, 22)
		else:
			off.y -= 1.6 * dt
			off.x -= (1.5 + sin(_elapsed * 2.0 + float(wn["ph"]))) * dt
			if off.y < -2.0: off.y = 12.0
			if off.x < -16.0: off.x = 20.0
		wn["off"] = off
		mi.position = Vector3(sim.pos.x + off.x, sim.pos.y + off.y, off.z)
		mi.rotation.y += dt * 3.2

func _process(dt: float) -> void:
	_elapsed += dt
	if _toast_timer > 0.0:
		_toast_timer -= dt
		if _toast_timer <= 0.0 and toast_label:
			toast_label.visible = false

	var gas := in_gas or _touch_gas
	var brake := in_brake or _touch_brake
	var nitro := in_nitro or _touch_nitro

	if phase == Phase.PLAYING:
		terrain.ensure_generated(sim.pos.x + 115.0)
		var ev := sim.step(dt, gas, brake, nitro, terrain, GameData.save["selected_mode"])
		terrain.update_world(dt * sim.current_time_scale, _elapsed, sim.pos.x)
		AudioMgr.set_engine_state(sim.rpm, not sim.crashed and not sim.victory and sim.fuel > 0.0, sim.nitro_active, sim.slow_mo_intensity)
		AudioMgr.set_music_active(true)

		if ev["impact"] or ev["boost"]:
			_cam_shake = maxf(_cam_shake, 0.35)
		if ev["smashed"]:
			var sp_v: Vector3 = ev["smashed_pos"]
			for _k in range(8):
				_spawn_fx(sp_v + Vector3(randf_range(-0.3, 0.3), randf_range(0.0, 0.5), randf_range(-0.3, 0.3)), Vector3(randf_range(-3.0, 7.5), randf_range(3.5, 8.2), randf_range(-2.6, 2.6)), _mat_fx_wood, 0.65)
		if ev["crash"]:
			_cam_shake = 0.65
			_end_delay = 1.05
		if ev["victory"]:
			_end_delay = 1.05
			# Celebratory in-world finish-line spark burst (non-blocking, NO cutscene!)
			for _k in range(18):
				var m_c := _mat_fx_gold if _k % 2 == 0 else _mat_fx_nitro
				_spawn_fx(Vector3(sim.pos.x + randf_range(-1.0, 2.5), sim.pos.y + randf_range(0.5, 3.0), randf_range(-1.5, 1.5)), Vector3(randf_range(-4.0, 6.0), randf_range(4.5, 10.5), randf_range(-3.0, 3.0)), m_c, 0.95)
		if ev["game_over"]:
			_finish_run()

		if (sim.crashed or sim.victory) and _end_delay > 0.0:
			_end_delay -= dt
			if _end_delay <= 0.0:
				_finish_run()

		# Emit live 3D tire dust / nitro sparks / river splashes
		if not sim.airborne and absf(sim.vel.x) > 4.0 and randf() < 0.45:
			_spawn_fx(Vector3(sim.pos.x - 1.1, sim.pos.y - 0.5, randf_range(-0.6, 0.6)), Vector3(-sim.vel.x * 0.25, randf_range(1.2, 2.8), randf_range(-0.6, 0.6)), _mat_fx_dust, 0.42)
		if sim.nitro_active:
			_spawn_fx(Vector3(sim.pos.x - 1.8, sim.pos.y + 0.1, randf_range(-0.2, 0.2)), Vector3(-12.0, randf_range(-0.5, 1.4), randf_range(-0.5, 0.5)), _mat_fx_nitro, 0.28)
		if sim.hazard_alert == "عبور نهر جارٍ!" and randf() < 0.65:
			_spawn_fx(Vector3(sim.pos.x, sim.pos.y - 0.3, randf_range(-0.8, 0.8)), Vector3(-sim.vel.x * 0.2, randf_range(2.8, 5.2), randf_range(-1.2, 1.2)), _mat_fx_water, 0.45)

		_sync_3d_vehicles(dt)
		_update_fx_and_weather(dt)
		_update_race_camera(dt)

		_hud_accum += dt
		if _hud_accum >= 0.05:
			_hud_accum = 0.0
			_update_hud()
	elif phase == Phase.GARAGE:
		AudioMgr.set_engine_state(0.14, false, false, 0.0)
		AudioMgr.set_music_active(false)
		cam.fov = lerpf(cam.fov, 48.0, clampf(dt * 6.0, 0.0, 1.0))
		for wn in _weather_nodes:
			(wn["node"] as MeshInstance3D).visible = false
		garage_studio_node.visible = true
		terrain.visible = false
		world_env.environment.fog_enabled = false
		sun_light.visible = false
		garage_studio_node.position = Vector3(sim.pos.x, sim.pos.y - float(player_veh.get("wheel_r", 0.6)) - 0.14, 0.0)
		turntable_node.rotation.y = _elapsed * 0.55
		if not _garage_dragging:
			_garage_yaw += dt * 0.40
		_sync_3d_vehicles(dt)
		_update_garage_camera(dt)
	else:
		AudioMgr.set_engine_state(0.14, false, false, 0.0)
		AudioMgr.set_music_active(false)
		cam.fov = lerpf(cam.fov, 52.0, clampf(dt * 6.0, 0.0, 1.0))
		garage_studio_node.visible = false
		terrain.visible = true
		world_env.environment.fog_enabled = true
		sun_light.visible = true
		_sync_3d_vehicles(dt)
		_update_fx_and_weather(dt)
		# Heroic scenic Title Camera framing the real 3D car + textured highway + alpine mountain skyline!
		var target_pos := Vector3(sim.pos.x + 2.4 + sin(_elapsed * 0.45) * 0.6, sim.pos.y + 2.5, 9.8)
		cam.position = cam.position.lerp(target_pos, clampf(dt * 4.0, 0.0, 1.0))
		cam.look_at(Vector3(sim.pos.x + 3.8, sim.pos.y + 1.4, -4.0), Vector3.UP)

func _update_garage_camera(dt: float) -> void:
	# Orbit camera around the real 3D car inside the enclosed studio room
	var center := Vector3(sim.pos.x, sim.pos.y + 0.35, 0.0)
	var dist := 6.0
	var cx := cos(_garage_pitch) * sin(_garage_yaw) * dist
	var cy := sin(_garage_pitch) * dist + 0.85
	var cz := cos(_garage_pitch) * cos(_garage_yaw) * dist
	var desired := center + Vector3(cx, cy, cz)
	cam.position = cam.position.lerp(desired, clampf(dt * 9.0, 0.0, 1.0))
	var right_dir := cam.global_transform.basis.x
	cam.look_at(center - right_dir * 1.15, Vector3.UP)

func _update_race_camera(dt: float) -> void:
	_cam_shake = maxf(0.0, _cam_shake - dt * 1.6)
	var shake_v := Vector3(randf_range(-1, 1), randf_range(-1, 1), 0) * _cam_shake * 0.35

	# Dynamic Speed & Nitro FOV Expansion (52 deg -> 64 deg on Nitro boost!)
	var target_fov := 64.0 if sim.nitro_active else (52.0 + clampf(sim.speed_kmh / 190.0, 0.0, 6.0))
	cam.fov = lerpf(cam.fov, target_fov, clampf(dt * 5.2, 0.0, 1.0))

	if camera_mode == 0:
		# Heroic 2.5D Side Action Camera with smart airborne landing sightline + flip slow-mo zoom!
		var ground_y := terrain.get_surface_y(sim.pos.x)
		var air_alt := maxf(0.0, sim.pos.y - ground_y - 1.5)
		var speed_pull := clampf(sim.speed_kmh / 180.0, 0.0, 1.0) * 2.6
		var air_pull := clampf(air_alt / 8.0, 0.0, 1.0) * 3.4
		var slow_zoom := sim.slow_mo_intensity * 2.6
		var z_dist := 12.8 + speed_pull + air_pull - slow_zoom
		var look_ahead := 4.0 + clampf(sim.vel.x * 0.16, 0.0, 4.5)
		var desired := Vector3(sim.pos.x + look_ahead, sim.pos.y + 2.4 + air_alt * 0.15, z_dist) + shake_v
		cam.position = cam.position.lerp(desired, clampf(dt * 7.5, 0.0, 1.0))
		cam.look_at(Vector3(sim.pos.x + look_ahead * 0.85, sim.pos.y + 0.6, 0.0), Vector3.UP)
	elif camera_mode == 1:
		# Dynamic 3D Chase Camera behind & above car looking down the 3D mountain highway!
		var desired := Vector3(sim.pos.x - 6.8, sim.pos.y + 3.6, 3.6) + shake_v
		cam.position = cam.position.lerp(desired, clampf(dt * 8.0, 0.0, 1.0))
		cam.look_at(Vector3(sim.pos.x + 12.0, sim.pos.y + 0.8, 0.0), Vector3.UP)
	else:
		# First-Person 3D Cockpit Hood Camera looking straight down the real 3D track!
		var hood := Vector3(sim.pos.x + cos(sim.angle) * 0.65, sim.pos.y + sin(sim.angle) * 0.65 + 1.08, 0.0)
		cam.position = hood + shake_v * 0.25
		var fwd := Vector3(cos(sim.angle), sin(sim.angle) - 0.06, 0.0)
		cam.look_at(hood + fwd * 14.0, Vector3.UP)

func _finish_run() -> void:
	if phase == Phase.GAMEOVER:
		return
	AudioMgr.set_engine_state(0.14, false, false, 0.0)
	AudioMgr.set_music_active(false)
	_touch_gas = false; _touch_brake = false; _touch_nitro = false
	_victory_doubled = false
	_last_run_result = GameData.record_run_progress(
		sim.distance_m, sim.total_flips, sim.run_coins,
		GameData.save["selected_biome"], sim.victory
	)
	_set_phase(Phase.GAMEOVER)

func _unhandled_input(event: InputEvent) -> void:
	# Keyboard controls (Desktop / Gamepad / Testing)
	if event is InputEventKey:
		var k := event as InputEventKey
		if k.keycode == KEY_RIGHT or k.keycode == KEY_D:
			in_gas = k.pressed
		elif k.keycode == KEY_LEFT or k.keycode == KEY_A:
			in_brake = k.pressed
		elif k.keycode == KEY_SPACE:
			in_nitro = k.pressed
		elif k.pressed and not k.echo:
			if k.keycode == KEY_C and phase == Phase.PLAYING:
				_cycle_camera()
			elif k.keycode == KEY_ESCAPE:
				_handle_back_action()

	# Interactive 360° 3D Garage Turntable Drag (right side of viewport!)
	if phase == Phase.GARAGE:
		var vp_w := get_viewport().get_visible_rect().size.x
		if event is InputEventMouseButton:
			var mb := event as InputEventMouseButton
			if mb.button_index == MOUSE_BUTTON_LEFT:
				if mb.pressed and mb.position.x > vp_w * 0.48:
					_garage_dragging = true
					_garage_last_ptr = mb.position
				elif not mb.pressed:
					_garage_dragging = false
		elif event is InputEventMouseMotion and _garage_dragging:
			var mm := event as InputEventMouseMotion
			var d := mm.position - _garage_last_ptr
			_garage_last_ptr = mm.position
			_garage_yaw -= d.x * 0.012
			_garage_pitch = clampf(_garage_pitch + d.y * 0.007, 0.04, 0.68)
		elif event is InputEventScreenTouch:
			var st := event as InputEventScreenTouch
			if st.pressed and st.position.x > vp_w * 0.48:
				_garage_dragging = true
				_garage_last_ptr = st.position
			elif not st.pressed:
				_garage_dragging = false
		elif event is InputEventScreenDrag and _garage_dragging:
			var sd := event as InputEventScreenDrag
			_garage_yaw -= sd.relative.x * 0.012
			_garage_pitch = clampf(_garage_pitch + sd.relative.y * 0.007, 0.04, 0.68)

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST:
		_handle_back_action()
	elif what == NOTIFICATION_APPLICATION_PAUSED:
		if phase == Phase.PLAYING:
			_set_phase(Phase.PAUSED)

func _handle_back_action() -> void:
	if phase in [Phase.GARAGE, Phase.STAGES, Phase.SHOP, Phase.REWARDS, Phase.SETTINGS]:
		_set_phase(Phase.TITLE)
	elif phase == Phase.PLAYING:
		_set_phase(Phase.PAUSED)
	elif phase in [Phase.PAUSED, Phase.GAMEOVER]:
		NativeBridge.maybe_show_interstitial_on_exit()
		_rebuild_scene_for_selection()
		_set_phase(Phase.TITLE)
	elif phase == Phase.TITLE:
		var now := Time.get_ticks_msec()
		if now - _last_back_ms < 2000:
			get_tree().quit()
		else:
			_last_back_ms = now
			show_toast("اضغط رجوع مرة أخرى للخروج")

func show_toast(msg: String) -> void:
	if toast_label:
		toast_label.text = msg
		toast_label.visible = true
		_toast_timer = 2.6

# ==============================================================================
# NATIVE ARABIC RTL UI BUILDER
# ==============================================================================
func _setup_ui() -> void:
	ui_layer = CanvasLayer.new()
	add_child(ui_layer)

	title_panel = Control.new()
	title_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	ui_layer.add_child(title_panel)

	garage_panel = Control.new()
	garage_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	garage_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui_layer.add_child(garage_panel)

	modal_overlay = Control.new()
	modal_overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	ui_layer.add_child(modal_overlay)

	hud_panel = Control.new()
	hud_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	hud_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui_layer.add_child(hud_panel)
	_build_hud_ui()

	# Floating Arabic Toast Banner
	toast_label = UiTheme.make_label("", 18, Color(0.92, 1.0, 0.94), HORIZONTAL_ALIGNMENT_CENTER)
	toast_label.add_theme_stylebox_override("normal", UiTheme.panel_box(Color(0.05, 0.14, 0.12, 0.94), Color(0.18, 0.86, 0.56, 0.85), 18, 2, 12))
	toast_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	toast_label.offset_top = 18
	toast_label.offset_left = -260
	toast_label.offset_right = 260
	toast_label.visible = false
	ui_layer.add_child(toast_label)

func _set_phase(next: Phase) -> void:
	phase = next
	title_panel.visible = (phase == Phase.TITLE)
	garage_panel.visible = (phase == Phase.GARAGE)
	hud_panel.visible = (phase == Phase.PLAYING)
	modal_overlay.visible = (phase in [Phase.STAGES, Phase.SHOP, Phase.REWARDS, Phase.SETTINGS, Phase.PAUSED, Phase.GAMEOVER])

	var in_garage := (phase == Phase.GARAGE)
	garage_studio_node.visible = in_garage
	terrain.visible = not in_garage
	world_env.environment.fog_enabled = not in_garage
	sun_light.visible = not in_garage
	if not in_garage:
		_apply_biome_atmosphere(GameData.save["selected_biome"])

	# Sync Fresnel automotive clearcoat reflections to indoor studio vs active biome sky!
	var body_sm: ShaderMaterial = player_veh.get("mat_body", null) as ShaderMaterial
	if body_sm != null:
		if in_garage:
			body_sm.set_shader_parameter("sky_reflect_top", Color(0.26, 0.78, 1.0))
			body_sm.set_shader_parameter("sky_reflect_horizon", Color(0.95, 0.98, 1.0))
			body_sm.set_shader_parameter("ground_reflect", Color(0.06, 0.09, 0.14))
			body_sm.set_shader_parameter("reflect_strength", 0.82)
		else:
			var b_cur: Dictionary = GameData.BIOMES.get(GameData.save["selected_biome"], GameData.BIOMES["highlands"])
			body_sm.set_shader_parameter("sky_reflect_top", b_cur["sky_top"])
			body_sm.set_shader_parameter("sky_reflect_horizon", b_cur["sky_horizon"])
			body_sm.set_shader_parameter("ground_reflect", (b_cur["dirt_color"] as Color).darkened(0.45))
			body_sm.set_shader_parameter("reflect_strength", 0.64)

	# Adjust live car headlight beam energy for night vs daytime vs indoor garage
	var hl: SpotLight3D = player_veh.get("headlight", null)
	if hl != null:
		var bid := String(GameData.save["selected_biome"])
		if in_garage:
			hl.light_energy = 0.8
		elif bid in ["dubai", "tokyo", "volcano"]:
			hl.light_energy = 4.6
		elif bid == "baghdad":
			hl.light_energy = 2.6
		else:
			hl.light_energy = 0.9

	match phase:
		Phase.TITLE:
			_build_title_ui()
		Phase.GARAGE:
			_build_garage_ui()
		Phase.STAGES:
			_build_stages_modal()
		Phase.SHOP:
			_build_shop_modal()
		Phase.REWARDS:
			_build_rewards_modal()
		Phase.SETTINGS:
			_build_settings_modal()
		Phase.PAUSED:
			_build_pause_modal()
		Phase.GAMEOVER:
			_build_gameover_modal()
		Phase.PLAYING:
			_update_hud()

func _clear_ctrl(c: Control) -> void:
	for ch in c.get_children():
		ch.queue_free()

func _start_race() -> void:
	AudioMgr.play_click()
	_rebuild_scene_for_selection()
	_set_phase(Phase.PLAYING)

func _cycle_camera() -> void:
	AudioMgr.play_click()
	camera_mode = (camera_mode + 1) % 3
	GameData.save["settings"]["camera_mode"] = camera_mode
	GameData.persist()
	_update_hud()

# --- 1. TITLE SCREEN OVERLAY ---
func _build_title_ui() -> void:
	_clear_ctrl(title_panel)
	var b: Dictionary = GameData.BIOMES[GameData.save["selected_biome"]]
	var v: Dictionary = GameData.VEHICLES[GameData.save["selected_vehicle"]]
	var active_mode: String = GameData.save["selected_mode"]
	var mode_meta: Dictionary = GameData.GAME_MODES.get(active_mode, GameData.GAME_MODES["stages"])

	# Top Bar (Left: Sound/Settings/Rewards/Shop · Right: Free Gem + Coins & Gems)
	var top := HBoxContainer.new()
	top.set_anchors_preset(Control.PRESET_TOP_WIDE)
	top.offset_left = 20; top.offset_right = -20; top.offset_top = 16; top.offset_bottom = 68
	top.add_theme_constant_override("separation", 10)
	title_panel.add_child(top)

	var mute_btn := Button.new()
	mute_btn.custom_minimum_size = Vector2(52, 46)
	UiTheme.set_btn_icon(mute_btn, "sound_off" if bool(GameData.save["settings"]["muted"]) else "sound_on", 22)
	mute_btn.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	UiTheme.style_button(mute_btn, Color(0.08, 0.12, 0.20, 0.88), Color(0.4, 0.5, 0.65, 0.45), Color.WHITE, 16)
	mute_btn.pressed.connect(func():
		GameData.save["settings"]["muted"] = not bool(GameData.save["settings"]["muted"])
		GameData.persist()
		_build_title_ui()
	)
	top.add_child(mute_btn)

	var set_btn := Button.new(); set_btn.text = "الإعدادات"
	UiTheme.style_button(set_btn, Color(0.08, 0.12, 0.20, 0.88), Color(0.4, 0.5, 0.65, 0.45), Color.WHITE, 16)
	set_btn.pressed.connect(func(): AudioMgr.play_click(); _set_phase(Phase.SETTINGS))
	top.add_child(set_btn)

	var rew_btn := Button.new(); rew_btn.text = "المهام والهدايا"
	UiTheme.style_button(rew_btn, Color(0.16, 0.12, 0.06, 0.90), Color(0.98, 0.76, 0.18, 0.7), Color(1.0, 0.92, 0.65), 16)
	rew_btn.pressed.connect(func(): AudioMgr.play_click(); _set_phase(Phase.REWARDS))
	top.add_child(rew_btn)

	var shop_btn := Button.new(); shop_btn.text = "المتجر"
	UiTheme.style_button(shop_btn, Color(0.06, 0.16, 0.24, 0.90), Color(0.22, 0.80, 0.98, 0.7), Color(0.75, 0.95, 1.0), 16)
	shop_btn.pressed.connect(func(): AudioMgr.play_click(); _set_phase(Phase.SHOP))
	top.add_child(shop_btn)

	var sp := Control.new(); sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL; top.add_child(sp)

	var free_gem := Button.new()
	var cd := NativeBridge.get_free_gem_cooldown_sec()
	free_gem.text = ("جوهرة مجانية (%ds)" % cd) if cd > 0 else "+1 جوهرة مجانية"
	UiTheme.set_btn_icon(free_gem, "gem", 20)
	free_gem.disabled = cd > 0
	UiTheme.style_button(free_gem, Color(0.06, 0.28, 0.22, 0.92), Color(0.18, 0.88, 0.62, 0.8), Color(0.82, 1.0, 0.92), 15)
	free_gem.pressed.connect(func():
		NativeBridge.show_rewarded_ad(func(ok: bool, _m: String):
			if ok:
				NativeBridge.mark_free_gem_claimed()
				GameData.save["gems"] = int(GameData.save["gems"]) + 1
				GameData.persist()
				AudioMgr.play_gem()
				show_toast("تمت إضافة +1 جوهرة مجانية!")
				_build_title_ui()
		)
	)
	top.add_child(free_gem)

	var wal := UiTheme.make_panel(Color(0.06, 0.10, 0.18, 0.90), Color(0.98, 0.76, 0.18, 0.55), 14, 10)
	var wh := HBoxContainer.new(); wh.add_theme_constant_override("separation", 16)
	wh.add_child(UiTheme.make_icon_label("gem", str(int(GameData.save["gems"])), 18, Color(0.32, 0.90, 1.0), 20))
	wh.add_child(UiTheme.make_icon_label("coin", str(int(GameData.save["coins"])), 18, Color(1.0, 0.84, 0.22), 20))
	wal.add_child(wh)
	top.add_child(wal)

	# Right Hero Column (Title + 4 Mode Switcher + Clear Mode Subtitle Pill + Play CTA + Garage 3D + Stages)
	var hero := VBoxContainer.new()
	hero.set_anchors_preset(Control.PRESET_CENTER_RIGHT)
	hero.offset_right = -26; hero.offset_left = -560; hero.offset_top = -170; hero.offset_bottom = 240
	hero.add_theme_constant_override("separation", 10)
	title_panel.add_child(hero)

	var title_lbl := UiTheme.make_label("قمة السرعة 3D", 48, Color(1.0, 0.84, 0.24), HORIZONTAL_ALIGNMENT_RIGHT)
	title_lbl.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.82))
	title_lbl.add_theme_constant_override("shadow_offset_y", 4)
	hero.add_child(title_lbl)

	var sub_lbl := UiTheme.make_label("%s  ·  %dm  ·  %s" % [b["name"], int(b["stage_length"]), v["name"]], 18, Color(0.94, 0.98, 1.0), HORIZONTAL_ALIGNMENT_RIGHT)
	sub_lbl.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.72))
	sub_lbl.add_theme_constant_override("shadow_offset_y", 2)
	hero.add_child(sub_lbl)

	# 4-Mode Selector Pill Row
	var mode_box := UiTheme.make_panel(Color(0.05, 0.08, 0.14, 0.88), Color(1, 1, 1, 0.20), 14, 6)
	var mode_row := HBoxContainer.new(); mode_row.add_theme_constant_override("separation", 6)
	for m_id in GameData.GAME_MODE_ORDER:
		var m_btn := Button.new()
		m_btn.text = GameData.GAME_MODES[m_id]["name"]
		m_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var active: bool = (active_mode == String(m_id))
		var bg := Color(0.94, 0.22, 0.34) if (active and m_id == "hazards") else (Color(0.98, 0.68, 0.10) if active else Color(0.10, 0.14, 0.22, 0.75))
		var tc := Color(0.06, 0.08, 0.12) if (active and m_id != "hazards") else Color.WHITE
		UiTheme.style_button(m_btn, bg, bg.lightened(0.22), tc, 15, 10)
		m_btn.pressed.connect(func():
			AudioMgr.play_click()
			GameData.save["selected_mode"] = m_id
			GameData.persist()
			_rebuild_scene_for_selection()
			_build_title_ui()
		)
		mode_row.add_child(m_btn)
	mode_box.add_child(mode_row)
	hero.add_child(mode_box)

	# Active Mode Description Pill (makes Stages vs Extreme Hazards crystal clear!)
	var is_haz_mode := (active_mode == "hazards")
	var desc_pill := UiTheme.make_panel(
		Color(0.30, 0.06, 0.10, 0.88) if is_haz_mode else Color(0.05, 0.12, 0.20, 0.86),
		Color(1.0, 0.34, 0.42, 0.78) if is_haz_mode else Color(0.28, 0.82, 0.98, 0.58),
		12, 8
	)
	var desc_lbl := UiTheme.make_label(String(mode_meta["subtitle"]), 14, Color(1.0, 0.88, 0.84) if is_haz_mode else Color(0.84, 0.96, 1.0), HORIZONTAL_ALIGNMENT_RIGHT)
	desc_pill.add_child(desc_lbl)
	hero.add_child(desc_pill)

	# Primary Gold Play Button
	var play_btn := Button.new()
	play_btn.text = "ابدأ تحدي المخاطر" if is_haz_mode else "ابدأ السباق الآن"
	UiTheme.set_btn_icon(play_btn, "play", 24)
	play_btn.custom_minimum_size = Vector2(0, 68)
	if is_haz_mode:
		UiTheme.style_button(play_btn, Color(0.94, 0.24, 0.32), Color(1.0, 0.62, 0.55), Color.WHITE, 25, 16)
	else:
		UiTheme.style_button(play_btn, Color(0.98, 0.70, 0.10), Color(1.0, 0.92, 0.55), Color(0.06, 0.09, 0.14), 26, 16)
	play_btn.pressed.connect(_start_race)
	hero.add_child(play_btn)

	# Secondary Row: Garage 360° 3D + Stages (10 Worlds)
	var sec := HBoxContainer.new(); sec.add_theme_constant_override("separation", 12)
	var gar_btn := Button.new()
	gar_btn.text = "الكراج 3D · مركبات وترقيات"
	gar_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	gar_btn.custom_minimum_size = Vector2(0, 56)
	UiTheme.style_button(gar_btn, Color(0.06, 0.22, 0.34, 0.92), Color(0.22, 0.80, 0.98, 0.85), Color.WHITE, 18, 14)
	gar_btn.pressed.connect(func(): AudioMgr.play_click(); _set_phase(Phase.GARAGE))
	sec.add_child(gar_btn)

	var stg_btn := Button.new()
	stg_btn.text = "المراحل والمدن (%d/10)" % (GameData.save["unlocked_biomes"] as Array).size()
	stg_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	stg_btn.custom_minimum_size = Vector2(0, 56)
	UiTheme.style_button(stg_btn, Color(0.08, 0.24, 0.18, 0.92), Color(0.24, 0.84, 0.54, 0.8), Color.WHITE, 18, 14)
	stg_btn.pressed.connect(func(): AudioMgr.play_click(); _set_phase(Phase.STAGES))
	sec.add_child(stg_btn)
	hero.add_child(sec)

	UiTheme.animate_slide_in(hero, 36.0)

# --- 2. INTERACTIVE 360° 3D GARAGE SHOWROOM ---
func _build_garage_ui() -> void:
	_clear_ctrl(garage_panel)
	var v_id: String = GameData.save["selected_vehicle"]
	var v: Dictionary = GameData.VEHICLES[v_id]

	var card := UiTheme.make_panel(Color(0.04, 0.07, 0.13, 0.92), Color(0.22, 0.78, 0.98, 0.65), 18, 14)
	card.set_anchors_preset(Control.PRESET_LEFT_WIDE)
	card.offset_left = 18; card.offset_right = 560; card.offset_top = 18; card.offset_bottom = -18
	garage_panel.add_child(card)

	var col := VBoxContainer.new(); col.add_theme_constant_override("separation", 10)
	card.add_child(col)

	var hdr := HBoxContainer.new(); hdr.add_theme_constant_override("separation", 10)
	var back_btn := Button.new(); back_btn.text = "إغلاق"
	UiTheme.set_btn_icon(back_btn, "close", 18)
	UiTheme.style_button(back_btn, Color(0.18, 0.10, 0.14), Color(0.95, 0.35, 0.42, 0.7), Color.WHITE, 15, 10)
	back_btn.pressed.connect(func(): AudioMgr.play_click(); _set_phase(Phase.TITLE))
	hdr.add_child(back_btn)
	var sp := Control.new(); sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL; hdr.add_child(sp)
	hdr.add_child(UiTheme.make_icon_label("gem", str(int(GameData.save["gems"])), 16, Color(0.32, 0.90, 1.0), 18))
	hdr.add_child(UiTheme.make_icon_label("coin", str(int(GameData.save["coins"])), 16, Color(1.0, 0.85, 0.25), 18))
	hdr.add_child(UiTheme.make_label("الكراج 3D", 22, Color(0.45, 0.90, 1.0), HORIZONTAL_ALIGNMENT_RIGHT))
	col.add_child(hdr)

	var tabs := HBoxContainer.new(); tabs.add_theme_constant_override("separation", 6)
	for pair in [["upgrades", "الترقيات"], ["vehicles", "المركبات (7)"], ["skins", "الألوان"], ["gadgets", "المعدات"]]:
		var tb := Button.new(); tb.text = pair[1]; tb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var on: bool = (_garage_tab == String(pair[0]))
		UiTheme.style_button(tb, Color(0.18, 0.74, 0.98) if on else Color(0.09, 0.13, 0.21), Color(0.35, 0.85, 1.0, 0.6), Color(0.04, 0.08, 0.14) if on else Color.WHITE, 15, 10)
		tb.pressed.connect(func(): AudioMgr.play_click(); _garage_tab = pair[0]; _build_garage_ui())
		tabs.add_child(tb)
	col.add_child(tabs)

	var scroll := ScrollContainer.new(); scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var list := VBoxContainer.new(); list.size_flags_horizontal = Control.SIZE_EXPAND_FILL; list.add_theme_constant_override("separation", 8)
	scroll.add_child(list)
	col.add_child(scroll)

	if _garage_tab == "upgrades":
		var upgs: Dictionary = GameData.save["upgrades"][v_id]
		for u_key in GameData.UPGRADE_ORDER:
			var lvl := int(upgs.get(u_key, 1))
			var cost := GameData.get_upgrade_cost(u_key, lvl)
			var row_p := UiTheme.make_panel(Color(0.08, 0.12, 0.20, 0.9), Color(0.25, 0.45, 0.65, 0.4), 12, 10)
			var rh := HBoxContainer.new(); rh.add_theme_constant_override("separation", 10)
			var buy := Button.new()
			if lvl >= GameData.MAX_UPGRADE_LEVEL:
				buy.text = "الحد الأقصى"
			else:
				buy.text = "ترقية %d" % cost
				UiTheme.set_btn_icon(buy, "coin", 18)
			buy.disabled = lvl >= GameData.MAX_UPGRADE_LEVEL or int(GameData.save["coins"]) < cost
			UiTheme.style_button(buy, Color(0.98, 0.70, 0.12), Color(1, 0.88, 0.4), Color(0.05, 0.08, 0.12), 15, 10)
			buy.pressed.connect(func():
				if int(GameData.save["coins"]) >= cost and lvl < GameData.MAX_UPGRADE_LEVEL:
					GameData.save["coins"] = int(GameData.save["coins"]) - cost
					GameData.save["upgrades"][v_id][u_key] = lvl + 1
					GameData.persist()
					AudioMgr.play_coin()
					_build_garage_ui()
			)
			rh.add_child(buy)
			var sp2 := Control.new(); sp2.size_flags_horizontal = Control.SIZE_EXPAND_FILL; rh.add_child(sp2)
			rh.add_child(UiTheme.make_label("%s  (%d/10)" % [GameData.UPGRADE_META[u_key]["name"], lvl], 17, Color.WHITE, HORIZONTAL_ALIGNMENT_RIGHT))
			row_p.add_child(rh)
			list.add_child(row_p)
	elif _garage_tab == "vehicles":
		for vid in GameData.VEHICLE_ORDER:
			var vc: Dictionary = GameData.VEHICLES[vid]
			var owned: bool = (GameData.save["unlocked_vehicles"] as Array).has(vid)
			var sel: bool = (v_id == String(vid))
			var rp := UiTheme.make_panel(Color(0.10, 0.16, 0.28, 0.95) if sel else Color(0.07, 0.10, 0.18, 0.9), Color(1.0, 0.78, 0.18, 0.9) if sel else Color(1, 1, 1, 0.16), 12, 10)
			var rh := HBoxContainer.new(); rh.add_theme_constant_override("separation", 8)
			if owned:
				var sb := Button.new(); sb.text = "مختارة" if sel else "اختيار"
				UiTheme.style_button(sb, Color(0.98, 0.72, 0.12) if sel else Color(0.14, 0.56, 0.88), Color(1, 1, 1, 0.4), Color(0.05, 0.08, 0.12) if sel else Color.WHITE, 15, 10)
				sb.pressed.connect(func():
					AudioMgr.play_click()
					GameData.save["selected_vehicle"] = vid
					GameData.persist()
					_rebuild_scene_for_selection()
					_build_garage_ui()
				)
				rh.add_child(sb)
			else:
				var bc := Button.new(); bc.text = "%d" % int(vc["cost"])
				UiTheme.set_btn_icon(bc, "coin", 16)
				bc.disabled = int(GameData.save["coins"]) < int(vc["cost"])
				UiTheme.style_button(bc, Color(0.98, 0.70, 0.12), Color(1, 0.9, 0.5), Color(0.05, 0.08, 0.12), 14, 10)
				bc.pressed.connect(func():
					GameData.save["coins"] = int(GameData.save["coins"]) - int(vc["cost"])
					GameData.save["unlocked_vehicles"].append(vid)
					GameData.save["selected_vehicle"] = vid
					GameData.persist()
					AudioMgr.play_stunt()
					_rebuild_scene_for_selection()
					_build_garage_ui()
				)
				rh.add_child(bc)
				var bg := Button.new(); bg.text = "%d" % int(vc["gem_cost"])
				UiTheme.set_btn_icon(bg, "gem", 16)
				bg.disabled = int(GameData.save["gems"]) < int(vc["gem_cost"])
				UiTheme.style_button(bg, Color(0.12, 0.68, 0.92), Color(0.5, 0.92, 1.0), Color.WHITE, 14, 10)
				bg.pressed.connect(func():
					GameData.save["gems"] = int(GameData.save["gems"]) - int(vc["gem_cost"])
					GameData.save["unlocked_vehicles"].append(vid)
					GameData.save["selected_vehicle"] = vid
					GameData.persist()
					AudioMgr.play_gem()
					_rebuild_scene_for_selection()
					_build_garage_ui()
				)
				rh.add_child(bg)
			var sp3 := Control.new(); sp3.size_flags_horizontal = Control.SIZE_EXPAND_FILL; rh.add_child(sp3)
			var info := VBoxContainer.new()
			info.add_child(UiTheme.make_label(vc["name"], 17, Color.WHITE, HORIZONTAL_ALIGNMENT_RIGHT))
			info.add_child(UiTheme.make_label("ميزة: %s" % vc["perk_name"], 13, vc["perk_accent"], HORIZONTAL_ALIGNMENT_RIGHT))
			rh.add_child(info)
			rp.add_child(rh)
			list.add_child(rp)
	elif _garage_tab == "skins":
		var eq_skin: String = GameData.save["equipped_skins"].get(v_id, "stock")
		for sid in GameData.SKIN_ORDER:
			var sc: Dictionary = GameData.SKINS[sid]
			var owned: bool = (GameData.save["unlocked_skins"] as Array).has(sid)
			var eq: bool = (eq_skin == String(sid))
			var rp := UiTheme.make_panel(Color(0.08, 0.12, 0.20, 0.9), Color(0.22, 0.80, 0.98, 0.6) if eq else Color(1, 1, 1, 0.16), 12, 10)
			var rh := HBoxContainer.new(); rh.add_theme_constant_override("separation", 8)
			var btn := Button.new()
			btn.text = "مُطبّق" if eq else ("تطبيق" if owned else ("%d" % int(sc["cost"])))
			if not owned:
				UiTheme.set_btn_icon(btn, "coin", 16)
			btn.disabled = (not owned) and int(GameData.save["coins"]) < int(sc["cost"])
			UiTheme.style_button(btn, Color(0.16, 0.76, 0.56) if eq else Color(0.98, 0.70, 0.12), Color(1, 1, 1, 0.4), Color(0.05, 0.08, 0.12), 15, 10)
			btn.pressed.connect(func():
				if not owned:
					GameData.save["coins"] = int(GameData.save["coins"]) - int(sc["cost"])
					GameData.save["unlocked_skins"].append(sid)
				GameData.save["equipped_skins"][v_id] = sid
				GameData.persist()
				AudioMgr.play_coin()
				_rebuild_scene_for_selection()
				_build_garage_ui()
			)
			rh.add_child(btn)
			var sp4 := Control.new(); sp4.size_flags_horizontal = Control.SIZE_EXPAND_FILL; rh.add_child(sp4)
			rh.add_child(UiTheme.make_label(sc["name"], 17, Color.WHITE, HORIZONTAL_ALIGNMENT_RIGHT))
			rp.add_child(rh)
			list.add_child(rp)
	else:
		var eq_g: String = GameData.save["equipped_gadget"]
		for gid in GameData.GADGET_ORDER:
			var gc: Dictionary = GameData.GADGETS[gid]
			var owned: bool = (GameData.save["unlocked_gadgets"] as Array).has(gid)
			var eq: bool = (eq_g == String(gid))
			var rp := UiTheme.make_panel(Color(0.08, 0.12, 0.20, 0.9), Color(0.22, 0.80, 0.98, 0.6) if eq else Color(1, 1, 1, 0.16), 12, 10)
			var rh := HBoxContainer.new(); rh.add_theme_constant_override("separation", 8)
			var btn := Button.new()
			btn.text = "مُجهّز" if eq else ("تجهيز" if owned else ("%d" % int(gc["cost"])))
			if not owned:
				UiTheme.set_btn_icon(btn, "coin", 16)
			btn.disabled = (not owned) and int(GameData.save["coins"]) < int(gc["cost"])
			UiTheme.style_button(btn, Color(0.16, 0.76, 0.56) if eq else Color(0.98, 0.70, 0.12), Color(1, 1, 1, 0.4), Color(0.05, 0.08, 0.12), 15, 10)
			btn.pressed.connect(func():
				if not owned:
					GameData.save["coins"] = int(GameData.save["coins"]) - int(gc["cost"])
					GameData.save["unlocked_gadgets"].append(gid)
				GameData.save["equipped_gadget"] = gid
				GameData.persist()
				AudioMgr.play_coin()
				_rebuild_scene_for_selection()
				_build_garage_ui()
			)
			rh.add_child(btn)
			var sp5 := Control.new(); sp5.size_flags_horizontal = Control.SIZE_EXPAND_FILL; rh.add_child(sp5)
			var inf := VBoxContainer.new()
			inf.add_child(UiTheme.make_label(gc["name"], 17, Color.WHITE, HORIZONTAL_ALIGNMENT_RIGHT))
			inf.add_child(UiTheme.make_label(gc["desc"], 13, Color(0.75, 0.85, 0.95), HORIZONTAL_ALIGNMENT_RIGHT))
			rh.add_child(inf)
			rp.add_child(rh)
			list.add_child(rp)

	var go_btn := Button.new(); go_btn.text = "انطلق للسباق بهذه المركبة"
	UiTheme.set_btn_icon(go_btn, "play", 20)
	go_btn.custom_minimum_size = Vector2(0, 50)
	UiTheme.style_button(go_btn, Color(0.98, 0.70, 0.10), Color(1, 0.9, 0.5), Color(0.05, 0.08, 0.12), 20, 12)
	go_btn.pressed.connect(_start_race)
	col.add_child(go_btn)

	var badge := UiTheme.make_panel(Color(0.04, 0.08, 0.14, 0.82), Color(0.22, 0.82, 0.98, 0.6), 14, 10)
	badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	badge.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	badge.offset_right = -24; badge.offset_left = -380; badge.offset_top = 20; badge.offset_bottom = 96
	var bv := VBoxContainer.new(); bv.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bv.add_child(UiTheme.make_label("%s  ·  %s" % [v["name"], v["perk_name"]], 20, Color.WHITE, HORIZONTAL_ALIGNMENT_RIGHT))
	bv.add_child(UiTheme.make_label("اسحب بإصبعك لتدوير المجسم ثلاثي الأبعاد 360°", 13, Color(0.55, 0.92, 1.0), HORIZONTAL_ALIGNMENT_RIGHT))
	badge.add_child(bv)
	garage_panel.add_child(badge)

# --- 3. STAGES (10 WORLDS), SHOP, REWARDS, SETTINGS, PAUSE & GAMEOVER MODALS ---
func _make_centered_modal(title: String, w := 760, h := 520) -> VBoxContainer:
	_clear_ctrl(modal_overlay)
	var bg := ColorRect.new(); bg.color = Color(0.02, 0.04, 0.08, 0.72); bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	modal_overlay.add_child(bg)
	var panel := UiTheme.make_panel(Color(0.05, 0.08, 0.15, 0.96), Color(0.28, 0.76, 0.98, 0.65), 20, 16)
	panel.set_anchors_preset(Control.PRESET_CENTER)
	panel.offset_left = -w * 0.5; panel.offset_right = w * 0.5
	panel.offset_top = -h * 0.5; panel.offset_bottom = h * 0.5
	modal_overlay.add_child(panel)
	UiTheme.animate_pop_in(panel)
	var col := VBoxContainer.new(); col.add_theme_constant_override("separation", 12)
	panel.add_child(col)
	var hdr := HBoxContainer.new()
	var close := Button.new()
	close.custom_minimum_size = Vector2(44, 42)
	UiTheme.set_btn_icon(close, "close", 18)
	close.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	UiTheme.style_button(close, Color(0.18, 0.10, 0.14), Color(0.95, 0.35, 0.42, 0.7), Color.WHITE, 16, 10)
	close.pressed.connect(func(): AudioMgr.play_click(); _handle_back_action())
	hdr.add_child(close)
	var sp := Control.new(); sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL; hdr.add_child(sp)
	hdr.add_child(UiTheme.make_label(title, 24, Color(1.0, 0.85, 0.24), HORIZONTAL_ALIGNMENT_RIGHT))
	col.add_child(hdr)
	return col

func _build_stages_modal() -> void:
	var col := _make_centered_modal("المراحل والمدن العالمية (10 عوالم 3D)", 820, 560)
	var scroll := ScrollContainer.new(); scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var grid := GridContainer.new(); grid.columns = 2; grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	grid.add_theme_constant_override("h_separation", 10); grid.add_theme_constant_override("v_separation", 10)
	scroll.add_child(grid); col.add_child(scroll)

	var stars_map: Dictionary = GameData.save.get("stars_by_biome", {})
	for bid in GameData.BIOME_ORDER:
		var b: Dictionary = GameData.BIOMES[bid]
		var unlocked: bool = (GameData.save["unlocked_biomes"] as Array).has(bid)
		var sel: bool = (String(GameData.save["selected_biome"]) == String(bid))
		var earned_stars := int(stars_map.get(bid, 0))
		var p := UiTheme.make_panel(Color(0.10, 0.18, 0.28) if sel else Color(0.07, 0.10, 0.18), Color(1, 0.8, 0.2) if sel else Color(1, 1, 1, 0.18), 14, 12)
		p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var rh := HBoxContainer.new(); rh.add_theme_constant_override("separation", 8)
		var btn := Button.new()
		if unlocked:
			btn.text = "مختارة" if sel else "اختر"
			UiTheme.style_button(btn, Color(0.98, 0.72, 0.12) if sel else Color(0.16, 0.62, 0.92), Color(1, 1, 1, 0.4), Color(0.05, 0.08, 0.12) if sel else Color.WHITE, 15, 10)
			btn.pressed.connect(func():
				AudioMgr.play_click()
				GameData.save["selected_biome"] = bid
				GameData.persist()
				_rebuild_scene_for_selection()
				_build_stages_modal()
			)
		else:
			btn.text = "فتح %d" % int(b["gem_unlock"])
			UiTheme.set_btn_icon(btn, "gem", 16)
			btn.disabled = int(GameData.save["gems"]) < int(b["gem_unlock"])
			UiTheme.style_button(btn, Color(0.12, 0.65, 0.88), Color(0.5, 0.92, 1.0), Color.WHITE, 14, 10)
			btn.pressed.connect(func():
				GameData.save["gems"] = int(GameData.save["gems"]) - int(b["gem_unlock"])
				GameData.save["unlocked_biomes"].append(bid)
				GameData.save["selected_biome"] = bid
				GameData.persist()
				AudioMgr.play_gem()
				_rebuild_scene_for_selection()
				_build_stages_modal()
			)
		rh.add_child(btn)
		var sp := Control.new(); sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL; rh.add_child(sp)
		var inf := VBoxContainer.new()
		var top_r := HBoxContainer.new(); top_r.alignment = BoxContainer.ALIGNMENT_END; top_r.add_theme_constant_override("separation", 4)
		for si in range(3):
			var st_i := TextureRect.new()
			st_i.texture = PbrMaterials.get_icon("star" if si < earned_stars else "star_dim", 16)
			st_i.stretch_mode = TextureRect.STRETCH_KEEP_CENTERED
			top_r.add_child(st_i)
		top_r.add_child(UiTheme.make_label(b["name"], 17, Color.WHITE, HORIZONTAL_ALIGNMENT_RIGHT))
		inf.add_child(top_r)
		inf.add_child(UiTheme.make_label("الطول: %dm · أفضل مسافة: %dm" % [int(b["stage_length"]), int(GameData.save["best_by_biome"].get(bid, 0))], 13, Color(0.75, 0.86, 0.96), HORIZONTAL_ALIGNMENT_RIGHT))
		rh.add_child(inf)
		p.add_child(rh); grid.add_child(p)

	var play := Button.new(); play.text = "انطلق في المرحلة المختارة"
	UiTheme.set_btn_icon(play, "play", 20)
	play.custom_minimum_size = Vector2(0, 50)
	UiTheme.style_button(play, Color(0.98, 0.70, 0.12), Color(1, 0.9, 0.5), Color(0.05, 0.08, 0.12), 20, 12)
	play.pressed.connect(_start_race)
	col.add_child(play)

func _build_shop_modal() -> void:
	var col := _make_centered_modal("متجر قمة السرعة (Google Play Billing)", 760, 540)
	var scroll := ScrollContainer.new(); scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var list := VBoxContainer.new(); list.size_flags_horizontal = Control.SIZE_EXPAND_FILL; list.add_theme_constant_override("separation", 10)
	scroll.add_child(list); col.add_child(scroll)

	for pid in ["gems_pack_small", "gems_pack_medium", "gems_pack_large", "remove_ads", "pro_bundle_car"]:
		var pr: Dictionary = GameData.STORE_PRODUCTS[pid]
		var owned: bool = (String(pid) == "remove_ads" and bool(GameData.save["remove_ads_owned"])) or (String(pid) == "pro_bundle_car" and (GameData.save["unlocked_vehicles"] as Array).has("desert_beast"))
		var p := UiTheme.make_panel(Color(0.08, 0.12, 0.22), Color(0.22, 0.80, 0.98, 0.5), 14, 12)
		var rh := HBoxContainer.new(); rh.add_theme_constant_override("separation", 10)
		var buy := Button.new()
		buy.text = "مُفعّل" if owned else String(pr["price"])
		buy.disabled = owned
		UiTheme.style_button(buy, Color(0.14, 0.78, 0.56) if not owned else Color(0.2, 0.25, 0.32), Color(0.6, 1.0, 0.85), Color(0.04, 0.08, 0.12) if not owned else Color.WHITE, 16, 10)
		buy.pressed.connect(func():
			NativeBridge.purchase_product(pid, func(ok: bool, _id: String, msg: String):
				if ok:
					AudioMgr.play_gem()
					show_toast(msg)
					_rebuild_scene_for_selection()
					_build_shop_modal()
				else:
					show_toast(msg)
			)
		)
		rh.add_child(buy)
		var sp := Control.new(); sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL; rh.add_child(sp)
		rh.add_child(UiTheme.make_label(pr["title"], 18, Color.WHITE, HORIZONTAL_ALIGNMENT_RIGHT))
		p.add_child(rh); list.add_child(p)

	var rest := Button.new(); rest.text = "استعادة المشتريات السابقة"
	UiTheme.style_button(rest, Color(0.10, 0.16, 0.28), Color(0.35, 0.75, 0.98, 0.6), Color.WHITE, 16, 10)
	rest.pressed.connect(func(): NativeBridge.restore_purchases(func(m: String): show_toast(m)))
	col.add_child(rest)

func _build_rewards_modal() -> void:
	var col := _make_centered_modal("المهام اليومية ومكافأة الدخول", 720, 500)
	var today := GameData.get_today_key()
	var can_daily := String(GameData.save.get("last_daily_claim", "")) != today

	var dp := UiTheme.make_panel(Color(0.14, 0.11, 0.05), Color(1.0, 0.78, 0.18, 0.75), 14, 12)
	var dh := HBoxContainer.new()
	var dbtn := Button.new(); dbtn.text = "استلم +250 عملة و +1 جوهرة" if can_daily else "تم الاستلام اليوم"
	dbtn.disabled = not can_daily
	UiTheme.style_button(dbtn, Color(0.98, 0.72, 0.12), Color(1, 0.9, 0.5), Color(0.05, 0.08, 0.12), 16, 10)
	dbtn.pressed.connect(func():
		GameData.save["last_daily_claim"] = today
		GameData.save["coins"] = int(GameData.save["coins"]) + 250
		GameData.save["gems"] = int(GameData.save["gems"]) + 1
		GameData.persist()
		AudioMgr.play_gem()
		show_toast("تم استلام المكافأة اليومية!")
		_build_rewards_modal()
	)
	dh.add_child(dbtn)
	var sp := Control.new(); sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL; dh.add_child(sp)
	dh.add_child(UiTheme.make_label("هدية الدخول اليومية", 19, Color(1, 0.9, 0.5), HORIZONTAL_ALIGNMENT_RIGHT))
	dp.add_child(dh); col.add_child(dp)

	var missions: Dictionary = GameData.save["missions"]
	for mk in missions.keys():
		var m: Dictionary = missions[mk]
		var done := int(m["progress"]) >= int(m["target"])
		var claimed := bool(m["claimed"])
		var mp := UiTheme.make_panel(Color(0.08, 0.12, 0.20), Color(0.22, 0.85, 0.56, 0.7) if done and not claimed else Color(1, 1, 1, 0.16), 14, 12)
		var mh := HBoxContainer.new()
		var mb := Button.new()
		mb.text = "تم" if claimed else ("استلم +%d عملة +%d جوهرة" % [int(m["coins"]), int(m["gems"])])
		mb.disabled = claimed or not done
		UiTheme.style_button(mb, Color(0.16, 0.78, 0.56), Color(0.6, 1, 0.8), Color(0.04, 0.08, 0.12), 14, 10)
		mb.pressed.connect(func():
			m["claimed"] = true
			GameData.save["coins"] = int(GameData.save["coins"]) + int(m["coins"])
			GameData.save["gems"] = int(GameData.save["gems"]) + int(m["gems"])
			GameData.persist()
			AudioMgr.play_gem()
			show_toast("تم استلام مكافأة المهمة!")
			_build_rewards_modal()
		)
		mh.add_child(mb)
		var sp2 := Control.new(); sp2.size_flags_horizontal = Control.SIZE_EXPAND_FILL; mh.add_child(sp2)
		mh.add_child(UiTheme.make_label("%s (%d/%d)" % [m["title"], int(m["progress"]), int(m["target"])], 16, Color.WHITE, HORIZONTAL_ALIGNMENT_RIGHT))
		mp.add_child(mh); col.add_child(mp)

func _build_settings_modal() -> void:
	var col := _make_centered_modal("إعدادات اللعبة 3D", 680, 480)
	var st: Dictionary = GameData.save["settings"]

	# Camera mode selector
	var c_row := HBoxContainer.new(); c_row.add_theme_constant_override("separation", 8)
	var cam_names := ["جانبية 3D", "خلف السيارة 3D", "قمرة القيادة 3D"]
	for i in range(3):
		var cb := Button.new(); cb.text = cam_names[i]; cb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var on := (camera_mode == i)
		UiTheme.style_button(cb, Color(0.18, 0.74, 0.98) if on else Color(0.09, 0.13, 0.22), Color(0.4, 0.85, 1.0, 0.5), Color(0.04, 0.08, 0.12) if on else Color.WHITE, 15, 10)
		cb.pressed.connect(func(): camera_mode = i; st["camera_mode"] = i; GameData.persist(); _build_settings_modal())
		c_row.add_child(cb)
	col.add_child(UiTheme.make_label("زاوية الكاميرا ثلاثية الأبعاد:", 16, Color(0.8, 0.9, 1.0), HORIZONTAL_ALIGNMENT_RIGHT))
	col.add_child(c_row)

	# Graphics Quality selector
	var q_row := HBoxContainer.new(); q_row.add_theme_constant_override("separation", 8)
	var q_names := ["منخفض", "متوسط", "عالي + ظلال"]
	for i in range(3):
		var qb := Button.new(); qb.text = q_names[i]; qb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var on := (int(st.get("quality", 2)) == i)
		UiTheme.style_button(qb, Color(0.98, 0.72, 0.12) if on else Color(0.09, 0.13, 0.22), Color(1, 0.85, 0.4, 0.5), Color(0.05, 0.08, 0.12) if on else Color.WHITE, 15, 10)
		qb.pressed.connect(func(): st["quality"] = i; GameData.persist(); _apply_biome_atmosphere(GameData.save["selected_biome"]); _build_settings_modal())
		q_row.add_child(qb)
	col.add_child(UiTheme.make_label("جودة الرسوميات والإضاءة:", 16, Color(0.8, 0.9, 1.0), HORIZONTAL_ALIGNMENT_RIGHT))
	col.add_child(q_row)

	# Haptics + Mute toggles
	var t_row := HBoxContainer.new(); t_row.add_theme_constant_override("separation", 10)
	var hb := Button.new(); hb.text = "اهتزاز اللمس: " + ("مفعّل" if bool(st["haptics"]) else "متوقف"); hb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	UiTheme.style_button(hb, Color(0.10, 0.28, 0.22) if bool(st["haptics"]) else Color(0.12, 0.14, 0.20), Color(0.2, 0.85, 0.6, 0.6), Color.WHITE, 16, 10)
	hb.pressed.connect(func(): st["haptics"] = not bool(st["haptics"]); GameData.persist(); _build_settings_modal())
	t_row.add_child(hb)

	var mb := Button.new(); mb.text = "الصوت والموسيقى: " + ("مكتوم" if bool(st["muted"]) else "نشط"); mb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	UiTheme.style_button(mb, Color(0.28, 0.10, 0.14) if bool(st["muted"]) else Color(0.10, 0.20, 0.30), Color(0.5, 0.7, 0.9, 0.6), Color.WHITE, 16, 10)
	mb.pressed.connect(func(): st["muted"] = not bool(st["muted"]); GameData.persist(); _build_settings_modal())
	t_row.add_child(mb)
	col.add_child(t_row)

	# Footer: Privacy + Reset
	var f_row := HBoxContainer.new(); f_row.add_theme_constant_override("separation", 10)
	var rb := Button.new(); rb.text = "إعادة ضبط التقدم"
	UiTheme.style_button(rb, Color(0.32, 0.10, 0.14), Color(0.95, 0.35, 0.42), Color.WHITE, 15, 10)
	rb.pressed.connect(func(): GameData.reset_save(); _rebuild_scene_for_selection(); show_toast("تمت إعادة ضبط التقدم"); _set_phase(Phase.TITLE))
	f_row.add_child(rb)
	var pb := Button.new(); pb.text = "سياسة الخصوصية (Google Play)"
	UiTheme.style_button(pb, Color(0.08, 0.18, 0.28), Color(0.28, 0.78, 0.98), Color.WHITE, 15, 10)
	pb.pressed.connect(func(): OS.shell_open("https://github.com/sajadjoja-commits/Peak-Racer-2D/blob/main/public/privacy.html"))
	f_row.add_child(pb)
	col.add_child(f_row)

func _build_pause_modal() -> void:
	var col := _make_centered_modal("السباق متوقف مؤقتاً", 480, 360)
	for pair in [
		["استئناف السباق", "play", Color(0.16, 0.78, 0.56), func(): _set_phase(Phase.PLAYING)],
		["إعادة السباق", "restart", Color(0.98, 0.70, 0.12), _start_race],
		["الكراج 3D", "", Color(0.12, 0.56, 0.88), func(): _set_phase(Phase.GARAGE)],
		["القائمة الرئيسية", "", Color(0.18, 0.20, 0.28), func(): NativeBridge.maybe_show_interstitial_on_exit(); _rebuild_scene_for_selection(); _set_phase(Phase.TITLE)],
	]:
		var b := Button.new(); b.text = pair[0]; b.custom_minimum_size = Vector2(0, 50)
		if not String(pair[1]).is_empty():
			UiTheme.set_btn_icon(b, pair[1], 18)
		UiTheme.style_button(b, pair[2], Color(1, 1, 1, 0.35), Color(0.04, 0.08, 0.12) if (pair[2] as Color).v > 0.75 else Color.WHITE, 18, 12)
		b.pressed.connect(pair[3])
		col.add_child(b)

func _build_gameover_modal() -> void:
	var title := "اكتملت المرحلة بنجاح!" if sim.victory else ("نفد الوقود!" if sim.game_over_reason == "fuel" else ("انتهى الوقت!" if sim.game_over_reason == "time" else "تحطّمت المركبة!"))
	var col := _make_centered_modal(title, 660, 495 if sim.victory else 440)
	var b_coins := int(_last_run_result.get("bonus_coins", 0))
	var b_gems := int(_last_run_result.get("bonus_gems", 0))
	var stars := int(_last_run_result.get("stars", 0))
	var next_bid := String(_last_run_result.get("next_biome_id", ""))
	var unlocked_new := String(_last_run_result.get("unlocked_next", ""))

	# Animated 3-Star Rating Row on Stage Victory!
	if sim.victory:
		var star_row := HBoxContainer.new()
		star_row.alignment = BoxContainer.ALIGNMENT_CENTER
		star_row.add_theme_constant_override("separation", 18)
		for si in range(3):
			var st := TextureRect.new()
			var earned := si < stars
			st.texture = PbrMaterials.get_icon("star" if earned else "star_dim", 46)
			st.stretch_mode = TextureRect.STRETCH_KEEP_CENTERED
			st.custom_minimum_size = Vector2(46, 46)
			star_row.add_child(st)
			if earned:
				UiTheme.animate_pop_in(st, 0.12 + float(si) * 0.14)
		col.add_child(star_row)

	col.add_child(UiTheme.make_label("المسافة: %dm  ·  العملات: +%d  ·  الشقلبات: %d" % [sim.distance_m, sim.run_coins + b_coins, sim.total_flips], 19, Color(0.95, 0.98, 1.0), HORIZONTAL_ALIGNMENT_CENTER))
	if b_gems > 0:
		col.add_child(UiTheme.make_icon_label("gem", "مكافأة الإنجاز: +%d عملة و +%d جوهرة" % [b_coins, b_gems], 17, Color(0.32, 0.92, 1.0), 20))
	if not unlocked_new.is_empty() and GameData.BIOMES.has(unlocked_new):
		col.add_child(UiTheme.make_label("تم فتح مرحلة جديدة: %s!" % String(GameData.BIOMES[unlocked_new]["name"]), 16, Color(1.0, 0.88, 0.34), HORIZONTAL_ALIGNMENT_CENTER))

	# Prominent NEXT STAGE CTA button upon victory!
	if sim.victory and not next_bid.is_empty() and GameData.BIOMES.has(next_bid):
		var next_name := String(GameData.BIOMES[next_bid]["name"])
		var next_btn := Button.new()
		next_btn.text = "المرحلة التالية: " + next_name
		UiTheme.set_btn_icon(next_btn, "next_arrow", 24)
		next_btn.custom_minimum_size = Vector2(0, 60)
		UiTheme.style_button(next_btn, Color(0.98, 0.72, 0.10), Color(1.0, 0.94, 0.56), Color(0.05, 0.08, 0.12), 22, 14)
		next_btn.pressed.connect(func():
			AudioMgr.play_stunt()
			NativeBridge.maybe_show_interstitial_on_exit()
			GameData.save["selected_biome"] = next_bid
			GameData.persist()
			_start_race()
		)
		col.add_child(next_btn)

	var row1 := HBoxContainer.new(); row1.add_theme_constant_override("separation", 10)
	if not sim.victory:
		var ad_rev := Button.new(); ad_rev.text = "إنعاش مجاني +1 جوهرة (إعلان)"; ad_rev.size_flags_horizontal = Control.SIZE_EXPAND_FILL; ad_rev.custom_minimum_size = Vector2(0, 52)
		UiTheme.set_btn_icon(ad_rev, "play", 18)
		UiTheme.style_button(ad_rev, Color(0.14, 0.76, 0.54), Color(0.55, 1.0, 0.8), Color(0.04, 0.08, 0.12), 16, 12)
		ad_rev.pressed.connect(func():
			NativeBridge.show_rewarded_ad(func(ok: bool, _m: String):
				if ok:
					GameData.save["gems"] = int(GameData.save["gems"]) + 1
					GameData.persist()
					sim.revive(terrain)
					_set_phase(Phase.PLAYING)
			)
		)
		row1.add_child(ad_rev)
		var gem_rev := Button.new(); gem_rev.text = "إنعاش فوري (1 جوهرة)"; gem_rev.size_flags_horizontal = Control.SIZE_EXPAND_FILL; gem_rev.custom_minimum_size = Vector2(0, 52)
		UiTheme.set_btn_icon(gem_rev, "gem", 18)
		gem_rev.disabled = int(GameData.save["gems"]) < 1
		UiTheme.style_button(gem_rev, Color(0.12, 0.62, 0.92), Color(0.5, 0.9, 1.0), Color.WHITE, 16, 12)
		gem_rev.pressed.connect(func():
			GameData.save["gems"] = int(GameData.save["gems"]) - 1
			GameData.persist()
			sim.revive(terrain)
			_set_phase(Phase.PLAYING)
		)
		row1.add_child(gem_rev)
	elif not _victory_doubled:
		var dbl := Button.new(); dbl.text = "مضاعفة العملات ×2 (إعلان)"; dbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL; dbl.custom_minimum_size = Vector2(0, 48)
		UiTheme.set_btn_icon(dbl, "coin", 20)
		UiTheme.style_button(dbl, Color(0.14, 0.72, 0.52), Color(0.55, 1, 0.82), Color(0.04, 0.08, 0.12), 17, 12)
		dbl.pressed.connect(func():
			NativeBridge.show_rewarded_ad(func(ok: bool, _m: String):
				if ok:
					_victory_doubled = true
					GameData.save["coins"] = int(GameData.save["coins"]) + sim.run_coins + b_coins
					GameData.persist()
					show_toast("تمت مضاعفة أرباح السباق ×2!")
					_build_gameover_modal()
			)
		)
		row1.add_child(dbl)
	if row1.get_child_count() > 0:
		col.add_child(row1)

	var row2 := HBoxContainer.new(); row2.add_theme_constant_override("separation", 10)
	var retry := Button.new(); retry.text = "إعادة المرحلة" if sim.victory else "حاول مجدداً"; retry.size_flags_horizontal = Control.SIZE_EXPAND_FILL; retry.custom_minimum_size = Vector2(0, 50)
	UiTheme.set_btn_icon(retry, "restart", 18)
	if sim.victory:
		UiTheme.style_button(retry, Color(0.14, 0.24, 0.36), Color(0.45, 0.72, 0.95, 0.6), Color.WHITE, 17, 12)
	else:
		UiTheme.style_button(retry, Color(0.98, 0.70, 0.12), Color(1, 0.9, 0.5), Color(0.05, 0.08, 0.12), 18, 12)
	retry.pressed.connect(func(): NativeBridge.maybe_show_interstitial_on_exit(); _start_race())
	row2.add_child(retry)

	var gar := Button.new(); gar.text = "الكراج 3D"; gar.size_flags_horizontal = Control.SIZE_EXPAND_FILL; gar.custom_minimum_size = Vector2(0, 50)
	UiTheme.style_button(gar, Color(0.12, 0.42, 0.68), Color(0.4, 0.8, 1.0), Color.WHITE, 17, 12)
	gar.pressed.connect(func(): _set_phase(Phase.GARAGE))
	row2.add_child(gar)

	var menu := Button.new(); menu.text = "الرئيسية"; menu.size_flags_horizontal = Control.SIZE_EXPAND_FILL; menu.custom_minimum_size = Vector2(0, 50)
	UiTheme.style_button(menu, Color(0.16, 0.18, 0.26), Color(1, 1, 1, 0.25), Color.WHITE, 17, 12)
	menu.pressed.connect(func(): NativeBridge.maybe_show_interstitial_on_exit(); _rebuild_scene_for_selection(); _set_phase(Phase.TITLE))
	row2.add_child(menu)
	col.add_child(row2)

# --- 4. LIVE GAMEPLAY HUD WITH MULTI-TOUCH PEDALS ---
func _build_hud_ui() -> void:
	var tl := VBoxContainer.new()
	tl.set_anchors_preset(Control.PRESET_TOP_LEFT)
	tl.offset_left = 18; tl.offset_top = 14; tl.offset_right = 560
	tl.add_theme_constant_override("separation", 6)
	hud_panel.add_child(tl)

	var bar1 := UiTheme.make_panel(Color(0.04, 0.07, 0.13, 0.86), Color(0.28, 0.78, 0.98, 0.35), 14, 9)
	var bh1 := HBoxContainer.new(); bh1.add_theme_constant_override("separation", 14)
	hud_fuel_lbl = UiTheme.make_label("وقود 100%", 15, Color(0.85, 0.95, 1.0), HORIZONTAL_ALIGNMENT_LEFT)
	bh1.add_child(hud_fuel_lbl)
	hud_fuel_bar = ProgressBar.new(); hud_fuel_bar.custom_minimum_size = Vector2(124, 15); hud_fuel_bar.show_percentage = false
	hud_fuel_bar.add_theme_stylebox_override("background", UiTheme.panel_box(Color(0.08, 0.12, 0.18, 0.9), Color(1, 1, 1, 0.12), 6, 1, 0))
	hud_fuel_bar.add_theme_stylebox_override("fill", UiTheme.panel_box(Color(0.14, 0.84, 0.54), Color(0.45, 1.0, 0.78), 6, 0, 0))
	bh1.add_child(hud_fuel_bar)
	hud_dist_lbl = UiTheme.make_label("0m / 600m", 19, Color.WHITE, HORIZONTAL_ALIGNMENT_LEFT)
	bh1.add_child(hud_dist_lbl)
	var coin_row := UiTheme.make_icon_label("coin", "+0", 18, Color(1.0, 0.84, 0.22), 20)
	hud_coins_lbl = coin_row.get_child(1) as Label
	bh1.add_child(coin_row)
	bar1.add_child(bh1); tl.add_child(bar1)

	var bar2 := HBoxContainer.new(); bar2.add_theme_constant_override("separation", 8)
	var st_p := UiTheme.make_panel(Color(0.04, 0.07, 0.13, 0.82), Color(0.98, 0.68, 0.18, 0.50), 12, 6)
	var sh := HBoxContainer.new(); sh.add_theme_constant_override("separation", 8)
	hud_stage_bar = ProgressBar.new(); hud_stage_bar.custom_minimum_size = Vector2(104, 11); hud_stage_bar.show_percentage = false
	hud_stage_bar.add_theme_stylebox_override("background", UiTheme.panel_box(Color(0.08, 0.12, 0.18, 0.9), Color(1, 1, 1, 0.12), 5, 1, 0))
	hud_stage_bar.add_theme_stylebox_override("fill", UiTheme.panel_box(Color(0.98, 0.72, 0.14), Color(1.0, 0.9, 0.45), 5, 0, 0))
	sh.add_child(hud_stage_bar)
	hud_stage_lbl = UiTheme.make_label("المرتفعات", 14, Color.WHITE, HORIZONTAL_ALIGNMENT_RIGHT)
	sh.add_child(hud_stage_lbl)
	st_p.add_child(sh); bar2.add_child(st_p)

	var perk_p := UiTheme.make_panel(Color(0.05, 0.08, 0.14, 0.84), Color(1, 0.78, 0.18, 0.55), 12, 6)
	var perk_row := UiTheme.make_icon_label("star", "التوازن", 14, Color(1.0, 0.84, 0.25), 15)
	hud_perk_lbl = perk_row.get_child(1) as Label
	perk_p.add_child(perk_row); bar2.add_child(perk_p)

	var combo_p := UiTheme.make_panel(Color(0.28, 0.14, 0.04, 0.92), Color(1.0, 0.75, 0.18, 0.85), 12, 6)
	hud_combo_lbl = UiTheme.make_label("×2 كومبو", 14, Color(1.0, 0.90, 0.42), HORIZONTAL_ALIGNMENT_CENTER)
	combo_p.add_child(hud_combo_lbl); combo_p.visible = false; bar2.add_child(combo_p)

	var time_p := UiTheme.make_panel(Color(0.26, 0.06, 0.10, 0.92), Color(1.0, 0.35, 0.45, 0.85), 12, 6)
	hud_time_lbl = UiTheme.make_label("32.0s", 14, Color(1.0, 0.65, 0.72), HORIZONTAL_ALIGNMENT_CENTER)
	time_p.add_child(hud_time_lbl); time_p.visible = false; bar2.add_child(time_p)

	var haz_p := UiTheme.make_panel(Color(0.45, 0.08, 0.12, 0.94), Color(1.0, 0.36, 0.36, 0.92), 12, 6)
	var haz_row := UiTheme.make_icon_label("warn", "", 14, Color(1.0, 0.92, 0.65), 16)
	hud_hazard_lbl = haz_row.get_child(1) as Label
	haz_p.add_child(haz_row); haz_p.visible = false; bar2.add_child(haz_p)
	tl.add_child(bar2)

	# Top-Center Stunt Banner
	hud_stunt_box = UiTheme.make_panel(Color(0.06, 0.10, 0.18, 0.92), Color(1.0, 0.78, 0.18, 0.88), 16, 10)
	hud_stunt_box.set_anchors_preset(Control.PRESET_CENTER_TOP)
	hud_stunt_box.offset_top = 114; hud_stunt_box.offset_left = -190; hud_stunt_box.offset_right = 190
	var sv := VBoxContainer.new()
	hud_stunt_title = UiTheme.make_label("", 22, Color(1.0, 0.85, 0.24), HORIZONTAL_ALIGNMENT_CENTER)
	hud_stunt_sub = UiTheme.make_label("", 15, Color(0.85, 0.96, 1.0), HORIZONTAL_ALIGNMENT_CENTER)
	sv.add_child(hud_stunt_title); sv.add_child(hud_stunt_sub)
	hud_stunt_box.add_child(sv); hud_stunt_box.visible = false
	hud_panel.add_child(hud_stunt_box)

	# Top-Right Utility Controls (larger touch targets!)
	var tr := HBoxContainer.new()
	tr.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr.offset_right = -18; tr.offset_top = 14; tr.offset_left = -410
	tr.alignment = BoxContainer.ALIGNMENT_END
	tr.add_theme_constant_override("separation", 8)
	hud_panel.add_child(tr)

	hud_cam_btn = Button.new(); hud_cam_btn.text = "جانبية 3D"
	hud_cam_btn.custom_minimum_size = Vector2(128, 48)
	UiTheme.set_btn_icon(hud_cam_btn, "camera", 20)
	UiTheme.style_button(hud_cam_btn, Color(0.06, 0.12, 0.22, 0.88), Color(0.28, 0.78, 0.98, 0.70), Color.WHITE, 15, 12)
	hud_cam_btn.pressed.connect(_cycle_camera)
	tr.add_child(hud_cam_btn)

	hud_mute_btn = Button.new()
	hud_mute_btn.custom_minimum_size = Vector2(52, 48)
	UiTheme.set_btn_icon(hud_mute_btn, "sound_on", 22)
	hud_mute_btn.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	UiTheme.style_button(hud_mute_btn, Color(0.06, 0.10, 0.18, 0.88), Color(1, 1, 1, 0.28), Color.WHITE, 16, 12)
	hud_mute_btn.pressed.connect(func():
		GameData.save["settings"]["muted"] = not bool(GameData.save["settings"]["muted"])
		GameData.persist()
		_update_hud()
	)
	tr.add_child(hud_mute_btn)

	var rst := Button.new()
	rst.custom_minimum_size = Vector2(52, 48)
	UiTheme.set_btn_icon(rst, "restart", 22)
	rst.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	UiTheme.style_button(rst, Color(0.06, 0.10, 0.18, 0.88), Color(1, 1, 1, 0.28), Color.WHITE, 16, 12)
	rst.pressed.connect(_start_race)
	tr.add_child(rst)

	var pause_b := Button.new()
	pause_b.custom_minimum_size = Vector2(52, 48)
	UiTheme.set_btn_icon(pause_b, "pause", 20)
	pause_b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	UiTheme.style_button(pause_b, Color(0.06, 0.10, 0.18, 0.88), Color(1, 1, 1, 0.28), Color.WHITE, 16, 12)
	pause_b.pressed.connect(func(): _set_phase(Phase.PAUSED))
	tr.add_child(pause_b)

	# Bottom-Left: BIG Ergonomic BRAKE Multi-Touch Racing Pedal (208x152 px + Aluminum Pedal Icon!)
	var brake_btn := Button.new(); brake_btn.text = "فرامل"
	UiTheme.set_btn_icon(brake_btn, "pedal_brake", 34)
	brake_btn.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	brake_btn.offset_left = 28; brake_btn.offset_bottom = -22; brake_btn.offset_right = 236; brake_btn.offset_top = -174
	UiTheme.style_button(brake_btn, Color(0.42, 0.08, 0.13, 0.90), Color(1.0, 0.36, 0.42, 0.96), Color.WHITE, 26, 22)
	brake_btn.button_down.connect(func(): _touch_brake = true; brake_btn.modulate = Color(1.18, 0.92, 0.92))
	brake_btn.button_up.connect(func(): _touch_brake = false; brake_btn.modulate = Color.WHITE)
	hud_panel.add_child(brake_btn)

	# Bottom-Center: Digital 3D Speedometer + Live RPM Bar
	var sp_p := UiTheme.make_panel(Color(0.04, 0.08, 0.14, 0.88), Color(0.28, 0.78, 0.98, 0.60), 18, 10)
	sp_p.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	sp_p.offset_left = -112; sp_p.offset_right = 112; sp_p.offset_bottom = -22; sp_p.offset_top = -104
	var sp_v := VBoxContainer.new(); sp_v.add_theme_constant_override("separation", 5)
	hud_speed_lbl = UiTheme.make_label("0 KM/H", 28, Color.WHITE, HORIZONTAL_ALIGNMENT_CENTER)
	hud_speed_lbl.text_direction = Control.TEXT_DIRECTION_LTR
	sp_v.add_child(hud_speed_lbl)
	hud_rpm_bar = ProgressBar.new(); hud_rpm_bar.custom_minimum_size = Vector2(180, 10); hud_rpm_bar.show_percentage = false
	hud_rpm_bar.add_theme_stylebox_override("background", UiTheme.panel_box(Color(0.08, 0.12, 0.18, 0.9), Color(1, 1, 1, 0.12), 5, 1, 0))
	hud_rpm_bar.add_theme_stylebox_override("fill", UiTheme.panel_box(Color(0.22, 0.86, 1.0), Color(0.6, 0.98, 1.0), 5, 0, 0))
	sp_v.add_child(hud_rpm_bar)
	sp_p.add_child(sp_v)
	hud_panel.add_child(sp_p)

	# Bottom-Right: BIG Ergonomic NITRO (154x116) + GAS (208x152 + Aluminum Pedal Icon!)
	var nitro_btn := Button.new(); nitro_btn.text = "نيترو"
	UiTheme.set_btn_icon(nitro_btn, "nitro", 26)
	nitro_btn.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	nitro_btn.offset_right = -252; nitro_btn.offset_left = -406; nitro_btn.offset_bottom = -22; nitro_btn.offset_top = -138
	UiTheme.style_button(nitro_btn, Color(0.06, 0.34, 0.58, 0.92), Color(0.28, 0.88, 1.0, 0.96), Color.WHITE, 21, 18)
	nitro_btn.button_down.connect(func(): _touch_nitro = true; nitro_btn.modulate = Color(1.15, 1.15, 1.25))
	nitro_btn.button_up.connect(func(): _touch_nitro = false; nitro_btn.modulate = Color.WHITE)
	hud_panel.add_child(nitro_btn)

	hud_nitro_bar = ProgressBar.new()
	hud_nitro_bar.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	hud_nitro_bar.offset_right = -266; hud_nitro_bar.offset_left = -392; hud_nitro_bar.offset_bottom = -32; hud_nitro_bar.offset_top = -44
	hud_nitro_bar.show_percentage = false
	hud_nitro_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_nitro_bar.add_theme_stylebox_override("background", UiTheme.panel_box(Color(0.04, 0.12, 0.22, 0.9), Color(1, 1, 1, 0.15), 5, 1, 0))
	hud_nitro_bar.add_theme_stylebox_override("fill", UiTheme.panel_box(Color(0.24, 0.90, 1.0), Color(0.7, 0.98, 1.0), 5, 0, 0))
	hud_panel.add_child(hud_nitro_bar)

	var gas_btn := Button.new(); gas_btn.text = "بنزين"
	UiTheme.set_btn_icon(gas_btn, "pedal_gas", 34)
	gas_btn.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	gas_btn.offset_right = -28; gas_btn.offset_left = -236; gas_btn.offset_bottom = -22; gas_btn.offset_top = -174
	UiTheme.style_button(gas_btn, Color(0.07, 0.56, 0.36, 0.92), Color(0.32, 0.98, 0.72, 0.98), Color.WHITE, 26, 22)
	gas_btn.button_down.connect(func(): _touch_gas = true; gas_btn.modulate = Color(0.92, 1.20, 1.02))
	gas_btn.button_up.connect(func(): _touch_gas = false; gas_btn.modulate = Color.WHITE)
	hud_panel.add_child(gas_btn)

func _update_hud() -> void:
	var fuel_pct := int(round((sim.fuel / maxf(1.0, sim.max_fuel)) * 100.0))
	hud_fuel_lbl.text = "وقود %d%%" % fuel_pct
	hud_fuel_bar.value = fuel_pct
	var f_col := Color(0.14, 0.84, 0.54) if fuel_pct > 40 else (Color(0.98, 0.72, 0.12) if fuel_pct > 20 else Color(0.96, 0.24, 0.28))
	hud_fuel_bar.add_theme_stylebox_override("fill", UiTheme.panel_box(f_col, f_col.lightened(0.2), 6, 0, 0))

	var b: Dictionary = GameData.BIOMES[GameData.save["selected_biome"]]
	var st_len := int(b["stage_length"])
	hud_dist_lbl.text = ("%dm / %dm" % [sim.distance_m, st_len]) if terrain.has_finish else ("%dm" % sim.distance_m)
	hud_coins_lbl.text = "+%d" % sim.run_coins
	hud_stage_bar.value = clampf(float(sim.distance_m) / maxf(1.0, float(st_len)) * 100.0, 0.0, 100.0)
	hud_stage_lbl.text = ("مخاطر · " if String(GameData.save["selected_mode"]) == "hazards" else "") + String(b["name"])

	var v: Dictionary = GameData.VEHICLES[GameData.save["selected_vehicle"]]
	var p_name := String(v["perk_name"])
	hud_perk_lbl.text = (p_name + " ×" + str(sim.rollcage_charges)) if sim.rollcage_charges > 0 else p_name

	(hud_combo_lbl.get_parent() as Control).visible = sim.combo_mult >= 2
	if sim.combo_mult >= 2:
		hud_combo_lbl.text = "×" + str(sim.combo_mult) + " كومبو"

	(hud_time_lbl.get_parent() as Control).visible = (String(GameData.save["selected_mode"]) == "time_attack")
	if String(GameData.save["selected_mode"]) == "time_attack":
		hud_time_lbl.text = "%.1fs" % sim.time_remaining

	var haz_panel := hud_hazard_lbl.get_parent().get_parent() as Control
	haz_panel.visible = not sim.hazard_alert.is_empty()
	if not sim.hazard_alert.is_empty():
		hud_hazard_lbl.text = sim.hazard_alert

	hud_stunt_box.visible = not sim.stunt_banner_title.is_empty()
	if hud_stunt_box.visible:
		hud_stunt_title.text = sim.stunt_banner_title
		hud_stunt_sub.text = sim.stunt_banner_sub

	var spd := int(round(sim.speed_kmh))
	hud_speed_lbl.text = str(spd) + " KM/H"
	hud_speed_lbl.add_theme_color_override("font_color", Color(0.32, 0.90, 1.0) if (sim.nitro_active or spd >= 135) else (Color(1.0, 0.82, 0.24) if spd >= 85 else Color.WHITE))
	hud_rpm_bar.value = sim.rpm * 100.0
	hud_nitro_bar.value = sim.nitro_charge * 100.0

	var cam_labels := ["جانبية 3D", "خلفية 3D", "قمرة 3D"]
	hud_cam_btn.text = cam_labels[camera_mode]
	UiTheme.set_btn_icon(hud_mute_btn, "sound_off" if bool(GameData.save["settings"]["muted"]) else "sound_on", 22)
	hud_mute_btn.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER

# Automated Physics Audit, Mode-Separation Verification & Visual Capture Suite (--capture)
func _run_visual_capture_suite() -> void:
	await get_tree().process_frame
	await get_tree().process_frame

	# 1. Highlands 3D Title (Sculpted Buggy + Fresnel Paint + Organic Pines + Stages Mode Subtitle!)
	GameData.save["selected_biome"] = "highlands"
	GameData.save["selected_vehicle"] = "buggy"
	GameData.save["selected_mode"] = "stages"
	_rebuild_scene_for_selection()
	_set_phase(Phase.TITLE)
	await get_tree().create_timer(0.45).timeout
	await get_tree().process_frame
	get_viewport().get_texture().get_image().save_png("/tmp/godot_v43_highlands_title.png")

	# 2. Baghdad 3D Title (Sculpted Cyber GT + Ribbed Abbasid Mosque Dome + Arched Palms + Hazards Pill!)
	GameData.save["selected_biome"] = "baghdad"
	GameData.save["selected_vehicle"] = "cyber_gt"
	GameData.save["selected_mode"] = "hazards"
	_rebuild_scene_for_selection()
	_set_phase(Phase.TITLE)
	await get_tree().create_timer(0.45).timeout
	await get_tree().process_frame
	get_viewport().get_texture().get_image().save_png("/tmp/godot_v43_baghdad_title.png")

	# 3. Enclosed 3D Garage Studio (ReflectionProbe + Sculpted Titan 6x6 Clearcoat Reflections!)
	GameData.save["selected_vehicle"] = "titan_6x6"
	_rebuild_scene_for_selection()
	_set_phase(Phase.GARAGE)
	_garage_yaw = 0.68; _garage_pitch = 0.22
	await get_tree().create_timer(0.45).timeout
	await get_tree().process_frame
	get_viewport().get_texture().get_image().save_png("/tmp/godot_v43_garage_titan.png")

	# 4. Physics Stress Audit + Strict Mode Separation Audit (Stages MUST have 0 hazards!)
	GameData.save["selected_biome"] = "highlands"
	GameData.save["selected_vehicle"] = "buggy"
	GameData.save["selected_mode"] = "stages"
	camera_mode = 0
	_start_race()
	var wr := float(GameData.VEHICLES["buggy"]["wheel_r"])
	var wb := float(GameData.VEHICLES["buggy"]["wheelbase"]) * 0.5
	var min_clear := 999.0
	var max_pitch_err := 0.0
	for _step_i in range(180):
		terrain.ensure_generated(sim.pos.x + 115.0)
		sim.step(1.0 / 60.0, true, false, false, terrain, "stages")
		var ca := cos(sim.angle); var sa := sin(sim.angle)
		var r_clr := (sim.pos.y - sa * wb - wr) - terrain.get_surface_y(sim.pos.x - ca * wb)
		var f_clr := (sim.pos.y + sa * wb - wr) - terrain.get_surface_y(sim.pos.x + ca * wb)
		min_clear = minf(min_clear, minf(r_clr, f_clr))
		if not sim.airborne:
			var g_r := terrain.get_surface_y(sim.pos.x - ca * wb)
			var g_f := terrain.get_surface_y(sim.pos.x + ca * wb)
			var slope := atan2(g_f - g_r, wb * 2.0)
			max_pitch_err = maxf(max_pitch_err, absf(wrapf(sim.angle - slope, -PI, PI)))
	_sync_3d_vehicles(0.016)
	_update_hud()
	for _i in range(3): await get_tree().process_frame
	get_viewport().get_texture().get_image().save_png("/tmp/godot_v43_race_side.png")
	var stages_haz_count := terrain.bridges.size() + terrain.rivers.size() + terrain.boulders.size() + terrain.lava_geysers.size()
	print("PHYSICS_AUDIT x=%.1fm speed=%.1f min_wheel_clearance=%.4f max_ground_pitch_err=%.4f stages_hazards=%d crashed=%s" % [sim.pos.x, sim.speed_kmh, min_clear, max_pitch_err, stages_haz_count, str(sim.crashed)])

	# 5. Victory Modal with 3 Stars + Prominent Next Stage ("المرحلة التالية") Button!
	sim.victory = true
	sim.distance_m = 600
	sim.run_coins = 420
	sim.total_flips = 3
	_finish_run()
	await get_tree().create_timer(0.85).timeout
	await get_tree().process_frame
	get_viewport().get_texture().get_image().save_png("/tmp/godot_v43_victory_next.png")

	print("GODOT_CAPTURE_OK")
	get_tree().quit()
