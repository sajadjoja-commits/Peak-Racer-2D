class_name TerrainWorld
extends Node3D

# Realistic PBR 3D Terrain Ribbon, Continuous Valley & Sculpted Mountain Ranges,
# 10 Iconic 3D Worlds, Extreme Hazards, Animated Water Shader & Rich Roadside Props.

const ROAD_HALF_WIDTH := 3.2
const VERGE_OUTER := 4.3
const STEP_X := 1.5

var biome_id := "highlands"
var game_mode := "stages"
var stage_length := 600.0
var has_finish := true
var roughness := 0.85

var generated_up_to := -24.0
var _chunk_nodes: Array[Node3D] = []

# Interactive world entities
var coins: Array[Dictionary] = []
var fuels: Array[Dictionary] = []
var gems: Array[Dictionary] = []
var ramps: Array[Dictionary] = []
var crates: Array[Dictionary] = []
var checkpoints: Array[Dictionary] = []
var bridges: Array[Dictionary] = []
var rivers: Array[Dictionary] = []
var boulders: Array[Dictionary] = []
var lava_geysers: Array[Dictionary] = []

var _next_coin_x := 22.0
var _next_fuel_x := 115.0
var _next_gem_x := 190.0
var _next_ramp_x := 52.0
var _next_crate_x := 36.0
var _next_checkpoint_x := 135.0
var _next_hazard_x := 68.0
var _next_landmark_x := 12.0
var _finish_spawned := false

# Cached PBR & Shader materials per biome
var _mat_road: Material
var _mat_verge: StandardMaterial3D
var _mat_cliff: StandardMaterial3D
var _mat_mountain: ShaderMaterial
var _mat_water: ShaderMaterial
var _mat_coin: StandardMaterial3D
var _mat_fuel: StandardMaterial3D
var _mat_gem: StandardMaterial3D
var _mat_ramp: StandardMaterial3D
var _mat_crate: StandardMaterial3D
var _mat_wood: StandardMaterial3D
var _mat_boulder: StandardMaterial3D
var _mat_lava: StandardMaterial3D
var _mat_rail: StandardMaterial3D
var _mat_lamp_glow: StandardMaterial3D
var _mat_foliage_a: StandardMaterial3D
var _mat_foliage_b: StandardMaterial3D
var _mat_bark: StandardMaterial3D

# Wind-animated sculpted trees & cached .obj meshes
var _sway_trees: Array[Dictionary] = []
var _mesh_pine_tier: Mesh
var _mesh_palm_frond: Mesh
var _mesh_mosque_dome: Mesh

const SHADER_MOUNTAIN := preload("res://shaders/mountain_range.gdshader")
const SHADER_WATER := preload("res://shaders/river_water.gdshader")

func setup(b_id: String, mode: String) -> void:
	clear_world()
	biome_id = b_id
	game_mode = mode
	var b: Dictionary = GameData.BIOMES[b_id]
	stage_length = float(b["stage_length"])
	has_finish = (mode == "stages" or mode == "hazards")
	roughness = float(b["roughness"])

	if _mesh_pine_tier == null:
		_mesh_pine_tier = load("res://assets/models/pine_tier_organic.obj") as Mesh
		_mesh_palm_frond = load("res://assets/models/palm_frond_arched.obj") as Mesh
		_mesh_mosque_dome = load("res://assets/models/mosque_dome_ribbed.obj") as Mesh

	_mat_road = PbrMaterials.get_road_material(b_id)
	_mat_verge = PbrMaterials.get_verge_material(b_id)
	_mat_cliff = PbrMaterials.get_cliff_material(b_id)
	_mat_wood = PbrMaterials.get_wood_material()
	_mat_boulder = PbrMaterials.get_boulder_material()

	# Custom slope-and-height mountain shader material tailored to each biome!
	_mat_mountain = ShaderMaterial.new()
	_mat_mountain.shader = SHADER_MOUNTAIN
	_configure_mountain_shader(b_id, b)

	# Custom animated flowing water shader material!
	_mat_water = ShaderMaterial.new()
	_mat_water.shader = SHADER_WATER
	if b_id == "volcano":
		_mat_water.set_shader_parameter("shallow_color", Color(0.95, 0.36, 0.06))
		_mat_water.set_shader_parameter("deep_color", Color(0.42, 0.08, 0.02))
		_mat_water.set_shader_parameter("foam_color", Color(1.0, 0.82, 0.24))
	elif b_id == "forest":
		_mat_water.set_shader_parameter("shallow_color", Color(0.08, 0.50, 0.46))
		_mat_water.set_shader_parameter("deep_color", Color(0.03, 0.22, 0.24))
	else:
		_mat_water.set_shader_parameter("shallow_color", Color(0.08, 0.56, 0.80))
		_mat_water.set_shader_parameter("deep_color", Color(0.02, 0.22, 0.44))

	_mat_coin = _std_mat(Color(1.0, 0.82, 0.16), 0.90, 0.14, Color(1.0, 0.72, 0.06), 0.42)
	_mat_fuel = _std_mat(Color(0.90, 0.12, 0.14), 0.38, 0.28, Color(0.95, 0.16, 0.12), 0.35)
	_mat_gem = _std_mat(Color(0.20, 0.92, 1.0), 0.75, 0.10, Color(0.18, 0.88, 1.0), 1.6)
	_mat_ramp = _std_mat(Color(0.12, 0.76, 0.98), 0.60, 0.22, Color(0.14, 0.84, 1.0), 0.95)
	_mat_crate = _mat_wood
	_mat_lava = _std_mat(Color(1.0, 0.34, 0.05), 0.05, 0.2, Color(1.0, 0.44, 0.06), 3.2)
	_mat_rail = _std_mat(Color(0.68, 0.72, 0.76), 0.78, 0.30)
	_mat_lamp_glow = _std_mat(Color(1.0, 0.92, 0.68), 0.1, 0.1, Color(1.0, 0.84, 0.45) if b_id != "tokyo" else Color(0.32, 0.90, 1.0), 3.2)

	var is_snow := (b_id == "snow")
	_mat_foliage_a = _std_mat(Color(0.70, 0.80, 0.88) if is_snow else Color(0.06, 0.24, 0.10), 0.02, 0.90)
	_mat_foliage_b = _std_mat(Color(0.86, 0.93, 0.98) if is_snow else Color(0.11, 0.34, 0.13), 0.02, 0.86)
	_mat_bark = _std_mat(Color(0.24, 0.15, 0.08), 0.02, 0.95)

	generated_up_to = -30.0
	_next_coin_x = 18.0
	_next_fuel_x = 110.0
	_next_gem_x = 185.0
	_next_ramp_x = 48.0
	_next_crate_x = 34.0
	_next_checkpoint_x = 135.0
	_next_hazard_x = 64.0
	_next_landmark_x = -8.0
	_finish_spawned = false

	ensure_generated(140.0)

