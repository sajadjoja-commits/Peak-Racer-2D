class_name PbrMaterials
extends RefCounted

# Procedural PBR Texture, Normal Map, Soft Particle & Anti-Aliased Vector Icon Factory.
# Generates crisp mipmapped textures in memory at runtime — zero APK bloat, 60 FPS on mobile ES 3.0!

static var _cache: Dictionary = {}
static var _icon_cache: Dictionary = {}

static func _hash_f(x: int, y: int, seed_v: int) -> float:
	var n := (x * 374761393 + y * 668265263 + seed_v * 1442695041) & 0x7fffffff
	n = ((n >> 13) ^ n) * 1274126177
	n = (n >> 16) ^ n
	return float(n & 0xffff) / 65535.0

static func _height_to_normal(height_img: Image, strength := 2.2) -> ImageTexture:
	var w := height_img.get_width()
	var h := height_img.get_height()
	var nimg := Image.create(w, h, false, Image.FORMAT_RGB8)
	for y in range(h):
		var ym := (y - 1 + h) % h
		var yp := (y + 1) % h
		for x in range(w):
			var xm := (x - 1 + w) % w
			var xp := (x + 1) % w
			var hl := height_img.get_pixel(xm, y).r
			var hr := height_img.get_pixel(xp, y).r
			var hu := height_img.get_pixel(x, ym).r
			var hd := height_img.get_pixel(x, yp).r
			var dx := (hl - hr) * strength
			var dy := (hu - hd) * strength
			var v := Vector3(dx, dy, 1.0).normalized()
			nimg.set_pixel(x, y, Color(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, v.z * 0.5 + 0.5))
	nimg.generate_mipmaps()
	return ImageTexture.create_from_image(nimg)

static func _img_to_tex(img: Image) -> ImageTexture:
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

