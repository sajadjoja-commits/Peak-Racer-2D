extends Node

# Real-time Procedural Synthesized Audio Engine (zero heavy audio file bloat!)
var _engine_player: AudioStreamPlayer
var _engine_pb: AudioStreamGeneratorPlayback
var _sfx_player: AudioStreamPlayer
var _sfx_pb: AudioStreamGeneratorPlayback

var _engine_phase := 0.0
var _engine_sub := 0.0
var _engine_rpm := 0.15
var _engine_active := false
var _nitro_active := false
var _slow_mo := 0.0
var _music_phase := 0.0
var _music_step := 0.0
var _music_playing := false

var _active_sfx: Array = []
const SAMPLE_RATE := 22050.0

func _ready() -> void:
	_engine_player = AudioStreamPlayer.new()
	var eng_stream := AudioStreamGenerator.new()
	eng_stream.mix_rate = SAMPLE_RATE
	eng_stream.buffer_length = 0.08
	_engine_player.stream = eng_stream
	add_child(_engine_player)
	_engine_player.play()
	_engine_pb = _engine_player.get_stream_playback() as AudioStreamGeneratorPlayback

	_sfx_player = AudioStreamPlayer.new()
	var sfx_stream := AudioStreamGenerator.new()
	sfx_stream.mix_rate = SAMPLE_RATE
	sfx_stream.buffer_length = 0.1
	_sfx_player.stream = sfx_stream
	add_child(_sfx_player)
	_sfx_player.play()
	_sfx_pb = _sfx_player.get_stream_playback() as AudioStreamGeneratorPlayback

func set_engine_state(rpm: float, active: bool, nitro: bool, slow_mo: float) -> void:
	_engine_rpm = clampf(rpm, 0.08, 1.35)
	_engine_active = active
	_nitro_active = nitro
	_slow_mo = clampf(slow_mo, 0.0, 1.0)

func set_music_active(active: bool) -> void:
	_music_playing = active

func play_coin() -> void:
	_push_tone(880.0, 1320.0, 0.09, 0.28, "sine")

func play_gem() -> void:
	_push_tone(1046.0, 1760.0, 0.18, 0.32, "sine")

func play_fuel() -> void:
	_push_tone(440.0, 740.0, 0.16, 0.26, "tri")

func play_boost() -> void:
	_push_tone(260.0, 920.0, 0.24, 0.34, "saw")

func play_stunt() -> void:
	_push_tone(523.0, 1046.0, 0.28, 0.35, "sine")

func play_thud() -> void:
	_push_tone(140.0, 42.0, 0.16, 0.38, "noise")

func play_crash() -> void:
	_push_tone(160.0, 32.0, 0.38, 0.45, "noise")

func play_click() -> void:
	_push_tone(620.0, 820.0, 0.045, 0.18, "sine")

func _push_tone(f0: float, f1: float, dur: float, vol: float, wave: String) -> void:
	if _active_sfx.size() > 8:
		_active_sfx.pop_front()
	_active_sfx.append({"f0": f0, "f1": f1, "t": 0.0, "dur": dur, "vol": vol, "wave": wave, "ph": 0.0})

func _process(_delta: float) -> void:
	var settings: Dictionary = GameData.save.get("settings", {})
	var muted := bool(settings.get("muted", false))
	var sfx_vol := 0.0 if muted else float(settings.get("sfx_volume", 0.85))
	var mus_vol := 0.0 if muted else float(settings.get("music_volume", 0.55))

	if _engine_pb:
		var frames := _engine_pb.get_frames_available()
		var pitch_scale := 1.0 - _slow_mo * 0.42
		var base_freq := (44.0 + _engine_rpm * 112.0) * pitch_scale
		var notes := [110.0, 130.8, 146.8, 164.8, 146.8, 130.8, 98.0, 110.0]
		for i in range(frames):
			var sample := 0.0
			if _engine_active and sfx_vol > 0.01:
				_engine_phase = fmod(_engine_phase + base_freq / SAMPLE_RATE, 1.0)
				_engine_sub = fmod(_engine_sub + (base_freq * 0.5) / SAMPLE_RATE, 1.0)
				var saw := _engine_phase * 2.0 - 1.0
				var sub := sin(_engine_sub * TAU)
				var eng := (saw * 0.35 + sub * 0.65) * 0.16 * sfx_vol
				if _nitro_active:
					eng += (randf() * 2.0 - 1.0) * 0.11 * sfx_vol
				sample += eng
			if _music_playing and mus_vol > 0.01:
				_music_step += 1.0 / SAMPLE_RATE
				var beat_idx := int(_music_step * 5.2) % notes.size()
				var beat_frac := fmod(_music_step * 5.2, 1.0)
				var mf: float = notes[beat_idx] * (1.0 - _slow_mo * 0.3)
				_music_phase = fmod(_music_phase + mf / SAMPLE_RATE, 1.0)
				var env := maxf(0.0, 1.0 - beat_frac * 1.45)
				sample += sin(_music_phase * TAU) * env * 0.11 * mus_vol
			sample = clampf(sample, -0.85, 0.85)
			_engine_pb.push_frame(Vector2(sample, sample))

	if _sfx_pb:
		var sframes := _sfx_pb.get_frames_available()
		for i in range(sframes):
			var out := 0.0
			var idx := _active_sfx.size() - 1
			while idx >= 0:
				var s: Dictionary = _active_sfx[idx]
				s["t"] += 1.0 / SAMPLE_RATE
				var frac: float = s["t"] / s["dur"]
				if frac >= 1.0:
					_active_sfx.remove_at(idx)
					idx -= 1
					continue
				var freq: float = lerpf(s["f0"], s["f1"], frac)
				s["ph"] = fmod(s["ph"] + freq / SAMPLE_RATE, 1.0)
				var env := 1.0 - frac
				var v := 0.0
				match s["wave"]:
					"sine": v = sin(s["ph"] * TAU)
					"tri": v = absf(s["ph"] * 4.0 - 2.0) - 1.0
					"saw": v = s["ph"] * 2.0 - 1.0
					"noise": v = (randf() * 2.0 - 1.0) * 0.7 + sin(s["ph"] * TAU) * 0.3
				out += v * env * float(s["vol"]) * sfx_vol
				idx -= 1
			out = clampf(out, -0.9, 0.9)
			_sfx_pb.push_frame(Vector2(out, out))