func _configure_mountain_shader(b_id: String, b: Dictionary) -> void:
	_mat_mountain.set_shader_parameter("fog_tint", b["fog_color"])
	_mat_mountain.set_shader_parameter("lava_glow", 0.0)
	match b_id:
		"highlands":
			_mat_mountain.set_shader_parameter("base_color", Color(0.11, 0.29, 0.11))
			_mat_mountain.set_shader_parameter("rock_color", Color(0.24, 0.26, 0.30))
			_mat_mountain.set_shader_parameter("peak_color", Color(0.92, 0.96, 1.0))
			_mat_mountain.set_shader_parameter("peak_height", 14.0)
			_mat_mountain.set_shader_parameter("peak_blend", 0.90)
		"kurdistan":
			_mat_mountain.set_shader_parameter("base_color", Color(0.16, 0.30, 0.13))
			_mat_mountain.set_shader_parameter("rock_color", Color(0.32, 0.28, 0.25))
			_mat_mountain.set_shader_parameter("peak_color", Color(0.94, 0.96, 1.0))
			_mat_mountain.set_shader_parameter("peak_height", 13.0)
			_mat_mountain.set_shader_parameter("peak_blend", 0.95)
		"desert", "cairo":
			_mat_mountain.set_shader_parameter("base_color", Color(0.80, 0.60, 0.32))
			_mat_mountain.set_shader_parameter("rock_color", Color(0.60, 0.38, 0.20))
			_mat_mountain.set_shader_parameter("peak_color", Color(0.92, 0.72, 0.42))
			_mat_mountain.set_shader_parameter("peak_height", 16.0)
			_mat_mountain.set_shader_parameter("peak_blend", 0.55)
		"baghdad":
			_mat_mountain.set_shader_parameter("base_color", Color(0.54, 0.42, 0.26))
			_mat_mountain.set_shader_parameter("rock_color", Color(0.44, 0.31, 0.20))
			_mat_mountain.set_shader_parameter("peak_color", Color(0.86, 0.62, 0.38))
			_mat_mountain.set_shader_parameter("peak_height", 18.0)
			_mat_mountain.set_shader_parameter("peak_blend", 0.40)
		"snow":
			_mat_mountain.set_shader_parameter("base_color", Color(0.76, 0.85, 0.94))
			_mat_mountain.set_shader_parameter("rock_color", Color(0.28, 0.35, 0.46))
			_mat_mountain.set_shader_parameter("peak_color", Color(0.97, 0.99, 1.0))
			_mat_mountain.set_shader_parameter("peak_height", 8.0)
			_mat_mountain.set_shader_parameter("peak_blend", 1.0)
		"volcano":
			_mat_mountain.set_shader_parameter("base_color", Color(0.14, 0.10, 0.10))
			_mat_mountain.set_shader_parameter("rock_color", Color(0.22, 0.16, 0.15))
			_mat_mountain.set_shader_parameter("peak_color", Color(0.32, 0.18, 0.14))
			_mat_mountain.set_shader_parameter("peak_height", 13.0)
			_mat_mountain.set_shader_parameter("peak_blend", 0.5)
			_mat_mountain.set_shader_parameter("lava_glow", 1.4)
		"dubai", "tokyo":
			_mat_mountain.set_shader_parameter("base_color", Color(0.08, 0.10, 0.18))
			_mat_mountain.set_shader_parameter("rock_color", Color(0.12, 0.14, 0.24))
			_mat_mountain.set_shader_parameter("peak_color", Color(0.22, 0.22, 0.36))
			_mat_mountain.set_shader_parameter("peak_height", 20.0)
			_mat_mountain.set_shader_parameter("peak_blend", 0.35)
		_: # forest
			_mat_mountain.set_shader_parameter("base_color", Color(0.10, 0.30, 0.13))
			_mat_mountain.set_shader_parameter("rock_color", Color(0.22, 0.28, 0.20))
			_mat_mountain.set_shader_parameter("peak_color", Color(0.45, 0.62, 0.52))
			_mat_mountain.set_shader_parameter("peak_height", 16.0)
			_mat_mountain.set_shader_parameter("peak_blend", 0.65)

func clear_world() -> void:
	for c in get_children():
		c.queue_free()
	_chunk_nodes.clear()
	coins.clear()
	fuels.clear()
	gems.clear()
	ramps.clear()
	crates.clear()
	checkpoints.clear()
	bridges.clear()
	rivers.clear()
	boulders.clear()
	lava_geysers.clear()
	_sway_trees.clear()

