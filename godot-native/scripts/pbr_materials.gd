class_name PbrMaterials
extends RefCounted

# High-Resolution Pre-Baked 512px PBR Material Factory, Automotive Clearcoat Reflection Shader,
# Wet-Road Reflection Shader, Soft AO Contact Shadow & Crisp Anti-Aliased Vector UI Icons.

const SHADER_CAR_PAINT := preload("res://shaders/car_paint.gdshader")
const SHADER_ROAD_PBR := preload("res://shaders/road_pbr.gdshader")

static var _cache: Dictionary = {}
static var _icon_cache: Dictionary = {}

static func _load_tex(fname: String) -> Texture2D:
	return load("res://assets/textures/" + fname) as Texture2D

# ==============================================================================
# 1. AUTOMOTIVE CLEARCOAT + REAL FRESNEL REFLECTION PAINT SHADER
# ==============================================================================
static func make_car_paint_mat(paint_col: Color, biome_id := "highlands", in_garage := false) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = SHADER_CAR_PAINT
	m.set_shader_parameter("paint_color", paint_col)
	m.set_shader_parameter("metallic_val", 0.72)
	m.set_shader_parameter("roughness_val", 0.14)
	m.set_shader_parameter("flake_intensity", 0.10)
	if in_garage:
		m.set_shader_parameter("sky_reflect_top", Color(0.26, 0.78, 1.0))
		m.set_shader_parameter("sky_reflect_horizon", Color(0.95, 0.98, 1.0))
		m.set_shader_parameter("ground_reflect", Color(0.06, 0.09, 0.14))
		m.set_shader_parameter("reflect_strength", 0.80)
	else:
		var b: Dictionary = GameData.BIOMES.get(biome_id, GameData.BIOMES["highlands"])
		m.set_shader_parameter("sky_reflect_top", b["sky_top"])
		m.set_shader_parameter("sky_reflect_horizon", b["sky_horizon"])
		m.set_shader_parameter("ground_reflect", (b["dirt_color"] as Color).darkened(0.45))
		m.set_shader_parameter("reflect_strength", 0.62)
	return m

# ==============================================================================
# 2. 512px PBR ROAD SHADER WITH LIVE WET-ROAD & NIGHT REFLECTIONS
# ==============================================================================
static func get_road_material(biome_id: String) -> ShaderMaterial:
	var key := "road_v43_" + biome_id
	if _cache.has(key):
		return _cache[key]

	var b: Dictionary = GameData.BIOMES[biome_id]
	var tex_prefix := "road_asphalt"
	var wetness := 0.10
	var rough := 0.68
	match biome_id:
		"highlands", "kurdistan":
			tex_prefix = "road_asphalt"; wetness = 0.12; rough = 0.66
		"baghdad":
			tex_prefix = "road_asphalt"; wetness = 0.08; rough = 0.72
		"desert", "cairo":
			tex_prefix = "road_sand"; wetness = 0.0; rough = 0.86
		"snow":
			tex_prefix = "road_snow"; wetness = 0.32; rough = 0.44
		"dubai":
			tex_prefix = "road_night"; wetness = 0.52; rough = 0.38
		"tokyo":
			tex_prefix = "road_night"; wetness = 0.72; rough = 0.32
		"volcano":
			tex_prefix = "road_basalt"; wetness = 0.05; rough = 0.78
		"forest":
			tex_prefix = "road_asphalt"; wetness = 0.58; rough = 0.48

	var mat := ShaderMaterial.new()
	mat.shader = SHADER_ROAD_PBR
	mat.set_shader_parameter("albedo_tex", _load_tex(tex_prefix + "_alb.png"))
	mat.set_shader_parameter("normal_tex", _load_tex(tex_prefix + "_nrm.png"))
	mat.set_shader_parameter("sky_tint", b["sky_horizon"])
	mat.set_shader_parameter("accent_glow", b["accent"])
	mat.set_shader_parameter("base_roughness", rough)
	mat.set_shader_parameter("wetness", wetness)
	mat.set_shader_parameter("normal_depth", 1.15)
	_cache[key] = mat
	return mat