# ==============================================================================
# 1. ROAD SURFACE PBR MATERIALS (ASPHALT / GRAVEL / SAND / SNOW / BASALT)
# ==============================================================================
static func get_road_material(biome_id: String) -> StandardMaterial3D:
	var key := "road_" + biome_id
	if _cache.has(key):
		return _cache[key]

	var sz := 192
	var alb := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var hgt := Image.create(sz, sz, false, Image.FORMAT_RGB8)

	var noise := FastNoiseLite.new()
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX
	noise.frequency = 0.09
	noise.fractal_octaves = 3
	noise.seed = biome_id.hash()

	# Realistic road surface palettes (crisp rich tarmac contrast!)
	var base_col := Color(0.16, 0.17, 0.20)
	var track_col := Color(0.11, 0.12, 0.15)
	var edge_col := Color(0.28, 0.24, 0.18)
	var stripe_col := Color(0.96, 0.80, 0.20)
	var side_line := Color(0.92, 0.94, 0.96)
	var has_stripes := true
	var rough := 0.72
	var normal_str := 2.2

	match biome_id:
		"highlands", "kurdistan":
			base_col = Color(0.15, 0.16, 0.19)
			track_col = Color(0.10, 0.11, 0.14)
			edge_col = Color(0.28, 0.24, 0.18)
			stripe_col = Color(0.98, 0.78, 0.14)
			rough = 0.70
		"forest":
			# Wet rainforest gravel & mud rally track
			base_col = Color(0.30, 0.23, 0.16)
			track_col = Color(0.20, 0.15, 0.10)
			edge_col = Color(0.22, 0.30, 0.14)
			has_stripes = false
			rough = 0.56
			normal_str = 2.6
		"desert", "cairo":
			# Packed desert rally sand/stone road with tire ruts
			base_col = Color(0.74, 0.56, 0.32)
			track_col = Color(0.60, 0.43, 0.23)
			edge_col = Color(0.84, 0.66, 0.38)
			has_stripes = false
			rough = 0.84
			normal_str = 2.4
		"baghdad":
			# Warm sandstone-asphalt boulevard with golden heritage center line
			base_col = Color(0.30, 0.28, 0.26)
			track_col = Color(0.23, 0.21, 0.20)
			edge_col = Color(0.56, 0.44, 0.30)
			stripe_col = Color(0.98, 0.78, 0.24)
			rough = 0.66
		"dubai":
			# Sleek dark night highway with bright gold/white reflective lanes
			base_col = Color(0.14, 0.15, 0.20)
			track_col = Color(0.10, 0.11, 0.15)
			edge_col = Color(0.20, 0.20, 0.26)
			stripe_col = Color(1.0, 0.80, 0.22)
			rough = 0.44
		"tokyo":
			# Rain-slick midnight Tokyo expressway!
			base_col = Color(0.11, 0.13, 0.18)
			track_col = Color(0.08, 0.09, 0.14)
			edge_col = Color(0.16, 0.18, 0.24)
			stripe_col = Color(0.24, 0.86, 1.0)
			side_line = Color(0.96, 0.32, 0.68)
			rough = 0.34
		"snow":
			# Packed icy alpine road with tire grooves & snowbanks on sides
			base_col = Color(0.76, 0.84, 0.92)
			track_col = Color(0.46, 0.56, 0.68)
			edge_col = Color(0.92, 0.96, 1.0)
			has_stripes = false
			rough = 0.46
			normal_str = 2.2
		"volcano":
			# Cracked dark basalt lava road with glowing ash seams
			base_col = Color(0.16, 0.14, 0.15)
			track_col = Color(0.11, 0.10, 0.11)
			edge_col = Color(0.26, 0.16, 0.12)
			stripe_col = Color(1.0, 0.42, 0.10)
			rough = 0.78
			normal_str = 3.0

	# UV.x runs along road length (X), UV.y runs across road width (Z: 0..1)
	for y in range(sz):
		var v := float(y) / float(sz) # across road width
		var dist_center := absf(v - 0.5)
		# Dual tire wear ruts around v=0.30 and v=0.70
		var rut := exp(-pow((dist_center - 0.20) / 0.065, 2.0))
		# Shoulder wear near edges
		var edge_t := smoothstep(0.38, 0.49, dist_center)

		for x in range(sz):
			var u := float(x) / float(sz)
			var n := noise.get_noise_2d(float(x) * 1.4, float(y) * 1.4) * 0.5 + 0.5
			var grit := _hash_f(x, y, 17) * 0.12 - 0.06

			var col := base_col.lerp(track_col, rut * 0.65)
			col = col.lerp(edge_col, edge_t * 0.75)
			col = Color(
				clampf(col.r + (n - 0.5) * 0.12 + grit, 0.0, 1.0),
				clampf(col.g + (n - 0.5) * 0.12 + grit, 0.0, 1.0),
				clampf(col.b + (n - 0.5) * 0.12 + grit, 0.0, 1.0)
			)

			var h_val := clampf(0.5 + (n - 0.5) * 0.38 + grit * 1.4 - rut * 0.14, 0.0, 1.0)

			# Crisp painted highway markings (with subtle realistic weathering!)
			if has_stripes:
				if dist_center > 0.40 and dist_center < 0.435:
					col = col.lerp(side_line, 0.82 - n * 0.16)
				elif dist_center < 0.024 and (u < 0.56):
					col = col.lerp(stripe_col, 0.88 - n * 0.14)

			alb.set_pixel(x, y, col)
			hgt.set_pixel(x, y, Color(h_val, h_val, h_val))

	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _img_to_tex(alb)
	mat.normal_enabled = true
	mat.normal_texture = _height_to_normal(hgt, normal_str)
	mat.normal_scale = 0.85
	mat.roughness = rough
	mat.metallic = 0.08 if biome_id in ["dubai", "tokyo"] else 0.03
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_cache[key] = mat
	return mat