func _std_mat(col: Color, met := 0.1, rough := 0.8, em := Color.BLACK, em_e := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.metallic = met
	m.roughness = rough
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	if em_e > 0.01:
		m.emission_enabled = true
		m.emission = em
		m.emission_energy_multiplier = em_e
	return m

# Continuous deterministic terrain elevation curve (Y-UP in Godot 3D!)
func get_ground_y(x: float) -> float:
	if x <= 14.0:
		return 0.0
	var ramp_in := clampf((x - 14.0) / 28.0, 0.0, 1.0)
	var diff := clampf(1.0 + x / 950.0, 1.0, 1.75) * roughness
	var h := (
		sin(x * 0.055) * 2.2
		+ sin(x * 0.125 + 1.1) * 1.15
		+ cos(x * 0.026 + 0.5) * 3.1
		+ sin(x * 0.21) * 0.35
	) * ramp_in * diff

	if has_finish and x > stage_length - 26.0:
		var flat_t := clampf((x - (stage_length - 26.0)) / 22.0, 0.0, 1.0)
		h = lerpf(h, 0.5, flat_t)

	for br in bridges:
		if x >= br["start_x"] and x <= br["end_x"]:
			var u: float = (x - br["start_x"]) / maxf(1.0, br["end_x"] - br["start_x"])
			h -= sin(u * PI) * 5.2

	for rv in rivers:
		if x >= rv["start_x"] and x <= rv["end_x"]:
			var u: float = (x - rv["start_x"]) / maxf(1.0, rv["end_x"] - rv["start_x"])
			h -= sin(u * PI) * 1.45

	return h

func get_surface_y(x: float) -> float:
	var gy := get_ground_y(x)
	for br in bridges:
		if x >= br["start_x"] and x <= br["end_x"]:
			var u: float = (x - br["start_x"]) / maxf(1.0, br["end_x"] - br["start_x"])
			var deck_y: float = lerpf(br["y0"], br["y1"], u) - sin(u * PI) * 0.25
			var planks: Array = br["planks"]
			var idx := clampi(int(u * planks.size()), 0, planks.size() - 1)
			var drop := float(planks[idx]["drop"])
			if drop < 2.2:
				return maxf(gy, deck_y - drop)
	for rm in ramps:
		if x >= rm["x"] and x <= rm["x"] + rm["len"]:
			var u: float = (x - rm["x"]) / rm["len"]
			var ramp_y: float = rm["y0"] + u * rm["height"]
			return maxf(gy, ramp_y)
	return gy

func get_surface_normal(x: float) -> Vector2:
	var eps := 0.35
	var dy := get_surface_y(x + eps) - get_surface_y(x - eps)
	return Vector2(-dy, eps * 2.0).normalized()

func ensure_generated(target_x: float) -> void:
	while generated_up_to < target_x:
		var chunk_start := generated_up_to
		var chunk_end := chunk_start + 48.0
		_spawn_hazards_in_range(chunk_start, chunk_end)
		_build_terrain_chunk(chunk_start, chunk_end)
		_build_background_landscape_chunk(chunk_start, chunk_end)
		_spawn_entities_in_range(chunk_start, chunk_end)
		_spawn_landmarks_in_range(chunk_start, chunk_end)
		generated_up_to = chunk_end

	if has_finish and not _finish_spawned and generated_up_to >= stage_length - 10.0:
		_finish_spawned = true
		_spawn_finish_arch(stage_length)

func _add_quad_uv(st: SurfaceTool, a: Vector3, ua: Vector2, b: Vector3, ub: Vector2, c: Vector3, uc: Vector2, d: Vector3, ud: Vector2) -> void:
	st.set_uv(ua); st.add_vertex(a)
	st.set_uv(uc); st.add_vertex(c)
	st.set_uv(ub); st.add_vertex(b)
	st.set_uv(ua); st.add_vertex(a)
	st.set_uv(ud); st.add_vertex(d)
	st.set_uv(uc); st.add_vertex(c)

func _build_terrain_chunk(x0: float, x1: float) -> void:
	var chunk := Node3D.new()
	add_child(chunk)
	_chunk_nodes.append(chunk)

	var st_road := SurfaceTool.new()
	st_road.begin(Mesh.PRIMITIVE_TRIANGLES)
	var st_verge := SurfaceTool.new()
	st_verge.begin(Mesh.PRIMITIVE_TRIANGLES)
	var st_cliff := SurfaceTool.new()
	st_cliff.begin(Mesh.PRIMITIVE_TRIANGLES)

	var steps := int(ceil((x1 - x0) / STEP_X))
	var rw := ROAD_HALF_WIDTH
	var vw := VERGE_OUTER
	var cliff_depth := -24.0

	for i in range(steps):
		var xa := x0 + i * STEP_X
		var xb := minf(x1, xa + STEP_X)
		var ya := get_ground_y(xa)
		var yb := get_ground_y(xb)

		# UV.x tiles smoothly every 8 meters along the road
		var ua := xa * 0.125
		var ub := xb * 0.125

		# 1. Textured PBR Road Deck (z = -rw .. +rw)
		_add_quad_uv(
			st_road,
			Vector3(xa, ya, rw), Vector2(ua, 1.0),
			Vector3(xb, yb, rw), Vector2(ub, 1.0),
			Vector3(xb, yb, -rw), Vector2(ub, 0.0),
			Vector3(xa, ya, -rw), Vector2(ua, 0.0)
		)

		# 2. Front Grass/Sand/Snow Shoulder Verge (z = +rw .. +vw)
		_add_quad_uv(
			st_verge,
			Vector3(xa, ya - 0.14, vw), Vector2(ua * 1.4, 1.0),
			Vector3(xb, yb - 0.14, vw), Vector2(ub * 1.4, 1.0),
			Vector3(xb, yb + 0.01, rw), Vector2(ub * 1.4, 0.0),
			Vector3(xa, ya + 0.01, rw), Vector2(ua * 1.4, 0.0)
		)

		# 3. Back Grass/Sand/Snow Shoulder Verge sloping gently into valley (z = -rw .. -vw - 3.0)
		_add_quad_uv(
			st_verge,
			Vector3(xa, ya + 0.01, -rw), Vector2(ua * 1.4, 1.0),
			Vector3(xb, yb + 0.01, -rw), Vector2(ub * 1.4, 1.0),
			Vector3(xb, yb - 0.65, -vw - 3.5), Vector2(ub * 1.4, 0.0),
			Vector3(xa, ya - 0.65, -vw - 3.5), Vector2(ua * 1.4, 0.0)
		)

		# 4. Foreground Stratified Cliff Cross-Section Wall (z = +vw, facing +Z)
		var cu0 := xa * 0.11
		var cu1 := xb * 0.11
		var cv_bot_a := (ya - cliff_depth) * 0.085
		var cv_bot_b := (yb - cliff_depth) * 0.085
		st_cliff.set_uv(Vector2(cu0, 0.0)); st_cliff.add_vertex(Vector3(xa, ya - 0.14, vw))
		st_cliff.set_uv(Vector2(cu1, cv_bot_b)); st_cliff.add_vertex(Vector3(xb, cliff_depth, vw))
		st_cliff.set_uv(Vector2(cu0, cv_bot_a)); st_cliff.add_vertex(Vector3(xa, cliff_depth, vw))

		st_cliff.set_uv(Vector2(cu0, 0.0)); st_cliff.add_vertex(Vector3(xa, ya - 0.14, vw))
		st_cliff.set_uv(Vector2(cu1, 0.0)); st_cliff.add_vertex(Vector3(xb, yb - 0.14, vw))
		st_cliff.set_uv(Vector2(cu1, cv_bot_b)); st_cliff.add_vertex(Vector3(xb, cliff_depth, vw))

	for pair in [[st_road, _mat_road], [st_verge, _mat_verge], [st_cliff, _mat_cliff]]:
		var st: SurfaceTool = pair[0]
		st.generate_normals()
		var mi := MeshInstance3D.new()
		mi.mesh = st.commit()
		mi.material_override = pair[1]
		chunk.add_child(mi)

	# Roadside Highway Guardrails & Night Streetlamps along back verge!
	var is_night_city := biome_id in ["dubai", "tokyo", "baghdad"]
	var post_x := x0 + 2.0
	while post_x < x1 - 1.0:
		var py := get_ground_y(post_x)
		# Skip guardrails across bridges & rivers
		var on_gap := false
		for br in bridges:
			if post_x >= br["start_x"] - 1.0 and post_x <= br["end_x"] + 1.0:
				on_gap = true
		for rv in rivers:
			if post_x >= rv["start_x"] - 1.0 and post_x <= rv["end_x"] + 1.0:
				on_gap = true
		if not on_gap:
			# Guardrail post
			var post := MeshInstance3D.new()
			var pm := BoxMesh.new(); pm.size = Vector3(0.12, 0.78, 0.12)
			post.mesh = pm; post.material_override = _mat_rail
			post.position = Vector3(post_x, py + 0.36, -rw - 0.35)
			chunk.add_child(post)

			# Connecting steel beam
			if post_x + 4.5 < x1:
				var py2 := get_ground_y(post_x + 4.5)
				var beam := MeshInstance3D.new()
				var bm := BoxMesh.new(); bm.size = Vector3(4.6, 0.18, 0.08)
				beam.mesh = bm; beam.material_override = _mat_rail
				beam.position = Vector3(post_x + 2.25, (py + py2) * 0.5 + 0.58, -rw - 0.32)
				beam.rotation.z = atan2(py2 - py, 4.5)
				chunk.add_child(beam)

			# Streetlamps every 18m on Baghdad / Dubai / Tokyo!
			if is_night_city and int(round(post_x)) % 18 < 5:
				var pole := MeshInstance3D.new()
				var cm := CylinderMesh.new(); cm.top_radius = 0.07; cm.bottom_radius = 0.11; cm.height = 5.4; cm.radial_segments = 8
				pole.mesh = cm; pole.material_override = _mat_rail
				pole.position = Vector3(post_x, py + 2.7, -rw - 0.75)
				chunk.add_child(pole)

				var arm := MeshInstance3D.new()
				var am := BoxMesh.new(); am.size = Vector3(0.10, 0.10, 1.4)
				arm.mesh = am; arm.material_override = _mat_rail
				arm.position = Vector3(post_x, py + 5.35, -rw - 0.10)
				chunk.add_child(arm)

				var bulb := MeshInstance3D.new()
				var lm := BoxMesh.new(); lm.size = Vector3(0.32, 0.12, 0.55)
				bulb.mesh = lm; bulb.material_override = _mat_lamp_glow
				bulb.position = Vector3(post_x, py + 5.25, -rw + 0.45)
				chunk.add_child(bulb)
		post_x += 4.5

# Continuous Rolling Valley + Sculpted Jagged 3D Mountain Range (ELIMINATES HORIZON VOID & CONES!)
func _mountain_height(wx: float, wz: float) -> float:
	var dist := maxf(0.0, -wz - 7.5)
	var base_y := get_ground_y(wx) - 0.65

	# Gentle rolling valley from z=-7.5 to -26, then rising majestic alpine/desert ridges z=-26..-125!
	var valley := (sin(wx * 0.038 + wz * 0.05) * 1.8 + cos(wx * 0.082 - wz * 0.07) * 0.9) * clampf(dist / 16.0, 0.0, 1.0)

	var ridge_t := clampf((dist - 18.0) / 55.0, 0.0, 1.0)
	var ridge_amp := 26.0
	if biome_id in ["dubai", "tokyo", "baghdad"]:
		ridge_amp = 10.0 # Keep city skylines dominant, gentle hills behind
	elif biome_id in ["kurdistan", "snow", "volcano"]:
		ridge_amp = 34.0

	# Sharp ridged fractal peaks (abs-folded waves create real jagged alpine crests!)
	var r1 := 1.0 - absf(sin(wx * 0.022 + wz * 0.018 + 0.4))
	var r2 := 1.0 - absf(sin(wx * 0.053 - wz * 0.041 + 1.9))
	var r3 := 1.0 - absf(cos(wx * 0.115 + wz * 0.085))
	var ridge := (pow(r1, 1.8) * 0.62 + pow(r2, 2.0) * 0.28 + r3 * 0.10) * ridge_amp * ridge_t * ridge_t

	# Secondary closer foothills ridge around z=-28..-50
	var foot_band := exp(-pow((dist - 28.0) / 14.0, 2.0))
	var foot_amp := 7.0 if biome_id in ["dubai", "tokyo", "baghdad"] else 12.5
	var foot := (1.0 - absf(sin(wx * 0.045 + 0.8))) * foot_amp * foot_band

	return base_y + valley + foot + ridge - clampf(dist * 0.04, 0.0, 3.0)

func _build_background_landscape_chunk(x0: float, x1: float) -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	var z_rows: Array[float] = [-7.8, -14.0, -23.0, -35.0, -52.0, -76.0, -108.0, -142.0]
	var x_step := 4.0
	var cols := int(ceil((x1 - x0) / x_step))

	for ix in range(cols):
		var xa := x0 + float(ix) * x_step
		var xb := minf(x1, xa + x_step)
		for iz in range(z_rows.size() - 1):
			var za := z_rows[iz]
			var zb := z_rows[iz + 1]
			var p00 := Vector3(xa, _mountain_height(xa, za), za)
			var p10 := Vector3(xb, _mountain_height(xb, za), za)
			var p11 := Vector3(xb, _mountain_height(xb, zb), zb)
			var p01 := Vector3(xa, _mountain_height(xa, zb), zb)

			st.add_vertex(p00); st.add_vertex(p11); st.add_vertex(p10)
			st.add_vertex(p00); st.add_vertex(p01); st.add_vertex(p11)

	st.generate_normals()
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = _mat_mountain
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)

	# Right-side smooth valley floor below foreground cliff (completes Chase 3D & Cockpit 3D vista seamlessly!)
	var st_r := SurfaceTool.new()
	st_r.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rz_rows: Array[float] = [4.4, 16.0, 38.0, 75.0, 125.0]
	for ix in range(cols):
		var xa := x0 + float(ix) * x_step
		var xb := minf(x1, xa + x_step)
		var gya := get_ground_y(xa)
		var gyb := get_ground_y(xb)
		for iz in range(rz_rows.size() - 1):
			var za := rz_rows[iz]
			var zb := rz_rows[iz + 1]
			var da := -6.2 - (za - 4.4) * 0.14 + sin(xa * 0.035 + za * 0.04) * 1.1
			var db := -6.2 - (zb - 4.4) * 0.14 + sin(xb * 0.035 + zb * 0.04) * 1.1
			st_r.set_uv(Vector2(xa * 0.1, za * 0.1)); st_r.add_vertex(Vector3(xa, gya + da, za))
			st_r.set_uv(Vector2(xb * 0.1, za * 0.1)); st_r.add_vertex(Vector3(xb, gyb + da, za))
			st_r.set_uv(Vector2(xb * 0.1, zb * 0.1)); st_r.add_vertex(Vector3(xb, gyb + db, zb))
			st_r.set_uv(Vector2(xa * 0.1, za * 0.1)); st_r.add_vertex(Vector3(xa, gya + da, za))
			st_r.set_uv(Vector2(xb * 0.1, zb * 0.1)); st_r.add_vertex(Vector3(xb, gyb + db, zb))
			st_r.set_uv(Vector2(xa * 0.1, zb * 0.1)); st_r.add_vertex(Vector3(xa, gya + db, zb))
	st_r.generate_normals()
	var mi_r := MeshInstance3D.new()
	mi_r.mesh = st_r.commit()
	mi_r.material_override = _mat_verge
	mi_r.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi_r)

