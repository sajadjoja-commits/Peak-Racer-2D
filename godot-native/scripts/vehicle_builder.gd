class_name VehicleBuilder
extends RefCounted

# Builds detailed PBR multi-part 3D vehicles with EXACT hub-midpoint origin (y = 0 at wheel axles)
# so 3D rotation matches VehicleController physics 1:1 with ZERO road clipping or pivot drift!

static func _make_mat(col: Color, metallic := 0.45, roughness := 0.28, emission := Color.BLACK, emission_e := 0.0, clearcoat := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.metallic = metallic
	m.roughness = roughness
	if clearcoat > 0.01:
		m.clearcoat_enabled = true
		m.clearcoat = clearcoat
		m.clearcoat_roughness = 0.14
	if emission_e > 0.01:
		m.emission_enabled = true
		m.emission = emission
		m.emission_energy_multiplier = emission_e
	return m

static func _add_box(parent: Node3D, sz: Vector3, pos: Vector3, mat: Material, rot_deg := Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = sz
	mi.mesh = bm
	mi.material_override = mat
	mi.position = pos
	mi.rotation_degrees = rot_deg
	parent.add_child(mi)
	return mi

static func _add_cyl(parent: Node3D, r_top: float, r_bot: float, h: float, pos: Vector3, mat: Material, rot_deg := Vector3.ZERO, segs := 18) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = r_top
	cm.bottom_radius = r_bot
	cm.height = h
	cm.radial_segments = segs
	mi.mesh = cm
	mi.material_override = mat
	mi.position = pos
	mi.rotation_degrees = rot_deg
	parent.add_child(mi)
	return mi

static func _add_sphere(parent: Node3D, r: float, pos: Vector3, mat: Material, scale_v := Vector3.ONE) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = r
	sm.height = r * 2.0
	sm.radial_segments = 14
	sm.rings = 8
	mi.mesh = sm
	mi.material_override = mat
	mi.position = pos
	mi.scale = scale_v
	parent.add_child(mi)
	return mi

static func _add_extruded_profile(parent: Node3D, pts: Array, half_w_bot: float, half_w_top: float, mat: Material) -> MeshInstance3D:
	var n := pts.size()
	var min_y := 999.0
	var max_y := -999.0
	for p in pts:
		min_y = minf(min_y, p.y)
		max_y = maxf(max_y, p.y)
	var span_y := maxf(0.001, max_y - min_y)

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	var right_pts: Array[Vector3] = []
	var left_pts: Array[Vector3] = []
	var cx := 0.0
	var cy := 0.0
	for p in pts:
		var t := clampf((p.y - min_y) / span_y, 0.0, 1.0)
		var hw := lerpf(half_w_bot, half_w_top, t)
		right_pts.append(Vector3(p.x, p.y, hw))
		left_pts.append(Vector3(p.x, p.y, -hw))
		cx += p.x
		cy += p.y
	cx /= float(n)
	cy /= float(n)
	var avg_hw := (half_w_bot + half_w_top) * 0.5
	var center_r := Vector3(cx, cy, avg_hw)
	var center_l := Vector3(cx, cy, -avg_hw)

	for i in range(n):
		var nxt := (i + 1) % n
		st.add_vertex(center_r); st.add_vertex(right_pts[nxt]); st.add_vertex(right_pts[i])
		st.add_vertex(center_l); st.add_vertex(left_pts[i]); st.add_vertex(left_pts[nxt])
		var a := right_pts[i]; var b := right_pts[nxt]; var c := left_pts[nxt]; var d := left_pts[i]
		st.add_vertex(a); st.add_vertex(b); st.add_vertex(c)
		st.add_vertex(a); st.add_vertex(c); st.add_vertex(d)

	st.generate_normals()
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = mat
	parent.add_child(mi)
	return mi

static func _add_fender_arch(parent: Node3D, x: float, y: float, half_z: float, rad: float, mat: Material) -> void:
	for side: float in [-1.0, 1.0]:
		var z: float = side * half_z
		_add_box(parent, Vector3(rad * 1.15, 0.09, 0.22), Vector3(x, y + rad * 0.58, z), mat)
		_add_box(parent, Vector3(rad * 0.55, 0.09, 0.22), Vector3(x + rad * 0.68, y + rad * 0.34, z), mat, Vector3(0, 0, -40))
		_add_box(parent, Vector3(rad * 0.55, 0.09, 0.22), Vector3(x - rad * 0.68, y + rad * 0.34, z), mat, Vector3(0, 0, 40))

static func _add_side_mirrors(parent: Node3D, x: float, y: float, half_z: float, mat_body: Material, mat_trim: Material) -> void:
	for side: float in [-1.0, 1.0]:
		_add_box(parent, Vector3(0.08, 0.06, 0.20), Vector3(x, y, side * (half_z + 0.08)), mat_trim)
		_add_box(parent, Vector3(0.16, 0.12, 0.18), Vector3(x - 0.04, y + 0.03, side * (half_z + 0.18)), mat_body)

static func _add_grille(parent: Node3D, x: float, y: float, w_z: float, h: float, mat_dark: Material, mat_chrome: Material) -> void:
	_add_box(parent, Vector3(0.08, h, w_z), Vector3(x, y, 0), mat_dark)
	_add_box(parent, Vector3(0.10, 0.04, w_z + 0.06), Vector3(x + 0.01, y + h * 0.5, 0), mat_chrome)
	_add_box(parent, Vector3(0.10, 0.04, w_z + 0.06), Vector3(x + 0.01, y - h * 0.5, 0), mat_chrome)
	for s in range(-2, 3):
		_add_box(parent, Vector3(0.09, h * 0.85, 0.03), Vector3(x + 0.02, y, float(s) * w_z * 0.18), mat_chrome)

static func _build_wheel_assembly(radius: float, width: float, rim_col: Color, accent_col: Color) -> Node3D:
	var root := Node3D.new()
	var tire_mat := PbrMaterials.get_tire_material()
	var sidewall_mat := _make_mat(Color(0.07, 0.08, 0.10), 0.08, 0.78)
	var rim_mat := _make_mat(rim_col, 0.90, 0.15, Color.BLACK, 0.0, 0.7)
	var spoke_mat := _make_mat(accent_col, 0.75, 0.20, Color.BLACK, 0.0, 0.55)
	var hub_mat := _make_mat(Color(0.13, 0.16, 0.21), 0.84, 0.24)
	var caliper_mat := _make_mat(Color(0.94, 0.14, 0.16), 0.55, 0.28)

	_add_cyl(root, radius, radius, width, Vector3.ZERO, tire_mat, Vector3(90, 0, 0), 22)
	_add_cyl(root, radius * 0.86, radius * 0.86, width * 1.03, Vector3.ZERO, sidewall_mat, Vector3(90, 0, 0), 20)
	_add_cyl(root, radius * 0.62, radius * 0.62, width * 1.06, Vector3.ZERO, rim_mat, Vector3(90, 0, 0), 18)
	_add_cyl(root, radius * 0.52, radius * 0.52, width * 1.08, Vector3.ZERO, hub_mat, Vector3(90, 0, 0), 16)
	_add_box(root, Vector3(radius * 0.28, radius * 0.22, width * 1.05), Vector3(radius * 0.22, radius * 0.14, 0), caliper_mat)
	_add_cyl(root, radius * 0.22, radius * 0.22, width * 1.14, Vector3.ZERO, rim_mat, Vector3(90, 0, 0), 10)
	for i in range(5):
		_add_box(root, Vector3(radius * 0.54, radius * 0.11, width * 1.10), Vector3(cos(float(i) * TAU / 5.0) * radius * 0.26, sin(float(i) * TAU / 5.0) * radius * 0.26, 0), spoke_mat, Vector3(0, 0, float(i) * 72.0))
	return root

static func build_vehicle_3d(vehicle_id: String, skin_id: String, gadget_id: String) -> Dictionary:
	# Root origin (0, 0, 0) IS THE EXACT WHEEL-HUB MIDPOINT! (y = 0 at axles, tire bottom at y = -wheel_r)
	var root := Node3D.new()
	var body_pivot := Node3D.new()
	body_pivot.name = "BodyPivot"
	root.add_child(body_pivot)

	var cfg: Dictionary = GameData.VEHICLES.get(vehicle_id, GameData.VEHICLES["buggy"])
	var cols: Dictionary = GameData.apply_skin_colors(vehicle_id, skin_id)
	var c_primary: Color = cols["primary"]
	var c_accent: Color = cols["accent"]

	var mat_body := _make_mat(c_primary, 0.68, 0.17, Color.BLACK, 0.0, 0.92)
	var mat_trim := PbrMaterials.get_carbon_material()
	var mat_dark := _make_mat(Color(0.06, 0.07, 0.09), 0.30, 0.55)
	var mat_accent := _make_mat(c_accent, 0.64, 0.20, c_accent, 0.26 if vehicle_id == "cyber_gt" else 0.0, 0.78)
	var mat_glass := _make_mat(Color(0.05, 0.15, 0.28, 0.94), 0.88, 0.05, Color(0.14, 0.44, 0.74), 0.16, 1.0)
	var mat_chrome := _make_mat(Color(0.86, 0.90, 0.95), 0.95, 0.10, Color.BLACK, 0.0, 0.85)
	var mat_headlight := _make_mat(Color(1.0, 0.98, 0.88), 0.1, 0.08, Color(1.0, 0.94, 0.70), 3.4)
	var mat_cyber_led := _make_mat(Color(0.45, 0.94, 1.0), 0.1, 0.08, Color(0.22, 0.84, 1.0), 3.6)
	var mat_taillight := _make_mat(Color(1.0, 0.18, 0.20), 0.1, 0.08, Color(1.0, 0.12, 0.14), 2.4)
	var mat_spring := _make_mat(Color(0.95, 0.18, 0.14), 0.62, 0.24, Color.BLACK, 0.0, 0.5)

	var axle_xs: Array[float] = [-1.2, 1.2]
	var track_z := 0.94
	var wheel_r := float(cfg["wheel_r"])
	var tire_w := 0.44
	var body_y := 0.0 # Offset above tire bottom (shifted by -wheel_r at end!)
	var gadget_pos := Vector3(-1.15, 0.85, 0.0)
	var exhaust_pos := Vector3(-1.85, 0.42, 0.0)

	match vehicle_id:
		"buggy":
			axle_xs = [-1.22, 1.22]
			track_z = 0.96
			tire_w = 0.44
			body_y = 0.28
			gadget_pos = Vector3(-1.05, 0.94, 0.0)
			exhaust_pos = Vector3(-1.84, 0.54, 0.0)
			_add_extruded_profile(body_pivot, [
				Vector2(-1.66, 0.22), Vector2(-1.42, 0.02), Vector2(1.46, 0.02),
				Vector2(1.82, 0.24), Vector2(1.66, 0.52), Vector2(0.75, 0.64),
				Vector2(-0.85, 0.60), Vector2(-1.58, 0.74)
			], 0.70, 0.58, mat_body)
			# Carbon skid plate + front bullbar + metallic grille + side trim skirts + rear spare wheel!
			_add_box(body_pivot, Vector3(0.55, 0.12, 1.18), Vector3(1.68, 0.16, 0), mat_trim, Vector3(0, 0, 26))
			_add_grille(body_pivot, 1.79, 0.34, 0.62, 0.22, mat_dark, mat_chrome)
			_add_box(body_pivot, Vector3(1.85, 0.12, 1.44), Vector3(0.0, 0.12, 0), mat_trim)
			_add_box(body_pivot, Vector3(1.15, 0.06, 0.36), Vector3(0.68, 0.62, 0), mat_accent)
			_add_fender_arch(body_pivot, 1.22, 0.28, 0.78, 0.62, mat_trim)
			_add_fender_arch(body_pivot, -1.22, 0.28, 0.78, 0.62, mat_trim)
			# Open tubular 3D rollcage
			for side: float in [-1.0, 1.0]:
				var z: float = side * 0.52
				_add_cyl(body_pivot, 0.048, 0.048, 0.92, Vector3(0.42, 0.92, z), mat_trim, Vector3(0, 0, 32), 8)
				_add_cyl(body_pivot, 0.048, 0.048, 0.98, Vector3(-0.34, 1.25, z * 0.9), mat_trim, Vector3(0, 0, 90), 8)
				_add_cyl(body_pivot, 0.048, 0.048, 0.88, Vector3(-1.05, 0.95, z), mat_trim, Vector3(0, 0, -35), 8)
			_add_cyl(body_pivot, 0.048, 0.048, 0.98, Vector3(0.08, 1.25, 0), mat_trim, Vector3(90, 0, 0), 8)
			_add_cyl(body_pivot, 0.048, 0.048, 0.98, Vector3(-0.78, 1.25, 0), mat_trim, Vector3(90, 0, 0), 8)
			# Spare off-road tire on back + roof rally lightbar + front lamps + twin chrome exhausts
			_add_cyl(body_pivot, 0.36, 0.36, 0.24, Vector3(-1.42, 0.82, 0), PbrMaterials.get_tire_material(), Vector3(0, 0, 35), 14)
			_add_box(body_pivot, Vector3(0.16, 0.14, 0.82), Vector3(0.12, 1.36, 0), mat_trim)
			for lz: float in [-0.28, 0.0, 0.28]:
				_add_cyl(body_pivot, 0.075, 0.075, 0.10, Vector3(0.20, 1.36, lz), mat_headlight, Vector3(0, 0, 90), 10)
			_add_box(body_pivot, Vector3(0.12, 0.18, 0.24), Vector3(1.76, 0.38, 0.42), mat_headlight)
			_add_box(body_pivot, Vector3(0.12, 0.18, 0.24), Vector3(1.76, 0.38, -0.42), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.16, 0.26), Vector3(-1.66, 0.48, 0.36), mat_taillight)
			_add_box(body_pivot, Vector3(0.10, 0.16, 0.26), Vector3(-1.66, 0.48, -0.36), mat_taillight)
			_add_cyl(body_pivot, 0.06, 0.075, 0.56, Vector3(-1.72, 0.54, 0.28), mat_chrome, Vector3(0, 0, 76), 10)
			_add_cyl(body_pivot, 0.06, 0.075, 0.56, Vector3(-1.72, 0.54, -0.28), mat_chrome, Vector3(0, 0, 76), 10)

		"rally":
			axle_xs = [-1.28, 1.30]
			track_z = 0.94
			tire_w = 0.42
			body_y = 0.22
			gadget_pos = Vector3(-1.05, 1.06, 0.0)
			exhaust_pos = Vector3(-1.98, 0.34, 0.0)
			_add_extruded_profile(body_pivot, [
				Vector2(-1.86, 0.24), Vector2(-1.70, 0.02), Vector2(1.70, 0.02),
				Vector2(1.94, 0.20), Vector2(1.86, 0.58), Vector2(0.88, 0.70),
				Vector2(-1.78, 0.72), Vector2(-1.88, 0.52)
			], 0.82, 0.76, mat_body)
			_add_extruded_profile(body_pivot, [
				Vector2(-1.14, 0.68), Vector2(0.88, 0.66), Vector2(0.28, 1.26), Vector2(-0.80, 1.26)
			], 0.72, 0.54, mat_glass)
			_add_box(body_pivot, Vector3(1.10, 0.08, 1.08), Vector3(-0.26, 1.27, 0), mat_body)
			_add_box(body_pivot, Vector3(0.38, 0.13, 0.36), Vector3(0.0, 1.35, 0), mat_accent)
			# Carbon front splitter + radiator grille + dual rally fog pods + side mirrors + fenders + WRC wing!
			_add_box(body_pivot, Vector3(0.32, 0.08, 1.66), Vector3(1.90, 0.08, 0), mat_trim)
			_add_grille(body_pivot, 1.92, 0.30, 0.84, 0.22, mat_dark, mat_chrome)
			_add_box(body_pivot, Vector3(0.22, 0.12, 1.64), Vector3(-1.82, 0.10, 0), mat_trim)
			_add_box(body_pivot, Vector3(2.20, 0.10, 1.68), Vector3(0.0, 0.08, 0), mat_trim)
			_add_side_mirrors(body_pivot, 0.56, 0.78, 0.74, mat_body, mat_trim)
			_add_fender_arch(body_pivot, 1.30, 0.30, 0.82, 0.58, mat_trim)
			_add_fender_arch(body_pivot, -1.28, 0.30, 0.82, 0.58, mat_trim)
			_add_box(body_pivot, Vector3(0.48, 0.10, 0.52), Vector3(1.18, 0.70, 0), mat_trim)
			_add_box(body_pivot, Vector3(2.45, 0.18, 1.66), Vector3(0.0, 0.36, 0), mat_accent)
			_add_box(body_pivot, Vector3(0.40, 0.08, 1.58), Vector3(-1.72, 1.16, 0), mat_accent)
			_add_box(body_pivot, Vector3(0.18, 0.48, 0.08), Vector3(-1.68, 0.90, 0.56), mat_trim)
			_add_box(body_pivot, Vector3(0.18, 0.48, 0.08), Vector3(-1.68, 0.90, -0.56), mat_trim)
			_add_box(body_pivot, Vector3(0.10, 0.16, 0.32), Vector3(1.92, 0.44, 0.52), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.16, 0.32), Vector3(1.92, 0.44, -0.52), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.16, 0.36), Vector3(-1.88, 0.48, 0.48), mat_taillight)
			_add_box(body_pivot, Vector3(0.10, 0.16, 0.36), Vector3(-1.88, 0.48, -0.48), mat_taillight)

		"monster":
			axle_xs = [-1.38, 1.38]
			track_z = 1.16
			tire_w = 0.64
			body_y = 0.74
			gadget_pos = Vector3(-1.05, 1.32, 0.0)
			exhaust_pos = Vector3(-1.95, 0.72, 0.0)
			_add_box(body_pivot, Vector3(2.9, 0.24, 0.84), Vector3(0, 0.16, 0), mat_trim)
			for ax in axle_xs:
				for side in [-1.0, 1.0]:
					_add_cyl(body_pivot, 0.085, 0.085, 0.72, Vector3(ax * 0.9, 0.02, side * 0.70), mat_spring, Vector3.ZERO, 8)
			_add_extruded_profile(body_pivot, [
				Vector2(-1.88, 0.42), Vector2(1.82, 0.42), Vector2(1.90, 0.68),
				Vector2(1.76, 0.96), Vector2(-1.84, 0.98)
			], 0.88, 0.82, mat_body)
			_add_extruded_profile(body_pivot, [
				Vector2(-0.42, 0.96), Vector2(0.78, 0.96), Vector2(0.40, 1.58), Vector2(-0.38, 1.58)
			], 0.78, 0.64, mat_glass)
			_add_box(body_pivot, Vector3(0.84, 0.09, 1.28), Vector3(0.0, 1.60, 0), mat_body)
			_add_side_mirrors(body_pivot, 0.54, 1.12, 0.78, mat_chrome, mat_trim)
			_add_grille(body_pivot, 1.88, 0.66, 1.05, 0.28, mat_dark, mat_chrome)
			_add_box(body_pivot, Vector3(0.24, 0.42, 1.44), Vector3(1.98, 0.62, 0), mat_chrome)
			_add_box(body_pivot, Vector3(0.16, 0.16, 0.98), Vector3(-0.62, 1.64, 0), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.18, 0.30), Vector3(1.88, 0.80, 0.54), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.18, 0.30), Vector3(1.88, 0.80, -0.54), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.22, 0.28), Vector3(-1.88, 0.74, 0.54), mat_taillight)
			_add_box(body_pivot, Vector3(0.10, 0.22, 0.28), Vector3(-1.88, 0.74, -0.54), mat_taillight)

		"cyber_gt":
			axle_xs = [-1.36, 1.40]
			track_z = 0.98
			tire_w = 0.46
			body_y = 0.18
			gadget_pos = Vector3(-1.18, 0.84, 0.0)
			exhaust_pos = Vector3(-2.10, 0.36, 0.0)
			_add_extruded_profile(body_pivot, [
				Vector2(-2.04, 0.18), Vector2(-1.82, 0.0), Vector2(1.84, 0.0),
				Vector2(2.12, 0.16), Vector2(1.92, 0.44), Vector2(0.95, 0.62),
				Vector2(-0.96, 0.68), Vector2(-1.92, 0.66)
			], 0.90, 0.80, mat_body)
			_add_extruded_profile(body_pivot, [
				Vector2(-1.04, 0.62), Vector2(0.94, 0.56), Vector2(0.16, 1.10), Vector2(-0.68, 1.07)
			], 0.66, 0.44, mat_glass)
			# Carbon aero front splitter + rear diffuser + side mirrors + glowing neon skirts + swan-neck wing!
			_add_box(body_pivot, Vector3(0.42, 0.07, 1.82), Vector3(2.02, 0.05, 0), mat_trim)
			_add_box(body_pivot, Vector3(0.35, 0.14, 1.76), Vector3(-1.96, 0.12, 0), mat_trim)
			_add_side_mirrors(body_pivot, 0.58, 0.70, 0.80, mat_body, mat_trim)
			_add_fender_arch(body_pivot, 1.40, 0.24, 0.90, 0.58, mat_trim)
			_add_fender_arch(body_pivot, -1.36, 0.24, 0.90, 0.58, mat_trim)
			_add_box(body_pivot, Vector3(2.15, 0.09, 1.84), Vector3(0.0, 0.24, 0), mat_accent)
			_add_box(body_pivot, Vector3(0.44, 0.07, 1.82), Vector3(-1.80, 1.06, 0), mat_trim)
			_add_box(body_pivot, Vector3(0.48, 0.24, 0.06), Vector3(-1.80, 1.06, 0.91), mat_accent)
			_add_box(body_pivot, Vector3(0.48, 0.24, 0.06), Vector3(-1.80, 1.06, -0.91), mat_accent)
			_add_box(body_pivot, Vector3(0.16, 0.44, 0.08), Vector3(-1.70, 0.82, 0.42), mat_trim)
			_add_box(body_pivot, Vector3(0.16, 0.44, 0.08), Vector3(-1.70, 0.82, -0.42), mat_trim)
			_add_box(body_pivot, Vector3(0.10, 0.10, 1.48), Vector3(2.06, 0.28, 0), mat_cyber_led)
			_add_box(body_pivot, Vector3(0.10, 0.12, 1.56), Vector3(-2.00, 0.48, 0), mat_taillight)

		"titan_6x6":
			axle_xs = [-1.62, -0.52, 1.48]
			track_z = 1.08
			tire_w = 0.52
			body_y = 0.46
			gadget_pos = Vector3(-1.10, 1.48, 0.0)
			exhaust_pos = Vector3(-2.24, 0.65, 0.0)
			_add_extruded_profile(body_pivot, [
				Vector2(-2.18, 0.34), Vector2(-1.96, 0.14), Vector2(1.88, 0.14),
				Vector2(2.14, 0.42), Vector2(2.00, 0.82), Vector2(0.96, 0.96), Vector2(-2.10, 0.98)
			], 0.92, 0.84, mat_body)
			_add_extruded_profile(body_pivot, [
				Vector2(-2.04, 0.96), Vector2(1.14, 0.94), Vector2(0.64, 1.58), Vector2(-1.88, 1.58)
			], 0.82, 0.68, mat_trim)
			_add_box(body_pivot, Vector3(0.28, 0.28, 1.28), Vector3(0.94, 1.26, 0), mat_glass)
			_add_grille(body_pivot, 2.12, 0.56, 1.08, 0.28, mat_dark, mat_chrome)
			_add_side_mirrors(body_pivot, 0.86, 1.12, 0.82, mat_trim, mat_chrome)
			_add_box(body_pivot, Vector3(2.65, 0.26, 1.88), Vector3(-0.48, 0.64, 0), mat_accent)
			_add_box(body_pivot, Vector3(0.28, 0.48, 1.60), Vector3(2.20, 0.46, 0), mat_trim)
			_add_cyl(body_pivot, 0.075, 0.075, 1.18, Vector3(-0.18, 1.40, 0.80), mat_chrome, Vector3.ZERO, 10)
			_add_cyl(body_pivot, 0.075, 0.075, 1.18, Vector3(-0.18, 1.40, -0.80), mat_chrome, Vector3.ZERO, 10)
			_add_box(body_pivot, Vector3(0.20, 0.14, 1.08), Vector3(0.38, 1.68, 0), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.18, 0.30), Vector3(2.10, 0.70, 0.54), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.18, 0.30), Vector3(2.10, 0.70, -0.54), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.22, 0.32), Vector3(-2.16, 0.68, 0.52), mat_taillight)
			_add_box(body_pivot, Vector3(0.10, 0.22, 0.32), Vector3(-2.16, 0.68, -0.52), mat_taillight)

		"desert_beast":
			axle_xs = [-1.40, 1.44]
			track_z = 1.06
			tire_w = 0.56
			body_y = 0.48
			gadget_pos = Vector3(-1.05, 1.24, 0.0)
			exhaust_pos = Vector3(-2.04, 0.58, 0.0)
			_add_extruded_profile(body_pivot, [
				Vector2(-1.98, 0.32), Vector2(-1.78, 0.10), Vector2(1.76, 0.10),
				Vector2(2.04, 0.36), Vector2(1.90, 0.80), Vector2(0.80, 0.92), Vector2(-1.90, 0.92)
			], 0.90, 0.82, mat_body)
			_add_extruded_profile(body_pivot, [
				Vector2(-0.88, 0.90), Vector2(0.84, 0.90), Vector2(0.32, 1.50), Vector2(-0.56, 1.50)
			], 0.76, 0.58, mat_glass)
			_add_box(body_pivot, Vector3(0.94, 0.08, 1.16), Vector3(-0.12, 1.52, 0), mat_body)
			_add_grille(body_pivot, 2.02, 0.56, 1.05, 0.28, mat_dark, mat_accent)
			_add_side_mirrors(body_pivot, 0.64, 1.06, 0.80, mat_accent, mat_trim)
			_add_box(body_pivot, Vector3(2.78, 0.20, 1.84), Vector3(0.12, 0.54, 0), mat_accent)
			_add_box(body_pivot, Vector3(0.24, 0.38, 1.42), Vector3(2.10, 0.42, 0), mat_accent)
			_add_cyl(body_pivot, 0.40, 0.40, 0.26, Vector3(-1.44, 1.12, 0), PbrMaterials.get_tire_material(), Vector3(0, 0, 22), 14)
			_add_box(body_pivot, Vector3(0.16, 0.14, 0.96), Vector3(0.24, 1.60, 0), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.18, 0.30), Vector3(1.98, 0.64, 0.50), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.18, 0.30), Vector3(1.98, 0.64, -0.50), mat_headlight)
			_add_box(body_pivot, Vector3(0.10, 0.20, 0.30), Vector3(-1.96, 0.62, 0.50), mat_taillight)
			_add_box(body_pivot, Vector3(0.10, 0.20, 0.30), Vector3(-1.96, 0.62, -0.50), mat_taillight)

		_: # peak_rocket
			axle_xs = [-1.42, 1.54]
			track_z = 0.98
			tire_w = 0.44
			body_y = 0.22
			gadget_pos = Vector3(-0.95, 0.92, 0.0)
			exhaust_pos = Vector3(-2.32, 0.46, 0.0)
			_add_extruded_profile(body_pivot, [
				Vector2(-2.14, 0.22), Vector2(-1.88, 0.02), Vector2(1.82, 0.02),
				Vector2(2.40, 0.20), Vector2(1.98, 0.48), Vector2(0.80, 0.70),
				Vector2(-1.24, 0.80), Vector2(-2.14, 0.74)
			], 0.80, 0.58, mat_body)
			_add_extruded_profile(body_pivot, [
				Vector2(-0.68, 0.68), Vector2(1.04, 0.60), Vector2(0.24, 1.18), Vector2(-0.42, 1.14)
			], 0.54, 0.32, mat_glass)
			_add_extruded_profile(body_pivot, [
				Vector2(-2.08, 0.72), Vector2(-1.12, 0.74), Vector2(-1.76, 1.56), Vector2(-2.20, 1.52)
			], 0.08, 0.05, mat_accent)
			_add_box(body_pivot, Vector3(0.76, 0.09, 2.00), Vector3(-1.54, 0.44, 0), mat_trim)
			_add_cyl(body_pivot, 0.28, 0.36, 0.44, Vector3(-2.18, 0.46, 0), mat_trim, Vector3(0, 0, 90), 14)
			_add_cyl(body_pivot, 0.22, 0.22, 0.14, Vector3(-2.38, 0.46, 0), mat_cyber_led, Vector3(0, 0, 90), 12)
			_add_box(body_pivot, Vector3(0.14, 0.12, 0.56), Vector3(2.22, 0.28, 0), mat_headlight)

	# Shift body_pivot relative to hub-midpoint origin (y = 0 at wheel hubs!)
	var base_body_y := body_y - wheel_r
	body_pivot.position.y = base_body_y

	# Expressive 3D Driver Helmet + Glowing Visor + Flowing 3D Scarf
	var helmet_y := 0.96 if vehicle_id in ["buggy", "cyber_gt", "peak_rocket"] else 1.26
	var helmet_pos := Vector3(-0.18, helmet_y, 0.0)
	_add_sphere(body_pivot, 0.22, helmet_pos, mat_accent)
	_add_box(body_pivot, Vector3(0.22, 0.11, 0.30), helmet_pos + Vector3(0.12, 0.02, 0), mat_cyber_led)
	var scarf_nodes: Array[Node3D] = []
	var mat_scarf := _make_mat(Color(0.96, 0.20, 0.26), 0.1, 0.6)
	for s in range(4):
		var seg := _add_box(body_pivot, Vector3(0.32 - s * 0.04, 0.06, 0.16 - s * 0.02), helmet_pos + Vector3(-0.24 - s * 0.24, -0.10, 0), mat_scarf)
		scarf_nodes.append(seg)

	# Equipped 3D Gadget Visual
	if gadget_id == "nitro":
		var mat_n2o := _make_mat(Color(0.06, 0.62, 0.96), 0.72, 0.18, Color(0.16, 0.74, 1.0), 0.55)
		_add_cyl(body_pivot, 0.13, 0.13, 0.58, gadget_pos + Vector3(0, 0.12, 0.26), mat_n2o, Vector3(0, 0, 90), 10)
		_add_cyl(body_pivot, 0.13, 0.13, 0.58, gadget_pos + Vector3(0, 0.12, -0.26), mat_n2o, Vector3(0, 0, 90), 10)
	elif gadget_id == "magnet":
		var mat_mag := _make_mat(Color(0.94, 0.26, 0.58), 0.65, 0.2, Color(0.98, 0.35, 0.65), 0.85)
		_add_cyl(body_pivot, 0.22, 0.22, 0.28, gadget_pos + Vector3(0, 0.20, 0), mat_mag, Vector3.ZERO, 12)
	elif gadget_id == "glider":
		var mat_wing := _make_mat(Color(0.96, 0.64, 0.10), 0.45, 0.28)
		_add_box(body_pivot, Vector3(0.55, 0.07, 2.55), gadget_pos + Vector3(0.18, 0.42, 0), mat_wing)

	# Dynamic Glowing 3D Nitro Afterburner Flame Cone
	var nitro_flame := Node3D.new()
	nitro_flame.name = "NitroFlame"
	nitro_flame.position = exhaust_pos
	var mat_flame_out := _make_mat(Color(0.16, 0.78, 1.0), 0.0, 0.1, Color(0.18, 0.82, 1.0), 4.0)
	var mat_flame_in := _make_mat(Color(1.0, 0.96, 0.78), 0.0, 0.1, Color(1.0, 0.92, 0.62), 5.0)
	_add_cyl(nitro_flame, 0.02, 0.28, 1.65, Vector3(-0.82, 0, 0), mat_flame_out, Vector3(0, 0, 90), 10)
	_add_cyl(nitro_flame, 0.01, 0.15, 1.05, Vector3(-0.52, 0, 0), mat_flame_in, Vector3(0, 0, 90), 8)
	nitro_flame.visible = false
	body_pivot.add_child(nitro_flame)

	# Visible 3D Axle Bars + Red Coilover Suspension Struts (centered at y = 0!)
	for ax in axle_xs:
		_add_cyl(root, 0.065, 0.065, track_z * 1.9, Vector3(ax, 0.0, 0), mat_trim, Vector3(90, 0, 0), 8)
		for side: float in [1.0, -1.0]:
			_add_cyl(root, 0.055, 0.055, maxf(0.32, body_y + 0.32), Vector3(ax, 0.20, side * (track_z - 0.28)), mat_spring, Vector3.ZERO, 8)

	# Real 3D Headlight SpotLight3D casting dynamic light on roads & hills ahead
	var headlight_spot := SpotLight3D.new()
	headlight_spot.light_color = Color(0.75, 0.94, 1.0) if vehicle_id == "cyber_gt" else Color(1.0, 0.95, 0.80)
	headlight_spot.light_energy = 2.8
	headlight_spot.spot_range = 28.0
	headlight_spot.spot_angle = 36.0
	headlight_spot.spot_attenuation = 1.4
	headlight_spot.position = Vector3(1.95, 0.45, 0.0)
	headlight_spot.rotation_degrees = Vector3(-12.0, -90.0, 0.0)
	body_pivot.add_child(headlight_spot)

	# 4 or 6 Spinning 3D Wheels positioned at y = 0.0 (exact hub center!)
	var wheel_nodes: Array[Node3D] = []
	var rear_wheels: Array[Node3D] = []
	var front_wheels: Array[Node3D] = []
	for ax in axle_xs:
		for side in [1.0, -1.0]:
			var w := _build_wheel_assembly(wheel_r, tire_w, Color(0.84, 0.88, 0.94), c_accent)
			w.position = Vector3(ax, 0.0, side * track_z)
			root.add_child(w)
			wheel_nodes.append(w)
			if ax > 0.0:
				front_wheels.append(w)
			else:
				rear_wheels.append(w)

	return {
		"root": root,
		"body_pivot": body_pivot,
		"wheels": wheel_nodes,
		"rear_wheels": rear_wheels,
		"front_wheels": front_wheels,
		"wheel_r": wheel_r,
		"base_body_y": base_body_y,
		"nitro_flame": nitro_flame,
		"scarf_nodes": scarf_nodes,
		"headlight": headlight_spot,
		"mat_taillight": mat_taillight,
	}
