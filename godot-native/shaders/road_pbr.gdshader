shader_type spatial;
render_mode cull_disabled, specular_schlick_ggx;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec3 sky_tint : source_color = vec3(0.62, 0.84, 0.98);
uniform vec3 accent_glow : source_color = vec3(0.22, 0.82, 1.0);
uniform float base_roughness : hint_range(0.15, 1.0) = 0.68;
uniform float wetness : hint_range(0.0, 1.0) = 0.12;
uniform float normal_depth : hint_range(0.0, 2.0) = 0.95;

varying vec3 v_world_p;

void vertex() {
	v_world_p = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec3 alb = texture(albedo_tex, UV).rgb;
	vec3 nrm = texture(normal_tex, UV).rgb;

	// Subtle procedural wet puddle patches on rain/night roads (Tokyo, Dubai, Forest, Snow!)
	float puddle = 0.0;
	if (wetness > 0.05) {
		float w1 = sin(v_world_p.x * 0.32 + sin(v_world_p.z * 0.75) * 1.4) * 0.5 + 0.5;
		float w2 = cos(v_world_p.x * 0.68 - v_world_p.z * 0.95) * 0.5 + 0.5;
		puddle = smoothstep(0.45, 0.82, w1 * 0.6 + w2 * 0.4) * wetness;
	}

	vec3 view_dir = normalize(CAMERA_POSITION_WORLD - v_world_p);
	float fresnel = pow(1.0 - clamp(view_dir.y, 0.0, 1.0), 3.0);

	// Glossy sky/neon sheen across wet asphalt!
	vec3 refl_sheen = mix(sky_tint, accent_glow, 0.25) * fresnel * (0.14 + puddle * 0.68);
	ALBEDO = mix(alb, alb * 0.78 + refl_sheen, puddle * 0.65);
	EMISSION = refl_sheen * puddle * 0.32;
	NORMAL_MAP = nrm;
	NORMAL_MAP_DEPTH = normal_depth * (1.0 - puddle * 0.55);
	ROUGHNESS = mix(base_roughness, 0.10, puddle);
	METALLIC = 0.04 + puddle * 0.24;
	SPECULAR = 0.55 + puddle * 0.45;
}