func _spawn_hazards_in_range(x0: float, x1: float) -> void:
	# STRICT MODE SEPARATION: Extreme Hazards spawn ONLY in "hazards" mode!
	# Stages ("stages"), Endless, and Time Attack remain clean, pure mountain racing.
	if game_mode != "hazards":
		return
	var spacing := 48.0
	while _next_hazard_x < x1:
		var hx := _next_hazard_x
		_next_hazard_x += spacing + fmod(hx * 7.3, 16.0)
		if hx < 46.0 or (has_finish and hx > stage_length - 48.0):
			continue
		var kind_idx := int(hx / 45.0) % 4
		if kind_idx == 0:
			var span := 18.0
			var y0 := get_ground_y(hx)
			var y1 := get_ground_y(hx + span)
			var collapsing := true
			var plank_count := 8
			var planks: Array = []
			var br_node := Node3D.new()
			add_child(br_node)
			# Bridge tower pylons at both ends
			for end_x: float in [hx, hx + span]:
				var ey := y0 if end_x == hx else y1
				for side: float in [-1.0, 1.0]:
					var py_p := MeshInstance3D.new()
					var pm := BoxMesh.new(); pm.size = Vector3(0.45, 3.6, 0.45)
					py_p.mesh = pm; py_p.material_override = _mat_wood
					py_p.position = Vector3(end_x, ey + 1.5, side * (ROAD_HALF_WIDTH + 0.1))
					br_node.add_child(py_p)
			for p in range(plank_count):
				var u := (float(p) + 0.5) / float(plank_count)
				var px := lerpf(hx, hx + span, u)
				var py := lerpf(y0, y1, u) - sin(u * PI) * 0.25
				var pm := MeshInstance3D.new()
				var bm := BoxMesh.new()
				bm.size = Vector3(span / plank_count - 0.12, 0.36, ROAD_HALF_WIDTH * 1.95)
				pm.mesh = bm
				pm.material_override = _mat_wood
				pm.position = Vector3(px, py - 0.18, 0)
				br_node.add_child(pm)
				planks.append({"node": pm, "base_y": py - 0.18, "drop": 0.0, "vy": 0.0, "triggered": false})
			bridges.append({
				"start_x": hx, "end_x": hx + span, "y0": y0, "y1": y1,
				"collapsing": collapsing, "planks": planks, "node": br_node
			})
		elif kind_idx == 1:
			# Flowing Animated 3D River with custom ripple/foam shader!
			var r_span := 15.0
			var water_y := minf(get_ground_y(hx), get_ground_y(hx + r_span)) - 0.22
			var wm := MeshInstance3D.new()
			var pm := PlaneMesh.new()
			pm.size = Vector2(r_span, ROAD_HALF_WIDTH * 3.2)
			pm.subdivide_width = 16
			pm.subdivide_depth = 8
			wm.mesh = pm
			wm.material_override = _mat_water
			wm.position = Vector3(hx + r_span * 0.5, water_y, -1.2)
			add_child(wm)
			rivers.append({"start_x": hx, "end_x": hx + r_span, "water_y": water_y, "node": wm})
		elif kind_idx == 2:
			# Falling Jagged Mountain Boulder
			var b_node := MeshInstance3D.new()
			var sm := SphereMesh.new()
			sm.radius = 0.92; sm.height = 1.65; sm.radial_segments = 7; sm.rings = 4
			b_node.mesh = sm
			b_node.material_override = _mat_boulder
			b_node.scale = Vector3(1.12, 0.92, 1.05)
			b_node.position = Vector3(hx, get_ground_y(hx) + 12.0, 0)
			b_node.visible = false
			add_child(b_node)
			boulders.append({
				"trigger_x": hx - 20.0, "x": hx, "y": get_ground_y(hx) + 12.0,
				"vx": -4.8, "vy": 0.0, "active": false, "hit": false, "node": b_node
			})
		else:
			var gy := get_ground_y(hx)
			var g_root := Node3D.new()
			g_root.position = Vector3(hx, gy, 0)
			add_child(g_root)
			var vent := MeshInstance3D.new()
			var cm := CylinderMesh.new()
			cm.top_radius = 0.55; cm.bottom_radius = 1.35; cm.height = 0.80; cm.radial_segments = 8
			vent.mesh = cm; vent.material_override = _mat_boulder; vent.position.y = 0.36
			g_root.add_child(vent)
			var plume := MeshInstance3D.new()
			var pm := CylinderMesh.new()
			pm.top_radius = 0.28; pm.bottom_radius = 0.65; pm.height = 5.4; pm.radial_segments = 10
			plume.mesh = pm; plume.material_override = _mat_lava; plume.position.y = 2.8; plume.visible = false
			g_root.add_child(plume)
			lava_geysers.append({
				"x": hx, "y": gy, "phase": fmod(hx * 0.17, 4.0), "erupting": false,
				"hit_cd": 0.0, "plume": plume, "root": g_root
			})