# ==============================================================================
# 2. SHOULDER VERGE / GRASS / SAND / SNOW MATERIAL
# ==============================================================================
static func get_verge_material(biome_id: String) -> StandardMaterial3D:
	var key := "verge_" + biome_id
	if _cache.has(key):
		return _cache[key]

	var sz := 128
	var alb := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var hgt := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var noise := FastNoiseLite.new()
	noise.frequency = 0.12
	noise.fractal_octaves = 3
	noise.seed = (biome_id + "_verge").hash()

	var c1 := Color(0.18, 0.42, 0.14)
	var c2 := Color(0.30, 0.52, 0.18)
	match biome_id:
		"highlands":
			c1 = Color(0.16, 0.40, 0.13); c2 = Color(0.30, 0.54, 0.18)
		"kurdistan":
			c1 = Color(0.20, 0.40, 0.16); c2 = Color(0.38, 0.48, 0.22)
		"forest":
			c1 = Color(0.10, 0.32, 0.12); c2 = Color(0.20, 0.46, 0.16)
		"desert", "cairo":
			c1 = Color(0.76, 0.58, 0.30); c2 = Color(0.88, 0.72, 0.42)
		"baghdad":
			c1 = Color(0.56, 0.44, 0.26); c2 = Color(0.72, 0.58, 0.36)
		"snow":
			c1 = Color(0.84, 0.90, 0.96); c2 = Color(0.96, 0.98, 1.0)
		"volcano":
			c1 = Color(0.16, 0.12, 0.12); c2 = Color(0.28, 0.18, 0.14)
		"dubai", "tokyo":
			c1 = Color(0.14, 0.16, 0.22); c2 = Color(0.22, 0.24, 0.32)

	for y in range(sz):
		for x in range(sz):
			var n := noise.get_noise_2d(float(x), float(y)) * 0.5 + 0.5
			var g := _hash_f(x, y, 41) * 0.14 - 0.07
			var col := c1.lerp(c2, clampf(n + g, 0.0, 1.0))
			alb.set_pixel(x, y, col)
			var hv := clampf(n * 0.7 + g + 0.15, 0.0, 1.0)
			hgt.set_pixel(x, y, Color(hv, hv, hv))

	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _img_to_tex(alb)
	mat.normal_enabled = true
	mat.normal_texture = _height_to_normal(hgt, 2.2)
	mat.roughness = 0.88
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_cache[key] = mat
	return mat

# ==============================================================================
# 3. STRATIFIED CLIFF ROCK & SOIL MATERIAL (REPLACES FLAT BROWN WALL!)
# ==============================================================================
static func get_cliff_material(biome_id: String) -> StandardMaterial3D:
	var key := "cliff_" + biome_id
	if _cache.has(key):
		return _cache[key]

	var sz := 192
	var alb := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var hgt := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var noise := FastNoiseLite.new()
	noise.frequency = 0.055
	noise.fractal_octaves = 4
	noise.seed = (biome_id + "_cliff").hash()

	var b: Dictionary = GameData.BIOMES[biome_id]
	var base_dirt: Color = b["dirt_color"]
	var rock_dark := base_dirt.darkened(0.38)
	var rock_light := base_dirt.lightened(0.24)
	var cap_col := Color(0.20, 0.44, 0.15)
	if biome_id in ["desert", "cairo", "baghdad"]:
		cap_col = Color(0.78, 0.60, 0.34)
	elif biome_id == "snow":
		cap_col = Color(0.92, 0.96, 1.0)
	elif biome_id in ["volcano", "tokyo", "dubai"]:
		cap_col = base_dirt.lightened(0.14)

	for y in range(sz):
		var vy := float(y) / float(sz)
		for x in range(sz):
			var n := noise.get_noise_2d(float(x) * 1.1, float(y) * 1.6) * 0.5 + 0.5
			var crack := absf(noise.get_noise_2d(float(x) * 2.5 + 40.0, float(y) * 0.8))
			var strata := sin(vy * TAU * 4.0 + n * 4.8) * 0.5 + 0.5
			var grit := _hash_f(x, y, 89) * 0.10 - 0.05

			var col := rock_dark.lerp(rock_light, clampf(strata * 0.65 + n * 0.35 + grit, 0.0, 1.0))
			if crack < 0.08:
				col = col.darkened(0.35)

			# Top grass/snow overhang edge at top of cliff (vy < 0.09)
			var cap_edge := 0.075 + n * 0.045
			if vy < cap_edge:
				col = col.lerp(cap_col, smoothstep(cap_edge, cap_edge - 0.03, vy))

			alb.set_pixel(x, y, col)
			var hv := clampf(strata * 0.45 + n * 0.45 + grit - (0.35 if crack < 0.08 else 0.0), 0.0, 1.0)
			hgt.set_pixel(x, y, Color(hv, hv, hv))

	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _img_to_tex(alb)
	mat.normal_enabled = true
	mat.normal_texture = _height_to_normal(hgt, 3.0)
	mat.roughness = 0.90
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_cache[key] = mat
	return mat

