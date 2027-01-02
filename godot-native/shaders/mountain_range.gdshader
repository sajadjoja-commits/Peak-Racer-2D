shader_type spatial;
render_mode cull_disabled;

uniform vec3 base_color : source_color = vec3(0.22, 0.42, 0.20);
uniform vec3 rock_color : source_color = vec3(0.30, 0.29, 0.31);
uniform vec3 peak_color : source_color = vec3(0.92, 0.95, 0.99);
uniform vec3 fog_tint : source_color = vec3(0.58, 0.78, 0.94);
uniform float peak_height : hint_range(2.0, 45.0) = 15.0;
uniform float peak_blend : hint_range(0.0, 1.0) = 0.85;
uniform float lava_glow : hint_range(0.0, 2.0) = 0.0;

varying vec3 v_world_pos;
varying vec3 v_world_normal;

float hash2(vec2 p) {
	p = fract(p * vec2(127.1, 311.7));
	p += dot(p, p + 34.5);
	return fract(p.x * p.y);
}

float vnoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
		mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
		f.y
	);
}

void vertex() {
	v_world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_world_normal = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	float n_macro = vnoise(v_world_pos.xz * 0.055 + vec2(v_world_pos.y * 0.08, 0.0));
	float n_detail = vnoise(v_world_pos.xy * 0.28 + vec2(v_world_pos.z * 0.14, 0.0));
	float strata = sin(v_world_pos.y * 1.15 + n_macro * 4.5) * 0.5 + 0.5;

	float slope = clamp(abs(v_world_normal.y), 0.0, 1.0);
	float rock_mix = smoothstep(0.76, 0.42, slope);

	// Stratified rock shading with crisp contrast
	vec3 rock = mix(rock_color * 0.58, rock_color * 1.12, strata * 0.65 + n_detail * 0.35);
	vec3 grass_or_sand = mix(base_color * 0.72, base_color * 1.12, n_macro * 0.6 + n_detail * 0.4);
	vec3 col = mix(grass_or_sand, rock, rock_mix);

	// Natural snow caps or desert sunlit crests on high summits
	float h_snow = smoothstep(peak_height - 4.5, peak_height + 4.0, v_world_pos.y + n_macro * 4.0);
	float snow_mask = h_snow * smoothstep(0.35, 0.70, slope) * peak_blend;
	col = mix(col, peak_color, snow_mask);

	// Subtle atmospheric aerial perspective (keeps distant mountains crisp, never washed white!)
	float depth_t = clamp((-v_world_pos.z - 28.0) / 145.0, 0.0, 0.42);
	col = mix(col, fog_tint, depth_t);

	ALBEDO = col;
	ROUGHNESS = mix(0.92, 0.68, snow_mask);
	METALLIC = 0.02;

	if (lava_glow > 0.01) {
		float vein = smoothstep(0.78, 0.92, n_detail * 0.6 + strata * 0.4) * smoothstep(peak_height - 6.0, peak_height + 2.0, v_world_pos.y);
		EMISSION = vec3(1.0, 0.32, 0.04) * vein * lava_glow * 2.2;
	}
}