func _spawn_entities_in_range(x0: float, x1: float) -> void:
	while _next_coin_x < x1:
		var cx := _next_coin_x
		_next_coin_x += 22.0 + fmod(cx * 3.7, 10.0)
		if has_finish and cx > stage_length - 12.0:
			continue
		for k in range(5):
			var px := cx + k * 2.2
			var py := get_surface_y(px) + 1.05 + sin(float(k) / 4.0 * PI) * 0.65
			var cm := MeshInstance3D.new()
			var cyl := CylinderMesh.new()
			cyl.top_radius = 0.44; cyl.bottom_radius = 0.44; cyl.height = 0.14; cyl.radial_segments = 18
			cm.mesh = cyl; cm.material_override = _mat_coin
			cm.position = Vector3(px, py, 0); cm.rotation_degrees = Vector3(90, 0, 0)
			add_child(cm)
			coins.append({"x": px, "y": py, "val": 25 if k == 2 else 5, "collected": false, "node": cm})

	while _next_fuel_x < x1:
		var fx := _next_fuel_x
		_next_fuel_x += 92.0
		if has_finish and fx > stage_length - 20.0:
			continue
		var fy := get_surface_y(fx) + 0.95
		var f_root := Node3D.new()
		f_root.position = Vector3(fx, fy, 0)
		var fm := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(0.72, 0.88, 0.44)
		fm.mesh = bm; fm.material_override = _mat_fuel; f_root.add_child(fm)
		# Realistic jerrycan handle + yellow nozzle cap!
		var hdl := MeshInstance3D.new(); var hm := BoxMesh.new(); hm.size = Vector3(0.46, 0.14, 0.14)
		hdl.mesh = hm; hdl.material_override = _mat_rail; hdl.position = Vector3(-0.08, 0.50, 0); f_root.add_child(hdl)
		var cap := MeshInstance3D.new(); var cm := CylinderMesh.new(); cm.top_radius = 0.08; cm.bottom_radius = 0.09; cm.height = 0.22
		cap.mesh = cm; cap.material_override = _mat_coin; cap.position = Vector3(0.24, 0.52, 0); cap.rotation_degrees.z = -24; f_root.add_child(cap)
		add_child(f_root)
		fuels.append({"x": fx, "y": fy, "collected": false, "node": f_root})

	while _next_gem_x < x1:
		var gx := _next_gem_x
		_next_gem_x += 180.0
		if has_finish and gx > stage_length - 18.0:
			continue
		var gy := get_surface_y(gx) + 1.8
		var gm := MeshInstance3D.new()
		var sm := SphereMesh.new()
		sm.radius = 0.46; sm.height = 1.08; sm.radial_segments = 6; sm.rings = 2
		gm.mesh = sm; gm.material_override = _mat_gem; gm.position = Vector3(gx, gy, 0)
		add_child(gm)
		gems.append({"x": gx, "y": gy, "collected": false, "node": gm})

	while _next_ramp_x < x1:
		var rx := _next_ramp_x
		_next_ramp_x += 62.0 + fmod(rx * 2.1, 20.0)
		if has_finish and rx > stage_length - 32.0:
			continue
		var ry := get_ground_y(rx)
		var rlen := 5.2
		var rh := 1.65
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var hw := 1.45
		var p0 := Vector3(0, 0, hw); var p1 := Vector3(rlen, 0, hw); var p2 := Vector3(rlen, rh, hw)
		var q0 := Vector3(0, 0, -hw); var q1 := Vector3(rlen, 0, -hw); var q2 := Vector3(rlen, rh, -hw)
		st.add_vertex(p0); st.add_vertex(p2); st.add_vertex(q2)
		st.add_vertex(p0); st.add_vertex(q2); st.add_vertex(q0)
		st.add_vertex(p0); st.add_vertex(p1); st.add_vertex(p2)
		st.add_vertex(q0); st.add_vertex(q2); st.add_vertex(q1)
		st.add_vertex(p1); st.add_vertex(q1); st.add_vertex(q2)
		st.add_vertex(p1); st.add_vertex(q2); st.add_vertex(p2)
		st.generate_normals()
		var rmi := MeshInstance3D.new()
		rmi.mesh = st.commit(); rmi.material_override = _mat_ramp; rmi.position = Vector3(rx, ry, 0)
		add_child(rmi)
		ramps.append({"x": rx, "y0": ry, "len": rlen, "height": rh, "triggered": false, "node": rmi})

	while _next_crate_x < x1:
		var bx := _next_crate_x
		_next_crate_x += 44.0 + fmod(bx * 5.1, 16.0)
		if has_finish and bx > stage_length - 22.0:
			continue
		var by := get_surface_y(bx) + 0.55
		var b_node := MeshInstance3D.new()
		var box := BoxMesh.new(); box.size = Vector3(1.05, 1.05, 1.05)
		b_node.mesh = box; b_node.material_override = _mat_crate; b_node.position = Vector3(bx, by, 0)
		add_child(b_node)
		crates.append({"x": bx, "y": by, "smashed": false, "node": b_node})

	if game_mode == "time_attack":
		while _next_checkpoint_x < x1:
			var chx := _next_checkpoint_x
			_next_checkpoint_x += 140.0
			var chy := get_surface_y(chx)
			var gate := Node3D.new(); gate.position = Vector3(chx, chy, 0); add_child(gate)
			var mat_g := _std_mat(Color(0.14, 0.86, 0.98), 0.3, 0.2, Color(0.16, 0.88, 1.0), 1.8)
			for side in [-1.0, 1.0]:
				var post := MeshInstance3D.new(); var pm := BoxMesh.new(); pm.size = Vector3(0.35, 5.2, 0.35)
				post.mesh = pm; post.material_override = mat_g; post.position = Vector3(0, 2.6, side * (ROAD_HALF_WIDTH - 0.1))
				gate.add_child(post)
			var bar := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(0.45, 0.65, ROAD_HALF_WIDTH * 2.1)
			bar.mesh = bm; bar.material_override = mat_g; bar.position = Vector3(0, 5.2, 0)
			gate.add_child(bar)
			checkpoints.append({"x": chx, "passed": false, "node": gate})