# ==============================================================================
# 4. BUILDING, WOOD, STONE, BOULDER, TIRE & CARBON PBR MATERIALS
# ==============================================================================
static func get_wood_material() -> StandardMaterial3D:
	if _cache.has("wood"):
		return _cache["wood"]
	var sz := 128
	var alb := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var hgt := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var noise := FastNoiseLite.new(); noise.frequency = 0.08; noise.seed = 313
	for y in range(sz):
		var seam := (y % 32 == 0 or y % 32 == 1)
		for x in range(sz):
			var grain := sin(float(y) * 0.65 + noise.get_noise_2d(float(x) * 0.4, float(y) * 2.0) * 6.0) * 0.5 + 0.5
			var col := Color(0.36, 0.22, 0.11).lerp(Color(0.56, 0.36, 0.18), grain)
			var hv := grain * 0.6 + 0.2
			if seam:
				col = col.darkened(0.45)
				hv = 0.05
			alb.set_pixel(x, y, col)
			hgt.set_pixel(x, y, Color(hv, hv, hv))
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _img_to_tex(alb)
	mat.normal_enabled = true
	mat.normal_texture = _height_to_normal(hgt, 2.2)
	mat.roughness = 0.82
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_cache["wood"] = mat
	return mat

static func get_boulder_material() -> StandardMaterial3D:
	if _cache.has("boulder"):
		return _cache["boulder"]
	var sz := 128
	var alb := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var hgt := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var noise := FastNoiseLite.new(); noise.frequency = 0.10; noise.fractal_octaves = 4; noise.seed = 777
	for y in range(sz):
		for x in range(sz):
			var n := noise.get_noise_2d(float(x), float(y)) * 0.5 + 0.5
			var sp := _hash_f(x, y, 53) * 0.14 - 0.07
			var col := Color(0.24, 0.23, 0.25).lerp(Color(0.46, 0.43, 0.40), clampf(n + sp, 0.0, 1.0))
			alb.set_pixel(x, y, col)
			var hv := clampf(n + sp, 0.0, 1.0)
			hgt.set_pixel(x, y, Color(hv, hv, hv))
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _img_to_tex(alb)
	mat.normal_enabled = true
	mat.normal_texture = _height_to_normal(hgt, 3.2)
	mat.roughness = 0.90
	_cache["boulder"] = mat
	return mat

static func get_limestone_material() -> StandardMaterial3D:
	if _cache.has("limestone"):
		return _cache["limestone"]
	var sz := 128
	var alb := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var hgt := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	for y in range(sz):
		var row := y / 16
		var mortar_y := (y % 16 == 0)
		for x in range(sz):
			var ox := (x + (row % 2) * 16) % sz
			var mortar_x := (ox % 32 == 0)
			var g := _hash_f(x, y, 211) * 0.10 - 0.05
			var blk_var := _hash_f(ox / 32, row, 99) * 0.14 - 0.07
			var col := Color(0.78 + blk_var + g, 0.65 + blk_var * 0.8 + g, 0.44 + blk_var * 0.6 + g)
			var hv := 0.72 + g
			if mortar_x or mortar_y:
				col = col.darkened(0.32)
				hv = 0.15
			alb.set_pixel(x, y, col)
			hgt.set_pixel(x, y, Color(hv, hv, hv))
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _img_to_tex(alb)
	mat.normal_enabled = true
	mat.normal_texture = _height_to_normal(hgt, 2.0)
	mat.roughness = 0.84
	mat.uv1_scale = Vector3(2.5, 2.5, 2.5)
	_cache["limestone"] = mat
	return mat

