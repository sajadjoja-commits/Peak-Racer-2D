shader_type sky;

uniform vec3 sky_top_color : source_color = vec3(0.10, 0.36, 0.78);
uniform vec3 sky_mid_color : source_color = vec3(0.32, 0.62, 0.92);
uniform vec3 sky_horizon_color : source_color = vec3(0.76, 0.89, 0.98);
uniform vec3 ground_color : source_color = vec3(0.24, 0.30, 0.24);
uniform vec3 cloud_lit_color : source_color = vec3(1.0, 0.98, 0.94);
uniform vec3 cloud_shadow_color : source_color = vec3(0.54, 0.64, 0.78);
uniform vec3 sun_tint : source_color = vec3(1.0, 0.95, 0.82);
uniform float cloud_coverage : hint_range(0.0, 1.0) = 0.48;
uniform float cloud_speed : hint_range(0.0, 0.1) = 0.006;
uniform float star_intensity : hint_range(0.0, 1.0) = 0.0;
uniform float sun_size : hint_range(0.01, 0.18) = 0.055;

float hash21(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

float noise2d(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float a = hash21(i);
	float b = hash21(i + vec2(1.0, 0.0));
	float c = hash21(i + vec2(0.0, 1.0));
	float d = hash21(i + vec2(1.0, 1.0));
	return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
	float v = 0.0;
	float a = 0.5;
	mat2 rot = mat2(vec2(0.8, 0.6), vec2(-0.6, 0.8));
	for (int i = 0; i < 4; i++) {
		v += a * noise2d(p);
		p = rot * p * 2.03 + vec2(13.1, 7.7);
		a *= 0.5;
	}
	return v;
}

void sky() {
	vec3 dir = normalize(EYEDIR);
	float y = dir.y;

	// Multi-stop realistic atmospheric gradient (never harsh brown void!)
	vec3 col;
	if (y >= 0.0) {
		float h_mid = smoothstep(0.0, 0.34, y);
		float h_top = smoothstep(0.22, 0.92, y);
		col = mix(sky_horizon_color, sky_mid_color, h_mid);
		col = mix(col, sky_top_color, h_top);
	} else {
		float g_blend = smoothstep(0.0, -0.35, y);
		col = mix(sky_horizon_color, ground_color, g_blend);
	}

	// Atmospheric horizon scatter band
	float horiz_glow = pow(1.0 - abs(y), 6.0);
	col = mix(col, sky_horizon_color * 1.08, horiz_glow * 0.45);

	// Sun disc + soft Mie atmospheric halo
	vec3 sun_dir = normalize(LIGHT0_DIRECTION);
	float sun_dot = max(dot(dir, sun_dir), 0.0);
	float sun_halo = pow(sun_dot, 8.0) * 0.36 + pow(sun_dot, 42.0) * 0.55;
	float sun_disc = smoothstep(1.0 - sun_size * 0.04, 1.0 - sun_size * 0.012, sun_dot);
	col += sun_tint * (sun_halo + sun_disc * 2.2) * smoothstep(-0.08, 0.08, y);

	// Twinkling stars on night tracks (Dubai & Tokyo)
	if (star_intensity > 0.01 && y > 0.04) {
		vec2 st_uv = dir.xz / (y + 0.35) * 42.0;
		vec2 cell = floor(st_uv);
		vec2 local = fract(st_uv) - 0.5;
		float rnd = hash21(cell);
		if (rnd > 0.965) {
			float dist = length(local);
			float twinkle = 0.65 + 0.35 * sin(TIME * 2.6 + rnd * 62.0);
			float star = smoothstep(0.22, 0.02, dist) * twinkle * smoothstep(0.04, 0.35, y);
			col += vec3(0.88, 0.94, 1.0) * star * star_intensity * 1.6;
		}
	}

	// Layered procedural cumulus clouds projected onto dome
	if (y > 0.02 && cloud_coverage > 0.02) {
		vec2 uv = dir.xz / (y + 0.18) * 1.35 + vec2(TIME * cloud_speed, TIME * cloud_speed * 0.35);
		float n1 = fbm(uv);
		float n2 = fbm(uv * 2.15 + vec2(4.2, -2.8));
		float density = n1 * 0.72 + n2 * 0.28;
		float thr = 1.0 - cloud_coverage;
		float cloud_mask = smoothstep(thr, thr + 0.30, density);
		// Fade clouds gently near horizon to blend into fog
		cloud_mask *= smoothstep(0.02, 0.22, y);

		// Sun-facing silver lining on cloud tops
		float sun_lit = clamp(0.45 + 0.55 * n2 + pow(sun_dot, 4.0) * 0.55, 0.0, 1.0);
		vec3 cloud_col = mix(cloud_shadow_color, cloud_lit_color, sun_lit);
		col = mix(col, cloud_col, cloud_mask * 0.88);
	}

	COLOR = col;
}