# Rich Multi-Tier Sculpted Organic Pine Tree helper (uses jagged sculpted .obj canopy!)
func _add_pine_tree(parent: Node3D, pos: Vector3, scale_f := 1.0) -> void:
	var tree := Node3D.new()
	tree.position = pos
	tree.scale = Vector3.ONE * scale_f
	parent.add_child(tree)
	_sway_trees.append({"node": tree, "ph": pos.x * 0.4 + pos.z * 0.3, "amp": 0.022})

	var trunk := MeshInstance3D.new()
	var tm := CylinderMesh.new(); tm.top_radius = 0.14; tm.bottom_radius = 0.30; tm.height = 2.4; tm.radial_segments = 8
	trunk.mesh = tm; trunk.material_override = _mat_bark; trunk.position.y = 1.2
	tree.add_child(trunk)

	var tiers := [
		[1.95, 1.55, 1.85, _mat_foliage_a],
		[1.58, 2.75, 1.75, _mat_foliage_b],
		[1.18, 3.85, 1.65, _mat_foliage_a],
		[0.74, 4.85, 1.45, _mat_foliage_b],
	]
	for t in tiers:
		var cone := MeshInstance3D.new()
		if _mesh_pine_tier != null:
			cone.mesh = _mesh_pine_tier
			cone.scale = Vector3(float(t[0]), float(t[2]) / 1.2, float(t[0]))
		else:
			var cm := CylinderMesh.new()
			cm.top_radius = 0.06; cm.bottom_radius = float(t[0]); cm.height = float(t[2]); cm.radial_segments = 7
			cone.mesh = cm
		cone.material_override = t[3]
		cone.position.y = float(t[1])
		cone.rotation.y = float(t[1]) * 0.95
		tree.add_child(cone)

# Realistic Curved Desert Date Palm with 7 Gracefully Arched Sculpted Fronds!
func _add_palm_tree(parent: Node3D, pos: Vector3, scale_f := 1.0) -> void:
	var palm := Node3D.new()
	palm.position = pos
	palm.scale = Vector3.ONE * scale_f
	parent.add_child(palm)
	_sway_trees.append({"node": palm, "ph": pos.x * 0.35, "amp": 0.032})

	var lean := 0.25 if int(absf(pos.x)) % 2 == 0 else -0.25
	var cur := Vector3.ZERO
	for s in range(4):
		var seg := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.20 - s * 0.025; cm.bottom_radius = 0.24 - s * 0.025; cm.height = 1.9; cm.radial_segments = 8
		seg.mesh = cm; seg.material_override = _mat_bark
		seg.position = cur + Vector3(lean * float(s) * 0.35, 0.9, 0)
		seg.rotation.z = -lean * 0.14 * float(s + 1)
		palm.add_child(seg)
		cur.y += 1.75
		cur.x += lean * 0.22

	# 7 Gracefully Arched Sculpted Palm Fronds
	for f in range(7):
		var ang := float(f) * TAU / 7.0
		var frond_root := Node3D.new()
		frond_root.position = cur + Vector3(0, 0.22, 0)
		frond_root.rotation.y = ang
		frond_root.rotation.z = 0.12 if f % 2 == 0 else -0.06
		palm.add_child(frond_root)
		var fm := MeshInstance3D.new()
		if _mesh_palm_frond != null:
			fm.mesh = _mesh_palm_frond
		else:
			var bm := BoxMesh.new(); bm.size = Vector3(2.8, 0.09, 0.52)
			fm.mesh = bm; fm.position = Vector3(1.3, 0.1, 0)
		fm.material_override = _mat_foliage_b if f % 2 == 0 else _mat_foliage_a
		frond_root.add_child(fm)

func _add_alpine_chalet(parent: Node3D, pos: Vector3, mat_wall: Material, mat_roof: Material, mat_win: Material) -> void:
	var h := Node3D.new()
	h.position = pos
	parent.add_child(h)
	var base := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(5.6, 3.4, 4.4)
	base.mesh = bm; base.material_override = mat_wall; base.position.y = 1.7; h.add_child(base)
	var roof := MeshInstance3D.new(); var rm := CylinderMesh.new()
	rm.top_radius = 0.08; rm.bottom_radius = 4.2; rm.height = 2.6; rm.radial_segments = 4
	roof.mesh = rm; roof.material_override = mat_roof; roof.position.y = 4.65; roof.rotation_degrees.y = 45.0; h.add_child(roof)
	for wx: float in [-1.5, 0.0, 1.5]:
		var win := MeshInstance3D.new(); var wm := BoxMesh.new(); wm.size = Vector3(0.75, 0.95, 0.14)
		win.mesh = wm; win.material_override = mat_win; win.position = Vector3(wx, 1.9, 2.22); h.add_child(win)

