extends Node
## Best-score storage (autoload: ScoreSync).
##
## On the web build the scores come from / go to the website (and its database)
## through the page that embeds the game:
##   - window.parent.SOKOBAN_SCORES      -> { "1": 23, "2": 41, ... } loaded before the game starts
##   - window.parent.sokobanLevelCompleted(level, moves, isBest) -> saves (database or browser)
##   - window.parent.sokobanReloadScores()  <- set by the game; the page calls it after
##     login/logout so the game re-reads SOKOBAN_SCORES without restarting.
## On desktop it falls back to a local save file, like the original game.

const SCORE_FILE := "user://sokoban.save"
const DEFAULT_SCORE := 9999

var _level_scores: Dictionary = {}
var _is_web := false
var _js_reload_callback: JavaScriptObject  # must be kept alive


func _ready() -> void:
	_is_web = OS.has_feature("web")
	_load_scores()
	if _is_web:
		_js_reload_callback = JavaScriptBridge.create_callback(_on_js_reload_scores)
		var parent_window = JavaScriptBridge.get_interface("parent")
		if parent_window:
			parent_window.sokobanReloadScores = _js_reload_callback


func _on_js_reload_scores(_args: Array) -> void:
	_level_scores.clear()
	_load_scores()
	SignalManager.on_scores_changed.emit()


func has_level_score(level: String) -> bool:
	return _level_scores.has(level)


func get_level_best_score(level: String) -> int:
	return int(_level_scores.get(level, DEFAULT_SCORE))


func score_is_new_best(level: String, moves: int) -> bool:
	return not has_level_score(level) or moves < get_level_best_score(level)


func level_completed(level: String, moves: int) -> void:
	var is_new_best := score_is_new_best(level, moves)
	if is_new_best:
		_level_scores[level] = moves
	_save_scores(level, moves, is_new_best)
	SignalManager.on_level_completed.emit(level, moves, is_new_best)


func _load_scores() -> void:
	var json_text := ""
	if _is_web:
		var js = JavaScriptBridge.eval(
			"(function(){try{return JSON.stringify(window.parent.SOKOBAN_SCORES||{});}catch(e){return '{}';}})()",
			true)
		if js is String:
			json_text = js
	else:
		var file := FileAccess.open(SCORE_FILE, FileAccess.READ)
		if file:
			json_text = file.get_as_text()

	if json_text.is_empty():
		return
	var data = JSON.parse_string(json_text)
	if data is Dictionary:
		_level_scores.clear()
		for key in data.keys():
			_level_scores[str(key)] = int(data[key])


func _save_scores(level: String, moves: int, is_new_best: bool) -> void:
	if _is_web:
		# Level names are numeric strings; escape anyway via JSON.
		var js := "(function(){try{if(window.parent.sokobanLevelCompleted){window.parent.sokobanLevelCompleted(%s,%d,%s);}}catch(e){console.error(e);}})()" % [
			JSON.stringify(level), moves, "true" if is_new_best else "false"]
		JavaScriptBridge.eval(js, true)
	else:
		var file := FileAccess.open(SCORE_FILE, FileAccess.WRITE)
		if file:
			file.store_string(JSON.stringify(_level_scores))
