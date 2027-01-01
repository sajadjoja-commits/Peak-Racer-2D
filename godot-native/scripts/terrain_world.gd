class_name TerrainWorld
extends Node3D

# Procedural 3D Terrain Ribbon, 10 Iconic 3D Worlds, Extreme Hazards, Collectibles & Landmarks.

const ROAD_HALF_WIDTH := 3.6
const STEP_X := 1.5

var biome_id := "highlands"
var game_mode := "stages"
var stage_length := 600.0
var has_finish := true
var roughness := 0.85

var generated_up_to := -20.0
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
var _next_landmark_x := 16.0
var _finish_spawned := false

# Cached shared materials per biome
var _mat_road: StandardMaterial3D
var _mat_cliff: StandardMaterial3D
var _mat_curb: StandardMaterial3D
var _mat_coin: StandardMaterial3D
var _mat_fuel: StandardMaterial3D
var _mat_gem: StandardMaterial3D
var _mat_ramp: StandardMaterial3D
var _mat_crate: StandardMaterial3D
var _mat_water: StandardMaterial3D
var _mat_wood: StandardMaterial3D
var _mat_boulder: StandardMaterial3D
var _mat_lava: StandardMaterial3D

func setup(b_id: String, mode: String) -> void:
	clear_world()
	biome_id = b_id
	game_mode = mode
	var b: Dictionary = GameData.BIOMES[b_id]
	stage_length = float(b["stage_length"])
	has_finish = (mode == "stages" or mode == "hazards")
	roughness = float(b["roughness"])

	_mat_road = _std_mat(b["road_color"], 0.12, 0.72)
	_mat_cliff = _std_mat(b["dirt_color"], 0.05, 0.92)
	_mat_curb = _std_mat(b["accent"], 0.25, 0.45, b["accent"], 0.35 if b_id in ["tokyo", "dubai", "volcano"] else 0.0)
	_mat_coin = _std_mat(Color(1.0, 0.80, 0.12), 0.85, 0.18, Color(1.0, 0.72, 0.05), 0.45)
	_mat_fuel = _std_mat(Color(0.94, 0.16, 0.18), 0.35, 0.32, Color(0.98, 0.20, 0.15), 0.55)
	_mat_gem = _std_mat(Color(0.22, 0.90, 1.0), 0.7, 0.12, Color(0.18, 0.86, 1.0), 1.4)
	_mat_ramp = _std_mat(Color(0.10, 0.72, 0.96), 0.55, 0.24, Color(0.14, 0.82, 1.0), 0.75)
	_mat_crate = _std_mat(Color(0.68, 0.44, 0.20), 0.1, 0.82)
	_mat_water = _std_mat(Color(0.08, 0.62, 0.92, 0.78), 0.35, 0.12, Color(0.06, 0.48, 0.78), 0.35)
	_mat_water.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_mat_wood = _std_mat(Color(0.46, 0.28, 0.14), 0.05, 0.88)
	_mat_boulder = _std_mat(Color(0.32, 0.30, 0.32), 0.1, 0.92)
	_mat_lava = _std_mat(Color(1.0, 0.34, 0.06), 0.1, 0.2, Color(1.0, 0.42, 0.05), 2.8)

	generated_up_to = -24.0
	_next_coin_x = 18.0
	_next_fuel_x = 110.0
	_next_gem_x = 185.0
	_next_ramp_x = 48.0
	_next_crate_x = 34.0
	_next_checkpoint_x = 135.0
	_next_hazard_x = 64.0
	_next_landmark_x = 14.0
	_finish_spawned = false

	ensure_generated(120.0)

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

	# Smooth finish runway flattening so victory crossings feel heroic!
	if has_finish and x > stage_length - 26.0:
		var flat_t := clampf((x - (stage_length - 26.0)) / 22.0, 0.0, 1.0)
		h = lerpf(h, 0.5, flat_t)

	# Carve bridge ravines cleanly beneath bridge spans
	for br in bridges:
		if x >= br["start_x"] and x <= br["end_x"]:
			var u: float = (x - br["start_x"]) / maxf(1.0, br["end_x"] - br["start_x"])
			var dip := sin(u * PI) * 5.2
			h -= dip

	# Carve gentle basin for flowing rivers
	for rv in rivers:
		if x >= rv["start_x"] and x <= rv["end_x"]:
			var u: float = (x - rv["start_x"]) / maxf(1.0, rv["end_x"] - rv["start_x"])
			h -= sin(u * PI) * 1.45

	return h

