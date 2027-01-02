class_name UiTheme
extends RefCounted

static func panel_box(bg: Color, border: Color, radius := 14, border_w := 2, pad := 12) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(border_w)
	sb.set_corner_radius_all(radius)
	sb.content_margin_left = pad
	sb.content_margin_right = pad
	sb.content_margin_top = pad * 0.8
	sb.content_margin_bottom = pad * 0.8
	sb.shadow_color = Color(0, 0, 0, 0.35)
	sb.shadow_size = 6
	sb.shadow_offset = Vector2(0, 3)
	return sb

static func style_button(btn: Button, bg: Color, border: Color, text_col := Color.WHITE, font_sz := 18, radius := 12) -> void:
	btn.add_theme_font_size_override("font_size", font_sz)
	btn.add_theme_color_override("font_color", text_col)
	btn.add_theme_color_override("font_hover_color", text_col)
	btn.add_theme_color_override("font_pressed_color", text_col)
	btn.add_theme_stylebox_override("normal", panel_box(bg, border, radius, 2, 10))
	btn.add_theme_stylebox_override("hover", panel_box(bg.lightened(0.12), border.lightened(0.15), radius, 2, 10))
	btn.add_theme_stylebox_override("pressed", panel_box(bg.darkened(0.15), border, radius, 2, 10))
	btn.add_theme_stylebox_override("disabled", panel_box(Color(0.12, 0.14, 0.18, 0.7), Color(0.28, 0.32, 0.38, 0.4), radius, 1, 10))
	btn.focus_mode = Control.FOCUS_NONE

static func set_btn_icon(btn: Button, icon_name: String, sz := 20) -> void:
	btn.icon = PbrMaterials.get_icon(icon_name, sz)
	btn.icon_alignment = HORIZONTAL_ALIGNMENT_LEFT
	btn.expand_icon = false

static func make_icon_label(icon_name: String, txt: String, font_sz := 16, col := Color.WHITE, icon_sz := 20) -> HBoxContainer:
	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 6)
	hb.alignment = BoxContainer.ALIGNMENT_CENTER
	var tr := TextureRect.new()
	tr.texture = PbrMaterials.get_icon(icon_name, icon_sz)
	tr.stretch_mode = TextureRect.STRETCH_KEEP_CENTERED
	tr.custom_minimum_size = Vector2(icon_sz, icon_sz)
	hb.add_child(tr)
	var l := make_label(txt, font_sz, col, HORIZONTAL_ALIGNMENT_CENTER)
	hb.add_child(l)
	return hb

static func make_label(txt: String, font_sz := 16, col := Color.WHITE, align := HORIZONTAL_ALIGNMENT_RIGHT) -> Label:
	var l := Label.new()
	l.text = txt
	l.add_theme_font_size_override("font_size", font_sz)
	l.add_theme_color_override("font_color", col)
	l.horizontal_alignment = align
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.text_direction = Control.TEXT_DIRECTION_RTL
	return l

static func make_panel(bg := Color(0.05, 0.08, 0.14, 0.88), border := Color(0.22, 0.72, 0.96, 0.42), radius := 16, pad := 14) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", panel_box(bg, border, radius, 2, pad))
	return p

static func animate_pop_in(ctrl: Control, delay := 0.0) -> void:
	ctrl.modulate.a = 0.0
	ctrl.scale = Vector2(0.88, 0.88)
	ctrl.call_deferred("set_pivot_offset", ctrl.size * 0.5)
	var tw := ctrl.create_tween()
	if delay > 0.0:
		tw.tween_interval(delay)
	tw.set_parallel(true)
	tw.tween_property(ctrl, "modulate:a", 1.0, 0.22).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	tw.tween_property(ctrl, "scale", Vector2.ONE, 0.28).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

static func animate_slide_in(ctrl: Control, dx := 38.0) -> void:
	ctrl.modulate.a = 0.0
	var orig_l := ctrl.offset_left
	var orig_r := ctrl.offset_right
	ctrl.offset_left = orig_l + dx
	ctrl.offset_right = orig_r + dx
	var tw := ctrl.create_tween().set_parallel(true)
	tw.tween_property(ctrl, "modulate:a", 1.0, 0.26).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	tw.tween_property(ctrl, "offset_left", orig_l, 0.30).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	tw.tween_property(ctrl, "offset_right", orig_r, 0.30).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