# ==============================================================================
# 3. 512px / 256px PRE-BAKED PBR TERRAIN & ARCHITECTURAL MATERIALS
# ==============================================================================
static func get_verge_material(biome_id: String) -> StandardMaterial3D:
	var key := "verge_v43_" + biome_id
	if _cache.has(key):
		return _cache[key]

	var mat := StandardMaterial3D.new()
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	mat.roughness = 0.86
	mat.normal_enabled = true

	match biome_id:
		"desert", "cairo":
			mat.albedo_texture = _load_tex("road_sand_alb.png")
			mat.normal_texture = _load_tex("road_sand_nrm.png")
			mat.albedo_color = Color(1.0, 0.96, 0.88)
		"baghdad":
			mat.albedo_texture = _load_tex("road_sand_alb.png")
			mat.normal_texture = _load_tex("road_sand_nrm.png")
			mat.albedo_color = Color(0.82, 0.72, 0.56)
		"snow":
			mat.albedo_texture = _load_tex("road_snow_alb.png")
			mat.normal_texture = _load_tex("road_snow_nrm.png")
			mat.albedo_color = Color(0.96, 0.98, 1.0)
			mat.roughness = 0.55
		"volcano":
			mat.albedo_texture = _load_tex("road_basalt_alb.png")
			mat.normal_texture = _load_tex("road_basalt_nrm.png")
			mat.albedo_color = Color(0.75, 0.60, 0.55)
		"dubai", "tokyo":
			mat.albedo_texture = _load_tex("garage_floor_alb.png")
			mat.normal_texture = _load_tex("garage_floor_nrm.png")
			mat.albedo_color = Color(0.62, 0.68, 0.82)
			mat.roughness = 0.42
			mat.metallic = 0.25
		_:
			mat.albedo_texture = _load_tex("verge_grass_alb.png")
			mat.normal_texture = _load_tex("verge_grass_nrm.png")
			mat.albedo_color = Color(0.92, 0.96, 0.88) if biome_id != "forest" else Color(0.65, 0.82, 0.62)

	_cache[key] = mat
	return mat

static func get_cliff_material(biome_id: String) -> StandardMaterial3D:
	var key := "cliff_v43_" + biome_id
	if _cache.has(key):
		return _cache[key]

	var b: Dictionary = GameData.BIOMES[biome_id]
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _load_tex("cliff_rock_alb.png")
	mat.normal_enabled = true
	mat.normal_texture = _load_tex("cliff_rock_nrm.png")
	mat.normal_scale = 1.35
	mat.roughness = 0.90
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	if biome_id in ["desert", "cairo", "baghdad"]:
		mat.albedo_color = Color(1.18, 0.96, 0.72)
	elif biome_id == "snow":
		mat.albedo_color = Color(0.75, 0.86, 1.0)
	elif biome_id in ["volcano", "dubai", "tokyo"]:
		mat.albedo_color = (b["dirt_color"] as Color).lightened(0.28)
	_cache[key] = mat
	return mat

static func get_wood_material() -> StandardMaterial3D:
	if _cache.has("wood"):
		return _cache["wood"]
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _load_tex("wood_planks_alb.png")
	mat.normal_enabled = true
	mat.normal_texture = _load_tex("wood_planks_nrm.png")
	mat.roughness = 0.80
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_cache["wood"] = mat
	return mat

static func get_boulder_material() -> StandardMaterial3D:
	if _cache.has("boulder"):
		return _cache["boulder"]
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _load_tex("cliff_rock_alb.png")
	mat.normal_enabled = true
	mat.normal_texture = _load_tex("cliff_rock_nrm.png")
	mat.albedo_color = Color(0.78, 0.76, 0.76)
	mat.roughness = 0.92
	_cache["boulder"] = mat
	return mat