static func get_skyscraper_material(biome_id: String, accent: Color) -> StandardMaterial3D:
	var key := "sky_" + biome_id
	if _cache.has(key):
		return _cache[key]
	var sz := 128
	var alb := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var emi := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	for y in range(sz):
		var floor_idx := y / 8
		var in_win_y := (y % 8 >= 2 and y % 8 <= 6)
		for x in range(sz):
			var col_idx := x / 8
			var in_win_x := (x % 8 >= 2 and x % 8 <= 5)
			var base := Color(0.08, 0.10, 0.17)
			var em := Color.BLACK
			if in_win_x and in_win_y:
				var r := _hash_f(col_idx, floor_idx, biome_id.hash())
				if r > 0.36:
					var warm := Color(1.0, 0.84, 0.46) if biome_id == "dubai" else Color(0.86, 0.94, 1.0)
					var lit_c := accent if r > 0.84 else warm
					var bri := 0.55 + (r - 0.36) * 0.7
					base = lit_c * 0.75
					em = lit_c * bri
				else:
					base = Color(0.11, 0.15, 0.24)
			alb.set_pixel(x, y, base)
			emi.set_pixel(x, y, em)
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _img_to_tex(alb)
	mat.emission_enabled = true
	mat.emission_texture = _img_to_tex(emi)
	mat.emission_energy_multiplier = 1.65
	mat.metallic = 0.72
	mat.roughness = 0.22
	mat.uv1_scale = Vector3(2.0, 3.5, 2.0)
	_cache[key] = mat
	return mat

static func get_tire_material() -> StandardMaterial3D:
	if _cache.has("tire"):
		return _cache["tire"]
	var sz := 128
	var alb := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var hgt := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	for y in range(sz):
		for x in range(sz):
			var chev := int(x + absf(float(y) - 64.0) * 0.9) % 16
			var lug := (chev < 9) and (y % 18 > 2)
			var g := _hash_f(x, y, 19) * 0.04
			var col := Color(0.11 + g, 0.12 + g, 0.14 + g) if lug else Color(0.05 + g, 0.055 + g, 0.065 + g)
			var hv := 0.85 if lug else 0.15
			alb.set_pixel(x, y, col)
			hgt.set_pixel(x, y, Color(hv, hv, hv))
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _img_to_tex(alb)
	mat.normal_enabled = true
	mat.normal_texture = _height_to_normal(hgt, 2.6)
	mat.roughness = 0.82
	mat.metallic = 0.06
	mat.uv1_scale = Vector3(3.0, 2.0, 1.0)
	_cache["tire"] = mat
	return mat

static func get_carbon_material() -> StandardMaterial3D:
	if _cache.has("carbon"):
		return _cache["carbon"]
	var sz := 64
	var alb := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	for y in range(sz):
		for x in range(sz):
			var diag := ((x / 4) + (y / 4)) % 2
			var c := Color(0.13, 0.15, 0.19) if diag == 0 else Color(0.07, 0.08, 0.11)
			alb.set_pixel(x, y, c)
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _img_to_tex(alb)
	mat.metallic = 0.45
	mat.roughness = 0.28
	mat.clearcoat_enabled = true
	mat.clearcoat = 0.75
	mat.uv1_scale = Vector3(6.0, 6.0, 6.0)
	_cache["carbon"] = mat
	return mat