func get_surface_y(x: float) -> float:
	var gy := get_ground_y(x)
	# Check intact planks of bridges
	for br in bridges:
		if x >= br["start_x"] and x <= br["end_x"]:
			var u: float = (x - br["start_x"]) / maxf(1.0, br["end_x"] - br["start_x"])
			var deck_y: float = lerpf(br["y0"], br["y1"], u) - sin(u * PI) * 0.25
			var planks: Array = br["planks"]
			var idx := clampi(int(u * planks.size()), 0, planks.size() - 1)
			var drop := float(planks[idx]["drop"])
			if drop < 2.2:
				return maxf(gy, deck_y - drop)
	# Check boost ramp incline
	for rm in ramps:
		if x >= rm["x"] and x <= rm["x"] + rm["len"]:
			var u: float = (x - rm["x"]) / rm["len"]
			var ramp_y: float = rm["y0"] + u * rm["height"]
			return maxf(gy, ramp_y)
	return gy

func get_surface_normal(x: float) -> Vector2:
	var eps := 0.35
	var dy := get_surface_y(x + eps) - get_surface_y(x - eps)
	var n := Vector2(-dy, eps * 2.0).normalized()
	return n

func ensure_generated(target_x: float) -> void:
	while generated_up_to < target_x:
		var chunk_start := generated_up_to
		var chunk_end := chunk_start + 48.0
		_spawn_hazards_in_range(chunk_start, chunk_end)
		_build_terrain_chunk(chunk_start, chunk_end)
		_spawn_entities_in_range(chunk_start, chunk_end)
		_spawn_landmarks_in_range(chunk_start, chunk_end)
		generated_up_to = chunk_end

	if has_finish and not _finish_spawned and generated_up_to >= stage_length - 10.0:
		_finish_spawned = true
		_spawn_finish_arch(stage_length)

