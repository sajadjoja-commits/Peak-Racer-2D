shader_type spatial;
render_mode blend_mix, cull_disabled;

uniform vec3 shallow_color : source_color = vec3(0.08, 0.56, 0.78);
uniform vec3 deep_color : source_color = vec3(0.03, 0.24, 0.46);
uniform vec3 foam_color : source_color = vec3(0.90, 0.97, 1.0);
uniform float flow_speed : hint_range(0.2, 4.0) = 1.65;

varying vec3 v_wpos;

void vertex() {
	v_wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float wave = sin(v_wpos.x * 1.4 + TIME * flow_speed * 2.4) * 0.055
		+ cos(v_wpos.z * 1.9 - TIME * flow_speed * 1.8) * 0.045;
	VERTEX.y += wave;
}

void fragment() {
	vec2 uv1 = v_wpos.xz * 0.42 + vec2(TIME * flow_speed * 0.35, TIME * flow_speed * 0.55);
	vec2 uv2 = v_wpos.xz * 0.78 - vec2(TIME * flow_speed * 0.28, -TIME * flow_speed * 0.40);

	float r1 = sin(uv1.x * 3.1 + sin(uv1.y * 2.7)) * 0.5 + 0.5;
	float r2 = cos(uv2.y * 3.6 + cos(uv2.x * 2.9)) * 0.5 + 0.5;
	float ripple = r1 * 0.55 + r2 * 0.45;

	float foam = smoothstep(0.76, 0.94, ripple);
	vec3 col = mix(deep_color, shallow_color, clamp(ripple * 0.85 + 0.15, 0.0, 1.0));
	col = mix(col, foam_color, foam * 0.65);

	ALBEDO = col;
	ROUGHNESS = mix(0.08, 0.45, foam);
	METALLIC = 0.22;
	SPECULAR = 0.85;
	ALPHA = mix(0.84, 0.96, foam);
	EMISSION = shallow_color * 0.14 + foam_color * foam * 0.16;
}