func _spawn_landmarks_in_range(x0: float, x1: float) -> void:
	var b: Dictionary = GameData.BIOMES[biome_id]
	var lm: String = b["landmark"]
	var mat_gold := _std_mat(Color(0.96, 0.78, 0.22), 0.88, 0.18, Color(0.96, 0.74, 0.16), 0.35)
	var mat_turq := _std_mat(Color(0.08, 0.62, 0.74), 0.45, 0.26, Color(0.06, 0.52, 0.66), 0.25)
	var mat_stone := PbrMaterials.get_limestone_material()
	var mat_dark_arch := _std_mat(Color(0.14, 0.10, 0.08), 0.05, 0.92)
	var mat_warm_win := _std_mat(Color(1.0, 0.86, 0.46), 0.1, 0.15, Color(1.0, 0.76, 0.30), 2.0)
	var mat_roof_red := _std_mat(Color(0.62, 0.22, 0.14), 0.08, 0.78)
	var mat_roof_snow := _std_mat(Color(0.92, 0.96, 1.0), 0.08, 0.65)
	var mat_neon := _std_mat(b["accent"], 0.2, 0.15, b["accent"], 2.8)
	var mat_sky := PbrMaterials.get_skyscraper_material(biome_id, b["accent"]) if lm in ["dubai", "tokyo"] else null

	while _next_landmark_x < x1:
		var lx := _next_landmark_x
		_next_landmark_x += 12.0 + fmod(absf(lx) * 3.1, 10.0)
		var z_bg := -9.0 - fmod(absf(lx) * 2.3, 18.0)
		var ly := _mountain_height(lx, z_bg)
		var prop := Node3D.new()
		prop.position = Vector3(lx, ly - 0.3, z_bg)
		add_child(prop)

		if int(absf(lx)) % 2 == 0:
			var rz := -5.4 - fmod(absf(lx) * 1.7, 2.2)
			var rk := MeshInstance3D.new()
			var rsm := SphereMesh.new(); rsm.radius = 0.65; rsm.height = 0.95; rsm.radial_segments = 6; rsm.rings = 3
			rk.mesh = rsm; rk.material_override = _mat_boulder
			rk.position = Vector3(lx + 2.5, get_ground_y(lx + 2.5) - 0.15, rz)
			rk.scale = Vector3(1.3, 0.75, 1.1)
			rk.rotation.y = lx * 0.4
			add_child(rk)

		if lm == "baghdad":
			if (lx >= 2.0 and lx <= 20.0) or int(absf(lx)) % 3 == 0:
				# Monumental Baghdad Abbasid Mosque with recessed dark arch portal, lit arched windows, turquoise mosaic band, golden dome & minaret!
				var base := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(10.0, 5.6, 6.8)
				base.mesh = bm; base.material_override = mat_stone; base.position.y = 2.8; prop.add_child(base)
				var portal := MeshInstance3D.new(); var ptm := BoxMesh.new(); ptm.size = Vector3(2.2, 3.2, 0.25)
				portal.mesh = ptm; portal.material_override = mat_dark_arch; portal.position = Vector3(0.0, 1.6, 3.42); prop.add_child(portal)
				for wx: float in [-3.4, -2.0, 2.0, 3.4]:
					var aw := MeshInstance3D.new(); var awm := BoxMesh.new(); awm.size = Vector3(0.85, 1.5, 0.22)
					aw.mesh = awm; aw.material_override = mat_warm_win; aw.position = Vector3(wx, 2.8, 3.42); prop.add_child(aw)
				var arch_band := MeshInstance3D.new(); var abm := BoxMesh.new(); abm.size = Vector3(10.2, 0.70, 7.0)
				arch_band.mesh = abm; arch_band.material_override = mat_turq; arch_band.position.y = 5.4; prop.add_child(arch_band)
				var dome := MeshInstance3D.new()
				if _mesh_mosque_dome != null:
					dome.mesh = _mesh_mosque_dome
					dome.scale = Vector3(3.55, 3.25, 3.55)
					dome.position.y = 5.55
				else:
					var sm := SphereMesh.new(); sm.radius = 3.5; sm.height = 6.4; sm.radial_segments = 18
					dome.mesh = sm; dome.position.y = 6.4
				dome.material_override = mat_gold; prop.add_child(dome)
				var finial := MeshInstance3D.new(); var fm := CylinderMesh.new(); fm.top_radius = 0.06; fm.bottom_radius = 0.16; fm.height = 1.9
				finial.mesh = fm; finial.material_override = mat_gold; finial.position.y = 11.4; prop.add_child(finial)
				var minr := MeshInstance3D.new(); var cm := CylinderMesh.new(); cm.top_radius = 0.50; cm.bottom_radius = 0.90; cm.height = 15.0
				minr.mesh = cm; minr.material_override = mat_stone; minr.position = Vector3(6.0, 7.5, 0.4); prop.add_child(minr)
				var balc := MeshInstance3D.new(); var blm := CylinderMesh.new(); blm.top_radius = 1.02; blm.bottom_radius = 0.74; blm.height = 0.90
				balc.mesh = blm; balc.material_override = mat_turq; balc.position = Vector3(6.0, 11.6, 0.4); prop.add_child(balc)
				var tip := MeshInstance3D.new(); var tm := SphereMesh.new(); tm.radius = 0.70; tm.height = 1.6
				tip.mesh = tm; tip.material_override = mat_gold; tip.position = Vector3(6.0, 15.2, 0.4); prop.add_child(tip)
			elif int(absf(lx)) % 3 == 1:
				# Terraced Heritage Baghdad House with glowing Mashrabiya balcony & palm!
				var hb := MeshInstance3D.new(); var hbm := BoxMesh.new(); hbm.size = Vector3(6.2, 4.8, 5.0)
				hb.mesh = hbm; hb.material_override = mat_stone; hb.position.y = 2.4; prop.add_child(hb)
				var bal := MeshInstance3D.new(); var bbm := BoxMesh.new(); bbm.size = Vector3(3.4, 1.4, 1.0)
				bal.mesh = bbm; bal.material_override = _mat_wood; bal.position = Vector3(0.0, 3.2, 2.7); prop.add_child(bal)
				for wx: float in [-1.0, 0.0, 1.0]:
					var bw := MeshInstance3D.new(); var bwm := BoxMesh.new(); bwm.size = Vector3(0.55, 0.75, 0.14)
					bw.mesh = bwm; bw.material_override = mat_warm_win; bw.position = Vector3(wx, 3.2, 3.22); prop.add_child(bw)
				_add_palm_tree(prop, Vector3(4.5, 0, -1.0), 0.95)
			else:
				_add_palm_tree(prop, Vector3.ZERO, 0.95 + fmod(absf(lx) * 0.13, 0.45))
				_add_palm_tree(prop, Vector3(4.2, 0, -2.5), 0.82)
		elif lm == "dubai" or lm == "tokyo":
			var h := 16.0 + fmod(absf(lx) * 2.9, 26.0)
			var w := 4.4 + fmod(absf(lx) * 1.4, 4.2)
			var bldg := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(w, h, w)
			bldg.mesh = bm; bldg.material_override = mat_sky; bldg.position.y = h * 0.5; prop.add_child(bldg)
			var crown := MeshInstance3D.new(); var cm := BoxMesh.new(); cm.size = Vector3(w * 0.65, h * 0.25, w * 0.65)
			crown.mesh = cm; crown.material_override = mat_sky; crown.position.y = h + h * 0.12; prop.add_child(crown)
			var spire := MeshInstance3D.new(); var spm := CylinderMesh.new(); spm.top_radius = 0.05; spm.bottom_radius = 0.35; spm.height = 7.5
			spire.mesh = spm; spire.material_override = mat_neon; spire.position.y = h * 1.25 + 3.6; prop.add_child(spire)
			var strip := MeshInstance3D.new(); var sm := BoxMesh.new(); sm.size = Vector3(w + 0.16, 0.45, w + 0.16)
			strip.mesh = sm; strip.material_override = mat_neon; strip.position.y = h - 0.5; prop.add_child(strip)
			# Highway overhead gantry arch spanning the night expressway every ~45m!
			if lx > 18.0 and int(absf(lx)) % 4 == 0:
				var gy := get_ground_y(lx)
				var gantry := Node3D.new(); gantry.position = Vector3(lx, gy, 0); add_child(gantry)
				for side: float in [-1.0, 1.0]:
					var gp := MeshInstance3D.new(); var gpm := BoxMesh.new(); gpm.size = Vector3(0.32, 6.2, 0.32)
					gp.mesh = gpm; gp.material_override = _mat_rail; gp.position = Vector3(0, 3.1, side * (ROAD_HALF_WIDTH + 0.6)); gantry.add_child(gp)
				var gbar := MeshInstance3D.new(); var gbm := BoxMesh.new(); gbm.size = Vector3(0.45, 0.72, (ROAD_HALF_WIDTH + 0.8) * 2.0)
				gbar.mesh = gbm; gbar.material_override = _mat_rail; gbar.position = Vector3(0, 6.2, 0); gantry.add_child(gbar)
				var gsign := MeshInstance3D.new(); var gsm := BoxMesh.new(); gsm.size = Vector3(0.52, 0.42, 3.6)
				gsign.mesh = gsm; gsign.material_override = mat_neon; gsign.position = Vector3(0, 6.2, 0); gantry.add_child(gsign)
		elif lm == "cairo":
			if (lx >= 2.0 and lx <= 20.0) or int(absf(lx)) % 2 == 0:
				var pyr := MeshInstance3D.new(); var cm := CylinderMesh.new()
				var ph := 17.0 + fmod(absf(lx) * 2.1, 9.0)
				cm.top_radius = 0.08; cm.bottom_radius = ph * 0.88; cm.height = ph; cm.radial_segments = 4
				pyr.mesh = cm; pyr.material_override = mat_stone; pyr.position.y = ph * 0.46; pyr.rotation_degrees.y = 45.0
				prop.add_child(pyr)
				var pyr2 := MeshInstance3D.new(); var cm2 := CylinderMesh.new()
				cm2.top_radius = 0.06; cm2.bottom_radius = ph * 0.52; cm2.height = ph * 0.62; cm2.radial_segments = 4
				pyr2.mesh = cm2; pyr2.material_override = mat_stone; pyr2.position = Vector3(ph * 0.85, ph * 0.28, -5.0); pyr2.rotation_degrees.y = 45.0
				prop.add_child(pyr2)
			else:
				_add_palm_tree(prop, Vector3.ZERO, 1.05)
		elif lm == "desert" or lm == "mesas":
			_add_palm_tree(prop, Vector3.ZERO, 0.9)
		elif lm == "volcano":
			var sp_r := MeshInstance3D.new(); var cm := CylinderMesh.new()
			cm.top_radius = 1.4; cm.bottom_radius = 4.5; cm.height = 9.0; cm.radial_segments = 7
			sp_r.mesh = cm; sp_r.material_override = _mat_boulder; sp_r.position.y = 4.2; prop.add_child(sp_r)
			var glow := MeshInstance3D.new(); var gm := CylinderMesh.new()
			gm.top_radius = 1.2; gm.bottom_radius = 1.2; gm.height = 0.6
			glow.mesh = gm; glow.material_override = _mat_lava; glow.position.y = 8.7; prop.add_child(glow)
		else:
			# Alpine Mountain Chalets + Rich Multi-Tier Evergreen Pine Forests!
			var sc := 0.85 + fmod(absf(lx) * 0.17, 0.55)
			if (lx >= 6.0 and lx <= 22.0) or int(absf(lx)) % 4 == 0:
				_add_alpine_chalet(prop, Vector3(0.0, 0.0, -1.5), _mat_wood, mat_roof_snow if lm == "snow" else mat_roof_red, mat_warm_win)
				_add_pine_tree(prop, Vector3(-4.6, 0.0, 0.8), sc)
				_add_pine_tree(prop, Vector3(4.8, 0.1, -1.0), sc * 0.9)
			else:
				_add_pine_tree(prop, Vector3.ZERO, sc)
				_add_pine_tree(prop, Vector3(3.4, 0.1, -3.2), sc * 0.85)
				if int(absf(lx)) % 2 == 0:
					_add_pine_tree(prop, Vector3(-2.8, -0.2, 1.8), sc * 0.72)