func _build_terrain_chunk(x0: float, x1: float) -> void:
	var chunk := Node3D.new()
	add_child(chunk)
	_chunk_nodes.append(chunk)

	var st_road := SurfaceTool.new()
	st_road.begin(Mesh.PRIMITIVE_TRIANGLES)
	var st_cliff := SurfaceTool.new()
	st_cliff.begin(Mesh.PRIMITIVE_TRIANGLES)
	var st_curb := SurfaceTool.new()
	st_curb.begin(Mesh.PRIMITIVE_TRIANGLES)

	var steps := int(ceil((x1 - x0) / STEP_X))
	var hw := ROAD_HALF_WIDTH
	var curb_w := 0.42
	var cliff_depth := -22.0

	for i in range(steps):
		var xa := x0 + i * STEP_X
		var xb := minf(x1, xa + STEP_X)
		var ya := get_ground_y(xa)
		var yb := get_ground_y(xb)

		# Top 3D road deck quad (CCW facing UP +Y)
		var a_f := Vector3(xa, ya, hw)
		var b_f := Vector3(xb, yb, hw)
		var b_b := Vector3(xb, yb, -hw)
		var a_b := Vector3(xa, ya, -hw)
		st_road.add_vertex(a_f); st_road.add_vertex(b_b); st_road.add_vertex(b_f)
		st_road.add_vertex(a_f); st_road.add_vertex(a_b); st_road.add_vertex(b_b)

		# Front & back glowing/accent road edge curbs + dashed center highway stripe
		for side: float in [1.0, -1.0]:
			var z0: float = side * (hw - curb_w)
			var z1: float = side * hw
			if side < 0.0:
				var tmp: float = z0; z0 = z1; z1 = tmp
			var c1 := Vector3(xa, ya + 0.06, z1)
			var c2 := Vector3(xb, yb + 0.06, z1)
			var c3 := Vector3(xb, yb + 0.06, z0)
			var c4 := Vector3(xa, ya + 0.06, z0)
			st_curb.add_vertex(c1); st_curb.add_vertex(c3); st_curb.add_vertex(c2)
			st_curb.add_vertex(c1); st_curb.add_vertex(c4); st_curb.add_vertex(c3)

		if i % 2 == 0:
			var d1 := Vector3(xa, ya + 0.07, 0.14)
			var d2 := Vector3(xb, yb + 0.07, 0.14)
			var d3 := Vector3(xb, yb + 0.07, -0.14)
			var d4 := Vector3(xa, ya + 0.07, -0.14)
			st_curb.add_vertex(d1); st_curb.add_vertex(d3); st_curb.add_vertex(d2)
			st_curb.add_vertex(d1); st_curb.add_vertex(d4); st_curb.add_vertex(d3)

		# Foreground vertical sculpted cross-section cliff wall (z = +hw, facing +Z)
		var cf1 := Vector3(xa, ya, hw)
		var cf2 := Vector3(xb, yb, hw)
		var cf3 := Vector3(xb, cliff_depth, hw)
		var cf4 := Vector3(xa, cliff_depth, hw)
		st_cliff.add_vertex(cf1); st_cliff.add_vertex(cf3); st_cliff.add_vertex(cf4)
		st_cliff.add_vertex(cf1); st_cliff.add_vertex(cf2); st_cliff.add_vertex(cf3)

		# Background descending shoulder wall (z = -hw to -hw - 10)
		var bg1 := Vector3(xa, ya, -hw)
		var bg2 := Vector3(xb, yb, -hw)
		var bg3 := Vector3(xb, yb - 6.0, -hw - 10.0)
		var bg4 := Vector3(xa, ya - 6.0, -hw - 10.0)
		st_cliff.add_vertex(bg1); st_cliff.add_vertex(bg3); st_cliff.add_vertex(bg2)
		st_cliff.add_vertex(bg1); st_cliff.add_vertex(bg4); st_cliff.add_vertex(bg3)

	for pair in [[st_road, _mat_road], [st_cliff, _mat_cliff], [st_curb, _mat_curb]]:
		var st: SurfaceTool = pair[0]
		st.generate_normals()
		var mi := MeshInstance3D.new()
		mi.mesh = st.commit()
		mi.material_override = pair[1]
		chunk.add_child(mi)