static func get_limestone_material() -> StandardMaterial3D:
	if _cache.has("limestone"):
		return _cache["limestone"]
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _load_tex("limestone_alb.png")
	mat.normal_enabled = true
	mat.normal_texture = _load_tex("limestone_nrm.png")
	mat.roughness = 0.82
	mat.uv1_scale = Vector3(2.5, 2.5, 2.5)
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_cache["limestone"] = mat
	return mat

static func get_skyscraper_material(biome_id: String, _accent: Color) -> StandardMaterial3D:
	var key := "sky_v43_" + biome_id
	if _cache.has(key):
		return _cache[key]
	var pref := "sky_dubai" if biome_id == "dubai" else "sky_tokyo"
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _load_tex(pref + "_alb.png")
	mat.emission_enabled = true
	mat.emission_texture = _load_tex(pref + "_emi.png")
	mat.emission_energy_multiplier = 1.85
	mat.metallic = 0.78
	mat.roughness = 0.16
	mat.uv1_scale = Vector3(2.0, 3.6, 2.0)
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_cache[key] = mat
	return mat

static func get_tire_material() -> StandardMaterial3D:
	if _cache.has("tire"):
		return _cache["tire"]
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _load_tex("tire_tread_alb.png")
	mat.normal_enabled = true
	mat.normal_texture = _load_tex("tire_tread_nrm.png")
	mat.normal_scale = 1.4
	mat.roughness = 0.78
	mat.metallic = 0.08
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_cache["tire"] = mat
	return mat

static func get_carbon_material() -> StandardMaterial3D:
	if _cache.has("carbon"):
		return _cache["carbon"]
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _load_tex("carbon_fiber_alb.png")
	mat.normal_enabled = true
	mat.normal_texture = _load_tex("carbon_fiber_nrm.png")
	mat.metallic = 0.55
	mat.roughness = 0.22
	mat.clearcoat_enabled = true
	mat.clearcoat = 0.88
	mat.uv1_scale = Vector3(6.0, 6.0, 6.0)
	_cache["carbon"] = mat
	return mat

static func get_garage_floor_material() -> StandardMaterial3D:
	if _cache.has("garage_floor"):
		return _cache["garage_floor"]
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _load_tex("garage_floor_alb.png")
	mat.normal_enabled = true
	mat.normal_texture = _load_tex("garage_floor_nrm.png")
	mat.metallic = 0.65
	mat.roughness = 0.14
	mat.clearcoat_enabled = true
	mat.clearcoat = 0.85
	mat.uv1_scale = Vector3(7.0, 7.0, 1.0)
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_cache["garage_floor"] = mat
	return mat

static func get_garage_wall_material() -> StandardMaterial3D:
	if _cache.has("garage_wall"):
		return _cache["garage_wall"]
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _load_tex("garage_floor_alb.png")
	mat.normal_enabled = true
	mat.normal_texture = _load_tex("garage_floor_nrm.png")
	mat.albedo_color = Color(0.75, 0.82, 0.96)
	mat.metallic = 0.35
	mat.roughness = 0.48
	mat.uv1_scale = Vector3(6.0, 3.0, 1.0)
	_cache["garage_wall"] = mat
	return mat

# ==============================================================================
# 4. SOFT RADIAL BILLBOARD PARTICLES & UNDER-CAR AO CONTACT SHADOW
# ==============================================================================
static func get_soft_particle_tex() -> ImageTexture:
	if _cache.has("soft_particle"):
		return _cache["soft_particle"]
	var sz := 64
	var img := Image.create(sz, sz, false, Image.FORMAT_RGBA8)
	var c := float(sz) * 0.5
	for y in range(sz):
		for x in range(sz):
			var dx := (float(x) - c + 0.5) / c
			var dy := (float(y) - c + 0.5) / c
			var r := sqrt(dx * dx + dy * dy)
			var a := clampf(1.0 - smoothstep(0.12, 1.0, r), 0.0, 1.0)
			a = a * a
			img.set_pixel(x, y, Color(1.0, 1.0, 1.0, a))
	img.generate_mipmaps()
	var tex := ImageTexture.create_from_image(img)
	_cache["soft_particle"] = tex
	return tex

