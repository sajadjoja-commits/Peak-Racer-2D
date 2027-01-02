shader_type spatial;
render_mode specular_schlick_ggx;

uniform vec3 paint_color : source_color = vec3(0.94, 0.42, 0.12);
uniform vec3 sky_reflect_top : source_color = vec3(0.32, 0.62, 0.96);
uniform vec3 sky_reflect_horizon : source_color = vec3(0.94, 0.96, 1.0);
uniform vec3 ground_reflect : source_color = vec3(0.10, 0.12, 0.16);
uniform float metallic_val : hint_range(0.0, 1.0) = 0.72;
uniform float roughness_val : hint_range(0.05, 1.0) = 0.16;
uniform float reflect_strength : hint_range(0.0, 1.5) = 0.58;
uniform float flake_intensity : hint_range(0.0, 0.4) = 0.10;

varying vec3 v_world_n;
varying vec3 v_world_p;
varying vec3 v_local_p;

float hash31(vec3 p) {
	p = fract(p * 0.1031);
	p += dot(p, p.yzx + 33.33);
	return fract((p.x + p.y) * p.z);
}

void vertex() {
	v_local_p = VERTEX;
	v_world_p = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_world_n = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	vec3 n = normalize(v_world_n);
	vec3 view_w = normalize(CAMERA_POSITION_WORLD - v_world_p);
	float ndotv = clamp(dot(n, view_w), 0.0, 1.0);

	// Real Schlick Fresnel reflection of sky/horizon/studio lighting across curved car panels!
	float fresnel = pow(1.0 - ndotv, 3.2);
	vec3 refl_dir = reflect(-view_w, n);
	float ry = refl_dir.y;

	vec3 env_col;
	if (ry >= 0.0) {
		env_col = mix(sky_reflect_horizon, sky_reflect_top, smoothstep(0.0, 0.62, ry));
		// Studio/sun soft specular reflection streak across upper curved shoulders
		float streak = smoothstep(0.28, 0.42, ry) * (1.0 - smoothstep(0.46, 0.62, ry));
		env_col += vec3(0.42, 0.45, 0.50) * streak;
	} else {
		env_col = mix(sky_reflect_horizon * 0.55, ground_reflect, smoothstep(0.0, -0.45, ry));
	}

	// Micro metallic flake sparkle
	float flake = hash31(floor(v_local_p * 65.0)) * flake_intensity * (0.4 + 0.6 * ndotv);

	// Subtle grounding AO darkening along lower rocker edges
	float ao = smoothstep(-0.08, 0.34, v_local_p.y);
	vec3 base = paint_color * (0.76 + 0.24 * ao) + vec3(flake);

	// Blend base paint with Fresnel clearcoat reflection
	float refl_mix = clamp((0.12 + fresnel * 0.88) * reflect_strength, 0.0, 0.82);
	ALBEDO = mix(base, env_col, refl_mix * 0.55);
	EMISSION = env_col * (fresnel * reflect_strength * 0.38);
	METALLIC = metallic_val;
	ROUGHNESS = roughness_val;
	CLEARCOAT = 1.0;
	CLEARCOAT_ROUGHNESS = 0.08;
	SPECULAR = 0.92;
}