func _spawn_hazards_in_range(x0: float, x1: float) -> void:
	var is_haz := (game_mode == "hazards")
	var spacing := 52.0 if is_haz else 95.0
	while _next_hazard_x < x1:
		var hx := _next_hazard_x
		_next_hazard_x += spacing + fmod(hx * 7.3, 18.0)
		if hx < 50.0 or (has_finish and hx > stage_length - 48.0):
			continue
		var kind_idx := int(hx / 45.0) % 4
		if kind_idx == 0:
			# Collapsing Bridge over carved ravine!
			var span := 18.0
			var y0 := get_ground_y(hx)
			var y1 := get_ground_y(hx + span)
			var collapsing := is_haz or (int(hx) % 2 == 0)
			var plank_count := 8
			var planks: Array = []
			var br_node := Node3D.new()
			add_child(br_node)
			for p in range(plank_count):
				var u := (float(p) + 0.5) / float(plank_count)
				var px := lerpf(hx, hx + span, u)
				var py := lerpf(y0, y1, u) - sin(u * PI) * 0.25
				var pm := MeshInstance3D.new()
				var bm := BoxMesh.new()
				bm.size = Vector3(span / plank_count - 0.12, 0.34, ROAD_HALF_WIDTH * 1.9)
				pm.mesh = bm
				pm.material_override = _mat_wood
				pm.position = Vector3(px, py - 0.17, 0)
				br_node.add_child(pm)
				planks.append({"node": pm, "base_y": py - 0.17, "drop": 0.0, "vy": 0.0, "triggered": false})
			bridges.append({
				"start_x": hx, "end_x": hx + span, "y0": y0, "y1": y1,
				"collapsing": collapsing, "planks": planks, "node": br_node
			})
		elif kind_idx == 1:
			# Flowing Animated 3D River Crossing!
			var r_span := 15.0
			var water_y := minf(get_ground_y(hx), get_ground_y(hx + r_span)) - 0.25
			var wm := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = Vector3(r_span, 1.3, ROAD_HALF_WIDTH * 2.15)
			wm.mesh = bm
			wm.material_override = _mat_water
			wm.position = Vector3(hx + r_span * 0.5, water_y - 0.6, 0)
			add_child(wm)
			rivers.append({"start_x": hx, "end_x": hx + r_span, "water_y": water_y, "node": wm})
		elif kind_idx == 2:
			# Falling Mountain Boulder / Landslide!
			var b_node := MeshInstance3D.new()
			var sm := SphereMesh.new()
			sm.radius = 0.88
			sm.height = 1.65
			sm.radial_segments = 8
			sm.rings = 5
			b_node.mesh = sm
			b_node.material_override = _mat_boulder
			b_node.position = Vector3(hx, get_ground_y(hx) + 12.0, 0)
			b_node.visible = false
			add_child(b_node)
			boulders.append({
				"trigger_x": hx - 20.0, "x": hx, "y": get_ground_y(hx) + 12.0,
				"vx": -4.8, "vy": 0.0, "active": false, "hit": false, "node": b_node
			})
		else:
			# Erupting Volcano Lava Geyser (always in volcano & hazards!)
			if is_haz or biome_id == "volcano":
				var gy := get_ground_y(hx)
				var g_root := Node3D.new()
				g_root.position = Vector3(hx, gy, 0)
				add_child(g_root)
				var vent := MeshInstance3D.new()
				var cm := CylinderMesh.new()
				cm.top_radius = 0.55; cm.bottom_radius = 1.25; cm.height = 0.75
				vent.mesh = cm
				vent.material_override = _mat_boulder
				vent.position.y = 0.35
				g_root.add_child(vent)
				var plume := MeshInstance3D.new()
				var pm := CylinderMesh.new()
				pm.top_radius = 0.35; pm.bottom_radius = 0.62; pm.height = 5.4
				plume.mesh = pm
				plume.material_override = _mat_lava
				plume.position.y = 2.8
				plume.visible = false
				g_root.add_child(plume)
				lava_geysers.append({
					"x": hx, "y": gy, "phase": fmod(hx * 0.17, 4.0), "erupting": false,
					"hit_cd": 0.0, "plume": plume, "root": g_root
				})