func _spawn_finish_arch(fx: float) -> void:
	var fy := get_surface_y(fx)
	var arch := Node3D.new(); arch.position = Vector3(fx, fy, 0); add_child(arch)
	var mat_gold := _std_mat(Color(1.0, 0.82, 0.18), 0.85, 0.18, Color(1.0, 0.78, 0.14), 1.4)
	var mat_dark := PbrMaterials.get_carbon_material()
	for side in [-1.0, 1.0]:
		var p := MeshInstance3D.new(); var pm := BoxMesh.new(); pm.size = Vector3(0.65, 6.4, 0.65)
		p.mesh = pm; p.material_override = mat_gold; p.position = Vector3(0, 3.2, side * (ROAD_HALF_WIDTH + 0.1))
		arch.add_child(p)
	var banner := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(0.75, 1.2, ROAD_HALF_WIDTH * 2.25)
	banner.mesh = bm; banner.material_override = mat_dark; banner.position = Vector3(0, 6.4, 0)
	arch.add_child(banner)

func update_world(dt: float, t: float, car_x: float) -> void:
	for st in _sway_trees:
		var tn: Node3D = st["node"]
		if is_instance_valid(tn) and absf(tn.global_position.x - car_x) < 65.0:
			tn.rotation.z = sin(t * 1.9 + float(st["ph"])) * float(st["amp"])
	for c in coins:
		if not c["collected"]:
			(c["node"] as Node3D).rotation.y = t * 3.8 + float(c["x"]) * 0.2
	for g in gems:
		if not g["collected"]:
			var gn := g["node"] as Node3D
			gn.rotation.y = t * 2.8
			gn.position.y = float(g["y"]) + sin(t * 4.0 + float(g["x"])) * 0.22

	for br in bridges:
		if not br["collapsing"]:
			continue
		for pl in br["planks"]:
			if pl["triggered"]:
				pl["vy"] += 22.0 * dt
				pl["drop"] += float(pl["vy"]) * dt
				var pn := pl["node"] as Node3D
				pn.position.y = float(pl["base_y"]) - float(pl["drop"])
				pn.rotation.z += dt * 1.8

	for bd in boulders:
		var bn := bd["node"] as Node3D
		if not bd["active"] and car_x >= float(bd["trigger_x"]):
			bd["active"] = true
			bn.visible = true
		if bd["active"]:
			bd["vy"] -= 24.0 * dt
			bd["x"] += float(bd["vx"]) * dt
			bd["y"] += float(bd["vy"]) * dt
			var gy := get_ground_y(float(bd["x"])) + 0.85
			if float(bd["y"]) <= gy:
				bd["y"] = gy
				bd["vy"] = absf(float(bd["vy"])) * 0.48
			bn.position = Vector3(float(bd["x"]), float(bd["y"]), 0)
			bn.rotation.z += dt * 6.5

	for lg in lava_geysers:
		lg["phase"] = fmod(float(lg["phase"]) + dt, 4.3)
		lg["hit_cd"] = maxf(0.0, float(lg["hit_cd"]) - dt)
		var ph := float(lg["phase"])
		var plume := lg["plume"] as Node3D
		if ph >= 3.0:
			lg["erupting"] = true
			plume.visible = true
			var pulse := 0.85 + sin(t * 24.0) * 0.15
			plume.scale = Vector3(pulse, 1.0, pulse)
		elif ph >= 2.2:
			lg["erupting"] = false
			plume.visible = true
			plume.scale = Vector3(0.45, 0.22, 0.45)
		else:
			lg["erupting"] = false
			plume.visible = false