static func get_contact_shadow_mat() -> StandardMaterial3D:
	if _cache.has("contact_shadow"):
		return _cache["contact_shadow"]
	var m := StandardMaterial3D.new()
	m.albedo_texture = get_soft_particle_tex()
	m.albedo_color = Color(0.02, 0.03, 0.05, 0.72)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	_cache["contact_shadow"] = m
	return m

static func make_particle_mat(col: Color, em_energy := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = get_soft_particle_tex()
	m.albedo_color = col
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	if em_energy > 0.01:
		m.emission_enabled = true
		m.emission = col
		m.emission_energy_multiplier = em_energy
	return m

# ==============================================================================
# 5. CRISP ANTI-ALIASED VECTOR UI ICONS (INCLUDING PEDAL & STAR ICONS!)
# ==============================================================================
static func _put_aa(img: Image, x: int, y: int, col: Color, alpha: float) -> void:
	if x < 0 or y < 0 or x >= img.get_width() or y >= img.get_height() or alpha <= 0.005:
		return
	var dst := img.get_pixel(x, y)
	var a := clampf(alpha * col.a, 0.0, 1.0)
	var out_a := a + dst.a * (1.0 - a)
	if out_a <= 0.001:
		return
	var out_r := (col.r * a + dst.r * dst.a * (1.0 - a)) / out_a
	var out_g := (col.g * a + dst.g * dst.a * (1.0 - a)) / out_a
	var out_b := (col.b * a + dst.b * dst.a * (1.0 - a)) / out_a
	img.set_pixel(x, y, Color(out_r, out_g, out_b, out_a))

static func _draw_disc(img: Image, cx: float, cy: float, r: float, col: Color) -> void:
	for y in range(img.get_height()):
		for x in range(img.get_width()):
			var d := Vector2(float(x) + 0.5 - cx, float(y) + 0.5 - cy).length()
			var cov := clampf(r + 0.7 - d, 0.0, 1.0)
			if cov > 0.0:
				_put_aa(img, x, y, col, cov)

static func _draw_rect_aa(img: Image, x0: float, y0: float, x1: float, y1: float, col: Color) -> void:
	for y in range(maxi(0, int(floor(y0))), mini(img.get_height(), int(ceil(y1)))):
		for x in range(maxi(0, int(floor(x0))), mini(img.get_width(), int(ceil(x1)))):
			_put_aa(img, x, y, col, 1.0)

static func _draw_seg(img: Image, a: Vector2, b: Vector2, half_w: float, col: Color) -> void:
	var ab := b - a
	var l2 := maxf(0.0001, ab.length_squared())
	for y in range(img.get_height()):
		for x in range(img.get_width()):
			var p := Vector2(float(x) + 0.5, float(y) + 0.5)
			var t := clampf((p - a).dot(ab) / l2, 0.0, 1.0)
			var d := (p - (a + ab * t)).length()
			var cov := clampf(half_w + 0.65 - d, 0.0, 1.0)
			if cov > 0.0:
				_put_aa(img, x, y, col, cov)

static func get_icon(icon_name: String, sz := 22) -> ImageTexture:
	var key := "%s_%d" % [icon_name, sz]
	if _icon_cache.has(key):
		return _icon_cache[key]

	var img := Image.create(sz, sz, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	var s := float(sz)

	match icon_name:
		"coin":
			_draw_disc(img, s * 0.5, s * 0.5, s * 0.44, Color(0.88, 0.58, 0.06))
			_draw_disc(img, s * 0.5, s * 0.5, s * 0.36, Color(1.0, 0.84, 0.22))
			_draw_disc(img, s * 0.43, s * 0.42, s * 0.14, Color(1.0, 0.96, 0.68, 0.75))
		"gem":
			var cx := s * 0.5; var cy := s * 0.5
			for y in range(sz):
				for x in range(sz):
					var px := (float(x) + 0.5 - cx) / (s * 0.44)
					var py := (float(y) + 0.5 - cy) / (s * 0.46)
					var d := absf(px) + absf(py)
					if d <= 1.0:
						var c := Color(0.16, 0.82, 1.0)
						if py < -0.15 and px < 0.1:
							c = Color(0.75, 0.97, 1.0)
						elif py > 0.15 and px > 0.0:
							c = Color(0.06, 0.56, 0.88)
						_put_aa(img, x, y, c, clampf((1.0 - d) * 6.0, 0.0, 1.0))
		"sound_on":
			var w := Color(0.95, 0.98, 1.0)
			_draw_rect_aa(img, s * 0.12, s * 0.36, s * 0.32, s * 0.64, w)
			for x in range(int(s * 0.30), int(s * 0.56)):
				var t := (float(x) - s * 0.30) / (s * 0.26)
				_draw_rect_aa(img, float(x), s * (0.36 - t * 0.22), float(x + 1), s * (0.64 + t * 0.22), w)
			for y in range(sz):
				for x in range(int(s * 0.60), sz):
					var d := Vector2(float(x) - s * 0.50, float(y) - s * 0.50).length()
					if absf(d - s * 0.24) < 1.25 or absf(d - s * 0.38) < 1.25:
						_put_aa(img, x, y, Color(0.35, 0.90, 1.0), 0.95)
		"sound_off":
			var w := Color(0.75, 0.80, 0.86)
			_draw_rect_aa(img, s * 0.12, s * 0.36, s * 0.32, s * 0.64, w)
			for x in range(int(s * 0.30), int(s * 0.56)):
				var t := (float(x) - s * 0.30) / (s * 0.26)
				_draw_rect_aa(img, float(x), s * (0.36 - t * 0.22), float(x + 1), s * (0.64 + t * 0.22), w)
			var red := Color(1.0, 0.36, 0.42)
			_draw_seg(img, Vector2(s * 0.62, s * 0.30), Vector2(s * 0.90, s * 0.70), 1.4, red)
			_draw_seg(img, Vector2(s * 0.90, s * 0.30), Vector2(s * 0.62, s * 0.70), 1.4, red)
		"camera":
			var w := Color(0.95, 0.98, 1.0)
			_draw_rect_aa(img, s * 0.10, s * 0.26, s * 0.66, s * 0.76, w)
			_draw_disc(img, s * 0.38, s * 0.51, s * 0.14, Color(0.10, 0.22, 0.36))
			_draw_seg(img, Vector2(s * 0.68, s * 0.46), Vector2(s * 0.90, s * 0.30), 2.2, Color(0.32, 0.88, 1.0))
			_draw_seg(img, Vector2(s * 0.68, s * 0.56), Vector2(s * 0.90, s * 0.72), 2.2, Color(0.32, 0.88, 1.0))
			_draw_seg(img, Vector2(s * 0.90, s * 0.30), Vector2(s * 0.90, s * 0.72), 2.0, Color(0.32, 0.88, 1.0))
		"nitro":
			var c := Color(0.38, 0.94, 1.0)
			_draw_seg(img, Vector2(s * 0.60, s * 0.10), Vector2(s * 0.26, s * 0.54), 2.2, c)
			_draw_seg(img, Vector2(s * 0.26, s * 0.54), Vector2(s * 0.56, s * 0.54), 2.2, c)
			_draw_seg(img, Vector2(s * 0.56, s * 0.54), Vector2(s * 0.38, s * 0.92), 2.2, Color(1.0, 0.88, 0.30))
		"pedal_gas":
			# Tall brushed aluminum racing accelerator pedal with rubber grip slots!
			_draw_rect_aa(img, s * 0.26, s * 0.10, s * 0.74, s * 0.90, Color(0.86, 0.98, 0.92, 0.95))
			for ry in [0.24, 0.42, 0.60, 0.76]:
				_draw_rect_aa(img, s * 0.34, s * ry, s * 0.66, s * (ry + 0.08), Color(0.06, 0.34, 0.22, 0.95))
		"pedal_brake":
			# Wide ribbed racing brake pedal pad!
			_draw_rect_aa(img, s * 0.14, s * 0.18, s * 0.86, s * 0.82, Color(1.0, 0.86, 0.88, 0.95))
			for ry in [0.30, 0.48, 0.66]:
				_draw_rect_aa(img, s * 0.24, s * ry, s * 0.76, s * (ry + 0.08), Color(0.45, 0.08, 0.12, 0.95))
		"pause":
			_draw_rect_aa(img, s * 0.24, s * 0.18, s * 0.42, s * 0.82, Color.WHITE)
			_draw_rect_aa(img, s * 0.58, s * 0.18, s * 0.76, s * 0.82, Color.WHITE)
		"restart":
			var w := Color.WHITE
			for y in range(sz):
				for x in range(sz):
					var v := Vector2(float(x) + 0.5 - s * 0.5, float(y) + 0.5 - s * 0.5)
					var d := v.length()
					if absf(d - s * 0.32) < 1.5 and not (v.x > 0.0 and v.y < -s * 0.05):
						_put_aa(img, x, y, w, 1.0)
			_draw_seg(img, Vector2(s * 0.52, s * 0.16), Vector2(s * 0.74, s * 0.22), 1.6, w)
			_draw_seg(img, Vector2(s * 0.52, s * 0.16), Vector2(s * 0.56, s * 0.38), 1.6, w)
		"play":
			var c := Color(0.06, 0.10, 0.14)
			for x in range(int(s * 0.24), int(s * 0.82)):
				var t := (float(x) - s * 0.24) / (s * 0.58)
				_draw_rect_aa(img, float(x), s * (0.16 + t * 0.34), float(x + 1), s * (0.84 - t * 0.34), c)
		"next_arrow":
			var c := Color(0.06, 0.10, 0.14)
			_draw_seg(img, Vector2(s * 0.20, s * 0.50), Vector2(s * 0.76, s * 0.50), 2.4, c)
			_draw_seg(img, Vector2(s * 0.50, s * 0.22), Vector2(s * 0.80, s * 0.50), 2.4, c)
			_draw_seg(img, Vector2(s * 0.50, s * 0.78), Vector2(s * 0.80, s * 0.50), 2.4, c)
		"close":
			var w := Color(1.0, 0.82, 0.84)
			_draw_seg(img, Vector2(s * 0.24, s * 0.24), Vector2(s * 0.76, s * 0.76), 1.8, w)
			_draw_seg(img, Vector2(s * 0.76, s * 0.24), Vector2(s * 0.24, s * 0.76), 1.8, w)
		"warn":
			var y_col := Color(1.0, 0.80, 0.18)
			_draw_seg(img, Vector2(s * 0.50, s * 0.12), Vector2(s * 0.12, s * 0.86), 1.8, y_col)
			_draw_seg(img, Vector2(s * 0.50, s * 0.12), Vector2(s * 0.88, s * 0.86), 1.8, y_col)
			_draw_seg(img, Vector2(s * 0.12, s * 0.86), Vector2(s * 0.88, s * 0.86), 1.8, y_col)
			_draw_seg(img, Vector2(s * 0.50, s * 0.36), Vector2(s * 0.50, s * 0.62), 1.5, y_col)
			_draw_disc(img, s * 0.50, s * 0.74, 1.8, y_col)
		"star", "star_dim":
			var g := Color(1.0, 0.84, 0.20) if icon_name == "star" else Color(0.32, 0.38, 0.48, 0.65)
			var cx := s * 0.5; var cy := s * 0.52
			var pts: Array[Vector2] = []
			for i in range(10):
				var ang := -PI * 0.5 + float(i) * TAU / 10.0
				var rad := s * (0.44 if i % 2 == 0 else 0.19)
				pts.append(Vector2(cx + cos(ang) * rad, cy + sin(ang) * rad))
			for i in range(10):
				_draw_seg(img, pts[i], pts[(i + 1) % 10], 1.8, g)
			_draw_disc(img, cx, cy, s * 0.20, g)

	var tex := ImageTexture.create_from_image(img)
	_icon_cache[key] = tex
	return tex