func _spawn_entities_in_range(x0: float, x1: float) -> void:
	# Coins arcs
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
			cyl.top_radius = 0.42; cyl.bottom_radius = 0.42; cyl.height = 0.12; cyl.radial_segments = 14
			cm.mesh = cyl
			cm.material_override = _mat_coin
			cm.position = Vector3(px, py, 0)
			cm.rotation_degrees = Vector3(90, 0, 0)
			add_child(cm)
			coins.append({"x": px, "y": py, "val": 25 if k == 2 else 5, "collected": false, "node": cm})

	# Fuel cans
	while _next_fuel_x < x1:
		var fx := _next_fuel_x
		_next_fuel_x += 92.0
		if has_finish and fx > stage_length - 20.0:
			continue
		var fy := get_surface_y(fx) + 0.95
		var fm := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(0.72, 0.92, 0.46)
		fm.mesh = bm
		fm.material_override = _mat_fuel
		fm.position = Vector3(fx, fy, 0)
		add_child(fm)
		fuels.append({"x": fx, "y": fy, "collected": false, "node": fm})

	# Rare Gems
	while _next_gem_x < x1:
		var gx := _next_gem_x
		_next_gem_x += 180.0
		if has_finish and gx > stage_length - 18.0:
			continue
		var gy := get_surface_y(gx) + 1.8
		var gm := MeshInstance3D.new()
		var sm := SphereMesh.new()
		sm.radius = 0.45; sm.height = 1.05; sm.radial_segments = 6; sm.rings = 2
		gm.mesh = sm
		gm.material_override = _mat_gem
		gm.position = Vector3(gx, gy, 0)
		add_child(gm)
		gems.append({"x": gx, "y": gy, "collected": false, "node": gm})

	# Boost Ramps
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
		# Sloped top + sides + back
		st.add_vertex(p0); st.add_vertex(p2); st.add_vertex(q2)
		st.add_vertex(p0); st.add_vertex(q2); st.add_vertex(q0)
		st.add_vertex(p0); st.add_vertex(p1); st.add_vertex(p2)
		st.add_vertex(q0); st.add_vertex(q2); st.add_vertex(q1)
		st.add_vertex(p1); st.add_vertex(q1); st.add_vertex(q2)
		st.add_vertex(p1); st.add_vertex(q2); st.add_vertex(p2)
		st.generate_normals()
		var rmi := MeshInstance3D.new()
		rmi.mesh = st.commit()
		rmi.material_override = _mat_ramp
		rmi.position = Vector3(rx, ry, 0)
		add_child(rmi)
		ramps.append({"x": rx, "y0": ry, "len": rlen, "height": rh, "triggered": false, "node": rmi})

	# Breakable Crates
	while _next_crate_x < x1:
		var bx := _next_crate_x
		_next_crate_x += 44.0 + fmod(bx * 5.1, 16.0)
		if has_finish and bx > stage_length - 22.0:
			continue
		var by := get_surface_y(bx) + 0.55
		var b_node := MeshInstance3D.new()
		var box := BoxMesh.new()
		box.size = Vector3(1.05, 1.05, 1.05)
		b_node.mesh = box
		b_node.material_override = _mat_crate
		b_node.position = Vector3(bx, by, 0)
		add_child(b_node)
		crates.append({"x": bx, "y": by, "smashed": false, "node": b_node})

	# Time Attack Checkpoints
	if game_mode == "time_attack":
		while _next_checkpoint_x < x1:
			var chx := _next_checkpoint_x
			_next_checkpoint_x += 140.0
			var chy := get_surface_y(chx)
			var gate := Node3D.new()
			gate.position = Vector3(chx, chy, 0)
			add_child(gate)
			var mat_g := _std_mat(Color(0.14, 0.86, 0.98), 0.3, 0.2, Color(0.16, 0.88, 1.0), 1.6)
			for side in [-1.0, 1.0]:
				var post := MeshInstance3D.new()
				var pm := BoxMesh.new(); pm.size = Vector3(0.35, 5.2, 0.35)
				post.mesh = pm; post.material_override = mat_g
				post.position = Vector3(0, 2.6, side * (ROAD_HALF_WIDTH - 0.3))
				gate.add_child(post)
			var bar := MeshInstance3D.new()
			var bm := BoxMesh.new(); bm.size = Vector3(0.45, 0.65, ROAD_HALF_WIDTH * 2.0)
			bar.mesh = bm; bar.material_override = mat_g
			bar.position = Vector3(0, 5.2, 0)
			gate.add_child(bar)
			checkpoints.append({"x": chx, "passed": false, "node": gate})