static func get_garage_floor_material() -> StandardMaterial3D:
	if _cache.has("garage_floor"):
		return _cache["garage_floor"]
	var sz := 256
	var alb := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var hgt := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var noise := FastNoiseLite.new(); noise.frequency = 0.06; noise.seed = 404
	for y in range(sz):
		var line_y := (y % 64 < 2)
		for x in range(sz):
			var line_x := (x % 64 < 2)
			var n := noise.get_noise_2d(float(x), float(y)) * 0.5 + 0.5
			var col := Color(0.07, 0.09, 0.13).lerp(Color(0.12, 0.15, 0.20), n)
			var hv := 0.5 + n * 0.18
			if line_x or line_y:
				col = Color(0.04, 0.06, 0.09)
				hv = 0.2
			alb.set_pixel(x, y, col)
			hgt.set_pixel(x, y, Color(hv, hv, hv))
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _img_to_tex(alb)
	mat.normal_enabled = true
	mat.normal_texture = _height_to_normal(hgt, 1.2)
	mat.metallic = 0.52
	mat.roughness = 0.22
	mat.uv1_scale = Vector3(8.0, 8.0, 1.0)
	_cache["garage_floor"] = mat
	return mat

static func get_garage_wall_material() -> StandardMaterial3D:
	if _cache.has("garage_wall"):
		return _cache["garage_wall"]
	var sz := 128
	var alb := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	var hgt := Image.create(sz, sz, false, Image.FORMAT_RGB8)
	for y in range(sz):
		var rib := (y % 16 < 3)
		for x in range(sz):
			var seam := (x % 64 < 2)
			var g := _hash_f(x, y, 71) * 0.03
			var col := Color(0.09 + g, 0.11 + g, 0.16 + g)
			var hv := 0.65
			if rib:
				col = col.darkened(0.28)
				hv = 0.25
			if seam:
				col = col.darkened(0.45)
				hv = 0.1
			alb.set_pixel(x, y, col)
			hgt.set_pixel(x, y, Color(hv, hv, hv))
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = _img_to_tex(alb)
	mat.normal_enabled = true
	mat.normal_texture = _height_to_normal(hgt, 1.8)
	mat.metallic = 0.28
	mat.roughness = 0.55
	mat.uv1_scale = Vector3(6.0, 3.0, 1.0)
	_cache["garage_wall"] = mat
	return mat

# ==============================================================================
# 5. SOFT FEATHERED BILLBOARD PARTICLE TEXTURE (ZERO WHITE CUBES!)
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
			var a := clampf(1.0 - smoothstep(0.15, 1.0, r), 0.0, 1.0)
			a = a * a
			img.set_pixel(x, y, Color(1.0, 1.0, 1.0, a))
	var tex := _img_to_tex(img)
	_cache["soft_particle"] = tex
	return tex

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
# 6. CRISP ANTI-ALIASED VECTOR UI ICONS (REPLACES MISSING ANDROID EMOJIS!)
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
			# Faceted Cyan Diamond Gem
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
			# Sound wave arcs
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
			_draw_seg(img, Vector2(s * 0.60, s * 0.10), Vector2(s * 0.26, s * 0.54), 2.0, c)
			_draw_seg(img, Vector2(s * 0.26, s * 0.54), Vector2(s * 0.56, s * 0.54), 2.0, c)
			_draw_seg(img, Vector2(s * 0.56, s * 0.54), Vector2(s * 0.38, s * 0.92), 2.0, Color(1.0, 0.88, 0.30))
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
		"trophy":
			var g := Color(1.0, 0.82, 0.18)
			_draw_rect_aa(img, s * 0.24, s * 0.16, s * 0.76, s * 0.52, g)
			_draw_rect_aa(img, s * 0.42, s * 0.52, s * 0.58, s * 0.74, g)
			_draw_rect_aa(img, s * 0.28, s * 0.74, s * 0.72, s * 0.86, Color(0.86, 0.62, 0.10))
		"star":
			var g := Color(1.0, 0.84, 0.24)
			_draw_disc(img, s * 0.5, s * 0.5, s * 0.26, g)
			_draw_seg(img, Vector2(s * 0.5, s * 0.12), Vector2(s * 0.5, s * 0.88), 1.6, g)
			_draw_seg(img, Vector2(s * 0.14, s * 0.5), Vector2(s * 0.86, s * 0.5), 1.6, g)

	var tex := ImageTexture.create_from_image(img)
	_icon_cache[key] = tex
	return tex