func _spawn_landmarks_in_range(x0: float, x1: float) -> void:
	var b: Dictionary = GameData.BIOMES[biome_id]
	var lm: String = b["landmark"]
	var mat_mountain := _std_mat(b["dirt_color"].lerp(b["fog_color"], 0.32), 0.05, 0.95)
	var mat_gold := _std_mat(Color(0.95, 0.76, 0.22), 0.82, 0.22, Color(0.96, 0.72, 0.14), 0.35)
	var mat_stone := _std_mat(Color(0.76, 0.64, 0.44), 0.1, 0.85)
	var mat_tower := _std_mat(Color(0.14, 0.18, 0.28), 0.65, 0.28)
	var mat_neon := _std_mat(b["accent"], 0.2, 0.2, b["accent"], 2.4)
	var mat_green := _std_mat(Color(0.12, 0.46, 0.22), 0.05, 0.85)
	var mat_trunk := _std_mat(Color(0.38, 0.24, 0.14), 0.05, 0.92)
	var mat_snow := _std_mat(Color(0.92, 0.96, 1.0), 0.1, 0.65)

	while _next_landmark_x < x1:
		var lx := _next_landmark_x
		_next_landmark_x += 18.0 + fmod(lx * 3.1, 14.0)
		var ly := get_ground_y(lx)
		var z_bg := -11.0 - fmod(lx * 1.9, 18.0)
		var prop := Node3D.new()
		prop.position = Vector3(lx, ly - 1.5, z_bg)
		add_child(prop)

		if lm == "baghdad":
			# Iconic golden Abbasid dome + minaret + palm tree
			if int(lx) % 2 == 0:
				var base := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(8.0, 5.5, 6.0)
				base.mesh = bm; base.material_override = mat_stone; base.position.y = 2.7; prop.add_child(base)
				var dome := MeshInstance3D.new(); var sm := SphereMesh.new(); sm.radius = 3.2; sm.height = 5.5
				dome.mesh = sm; dome.material_override = mat_gold; dome.position.y = 5.8; prop.add_child(dome)
				var minr := MeshInstance3D.new(); var cm := CylinderMesh.new(); cm.top_radius = 0.45; cm.bottom_radius = 0.85; cm.height = 13.5
				minr.mesh = cm; minr.material_override = mat_stone; minr.position = Vector3(5.2, 6.7, 0); prop.add_child(minr)
				var tip := MeshInstance3D.new(); var tm := SphereMesh.new(); tm.radius = 0.7; tm.height = 1.4
				tip.mesh = tm; tip.material_override = mat_gold; tip.position = Vector3(5.2, 13.8, 0); prop.add_child(tip)
			else:
				var trunk := MeshInstance3D.new(); var cm := CylinderMesh.new(); cm.top_radius = 0.22; cm.bottom_radius = 0.42; cm.height = 7.5
				trunk.mesh = cm; trunk.material_override = mat_trunk; trunk.position.y = 3.7; prop.add_child(trunk)
				var crown := MeshInstance3D.new(); var sm := SphereMesh.new(); sm.radius = 2.2; sm.height = 1.8
				crown.mesh = sm; crown.material_override = mat_green; crown.position.y = 7.6; prop.add_child(crown)
		elif lm == "dubai" or lm == "tokyo":
			var h := 14.0 + fmod(lx * 2.7, 22.0)
			var w := 4.0 + fmod(lx * 1.3, 4.0)
			var bldg := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(w, h, w)
			bldg.mesh = bm; bldg.material_override = mat_tower; bldg.position.y = h * 0.5; prop.add_child(bldg)
			var strip := MeshInstance3D.new(); var sm := BoxMesh.new(); sm.size = Vector3(w + 0.12, 0.5, w + 0.12)
			strip.mesh = sm; strip.material_override = mat_neon; strip.position.y = h - 0.6; prop.add_child(strip)
		elif lm == "cairo":
			# Monumental Golden Giza Pyramid!
			var pyr := MeshInstance3D.new(); var cm := CylinderMesh.new()
			cm.top_radius = 0.05; cm.bottom_radius = 12.0; cm.height = 16.0; cm.radial_segments = 4
			pyr.mesh = cm; pyr.material_override = mat_stone; pyr.position.y = 8.0; pyr.rotation_degrees.y = 45.0
			prop.add_child(pyr)
		elif lm == "volcano":
			var volc := MeshInstance3D.new(); var cm := CylinderMesh.new()
			cm.top_radius = 2.8; cm.bottom_radius = 13.0; cm.height = 18.0; cm.radial_segments = 10
			volc.mesh = cm; volc.material_override = mat_mountain; volc.position.y = 9.0; prop.add_child(volc)
			var glow := MeshInstance3D.new(); var gm := CylinderMesh.new()
			gm.top_radius = 2.4; gm.bottom_radius = 2.4; gm.height = 0.8
			glow.mesh = gm; glow.material_override = _mat_lava; glow.position.y = 18.0; prop.add_child(glow)
		else:
			# Layered 3D Mountain Peaks + Evergreen Pine Trees
			var peak := MeshInstance3D.new(); var cm := CylinderMesh.new()
			var ph := 12.0 + fmod(lx * 3.3, 14.0)
			cm.top_radius = 0.2; cm.bottom_radius = 10.5; cm.height = ph; cm.radial_segments = 6
			peak.mesh = cm; peak.material_override = mat_snow if lm == "snow" else mat_mountain
			peak.position.y = ph * 0.5; prop.add_child(peak)
			if lm in ["pines", "kurdistan", "forest"]:
				var tr := MeshInstance3D.new(); var tcm := CylinderMesh.new()
				tcm.top_radius = 0.1; tcm.bottom_radius = 1.8; tcm.height = 5.4; tcm.radial_segments = 7
				tr.mesh = tcm; tr.material_override = mat_green; tr.position = Vector3(3.5, 3.0, 5.5); prop.add_child(tr)

func _spawn_finish_arch(fx: float) -> void:
	var fy := get_surface_y(fx)
	var arch := Node3D.new()
	arch.position = Vector3(fx, fy, 0)
	add_child(arch)
	var mat_gold := _std_mat(Color(1.0, 0.82, 0.18), 0.8, 0.2, Color(1.0, 0.78, 0.14), 1.2)
	var mat_dark := _std_mat(Color(0.08, 0.10, 0.14), 0.4, 0.4)
	for side in [-1.0, 1.0]:
		var p := MeshInstance3D.new(); var pm := BoxMesh.new(); pm.size = Vector3(0.6, 6.2, 0.6)
		p.mesh = pm; p.material_override = mat_gold
		p.position = Vector3(0, 3.1, side * (ROAD_HALF_WIDTH - 0.3))
		arch.add_child(p)
	var banner := MeshInstance3D.new(); var bm := BoxMesh.new(); bm.size = Vector3(0.7, 1.15, ROAD_HALF_WIDTH * 2.1)
	banner.mesh = bm; banner.material_override = mat_dark
	banner.position = Vector3(0, 6.2, 0)
	arch.add_child(banner)

func update_world(dt: float, t: float, car_x: float) -> void:
	# Animate spinning coins & floating gems
	for c in coins:
		if not c["collected"]:
			(c["node"] as Node3D).rotation.y = t * 3.8 + float(c["x"]) * 0.2
	for g in gems:
		if not g["collected"]:
			var gn := g["node"] as Node3D
			gn.rotation.y = t * 2.8
			gn.position.y = float(g["y"]) + sin(t * 4.0 + float(g["x"])) * 0.22

	# Update collapsing bridge planks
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

	# Update falling mountain boulders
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

	# Update cyclic volcano lava geysers (0..2.2 calm, 2.2..3.0 warning, 3.0..4.3 ERUPTING!)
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
